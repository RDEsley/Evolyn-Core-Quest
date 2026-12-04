import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { getMe, login as apiLogin, logoutApi, register as apiRegister } from '@/lib/api';
import { clearToken, getToken, setSavedEmail, setToken } from '@/lib/auth-storage';
import { flagJustRegistered } from '@/lib/welcome-storage';
import { clearLegacyLocalData } from '@/lib/user-dados';
import { setSfxPack, setSoundSettings } from '@/lib/sounds';
import { resolveAudioVolumes } from '@shared/settings/audio-persist';
import {
  clearDeliveredSystemNotifications,
  notificationScheduler,
} from '@/lib/platform/notification-scheduler';
import { removeWebPushSubscription } from '@/lib/platform/web-push';
import type { IUserDocument } from '@/types';
import { AuthContext } from '@/context/auth-context';
import { webWorkoutSessionStorage } from '@/lib/workout-session-storage';
import { clearReminderSources } from '@/lib/reminder-sources';
import { clearWorkoutDurationSession } from '@/lib/workout-duration';
import { ApiError } from '@/lib/api-errors';
import { clearHttpCache, setHttpCacheScope } from '@/offline/http-cache';
import { clearOutbox } from '@/offline/outbox';
import { clearCurrentPet, setPetCondition } from '@/lib/pet-store';

/** Última conta deste aparelho: diz de quem é o cache offline antes de /users/me responder. */
const LAST_USER_KEY = 'evolyn:last-user-id';

function rememberAccount(userId: string) {
  setHttpCacheScope(userId);
  try {
    localStorage.setItem(LAST_USER_KEY, userId);
  } catch {
    /* armazenamento indisponível: só perde o modo offline */
  }
}

function forgetAccount() {
  let userId: string | null = null;
  try {
    userId = localStorage.getItem(LAST_USER_KEY);
    localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* ignore */
  }
  setHttpCacheScope(null);
  void clearHttpCache(userId);
  void clearOutbox(userId);
}

function clearAccountScopedClientState() {
  clearReminderSources();
  clearCurrentPet();
  setPetCondition('ok');
  webWorkoutSessionStorage.clear();
  clearWorkoutDurationSession();
}

function applyPreferences(next: IUserDocument) {
  const volumes = resolveAudioVolumes(next.preferencias);
  setSoundSettings(next.preferencias?.som_habilitado ?? true, volumes.sfx_volume, {
    click: volumes.click_volume,
    music: volumes.music_volume,
    notification: volumes.notification_volume,
  });
  setSfxPack(next.cosmeticos?.som_equipado ?? 'som_classico');
}

/** Estado de sessão JWT: login, registro, perfil e sincronização de preferências. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<IUserDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const initialHydrationStarted = useRef(false);

  const applyUser = useCallback((next: IUserDocument) => {
    setUser(next);
    applyPreferences(next);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      setHttpCacheScope(localStorage.getItem(LAST_USER_KEY));
    } catch {
      setHttpCacheScope(null);
    }
    try {
      // Sem rede, getMe devolve a última cópia salva desta conta (modo offline).
      const me = await getMe();
      rememberAccount(me.id);
      setUser(me);
      applyPreferences(me);
    } catch (error) {
      // Só sessão recusada pelo servidor encerra o login. Falha de rede ou do
      // servidor mantém o token para a próxima abertura.
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        clearAccountScopedClientState();
        forgetAccount();
      }
      setUser(null);
    }
  }, []);

  useEffect(() => {
    // React StrictMode executa effects de montagem duas vezes em desenvolvimento.
    if (initialHydrationStarted.current) return;
    initialHydrationStarted.current = true;
    void (async () => {
      await refreshUser();
      setLoading(false);
    })();
  }, [refreshUser]);

  useEffect(() => {
    const handler = () => {
      // Best-effort local cleanup — token já inválido; DELETE remoto pode falhar.
      void (async () => {
        try {
          await notificationScheduler.sync([], { optOut: true }).catch(() => undefined);
          if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
            const registration = await navigator.serviceWorker.getRegistration('/');
            const subscription = await registration?.pushManager.getSubscription();
            await subscription?.unsubscribe().catch(() => undefined);
          }
        } catch {
          /* ignore */
        }
        await clearDeliveredSystemNotifications();
      })();
      clearToken();
      clearAccountScopedClientState();
      forgetAccount();
      setUser(null);
    };
    window.addEventListener('abdoria:unauthorized', handler);
    return () => window.removeEventListener('abdoria:unauthorized', handler);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    clearAccountScopedClientState();
    setToken(res.token);
    setSavedEmail(email);
    rememberAccount(res.user.id);
    setUser(res.user);
    applyPreferences(res.user);
  }, []);

  const register = useCallback(async (email: string, password: string, nome: string) => {
    const res = await apiRegister(email, password, nome);
    clearAccountScopedClientState();
    flagJustRegistered();
    setToken(res.token);
    setSavedEmail(email);
    rememberAccount(res.user.id);
    setUser(res.user);
    applyPreferences(res.user);
  }, []);

  const logout = useCallback(async () => {
    const userId = user?.id;
    try {
      // Limpar push/schedules ANTES de dropar o token (DELETE /push precisa auth).
      await notificationScheduler.sync([], { optOut: true }).catch(() => undefined);
      if (!Capacitor.isNativePlatform()) {
        await removeWebPushSubscription().catch(() => undefined);
      }
      await clearDeliveredSystemNotifications().catch(() => undefined);
      await logoutApi();
    } finally {
      if (userId) clearLegacyLocalData(userId);
      clearAccountScopedClientState();
      forgetAccount();
      clearToken();
      setUser(null);
    }
  }, [user?.id]);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
      applyUser,
      isAuthenticated: !!user && !!getToken(),
    }),
    [user, loading, login, register, logout, refreshUser, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

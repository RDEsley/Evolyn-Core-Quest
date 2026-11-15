import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandMark } from '@/components/brand/BrandMark';
import { GameHud } from '@/components/layout/GameHud';
import { ONBOARDING_TUTORIAL_SLIDES } from '@/components/tutorial/onboarding-tutorial-slides';
import { TutorialOverlay } from '@/components/tutorial/TutorialOverlay';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { MidnightRefreshProvider, useMidnightRefresh } from '@/context/MidnightRefreshContext';
import { markTutorialSeen, shouldShowFirstTimeTutorial } from '@/lib/tutorial';
import { usePersonalizedReminders } from '@/hooks/usePersonalizedReminders';
import { usePrimaryNavSwipe } from '@/hooks/usePrimaryNavSwipe';
import { ResumeWorkoutPrompt } from '@/components/player/ResumeWorkoutPrompt';
import { PageEntranceProvider } from '@/context/PageEntranceContext';
import { PRIMARY_NAV_ITEMS, primaryNavIndex } from '@/lib/primary-nav';
import { PrimaryBottomNav } from '@/components/layout/PrimaryBottomNav';
import { DonationInvite } from '@/components/legal/DonationInvite';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import { StoreSheet } from '@/features/store/StoreSheet';
import { AdminTestFab } from '@/features/admin/AdminTestFab';
import { MissionGiftHost } from '@/features/missions/MissionGiftHost';
import { OPEN_STORE_EVENT, type StoreTab } from '@/lib/api/store';
import {
  OUTBOX_DONE_EVENT,
  OUTBOX_FAILED_EVENT,
  startOutbox,
  type OutboxDoneDetail,
  type OutboxFailedDetail,
} from '@/offline/outbox';
import { NUTRITION_OUTBOX_KIND } from '@/lib/api/nutrition';
import { WORKOUT_OUTBOX_KIND } from '@/lib/api/workouts';
import { emitXpEarned } from '@/lib/xp-orbs';
import type { CompleteWorkoutResponse } from '@/types';
import { showGameToast } from '@/lib/game-toast';
import { bindRoutineUserUpdater } from '@/features/routine/routine-store';

function MidnightRefreshListener() {
  const { refresh: refreshApp } = useApp();

  const handleRefresh = useCallback(() => {
    void refreshApp();
  }, [refreshApp]);

  useMidnightRefresh(handleRefresh);
  return null;
}

/** Fila offline e confirmação de XP da Rotina enquanto o app autenticado está aberto. */
function OfflineSync() {
  const { applyUser, refresh } = useApp();
  useEffect(() => {
    startOutbox();
    bindRoutineUserUpdater(applyUser);
    return () => bindRoutineUserUpdater(null);
  }, [applyUser]);

  // Refeições e treinos guardados sem internet: avisa quando chegam ou se o servidor recusar.
  useEffect(() => {
    const onDone = (event: Event) => {
      const { entry, result } = (event as CustomEvent<OutboxDoneDetail>).detail;
      if (entry.kind === NUTRITION_OUTBOX_KIND) {
        showGameToast('Refeição guardada sem internet foi registrada.', { variant: 'success' });
        return;
      }
      if (entry.kind === WORKOUT_OUTBOX_KIND) {
        const outcome = result as CompleteWorkoutResponse | undefined;
        if (outcome?.user) applyUser(outcome.user);
        const xp = outcome?.xp_ganho ?? 0;
        if (xp > 0) emitXpEarned(xp);
        showGameToast(xp > 0 ? `Treino guardado sem internet foi registrado: +${xp} XP` : 'Treino guardado sem internet foi registrado.', { variant: 'success' });
        void refresh();
      }
    };
    const onFailed = (event: Event) => {
      const { entry, message } = (event as CustomEvent<OutboxFailedDetail>).detail;
      if (entry.kind === NUTRITION_OUTBOX_KIND) {
        showGameToast(`Uma refeição guardada não pôde ser registrada: ${message}`, { variant: 'warn' });
      } else if (entry.kind === WORKOUT_OUTBOX_KIND) {
        showGameToast(`O treino guardado não pôde ser registrado: ${message}`, { variant: 'warn' });
      }
    };
    window.addEventListener(OUTBOX_DONE_EVENT, onDone);
    window.addEventListener(OUTBOX_FAILED_EVENT, onFailed);
    return () => {
      window.removeEventListener(OUTBOX_DONE_EVENT, onDone);
      window.removeEventListener(OUTBOX_FAILED_EVENT, onFailed);
    };
  }, [applyUser, refresh]);
  return null;
}

/** Loja aberta de qualquer tela pelo evento `evolyn:open-store`. */
function StoreHost() {
  const [store, setStore] = useState<{ open: boolean; tab: StoreTab; nonce: number }>({ open: false, tab: 'pets', nonce: 0 });
  useEffect(() => {
    const onOpen = (event: Event) =>
      setStore((current) => ({ open: true, tab: (event as CustomEvent<StoreTab>).detail ?? 'pets', nonce: current.nonce + 1 }));
    window.addEventListener(OPEN_STORE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_STORE_EVENT, onOpen);
  }, []);
  // Remonta a cada abertura: a aba pedida aparece direto, sem mostrar "Pets" por um instante.
  return (
    <StoreSheet
      key={store.nonce}
      open={store.open}
      initialTab={store.tab}
      onClose={() => setStore((current) => ({ ...current, open: false }))}
    />
  );
}

export function AppLayout() {
  const { user, refreshUser } = useAuth();
  const navItems = PRIMARY_NAV_ITEMS;
  const location = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const activeNavIndex = primaryNavIndex(location.pathname);
  const isTrainingRoute = location.pathname === '/treino';
  const { setSwipeNode, enterFrom } = usePrimaryNavSwipe();
  const [pageEntrance, setPageEntrance] = useState({ pathname: '', ready: false });
  const [showTutorial, setShowTutorial] = useState(() => shouldShowFirstTimeTutorial(user));
  usePersonalizedReminders();

  useEffect(() => {
    setShowTutorial(shouldShowFirstTimeTutorial(user));
  }, [user]);

  useEffect(() => {
    const state = location.state as { showTutorial?: boolean } | null;
    if (!state?.showTutorial) return;

    setShowTutorial(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    setPageEntrance({ pathname: location.pathname, ready: true });
  }, [location.pathname]);

  const handleTutorialClose = () => {
    setShowTutorial(false);
    if (user && !user.preferencias?.tutorial_visto) {
      void markTutorialSeen(user).then(() => refreshUser());
    }
  };

  return (
    <MidnightRefreshProvider>
      <MidnightRefreshListener />
      <OfflineSync />
      <StoreHost />
      <div className="game-app ev relative flex min-h-screen flex-col md:flex-row">
        <div className="ev-bg pointer-events-none fixed inset-0 -z-10" aria-hidden />

        <aside className="ev-sidebar hidden md:flex" aria-label="Menu">
          <div className="ev-sidebar__brand">
            <BrandMark size={44} alt="" />
            <div>
              <p className="ev-sidebar__name">Evolyn</p>
              <p className="ev-sidebar__tag">Plantando a sua evolução.</p>
            </div>
          </div>

          <nav className="ev-sidebar__nav" aria-label="Navegação lateral">
            {navItems.map(({ to, icon: Icon, label, tone }, index) => {
              const active = index === activeNavIndex;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  data-tone={tone}
                  aria-current={active ? 'page' : undefined}
                  className={`ev-sidebar__item${active ? ' is-active' : ''}`}
                >
                  <span className="ev-sidebar__icon" aria-hidden>
                    <Icon size={19} strokeWidth={2.6} />
                  </span>
                  {label}
                </NavLink>
              );
            })}
            <span className="ev-sidebar__divider" role="presentation" />
            <NavLink
              to="/configuracoes"
              data-tone="lilas"
              className={({ isActive }) => `ev-sidebar__item${isActive ? ' is-active' : ''}`}
            >
              <span className="ev-sidebar__icon" aria-hidden>
                <Settings size={19} strokeWidth={2.6} />
              </span>
              Configurações
            </NavLink>
          </nav>
        </aside>

        <div className="relative flex min-h-screen min-w-0 flex-1 flex-col md:ml-64">
          <GameHud below={<OfflineBanner />} />

          <main
            id="app-main-content"
            ref={setSwipeNode}
            className={`mx-auto w-full max-w-lg flex-1 px-4 pt-[calc(var(--top-navbar-height)+0.75rem)] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:max-w-3xl md:pb-8 md:pt-[calc(var(--top-navbar-height)+1rem)]${isTrainingRoute ? ' app-main--training' : ''}`}
          >
            <motion.div
              key={location.pathname}
              className="game-page-transition"
              initial={
                reduceMotion
                  ? false
                  : enterFrom
                    ? { opacity: 0.4, x: enterFrom * 56 }
                    : { opacity: 0 }
              }
              animate={{ opacity: 1, x: 0, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.16, ease: 'easeOut' }}
            >
              <PageEntranceProvider
                ready={pageEntrance.pathname === location.pathname && pageEntrance.ready}
              >
                <Outlet />
              </PageEntranceProvider>
            </motion.div>
            {!showTutorial && <DonationInvite showCard={location.pathname === '/'} />}
          </main>

          <PrimaryBottomNav />
        </div>

        <TutorialOverlay
          open={showTutorial}
          onClose={handleTutorialClose}
          slides={ONBOARDING_TUTORIAL_SLIDES}
          dismissible={Boolean(user?.preferencias?.tutorial_visto)}
        />
        {!showTutorial && <ResumeWorkoutPrompt />}
        {!showTutorial && <AdminTestFab />}
        <MissionGiftHost />
      </div>
    </MidnightRefreshProvider>
  );
}

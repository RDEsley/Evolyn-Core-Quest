import '@/styles/ev-auth.css';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { MailCheck, MailWarning } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { fetchJson } from '@/lib/api/client';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { useAuth } from '@/hooks/useAuth';

export interface EmailStatus {
  verified: boolean;
  required: boolean;
  available: boolean;
}

interface Store {
  userId: string | null;
  status: EmailStatus | null;
}

let store: Store = { userId: null, status: null };
const listeners = new Set<() => void>();

function setStore(next: Store) {
  store = next;
  listeners.forEach((listener) => listener());
}

/** Situação da verificação de email (null enquanto não se sabe; falha de rede não bloqueia ninguém). */
export function useEmailStatus(userId: string | undefined): EmailStatus | null {
  const snapshot = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => store,
  );
  useEffect(() => {
    if (!userId || store.userId === userId) return;
    setStore({ userId, status: null });
    fetchJson<EmailStatus>('/auth/email/status')
      .then((status) => {
        if (store.userId === userId) setStore({ userId, status });
      })
      .catch(() => undefined);
  }, [userId]);
  return snapshot.userId === userId ? snapshot.status : null;
}

const COOLDOWN_SECONDS = 60;

/** Pede o código por email e confere os 6 dígitos. */
export function EmailVerificationPanel({ email, autoSend = false }: { email: string; autoSend?: boolean }) {
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const send = useCallback(async () => {
    setBusy('send');
    setError('');
    try {
      await fetchJson('/auth/email/send-code', { method: 'POST' });
      setSent(true);
      setCooldown(COOLDOWN_SECONDS);
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível enviar o código.'));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    if (!autoSend) return;
    const key = 'evolyn:email-code-auto-sent';
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // Sem sessionStorage: envia uma vez por montagem.
    }
    void send();
  }, [autoSend, send]);

  const verify = async () => {
    setBusy('verify');
    setError('');
    try {
      const status = await fetchJson<EmailStatus>('/auth/email/verify', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setStore({ userId: store.userId, status });
      showGameToast('Email confirmado!', { variant: 'success' });
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível confirmar o código.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="email-verify">
      <p className="email-verify__text">
        {sent ? (
          <>Enviamos um código de 6 dígitos para <strong>{email}</strong>. Confira também o spam.</>
        ) : (
          <>Vamos enviar um código de 6 dígitos para <strong>{email}</strong>.</>
        )}
      </p>
      {sent ? (
        <label className="email-verify__field">
          <span>Código</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            value={code}
            placeholder="000000"
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && code.length >= 6) void verify();
            }}
          />
        </label>
      ) : null}
      {error ? (
        <p className="email-verify__error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="email-verify__actions">
        {sent ? (
          <Button tone="brand" disabled={code.length < 6 || busy !== null} onClick={() => void verify()}>
            {busy === 'verify' ? 'Conferindo…' : 'Confirmar'}
          </Button>
        ) : null}
        <Button
          variant={sent ? 'soft' : 'solid'}
          tone="brand"
          disabled={busy !== null || cooldown > 0}
          onClick={() => void send()}
        >
          {busy === 'send' ? 'Enviando…' : cooldown > 0 ? `Reenviar em ${cooldown}s` : sent ? 'Reenviar código' : 'Enviar código'}
        </Button>
      </div>
    </div>
  );
}

/** Tela que bloqueia o app para contas novas até o email ser confirmado. */
export function EmailVerificationGate({ email }: { email: string }) {
  const { logout } = useAuth();
  return (
    <main className="email-gate ev" data-tone="brand">
      <section className="email-gate__card ev-card ev-card--raised" aria-labelledby="email-gate-title">
        <MailCheck size={40} aria-hidden />
        <h1 id="email-gate-title" className="ev-title-lg">Confirme seu email</h1>
        <p className="ev-text-2">Falta só isso para começar a plantar sua evolução.</p>
        <EmailVerificationPanel email={email} autoSend />
        <button type="button" className="ev-link" onClick={() => void logout()}>
          Entrar com outra conta
        </button>
      </section>
    </main>
  );
}

/** Aviso no perfil para contas que ainda não confirmaram o email. */
export function EmailVerificationNotice({ email, userId }: { email: string; userId: string }) {
  const status = useEmailStatus(userId);
  const [open, setOpen] = useState(false);
  if (!status || status.verified) return null;
  return (
    <section className="email-notice ev-card" aria-label="Verificação de email">
      <div className="email-notice__head">
        <MailWarning size={20} aria-hidden />
        <div>
          <strong>Confirme seu email</strong>
          <p>Ele protege sua conta e permite recuperar o acesso se você esquecer a senha.</p>
        </div>
      </div>
      {!status.available ? (
        <p className="email-verify__text">A confirmação por código ainda não está disponível. Assim que liberarmos, você confirma por aqui.</p>
      ) : open ? (
        <EmailVerificationPanel email={email} />
      ) : (
        <Button size="sm" tone="brand" onClick={() => setOpen(true)}>
          Verificar agora
        </Button>
      )}
    </section>
  );
}

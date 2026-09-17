import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useBootReadiness } from '@/context/boot-readiness';
import { hideNativeSplash } from '@/lib/platform/native-runtime';

type BootPhase = 'boot' | 'done';

void import('@/pages/DashboardPage');
void import('@/pages/AuthScenePage');

const MAX_BOOT_BLOCK_MS = 8_000;

/** Cobre sessão + dados críticos da Home com uma única camada visual.
 *  A imagem de inicialização só aparece no cold start do documento — nunca
 *  em refetch / navegação / loading contextual depois do boot. */
export function AppBootGate({ children }: { children: ReactNode }) {
  const { loading: authLoading, isAuthenticated } = useAuth();
  const { dataReady, resetDataReady } = useBootReadiness();
  const [deadlineReached, setDeadlineReached] = useState(false);
  const blocking = !deadlineReached && (authLoading || (isAuthenticated && !dataReady));
  const [initiallyCompleted] = useState(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('evolyn-booted');
  });
  const completedInDocument = useRef(initiallyCompleted);
  const [phase, setPhase] = useState<BootPhase>(initiallyCompleted ? 'done' : 'boot');
  useEffect(() => {
    if (!isAuthenticated) resetDataReady();
  }, [isAuthenticated, resetDataReady]);

  useEffect(() => {
    if (phase === 'done') return undefined;
    const timer = window.setTimeout(() => setDeadlineReached(true), MAX_BOOT_BLOCK_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'done') return;
    document.documentElement.classList.remove('evolyn-boot-active');
    document.documentElement.classList.add('evolyn-booted');
    window.dispatchEvent(new Event('evolyn:app-ready'));
    void hideNativeSplash();
  }, [phase]);

  useEffect(() => {
    // Auth/data refetches remain contextual and never remount a splash screen.
    if (completedInDocument.current || blocking) return undefined;

    completedInDocument.current = true;
    setPhase('done');
    return undefined;
  }, [blocking]);
  return <>{children}</>;
}

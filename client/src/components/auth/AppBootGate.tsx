import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppBootScreen } from '@/components/auth/AppBootScreen';
import { useAuth } from '@/hooks/useAuth';
import { useBootReadiness } from '@/context/boot-readiness';
import { approachBootPercent, resolveBootProgress } from '@/lib/boot-progress';
import { resolveBootTheme } from '@/lib/boot-theme';
import { hideNativeSplash } from '@/lib/platform/native-runtime';

type BootPhase = 'boot' | 'exit' | 'done';

void import('@/pages/DashboardPage');
void import('@/pages/AuthScenePage');

const EXIT_MS = 200;
const EXIT_MS_REDUCED = 120;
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
  const theme = useMemo(() => resolveBootTheme(), []);
  const [displayPercent, setDisplayPercent] = useState(12);

  const progress = useMemo(
    () =>
      resolveBootProgress({
        authLoading,
        isAuthenticated,
        dataReady,
        exiting: phase === 'exit',
      }),
    [authLoading, dataReady, isAuthenticated, phase],
  );

  useEffect(() => {
    if (!isAuthenticated) resetDataReady();
  }, [isAuthenticated, resetDataReady]);

  useEffect(() => {
    if (phase === 'done') return undefined;
    const timer = window.setTimeout(() => setDeadlineReached(true), MAX_BOOT_BLOCK_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    document.documentElement.classList.toggle('evolyn-boot-active', phase !== 'done');
    document.documentElement.dataset.bootTheme = theme;
    if (phase === 'done') {
      document.documentElement.classList.add('evolyn-booted');
      window.dispatchEvent(new Event('evolyn:app-ready'));
    }
    return () => {
      document.documentElement.classList.remove('evolyn-boot-active');
    };
  }, [phase, theme]);

  useEffect(() => {
    // Boot is a document-start concern. Once completed, auth/data refetches must
    // stay contextual and can never remount the app splash.
    if (completedInDocument.current || blocking) return undefined;

    void hideNativeSplash();
    setPhase('exit');
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      completedInDocument.current = true;
      setPhase('done');
    }, reduce ? EXIT_MS_REDUCED : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [blocking]);

  useEffect(() => {
    const target = progress.percent;
    setDisplayPercent((current) => approachBootPercent(current, target, phase === 'exit' ? 24 : 10));
  }, [phase, progress.percent]);

  useEffect(() => {
    if (phase === 'done') return undefined;
    if (displayPercent >= progress.percent) return undefined;
    const id = window.setInterval(() => {
      setDisplayPercent((current) => {
        if (current >= progress.percent) return current;
        return approachBootPercent(current, progress.percent, phase === 'exit' ? 20 : 6);
      });
    }, 40);
    return () => window.clearInterval(id);
  }, [displayPercent, phase, progress.percent]);

  const visualProgress = {
    ...progress,
    percent: phase === 'exit' || phase === 'done' ? 100 : Math.min(progress.percent, displayPercent),
  };

  return (
    <>
      {children}
      {phase !== 'done' && (
        <div
          className={`app-boot-overlay app-boot-overlay--${theme}${phase === 'exit' ? ' app-boot-overlay--exit' : ''}`}
          aria-hidden={phase === 'exit'}
        >
          <AppBootScreen theme={theme} progress={visualProgress} exiting={phase === 'exit'} />
        </div>
      )}
    </>
  );
}

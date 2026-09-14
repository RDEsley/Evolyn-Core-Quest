import { useEffect, useMemo, useState, type ReactNode } from 'react';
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

/** Cobre sessão + dados críticos da Home com uma única camada visual. */
export function AppBootGate({ children }: { children: ReactNode }) {
  const { loading: authLoading, isAuthenticated } = useAuth();
  const { dataReady, resetDataReady } = useBootReadiness();
  const blocking = authLoading || (isAuthenticated && !dataReady);
  const [phase, setPhase] = useState<BootPhase>(blocking ? 'boot' : 'done');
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
    if (blocking) {
      setPhase('boot');
      return;
    }

    void hideNativeSplash();
    setPhase('exit');
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setPhase('done'), reduce ? EXIT_MS_REDUCED : EXIT_MS);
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

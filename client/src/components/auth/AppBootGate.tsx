import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useBootReadiness } from '@/context/boot-readiness';
import { hideNativeSplash } from '@/lib/platform/native-runtime';
import { resolveBootProgress } from '@/lib/boot-progress';
import { resolveBootTheme } from '@/lib/boot-theme';
import { AppBootScreen } from './AppBootScreen';
import { PageLoadingProvider } from '@/components/ui/PageLoader';

type BootPhase = 'boot' | 'done';

const MAX_BOOT_BLOCK_MS = 8_000;

/** Mantém os providers montados enquanto uma única camada cobre o cold start. */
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
  const [theme] = useState(() => resolveBootTheme());
  const showBoot = phase === 'boot' && blocking;

  useEffect(() => {
    if (!showBoot) return undefined;
    document.documentElement.classList.add('evolyn-boot-active');
    document.documentElement.dataset.bootTheme = theme;

    // O segundo frame garante um paint do fallback React antes de tirar a splash.
    // Não esperamos o download do Lottie nem atrasamos o carregamento dos dados.
    let nextFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      nextFrame = window.requestAnimationFrame(() => {
        void hideNativeSplash();
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(nextFrame);
      document.documentElement.classList.remove('evolyn-boot-active');
    };
  }, [showBoot, theme]);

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
  return (
    <PageLoadingProvider>
      <div
        className="app-boot-content"
        inert={showBoot || undefined}
        aria-hidden={showBoot || undefined}
      >
        {children}
      </div>
      {showBoot ? (
        <div className="app-boot-overlay" data-testid="boot-screen">
          <AppBootScreen
            theme={theme}
            progress={resolveBootProgress({ authLoading, isAuthenticated, dataReady })}
          />
        </div>
      ) : null}
    </PageLoadingProvider>
  );
}

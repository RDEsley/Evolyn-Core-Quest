import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { GameToastHost } from '@/components/ui/GameToast';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import type { LevelUpCelebration as LevelUpData } from '@/types';
import {
  acquireFullscreenCelebration,
  releaseFullscreenCelebration,
} from '@/lib/fullscreen-celebration';
import { peekNextHomeCelebration } from '@/lib/home-celebrations';
import { lazyWithRecovery } from '@/lib/lazy-with-recovery';

function recoverEffect(moduleId: string, factory: () => Promise<{ default: ComponentType<unknown> }>) {
  return lazyWithRecovery(moduleId, factory);
}

const XpOrbLayer = recoverEffect('XpOrbLayer', () =>
  import('@/components/effects/XpOrbLayer').then((module) => ({
    default: module.XpOrbLayer as ComponentType<unknown>,
  })),
);
const LeafFlightLayer = recoverEffect('LeafFlightLayer', () =>
  import('@/components/effects/LeafFlightLayer').then((module) => ({
    default: module.LeafFlightLayer as ComponentType<unknown>,
  })),
);
const TransientRewardHud = recoverEffect('TransientRewardHud', () =>
  import('@/components/effects/TransientRewardHud').then((module) => ({
    default: module.TransientRewardHud as ComponentType<unknown>,
  })),
);
/** Tipagem de props específica — lazy comum + boundary. */
const LevelUpOverlay = lazy(() =>
  import('@/components/effects/LevelUpOverlay').then((module) => ({ default: module.LevelUpOverlay })),
);
const CursorEffects = recoverEffect('CursorEffects', () =>
  import('@/components/effects/CursorEffects').then((module) => ({
    default: module.CursorEffects as ComponentType<unknown>,
  })),
);
const CosmeticUnlockCelebration = recoverEffect('CosmeticUnlockCelebration', () =>
  import('@/components/cosmetics/CosmeticUnlockCelebration').then((module) => ({
    default: module.CosmeticUnlockCelebration as ComponentType<unknown>,
  })),
);
const DailyGiftOverlay = recoverEffect('DailyGiftOverlay', () =>
  import('@/components/effects/DailyGiftOverlay').then((module) => ({
    default: module.DailyGiftOverlay as ComponentType<unknown>,
  })),
);

/**
 * Camadas globais de efeito — isoladas para não derrubar o app autenticado.
 */
export function GlobalEffectsHost() {
  const navigate = useNavigate();
  const [levelUp, setLevelUp] = useState<LevelUpData | null>(null);

  useEffect(() => {
    const LEVEL_UP_DELAY_MS = 1250;
    let timer: number | null = null;
    let cancelled = false;

    const onLevelUp = (event: Event) => {
      const detail = (event as CustomEvent<LevelUpData>).detail;
      if (!detail?.level_novo) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void (async () => {
          if (peekNextHomeCelebration()) {
            await new Promise<void>((resolve) => {
              const tick = () => {
                if (!peekNextHomeCelebration()) {
                  window.removeEventListener('evolyn:home-celebration-queued', tick);
                  window.removeEventListener('evolyn:fullscreen-celebration-idle', tick);
                  resolve();
                }
              };
              window.addEventListener('evolyn:fullscreen-celebration-idle', tick);
              window.setTimeout(() => {
                window.removeEventListener('evolyn:fullscreen-celebration-idle', tick);
                resolve();
              }, 3500);
            });
          }
          if (cancelled) return;
          await acquireFullscreenCelebration('level_up');
          if (cancelled) {
            releaseFullscreenCelebration('level_up');
            return;
          }
          setLevelUp(detail);
        })();
      }, LEVEL_UP_DELAY_MS);
    };

    window.addEventListener('abdoria:level-up', onLevelUp);
    return () => {
      cancelled = true;
      window.removeEventListener('abdoria:level-up', onLevelUp);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return (
    <MiniErrorBoundary>
      <Suspense fallback={null}>
        <AnimatePresence>
          {levelUp !== null && (
            <MiniErrorBoundary>
              <LevelUpOverlay
                key={levelUp.level_novo}
                level={levelUp.level_novo}
                previousLevel={levelUp.level_anterior}
                onViewReward={(focusLevel) => {
                  setLevelUp(null);
                  releaseFullscreenCelebration('level_up');
                  navigate('/progresso/niveis', { state: { focusLevel, fromLevelUp: true } });
                }}
                onDone={() => {
                  setLevelUp(null);
                  releaseFullscreenCelebration('level_up');
                }}
              />
            </MiniErrorBoundary>
          )}
        </AnimatePresence>

        <MiniErrorBoundary>
          <CursorEffects />
        </MiniErrorBoundary>
        <MiniErrorBoundary>
          <TransientRewardHud />
        </MiniErrorBoundary>
        <MiniErrorBoundary>
          <XpOrbLayer />
        </MiniErrorBoundary>
        <MiniErrorBoundary>
          <LeafFlightLayer />
        </MiniErrorBoundary>
        <MiniErrorBoundary>
          <CosmeticUnlockCelebration />
        </MiniErrorBoundary>
      </Suspense>
      {/* Gift overlay em Suspense próprio — cold chunk não atrasa outros effects. */}
      <Suspense fallback={null}>
        <MiniErrorBoundary>
          <DailyGiftOverlay />
        </MiniErrorBoundary>
      </Suspense>
      <GameToastHost />
    </MiniErrorBoundary>
  );
}

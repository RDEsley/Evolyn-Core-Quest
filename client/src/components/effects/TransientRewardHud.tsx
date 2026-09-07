import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  hasNavbarXpBarTarget,
  registerXpBarTarget,
  XP_BAR_TARGET_PRIORITY,
} from '@/lib/xp-bar-target-registry';
import {
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
  type XpEarnedDetail,
  type XpOrbLandedDetail,
} from '@/lib/xp-orbs';

/**
 * HUD temporário de XP quando a TopNavbar não está montada (player, etc.).
 * Stub: barra mínima com registry `data-xp-bar-target` — partículas de
 * Folhas ficam para a UI de gift da economy.
 */
export function TransientRewardHud() {
  const [visible, setVisible] = useState(false);
  const [displayXp, setDisplayXp] = useState(0);
  const [pending, setPending] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const flightRef = useRef(0);

  useEffect(() => {
    const onXpEarned = (event: Event) => {
      const amount = (event as CustomEvent<XpEarnedDetail>).detail?.amount ?? 0;
      if (amount <= 0) return;
      if (hasNavbarXpBarTarget()) return;

      flightRef.current += 1;
      // flushSync garante que o alvo existe antes do XpOrbLayer resolver.
      flushSync(() => {
        setVisible(true);
        setPending((prev) => prev + amount);
      });
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };

    const onLanded = (event: Event) => {
      const amount = (event as CustomEvent<XpOrbLandedDetail>).detail?.amount ?? 0;
      if (amount <= 0) return;
      setDisplayXp((prev) => prev + amount);
      setPending((prev) => Math.max(0, prev - amount));
      flightRef.current = Math.max(0, flightRef.current - 1);
      if (flightRef.current === 0) {
        hideTimer.current = window.setTimeout(() => {
          setVisible(false);
          setDisplayXp(0);
          setPending(0);
        }, 700);
      }
    };

    window.addEventListener(XP_EARNED_EVENT, onXpEarned);
    window.addEventListener(XP_ORB_LANDED_EVENT, onLanded);
    return () => {
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(XP_ORB_LANDED_EVENT, onLanded);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    return registerXpBarTarget(trackRef.current, XP_BAR_TARGET_PRIORITY.transient);
  }, [visible]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          className="transient-reward-hud"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
          aria-hidden
        >
          <div className="transient-reward-hud__inner">
            <span className="transient-reward-hud__label">XP</span>
            <div ref={trackRef} className="transient-reward-hud__track" data-xp-bar-target>
              <div
                className="transient-reward-hud__fill"
                style={{
                  width: `${Math.min(100, 18 + (displayXp + pending) * 2)}%`,
                }}
              />
            </div>
            <span className="transient-reward-hud__value tabular-nums">+{displayXp}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

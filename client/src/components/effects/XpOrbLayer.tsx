import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  XP_EARNED_EVENT,
  XP_PREVIEW_EVENT,
  XP_ORB_LANDED_EVENT,
  META_ORB_EVENT,
  META_ORB_LANDED_EVENT,
  XP_PER_ORB,
  XP_BAR_TARGET_ATTR,
  DAILY_XP_META_TARGET_ATTR,
  type XpEarnedDetail,
  type XpPreviewDetail,
  type MetaOrbDetail,
  type XpOrbTarget,
} from '@/lib/xp-orbs';
import { emitDailyXpUpdated } from '@/lib/daily-xp-events';
import { resolveXpBarTargetEl } from '@/lib/xp-bar-target-registry';

/** Teto de bolinhas por leva — ganhos grandes escalam valor por bolinha. */
const MAX_ORBS = 14;
const ORB_TRAVEL_SEC = 0.72;
const META_ORB_TRAVEL_SEC = 0.95;
const ORB_STAGGER_SEC = 0.055;

interface OrbSpec {
  id: string;
  kind: 'xp' | 'preview' | 'meta';
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  arcDx: number;
  arcDy: number;
  delay: number;
  value: number;
  dailyXp?: MetaOrbDetail['dailyXp'];
}

let seq = 0;

function resolveTargetPoint(orbTarget: XpOrbTarget = 'navbar'): { x: number; y: number } {
  if (orbTarget === 'daily-meta') {
    const meta = document.querySelector(`[${DAILY_XP_META_TARGET_ATTR}]`);
    if (meta) {
      const rect = meta.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
  }
  const registered = resolveXpBarTargetEl();
  const el = registered ?? document.querySelector(`[${XP_BAR_TARGET_ATTR}]`);
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  return { x: Math.min(150, window.innerWidth * 0.24), y: 46 };
}

function originFromDetail(originRect: MetaOrbDetail['originRect']): { x: number; y: number } {
  if (originRect) {
    return {
      x: originRect.left + originRect.width / 2,
      y: originRect.top + originRect.height / 2,
    };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

function settleMetaOrb(detail: MetaOrbDetail): void {
  if (detail.dailyXp) emitDailyXpUpdated(detail.dailyXp);
  window.dispatchEvent(
    new CustomEvent(META_ORB_LANDED_EVENT, {
      detail: { amount: detail.amount, dailyXp: detail.dailyXp },
    }),
  );
}

/**
 * Camada global de bolinhas: XP → TopNavbar; meta roxa → DailyXpMetaCard.
 */
export function XpOrbLayer() {
  const [orbs, setOrbs] = useState<OrbSpec[]>([]);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const onXpEarned = (event: Event) => {
      const detail = (event as CustomEvent<XpEarnedDetail>).detail;
      const amount = detail?.amount ?? 0;
      if (amount <= 0) return;
      if (reduceMotion) {
        window.dispatchEvent(new CustomEvent(XP_ORB_LANDED_EVENT, { detail: { amount } }));
        return;
      }

      const origin = originFromDetail(detail.originRect);
      const orbTarget = detail?.target === 'daily-meta' ? 'daily-meta' : 'navbar';
      const target = resolveTargetPoint(orbTarget);
      const rawOrbCount = Math.round(amount / XP_PER_ORB) || 1;
      const orbCount = Math.max(1, Math.min(MAX_ORBS, rawOrbCount));
      const base = Math.floor(amount / orbCount);
      const remainder = amount - base * orbCount;

      const spawned: OrbSpec[] = [];
      for (let i = 0; i < orbCount; i += 1) {
        seq += 1;
        spawned.push({
          id: `xp-orb-${seq}`,
          kind: 'xp',
          originX: origin.x + (Math.random() - 0.5) * 26,
          originY: origin.y + (Math.random() - 0.5) * 18,
          dx: target.x - origin.x,
          dy: target.y - origin.y,
          arcDx: (Math.random() - 0.5) * 70,
          arcDy: -Math.abs(60 + Math.random() * 50),
          delay: i * ORB_STAGGER_SEC,
          value: base + (i === orbCount - 1 ? remainder : 0),
        });
      }
      setOrbs((prev) => [...prev, ...spawned]);
    };

    const onMetaOrb = (event: Event) => {
      const detail = (event as CustomEvent<MetaOrbDetail>).detail;
      if (!detail) return;
      if (reduceMotion) {
        settleMetaOrb(detail);
        return;
      }
      const origin = originFromDetail(detail.originRect);
      const target = resolveTargetPoint('daily-meta');
      seq += 1;
      setOrbs((prev) => [
        ...prev,
        {
          id: `meta-orb-${seq}`,
          kind: 'meta',
          originX: origin.x,
          originY: origin.y,
          dx: target.x - origin.x,
          dy: target.y - origin.y,
          arcDx: (Math.random() - 0.5) * 40,
          arcDy: -Math.abs(80 + Math.random() * 40),
          delay: 0.12,
          value: detail.amount,
          dailyXp: detail.dailyXp,
        },
      ]);
    };

    const onXpPreview = (event: Event) => {
      if (reduceMotion) return;
      const detail = (event as CustomEvent<XpPreviewDetail>).detail;
      const origin = originFromDetail(detail?.originRect ?? null);
      const target = resolveTargetPoint();
      const preview = Array.from({ length: 3 }, (_, index): OrbSpec => {
        seq += 1;
        return {
          id: `xp-preview-${seq}`,
          kind: 'preview',
          originX: origin.x + (index - 1) * 9,
          originY: origin.y + (index % 2) * 5,
          dx: target.x - origin.x,
          dy: target.y - origin.y,
          arcDx: (index - 1) * 34,
          arcDy: -42 - index * 13,
          delay: index * 0.07,
          value: 0,
        };
      });
      setOrbs((current) => [...current, ...preview]);
    };

    window.addEventListener(XP_EARNED_EVENT, onXpEarned);
    window.addEventListener(META_ORB_EVENT, onMetaOrb);
    window.addEventListener(XP_PREVIEW_EVENT, onXpPreview);
    return () => {
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(META_ORB_EVENT, onMetaOrb);
      window.removeEventListener(XP_PREVIEW_EVENT, onXpPreview);
    };
  }, [reduceMotion]);

  const handleArrive = (orb: OrbSpec) => {
    if (orb.kind === 'preview') {
      setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
      return;
    }
    if (orb.kind === 'meta') {
      settleMetaOrb({ amount: orb.value, originRect: null, dailyXp: orb.dailyXp });
      setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
      return;
    }
    window.dispatchEvent(new CustomEvent(XP_ORB_LANDED_EVENT, { detail: { amount: orb.value } }));
    setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
  };

  if (orbs.length === 0) return null;

  return createPortal(
    <div className="xp-orb-layer" aria-hidden>
      <AnimatePresence>
        {orbs.map((orb) => (
          <motion.span
            key={orb.id}
            className={
              orb.kind === 'meta'
                ? 'xp-orb-layer__orb xp-orb-layer__orb--meta'
                : orb.kind === 'preview'
                  ? 'xp-orb-layer__orb xp-orb-layer__orb--preview'
                  : 'xp-orb-layer__orb'
            }
            style={{ left: orb.originX, top: orb.originY }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{
              x: [0, orb.arcDx, orb.dx],
              y: [0, orb.arcDy, orb.dy],
              opacity: [0, 1, 0.9],
              scale: [0.4, 1, 0.7],
            }}
            transition={{
              duration:
                orb.kind === 'preview'
                  ? 0.9
                  : orb.kind === 'meta'
                    ? META_ORB_TRAVEL_SEC
                    : ORB_TRAVEL_SEC,
              delay: orb.delay,
              ease: ['easeOut', 'easeIn'],
            }}
            onAnimationComplete={() => handleArrive(orb)}
          />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

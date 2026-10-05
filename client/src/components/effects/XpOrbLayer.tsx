import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  XP_EARNED_EVENT,
  XP_PREVIEW_EVENT,
  XP_ORB_LANDED_EVENT,
  ACTIVITY_META_ORB_EVENT,
  ACTIVITY_META_ORB_LANDED_EVENT,
  XP_PER_ORB,
  XP_BAR_TARGET_ATTR,
  ACTIVITY_META_TARGET_ATTR,
  type XpEarnedDetail,
  type XpPreviewDetail,
  type ActivityMetaOrbDetail,
} from '@/lib/xp-orbs';
import { emitDailyActivityMetaUpdated } from '@/lib/daily-activity-meta-events';
import { resolveXpBarTargetEl } from '@/lib/xp-bar-target-registry';
import { FloatingRewardAmount } from './FloatingRewardAmount';

/** Teto de bolinhas por leva — ganhos grandes escalam valor por bolinha. */
const MAX_ORBS = 14;
const ORB_TRAVEL_SEC = 0.72;
const META_ORB_TRAVEL_SEC = 0.95;
const ORB_STAGGER_SEC = 0.055;

interface OrbSpec {
  id: string;
  kind: 'xp' | 'preview' | 'activity-meta';
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  arcDx: number;
  arcDy: number;
  delay: number;
  value: number;
  dailyMeta?: ActivityMetaOrbDetail['dailyMeta'];
}

let seq = 0;

interface XpAmountSpec { id: string; amount: number; x: number; y: number }

function XpAmountPopup({ item, reduceMotion, onExpire }: {
  item: XpAmountSpec; reduceMotion: boolean; onExpire: (id: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onExpire(item.id), reduceMotion ? 1_400 : 2_400);
    return () => window.clearTimeout(timer);
  }, [item.id, onExpire, reduceMotion]);
  return (
    <span className="xp-orb-layer__amount" style={{ left: item.x, top: item.y }}>
      <FloatingRewardAmount amount={item.amount} rewardType="xp" suffix=" XP" reduceMotion={reduceMotion} />
    </span>
  );
}

function resolveTargetPoint(): { x: number; y: number } {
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

function originFromDetail(originRect: ActivityMetaOrbDetail['originRect']): { x: number; y: number } {
  if (originRect) {
    return {
      x: originRect.left + originRect.width / 2,
      y: originRect.top + originRect.height / 2,
    };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

function settleActivityMetaOrb(detail: ActivityMetaOrbDetail): void {
  if (detail.dailyMeta) {
    emitDailyActivityMetaUpdated({
      dayKey: detail.dailyMeta.dayKey,
      activityPoints: detail.dailyMeta.activityPoints,
      target: detail.dailyMeta.target,
    });
  }
  window.dispatchEvent(
    new CustomEvent(ACTIVITY_META_ORB_LANDED_EVENT, {
      detail: { amount: detail.amount, dailyMeta: detail.dailyMeta },
    }),
  );
}

/**
 * Camada global de bolinhas: XP → TopNavbar; pontos → Meta de Atividade.
 */
export function XpOrbLayer() {
  const [orbs, setOrbs] = useState<OrbSpec[]>([]);
  const [amounts, setAmounts] = useState<XpAmountSpec[]>([]);
  const reduceMotion = Boolean(useReducedMotion());
  const expireAmount = useCallback((id: string) => setAmounts((current) => current.filter((item) => item.id !== id)), []);

  useEffect(() => {
    const onXpEarned = (event: Event) => {
      const detail = (event as CustomEvent<XpEarnedDetail>).detail;
      const amount = detail?.amount ?? 0;
      if (amount <= 0) return;
      if (detail.showAmount && detail.originRect) {
        seq += 1;
        const rect = detail.originRect;
        const item = {
          id: `xp-amount-${seq}`, amount,
          x: Math.max(60, Math.min(window.innerWidth - 60, rect.left + rect.width / 2)),
          y: Math.max(84, Math.min(window.innerHeight - 48, rect.top - 8)),
        };
        setAmounts((current) => [...current, item].slice(-4));
      }
      if (reduceMotion) {
        window.dispatchEvent(new CustomEvent(XP_ORB_LANDED_EVENT, { detail: { amount } }));
        return;
      }

      const origin = originFromDetail(detail.originRect);
      const target = resolveTargetPoint();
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

    const onActivityMetaOrb = (event: Event) => {
      const detail = (event as CustomEvent<ActivityMetaOrbDetail>).detail;
      if (!detail) return;
      if (reduceMotion) {
        settleActivityMetaOrb(detail);
        return;
      }
      const origin = originFromDetail(detail.originRect);
      const metaTarget = document.querySelector(`[${ACTIVITY_META_TARGET_ATTR}]`);
      const targetRect = metaTarget?.getBoundingClientRect();
      const target = targetRect && targetRect.width > 0 && targetRect.height > 0
        ? { x: targetRect.left + targetRect.width / 2, y: targetRect.top + targetRect.height / 2 }
        : resolveTargetPoint();
      seq += 1;
      setOrbs((prev) => [
        ...prev,
        {
          id: `meta-orb-${seq}`,
          kind: 'activity-meta',
          originX: origin.x,
          originY: origin.y,
          dx: target.x - origin.x,
          dy: target.y - origin.y,
          arcDx: (Math.random() - 0.5) * 40,
          arcDy: -Math.abs(80 + Math.random() * 40),
          delay: 0.12,
          value: detail.amount,
          dailyMeta: detail.dailyMeta,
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
    window.addEventListener(ACTIVITY_META_ORB_EVENT, onActivityMetaOrb);
    window.addEventListener(XP_PREVIEW_EVENT, onXpPreview);
    return () => {
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(ACTIVITY_META_ORB_EVENT, onActivityMetaOrb);
      window.removeEventListener(XP_PREVIEW_EVENT, onXpPreview);
    };
  }, [reduceMotion]);

  const handleArrive = (orb: OrbSpec) => {
    if (orb.kind === 'preview') {
      setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
      return;
    }
    if (orb.kind === 'activity-meta') {
      settleActivityMetaOrb({ amount: orb.value, originRect: null, dailyMeta: orb.dailyMeta });
      setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
      return;
    }
    window.dispatchEvent(new CustomEvent(XP_ORB_LANDED_EVENT, { detail: { amount: orb.value } }));
    setOrbs((prev) => prev.filter((item) => item.id !== orb.id));
  };

  if (orbs.length === 0 && amounts.length === 0) return null;

  return createPortal(
    <div className="xp-orb-layer" aria-hidden>
      {amounts.map((item) => <XpAmountPopup key={item.id} item={item} reduceMotion={reduceMotion} onExpire={expireAmount} />)}
      <AnimatePresence>
        {orbs.map((orb) => (
          <motion.span
            key={orb.id}
            className={
              orb.kind === 'activity-meta'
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
                  : orb.kind === 'activity-meta'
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

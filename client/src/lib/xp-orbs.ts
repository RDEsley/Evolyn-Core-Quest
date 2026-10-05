/** XP anima até a barra real do TopNavbar. A Meta de Atividade usa outro evento. */
export const XP_EARNED_EVENT = 'abdoria:xp-earned';
export const XP_PREVIEW_EVENT = 'evolyn:xp-preview';
export const XP_ORB_LANDED_EVENT = 'abdoria:xp-orb-landed';
export const ACTIVITY_META_TARGET_ATTR = 'data-activity-meta-target';
export const XP_BAR_TARGET_ATTR = 'data-xp-bar-target';
export type XpOrbTarget = 'navbar';

export const ACTIVITY_META_ORB_EVENT = 'evolyn:activity-meta-orb';
export const ACTIVITY_META_ORB_LANDED_EVENT = 'evolyn:activity-meta-orb-landed';

export const XP_PER_ORB = 5;

export interface XpEarnedOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface XpEarnedDetail {
  amount: number;
  originRect: XpEarnedOriginRect | null;
  target?: XpOrbTarget;
  /** Mostra o valor confirmado acima da origem, além do voo até a barra. */
  showAmount?: boolean;
}

export interface XpPreviewDetail {
  originRect: XpEarnedOriginRect | null;
}

export interface XpOrbLandedDetail {
  amount: number;
}

export interface ActivityMetaOrbDetail {
  amount: number;
  originRect: XpEarnedOriginRect | null;
  dailyMeta?: {
    dayKey: string;
    activityPoints: number;
    target: number;
  };
}

export interface ActivityMetaOrbLandedDetail {
  amount: number;
  dailyMeta?: ActivityMetaOrbDetail['dailyMeta'];
}

export function captureXpOrigin(originEl?: Element | null): XpEarnedOriginRect | null {
  const rect = originEl?.getBoundingClientRect();
  return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
}

export function emitXpEarned(
  amount: number,
  origin?: Element | XpEarnedOriginRect | null,
  target: XpOrbTarget = 'navbar',
  feedback?: { showAmount?: boolean },
): void {
  const rounded = Math.round(amount);
  if (!Number.isFinite(rounded) || rounded <= 0) return;
  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);
  window.dispatchEvent(
    new CustomEvent<XpEarnedDetail>(XP_EARNED_EVENT, {
      detail: { amount: rounded, originRect, target, ...(feedback?.showAmount ? { showAmount: true } : {}) },
    }),
  );
}

/** Pontos reais da Meta, sem relação com a quantidade de XP animada no HUD. */
export function emitActivityMetaOrb(
  amount: number,
  origin?: Element | XpEarnedOriginRect | null,
  dailyMeta?: ActivityMetaOrbDetail['dailyMeta'],
): void {
  const rounded = Math.max(0, Math.round(amount));
  if (rounded <= 0) return;
  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);
  window.dispatchEvent(
    new CustomEvent<ActivityMetaOrbDetail>(ACTIVITY_META_ORB_EVENT, {
      detail: { amount: rounded, originRect, dailyMeta },
    }),
  );
}

export function emitXpPreview(origin?: Element | XpEarnedOriginRect | null): void {
  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);
  window.dispatchEvent(new CustomEvent<XpPreviewDetail>(XP_PREVIEW_EVENT, { detail: { originRect } }));
}

/** Ganho de XP em qualquer lugar do app: a barra de XP do topo anima em
    bolinhas convergindo até ela (estilo Minecraft) em vez de saltar direto
    pro valor novo — ver XpOrbLayer e GameHud. */
export const XP_EARNED_EVENT = 'abdoria:xp-earned';
/** Feedback visual imediato enquanto o ganho autoritativo ainda está em trânsito. */
export const XP_PREVIEW_EVENT = 'evolyn:xp-preview';
/** Disparado a cada bolinha que "chega" na barra — quem desenha a barra usa
    isso pra só subir o preenchimento na chegada, na ordem certa. */
export const XP_ORB_LANDED_EVENT = 'abdoria:xp-orb-landed';
/** Atributo no CTA do presente da meta diária — alvo das orbs de XP de atividade. */
export const DAILY_XP_META_TARGET_ATTR = 'data-daily-xp-meta-target';

/** Atributo no nó da barra de XP real (TopNavbar) — o alvo das bolinhas. */
export const XP_BAR_TARGET_ATTR = 'data-xp-bar-target';

export type XpOrbTarget = 'navbar' | 'daily-meta';

/** Bolinha roxa da Meta diária (uma por conclusão de atividade). */
export const META_ORB_EVENT = 'evolyn:meta-orb';
export const META_ORB_LANDED_EVENT = 'evolyn:meta-orb-landed';

/** 1 bolinha "vale" essa quantidade de XP — resto pequeno de ganhos que não
    dividem certinho vai todo pra última bolinha da leva. */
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
  /** Onde a animação deve pousar — padrão navbar. */
  target?: XpOrbTarget;
}

export interface XpPreviewDetail {
  originRect: XpEarnedOriginRect | null;
}

export interface XpOrbLandedDetail {
  amount: number;
}

export interface MetaOrbDetail {
  amount: number;
  originRect: XpEarnedOriginRect | null;
  /** Quando a bolinha pousa, aplica o update autoritativo da meta. */
  dailyXp?: {
    dayKey: string;
    activityXp: number;
    cap: number;
  };
}

export interface MetaOrbLandedDetail {
  amount: number;
  dailyXp?: MetaOrbDetail['dailyXp'];
}

/**
 * Dispara o ganho de XP pro HUD animar. As bolinhas saem de `originEl`
 * (centro do elemento — ex.: o item EXP Instantâneo usado) ou do centro da
 * tela quando omitido, e convergem pra barra de XP no topo. A barra só sobe
 * conforme cada bolinha chega (XpOrbLayer dispara XP_ORB_LANDED_EVENT).
 */
export function captureXpOrigin(originEl?: Element | null): XpEarnedOriginRect | null {
  const rect = originEl?.getBoundingClientRect();
  return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
}

export function emitXpEarned(
  amount: number,
  origin?: Element | XpEarnedOriginRect | null,
  target: XpOrbTarget = 'navbar',
): void {
  const rounded = Math.round(amount);
  if (rounded <= 0) return;

  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);

  window.dispatchEvent(
    new CustomEvent<XpEarnedDetail>(XP_EARNED_EVENT, {
      detail: { amount: rounded, originRect, target },
    }),
  );
}

/** Uma bolinha roxa/rosa até a Meta diária — independente das orbs de XP do nível. */
export function emitMetaOrb(
  amount: number,
  origin?: Element | XpEarnedOriginRect | null,
  dailyXp?: MetaOrbDetail['dailyXp'],
): void {
  const rounded = Math.max(0, Math.round(amount));
  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);
  window.dispatchEvent(
    new CustomEvent<MetaOrbDetail>(META_ORB_EVENT, {
      detail: { amount: rounded, originRect, dailyXp },
    }),
  );
}

export function emitXpPreview(origin?: Element | XpEarnedOriginRect | null): void {
  const originRect = origin instanceof Element ? captureXpOrigin(origin) : (origin ?? null);
  window.dispatchEvent(
    new CustomEvent<XpPreviewDetail>(XP_PREVIEW_EVENT, {
      detail: { originRect },
    }),
  );
}

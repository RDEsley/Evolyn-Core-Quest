/**
 * Registro do alvo das XP orbs (`data-xp-bar-target`).
 * Prioridade maior vence — TopNavbar permanente > TransientRewardHud.
 * Evita dois alvos ativos e documenta o fallback quando a navbar some.
 */

export const XP_BAR_TARGET_PRIORITY = {
  /** TopNavbar / GameHud permanente. */
  navbar: 100,
  /** HUD temporário em rotas full-screen sem navbar. */
  transient: 40,
} as const;

interface RegisteredTarget {
  el: HTMLElement;
  priority: number;
}

const targets = new Map<HTMLElement, number>();

export function registerXpBarTarget(
  el: HTMLElement | null,
  priority: number = XP_BAR_TARGET_PRIORITY.navbar,
): () => void {
  if (!el) return () => undefined;
  targets.set(el, priority);
  el.setAttribute('data-xp-bar-target', '');
  return () => {
    targets.delete(el);
    if (!targets.has(el)) el.removeAttribute('data-xp-bar-target');
  };
}

/** Elemento de maior prioridade (ou null se ninguém registrou). */
export function resolveXpBarTargetEl(): HTMLElement | null {
  let best: RegisteredTarget | null = null;
  for (const [el, priority] of targets) {
    if (!el.isConnected) {
      targets.delete(el);
      continue;
    }
    if (!best || priority > best.priority) best = { el, priority };
  }
  return best?.el ?? null;
}

export function hasNavbarXpBarTarget(): boolean {
  for (const [, priority] of targets) {
    if (priority >= XP_BAR_TARGET_PRIORITY.navbar) return true;
  }
  return false;
}

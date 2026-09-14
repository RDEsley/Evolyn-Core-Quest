/**
 * Lógica pura do teaser de missão na Home — testável sem DOM.
 * Garante que um claim confirmado não reexibe "Coletar" enquanto o pai
 * ainda envia o mesmo featured.id.
 */

export type HomeQuestFeatured = {
  id: string;
  claimed: boolean;
  progress: number;
  goal: number;
};

export type HomeQuestTeaserPhase = 'loading' | 'waiting-next' | 'empty' | 'quest';

export type HomeQuestTeaserResolved = {
  phase: HomeQuestTeaserPhase;
  /** true somente quando a UI pode mostrar o botão Coletar. */
  canClaim: boolean;
  /** Quest efetiva para render (quando phase === 'quest'). */
  quest: HomeQuestFeatured | null;
};

export function resolveHomeQuestTeaserState(input: {
  ready: boolean;
  featured: HomeQuestFeatured | null | undefined;
  stickyClaimedId: string | null;
  local: HomeQuestFeatured | null | undefined;
}): HomeQuestTeaserResolved {
  if (!input.ready) {
    return { phase: 'loading', canClaim: false, quest: null };
  }

  // Claim confirmado + props ainda com o mesmo ID → nunca reabrir Coletar.
  if (input.stickyClaimedId && input.featured?.id === input.stickyClaimedId) {
    return { phase: 'waiting-next', canClaim: false, quest: null };
  }

  // Quando o pai já trouxe outra missão, ela vence o override local da anterior
  // no mesmo render (sem frame vazio entre snapshots).
  const parentHasNextQuest =
    Boolean(input.stickyClaimedId) && input.featured != null && input.featured.id !== input.stickyClaimedId;
  const quest = parentHasNextQuest
    ? (input.featured ?? null)
    : input.local === undefined
      ? (input.featured ?? null)
      : input.local;
  const effectivelyClaimed = Boolean(quest?.claimed) || (quest != null && input.stickyClaimedId === quest.id);

  if (!quest || effectivelyClaimed) {
    return { phase: 'empty', canClaim: false, quest: null };
  }

  const canClaim = quest.progress >= quest.goal && !quest.claimed && input.stickyClaimedId !== quest.id;

  return { phase: 'quest', canClaim, quest };
}

/** Após claim bem-sucedido: sticky permanece mesmo se um evento externo limpar `local`. */
export function stickyClaimSurvivesQuestsChanged(stickyClaimedId: string | null): boolean {
  return stickyClaimedId != null;
}

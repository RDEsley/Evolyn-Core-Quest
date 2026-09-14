/**
 * Swipe lateral entre páginas do menu inferior — temporariamente desativado.
 * Mantém a API (setSwipeNode / enterFrom) para o AppLayout não quebrar.
 */
const noopSetSwipeNode = (_node: HTMLElement | null) => {
  void _node;
  /* no-op: lateral page swipe temporarily disabled */
};

export function usePrimaryNavSwipe() {
  return {
    setSwipeNode: noopSetSwipeNode,
    enterFrom: 0,
  };
}

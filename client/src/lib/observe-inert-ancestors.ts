/** O fundo de um overlay fica inert; aria-hidden sozinho também pode ser arte decorativa. */
export function observeInertAncestors(element: HTMLElement, onChange: (blocked: boolean) => void): () => void {
  let previous: boolean | null = null;
  const sync = () => {
    const blocked = Boolean(element.closest('[inert]'));
    if (blocked === previous) return;
    previous = blocked;
    onChange(blocked);
  };
  const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(sync);
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    observer?.observe(node, { attributes: true, attributeFilter: ['inert'] });
  }
  sync();
  return () => observer?.disconnect();
}

const owners = new Set<symbol>();
let previous: { value: string; priority: string } | null = null;

/** Shared by every overlay: closing a lower layer must not restore a stale lock. */
export function acquireBodyScrollLock(): () => void {
  const owner = Symbol('body-scroll-lock');
  if (owners.size === 0) {
    previous = {
      value: document.body.style.getPropertyValue('overflow'),
      priority: document.body.style.getPropertyPriority('overflow'),
    };
    document.body.style.setProperty('overflow', 'hidden');
  }
  owners.add(owner);
  return () => {
    if (!owners.delete(owner) || owners.size !== 0 || !previous) return;
    if (previous.value) document.body.style.setProperty('overflow', previous.value, previous.priority);
    else document.body.style.removeProperty('overflow');
    previous = null;
  };
}

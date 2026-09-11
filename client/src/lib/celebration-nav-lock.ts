/** Lock de navegação durante celebrações fullscreen (compatível com BrowserRouter). */

const EVENT = 'evolyn:celebration-nav-lock';
let locked = false;
const listeners = new Set<() => void>();

function notify() {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { locked } }));
  for (const listener of listeners) listener();
}

export function isCelebrationNavLocked(): boolean {
  return locked;
}

export function setCelebrationNavLocked(next: boolean): void {
  if (locked === next) return;
  locked = next;
  notify();
}

export function subscribeCelebrationNavLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const CELEBRATION_NAV_LOCK_EVENT = EVENT;

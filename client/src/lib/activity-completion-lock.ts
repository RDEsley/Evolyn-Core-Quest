/** Serializa a coreografia de conclusão de atividades (uma por vez). */

let locked = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function isActivityCompletionLocked(): boolean {
  return locked;
}

/** Retorna false se outra conclusão já está em andamento. */
export function acquireActivityCompletionLock(): boolean {
  if (locked) return false;
  locked = true;
  notify();
  return true;
}

export function releaseActivityCompletionLock(): void {
  if (!locked) return;
  locked = false;
  notify();
}

export function subscribeActivityCompletionLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

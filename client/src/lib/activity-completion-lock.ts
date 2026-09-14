/**
 * Micro-lock de interação entre cards de atividade (~200–400 ms).
 * Não depende de voos de XP/meta — só serializa o início da conclusão.
 */

let locked = false;
let ownerKey: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function isActivityCompletionLocked(): boolean {
  return locked;
}

/** Chave dona do lock (ocorrência/card em conclusão); os demais ficam dimmed. */
export function getActivityCompletionLockOwner(): string | null {
  return ownerKey;
}

/** Retorna false se outra conclusão já está em andamento. */
export function acquireActivityCompletionLock(key?: string): boolean {
  if (locked) return false;
  locked = true;
  ownerKey = key ?? null;
  notify();
  return true;
}

export function releaseActivityCompletionLock(): void {
  if (!locked) return;
  locked = false;
  ownerKey = null;
  notify();
}

export function subscribeActivityCompletionLock(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

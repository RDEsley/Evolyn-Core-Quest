import { useSyncExternalStore } from 'react';
import { DEFAULT_PET_ID, resolvePetId, type PetId } from '@shared/pets';

/**
 * Pet escolhido pela conta, disponível para qualquer tela (loading, avisos, tutorial).
 * Fica salvo no aparelho para aparecer já no carregamento, antes do login responder.
 */
const STORAGE_KEY = 'evolyn:pet';
const listeners = new Set<() => void>();

function readStored(): PetId {
  try {
    return resolvePetId(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PET_ID;
  }
}

let current: PetId = typeof window === 'undefined' ? DEFAULT_PET_ID : readStored();

export function getCurrentPet(): PetId {
  return current;
}

/** Ao sair da conta: o próximo login no aparelho não herda o pet de outra pessoa. */
export function clearCurrentPet(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sem armazenamento */
  }
  if (current === DEFAULT_PET_ID) return;
  current = DEFAULT_PET_ID;
  listeners.forEach((listener) => listener());
}

export function setCurrentPet(next: unknown): void {
  const id = resolvePetId(next);
  if (id === current) return;
  current = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* modo privado: fica só em memória */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePetId(): PetId {
  return useSyncExternalStore(subscribe, getCurrentPet, () => DEFAULT_PET_ID);
}


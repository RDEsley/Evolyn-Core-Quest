import { useSyncExternalStore } from 'react';
import { DEFAULT_PET_ID, resolvePetId, type PetCondition, type PetId } from '@shared/pets';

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

/** Estado do pet pela atividade da conta (o Início calcula; vale para o app inteiro). */
let condition: PetCondition = 'ok';
const conditionListeners = new Set<() => void>();

export function setPetCondition(next: PetCondition): void {
  if (next === condition) return;
  condition = next;
  conditionListeners.forEach((listener) => listener());
}

function subscribeCondition(listener: () => void) {
  conditionListeners.add(listener);
  return () => conditionListeners.delete(listener);
}

export function usePetCondition(): PetCondition {
  return useSyncExternalStore(subscribeCondition, () => condition, () => 'ok' as PetCondition);
}

/**
 * Conquistas que fazem o pet reagir em qualquer tela:
 * - `celebrate`: concluiu algo (bloco da rotina, refeição);
 * - `milestone`: marco (dia completo, semana garantida, fim do treino). Pet pago faz a assinatura.
 * Quem conclui algo hoje está ativo: o pet deixa de estar triste na hora.
 */
export type PetEvent = 'celebrate' | 'milestone';

const eventListeners = new Set<(event: PetEvent) => void>();

export function emitPetEvent(event: PetEvent): void {
  setPetCondition('ok');
  eventListeners.forEach((listener) => listener(event));
}

export function subscribePetEvents(listener: (event: PetEvent) => void): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

/** Som do pet (violino do Violinista). Começa desligado; vale só neste aparelho. */
const PET_SOUND_KEY = 'evolyn:pet-sound';
let petSound: boolean | null = null;
const soundListeners = new Set<() => void>();

export function getPetSound(): boolean {
  if (petSound === null) {
    try {
      petSound = localStorage.getItem(PET_SOUND_KEY) === '1';
    } catch {
      petSound = false;
    }
  }
  return petSound;
}

export function setPetSound(on: boolean): void {
  petSound = on;
  try {
    if (on) localStorage.setItem(PET_SOUND_KEY, '1');
    else localStorage.removeItem(PET_SOUND_KEY);
  } catch {
    // Sem armazenamento: vale até fechar o app.
  }
  soundListeners.forEach((listener) => listener());
}

function subscribeSound(listener: () => void) {
  soundListeners.add(listener);
  return () => soundListeners.delete(listener);
}

export function usePetSound(): boolean {
  return useSyncExternalStore(subscribeSound, getPetSound, () => false);
}

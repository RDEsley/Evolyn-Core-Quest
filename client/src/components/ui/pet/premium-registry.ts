import { useEffect, useSyncExternalStore } from 'react';
import type { PetId } from '@shared/pets';
import { isPremiumPet } from '../pet-moods';
import type { PetArtContext, PetBuild } from './layers';

type PremiumModule = typeof import('./premium-art');

/**
 * O desenho dos pets pagos fica num pedaço separado do app e só carrega quando
 * um deles aparece. Até lá, o pet aparece no desenho base (instantes).
 */
let premium: PremiumModule | null = null;
let loading: Promise<PremiumModule> | null = null;
const listeners = new Set<() => void>();

export function loadPremiumArt(): Promise<PremiumModule> {
  loading ??= import('./premium-art').then((mod) => {
    premium = mod;
    listeners.forEach((listener) => listener());
    return mod;
  });
  return loading;
}

export function buildPremium(ctx: PetArtContext): PetBuild | null {
  return premium?.buildPremiumLayers(ctx) ?? null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Pede o desenho completo quando um pet pago aparece; re-renderiza quando chega. */
export function usePremiumArt(pet: PetId): boolean {
  const ready = useSyncExternalStore(subscribe, () => premium !== null, () => false);
  const needed = isPremiumPet(pet);
  useEffect(() => {
    if (needed && !ready) void loadPremiumArt();
  }, [needed, ready]);
  return ready;
}

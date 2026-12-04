import type { PetId } from '@shared/pets';
import type { BrotoMood, PetAccessory, PetScene } from './pet-moods';
import { buildBaseLayers } from './pet/designs';
import type { PetArtContext, PetBuild, PetLayer, PetPlay } from './pet/layers';
import { ArtDefs, makeIds } from './pet/parts';
import { buildPremium } from './pet/premium-registry';

export type { BrotoMood, PetAccessory, PetScene } from './pet-moods';
export type { PetBuild, PetLayer, PetPlay } from './pet/layers';

/** Monta as camadas de um pet. Pago: desenho completo se já carregou, senão o base. */
export function buildPetLayers(ctx: PetArtContext): PetBuild {
  return buildPremium(ctx) ?? buildBaseLayers(ctx);
}

const ORDER: Record<PetLayer['group'], number> = { back: 0, char: 1, front: 2, fx: 3 };

/** Camadas na ordem de pintura (o que vem antes fica atrás). */
export function orderedLayers(layers: readonly PetLayer[]): PetLayer[] {
  return [...layers].sort((a, b) => ORDER[a.group] - ORDER[b.group]);
}

interface PetArtProps {
  pet: PetId;
  mood?: BrotoMood;
  accessory?: PetAccessory;
  /** Cena da tela: liga o suor do treino e os efeitos exclusivos dos pets lendários. */
  scene?: PetScene;
  /** Prefixo único para os ids de gradiente (vários pets na mesma tela). */
  uid: string;
  blink?: boolean;
  gaze?: number;
  play?: PetPlay;
}

/**
 * Desenho estático de um pet, num `<svg>` só (listas, "reduzir movimento") e nas imagens
 * geradas (avisos e compartilhamento). O pet animado usa as mesmas camadas (ver `Broto`).
 */
export function PetArt({ pet, mood = 'happy', accessory = 'none', scene, uid, blink = false, gaze = 0, play = 'off' }: PetArtProps) {
  const build = buildPetLayers({ pet, mood, accessory, scene, blink, gaze, play });
  const ids = makeIds(uid);
  return (
    <>
      <ArtDefs ids={ids} palette={build.palette} />
      {orderedLayers(build.layers).map((layer) => (
        <g key={layer.key}>{layer.render(ids)}</g>
      ))}
    </>
  );
}

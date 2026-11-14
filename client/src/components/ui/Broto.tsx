import { useId, type CSSProperties } from 'react';
import type { PetId } from '@shared/pets';
import { usePetId } from '@/lib/pet-store';
import { PetArt, type BrotoMood, type PetAccessory } from './PetArt';

export type { BrotoMood, PetAccessory } from './PetArt';

interface BrotoProps {
  mood?: BrotoMood;
  /** Largura em pixels; a altura acompanha a proporção do desenho. */
  size?: number;
  /** Respira, balança as folhas e pisca. Desligado sozinho com "reduzir movimento". */
  animated?: boolean;
  className?: string;
  /** Sem título o desenho é decorativo e some para leitores de tela. */
  title?: string;
  /** Sem `pet`, mostra o pet escolhido pela conta. */
  pet?: PetId;
  /** Algo nas mãos, como o halter no Treino. */
  accessory?: PetAccessory;
}

/** O assistente do Evolyn. Mostra o pet escolhido pela pessoa em qualquer tela. */
export function Broto({ mood = 'happy', size = 96, animated = true, className = '', title, pet, accessory = 'none' }: BrotoProps) {
  const uid = useId().replace(/:/g, '');
  const chosen = usePetId();
  const petId = pet ?? chosen;

  return (
    <span
      className={`broto broto--${mood} broto--pet-${petId}${animated ? ' broto--animated' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--broto-size': `${size}px` } as CSSProperties}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 120 132" width="100%" height="100%" focusable="false">
        <PetArt pet={petId} mood={mood} accessory={accessory} uid={uid} />
      </svg>
    </span>
  );
}

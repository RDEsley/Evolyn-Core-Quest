import { useEffect, useId, useState, type CSSProperties } from 'react';
import type { PetId } from '@shared/pets';
import { usePetId } from '@/lib/pet-store';
import { PetArt } from './PetArt';
import { PET_IDLE_EXPRESSIONS, SCENE_ACCESSORY, type BrotoMood, type PetAccessory, type PetScene } from './pet-moods';

export type { BrotoMood, PetAccessory, PetScene } from './pet-moods';

interface BrotoProps {
  mood?: BrotoMood;
  /** Largura em pixels; a altura acompanha a proporção do desenho. */
  size?: number;
  /** Respira, balança as folhas, pisca e faz caretas de vez em quando. Desligado sozinho com "reduzir movimento". */
  animated?: boolean;
  className?: string;
  /** Sem título o desenho é decorativo e some para leitores de tela. */
  title?: string;
  /** Sem `pet`, mostra o pet escolhido pela conta. */
  pet?: PetId;
  /** Algo nas mãos, como o halter no Treino. */
  accessory?: PetAccessory;
  /** Cena da tela (Rotina, Treino, Alimentação): o pet segura algo e se move de acordo. */
  scene?: PetScene;
  /** Desliga as caretas automáticas (ex.: quando a tela controla o humor). */
  idle?: boolean;
}

const IDLE_FIRST_MS = 3500;
const IDLE_GAP_MS = [5500, 9000] as const;
const IDLE_HOLD_MS = 1700;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Faz o pet trocar de expressão sozinho, uma por vez, e voltar ao humor da tela. */
function useIdleExpression(pet: PetId, mood: BrotoMood, enabled: boolean): BrotoMood {
  const [expression, setExpression] = useState<BrotoMood | null>(null);
  useEffect(() => {
    setExpression(null);
    if (!enabled || mood !== 'happy' || prefersReducedMotion()) return undefined;
    const options = PET_IDLE_EXPRESSIONS[pet];
    let index = Math.floor(Math.random() * options.length);
    let timer = 0;
    const schedule = (delay: number) => {
      timer = window.setTimeout(() => {
        index = (index + 1) % options.length;
        setExpression(options[index]!);
        timer = window.setTimeout(() => {
          setExpression(null);
          schedule(IDLE_GAP_MS[0] + Math.random() * (IDLE_GAP_MS[1] - IDLE_GAP_MS[0]));
        }, IDLE_HOLD_MS);
      }, delay);
    };
    schedule(IDLE_FIRST_MS + Math.random() * 2000);
    return () => window.clearTimeout(timer);
  }, [pet, mood, enabled]);
  return expression ?? mood;
}

/** O assistente do Evolyn. Mostra o pet escolhido pela pessoa em qualquer tela. */
export function Broto({
  mood = 'happy',
  size = 96,
  animated = true,
  className = '',
  title,
  pet,
  accessory,
  scene,
  idle = true,
}: BrotoProps) {
  const uid = useId().replace(/:/g, '');
  const chosen = usePetId();
  const petId = pet ?? chosen;
  const shown = useIdleExpression(petId, mood, animated && idle);

  return (
    <span
      className={`broto broto--${shown} broto--pet-${petId}${scene ? ` broto--scene-${scene}` : ''}${animated ? ' broto--animated' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--broto-size': `${size}px` } as CSSProperties}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 120 132" width="100%" height="100%" focusable="false">
        <PetArt pet={petId} mood={shown} accessory={accessory ?? (scene ? SCENE_ACCESSORY[scene] : 'none')} scene={scene} uid={uid} />
      </svg>
    </span>
  );
}

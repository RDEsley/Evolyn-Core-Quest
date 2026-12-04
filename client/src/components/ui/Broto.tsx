import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import type { PetId } from '@shared/pets';
import { getPetSound, usePetCondition, usePetId } from '@/lib/pet-store';
import { playPetViolin, unlockAudioContext } from '@/lib/sounds';
import { PetArt, buildPetLayers, orderedLayers } from './PetArt';
import { PET_MOTION, SCENE_ACCESSORY, type BrotoMood, type PetAccessory, type PetScene } from './pet-moods';
import type { PetLayer } from './pet/layers';
import { ArtDefs, makeIds, type Palette } from './pet/parts';
import { usePremiumArt } from './pet/premium-registry';
import { usePetVisible, usePrefersReducedMotion } from './pet/pet-runtime';
import { usePetController, type PetBurst, type PetState } from './pet/usePetController';

export type { BrotoMood, PetAccessory, PetScene } from './pet-moods';

interface BrotoProps {
  /** Humor que a tela pede. Sem humor, o pet do usuário mostra como anda (triste ou cansado). */
  mood?: BrotoMood;
  /** Largura em pixels; a altura acompanha a proporção do desenho. */
  size?: number;
  /** Respira, pisca, mexe as folhas e faz gestos. Desligado sozinho com "reduzir movimento". */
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
  /** Gestos e caretas sozinho (desligue quando a tela controla o humor). */
  idle?: boolean;
  /**
   * O pet da pessoa (Início, cabeçalhos, Perfil): fica triste ou cansado com dias parados,
   * reage ao toque e comemora as conquistas do app.
   */
  companion?: boolean;
  /** Reage ao toque. Padrão: igual a `companion`. */
  interactive?: boolean;
  /** Comemora as conquistas do app. Padrão: igual a `companion`. */
  reacts?: boolean;
  /** Vitrine da loja: um pet pago repete a animação assinatura. */
  perform?: boolean;
}

const VIEW_W = 120;
const VIEW_H = 132;

function pct(value: number, total: number): string {
  return `${((value / total) * 100).toFixed(2)}%`;
}

function originStyle(layer: PetLayer): CSSProperties | undefined {
  if (!layer.origin) return undefined;
  return { transformOrigin: `${pct(layer.origin[0], VIEW_W)} ${pct(layer.origin[1], VIEW_H)}` };
}

/** Número fixo a partir de um texto (fase da respiração, partículas): o mesmo a cada render. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seeded(seed: number) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function LayerSvg({ layer, uid, palette }: { layer: PetLayer; uid: string; palette: Palette }) {
  const ids = makeIds(`${uid}${layer.key}`);
  const svg = (
    <svg
      className={`broto__layer${layer.anim ? ` broto__layer--${layer.anim}` : ''}`}
      viewBox="0 0 120 132"
      style={layer.pose ? undefined : originStyle(layer)}
      focusable="false"
      aria-hidden="true"
    >
      <ArtDefs ids={ids} palette={palette} />
      {layer.render(ids)}
    </svg>
  );
  if (!layer.pose) return svg;
  return (
    <span className={`broto__part broto__part--${layer.pose}`} style={originStyle(layer)}>
      {svg}
    </span>
  );
}

const BURST_COUNT: Record<PetBurst, number> = { hearts: 5, stars: 6, confetti: 14, notes: 7, sparks: 12, wisps: 8 };
const CONFETTI = ['#4cc06c', '#ffd34d', '#ff5d8f', '#4dd6ff', '#a78bfa'];

function particleShape(kind: PetBurst, index: number): ReactNode {
  switch (kind) {
    case 'hearts':
      return <path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3.1A4.6 4.6 0 0 1 20 10c0 5.8-8 11-8 11z" fill="#ff5d8f" />;
    case 'stars':
      return <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z" fill="#ffd34d" />;
    case 'confetti':
      return <rect x="8" y="4" width="8" height="16" rx="2" fill={CONFETTI[index % CONFETTI.length]} />;
    case 'notes':
      return index % 2 === 0 ? (
        <path d="M15 3v11.2a3.6 3.6 0 1 1-2-3.2V6.4L9 7.6V3.8z" fill="#f5b942" stroke="#3b2f63" strokeWidth="0.8" />
      ) : (
        <path d="M9 4l10-2v12.2a3.2 3.2 0 1 1-2-3V6.2l-6 1.2v8.8a3.2 3.2 0 1 1-2-3z" fill="#7c5cff" stroke="#2b2148" strokeWidth="0.6" />
      );
    case 'sparks':
      return (
        <>
          <circle cx="12" cy="12" r="7" fill="#fff6b0" opacity="0.45" />
          <circle cx="12" cy="12" r="3.4" fill="#fffbe0" />
        </>
      );
    case 'wisps':
      return <circle cx="12" cy="12" r="7" fill="#c9b8ff" opacity="0.75" />;
    default:
      return null;
  }
}

/** Partículas de uma ação (corações, confete, notas...). Cada ação sorteia o próprio desenho. */
function BurstFx({ kind, seed, ms }: { kind: PetBurst; seed: number; ms: number }) {
  const random = seeded(seed);
  const count = BURST_COUNT[kind];
  const spread = kind === 'confetti' ? 3.2 : kind === 'notes' ? 2.2 : 2.6;
  const life = Math.min(ms, kind === 'notes' ? 1800 : 1400) / 1000;
  const room = Math.max(0, ms / 1000 - life);
  return (
    <span className={`broto__burst broto__burst--${kind}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const angle = kind === 'notes' ? -Math.PI / 2 + (random() - 0.2) * 1.4 : -Math.PI / 2 + (random() - 0.5) * Math.PI * 1.1;
        const distance = spread * (0.6 + random() * 0.6);
        const style = {
          '--dx': (Math.cos(angle) * distance).toFixed(2),
          '--dy': (Math.sin(angle) * distance - (kind === 'confetti' ? 0 : 0.4)).toFixed(2),
          '--rot': `${Math.round((random() - 0.5) * 140)}deg`,
          '--delay': `${(kind === 'notes' || kind === 'sparks' ? (index / count) * room : random() * 0.18).toFixed(2)}s`,
          '--life': `${life.toFixed(2)}s`,
          '--scale': (0.7 + random() * 0.5).toFixed(2),
        } as CSSProperties;
        return (
          <span key={index} className="broto__particle" style={style}>
            <svg viewBox="0 0 24 24" focusable="false">
              {particleShape(kind, index)}
            </svg>
          </span>
        );
      })}
    </span>
  );
}

/** O assistente do Evolyn. Mostra o pet escolhido pela pessoa em qualquer tela. */
export function Broto({
  mood,
  size = 96,
  animated = true,
  className = '',
  title,
  pet,
  accessory,
  scene,
  idle = true,
  companion = false,
  interactive = companion,
  reacts = companion,
  perform = false,
}: BrotoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rootRef = useRef<HTMLSpanElement>(null);
  const chosen = usePetId();
  const petId = pet ?? chosen;
  const condition = usePetCondition();
  const reduced = usePrefersReducedMotion();
  const layered = animated && !reduced;
  const visible = usePetVisible(rootRef, layered);
  usePremiumArt(petId);

  // Dias parados só pesam no pet da pessoa e quando a tela não pede outro humor.
  const feels = companion && condition !== 'ok' && (mood === undefined || mood === 'happy');
  const state: PetState = feels ? (condition === 'tired' ? 'tired' : 'sad') : 'idle';
  const baseMood: BrotoMood = state === 'sad' ? 'sad' : state === 'tired' ? 'sleepy' : (mood ?? 'happy');

  const control = usePetController({
    pet: petId,
    mood: baseMood,
    state,
    live: layered && visible,
    idle: idle && layered,
    reacts,
    visible: layered ? visible : true,
    perform,
  });

  // Violino com som só na apresentação e quando a pessoa ligou o som do pet.
  const performing = control.act?.kind === 'signature' && petId === 'violinista' ? control.act.id : null;
  useEffect(() => {
    if (performing !== null && getPetSound()) playPetViolin('vivace');
  }, [performing]);

  const shownAccessory = accessory ?? (scene ? SCENE_ACCESSORY[scene] : 'none');
  const classes = `broto broto--pet-${petId}${scene ? ` broto--scene-${scene}` : ''}${layered ? ' broto--live' : ''}${interactive ? ' broto--interactive' : ''}${className ? ` ${className}` : ''}`;
  const a11y = {
    role: title ? 'img' : undefined,
    'aria-label': title,
    'aria-hidden': title ? undefined : true,
  } as const;
  const onClick = interactive
    ? () => {
        // O toque é o gesto que libera o áudio no celular (o violino toca logo depois).
        if (petId === 'violinista' && getPetSound()) void unlockAudioContext();
        control.tap();
      }
    : undefined;

  if (!layered) {
    return (
      <span ref={rootRef} className={classes} style={{ '--broto-size': `${size}px` } as CSSProperties} onClick={onClick} {...a11y}>
        <svg viewBox="0 0 120 132" width="100%" height="100%" focusable="false">
          <PetArt pet={petId} mood={control.mood} accessory={shownAccessory} scene={scene} uid={uid} />
        </svg>
      </span>
    );
  }

  const build = buildPetLayers({
    pet: petId,
    mood: control.mood,
    accessory: shownAccessory,
    scene,
    blink: control.blink,
    gaze: control.gaze,
    play: control.play,
  });
  const motion = PET_MOTION[petId];
  const layers = orderedLayers(build.layers);
  const draw = (layer: PetLayer) => <LayerSvg key={layer.key} layer={layer} uid={uid} palette={build.palette} />;
  const back = layers.filter((layer) => layer.group === 'back');
  const body = layers.filter((layer) => layer.group === 'char');
  const held = layers.filter((layer) => layer.group === 'front' && !layer.fixed);
  const fixed = layers.filter((layer) => layer.group === 'front' && layer.fixed);
  const fx = layers.filter((layer) => layer.group === 'fx');
  const act = control.act;
  const style = {
    '--broto-size': `${size}px`,
    '--pet-breathe': `${motion.breathe}s`,
    '--pet-lift': `-${pct(motion.lift, VIEW_H)}`,
    '--pet-phase': `-${((hash(uid) % 1000) / 1000) * motion.breathe}s`,
    '--pet-ground': pct(build.ground, VIEW_H),
    '--act-ms': act ? `${act.ms}ms` : undefined,
  } as CSSProperties;

  return (
    <span
      ref={rootRef}
      className={classes}
      style={style}
      data-motion={motion.style ?? 'soft'}
      data-state={state}
      data-action={act?.kind}
      data-beat={act ? act.id % 2 : undefined}
      data-play={control.play === 'off' ? undefined : control.play}
      data-paused={visible ? undefined : ''}
      onClick={onClick}
      {...a11y}
    >
      {back.map(draw)}
      <span className="broto__pose">
        <span className="broto__act">
          <span className="broto__rig">{body.map(draw)}</span>
          {held.map(draw)}
        </span>
      </span>
      {fixed.map(draw)}
      {fx.map(draw)}
      {act?.burst ? <BurstFx key={act.id} kind={act.burst} seed={hash(`${uid}${act.id}`)} ms={act.ms} /> : null}
    </span>
  );
}

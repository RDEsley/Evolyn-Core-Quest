import type { ReactNode } from 'react';
import type { PetId } from '@shared/pets';
import type { BrotoMood, PetAccessory } from '../pet-moods';

/** Peças de desenho comuns a todos os pets (viewBox 0 0 120 132). */

export const INK = '#2b2550';
export const LEAF_DARK = '#2fae63';
export const BODY_PATH = 'M60 48c24 0 36 14 38 34 2 22-14 34-38 34S20 104 22 82c2-20 14-34 38-34z';

export type EyeKind = 'open' | 'big' | 'half' | 'arc' | 'lid' | 'heart' | 'x' | 'down' | 'star';
export type BrowKind = 'angry' | 'worried' | 'raised' | 'determined' | 'soft' | null;

/** Ids de gradiente de uma camada (cada `<svg>` de camada tem os seus). */
export interface ArtIds {
  body: string;
  leaf: string;
  glow: string;
  cap: string;
  wood: string;
  core: string;
}

export function makeIds(prefix: string): ArtIds {
  return {
    body: `${prefix}-body`,
    leaf: `${prefix}-leaf`,
    glow: `${prefix}-glow`,
    cap: `${prefix}-cap`,
    wood: `${prefix}-wood`,
    core: `${prefix}-core`,
  };
}

export interface Palette {
  bodyTop: string;
  bodyBottom: string;
  bodyOpacity?: number;
  cheek: string;
  glow?: string;
}

/** Gradientes que qualquer camada pode usar. */
export function ArtDefs({ ids, palette }: { ids: ArtIds; palette: Palette }) {
  return (
    <defs>
      <linearGradient id={ids.leaf} x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#2fae63" />
        <stop offset="1" stopColor="#bdf36c" />
      </linearGradient>
      <linearGradient id={ids.body} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={palette.bodyTop} />
        <stop offset="1" stopColor={palette.bodyBottom} />
      </linearGradient>
      <linearGradient id={ids.cap} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ff8a7a" />
        <stop offset="1" stopColor="#e04848" />
      </linearGradient>
      <linearGradient id={ids.wood} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f0a24a" />
        <stop offset="0.55" stopColor="#c0612d" />
        <stop offset="1" stopColor="#7a3412" />
      </linearGradient>
      <radialGradient id={ids.glow}>
        <stop offset="0.4" stopColor={palette.glow ?? '#ffffff'} stopOpacity="0.6" />
        <stop offset="1" stopColor={palette.glow ?? '#ffffff'} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={ids.core} cx="0.5" cy="0.62" r="0.55">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
        <stop offset="0.45" stopColor={palette.glow ?? '#ffffff'} stopOpacity="0.55" />
        <stop offset="1" stopColor={palette.glow ?? '#ffffff'} stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

export interface FaceStyle {
  /** Olho em repouso (humor `happy`). */
  eyes?: EyeKind;
  /** Sobrancelha em repouso. */
  brows?: BrowKind;
  color?: string;
  lid: string;
  y?: number;
  mouthY?: number;
  /** Boca própria em repouso (ex.: língua do Companheiro). */
  mouth?: (y: number, color: string) => ReactNode;
}

export function eyesFor(mood: BrotoMood, base: EyeKind = 'open'): [EyeKind, EyeKind] {
  switch (mood) {
    case 'wink':
      return [base === 'lid' ? 'open' : base, 'arc'];
    case 'party':
    case 'laugh':
      return ['arc', 'arc'];
    case 'sleepy':
    case 'yawn':
    case 'bliss':
      return ['lid', 'lid'];
    case 'surprised':
      return ['big', 'big'];
    case 'love':
      return ['heart', 'heart'];
    case 'shy':
    case 'sad':
      return ['down', 'down'];
    case 'proud':
      return ['half', 'half'];
    case 'dizzy':
      return ['x', 'x'];
    default:
      return [base, base];
  }
}

export function browsFor(mood: BrotoMood, base: BrowKind = null): BrowKind {
  if (mood === 'angry') return 'angry';
  if (mood === 'worried' || mood === 'sad') return 'worried';
  if (mood === 'surprised') return 'raised';
  if (mood === 'bliss') return 'soft';
  if (mood === 'happy' || mood === 'proud') return base;
  return null;
}

export function Eye({ x, y, kind, color, lid }: { x: number; y: number; kind: EyeKind; color: string; lid: string }) {
  switch (kind) {
    case 'open':
      return (
        <>
          <ellipse cx={x} cy={y} rx="4.6" ry="5.6" fill={color} />
          <circle cx={x + 1.6} cy={y - 2.2} r="1.5" fill="#fff" />
        </>
      );
    case 'big':
      return (
        <>
          <ellipse cx={x} cy={y} rx="5.8" ry="7" fill={color} />
          <circle cx={x + 2} cy={y - 2.6} r="2" fill="#fff" />
          <circle cx={x - 1.8} cy={y + 2.4} r="0.9" fill="#fff" />
        </>
      );
    case 'star':
      return (
        <>
          <ellipse cx={x} cy={y} rx="5.4" ry="6.6" fill={color} />
          <circle cx={x + 1.9} cy={y - 2.6} r="2.1" fill="#fff" />
          <circle cx={x - 2} cy={y + 2.3} r="1.1" fill="#fff" />
          <path d={`M${x - 3.6} ${y + 3.4}q3.6 2.4 7.2 0`} stroke="#8f7dff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </>
      );
    case 'down':
      return (
        <>
          <ellipse cx={x} cy={y + 1.6} rx="4.2" ry="4.6" fill={color} />
          <circle cx={x + 1.2} cy={y + 0.2} r="1.1" fill="#fff" />
        </>
      );
    case 'half':
      return (
        <>
          <ellipse cx={x} cy={y + 0.6} rx="4.6" ry="5" fill={color} />
          <circle cx={x + 1.5} cy={y + 1.4} r="1.2" fill="#fff" />
          <path d={`M${x - 6} ${y - 0.4}h12v-6h-12z`} fill={lid} />
          <path d={`M${x - 5.6} ${y - 0.4}h11.2`} stroke={color} strokeWidth="2.4" strokeLinecap="round" />
        </>
      );
    case 'arc':
      return <path d={`M${x - 5.5} ${y + 2.5}q5.5 -8 11 0`} stroke={color} strokeWidth="3" strokeLinecap="round" fill="none" />;
    case 'lid':
      return <path d={`M${x - 5} ${y}q5 4 10 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'heart':
      return (
        <path
          d={`M${x} ${y + 5}c-6-4-7.5-7-7.5-9.4 0-2.4 1.8-4 3.9-4 1.6 0 2.9.9 3.6 2.2.7-1.3 2-2.2 3.6-2.2 2.1 0 3.9 1.6 3.9 4 0 2.4-1.5 5.4-7.5 9.4z`}
          fill="#ff4f7b"
        />
      );
    case 'x':
      return <path d={`M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`} stroke={color} strokeWidth="2.8" strokeLinecap="round" />;
  }
}

export function Brows({ kind, color, y }: { kind: BrowKind; color: string; y: number }) {
  if (!kind) return null;
  const top = y - 11;
  const d =
    kind === 'angry'
      ? `M39 ${top - 2}l13 4.5M81 ${top - 2}l-13 4.5`
      : kind === 'determined'
        ? `M39.5 ${top - 1}l12 3M80.5 ${top - 1}l-12 3`
        : kind === 'worried'
          ? `M40 ${top + 1.5}l12 -4M80 ${top + 1.5}l-12 -4`
          : kind === 'soft'
            ? `M41 ${top - 1}q5 -2.6 10 0M69 ${top - 1}q5 -2.6 10 0`
            : `M40 ${top - 3}q6 -3.5 12 0M68 ${top - 3}q6 -3.5 12 0`;
  return <path d={d} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
}

export function Mouth({ mood, color, y, idle }: { mood: BrotoMood; color: string; y: number; idle?: ReactNode }) {
  switch (mood) {
    case 'worried':
      return <path d={`M54 ${y + 3.5}q6 -5 12 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'sad':
      return <path d={`M53.5 ${y + 4.5}q6.5 -6 13 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'party':
    case 'laugh':
      return (
        <>
          <path d={`M51.5 ${y - 0.5}q8.5 10.5 17 0z`} fill={color} />
          <ellipse cx="60" cy={y + 4.5} rx="3.4" ry="2" fill="#ff7a93" />
        </>
      );
    case 'sleepy':
      return <path d={`M56.5 ${y + 2}q3.5 2.5 7 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'yawn':
      return (
        <>
          <ellipse cx="60" cy={y + 2.5} rx="5.4" ry="7" fill={color} />
          <ellipse cx="60" cy={y + 6} rx="3.2" ry="2.4" fill="#ff7a93" />
        </>
      );
    case 'surprised':
      return <ellipse cx="60" cy={y + 2.5} rx="3.2" ry="4" fill={color} />;
    case 'angry':
      return <path d={`M53.5 ${y + 4}q6.5 -4.5 13 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'shy':
      return <path d={`M55 ${y + 1}q2.5 2.5 5 0q2.5 2.5 5 0`} stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
    case 'proud':
      return <path d={`M53 ${y + 1}q8 5.5 14 -2`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    case 'dizzy':
      return <path d={`M52 ${y + 2}q2 -3 4 0t4 0 4 0 4 0`} stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
    case 'love':
    case 'bliss':
      return <path d={`M53 ${y - 0.5}q7 8 14 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    default:
      return idle ?? <path d={`M53.5 ${y}q6.5 6.5 13 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
  }
}

/** Rosto completo. `blink` fecha os olhos por um instante; `gaze` olha para o lado. */
export function Face({ mood, style, blink = false, gaze = 0 }: { mood: BrotoMood; style: FaceStyle; blink?: boolean; gaze?: number }) {
  const color = style.color ?? INK;
  const y = style.y ?? 84;
  const mouthY = style.mouthY ?? 97.5;
  const [left, right] = blink ? (['lid', 'lid'] as const) : eyesFor(mood, style.eyes);
  return (
    <>
      <g className="broto__eyes">
        <Eye x={46 + gaze} y={y} kind={left} color={color} lid={style.lid} />
        <Eye x={74 + gaze} y={y} kind={right} color={color} lid={style.lid} />
      </g>
      <Brows kind={browsFor(mood, style.brows)} color={color} y={y} />
      <Mouth mood={mood} color={color} y={mouthY} idle={style.mouth?.(mouthY, color)} />
      {mood === 'sad' ? <path d={`M${78 + gaze} ${y + 6}q2.4 4 0 6.4q-2.4 -2.4 0 -6.4z`} fill="#8fd3ff" /> : null}
    </>
  );
}

export function Cheeks({ color, opacity = 0.75 }: { color: string; opacity?: number }) {
  return (
    <>
      <ellipse cx="33.5" cy="96" rx="5.5" ry="3.5" fill={color} opacity={opacity} />
      <ellipse cx="86.5" cy="96" rx="5.5" ry="3.5" fill={color} opacity={opacity} />
    </>
  );
}

export function Paws({ y = 113, fill = '#fffaf0', stroke = '#d9cfb2' }: { y?: number; fill?: string; stroke?: string }) {
  return (
    <g fill={fill} stroke={stroke} strokeWidth="1.4">
      <ellipse cx="45" cy={y} rx="8" ry="5.2" />
      <ellipse cx="75" cy={y} rx="8" ry="5.2" />
    </g>
  );
}

export function Sparkle({ x, y, r, fill = '#fff' }: { x: number; y: number; r: number; fill?: string }) {
  return (
    <path
      d={`M${x} ${y - r}Q${x + r * 0.22} ${y - r * 0.22} ${x + r} ${y}Q${x + r * 0.22} ${y + r * 0.22} ${x} ${y + r}Q${x - r * 0.22} ${y + r * 0.22} ${x - r} ${y}Q${x - r * 0.22} ${y - r * 0.22} ${x} ${y - r}z`}
      fill={fill}
    />
  );
}

export function Note({ x, y, fill, scale = 1 }: { x: number; y: number; fill: string; scale?: number }) {
  return (
    <g fill={fill} transform={scale === 1 ? undefined : `translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`}>
      <ellipse cx={x} cy={y} rx="4" ry="3" transform={`rotate(-20 ${x} ${y})`} />
      <path d={`M${x + 3.2} ${y - 1}v-13l7 3v3l-5-2v9z`} />
    </g>
  );
}

export function Leaves({ ids, side }: { ids: ArtIds; side: 'l' | 'r' | 'stem' }) {
  if (side === 'stem') return <path d="M60 52V32" stroke={LEAF_DARK} strokeWidth="5.5" strokeLinecap="round" fill="none" />;
  return side === 'l' ? (
    <path d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill={`url(#${ids.leaf})`} />
  ) : (
    <path d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill={`url(#${ids.leaf})`} />
  );
}

/** Efeitos de humor em volta do pet (gota, raiva, corações, Zz...). */
export function MoodExtras({ mood }: { mood: BrotoMood }) {
  switch (mood) {
    case 'worried':
      return <path d="M98 58q5 7 0 11-5-4 0-11z" fill="#9ad7ff" />;
    case 'angry':
      return (
        <g stroke="#ff4d5e" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M96 54q4 1 5 5M106 54q-4 1-5 5M96 66q4-1 5-5M106 66q-4-1-5-5" />
        </g>
      );
    case 'party':
      return (
        <g>
          <circle cx="14" cy="50" r="3.2" fill="#ffd84d" />
          <circle cx="108" cy="58" r="2.8" fill="#ff93d2" />
          <rect x="100" y="28" width="9" height="4" rx="2" fill="#72ccff" transform="rotate(32 104.5 30)" />
          <rect x="8" y="76" width="9" height="4" rx="2" fill="#ff8a5c" transform="rotate(-28 12.5 78)" />
        </g>
      );
    case 'sleepy':
    case 'yawn':
      return (
        <g fill="#c9c2ff" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
          <text x="96" y="52" fontSize="13">z</text>
          <text x="106" y="38" fontSize="10">z</text>
        </g>
      );
    case 'love':
      return (
        <g fill="#ff4f7b">
          <path d="M104 44c-4-3-5-5-5-6.6 0-1.6 1.2-2.7 2.6-2.7 1.1 0 1.9.6 2.4 1.5.5-.9 1.3-1.5 2.4-1.5 1.4 0 2.6 1.1 2.6 2.7 0 1.6-1 3.6-5 6.6z" />
          <path d="M16 58c-3-2.2-3.8-3.8-3.8-5 0-1.2.9-2 2-2 .8 0 1.4.4 1.8 1.1.4-.7 1-1.1 1.8-1.1 1.1 0 2 .8 2 2 0 1.2-.8 2.8-3.8 5z" />
        </g>
      );
    case 'surprised':
      return (
        <g fill="#ffd84d">
          <rect x="101" y="40" width="4.2" height="13" rx="2.1" />
          <circle cx="103.1" cy="58" r="2.4" />
        </g>
      );
    case 'shy':
      return (
        <g stroke="#ff7fa1" strokeWidth="1.8" strokeLinecap="round">
          <path d="M29 93l3-4M33 94l3-4M37 95l3-4M80 95l3-4M84 94l3-4M88 93l3-4" />
        </g>
      );
    case 'proud':
      return (
        <g>
          <Sparkle x={104} y={46} r={6} fill="#ffe27a" />
          <Sparkle x={14} y={60} r={3.5} fill="#ffe27a" />
        </g>
      );
    case 'dizzy':
      return (
        <g>
          <Sparkle x={42} y={60} r={4} fill="#ffe27a" />
          <Sparkle x={78} y={56} r={3.5} fill="#ffe27a" />
          <Sparkle x={60} y={52} r={3} fill="#ffe27a" />
        </g>
      );
    default:
      return null;
  }
}

/** Peças das cenas (o que o pet segura). Cada uma vira uma camada própria quando animada. */
export function AccessoryPart({ kind, part }: { kind: PetAccessory; part: 'main' | 'tick' | 'fork' | 'knife' }) {
  if (kind === 'dumbbell' && part === 'main') {
    return (
      <g>
        <rect x="24" y="104" width="72" height="6" rx="3" fill="#8b8fa8" />
        <rect x="16" y="95" width="11" height="24" rx="4" fill="#ff7d4d" />
        <rect x="93" y="95" width="11" height="24" rx="4" fill="#ff7d4d" />
        <rect x="11" y="99" width="6" height="16" rx="3" fill="#e2582a" />
        <rect x="103" y="99" width="6" height="16" rx="3" fill="#e2582a" />
        <ellipse cx="45" cy="107" rx="8" ry="5.4" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        <ellipse cx="75" cy="107" rx="8" ry="5.4" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
      </g>
    );
  }
  if (kind === 'agenda') {
    if (part === 'tick') {
      return <path d="M41 101l2.4 2.6 4.4-5.4" fill="none" stroke="#2fae63" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />;
    }
    if (part !== 'main') return null;
    return (
      <g>
        <rect x="34" y="90" width="52" height="38" rx="6" fill="#fff7e0" stroke="#c9a24a" strokeWidth="2" />
        <rect x="50" y="85" width="20" height="8" rx="3" fill="#8b8fa8" />
        <path d="M42 102h6M42 111h6M42 120h6" stroke="#c9a24a" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M52 102h24M52 111h24M52 120h16" stroke="#e1d3a8" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="33" cy="110" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        <ellipse cx="87" cy="110" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
      </g>
    );
  }
  if (kind === 'cutlery') {
    if (part === 'fork') {
      return (
        <g>
          <path d="M28 88v9a6 6 0 0 0 12 0v-9M34 97v31" stroke="#b9bfd6" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <ellipse cx="34" cy="109" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
      );
    }
    if (part === 'knife') {
      return (
        <g>
          <path d="M86 128V90c8 3 11 12 9 24h-9z" fill="#e8ecf6" stroke="#b9bfd6" strokeWidth="2.4" strokeLinejoin="round" />
          <ellipse cx="86" cy="112" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
      );
    }
  }
  return null;
}

export function SweatDrop({ which }: { which: 'a' | 'b' }) {
  return which === 'a' ? (
    <path d="M92 52c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z" fill="#7fd3ff" stroke="#3aa6e0" strokeWidth="1" />
  ) : (
    <path d="M26 62c2 4 4 6 4 9a4 4 0 0 1-8 0c0-3 2-5 4-9z" fill="#7fd3ff" stroke="#3aa6e0" strokeWidth="1" />
  );
}

/** Usado só para tipar os mapas por pet. */
export type PetMap<T> = Partial<Record<PetId, T>>;

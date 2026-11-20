import type { ReactNode } from 'react';
import type { PetId } from '@shared/pets';

import { type BrotoMood, type PetAccessory, type PetScene } from './pet-moods';

export type { BrotoMood, PetAccessory, PetScene } from './pet-moods';

const INK = '#2b2550';
const LEAF_DARK = '#2fae63';

type EyeKind = 'open' | 'big' | 'half' | 'arc' | 'lid' | 'heart' | 'x' | 'down';
type BrowKind = 'angry' | 'worried' | 'raised' | 'determined' | null;

interface Palette {
  bodyTop: string;
  bodyBottom: string;
  bodyOpacity?: number;
  cheek: string;
  glow?: string;
}

const PALETTES: Partial<Record<PetId, Palette>> = {
  tech: { bodyTop: '#ffffff', bodyBottom: '#dfe4f0', cheek: '#ff9db5' },
  luminho: { bodyTop: '#f2ffd9', bodyBottom: '#a6e57e', cheek: '#ffb0c4', glow: '#e4ff7a' },
  espirito: { bodyTop: '#f7fffb', bodyBottom: '#c5f2dd', bodyOpacity: 0.94, cheek: '#ffb7cb', glow: '#b8ffd9' },
  passaro: { bodyTop: '#e3ffe6', bodyBottom: '#8ddea6', cheek: '#ff9db5' },
};

const DEFAULT_PALETTE: Palette = { bodyTop: '#fffdf6', bodyBottom: '#efe7cf', cheek: '#ff9db5' };

/** Olhos em repouso: sempre abertos. O Sonolento tem pálpebra pesada, mas olho aberto. */
const BASE_EYES: Partial<Record<PetId, EyeKind>> = { sonolento: 'half' };
const BASE_BROWS: Partial<Record<PetId, BrowKind>> = { lutador: 'determined', estressado: 'worried', anime: 'determined' };

function eyesFor(pet: PetId, mood: BrotoMood): [EyeKind, EyeKind] {
  switch (mood) {
    case 'wink':
      return ['open', 'arc'];
    case 'party':
    case 'laugh':
      return ['arc', 'arc'];
    case 'sleepy':
    case 'yawn':
      return ['lid', 'lid'];
    case 'surprised':
      return ['big', 'big'];
    case 'love':
      return ['heart', 'heart'];
    case 'shy':
      return ['down', 'down'];
    case 'proud':
      return ['half', 'half'];
    case 'dizzy':
      return ['x', 'x'];
    default: {
      const base = BASE_EYES[pet] ?? 'open';
      return [base, base];
    }
  }
}

function browsFor(pet: PetId, mood: BrotoMood): BrowKind {
  if (mood === 'angry') return 'angry';
  if (mood === 'worried') return 'worried';
  if (mood === 'surprised') return 'raised';
  if (mood === 'happy' || mood === 'proud') return BASE_BROWS[pet] ?? null;
  return null;
}

function Eye({ x, y, kind, color, lid }: { x: number; y: number; kind: EyeKind; color: string; lid: string }) {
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
      return (
        <path d={`M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`} stroke={color} strokeWidth="2.8" strokeLinecap="round" />
      );
  }
}

function Brows({ kind, color, y }: { kind: BrowKind; color: string; y: number }) {
  if (!kind) return null;
  const top = y - 11;
  const d =
    kind === 'angry'
      ? `M39 ${top - 2}l13 4.5M81 ${top - 2}l-13 4.5`
      : kind === 'determined'
        ? `M39.5 ${top - 1}l12 3M80.5 ${top - 1}l-12 3`
        : kind === 'worried'
          ? `M40 ${top + 1.5}l12 -4M80 ${top + 1.5}l-12 -4`
          : `M40 ${top - 3}q6 -3.5 12 0M68 ${top - 3}q6 -3.5 12 0`;
  return <path d={d} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
}

function Face({
  pet,
  mood,
  color = INK,
  y = 84,
  mouthY = 97.5,
  lid,
}: {
  pet: PetId;
  mood: BrotoMood;
  color?: string;
  y?: number;
  mouthY?: number;
  lid: string;
}) {
  const [left, right] = eyesFor(pet, mood);
  return (
    <>
      <g className="broto__eyes">
        <Eye x={46} y={y} kind={left} color={color} lid={lid} />
        <Eye x={74} y={y} kind={right} color={color} lid={lid} />
      </g>
      <Brows kind={browsFor(pet, mood)} color={color} y={y} />
      <Mouth mood={mood} pet={pet} color={color} y={mouthY} />
    </>
  );
}

function Mouth({ mood, pet, color, y }: { mood: BrotoMood; pet: PetId; color: string; y: number }) {
  if (pet === 'passaro') {
    const open = mood === 'yawn' || mood === 'surprised' || mood === 'laugh' || mood === 'party';
    return open ? (
      <g>
        <path d={`M52.5 ${y - 4}l7.5 -3.5 7.5 3.5z`} fill="#ffb02e" />
        <path d={`M53.5 ${y - 1}l6.5 6.5 6.5 -6.5z`} fill="#f08a1c" />
        <path d={`M55.5 ${y - 1.5}h9`} stroke="#b45d12" strokeWidth="1.2" />
      </g>
    ) : (
      <g>
        <path d={`M52.5 ${y - 3.5}l7.5 -4 7.5 4 -7.5 6.5z`} fill="#ffb02e" />
        <path d={`M52.5 ${y - 3.5}l7.5 2 7.5 -2`} stroke="#d9861a" strokeWidth="1.2" fill="none" />
      </g>
    );
  }
  switch (mood) {
    case 'worried':
      return <path d={`M54 ${y + 3.5}q6 -5 12 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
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
      return <path d={`M53 ${y - 0.5}q7 8 14 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
    default:
      if (pet === 'neko') {
        return <path d={`M53.5 ${y - 1}q3.25 4.5 6.5 0q3.25 4.5 6.5 0`} stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" />;
      }
      if (pet === 'estressado') {
        return <path d={`M52.5 ${y + 2}q1.9 -2.6 3.75 0t3.75 0 3.75 0 3.75 0`} stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
      }
      if (pet === 'lutador' || pet === 'anime') {
        return <path d={`M54 ${y + 0.5}q7 5 12.5 -1.5`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
      }
      return <path d={`M53.5 ${y}q6.5 6.5 13 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
  }
}

function Paws({ y = 113, fill = '#fffaf0', stroke = '#d9cfb2' }: { y?: number; fill?: string; stroke?: string }) {
  return (
    <g fill={fill} stroke={stroke} strokeWidth="1.4">
      <ellipse cx="45" cy={y} rx="8" ry="5.2" />
      <ellipse cx="75" cy={y} rx="8" ry="5.2" />
    </g>
  );
}

function Sparkle({ x, y, r, fill = '#fff' }: { x: number; y: number; r: number; fill?: string }) {
  return (
    <path
      d={`M${x} ${y - r}Q${x + r * 0.22} ${y - r * 0.22} ${x + r} ${y}Q${x + r * 0.22} ${y + r * 0.22} ${x} ${y + r}Q${x - r * 0.22} ${y + r * 0.22} ${x - r} ${y}Q${x - r * 0.22} ${y - r * 0.22} ${x} ${y - r}z`}
      fill={fill}
    />
  );
}

function Note({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g fill={fill}>
      <ellipse cx={x} cy={y} rx="4" ry="3" transform={`rotate(-20 ${x} ${y})`} />
      <path d={`M${x + 3.2} ${y - 1}v-13l7 3v3l-5-2v9z`} />
    </g>
  );
}

/** Efeitos de humor em volta do pet (gota, raiva, corações, Zz...). */
function MoodExtras({ mood }: { mood: BrotoMood }) {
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
        <g className="broto__extras">
          <circle cx="14" cy="50" r="3.2" fill="#ffd84d" />
          <circle cx="108" cy="58" r="2.8" fill="#ff93d2" />
          <rect x="100" y="28" width="9" height="4" rx="2" fill="#72ccff" transform="rotate(32 104.5 30)" />
          <rect x="8" y="76" width="9" height="4" rx="2" fill="#ff8a5c" transform="rotate(-28 12.5 78)" />
        </g>
      );
    case 'sleepy':
    case 'yawn':
      return (
        <g className="broto__extras" fill="currentColor" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
          <text x="96" y="52" fontSize="13">z</text>
          <text x="106" y="38" fontSize="10">z</text>
        </g>
      );
    case 'love':
      return (
        <g className="broto__extras" fill="#ff4f7b">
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
        <g className="broto__extras">
          <Sparkle x={104} y={46} r={6} fill="#ffe27a" />
          <Sparkle x={14} y={60} r={3.5} fill="#ffe27a" />
        </g>
      );
    case 'dizzy':
      return (
        <g className="broto__extras">
          <Sparkle x={42} y={60} r={4} fill="#ffe27a" />
          <Sparkle x={78} y={56} r={3.5} fill="#ffe27a" />
          <Sparkle x={60} y={52} r={3} fill="#ffe27a" />
        </g>
      );
    default:
      return null;
  }
}

const BODY_PATH = 'M60 48c24 0 36 14 38 34 2 22-14 34-38 34S20 104 22 82c2-20 14-34 38-34z';
const GHOST_PATH =
  'M60 46C84 46 98 61 98 82L98 110Q98 121 90 116Q84 110 78 117Q72 124 66 116Q60 110 54 116Q48 124 42 117Q36 110 30 116Q22 121 22 110L22 82C22 61 36 46 60 46Z';

/** Pixel art do Pixelado (grade 20×22, cada pixel = 6 unidades). */
const PIXEL_ROWS = [
  '...........GGGGG....',
  '..GGGG....GgggggG...',
  '.GggggG...GggggG....',
  '.GgggggG.GgggGG.....',
  '..GGggggGGgGG.......',
  '....GGGGGG..........',
  '.........GG.........',
  '.........GG.........',
  '.....kkkkkkkkkk.....',
  '...kkwwwwwwwwwwkk...',
  '..kwwwwwwwwwwwwwwk..',
  '.kwwwwwwwwwwwwwwwwk.',
  '.kwwwwwwwwwwwwwwwwk.',
  'kwwwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwwwk',
  '.kcwwwwwwwwwwwwwwck.',
  '.kccwwwwwwwwwwwwcck.',
  '..kcccccccccccccck..',
  '...kkkkkkkkkkkkkk...',
];
const PIXEL_COLORS: Record<string, string> = { G: '#2fae63', g: '#7be08f', k: '#2b2550', w: '#fffdf6', c: '#e9dfc2' };

function pixelRects(rows: readonly string[], ox = 0, oy = 0, size = 6): ReactNode[] {
  const rects: ReactNode[] = [];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const fill = PIXEL_COLORS[ch];
      if (fill) rects.push(<rect key={`${r}-${c}`} x={ox + c * size} y={oy + r * size} width={size} height={size} fill={fill} />);
    });
  });
  return rects;
}

function PixelFace({ mood }: { mood: BrotoMood }) {
  const [left] = eyesFor('pixelado', mood);
  const px = (c: number, r: number, fill: string, w = 1, h = 1) => (
    <rect key={`${c}-${r}-${fill}`} x={c * 6} y={r * 6} width={w * 6} height={h * 6} fill={fill} />
  );
  const eyes: ReactNode[] = [];
  for (const col of [5, 13]) {
    if (left === 'arc' || left === 'lid' || left === 'half') eyes.push(px(col, 14, INK, 2, 1));
    else if (left === 'heart') eyes.push(px(col, 13, '#ff4f7b', 2, 2));
    else if (left === 'big') eyes.push(px(col - 0.5, 12.5, INK, 3, 3), px(col + 1.5, 12.5, '#fff', 0.5, 0.5));
    else if (left === 'x') eyes.push(px(col, 13, INK), px(col + 1, 14, INK));
    else eyes.push(px(col, 13, INK, 2, 2), px(col + 1, 13, '#fff', 0.5, 0.5));
  }
  const mouth =
    mood === 'surprised' || mood === 'yawn'
      ? [px(9, 16, INK, 2, 2)]
      : mood === 'angry' || mood === 'worried'
        ? [px(8, 17, INK), px(9, 16, INK, 2, 1), px(11, 17, INK)]
        : mood === 'laugh' || mood === 'party'
          ? [px(8, 16, INK, 4, 1), px(9, 17, '#ff7a93', 2, 1)]
          : [px(8, 16, INK), px(9, 17, INK, 2, 1), px(11, 16, INK)];
  const brows = mood === 'angry' ? [px(4, 11, INK, 2, 0.5), px(14, 11, INK, 2, 0.5)] : [];
  return (
    <>
      <g className="broto__eyes">{eyes}</g>
      {brows}
      {mouth}
      {px(2, 16, '#ff9db5', 2, 1)}
      {px(16, 16, '#ff9db5', 2, 1)}
    </>
  );
}

interface PetArtProps {
  pet: PetId;
  mood?: BrotoMood;
  accessory?: PetAccessory;
  /** Cena da tela: liga o suor do treino e os efeitos exclusivos dos pets lendários, míticos e secretos. */
  scene?: PetScene;
  /** Prefixo único para os ids de gradiente (vários pets na mesma tela). */
  uid: string;
}


/** O que o pet segura. Fica na frente do corpo; `broto__acc` recebe a animação da cena. */
function Accessory({ kind }: { kind: PetAccessory }) {
  if (kind === 'dumbbell') {
    return (
      <g className="broto__acc">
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
    return (
      <g className="broto__acc">
        <rect x="34" y="90" width="52" height="38" rx="6" fill="#fff7e0" stroke="#c9a24a" strokeWidth="2" />
        <rect x="50" y="85" width="20" height="8" rx="3" fill="#8b8fa8" />
        <path d="M42 102h6M42 111h6M42 120h6" stroke="#c9a24a" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M52 102h24M52 111h24M52 120h16" stroke="#e1d3a8" strokeWidth="2.4" strokeLinecap="round" />
        <path className="broto__tick" d="M41 101l2.4 2.6 4.4-5.4" fill="none" stroke="#2fae63" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="33" cy="110" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        <ellipse cx="87" cy="110" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
      </g>
    );
  }
  if (kind === 'cutlery') {
    return (
      <g className="broto__acc">
        <g className="broto__fork">
          <path d="M28 88v9a6 6 0 0 0 12 0v-9M34 97v31" stroke="#b9bfd6" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <ellipse cx="34" cy="109" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
        <g className="broto__knife">
          <path d="M86 128V90c8 3 11 12 9 24h-9z" fill="#e8ecf6" stroke="#b9bfd6" strokeWidth="2.4" strokeLinejoin="round" />
          <ellipse cx="86" cy="112" rx="7" ry="5.2" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
      </g>
    );
  }
  return null;
}

/** Gotas de suor do treino: o pet está cansado. */
function Sweat() {
  return (
    <g className="broto__sweat" fill="#7fd3ff" stroke="#3aa6e0" strokeWidth="1">
      <path className="broto__drop broto__drop--a" d="M92 52c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z" />
      <path className="broto__drop broto__drop--b" d="M26 62c2 4 4 6 4 9a4 4 0 0 1-8 0c0-3 2-5 4-9z" />
    </g>
  );
}

/** Efeitos exclusivos dos pets lendários, míticos e secretos (o que faz valer a compra). */
function SceneFx({ pet, scene }: { pet: PetId; scene: PetScene }) {
  switch (pet) {
    case 'tech':
      return (
        <g className="broto__fx broto__fx--scan">
          <rect x="14" y="40" width="92" height="3" rx="1.5" fill="#6be3ff" opacity="0.85" />
          <rect x="14" y="40" width="92" height="9" rx="3" fill="#6be3ff" opacity="0.18" />
          {scene === 'routine' ? <path d="M10 28l6 0M104 28l6 0" stroke="#6be3ff" strokeWidth="2" strokeLinecap="round" /> : null}
        </g>
      );
    case 'anime':
      return (
        <g className="broto__fx broto__fx--speed" stroke="#ffd34d" strokeWidth="3" strokeLinecap="round">
          <path d="M6 56h16M2 72h14M8 88h14" />
          <path d="M98 56h16M104 72h14M98 88h14" />
          <path d="M60 4v-0" />
        </g>
      );
    case 'luminho':
    case 'espirito':
      return (
        <g className="broto__fx broto__fx--rings" fill="none" stroke={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} strokeWidth="2">
          <ellipse cx="60" cy="86" rx="52" ry="40" opacity="0.5" />
          <ellipse cx="60" cy="86" rx="62" ry="48" opacity="0.28" />
        </g>
      );
    case 'violinista':
      return (
        <g className="broto__fx broto__fx--notes" fill="#7a5cff" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
          <text x="100" y="52" fontSize="16">♪</text>
          <text x="10" y="62" fontSize="13">♫</text>
          <text x="104" y="86" fontSize="11">♪</text>
        </g>
      );
    case 'pixelado':
      return (
        <g className="broto__fx broto__fx--pixels" shapeRendering="crispEdges" fill="#ff5d8f">
          <rect x="10" y="50" width="6" height="6" />
          <rect x="104" y="64" width="6" height="6" fill="#4dd6ff" />
          <rect x="16" y="90" width="6" height="6" fill="#ffd34d" />
          <rect x="100" y="38" width="6" height="6" fill="#7dff6b" />
        </g>
      );
    default:
      return null;
  }
}

/** Desenho de um pet. Puro SVG: também é usado para gerar as imagens estáticas (avisos e compartilhamento). */
export function PetArt({ pet, mood = 'happy', accessory = 'none', scene, uid }: PetArtProps) {
  if (pet === 'pixelado') {
    return (
      <g shapeRendering="crispEdges">
        <rect className="broto__shadow" x="24" y="124" width="72" height="6" fill="#000" opacity="0.2" />
        <g className="broto__body">
          {pixelRects(PIXEL_ROWS, 0, 2)}
          <g transform="translate(0 2)">
            <PixelFace mood={mood} />
          </g>
        </g>
        <MoodExtras mood={mood} />
        {scene ? <SceneFx pet={pet} scene={scene} /> : null}
        <Accessory kind={accessory} />
        {scene === 'training' ? <Sweat /> : null}
      </g>
    );
  }

  const palette = PALETTES[pet] ?? DEFAULT_PALETTE;
  const leaf = `${uid}-leaf`;
  const body = `${uid}-body`;
  const glow = `${uid}-glow`;
  const cap = `${uid}-cap`;
  const hasPaws =
    ['companheiro', 'neko', 'cogumelo', 'zen', 'luminho', 'sonolento', 'introvertido', 'anime', 'preguica'].includes(pet) &&
    accessory === 'none';

  const leaves: ReactNode = (
    <>
      <path d="M60 52V32" stroke={LEAF_DARK} strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <path className="broto__leaf broto__leaf--l" d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill={`url(#${leaf})`} />
      <path className="broto__leaf broto__leaf--r" d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill={`url(#${leaf})`} />
    </>
  );

  // —— Camadas atrás do corpo ——
  const back: ReactNode = (() => {
    switch (pet) {
      case 'luminho':
        return (
          <>
            <ellipse cx="60" cy="82" rx="52" ry="48" fill={`url(#${glow})`} />
            <g className="broto__rays" stroke="#f2ff9e" strokeWidth="3" strokeLinecap="round" opacity="0.8">
              <path d="M60 2v8M14 30l6 5M106 30l-6 5M4 80h8M108 80h8M14 126l6-5M106 126l-6-5" />
            </g>
          </>
        );
      case 'espirito':
        return (
          <>
            <ellipse cx="60" cy="80" rx="50" ry="46" fill={`url(#${glow})`} />
            <ellipse cx="60" cy="30" rx="19" ry="5.5" fill="none" stroke="#ffe27a" strokeWidth="3.2" />
          </>
        );
      case 'neko':
        return <path className="broto__tail" d="M90 110c16 2 24-8 22-22-1-6 4-8 7-4" stroke="#efe7cf" strokeWidth="7" strokeLinecap="round" fill="none" />;
      case 'aventureiro':
        return (
          <g>
            <rect x="12" y="74" width="20" height="32" rx="8" fill="#3cb35a" />
            <rect x="88" y="74" width="20" height="32" rx="8" fill="#3cb35a" />
            <rect x="12" y="74" width="20" height="10" rx="5" fill="#2f9e50" />
            <rect x="88" y="74" width="20" height="10" rx="5" fill="#2f9e50" />
          </g>
        );
      case 'sonolento':
        return (
          <g>
            <rect x="8" y="100" width="104" height="26" rx="13" fill="#c9d8ff" />
            <path d="M14 113h92" stroke="#a9bcef" strokeWidth="2" strokeDasharray="4 4" />
          </g>
        );
      case 'preguica':
        return (
          <g fill="#8a6544">
            <path d="M14 88C14 52 34 36 60 36s46 16 46 52c0 8-3 14-8 18H22c-5-4-8-10-8-18z" />
            <circle cx="28" cy="52" r="8" />
            <circle cx="92" cy="52" r="8" />
            <circle cx="28" cy="52" r="4" fill="#5e4129" />
            <circle cx="92" cy="52" r="4" fill="#5e4129" />
          </g>
        );
      case 'introvertido':
        return <path d="M18 90C18 54 36 38 60 38s42 16 42 52c0 10-4 18-10 24H28c-6-6-10-14-10-24z" fill="#3cb35a" />;
      case 'anime':
        return (
          <g>
            <path d="M84 98L106 30" stroke="#d6dbe8" strokeWidth="5" strokeLinecap="round" />
            <path d="M100 48l12 4" stroke="#c9a227" strokeWidth="5" strokeLinecap="round" />
            <path d="M106 30l4-12" stroke="#3b2a52" strokeWidth="6" strokeLinecap="round" />
          </g>
        );
      default:
        return null;
    }
  })();

  // —— Camadas por cima do corpo ——
  const front: ReactNode = (() => {
    switch (pet) {
      case 'classico':
        return (
          <>
            <g fill="rgb(255 255 255 / 0.28)" stroke={INK} strokeWidth="2.6">
              <circle cx="46" cy="84" r="11.5" />
              <circle cx="74" cy="84" r="11.5" />
              <path d="M57.5 82q2.5-2.5 5 0" fill="none" strokeLinecap="round" />
            </g>
            <g fill="#2fae63">
              <path d="M60 109l-7.5-4v8z" />
              <path d="M60 109l7.5-4v8z" />
              <circle cx="60" cy="109" r="2.3" fill="#1f8f4d" />
            </g>
          </>
        );
      case 'tech':
        return (
          <g>
            <circle cx="22" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
            <circle cx="22" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
            <circle cx="98" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
            <circle cx="98" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
          </g>
        );
      case 'neko':
        return (
          <g stroke="#9c9480" strokeWidth="1.6" strokeLinecap="round">
            <path d="M14 92l14 2M15 99l13-1" />
            <path d="M106 92l-14 2M105 99l-13-1" />
          </g>
        );
      case 'zen':
        return (
          <g>
            <path d="M21 90c12 9 26 13 39 13s27-4 39-13l2 12c-12 10-28 14-41 14s-29-4-41-14z" fill="#3cb35a" />
            <path d="M21 90c12 9 26 13 39 13s27-4 39-13" stroke="#24884a" strokeWidth="1.8" fill="none" />
            <path d="M66 112c0-7 6-11 11-11 0 6-5 11-11 11z" fill="#c8f58a" />
          </g>
        );
      case 'passaro':
        return (
          <g>
            <ellipse cx="60" cy="104" rx="19" ry="11" fill="#f4fff2" opacity="0.9" />
            <path className="broto__wing broto__wing--l" d="M26 84c-12 1-19 11-20 22 11 2 21-4 25-14z" fill="#3cb35a" />
            <path className="broto__wing broto__wing--r" d="M94 84c12 1 19 11 20 22-11 2-21-4-25-14z" fill="#3cb35a" />
            <path d="M12 101l9-4M108 101l-9-4" stroke="#24884a" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M50 116v6l-4 3M50 122l4 3M70 116v6l-4 3M70 122l4 3" stroke="#f08a1c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </g>
        );
      case 'aventureiro':
        return (
          <g>
            <path d="M33 64c3 16 5 32 5 46M87 64c-3 16-5 32-5 46" stroke="#7a5236" strokeWidth="4.5" strokeLinecap="round" fill="none" />
            <rect x="34" y="96" width="9" height="6" rx="2" fill="#c9a26b" />
            <rect x="77" y="96" width="9" height="6" rx="2" fill="#c9a26b" />
            <ellipse cx="60" cy="56" rx="42" ry="8.5" fill="#c9a26b" />
            <path d="M36 56c0-15 10-24 24-24s24 9 24 24z" fill="#ddb880" />
            <path d="M36.5 49h47v6.5h-47z" fill="#7a5236" />
            <path d="M24 57c10 4 24 6 36 6s26-2 36-6" stroke="#a8844e" strokeWidth="1.6" fill="none" />
          </g>
        );
      case 'cogumelo':
        return (
          <g>
            <path d="M16 74C16 47 36 30 60 30s44 17 44 44c-12-5-28-7-44-7s-32 2-44 7z" fill={`url(#${cap})`} />
            <path d="M16 74c12-5 28-7 44-7s32 2 44 7" stroke="#b83232" strokeWidth="2" fill="none" />
            <ellipse cx="40" cy="48" rx="6.5" ry="5" fill="#fff" opacity="0.95" />
            <ellipse cx="74" cy="43" rx="8" ry="6" fill="#fff" opacity="0.95" />
            <ellipse cx="92" cy="62" rx="4.5" ry="3.6" fill="#fff" opacity="0.95" />
            <ellipse cx="26" cy="64" rx="4" ry="3.2" fill="#fff" opacity="0.95" />
            <ellipse cx="57" cy="60" rx="3.6" ry="2.8" fill="#fff" opacity="0.95" />
            <path d="M60 32V20" stroke={LEAF_DARK} strokeWidth="4.5" strokeLinecap="round" />
            <g transform="translate(60 22) scale(0.62) translate(-60 -34)">
              <path className="broto__leaf broto__leaf--l" d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill={`url(#${leaf})`} />
              <path className="broto__leaf broto__leaf--r" d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill={`url(#${leaf})`} />
            </g>
          </g>
        );
      case 'espirito':
        return (
          <g fill="#e2fff0" opacity="0.95">
            <ellipse cx="20" cy="94" rx="6" ry="9" transform="rotate(-25 20 94)" />
            <ellipse cx="100" cy="94" rx="6" ry="9" transform="rotate(25 100 94)" />
          </g>
        );
      case 'lutador':
        return (
          <g>
            <path d="M25 70c10-9 22-13 35-13s25 4 35 13l-2 8c-10-8-21-12-33-12s-23 4-33 12z" fill="#e63946" />
            <path d="M94 66l16-9-5 11 10 3-17 4z" fill="#c62f3b" />
            <circle cx="94" cy="69" r="4" fill="#c62f3b" />
            <g>
              <ellipse cx="27" cy="104" rx="12" ry="11" fill="#e63946" />
              <path d="M20 98c2-3 6-4 9-3" stroke="#ff8a93" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <rect x="20" y="112" width="15" height="6" rx="3" fill="#f4f1ea" />
              <ellipse cx="93" cy="104" rx="12" ry="11" fill="#e63946" />
              <path d="M86 98c2-3 6-4 9-3" stroke="#ff8a93" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <rect x="85" y="112" width="15" height="6" rx="3" fill="#f4f1ea" />
            </g>
          </g>
        );
      case 'sonolento':
        return (
          <g>
            <path d="M26 68C28 46 44 37 62 38c13 .6 24 7 32 19l16 24c-9 3-16-1-20-8l-4-7c-18-5-42-5-60 2z" fill="#7b5cd6" />
            <path d="M24 64c12-5 24-7 36-7s24 2 36 7l-1 9c-11-5-23-7-35-7s-24 2-35 7z" fill="#ece6ff" />
            <circle cx="110" cy="82" r="6.5" fill="#fff" />
            <path d="M47 50a5 5 0 1 0 6 6 4 4 0 1 1-6-6z" fill="#ffe27a" />
            <path d="M74 45a4 4 0 1 0 5 5 3.2 3.2 0 1 1-5-5z" fill="#ffe27a" />
            <circle cx="62" cy="54" r="1.4" fill="#ffe27a" />
          </g>
        );
      case 'preguica':
        return (
          <g>
            <path d="M24 74C26 54 40 44 60 44s34 10 36 30c-8-8-22-12-36-12s-28 4-36 12z" fill="#7b5838" />
            <ellipse cx="44" cy="86" rx="10" ry="6.5" fill="#b08a63" transform="rotate(-18 44 86)" opacity="0.85" />
            <ellipse cx="76" cy="86" rx="10" ry="6.5" fill="#b08a63" transform="rotate(18 76 86)" opacity="0.85" />
            <ellipse cx="60" cy="93" rx="4" ry="2.6" fill="#5e4129" />
          </g>
        );
      case 'estressado':
        return (
          <g>
            <path d="M96 58q5 7 0 11-5-4 0-11z" fill="#9ad7ff" />
            <g stroke="#ff4d5e" strokeWidth="2.4" strokeLinecap="round" fill="none">
              <path d="M24 52q3 1 4 4M32 52q-3 1-4 4M24 62q3-1 4-4M32 62q-3-1-4-4" />
            </g>
            <rect x="32" y="102" width="56" height="24" rx="4" fill="#c9cfe0" />
            <rect x="32" y="102" width="56" height="3" rx="1.5" fill="#dfe3ee" />
            <g transform="translate(60 114) scale(0.36) translate(-60 -24)">
              <path d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill="#2fae63" />
              <path d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill="#5fd37f" />
            </g>
            <path d="M24 126h72l-5 4H29z" fill="#9aa3bd" />
            <g className="broto__papers">
              <g transform="rotate(-18 14 40)">
                <rect x="6" y="32" width="16" height="20" rx="2" fill="#fff" />
                <path d="M9 38h10M9 42h10M9 46h7" stroke="#b8bfd6" strokeWidth="1.4" />
              </g>
              <g transform="rotate(16 104 30)">
                <rect x="96" y="20" width="15" height="19" rx="2" fill="#fff" />
                <path d="M99 26h9M99 30h9M99 34h6" stroke="#b8bfd6" strokeWidth="1.4" />
              </g>
            </g>
          </g>
        );
      case 'introvertido':
        return (
          <g>
            <path d="M26 78C28 58 42 48 60 48s32 10 34 30c-8-9-20-14-34-14s-26 5-34 14z" fill="#2f9e50" />
            <path d="M24 100c10 8 22 12 36 12s26-4 36-12c2 6 2 12-1 17H25c-3-5-3-11-1-17z" fill="#3cb35a" />
            <path d="M52 102l-2 12M68 102l2 12" stroke="#f2fff4" strokeWidth="2" strokeLinecap="round" />
            <circle cx="50" cy="115" r="1.8" fill="#f2fff4" />
            <circle cx="70" cy="115" r="1.8" fill="#f2fff4" />
            <g fill="rgb(255 255 255 / 0.2)" stroke={INK} strokeWidth="2.2">
              <circle cx="46" cy="84" r="10" />
              <circle cx="74" cy="84" r="10" />
              <path d="M56 83h8" fill="none" />
            </g>
          </g>
        );
      case 'anime':
        return (
          <g>
            <path
              d="M22 74L14 50l16 6-4-24 16 14 6-26 12 22 12-24 4 26 16-14-2 24 16-6-8 24C86 62 74 58 60 58S34 62 22 74z"
              fill="#b48cff"
              stroke="#8a63e0"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M23 74c11-8 24-11 37-11s26 3 37 11l-1 8c-11-7-23-10-36-10s-25 3-36 10z" fill="#2b4c9b" />
            <rect x="46" y="64" width="28" height="12" rx="3" fill="#d6dbe8" stroke="#8b95ad" strokeWidth="1.5" />
            <path d="M54 72c3-4 9-5 12-2-3 1-6 3-7 6" stroke="#8b95ad" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <path d="M23 76l-12 10 3 4 12-8z" fill="#2b4c9b" />
            <path d="M26 104c10 6 22 9 34 9s24-3 34-9l2 8c-10 7-24 10-36 10s-26-3-36-10z" fill="#e63946" />
            <path d="M82 110l12 16-9 2-8-15z" fill="#c62f3b" />
          </g>
        );
      case 'violinista':
        return (
          <g>
            <path d="M22 94c10 11 24 17 38 17s28-6 38-17c3 8 1 17-3 22H25c-4-5-6-14-3-22z" fill="#2b2f45" />
            <path d="M50 103l10 13 10-13c-3-1.5-6.5-2-10-2s-7 .5-10 2z" fill="#fff" />
            <path d="M44 101l6 2 10 13-11-6zM76 101l-6 2-10 13 11-6z" fill="#1d2032" />
            <path d="M60 104l-8-4.5v9zM60 104l8-4.5v9z" fill="#141522" />
            <circle cx="60" cy="104" r="2.2" fill="#e63946" />
            <g transform="rotate(-32 22 96)">
              <rect x="20" y="58" width="4" height="26" rx="1.5" fill="#3b2416" />
              <ellipse cx="22" cy="88" rx="8" ry="6.5" fill="#c0612d" />
              <ellipse cx="22" cy="102" rx="10" ry="8.5" fill="#c0612d" />
              <rect x="17" y="92" width="10" height="5" fill="#c0612d" />
              <path d="M21 84v24M23 84v24" stroke="#f3e2c0" strokeWidth="0.7" />
              <rect x="19" y="104" width="6" height="3" rx="1" fill="#3b2416" />
            </g>
            <path d="M4 112L46 78" stroke="#8b5a2b" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M6 114L48 80" stroke="#f3e2c0" strokeWidth="0.9" />
            <g className="broto__extras">
              <Note x={100} y={52} fill="#ffd84d" />
              <Note x={108} y={78} fill="#ffb3e1" />
            </g>
          </g>
        );
      default:
        return null;
    }
  })();

  const hasLeaves = pet !== 'cogumelo';
  const character: ReactNode = (
    <>
      {back}
      {hasLeaves ? leaves : null}
      {pet === 'neko' ? (
        <g>
          <path d="M27 72L30 42 52 55z" fill={palette.bodyTop} stroke="#e4d9bb" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M93 72L90 42 68 55z" fill={palette.bodyTop} stroke="#e4d9bb" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M32 62L33.5 49 44 56z" fill="#5cc97f" />
          <path d="M88 62L86.5 49 76 56z" fill="#5cc97f" />
        </g>
      ) : null}

      <path d={pet === 'espirito' ? GHOST_PATH : BODY_PATH} fill={`url(#${body})`} opacity={palette.bodyOpacity ?? 1} />

      {pet === 'tech' ? (
        <>
          <rect x="29" y="66" width="62" height="38" rx="18" fill="#1d2148" />
          <rect x="33" y="69" width="54" height="6" rx="3" fill="#ffffff" opacity="0.08" />
          <Face pet={pet} mood={mood} color="#8ff0b3" y={84} mouthY={93} lid="#1d2148" />
        </>
      ) : (
        <>
          <ellipse cx="33.5" cy="96" rx="5.5" ry="3.5" fill={palette.cheek} opacity="0.75" />
          <ellipse cx="86.5" cy="96" rx="5.5" ry="3.5" fill={palette.cheek} opacity="0.75" />
          {pet === 'preguica' ? front : null}
          <Face pet={pet} mood={mood} lid={palette.bodyTop} />
        </>
      )}

      {pet === 'preguica' ? null : front}
      {hasPaws ? (
        <Paws
          fill={pet === 'luminho' ? '#d8f9b8' : pet === 'preguica' ? '#8a6544' : '#fffaf0'}
          stroke={pet === 'preguica' ? '#5e4129' : '#d9cfb2'}
        />
      ) : null}
    </>
  );

  const floating = pet === 'espirito';

  return (
    <>
      <defs>
        <linearGradient id={leaf} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2fae63" />
          <stop offset="1" stopColor="#bdf36c" />
        </linearGradient>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.bodyTop} />
          <stop offset="1" stopColor={palette.bodyBottom} />
        </linearGradient>
        {pet === 'cogumelo' ? (
          <linearGradient id={cap} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff8a7a" />
            <stop offset="1" stopColor="#e04848" />
          </linearGradient>
        ) : null}
        {palette.glow ? (
          <radialGradient id={glow}>
            <stop offset="0.45" stopColor={palette.glow} stopOpacity="0.55" />
            <stop offset="1" stopColor={palette.glow} stopOpacity="0" />
          </radialGradient>
        ) : null}
      </defs>

      <ellipse
        className="broto__shadow"
        cx="60"
        cy={pet === 'vasinho' ? 127 : floating ? 128 : 123}
        rx={floating ? 22 : 30}
        ry={floating ? 4 : 5.5}
        fill="#000"
        opacity={floating ? 0.12 : 0.2}
      />

      {pet === 'bolha' ? (
        <g>
          {/* Terrário de vidro com tampa de rolha. */}
          <path d="M22 36h76v4c6 4 10 12 10 22v50c0 9-7 16-16 16H28c-9 0-16-7-16-16V62c0-10 4-18 10-22z" fill="#ffffff" fillOpacity="0.1" />
          <path d="M13 104c14-6 30-8 47-8s33 2 47 8v8c0 9-7 16-16 16H29c-9 0-16-7-16-16z" fill="#7a5236" />
          <path d="M13 104c14-6 30-8 47-8s33 2 47 8c-14 3-30 4-47 4s-33-1-47-4z" fill="#4cc06c" />
          <circle cx="26" cy="116" r="2.4" fill="#a87d5a" />
          <circle cx="92" cy="119" r="2" fill="#a87d5a" />
          {/* A animação CSS troca o `transform`: a escala fica num grupo de fora. */}
          <g transform="translate(60 104) scale(0.62) translate(-60 -116)">
            <g className="broto__body">{character}</g>
          </g>
          <path d="M22 36h76v4c6 4 10 12 10 22v50c0 9-7 16-16 16H28c-9 0-16-7-16-16V62c0-10 4-18 10-22z" fill="none" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="2.4" />
          <rect x="28" y="20" width="64" height="16" rx="5" fill="#c98b4f" />
          <rect x="28" y="20" width="64" height="5" rx="2.5" fill="#dca46a" />
          <path d="M20 66c0-8 3-14 8-18" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="4" strokeLinecap="round" fill="none" />
          <g className="broto__extras" fill="#ffffff" fillOpacity="0.7">
            <circle cx="94" cy="58" r="3" />
            <circle cx="88" cy="74" r="1.8" />
            <circle cx="98" cy="84" r="2.2" />
          </g>
        </g>
      ) : pet === 'vasinho' ? (
        <g>
          <g transform="translate(0 -6)">
            <g className="broto__body">{character}</g>
          </g>
          <path d="M24 92h72l-9 34H33z" fill="#f6efe2" />
          <path d="M33 126h54l2-6H31z" fill="#e5d9c2" />
          <rect x="18" y="86" width="84" height="13" rx="6.5" fill="#fbf6ec" stroke="#e5d9c2" strokeWidth="1.5" />
          <path d="M60 120c0-8 5-12 10-12 0 7-5 12-10 12zM60 120c0-8-5-12-10-12 0 7 5 12 10 12z" fill="#3cb35a" />
          <ellipse cx="44" cy="87" rx="7" ry="4.5" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.3" />
          <ellipse cx="76" cy="87" rx="7" ry="4.5" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.3" />
        </g>
      ) : (
        <g className="broto__body">{character}</g>
      )}

      {scene ? <SceneFx pet={pet} scene={scene} /> : null}
      <Accessory kind={accessory} />
      {scene === 'training' ? <Sweat /> : null}

      {pet === 'luminho' || pet === 'espirito' ? (
        <g className="broto__extras">
          <Sparkle x={14} y={46} r={6} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
          <Sparkle x={104} y={40} r={4} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
          <Sparkle x={108} y={112} r={3} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
          {pet === 'luminho' ? (
            <>
              <circle cx="20" cy="104" r="2.6" fill="#f3ff9e" />
              <circle cx="98" cy="22" r="2" fill="#f3ff9e" />
            </>
          ) : null}
        </g>
      ) : null}

      {pet === 'sonolento' && mood !== 'sleepy' && mood !== 'yawn' ? (
        <g className="broto__extras" fill="#c9b8ff" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
          <text x="100" y="40" fontSize="11">z</text>
          <text x="108" y="28" fontSize="8">z</text>
        </g>
      ) : null}

      <MoodExtras mood={pet === 'estressado' && mood === 'worried' ? 'happy' : mood} />
    </>
  );
}

import type { ReactNode } from 'react';
import type { PetId } from '@shared/pets';

export type BrotoMood = 'happy' | 'wink' | 'party' | 'sleepy' | 'worried';
export type PetAccessory = 'dumbbell' | 'none';

const INK = '#2b2550';
const LEAF_DARK = '#2fae63';

type EyeStyle = 'dots' | 'arcs' | 'closed' | 'wink';

interface Palette {
  bodyTop: string;
  bodyBottom: string;
  bodyOpacity?: number;
  cheek: string;
  glow?: string;
}

const PALETTES: Partial<Record<PetId, Palette>> = {
  tech: { bodyTop: '#ffffff', bodyBottom: '#dfe4f0', cheek: '#ff9db5' },
  luminho: { bodyTop: '#ecffd2', bodyBottom: '#9be27a', cheek: '#ffb0c4', glow: '#d8ff7a' },
  espirito: { bodyTop: '#f4fff8', bodyBottom: '#bff0d6', bodyOpacity: 0.9, cheek: '#ffb7cb', glow: '#b8ffd9' },
};

const DEFAULT_PALETTE: Palette = { bodyTop: '#fffdf6', bodyBottom: '#efe7cf', cheek: '#ff9db5' };

/** Estilo de olho de cada pet quando está feliz (o padrão). */
const HAPPY_EYES: Partial<Record<PetId, EyeStyle>> = {
  classico: 'dots',
  zen: 'closed',
  aventureiro: 'wink',
};

function eyeStyle(pet: PetId, mood: BrotoMood): EyeStyle {
  if (mood === 'worried') return 'dots';
  if (mood === 'sleepy') return 'closed';
  if (mood === 'party') return pet === 'classico' ? 'closed' : 'arcs';
  if (mood === 'wink') return 'wink';
  return HAPPY_EYES[pet] ?? 'arcs';
}

function Eye({ x, y, style, color }: { x: number; y: number; style: 'open' | 'arc' | 'lid'; color: string }) {
  if (style === 'open') {
    return (
      <>
        <ellipse cx={x} cy={y} rx="4.6" ry="5.6" fill={color} />
        <circle cx={x + 1.6} cy={y - 2.2} r="1.5" fill="#fff" />
      </>
    );
  }
  if (style === 'arc') {
    return <path d={`M${x - 5.5} ${y + 2.5}q5.5 -8 11 0`} stroke={color} strokeWidth="3" strokeLinecap="round" fill="none" />;
  }
  return <path d={`M${x - 5} ${y}q5 4 10 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
}

function Eyes({ style, color = INK, y = 84 }: { style: EyeStyle; color?: string; y?: number }) {
  const left = style === 'dots' || style === 'wink' ? 'open' : style === 'arcs' ? 'arc' : 'lid';
  const right = style === 'dots' ? 'open' : style === 'wink' ? 'arc' : style === 'arcs' ? 'arc' : 'lid';
  return (
    <g className="broto__eyes">
      <Eye x={46} y={y} style={left} color={color} />
      <Eye x={74} y={y} style={right} color={color} />
    </g>
  );
}

function Mouth({ mood, pet, color = INK, y = 97.5 }: { mood: BrotoMood; pet: PetId; color?: string; y?: number }) {
  if (pet === 'passaro') {
    return (
      <g>
        <path d={`M53 ${y - 3.5}l7 -4 7 4 -7 6z`} fill="#ffb02e" />
        <path d={`M53 ${y - 3.5}l7 2 7 -2`} stroke="#d9861a" strokeWidth="1.2" fill="none" />
      </g>
    );
  }
  if (pet === 'neko' && mood !== 'worried') {
    return <path d={`M53.5 ${y - 1}q3.25 4.5 6.5 0q3.25 4.5 6.5 0`} stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" />;
  }
  if (mood === 'worried') return <path d={`M54 ${y + 3.5}q6 -5 12 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
  if (mood === 'party' || pet === 'aventureiro') {
    return (
      <>
        <path d={`M51.5 ${y - 0.5}q8.5 10.5 17 0z`} fill={color} />
        <ellipse cx="60" cy={y + 4.5} rx="3.4" ry="2" fill="#ff7a93" />
      </>
    );
  }
  if (mood === 'sleepy') return <path d={`M56.5 ${y + 2}q3.5 2.5 7 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
  return <path d={`M53.5 ${y}q6.5 6.5 13 0`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />;
}

function Paws({ y = 113, fill = '#fffaf0' }: { y?: number; fill?: string }) {
  return (
    <g fill={fill} stroke="#d9cfb2" strokeWidth="1.4">
      <ellipse cx="45" cy={y} rx="8" ry="5.2" />
      <ellipse cx="75" cy={y} rx="8" ry="5.2" />
    </g>
  );
}

function Sparkle({ x, y, r, fill = '#fff' }: { x: number; y: number; r: number; fill?: string }) {
  return <path d={`M${x} ${y - r}Q${x + r * 0.22} ${y - r * 0.22} ${x + r} ${y}Q${x + r * 0.22} ${y + r * 0.22} ${x} ${y + r}Q${x - r * 0.22} ${y + r * 0.22} ${x - r} ${y}Q${x - r * 0.22} ${y - r * 0.22} ${x} ${y - r}z`} fill={fill} />;
}

const BODY_PATH = 'M60 48c24 0 36 14 38 34 2 22-14 34-38 34S20 104 22 82c2-20 14-34 38-34z';
const GHOST_PATH =
  'M60 48c24 0 36 14 38 34 1.5 13-2 23-7 29-4 4-8 1-11-2-3 4-8 6-12 1-4 5-10 5-13 0-3 3-8 5-11 1-6-6-9-16-8-29 2-20 14-34 38-34z';

interface PetArtProps {
  pet: PetId;
  mood?: BrotoMood;
  accessory?: PetAccessory;
  /** Prefixo único para os ids de gradiente (vários pets na mesma tela). */
  uid: string;
}

/** Desenho de um pet. Puro SVG: também é usado para gerar as imagens estáticas (avisos e compartilhamento). */
export function PetArt({ pet, mood = 'happy', accessory = 'none', uid }: PetArtProps) {
  const palette = PALETTES[pet] ?? DEFAULT_PALETTE;
  const leaf = `${uid}-leaf`;
  const body = `${uid}-body`;
  const glow = `${uid}-glow`;
  const eyes = eyeStyle(pet, mood);
  const hasPaws = ['companheiro', 'bolha', 'neko', 'cogumelo', 'zen', 'luminho'].includes(pet) && accessory === 'none';

  const leaves: ReactNode = (
    <>
      <path d="M60 52V32" stroke={LEAF_DARK} strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <path className="broto__leaf broto__leaf--l" d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill={`url(#${leaf})`} />
      <path className="broto__leaf broto__leaf--r" d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill={`url(#${leaf})`} />
    </>
  );

  const ringBack =
    pet === 'luminho' || pet === 'espirito' ? (
      <path d="M8 96C10 84 40 76 66 76s48 6 46 14" stroke={pet === 'luminho' ? '#efff9a' : '#d9fff0'} strokeWidth="3.4" fill="none" opacity="0.7" strokeLinecap="round" />
    ) : null;
  const ringFront =
    pet === 'luminho' || pet === 'espirito' ? (
      <path d="M112 90c-2 10-30 18-58 18S6 104 8 96" stroke={pet === 'luminho' ? '#efff9a' : '#d9fff0'} strokeWidth="3.4" fill="none" strokeLinecap="round" />
    ) : null;

  const face: ReactNode =
    pet === 'tech' ? (
      <>
        <rect x="29" y="66" width="62" height="38" rx="18" fill="#1d2148" />
        <rect x="33" y="69" width="54" height="6" rx="3" fill="#ffffff" opacity="0.08" />
        <Eyes style={eyes === 'dots' ? 'dots' : eyes} color="#8ff0b3" y={84} />
        <Mouth mood={mood} pet={pet} color="#8ff0b3" y={93} />
      </>
    ) : (
      <>
        <ellipse cx="33.5" cy="96" rx="5.5" ry="3.5" fill={palette.cheek} opacity="0.75" />
        <ellipse cx="86.5" cy="96" rx="5.5" ry="3.5" fill={palette.cheek} opacity="0.75" />
        <Eyes style={eyes} />
        <Mouth mood={mood} pet={pet} />
      </>
    );

  const character: ReactNode = (
    <>
      {pet === 'luminho' || pet === 'espirito' ? <ellipse cx="60" cy="82" rx="50" ry="46" fill={`url(#${glow})`} /> : null}
      {ringBack}

      {pet === 'cogumelo' ? null : leaves}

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
        <g>
          <circle cx="22" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
          <circle cx="22" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
          <circle cx="98" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
          <circle cx="98" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
        </g>
      ) : null}

      {pet === 'cogumelo' ? (
        <g>
          <path d="M14 80C14 50 34 33 60 33s46 17 46 47c-14-6-30-8-46-8s-32 2-46 8z" fill="#3cb35a" />
          <path d="M14 80c14-6 30-8 46-8s32 2 46 8" stroke="#24884a" strokeWidth="2" fill="none" />
          <circle cx="40" cy="52" r="6" fill="#ffffff" opacity="0.92" />
          <circle cx="76" cy="47" r="7.5" fill="#ffffff" opacity="0.92" />
          <circle cx="92" cy="66" r="4.5" fill="#ffffff" opacity="0.92" />
          <circle cx="26" cy="68" r="4" fill="#ffffff" opacity="0.92" />
          <circle cx="58" cy="64" r="3.5" fill="#ffffff" opacity="0.92" />
          <path d="M60 38V24" stroke={LEAF_DARK} strokeWidth="5" strokeLinecap="round" />
          <path className="broto__leaf broto__leaf--l" d="M60 26C46 27 36 19 34 6c14-1 24 7 26 20z" fill={`url(#${leaf})`} />
          <path className="broto__leaf broto__leaf--r" d="M60 26C61 9 73 0 91 0c1 17-11 27-31 26z" fill={`url(#${leaf})`} />
        </g>
      ) : null}

      {face}

      {pet === 'classico' ? (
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
      ) : null}

      {pet === 'neko' ? (
        <g stroke="#9c9480" strokeWidth="1.6" strokeLinecap="round">
          <path d="M14 92l14 2M15 99l13-1" />
          <path d="M106 92l-14 2M105 99l-13-1" />
        </g>
      ) : null}

      {pet === 'zen' ? (
        <g>
          <path d="M21 90c12 9 26 13 39 13s27-4 39-13l2 12c-12 10-28 14-41 14s-29-4-41-14z" fill="#3cb35a" />
          <path d="M21 90c12 9 26 13 39 13s27-4 39-13" stroke="#24884a" strokeWidth="1.8" fill="none" />
          <path d="M86 104l12 15-10 2-7-13z" fill="#2f9e50" />
          <path d="M66 112c0-7 6-11 11-11 0 6-5 11-11 11z" fill="#c8f58a" />
        </g>
      ) : null}

      {pet === 'passaro' ? (
        <g>
          <path d="M23 88c-10 0-16 8-17 16 8 1 16-3 20-10z" fill="#3cb35a" />
          <path d="M97 88c10 0 16 8 17 16-8 1-16-3-20-10z" fill="#3cb35a" />
          <path d="M14 98l8-4M106 98l-8-4" stroke="#24884a" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ) : null}

      {pet === 'aventureiro' ? (
        <g>
          {/* Alça da mochila por cima do corpo e a mochila apoiada ao lado. */}
          <path d="M26 96c4-16 12-28 26-36" stroke="#24884a" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="8" y="88" width="27" height="28" rx="8" fill="#3cb35a" />
          <rect x="8" y="88" width="27" height="11" rx="6" fill="#2f9e50" />
          <rect x="17.5" y="102" width="8" height="7" rx="2" fill="#24884a" />
          <circle cx="21.5" cy="94" r="1.8" fill="#c8f58a" />
          <ellipse cx="34" cy="108" rx="7" ry="5" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
      ) : null}

      {hasPaws ? <Paws fill={pet === 'luminho' ? '#d8f9b8' : '#fffaf0'} /> : null}
      {ringFront}
    </>
  );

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
        {palette.glow ? (
          <radialGradient id={glow}>
            <stop offset="0.45" stopColor={palette.glow} stopOpacity="0.55" />
            <stop offset="1" stopColor={palette.glow} stopOpacity="0" />
          </radialGradient>
        ) : null}
      </defs>

      <ellipse className="broto__shadow" cx="60" cy={pet === 'vasinho' ? 127 : 123} rx="30" ry="5.5" fill="#000" opacity="0.2" />

      {pet === 'bolha' ? (
        <g>
          <circle cx="60" cy="70" r="54" fill="#ffffff" fillOpacity="0.1" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2.4" />
          <path d="M14 96c10 22 30 28 46 28s36-6 46-28c-14 8-30 10-46 10s-32-2-46-10z" fill="#4cc06c" />
          {/* A animação CSS troca o `transform`: a escala fica num grupo de fora. */}
          <g transform="translate(60 112) scale(0.74) translate(-60 -112)">
            <g className="broto__body">{character}</g>
          </g>
          <path d="M30 36c8-10 20-16 32-17" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="4" strokeLinecap="round" fill="none" />
          <g className="broto__extras">
            <Sparkle x={110} y={20} r={7} />
            <Sparkle x={96} y={44} r={3.5} />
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

      {accessory === 'dumbbell' ? (
        <g>
          <rect x="24" y="104" width="72" height="6" rx="3" fill="#8b8fa8" />
          <rect x="16" y="95" width="11" height="24" rx="4" fill="#ff7d4d" />
          <rect x="93" y="95" width="11" height="24" rx="4" fill="#ff7d4d" />
          <rect x="11" y="99" width="6" height="16" rx="3" fill="#e2582a" />
          <rect x="103" y="99" width="6" height="16" rx="3" fill="#e2582a" />
          <ellipse cx="45" cy="107" rx="8" ry="5.4" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
          <ellipse cx="75" cy="107" rx="8" ry="5.4" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4" />
        </g>
      ) : null}

      {pet === 'luminho' || pet === 'espirito' ? (
        <g className="broto__extras">
          <Sparkle x={14} y={46} r={6} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
          <Sparkle x={104} y={40} r={4} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
          <Sparkle x={108} y={112} r={3} fill={pet === 'luminho' ? '#f3ff9e' : '#ffffff'} />
        </g>
      ) : null}

      {mood === 'worried' ? <path d="M98 58q5 7 0 11-5-4 0-11z" fill="#9ad7ff" /> : null}
      {mood === 'party' ? (
        <g className="broto__extras">
          <circle cx="14" cy="50" r="3.2" fill="#ffd84d" />
          <circle cx="108" cy="58" r="2.8" fill="#ff93d2" />
          <rect x="100" y="28" width="9" height="4" rx="2" fill="#72ccff" transform="rotate(32 104.5 30)" />
          <rect x="8" y="76" width="9" height="4" rx="2" fill="#ff8a5c" transform="rotate(-28 12.5 78)" />
        </g>
      ) : null}
      {mood === 'sleepy' ? (
        <g className="broto__extras" fill="currentColor" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
          <text x="96" y="52" fontSize="13">z</text>
          <text x="106" y="38" fontSize="10">z</text>
        </g>
      ) : null}
    </>
  );
}

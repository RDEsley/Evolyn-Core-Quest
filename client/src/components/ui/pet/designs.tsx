import type { ReactNode } from 'react';
import type { PetId } from '@shared/pets';
import type { BrotoMood } from '../pet-moods';
import {
  AccessoryPart,
  BODY_PATH,
  Cheeks,
  Face,
  INK,
  LEAF_DARK,
  Leaves,
  MoodExtras,
  Paws,
  Sparkle,
  SweatDrop,
  type ArtIds,
  type FaceStyle,
  type Palette,
} from './parts';
import type { PetArtContext, PetBuild, PetLayer } from './layers';

/** Desenho dos pets grátis e da loja (os pagos com dinheiro ficam em `premium-art.tsx`). */

const DEFAULT_PALETTE: Palette = { bodyTop: '#fffdf6', bodyBottom: '#efe7cf', cheek: '#ff9db5' };

interface Part {
  key: string;
  anim?: string;
  origin?: readonly [number, number];
  group?: 'char' | 'front' | 'fx';
  render: (ids: ArtIds, ctx: PetArtContext) => ReactNode;
}

interface Design {
  palette?: Palette;
  face?: Partial<FaceStyle>;
  /** Sem folhas no topo (o Cogumelo tem as dele no chapéu). */
  noLeaves?: boolean;
  /** Atrás das folhas (capuz, mochila, rabo parado...). */
  back?: (ids: ArtIds) => ReactNode;
  /** Entre as folhas e o corpo (orelhas). */
  ears?: (ids: ArtIds, palette: Palette) => ReactNode;
  /** Sobre o corpo, antes do rosto (máscara, manchas). */
  under?: (ids: ArtIds) => ReactNode;
  /** Sobre o rosto (óculos, chapéu, roupas). */
  deco?: (ids: ArtIds, mood: BrotoMood) => ReactNode;
  paws?: { fill: string; stroke: string } | false;
  cheeks?: boolean;
  /** Peças com movimento próprio. */
  parts?: Part[];
}

const ROUND_GLASSES = (
  <g fill="rgb(255 255 255 / 0.28)" stroke={INK} strokeWidth="2.6">
    <circle cx="46" cy="84" r="11.5" />
    <circle cx="74" cy="84" r="11.5" />
    <path d="M57.5 82q2.5-2.5 5 0" fill="none" strokeLinecap="round" />
  </g>
);

const DESIGNS: Partial<Record<PetId, Design>> = {
  classico: {
    paws: false,
    deco: () => (
      <>
        {ROUND_GLASSES}
        <g fill="#2fae63">
          <path d="M60 109l-7.5-4v8z" />
          <path d="M60 109l7.5-4v8z" />
          <circle cx="60" cy="109" r="2.3" fill="#1f8f4d" />
        </g>
      </>
    ),
  },

  // Filhote: mancha no olho, bandana, língua de fora e um rabinho de folha que abana.
  companheiro: {
    palette: { bodyTop: '#fff8ec', bodyBottom: '#f1dcbc', cheek: '#ff9db5' },
    face: {
      mouth: (y, color) => (
        <>
          <path d={`M52.5 ${y - 1}q7.5 9 15 0z`} fill={color} />
          <path d={`M57 ${y + 3}q3 5.5 6 0z`} fill="#ff7a93" />
        </>
      ),
    },
    under: () => <ellipse cx="75" cy="82" rx="10" ry="9" fill="#e9c897" />,
    deco: () => (
      <g>
        <path d="M27 101c9 7 20 10 33 10s24-3 33-10l-1.5 7.5c-9 6-19 9-31.5 9s-22.5-3-31.5-9z" fill="#ff7d4d" />
        <path d="M49 109l11 14 11-14c-3.5 1.2-7 1.8-11 1.8s-7.5-.6-11-1.8z" fill="#ff7d4d" stroke="#e2582a" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="56" cy="113" r="1.2" fill="#fff" />
        <circle cx="63" cy="115.5" r="1.2" fill="#fff" />
        <circle cx="38" cy="107" r="1.1" fill="#fff" />
        <circle cx="82" cy="107" r="1.1" fill="#fff" />
        <ellipse cx="60" cy="91.5" rx="3.4" ry="2.4" fill={INK} />
      </g>
    ),
    parts: [
      {
        key: 'tail',
        anim: 'wag',
        origin: [92, 106],
        render: (ids) => <path d="M92 106c6-8 16-9 22-17 2 11-7 20-22 17z" fill={`url(#${ids.leaf})`} />,
      },
    ],
  },

  tech: {
    palette: { bodyTop: '#ffffff', bodyBottom: '#dfe4f0', cheek: '#ff9db5' },
    face: { color: '#8ff0b3', mouthY: 93, lid: '#1d2148' },
    cheeks: false,
    under: () => (
      <>
        <rect x="29" y="66" width="62" height="38" rx="18" fill="#1d2148" />
        <rect x="33" y="69" width="54" height="6" rx="3" fill="#ffffff" opacity="0.08" />
      </>
    ),
    deco: () => (
      <g>
        <circle cx="22" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
        <circle cx="22" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
        <circle cx="98" cy="84" r="8" fill="#ffffff" stroke="#c9cfdf" strokeWidth="1.5" />
        <circle cx="98" cy="84" r="4.5" fill="none" stroke="#8ff0b3" strokeWidth="2.6" />
      </g>
    ),
  },

  // Monge em posição de lótus: olhos fechados, ponto no meio da testa e colar de contas.
  zen: {
    face: { eyes: 'lid', brows: 'soft' },
    paws: false,
    deco: () => (
      <g>
        <circle cx="60" cy="70" r="2" fill="#5fd37f" />
        <g fill="#c98b4f" stroke="#8a5a2b" strokeWidth="0.8">
          {[
            [36, 99],
            [41, 102.5],
            [46.5, 105],
            [52.6, 106.6],
            [60, 107.2],
            [67.4, 106.6],
            [73.5, 105],
            [79, 102.5],
            [84, 99],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="2.3" />
          ))}
        </g>
        <path d="M60 109c-3 2-3.5 6 0 8.5 3.5-2.5 3-6.5 0-8.5z" fill="#3cb35a" />
        <g fill="#efe7cf" stroke="#d9cfb2" strokeWidth="1.4">
          <ellipse cx="46" cy="116" rx="16" ry="5.6" transform="rotate(8 46 116)" />
          <ellipse cx="74" cy="116" rx="16" ry="5.6" transform="rotate(-8 74 116)" />
        </g>
        <g fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.4">
          <ellipse cx="33" cy="111" rx="6.5" ry="4.6" />
          <ellipse cx="87" cy="111" rx="6.5" ry="4.6" />
        </g>
      </g>
    ),
    parts: [
      {
        key: 'leaf-orbit',
        group: 'fx',
        anim: 'orbit',
        origin: [60, 82],
        render: (ids) => <path d="M104 60c-6 0-9-4-9-9 6 0 9 4 9 9z" fill={`url(#${ids.leaf})`} />,
      },
    ],
  },

  passaro: {
    palette: { bodyTop: '#e3ffe6', bodyBottom: '#8ddea6', cheek: '#ff9db5' },
    face: {
      mouth: (y) => (
        <g>
          <path d={`M52.5 ${y - 3.5}l7.5 -4 7.5 4 -7.5 6.5z`} fill="#ffb02e" />
          <path d={`M52.5 ${y - 3.5}l7.5 2 7.5 -2`} stroke="#d9861a" strokeWidth="1.2" fill="none" />
        </g>
      ),
    },
    deco: () => (
      <g>
        <ellipse cx="60" cy="104" rx="19" ry="11" fill="#f4fff2" opacity="0.9" />
        <path d="M50 116v6l-4 3M50 122l4 3M70 116v6l-4 3M70 122l4 3" stroke="#f08a1c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </g>
    ),
    parts: [
      {
        key: 'wing-l',
        anim: 'wing-l',
        origin: [30, 88],
        render: () => (
          <g>
            <path d="M26 84c-12 1-19 11-20 22 11 2 21-4 25-14z" fill="#3cb35a" />
            <path d="M12 101l9-4" stroke="#24884a" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ),
      },
      {
        key: 'wing-r',
        anim: 'wing-r',
        origin: [90, 88],
        render: () => (
          <g>
            <path d="M94 84c12 1 19 11 20 22-11 2-21-4-25-14z" fill="#3cb35a" />
            <path d="M108 101l-9-4" stroke="#24884a" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ),
      },
    ],
  },

  aventureiro: {
    paws: false,
    back: () => (
      <g>
        <rect x="12" y="74" width="20" height="32" rx="8" fill="#3cb35a" />
        <rect x="88" y="74" width="20" height="32" rx="8" fill="#3cb35a" />
        <rect x="12" y="74" width="20" height="10" rx="5" fill="#2f9e50" />
        <rect x="88" y="74" width="20" height="10" rx="5" fill="#2f9e50" />
      </g>
    ),
    deco: () => (
      <g>
        <path d="M33 64c3 16 5 32 5 46M87 64c-3 16-5 32-5 46" stroke="#7a5236" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <rect x="34" y="96" width="9" height="6" rx="2" fill="#c9a26b" />
        <rect x="77" y="96" width="9" height="6" rx="2" fill="#c9a26b" />
        <ellipse cx="60" cy="56" rx="42" ry="8.5" fill="#c9a26b" />
        <path d="M36 56c0-15 10-24 24-24s24 9 24 24z" fill="#ddb880" />
        <path d="M36.5 49h47v6.5h-47z" fill="#7a5236" />
        <path d="M24 57c10 4 24 6 36 6s26-2 36-6" stroke="#a8844e" strokeWidth="1.6" fill="none" />
      </g>
    ),
  },

  neko: {
    paws: { fill: '#fffaf0', stroke: '#d9cfb2' },
    face: {
      mouth: (y, color) => <path d={`M53.5 ${y - 1}q3.25 4.5 6.5 0q3.25 4.5 6.5 0`} stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" />,
    },
    ears: (_ids, palette) => (
      <g>
        <path d="M27 72L30 42 52 55z" fill={palette.bodyTop} stroke="#e4d9bb" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M93 72L90 42 68 55z" fill={palette.bodyTop} stroke="#e4d9bb" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M32 62L33.5 49 44 56z" fill="#5cc97f" />
        <path d="M88 62L86.5 49 76 56z" fill="#5cc97f" />
      </g>
    ),
    deco: () => (
      <g stroke="#9c9480" strokeWidth="1.6" strokeLinecap="round">
        <path d="M14 92l14 2M15 99l13-1" />
        <path d="M106 92l-14 2M105 99l-13-1" />
      </g>
    ),
    parts: [
      {
        key: 'tail',
        anim: 'tail',
        origin: [90, 110],
        render: () => <path d="M90 110c16 2 24-8 22-22-1-6 4-8 7-4" stroke="#efe7cf" strokeWidth="7" strokeLinecap="round" fill="none" />,
      },
    ],
  },

  cogumelo: {
    noLeaves: true,
    paws: { fill: '#fffaf0', stroke: '#d9cfb2' },
    deco: (ids) => (
      <g>
        <path d="M16 74C16 47 36 30 60 30s44 17 44 44c-12-5-28-7-44-7s-32 2-44 7z" fill={`url(#${ids.cap})`} />
        <path d="M16 74c12-5 28-7 44-7s32 2 44 7" stroke="#b83232" strokeWidth="2" fill="none" />
        <ellipse cx="40" cy="48" rx="6.5" ry="5" fill="#fff" opacity="0.95" />
        <ellipse cx="74" cy="43" rx="8" ry="6" fill="#fff" opacity="0.95" />
        <ellipse cx="92" cy="62" rx="4.5" ry="3.6" fill="#fff" opacity="0.95" />
        <ellipse cx="26" cy="64" rx="4" ry="3.2" fill="#fff" opacity="0.95" />
        <ellipse cx="57" cy="60" rx="3.6" ry="2.8" fill="#fff" opacity="0.95" />
        <path d="M60 32V20" stroke={LEAF_DARK} strokeWidth="4.5" strokeLinecap="round" />
      </g>
    ),
    parts: [
      {
        key: 'sprout',
        anim: 'sprout',
        origin: [60, 22],
        render: (ids) => (
          <g transform="translate(60 22) scale(0.62) translate(-60 -34)">
            <Leaves ids={ids} side="l" />
            <Leaves ids={ids} side="r" />
          </g>
        ),
      },
    ],
  },

  // Capuz de moletom em volta do rosto, fones e óculos.
  introvertido: {
    paws: false,
    back: () => <path d="M16 92C16 54 36 38 60 38s44 16 44 54c0 12-4 20-10 25H26c-6-5-10-13-10-25z" fill="#3cb35a" />,
    face: { mouth: (y, color) => <path d={`M56 ${y + 0.5}q4 3 8 0`} stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" /> },
    deco: () => (
      <g>
        <path
          fillRule="evenodd"
          d="M20 88C20 62 38 50 60 50s40 12 40 38c0 9-3 16-8 21H28c-5-5-8-12-8-21zM31 88a29 25 0 1 0 58 0a29 25 0 1 0 -58 0z"
          fill="#2f9e50"
        />
        <path d="M26 106c10 6 21 9 34 9s24-3 34-9c2 4 2 8 0 11H26c-2-3-2-7 0-11z" fill="#3cb35a" />
        <path d="M46 117q14-6 28 0" stroke="#2a8a46" strokeWidth="1.6" fill="none" />
        <path d="M52 109l-2 9M68 109l2 9" stroke="#f2fff4" strokeWidth="2" strokeLinecap="round" />
        <circle cx="50" cy="119" r="1.8" fill="#f2fff4" />
        <circle cx="70" cy="119" r="1.8" fill="#f2fff4" />
        <g fill="rgb(255 255 255 / 0.2)" stroke={INK} strokeWidth="2.2">
          <circle cx="46" cy="84" r="10" />
          <circle cx="74" cy="84" r="10" />
          <path d="M56 83h8" fill="none" />
        </g>
        <path d="M22 76C22 50 38 36 60 36s38 14 38 40" stroke="#4b3f8f" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <rect x="13" y="70" width="13" height="22" rx="6" fill="#5b4fa8" />
        <rect x="94" y="70" width="13" height="22" rx="6" fill="#5b4fa8" />
        <rect x="17" y="76" width="5" height="10" rx="2.5" fill="#c8f58a" />
        <rect x="98" y="76" width="5" height="10" rx="2.5" fill="#c8f58a" />
      </g>
    ),
  },

  sonolento: {
    paws: { fill: '#fffaf0', stroke: '#d9cfb2' },
    face: { eyes: 'half' },
    back: () => (
      <g>
        <rect x="8" y="100" width="104" height="26" rx="13" fill="#c9d8ff" />
        <path d="M14 113h92" stroke="#a9bcef" strokeWidth="2" strokeDasharray="4 4" />
      </g>
    ),
    deco: () => (
      <g>
        <path d="M26 68C28 46 44 37 62 38c13 .6 24 7 32 19l16 24c-9 3-16-1-20-8l-4-7c-18-5-42-5-60 2z" fill="#7b5cd6" />
        <path d="M24 64c12-5 24-7 36-7s24 2 36 7l-1 9c-11-5-23-7-35-7s-24 2-35 7z" fill="#ece6ff" />
        <circle cx="110" cy="82" r="6.5" fill="#fff" />
        <path d="M47 50a5 5 0 1 0 6 6 4 4 0 1 1-6-6z" fill="#ffe27a" />
        <path d="M74 45a4 4 0 1 0 5 5 3.2 3.2 0 1 1-5-5z" fill="#ffe27a" />
        <circle cx="62" cy="54" r="1.4" fill="#ffe27a" />
      </g>
    ),
  },

  // Bicho-preguiça de verdade: máscara clara, listras escuras nos olhos, nariz e garrinhas.
  preguica: {
    palette: { bodyTop: '#c49a6c', bodyBottom: '#93683f', cheek: '#ffb3a1' },
    face: {
      eyes: 'half',
      color: '#140f1f',
      lid: '#4a3220',
      mouthY: 101,
      mouth: (y, color) => <path d={`M55.5 ${y}q4.5 3.5 9 0`} stroke={color} strokeWidth="2.6" strokeLinecap="round" fill="none" />,
    },
    cheeks: false,
    paws: false,
    under: () => (
      <g>
        <ellipse cx="60" cy="88" rx="28" ry="19.5" fill="#f3e2c6" />
        <ellipse cx="44" cy="85" rx="10.5" ry="5.8" fill="#4a3220" transform="rotate(16 44 85)" />
        <ellipse cx="76" cy="85" rx="10.5" ry="5.8" fill="#4a3220" transform="rotate(-16 76 85)" />
        <path d="M26 76q-3 5 0 10M94 76q3 5 0 10M30 66q-2 4 1 7M90 66q2 4-1 7" stroke="#7a5534" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </g>
    ),
    deco: () => (
      <g>
        <ellipse cx="60" cy="94.5" rx="4.4" ry="3" fill="#3a2616" />
        <ellipse cx="59" cy="93.6" rx="1.4" ry="0.8" fill="#fff" opacity="0.6" />
        <g fill="#a67a50" stroke="#6b4a2e" strokeWidth="1.4">
          <ellipse cx="44" cy="113" rx="8.5" ry="5.4" />
          <ellipse cx="76" cy="113" rx="8.5" ry="5.4" />
        </g>
        <path d="M39 117l-1.4 3.6M44 118.4v3.8M49 117l1.4 3.6M71 117l-1.4 3.6M76 118.4v3.8M81 117l1.4 3.6" stroke="#3a2616" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
  },

  // Boxeador: faixa com pontas ao vento, luvas em guarda e curativo na testa.
  lutador: {
    paws: false,
    face: {
      brows: 'determined',
      mouth: (y, color) => <path d={`M54 ${y + 0.5}q7 5 12.5 -1.5`} stroke={color} strokeWidth="2.8" strokeLinecap="round" fill="none" />,
    },
    deco: () => (
      <g>
        <path d="M25 70c10-9 22-13 35-13s25 4 35 13l-2 8c-10-8-21-12-33-12s-23 4-33 12z" fill="#e63946" />
        <path d="M27 71c10-7 21-10 33-10" stroke="#ff8a93" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="94" cy="70" r="4.4" fill="#c62f3b" />
        <g transform="rotate(-22 74 56)">
          <rect x="67" y="53" width="14" height="6" rx="2.4" fill="#f6d3a8" />
          <rect x="72" y="53" width="4" height="6" fill="#e9bd8a" />
        </g>
      </g>
    ),
    parts: [
      {
        key: 'band',
        anim: 'flutter',
        origin: [94, 69],
        render: () => <path d="M94 67l18-9-5 11 11 4-19 3z" fill="#c62f3b" />,
      },
      {
        key: 'glove-l',
        anim: 'guard-l',
        origin: [30, 104],
        render: () => (
          <g>
            <ellipse cx="27" cy="100" rx="13" ry="12" fill="#e63946" />
            <ellipse cx="18.5" cy="104" rx="4.5" ry="5.5" fill="#d02f3c" />
            <path d="M19 94c3-3.5 8-4.5 12-3" stroke="#ff8a93" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <rect x="19" y="109" width="16" height="7" rx="3" fill="#f4f1ea" />
            <path d="M21 112.5h12" stroke="#e63946" strokeWidth="1.2" />
          </g>
        ),
      },
      {
        key: 'glove-r',
        anim: 'guard-r',
        origin: [90, 104],
        render: () => (
          <g>
            <ellipse cx="93" cy="100" rx="13" ry="12" fill="#e63946" />
            <ellipse cx="101.5" cy="104" rx="4.5" ry="5.5" fill="#d02f3c" />
            <path d="M85 94c3-3.5 8-4.5 12-3" stroke="#ff8a93" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <rect x="85" y="109" width="16" height="7" rx="3" fill="#f4f1ea" />
            <path d="M87 112.5h12" stroke="#e63946" strokeWidth="1.2" />
          </g>
        ),
      },
    ],
  },

  // Prazo para ontem: olheiras, notebook, café e papéis voando.
  estressado: {
    paws: false,
    face: {
      brows: 'worried',
      mouth: (y, color) => (
        <path d={`M52.5 ${y + 2}q1.9 -2.6 3.75 0t3.75 0 3.75 0 3.75 0`} stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      ),
    },
    under: () => <path d="M40.5 91.5q5.5 2.6 11 0M68.5 91.5q5.5 2.6 11 0" stroke="#d8c7a4" strokeWidth="1.6" strokeLinecap="round" fill="none" />,
    deco: () => (
      <g>
        <ellipse cx="60" cy="98" rx="28" ry="5" fill="#bfe6ff" opacity="0.35" />
        <rect x="30" y="98" width="60" height="26" rx="4" fill="#cfd5e6" />
        <rect x="30" y="98" width="60" height="3.5" rx="1.75" fill="#e7ebf5" />
        <g transform="translate(60 111) scale(0.36) translate(-60 -24)">
          <path d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill="#2fae63" />
          <path d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill="#5fd37f" />
        </g>
        <path d="M22 124h76l-5 5H27z" fill="#9aa3bd" />
        <rect x="95" y="104" width="13" height="15" rx="3" fill="#ff8a5c" />
        <path d="M108 108c4 0 4 7 0 7" stroke="#ff8a5c" strokeWidth="2.4" fill="none" />
        <ellipse cx="101.5" cy="105" rx="5.6" ry="1.6" fill="#5e3a22" />
      </g>
    ),
    parts: [
      {
        key: 'papers',
        group: 'fx',
        anim: 'papers',
        origin: [60, 40],
        render: () => (
          <g>
            <g transform="rotate(-18 14 40)">
              <rect x="5" y="30" width="18" height="23" rx="2" fill="#fff" />
              <path d="M8 36h12M8 40.5h12M8 45h8" stroke="#b8bfd6" strokeWidth="1.4" />
            </g>
            <g transform="rotate(16 104 30)">
              <rect x="95" y="18" width="17" height="22" rx="2" fill="#fff" />
              <path d="M98 24h11M98 28.5h11M98 33h7" stroke="#b8bfd6" strokeWidth="1.4" />
            </g>
          </g>
        ),
      },
      {
        key: 'steam',
        group: 'fx',
        anim: 'steam',
        origin: [101, 100],
        render: () => <path d="M99 101q-2.5-3 0-6t0-6M104 101q-2.5-3 0-6t0-6" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" fill="none" />,
      },
      {
        key: 'stress',
        group: 'fx',
        anim: 'extras',
        origin: [28, 57],
        render: () => (
          <g>
            <g stroke="#ff4d5e" strokeWidth="2.4" strokeLinecap="round" fill="none">
              <path d="M24 52q3 1 4 4M32 52q-3 1-4 4M24 62q3-1 4-4M32 62q-3-1-4-4" />
            </g>
            <path d="M96 58q5 7 0 11-5-4 0-11z" fill="#9ad7ff" />
          </g>
        ),
      },
    ],
  },

  // Herói de anime: cabelo espetado com mecha, faixa com a folha do Evolyn, cachecol e katana.
  anime: {
    paws: false,
    face: { eyes: 'star', brows: 'determined' },
    back: () => (
      <g>
        <path d="M84 100L104 38" stroke="#3b2a52" strokeWidth="6" strokeLinecap="round" />
        <path d="M99 52l11 4" stroke="#d9a520" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M105 37l4-13" stroke="#2b2550" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M104.6 34l3.4 1.2M105.8 30.4l3.4 1.2M107 26.8l3.4 1.2" stroke="#e8e3ff" strokeWidth="1.4" strokeLinecap="round" />
      </g>
    ),
    deco: () => (
      <g>
        <path
          d="M23 74L17 50l14 7-3-23 15 14 7-24 10 22 10-22 6 24 15-14-3 23 14-7-6 24C86 63 74 59 60 59S34 63 23 74z"
          fill="#9b7bff"
          stroke="#7a5ae0"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M44 34l6 18M66 34l-3 16" stroke="#c8b6ff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M23 74c11-8 24-11 37-11s26 3 37 11l-1 8c-11-7-23-10-36-10s-25 3-36 10z" fill="#2b4c9b" />
        <rect x="46" y="64" width="28" height="12" rx="3" fill="#dfe4f0" stroke="#8b95ad" strokeWidth="1.5" />
        <g transform="translate(60 70) scale(0.22) translate(-60 -24)">
          <path d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z" fill="#2fae63" />
          <path d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z" fill="#5fd37f" />
        </g>
        <path d="M26 104c10 6 22 9 34 9s24-3 34-9l2 8c-10 7-24 10-36 10s-26-3-36-10z" fill="#e63946" />
      </g>
    ),
    parts: [
      {
        key: 'band',
        anim: 'flutter-l',
        origin: [24, 78],
        render: () => <path d="M24 76l-15 7 4 5 13-6zM23 80l-10 13 5 3 8-12z" fill="#2b4c9b" />,
      },
      {
        key: 'scarf',
        anim: 'flutter',
        origin: [84, 110],
        render: () => <path d="M82 110l15 15-9 3-8-15z" fill="#c62f3b" />,
      },
    ],
  },
};

const TWINKLE_SONOLENTO = (
  <g fill="#c9b8ff" fontFamily="var(--ev-font-display, sans-serif)" fontWeight="800">
    <text x="100" y="40" fontSize="11">z</text>
    <text x="108" y="28" fontSize="8">z</text>
  </g>
);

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

function pixelRects(rows: readonly string[], oy: number): ReactNode[] {
  const rects: ReactNode[] = [];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const fill = PIXEL_COLORS[ch];
      if (fill) rects.push(<rect key={`${r}-${c}`} x={c * 6} y={oy + r * 6} width={6} height={6} fill={fill} />);
    });
  });
  return rects;
}

function PixelFace({ mood, blink }: { mood: BrotoMood; blink: boolean }) {
  const px = (c: number, r: number, fill: string, w = 1, h = 1) => (
    <rect key={`${c}-${r}-${fill}`} x={c * 6} y={r * 6} width={w * 6} height={h * 6} fill={fill} />
  );
  const closed = blink || ['party', 'laugh', 'sleepy', 'yawn', 'bliss', 'proud'].includes(mood);
  const eyes: ReactNode[] = [];
  for (const col of [5, 13]) {
    if (closed) eyes.push(px(col, 14, INK, 2, 1));
    else if (mood === 'love') eyes.push(px(col, 13, '#ff4f7b', 2, 2));
    else if (mood === 'surprised') eyes.push(px(col - 0.5, 12.5, INK, 3, 3), px(col + 1.5, 12.5, '#fff', 0.5, 0.5));
    else if (mood === 'dizzy') eyes.push(px(col, 13, INK), px(col + 1, 14, INK));
    else if (mood === 'sad' || mood === 'shy') eyes.push(px(col, 14, INK, 2, 1.5));
    else eyes.push(px(col, 13, INK, 2, 2), px(col + 1, 13, '#fff', 0.5, 0.5));
  }
  const mouth =
    mood === 'surprised' || mood === 'yawn'
      ? [px(9, 16, INK, 2, 2)]
      : mood === 'angry' || mood === 'worried' || mood === 'sad'
        ? [px(8, 17, INK), px(9, 16, INK, 2, 1), px(11, 17, INK)]
        : mood === 'laugh' || mood === 'party'
          ? [px(8, 16, INK, 4, 1), px(9, 17, '#ff7a93', 2, 1)]
          : [px(8, 16, INK), px(9, 17, INK, 2, 1), px(11, 16, INK)];
  const brows = mood === 'angry' ? [px(4, 11, INK, 2, 0.5), px(14, 11, INK, 2, 0.5)] : [];
  return (
    <>
      {eyes}
      {brows}
      {mouth}
      {px(2, 16, '#ff9db5', 2, 1)}
      {px(16, 16, '#ff9db5', 2, 1)}
    </>
  );
}

/** Efeitos exclusivos dos pets lendários nas cenas (Rotina, Treino, Alimentação). */
function sceneFx(pet: PetId): PetLayer | null {
  switch (pet) {
    case 'tech':
      return {
        key: 'scan',
        group: 'fx',
        anim: 'scan',
        render: () => (
          <g>
            <rect x="14" y="40" width="92" height="3" rx="1.5" fill="#6be3ff" opacity="0.85" />
            <rect x="14" y="40" width="92" height="9" rx="3" fill="#6be3ff" opacity="0.18" />
          </g>
        ),
      };
    case 'anime':
      return {
        key: 'speed',
        group: 'fx',
        anim: 'speed',
        render: () => (
          <g stroke="#ffd34d" strokeWidth="3" strokeLinecap="round">
            <path d="M6 56h16M2 72h14M8 88h14M98 56h16M104 72h14M98 88h14" />
          </g>
        ),
      };
    case 'pixelado':
      return {
        key: 'pixels',
        group: 'fx',
        anim: 'pixels',
        render: () => (
          <g shapeRendering="crispEdges">
            <rect x="10" y="50" width="6" height="6" fill="#ff5d8f" />
            <rect x="104" y="64" width="6" height="6" fill="#4dd6ff" />
            <rect x="16" y="90" width="6" height="6" fill="#ffd34d" />
            <rect x="100" y="38" width="6" height="6" fill="#7dff6b" />
          </g>
        ),
      };
    default:
      return null;
  }
}

/** Camadas comuns a todos: o que a cena põe nas mãos, suor, efeitos de humor. */
export function commonLayers(ctx: PetArtContext, opts: { fxMood?: BrotoMood | null } = {}): PetLayer[] {
  const layers: PetLayer[] = [];
  const { accessory, scene } = ctx;
  if (accessory === 'agenda') {
    layers.push({ key: 'acc', group: 'front', anim: 'agenda', origin: [60, 118], render: () => <AccessoryPart kind="agenda" part="main" /> });
    layers.push({ key: 'tick', group: 'front', anim: 'tick', origin: [44, 101], render: () => <AccessoryPart kind="agenda" part="tick" /> });
  } else if (accessory === 'dumbbell') {
    layers.push({ key: 'acc', group: 'front', anim: 'lift', origin: [60, 107], render: () => <AccessoryPart kind="dumbbell" part="main" /> });
  } else if (accessory === 'cutlery') {
    layers.push({ key: 'fork', group: 'front', anim: 'fork', origin: [34, 128], render: () => <AccessoryPart kind="cutlery" part="fork" /> });
    layers.push({ key: 'knife', group: 'front', anim: 'knife', origin: [88, 128], render: () => <AccessoryPart kind="cutlery" part="knife" /> });
  }
  if (scene === 'training') {
    layers.push({ key: 'drop-a', group: 'fx', anim: 'drop-a', render: () => <SweatDrop which="a" /> });
    layers.push({ key: 'drop-b', group: 'fx', anim: 'drop-b', render: () => <SweatDrop which="b" /> });
  }
  const fxMood = opts.fxMood === undefined ? ctx.mood : opts.fxMood;
  if (fxMood) {
    layers.push({ key: `mood-${fxMood}`, group: 'fx', anim: 'extras', origin: [60, 60], render: () => <MoodExtras mood={fxMood} /> });
  }
  return layers;
}

function shadowLayer(cy = 123, rx = 30, ry = 5.5, opacity = 0.2): PetLayer {
  return {
    key: 'shadow',
    group: 'back',
    anim: 'shadow',
    origin: [60, cy],
    render: () => <ellipse cx="60" cy={cy} rx={rx} ry={ry} fill="#000" opacity={opacity} />,
  };
}

/** Desenho de um pet grátis/da loja (e o rascunho de um pago enquanto o desenho completo carrega). */
export function buildBaseLayers(ctx: PetArtContext): PetBuild {
  const { pet, mood, blink, gaze, scene } = ctx;

  if (pet === 'pixelado') {
    const layers: PetLayer[] = [
      { key: 'shadow', group: 'back', render: () => <rect x="24" y="124" width="72" height="6" fill="#000" opacity="0.2" shapeRendering="crispEdges" /> },
      {
        key: 'body',
        group: 'char',
        render: () => (
          <g shapeRendering="crispEdges">
            {pixelRects(PIXEL_ROWS, 2)}
            <g transform="translate(0 2)">
              <PixelFace mood={mood} blink={blink} />
            </g>
          </g>
        ),
      },
    ];
    const fx = scene ? sceneFx(pet) : null;
    if (fx) layers.push(fx);
    return { palette: DEFAULT_PALETTE, layers: [...layers, ...commonLayers(ctx)], ground: 128 };
  }

  const design = DESIGNS[pet] ?? {};
  const palette = design.palette ?? DEFAULT_PALETTE;
  const face: FaceStyle = { lid: palette.bodyTop, ...design.face };
  const showPaws = design.paws !== false && ctx.accessory === 'none';
  const paws = design.paws || { fill: '#fffaf0', stroke: '#d9cfb2' };
  // O terrário e o vaso põem o pet menor/mais alto: as camadas do pet ganham o mesmo ajuste.
  const charTransform = pet === 'bolha' ? 'translate(60 104) scale(0.62) translate(-60 -116)' : pet === 'vasinho' ? 'translate(0 -6)' : null;
  const map = (point: readonly [number, number]): readonly [number, number] =>
    pet === 'bolha' ? [60 + (point[0] - 60) * 0.62, 104 + (point[1] - 116) * 0.62] : pet === 'vasinho' ? [point[0], point[1] - 6] : point;
  const wrap = (node: ReactNode) => (charTransform ? <g transform={charTransform}>{node}</g> : node);

  const layers: PetLayer[] = [shadowLayer(pet === 'vasinho' ? 127 : 123)];

  if (pet === 'bolha') {
    layers.push({
      key: 'stage-back',
      group: 'back',
      render: () => (
        <g>
          <path d="M22 36h76v4c6 4 10 12 10 22v50c0 9-7 16-16 16H28c-9 0-16-7-16-16V62c0-10 4-18 10-22z" fill="#ffffff" fillOpacity="0.1" />
          <path d="M13 104c14-6 30-8 47-8s33 2 47 8v8c0 9-7 16-16 16H29c-9 0-16-7-16-16z" fill="#7a5236" />
          <path d="M13 104c14-6 30-8 47-8s33 2 47 8c-14 3-30 4-47 4s-33-1-47-4z" fill="#4cc06c" />
          <circle cx="26" cy="116" r="2.4" fill="#a87d5a" />
          <circle cx="92" cy="119" r="2" fill="#a87d5a" />
        </g>
      ),
    });
  }

  layers.push({
    key: 'char-back',
    group: 'char',
    render: (ids) =>
      wrap(
        <>
          {design.back?.(ids)}
          {design.noLeaves ? null : <Leaves ids={ids} side="stem" />}
        </>,
      ),
  });
  if (!design.noLeaves) {
    layers.push({ key: 'leaf-l', group: 'char', anim: 'leaf-l', pose: 'leaf-l', origin: map([60, 34]), render: (ids) => wrap(<Leaves ids={ids} side="l" />) });
    layers.push({ key: 'leaf-r', group: 'char', anim: 'leaf-r', pose: 'leaf-r', origin: map([60, 34]), render: (ids) => wrap(<Leaves ids={ids} side="r" />) });
  }
  // Peças animadas que ficam atrás do corpo (rabos).
  for (const part of design.parts ?? []) {
    if (part.key !== 'tail') continue;
    layers.push({ key: part.key, group: 'char', anim: part.anim, origin: part.origin && map(part.origin), render: (ids) => wrap(part.render(ids, ctx)) });
  }
  layers.push({
    key: 'body',
    group: 'char',
    render: (ids) =>
      wrap(
        <>
          {design.ears?.(ids, palette)}
          <path d={BODY_PATH} fill={`url(#${ids.body})`} opacity={palette.bodyOpacity ?? 1} />
          {design.under?.(ids)}
          {design.cheeks === false ? null : <Cheeks color={palette.cheek} opacity={pet === 'preguica' ? 0.5 : 0.75} />}
          <Face mood={mood} style={face} blink={blink} gaze={gaze} />
          {design.deco?.(ids, mood)}
          {showPaws ? <Paws fill={paws.fill} stroke={paws.stroke} /> : null}
        </>,
      ),
  });
  for (const part of design.parts ?? []) {
    if (part.key === 'tail') continue;
    layers.push({
      key: part.key,
      group: part.group ?? 'char',
      anim: part.anim,
      origin: part.origin && (part.group === 'fx' ? part.origin : map(part.origin)),
      render: (ids) => (part.group === 'fx' ? part.render(ids, ctx) : wrap(part.render(ids, ctx))),
    });
  }

  if (pet === 'bolha') {
    layers.push({
      key: 'stage-front',
      group: 'front',
      fixed: true,
      render: () => (
        <g>
          <path d="M22 36h76v4c6 4 10 12 10 22v50c0 9-7 16-16 16H28c-9 0-16-7-16-16V62c0-10 4-18 10-22z" fill="none" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="2.4" />
          <rect x="28" y="20" width="64" height="16" rx="5" fill="#c98b4f" />
          <rect x="28" y="20" width="64" height="5" rx="2.5" fill="#dca46a" />
          <path d="M20 66c0-8 3-14 8-18" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      ),
    });
    layers.push({
      key: 'bubbles',
      group: 'fx',
      anim: 'bubbles',
      origin: [93, 80],
      render: () => (
        <g fill="#ffffff" fillOpacity="0.7">
          <circle cx="94" cy="58" r="3" />
          <circle cx="88" cy="74" r="1.8" />
          <circle cx="98" cy="84" r="2.2" />
        </g>
      ),
    });
  }
  if (pet === 'vasinho') {
    layers.push({
      key: 'pot',
      group: 'front',
      fixed: true,
      render: () => (
        <g>
          <path d="M24 92h72l-9 34H33z" fill="#f6efe2" />
          <path d="M33 126h54l2-6H31z" fill="#e5d9c2" />
          <rect x="18" y="86" width="84" height="13" rx="6.5" fill="#fbf6ec" stroke="#e5d9c2" strokeWidth="1.5" />
          <path d="M60 120c0-8 5-12 10-12 0 7-5 12-10 12zM60 120c0-8-5-12-10-12 0 7 5 12 10 12z" fill="#3cb35a" />
          <ellipse cx="44" cy="87" rx="7" ry="4.5" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.3" />
          <ellipse cx="76" cy="87" rx="7" ry="4.5" fill="#fffaf0" stroke="#d9cfb2" strokeWidth="1.3" />
        </g>
      ),
    });
  }

  const fx = scene ? sceneFx(pet) : null;
  if (fx) layers.push(fx);
  if (pet === 'sonolento' && mood !== 'sleepy' && mood !== 'yawn') {
    layers.push({ key: 'zz', group: 'fx', anim: 'extras', origin: [104, 34], render: () => TWINKLE_SONOLENTO });
  }
  // O Estressado já vive preocupado: a gota extra fica nas peças dele.
  const fxMood = pet === 'estressado' && mood === 'worried' ? null : mood;
  return {
    palette,
    layers: [...layers, ...commonLayers(ctx, { fxMood })],
    ground: pet === 'bolha' ? 104 : pet === 'vasinho' ? 110 : 116,
  };
}

/** Brilhos de enfeite que alguns pets carregam (piscam sozinhos). */
export function sparkleLayer(key: string, sparkles: Array<[number, number, number]>, fill: string): PetLayer {
  return {
    key,
    group: 'fx',
    anim: 'twinkle',
    origin: [60, 70],
    render: () => (
      <g>
        {sparkles.map(([x, y, r]) => (
          <Sparkle key={`${x}-${y}`} x={x} y={y} r={r} fill={fill} />
        ))}
      </g>
    ),
  };
}

export { DEFAULT_PALETTE, shadowLayer };

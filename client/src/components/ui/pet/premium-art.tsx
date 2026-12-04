import type { PetId } from '@shared/pets';
import type { PetArtContext, PetBuild, PetLayer } from './layers';
import { commonLayers, shadowLayer, sparkleLayer } from './designs';
import { BODY_PATH, Cheeks, Face, Leaves, Note, Paws, Sparkle, type ArtIds, type FaceStyle, type Palette } from './parts';

/**
 * Pets pagos com dinheiro: desenho com mais detalhe, mais camadas e as animações exclusivas.
 * Fica num pedaço separado do app e só carrega quando um deles aparece na tela.
 */

// ——— Violinista ———

const VIOLINISTA: Palette = { bodyTop: '#fffdf6', bodyBottom: '#efe7cf', cheek: '#ff9db5' };
const TUX = '#232842';
const TUX_LIGHT = '#3b4170';

/** Corpo do violino em coordenadas próprias: cauda em x=-13 (vai no queixo), voluta em x≈34. */
const VIOLIN_BODY =
  'M-13 0C-13-6-10-8.2-6-8.2C-3-8.2-2-5-1-4.6C0-4.4 1-6.8 5-6.8C9-6.8 11-4 11 0C11 4 9 6.8 5 6.8C1 6.8 0 4.4-1 4.6C-2 5-3 8.2-6 8.2C-10 8.2-13 6-13 0Z';
/**
 * O violino fica apoiado no ombro, sob o queixo, com a voluta para cima e para fora do corpo
 * (silhueta legível mesmo pequeno). O arco cruza as cordas entre o cavalete e o espelho.
 */
const VIOLIN_TRANSFORM = 'translate(81 104) rotate(-40) scale(1.15)';

function Violin({ ids, palette }: { ids: ArtIds; palette: Palette }) {
  return (
    <g>
      {/* Manga e punho do braço que segura o violino. */}
      <path d="M91 106Q96.5 101 99.6 95.4" stroke={TUX} strokeWidth="6.6" strokeLinecap="round" fill="none" />
      <path d="M99 96.6l1.3-2.3" stroke="#f7f4ec" strokeWidth="5.6" strokeLinecap="round" />
      <g transform={VIOLIN_TRANSFORM}>
        <path d={VIOLIN_BODY} fill={`url(#${ids.wood})`} stroke="#5a260a" strokeWidth="0.9" />
        <path d={VIOLIN_BODY} transform="translate(-1 0) scale(0.86)" fill="none" stroke="#f6c27a" strokeOpacity="0.6" strokeWidth="0.5" />
        <ellipse cx="-7.5" cy="-3.2" rx="3.6" ry="1.6" fill="#ffffff" opacity="0.22" />
        <ellipse cx="5" cy="-3.6" rx="2.4" ry="1.1" fill="#ffffff" opacity="0.18" />
        <path d="M-4.8-4.6q1.2-1 2.4 0t2.4 0M-4.8 4.6q1.2 1 2.4 0t2.4 0" stroke="#3a1606" strokeWidth="0.75" fill="none" strokeLinecap="round" />
        <path d="M11-1.9L28-1.5L28 1.5L11 1.9Z" fill="#9a4a1c" />
        <path d="M1.5-1.7L28-1.2L28 1.2L1.5 1.7Z" fill="#1b1410" />
        <rect x="-2.6" y="-3.4" width="1.1" height="6.8" rx="0.4" fill="#f1d9b0" />
        <path d="M-13-2L-6.5-1.3L-6.5 1.3L-13 2Z" fill="#1b1410" />
        <ellipse cx="-11" cy="-4.8" rx="3" ry="2.1" fill="#2a1a12" />
        <g stroke="#efe6d2" strokeWidth="0.28">
          <path d="M-6.5-0.9H29M-6.5-0.3H29M-6.5 0.3H29M-6.5 0.9H29" />
        </g>
        <path d="M28-1.6L32-1.4L32 1.4L28 1.6Z" fill="#7a3412" />
        <g fill="#2a1a12">
          <rect x="28.6" y="-3.7" width="1.2" height="2.3" rx="0.5" />
          <rect x="30.6" y="-3.7" width="1.2" height="2.3" rx="0.5" />
          <rect x="28.6" y="1.4" width="1.2" height="2.3" rx="0.5" />
          <rect x="30.6" y="1.4" width="1.2" height="2.3" rx="0.5" />
        </g>
        <circle cx="34.2" cy="0" r="2.6" fill={`url(#${ids.wood})`} stroke="#5a260a" strokeWidth="0.6" />
        <path d="M33 0a1.2 1.2 0 1 1 1.2 1.2" stroke="#5a260a" strokeWidth="0.6" fill="none" />
        {/* Palma da mão esquerda por baixo do braço do violino. */}
        <ellipse cx="21" cy="3.6" rx="4.6" ry="3.2" fill={palette.bodyTop} stroke="#d9cfb2" strokeWidth="0.9" />
      </g>
    </g>
  );
}

/** Dedos sobre o espelho: dois grupos que se alternam para parecer que tocam notas diferentes. */
function Fingers({ which, palette }: { which: 'a' | 'b'; palette: Palette }) {
  const xs = which === 'a' ? [14, 20.5] : [17.2, 23.6];
  return (
    <g transform={VIOLIN_TRANSFORM}>
      {xs.map((x) => (
        <ellipse key={x} cx={x} cy={-0.6} rx="1.55" ry="2.2" fill={palette.bodyTop} stroke="#d9cfb2" strokeWidth="0.7" />
      ))}
    </g>
  );
}

/** Arco e a mão que o segura. O movimento é ao longo do próprio arco (ver `broto.css`). */
function Bow({ palette }: { palette: Palette }) {
  return (
    <g>
      {/* Braço direito: sai do paletó e segura o talão do arco. */}
      <path d="M38 109Q33.5 106.6 31 103.6" stroke={TUX} strokeWidth="6.6" strokeLinecap="round" fill="none" />
      <path d="M31.4 104.2l-1.3-1.6" stroke="#f7f4ec" strokeWidth="5.6" strokeLinecap="round" />
      {/* Vareta (arqueada) e crina; a ponta passa do violino. */}
      <path d="M27.6 100.4Q68 99.4 108.4 104.3" stroke="#4a230d" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M30.6 101.9L107.6 105.7" stroke="#f3ead6" strokeWidth="0.95" strokeLinecap="round" />
      <path d="M106.9 103.5l2.3.2.1 2.6-2.4-.1z" fill="#f3ead6" stroke="#4a230d" strokeWidth="0.5" />
      <g transform="rotate(2.9 30.4 102)">
        <rect x="26.8" y="100.3" width="7.2" height="3.4" rx="0.8" fill="#1b1410" />
        <circle cx="30.4" cy="102" r="0.9" fill="#f7f4ec" />
        <path d="M33.9 100.6v3" stroke="#c9a46a" strokeWidth="0.8" />
      </g>
      <ellipse cx="27.8" cy="101.8" rx="4.5" ry="3.7" fill={palette.bodyTop} stroke="#d9cfb2" strokeWidth="1.05" />
      <path d="M25.4 99.9q2.4-1.2 4.8 0" stroke="#d9cfb2" strokeWidth="0.85" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Tuxedo({ ids }: { ids: ArtIds }) {
  const clip = `${ids.body}-clip`;
  return (
    <g>
      <clipPath id={clip}>
        <path d={BODY_PATH} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M10 100h100v30H10z" fill={TUX} />
        <path d="M10 100h30l-6 30H10z" fill="#2d3355" opacity="0.6" />
        <path d="M49 100L60 117L71 100Z" fill="#fbfaf6" />
        <path d="M55 106h10M56.5 110.5h7" stroke="#e7e2d6" strokeWidth="0.8" />
        <path d="M45 100L58.6 115.4L53.4 107L52 100Z" fill={TUX_LIGHT} />
        <path d="M75 100L61.4 115.4L66.6 107L68 100Z" fill={TUX_LIGHT} />
        <path d="M47.5 101.5l6.2 8M72.5 101.5l-6.2 8" stroke="#6770b3" strokeWidth="0.8" strokeLinecap="round" />
      </g>
      {/* Gravata-borboleta de veludo. */}
      <path d="M60 104l-9-5.2c-1.4-.8-2.6.2-2.6 1.6v7.2c0 1.4 1.2 2.4 2.6 1.6z" fill="#c9184a" />
      <path d="M60 104l9-5.2c1.4-.8 2.6.2 2.6 1.6v7.2c0 1.4-1.2 2.4-2.6 1.6z" fill="#c9184a" />
      <path d="M51.5 101.5l5 2.5-5 2.5M68.5 101.5l-5 2.5 5 2.5" stroke="#8f0f33" strokeWidth="0.9" fill="none" strokeLinejoin="round" />
      <rect x="57.4" y="101.4" width="5.2" height="5.2" rx="1.6" fill="#e0245e" />
      {/* Rosa na lapela. */}
      <circle cx="46.6" cy="106.2" r="2.8" fill="#e63950" />
      <path d="M46.6 106.2m-1.2 0a1.2 1.2 0 1 1 1.2 1.2a2 2 0 0 1-2-2" stroke="#a3132f" strokeWidth="0.7" fill="none" />
      <path d="M44.4 108.4q-2.6.4-3.4 2.6 2.6.2 3.4-2.6z" fill="#3cb35a" />
    </g>
  );
}

function violinistaLayers(ctx: PetArtContext): PetBuild {
  const palette = VIOLINISTA;
  const face: FaceStyle = { lid: palette.bodyTop, brows: 'soft' };
  const holding = ctx.accessory === 'none';
  const layers: PetLayer[] = [
    shadowLayer(),
    { key: 'char-back', group: 'char', render: (ids) => <Leaves ids={ids} side="stem" /> },
    { key: 'leaf-l', group: 'char', anim: 'leaf-l', pose: 'leaf-l', origin: [60, 34], render: (ids) => <Leaves ids={ids} side="l" /> },
    { key: 'leaf-r', group: 'char', anim: 'leaf-r', pose: 'leaf-r', origin: [60, 34], render: (ids) => <Leaves ids={ids} side="r" /> },
    {
      key: 'body',
      group: 'char',
      render: (ids) => (
        <>
          <path d={BODY_PATH} fill={`url(#${ids.body})`} />
          <Cheeks color={palette.cheek} />
          <Face mood={ctx.mood} style={face} blink={ctx.blink} gaze={ctx.gaze} />
          <Tuxedo ids={ids} />
        </>
      ),
    },
  ];
  if (holding) {
    layers.push(
      { key: 'violin', group: 'char', anim: 'violin', origin: [70, 112], render: (ids) => <Violin ids={ids} palette={palette} /> },
      { key: 'finger-a', group: 'char', anim: 'finger-a', render: () => <Fingers which="a" palette={palette} /> },
      { key: 'finger-b', group: 'char', anim: 'finger-b', render: () => <Fingers which="b" palette={palette} /> },
      { key: 'bow', group: 'char', anim: 'bow', origin: [28, 101.8], render: () => <Bow palette={palette} /> },
    );
  }
  if (ctx.play !== 'off' || !holding) {
    layers.push({
      key: 'notes',
      group: 'fx',
      anim: 'notes',
      origin: [104, 60],
      render: () => (
        <g>
          <Note x={100} y={52} fill="#ffd84d" />
          <Note x={110} y={74} fill="#ffb3e1" scale={0.8} />
          <Note x={12} y={64} fill="#b9a8ff" scale={0.75} />
        </g>
      ),
    });
  }
  // Tocando, o rosto já diz tudo: sem efeitos de humor por cima.
  return { palette, layers: [...layers, ...commonLayers(ctx, { fxMood: ctx.play === 'off' ? ctx.mood : null })], ground: 116 };
}

// ——— Luminho ———

const LUMINHO: Palette = { bodyTop: '#f2ffd9', bodyBottom: '#a6e57e', cheek: '#ffb0c4', glow: '#e4ff7a' };

function luminhoLayers(ctx: PetArtContext): PetBuild {
  const palette = LUMINHO;
  const face: FaceStyle = { lid: palette.bodyTop };
  const layers: PetLayer[] = [
    shadowLayer(124, 24, 4.4, 0.14),
    {
      key: 'halo',
      group: 'back',
      anim: 'halo',
      origin: [60, 82],
      render: (ids) => <ellipse cx="60" cy="82" rx="56" ry="52" fill={`url(#${ids.glow})`} />,
    },
    {
      key: 'rays',
      group: 'back',
      anim: 'rays',
      origin: [60, 80],
      render: () => (
        <g stroke="#f2ff9e" strokeWidth="3" strokeLinecap="round" opacity="0.8">
          <path d="M60 2v8M14 30l6 5M106 30l-6 5M4 80h8M108 80h8M14 126l6-5M106 126l-6-5" />
        </g>
      ),
    },
    { key: 'char-back', group: 'char', render: (ids) => <Leaves ids={ids} side="stem" /> },
    {
      key: 'wing-l',
      group: 'char',
      anim: 'flit-l',
      origin: [36, 78],
      render: () => (
        <g>
          {/* Asas de vaga-lume: duas pétalas finas e translúcidas, com nervuras. */}
          <path d="M35 74C26 70 13 61 8 51C17 50 30 58 36 70Z" fill="#f4ffe0" fillOpacity="0.42" stroke="#fbffe8" strokeOpacity="0.9" strokeWidth="0.9" />
          <path d="M35 78C27 80 17 84 12 90C20 92 30 87 35 81Z" fill="#f4ffe0" fillOpacity="0.36" stroke="#fbffe8" strokeOpacity="0.8" strokeWidth="0.8" />
          <path d="M35 72Q24 64 12 53M35 79.5Q25 83 15 88.5" stroke="#fbffe8" strokeWidth="0.6" opacity="0.75" fill="none" />
        </g>
      ),
    },
    {
      key: 'wing-r',
      group: 'char',
      anim: 'flit-r',
      origin: [84, 78],
      render: () => (
        <g>
          <path d="M85 74C94 70 107 61 112 51C103 50 90 58 84 70Z" fill="#f4ffe0" fillOpacity="0.42" stroke="#fbffe8" strokeOpacity="0.9" strokeWidth="0.9" />
          <path d="M85 78C93 80 103 84 108 90C100 92 90 87 85 81Z" fill="#f4ffe0" fillOpacity="0.36" stroke="#fbffe8" strokeOpacity="0.8" strokeWidth="0.8" />
          <path d="M85 72Q96 64 108 53M85 79.5Q95 83 105 88.5" stroke="#fbffe8" strokeWidth="0.6" opacity="0.75" fill="none" />
        </g>
      ),
    },
    {
      key: 'leaf-l',
      group: 'char',
      anim: 'leaf-l',
      pose: 'leaf-l',
      origin: [60, 34],
      render: (ids) => (
        <g>
          <Leaves ids={ids} side="l" />
          <path d="M59 33C50 30 41 23 34 14" stroke="#f6ffd0" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.85" />
        </g>
      ),
    },
    {
      key: 'leaf-r',
      group: 'char',
      anim: 'leaf-r',
      pose: 'leaf-r',
      origin: [60, 34],
      render: (ids) => (
        <g>
          <Leaves ids={ids} side="r" />
          <path d="M61 32C66 22 77 11 92 6" stroke="#f6ffd0" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.85" />
        </g>
      ),
    },
    {
      key: 'body',
      group: 'char',
      render: (ids) => (
        <>
          <path d={BODY_PATH} fill={`url(#${ids.body})`} />
          <ellipse cx="60" cy="98" rx="26" ry="17" fill={`url(#${ids.core})`} />
          <Cheeks color={palette.cheek} />
          <g fill="#ffffff" opacity="0.85">
            <circle cx="29" cy="91" r="0.9" />
            <circle cx="32" cy="89.4" r="0.7" />
            <circle cx="91" cy="91" r="0.9" />
            <circle cx="88" cy="89.4" r="0.7" />
          </g>
          <Face mood={ctx.mood} style={face} blink={ctx.blink} gaze={ctx.gaze} />
          {ctx.accessory === 'none' ? <Paws fill="#d8f9b8" stroke="#b6e58f" /> : null}
        </>
      ),
    },
    {
      key: 'fireflies',
      group: 'fx',
      anim: 'fireflies',
      origin: [60, 80],
      render: () => (
        <g fill="#f3ff9e">
          <circle cx="16" cy="104" r="2.6" />
          <circle cx="104" cy="24" r="2" />
          <circle cx="108" cy="104" r="1.6" />
        </g>
      ),
    },
    sparkleLayer('sparkles', [[14, 46, 6], [104, 40, 4], [108, 112, 3]], '#f3ff9e'),
  ];
  return { palette, layers: [...layers, ...commonLayers(ctx)], ground: 116 };
}

// ——— Espírito ———

const ESPIRITO: Palette = { bodyTop: '#f7fffb', bodyBottom: '#c5f2dd', bodyOpacity: 0.94, cheek: '#ffb7cb', glow: '#b8ffd9' };
const GHOST_PATH =
  'M60 46C84 46 98 61 98 82L98 110Q98 121 90 116Q84 110 78 117Q72 124 66 116Q60 110 54 116Q48 124 42 117Q36 110 30 116Q22 121 22 110L22 82C22 61 36 46 60 46Z';

function espiritoLayers(ctx: PetArtContext): PetBuild {
  const palette = ESPIRITO;
  const face: FaceStyle = { lid: palette.bodyTop };
  const layers: PetLayer[] = [
    shadowLayer(128, 22, 4, 0.12),
    { key: 'halo-glow', group: 'back', anim: 'halo', origin: [60, 80], render: (ids) => <ellipse cx="60" cy="80" rx="52" ry="48" fill={`url(#${ids.glow})`} /> },
    { key: 'char-back', group: 'char', render: (ids) => <Leaves ids={ids} side="stem" /> },
    { key: 'leaf-l', group: 'char', anim: 'leaf-l', pose: 'leaf-l', origin: [60, 34], render: (ids) => <Leaves ids={ids} side="l" /> },
    { key: 'leaf-r', group: 'char', anim: 'leaf-r', pose: 'leaf-r', origin: [60, 34], render: (ids) => <Leaves ids={ids} side="r" /> },
    {
      key: 'ring',
      group: 'char',
      anim: 'ring',
      origin: [60, 30],
      render: () => (
        <g>
          <ellipse cx="60" cy="30" rx="20" ry="5.6" fill="none" stroke="#ffe27a" strokeWidth="3.4" />
          <ellipse cx="60" cy="29.2" rx="20" ry="5.6" fill="none" stroke="#fff6c4" strokeWidth="1" opacity="0.8" />
          <Sparkle x={76} y={27} r={3.2} fill="#ffffff" />
        </g>
      ),
    },
    {
      key: 'body',
      group: 'char',
      render: (ids) => (
        <>
          <path d={GHOST_PATH} fill={`url(#${ids.body})`} opacity={palette.bodyOpacity} />
          <path d="M30 112q6-4 12 1M54 112q6-4 12 1M78 112q6-4 12 1" stroke="#a5e6c8" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.8" />
          <ellipse cx="60" cy="104" rx="10" ry="8" fill={`url(#${ids.core})`} />
          <path d="M60 108.6c-4-2.6-5.2-4.6-5.2-6.2 0-1.6 1.2-2.8 2.7-2.8 1.1 0 2 .6 2.5 1.5.5-.9 1.4-1.5 2.5-1.5 1.5 0 2.7 1.2 2.7 2.8 0 1.6-1.2 3.6-5.2 6.2z" fill="#7fe0b0" opacity="0.8" />
          <Cheeks color={palette.cheek} />
          <Face mood={ctx.mood} style={face} blink={ctx.blink} gaze={ctx.gaze} />
        </>
      ),
    },
    {
      key: 'arm-l',
      group: 'char',
      anim: 'wave-l',
      origin: [24, 88],
      render: () => <ellipse cx="19" cy="95" rx="6" ry="9.5" transform="rotate(-25 19 95)" fill="#e2fff0" opacity="0.95" />,
    },
    {
      key: 'arm-r',
      group: 'char',
      anim: 'wave-r',
      origin: [96, 88],
      render: () => <ellipse cx="101" cy="95" rx="6" ry="9.5" transform="rotate(25 101 95)" fill="#e2fff0" opacity="0.95" />,
    },
    {
      key: 'wisps',
      group: 'fx',
      anim: 'wisps',
      origin: [60, 80],
      render: () => (
        <g fill="none" stroke="#e8fff4" strokeWidth="1.8" strokeLinecap="round" opacity="0.85">
          <path d="M12 96c-4-5 0-11 5-9 4 2 1 7-2 5" />
          <path d="M106 70c4-5 0-11-5-9-4 2-1 7 2 5" />
        </g>
      ),
    },
    sparkleLayer('sparkles', [[14, 46, 6], [104, 40, 4], [108, 112, 3]], '#ffffff'),
  ];
  return { palette, layers: [...layers, ...commonLayers(ctx)], ground: 116 };
}

export function buildPremiumLayers(ctx: PetArtContext): PetBuild | null {
  const builders: Partial<Record<PetId, (ctx: PetArtContext) => PetBuild>> = {
    violinista: violinistaLayers,
    luminho: luminhoLayers,
    espirito: espiritoLayers,
  };
  return builders[ctx.pet]?.(ctx) ?? null;
}


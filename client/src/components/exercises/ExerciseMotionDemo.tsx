import { useId } from 'react';
import { getExerciseMediaDefinition } from '@shared/exercise-media';

const PLANK = new Set([
  'plank', 'mountain-climbers', 'plank-jacks', 'spiderman-plank',
  'plank-knee-to-elbow', 'plank-hip-dips', 'cross-body-mountain-climbers',
]);
const SEATED = new Set(['knee-tucks', 'russian-twist', 'v-hold']);

export function ExerciseMotionDemo({
  slug,
  name,
  paused = false,
  className = '',
}: {
  slug: string;
  name: string;
  paused?: boolean;
  className?: string;
}) {
  const definition = getExerciseMediaDefinition(slug);
  const emphasis = definition?.primaryEmphasis ?? 'estabilizacao';
  const classes = `exercise-motion exercise-motion--${slug}${paused ? ' is-paused' : ''} ${className}`.trim();
  const instanceId = useId().replace(/:/g, '');
  const backgroundId = `motion-bg-${slug}-${instanceId}`;
  const shadowId = `motion-shadow-${slug}-${instanceId}`;

  return (
    <svg className={classes} viewBox="0 0 320 240" role="img" aria-label={`Demonstração de ${name}`}>
      <defs>
        <linearGradient id={backgroundId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbfefc" />
          <stop offset="1" stopColor="#eaf8f2" />
        </linearGradient>
        <filter id={shadowId} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0f766e" floodOpacity=".12" />
        </filter>
      </defs>
      <rect width="320" height="240" rx="26" fill={`url(#${backgroundId})`} />
      <ellipse cx="160" cy="204" rx="116" ry="9" fill="#cfe6dd" opacity=".58" />
      {slug === 'standing-cross-crunch' ? (
        <StandingFigure shadowId={shadowId} emphasis={emphasis} />
      ) : slug === 'side-plank' ? (
        <SidePlankFigure shadowId={shadowId} emphasis={emphasis} />
      ) : PLANK.has(slug) ? (
        <PlankFigure shadowId={shadowId} emphasis={emphasis} />
      ) : SEATED.has(slug) ? (
        <SeatedFigure shadowId={shadowId} emphasis={emphasis} />
      ) : (
        <FloorFigure shadowId={shadowId} emphasis={emphasis} />
      )}
    </svg>
  );
}

function CoreMark({ emphasis, x, y, rotate = 0 }: { emphasis: string; x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} className={`exercise-motion__core is-${emphasis}`}>
      <rect x="-10" y="-16" width="20" height="31" rx="9" fill="#f07167" />
      <path d="M0-13v25M-7-4h14M-7 5h14" stroke="#fff" strokeWidth="1.4" opacity=".6" />
    </g>
  );
}

function Head({ x, y, facing = 'left' }: { x: number; y: number; facing?: 'left' | 'right' }) {
  const direction = facing === 'left' ? -1 : 1;
  return (
    <g className="exercise-motion__head">
      <circle cx={x} cy={y} r="15" fill="#e7e9e8" stroke="#5f6d69" strokeWidth="2.5" />
      <path
        d={`M${x - 11} ${y - 8}Q${x} ${y - 19} ${x + 11} ${y - 7}`}
        fill="none"
        stroke="#52615d"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx={x + direction * 5} cy={y - 1} r="1.4" fill="#52615d" />
      <path d={`M${x + direction * 7} ${y + 5}h${direction * 4}`} stroke="#788682" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

function Shoe({ x, y, flip = false }: { x: number; y: number; flip?: boolean }) {
  return (
    <path
      d={flip ? `M${x} ${y}q-13 0-18 7h22q4-2-4-7Z` : `M${x} ${y}q13 0 18 7H${x - 4}q-4-2 4-7Z`}
      fill="#53635f"
    />
  );
}

function FloorFigure({ shadowId, emphasis }: { shadowId: string; emphasis: string }) {
  return (
    <g filter={`url(#${shadowId})`} className="exercise-motion__person exercise-motion__person--floor">
      <g className="exercise-motion__upper" style={{ transformOrigin: '146px 164px' }}>
        <path d="M102 157Q126 145 158 160L155 178Q126 174 101 167Z" fill="#c5cdca" stroke="#66746f" strokeWidth="2.5" />
        <path d="M151 158l17 5-5 18-17-5Z" fill="#687773" />
        <path d="M110 159Q92 140 74 145M108 164Q91 153 78 162" fill="none" stroke="#9ca8a4" strokeWidth="7" strokeLinecap="round" />
        <circle cx="71" cy="144" r="4" fill="#9ca8a4" />
        <circle cx="76" cy="162" r="4" fill="#9ca8a4" />
        <Head x={78} y={171} facing="left" />
        <path d="M91 166l10-4" stroke="#9ca8a4" strokeWidth="7" strokeLinecap="round" />
        <CoreMark emphasis={emphasis} x={137} y={164} rotate={-78} />
      </g>
      <g className="exercise-motion__legs" style={{ transformOrigin: '152px 174px' }}>
        <path d="M161 175L205 153L247 190" fill="none" stroke="#8e9a96" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M163 181L207 180L252 194" fill="none" stroke="#aab4b1" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <Shoe x={245} y={188} />
        <Shoe x={249} y={192} />
      </g>
      <path d="M59 196H265" stroke="#85b8a7" strokeWidth="4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}

function SeatedFigure({ shadowId, emphasis }: { shadowId: string; emphasis: string }) {
  return (
    <g filter={`url(#${shadowId})`} className="exercise-motion__person exercise-motion__person--seated">
      <g className="exercise-motion__upper" style={{ transformOrigin: '151px 165px' }}>
        <path d="M153 169Q143 143 123 108L104 118Q118 151 140 174Z" fill="#c5cdca" stroke="#66746f" strokeWidth="2.5" />
        <path d="M143 154l18 8-8 18-17-8Z" fill="#687773" />
        <Head x={113} y={88} facing="right" />
        <path d="M125 105l3 8" stroke="#9ca8a4" strokeWidth="7" strokeLinecap="round" />
        <path d="M132 128L99 149M133 128L165 145" stroke="#9ca8a4" strokeWidth="7" strokeLinecap="round" />
        <circle cx="96" cy="151" r="4" fill="#9ca8a4" />
        <circle cx="168" cy="147" r="4" fill="#9ca8a4" />
        <CoreMark emphasis={emphasis} x={141} y={145} rotate={-26} />
      </g>
      <g className="exercise-motion__legs" style={{ transformOrigin: '157px 169px' }}>
        <path d="M156 171L200 140L246 166" fill="none" stroke="#8e9a96" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M158 178L205 171L250 189" fill="none" stroke="#aab4b1" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <Shoe x={244} y={164} />
        <Shoe x={248} y={187} />
      </g>
      <path d="M66 199H264" stroke="#85b8a7" strokeWidth="4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}

function PlankFigure({ shadowId, emphasis }: { shadowId: string; emphasis: string }) {
  return (
    <g filter={`url(#${shadowId})`} className="exercise-motion__person exercise-motion__person--plank">
      <g className="exercise-motion__trunk" style={{ transformOrigin: '166px 138px' }}>
        <path d="M102 119Q142 124 199 143L193 162Q143 143 99 136Z" fill="#c5cdca" stroke="#66746f" strokeWidth="2.5" />
        <path d="M187 140l20 8-8 18-19-9Z" fill="#687773" />
        <Head x={77} y={113} facing="left" />
        <path d="M90 117l11 7" stroke="#9ca8a4" strokeWidth="7" strokeLinecap="round" />
        <path d="M112 132L97 186H72M121 134L112 187H88" stroke="#9ca8a4" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="68" cy="189" r="4" fill="#9ca8a4" />
        <circle cx="84" cy="190" r="4" fill="#9ca8a4" />
        <CoreMark emphasis={emphasis} x={150} y={139} rotate={103} />
      </g>
      <g className="exercise-motion__legs" style={{ transformOrigin: '199px 149px' }}>
        <path d="M200 151L244 172L275 194" stroke="#8e9a96" strokeWidth="14" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M198 157L239 184L269 196" stroke="#aab4b1" strokeWidth="13" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Shoe x={273} y={192} />
        <Shoe x={267} y={194} />
      </g>
      <path d="M52 204H282" stroke="#85b8a7" strokeWidth="4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}

function SidePlankFigure({ shadowId, emphasis }: { shadowId: string; emphasis: string }) {
  return (
    <g filter={`url(#${shadowId})`} className="exercise-motion__person exercise-motion__person--side-plank">
      <path d="M94 142Q145 138 205 143L205 163Q145 160 94 159Z" fill="#c5cdca" stroke="#66746f" strokeWidth="2.5" />
      <path d="M190 142h23v22h-23Z" fill="#687773" />
      <Head x={72} y={139} facing="left" />
      <path d="M85 143l10 5M109 157L88 196H63M121 145L128 88" stroke="#9ca8a4" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="128" cy="84" r="4" fill="#9ca8a4" />
      <path d="M204 150L268 193M203 157L258 199" stroke="#929d9a" strokeWidth="14" fill="none" strokeLinecap="round" />
      <Shoe x={266} y={191} />
      <Shoe x={256} y={197} />
      <CoreMark emphasis={emphasis} x={153} y={151} rotate={90} />
      <path d="M52 207H278" stroke="#85b8a7" strokeWidth="4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}

function StandingFigure({ shadowId, emphasis }: { shadowId: string; emphasis: string }) {
  return (
    <g filter={`url(#${shadowId})`} className="exercise-motion__person exercise-motion__person--standing">
      <g className="exercise-motion__upper" style={{ transformOrigin: '160px 132px' }}>
        <Head x={160} y={55} facing="right" />
        <path d="M147 78Q160 70 173 78L178 143H142Z" fill="#c5cdca" stroke="#66746f" strokeWidth="2.5" />
        <path d="M143 136h35v20h-35Z" fill="#687773" />
        <path d="M149 88L109 66M171 88L211 66" stroke="#9ca8a4" strokeWidth="8" strokeLinecap="round" />
        <circle cx="106" cy="64" r="4" fill="#9ca8a4" />
        <circle cx="214" cy="64" r="4" fill="#9ca8a4" />
        <CoreMark emphasis={emphasis} x={160} y={119} />
      </g>
      <g className="exercise-motion__legs" style={{ transformOrigin: '160px 143px' }}>
        <path d="M151 151L133 198M170 151L190 198" stroke="#929d9a" strokeWidth="14" strokeLinecap="round" />
        <Shoe x={132} y={196} flip />
        <Shoe x={189} y={196} />
      </g>
      <path d="M105 207H215" stroke="#85b8a7" strokeWidth="4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}

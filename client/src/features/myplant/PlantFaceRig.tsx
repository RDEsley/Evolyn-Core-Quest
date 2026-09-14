import type { PlantExpression, PlantFaceLayout, PlantGaze } from '@shared/myplant';

interface Props {
  expression: PlantExpression;
  gaze: PlantGaze;
  blinking: boolean;
  layout: PlantFaceLayout;
}

export function PlantFaceRig({ expression, gaze, blinking, layout }: Props) {
  const gazeX = gaze === 'left' ? -3.2 : gaze === 'right' ? 3.2 : 0;
  const eyeCenters = [70 - layout.eyeGap, 70 + layout.eyeGap];
  const asleep = expression === 'sleep';
  const delighted = expression === 'happy' || expression === 'complete_today' || expression === 'growth_surprise';
  const eyeScaleY = blinking ? 0.08 : delighted ? 0.82 : expression === 'waiting' ? 0.9 : 1;
  const style = {
    '--face-x': `${layout.xPct}%`,
    '--face-y': `${layout.yPct}%`,
    '--face-scale': layout.scale,
    '--eye-gap': `${layout.eyeGap}px`,
  } as React.CSSProperties;

  return (
    <svg className="myplant-face" style={style} viewBox="0 0 140 92" aria-hidden>
      <defs>
        <linearGradient id="myplant-eye" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#172018" />
          <stop offset="0.56" stopColor="#193b20" />
          <stop offset="1" stopColor="#8de52e" />
        </linearGradient>
        <clipPath id="myplant-eye-left"><ellipse cx={eyeCenters[0]} cy="43" rx="19" ry="24" /></clipPath>
        <clipPath id="myplant-eye-right"><ellipse cx={eyeCenters[1]} cy="43" rx="19" ry="24" /></clipPath>
      </defs>
      {asleep ? (
        <g className="myplant-face__sleep">
          <path d="M25 43 Q41 55 56 42" />
          <path d="M84 42 Q99 55 115 43" />
        </g>
      ) : (
        <g className="myplant-face__eyes" style={{ transform: `scaleY(${eyeScaleY})` }}>
          {eyeCenters.map((cx, index) => (
            <g key={cx}>
              <ellipse cx={cx} cy="43" rx="19" ry="24" fill="#fffdf8" stroke="#253321" strokeWidth="2.3" />
              <g clipPath={`url(#myplant-eye-${index === 0 ? 'left' : 'right'})`} transform={`translate(${gazeX} 0)`}>
                <ellipse cx={cx} cy="45" rx="16.2" ry="21.5" fill="url(#myplant-eye)" />
                <ellipse cx={cx - 5.5} cy="34.5" rx="5.7" ry="7.2" fill="white" />
                <circle cx={cx + 5} cy="46" r="2.7" fill="#d8ff66" />
              </g>
            </g>
          ))}
        </g>
      )}
      <g className="myplant-face__brows">
        <path d="M26 18 Q41 7 55 16" />
        <path d="M85 16 Q99 7 114 18" />
      </g>
      {delighted ? (
        <path className="myplant-face__mouth myplant-face__mouth--happy" d="M58 68 Q70 84 83 68 Q71 72 58 68Z" />
      ) : asleep ? (
        <path className="myplant-face__mouth" d="M64 73 Q70 69 76 73" />
      ) : expression === 'watering' ? (
        <ellipse className="myplant-face__mouth myplant-face__mouth--watering" cx="70" cy="72" rx="6" ry="8" />
      ) : (
        <path className="myplant-face__mouth myplant-face__mouth--happy" d="M59 68 Q70 82 82 68 Q70 73 59 68Z" />
      )}
    </svg>
  );
}

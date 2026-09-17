import type { PlantExpression, PlantFaceLayout, PlantGaze } from '@shared/myplant';

interface Props {
  expression: PlantExpression;
  gaze: PlantGaze;
  blinking: boolean;
  layout: PlantFaceLayout;
}

export function PlantFaceRig({ expression, gaze, blinking, layout }: Props) {
  const gazeX = gaze === 'left' ? -3.2 : gaze === 'right' ? 3.2 : 0;
  // The D7 reference uses a broad, expressive face. Keep the layout API in the
  // existing scale while giving the rig a larger 200×150 drawing surface.
  const eyeCenters = [100 - layout.eyeGap * 1.35, 100 + layout.eyeGap * 1.35];
  const asleep = expression === 'sleep';
  const delighted = expression === 'happy' || expression === 'complete_today' || expression === 'growth_surprise';
  const eyeScaleY = blinking ? 0.08 : delighted ? 0.94 : expression === 'waiting' ? 0.96 : 1;
  const style = {
    '--face-x': `${layout.xPct}%`,
    '--face-y': `${layout.yPct}%`,
    '--face-scale': layout.scale,
    '--eye-gap': `${layout.eyeGap * 1.35}px`,
  } as React.CSSProperties;

  return (
    <svg className="myplant-face" style={style} viewBox="0 0 200 150" aria-hidden>
      <defs>
        <linearGradient id="myplant-eye" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101b17" />
          <stop offset="0.56" stopColor="#173b25" />
          <stop offset="1" stopColor="#8fe746" />
        </linearGradient>
        <linearGradient id="myplant-mouth" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#852d35" />
          <stop offset="0.55" stopColor="#c63e4d" />
          <stop offset="1" stopColor="#ff6b6d" />
        </linearGradient>
        <clipPath id="myplant-eye-left"><ellipse cx={eyeCenters[0]} cy="68" rx="22" ry="27" /></clipPath>
        <clipPath id="myplant-eye-right"><ellipse cx={eyeCenters[1]} cy="68" rx="22" ry="27" /></clipPath>
      </defs>
      {asleep ? (
        <g className="myplant-face__sleep">
          <path d="M53 70 Q69 83 85 69" />
          <path d="M115 69 Q131 83 147 70" />
        </g>
      ) : (
        <g className="myplant-face__eyes" style={{ transform: `scaleY(${eyeScaleY})` }}>
          {eyeCenters.map((cx, index) => (
            <g key={cx}>
              <ellipse cx={cx} cy="68" rx="22" ry="27" fill="#fffdf8" stroke="#23331f" strokeWidth="3" />
              <g clipPath={`url(#myplant-eye-${index === 0 ? 'left' : 'right'})`} transform={`translate(${gazeX} 0)`}>
                <ellipse cx={cx} cy="70" rx="18" ry="24" fill="url(#myplant-eye)" />
                <ellipse cx={cx - 6} cy="57" rx="6.2" ry="7.6" fill="white" />
                <ellipse cx={cx - 1.5} cy="61" rx="2.6" ry="3.2" fill="#ffffffcc" />
                <circle cx={cx + 6} cy="74" r="3.2" fill="#d7ff68" />
              </g>
            </g>
          ))}
        </g>
      )}
      <g className="myplant-face__brows">
        <path d="M51 37 Q68 22 86 34" />
        <path d="M114 34 Q132 22 149 37" />
      </g>
      {delighted ? (
        <g className="myplant-face__smile">
          <path className="myplant-face__mouth myplant-face__mouth--happy" d="M82 105 Q100 119 118 105 Q117 129 100 134 Q83 129 82 105Z" />
          <path className="myplant-face__mouth-highlight" d="M88 124 Q100 119 112 124 Q108 132 100 133 Q92 132 88 124Z" />
        </g>
      ) : asleep ? (
        <path className="myplant-face__mouth" d="M92 112 Q100 106 108 112" />
      ) : expression === 'watering' ? (
        <ellipse className="myplant-face__mouth myplant-face__mouth--watering" cx="100" cy="113" rx="8" ry="11" />
      ) : (
        <g className="myplant-face__smile">
          <path className="myplant-face__mouth myplant-face__mouth--happy" d="M82 105 Q100 119 118 105 Q117 129 100 134 Q83 129 82 105Z" />
          <path className="myplant-face__mouth-highlight" d="M88 124 Q100 119 112 124 Q108 132 100 133 Q92 132 88 124Z" />
        </g>
      )}
    </svg>
  );
}

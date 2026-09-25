import { useId } from 'react';
import type { PlantExpression, PlantFaceLayout, PlantGaze } from '@shared/myplant';

interface Props {
  expression: PlantExpression;
  gaze: PlantGaze;
  blinking: boolean;
  layout: PlantFaceLayout;
}

export function PlantFaceRig({ expression, gaze, blinking, layout }: Props) {
  const idPrefix = useId().replace(/:/g, '');
  const gazeX = gaze === 'left' ? -3.2 : gaze === 'right' ? 3.2 : 0;
  // The D7 reference uses a broad, expressive face. Keep the layout API in the
  // existing scale while giving the rig a larger 200×150 drawing surface.
  const eyeGapScale = 1.48;
  const eyeSpacingDelta = layout.eyeGap * (eyeGapScale - 1.35);
  const eyeCenters = [100 - layout.eyeGap * eyeGapScale, 100 + layout.eyeGap * eyeGapScale];
  const eyeAngles = [-6, 6];
  const asleep = expression === 'sleep';
  const delighted = expression === 'happy' || expression === 'complete_today' || expression === 'growth_surprise';
  const eyeScaleY = blinking ? 0.08 : delighted ? 0.94 : expression === 'waiting' ? 0.96 : 1;
  const style = {
    '--face-x': `${layout.xPct}%`,
    '--face-y': `${layout.yPct}%`,
    '--face-scale': layout.scale,
    '--eye-gap': `${layout.eyeGap * eyeGapScale}px`,
  } as React.CSSProperties;

  return (
    <svg className="myplant-face" style={style} viewBox="0 0 200 150" aria-hidden>
      <defs>
        <linearGradient id={`${idPrefix}-sclera`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffef9" />
          <stop offset="0.68" stopColor="#fffef8" />
          <stop offset="1" stopColor="#e8f4cf" />
        </linearGradient>
        <radialGradient id={`${idPrefix}-iris`} cx="42%" cy="30%" r="78%">
          <stop offset="0" stopColor="#07120f" />
          <stop offset="0.48" stopColor="#0d2a1c" />
          <stop offset="0.78" stopColor="#2e7134" />
          <stop offset="1" stopColor="#a7e94b" />
        </radialGradient>
        <linearGradient id={`${idPrefix}-mouth`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6c202c" />
          <stop offset="0.52" stopColor="#bc3447" />
          <stop offset="1" stopColor="#ef5961" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-tongue`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff7772" />
          <stop offset="1" stopColor="#f14b5d" />
        </linearGradient>
        <clipPath id={`${idPrefix}-eye-left`}><ellipse cx={eyeCenters[0]} cy="68" rx="22" ry="27" /></clipPath>
        <clipPath id={`${idPrefix}-eye-right`}><ellipse cx={eyeCenters[1]} cy="68" rx="22" ry="27" /></clipPath>
      </defs>
      {asleep ? (
        <g className="myplant-face__sleep">
          <path d={`M${eyeCenters[0] - 17} 70 Q${eyeCenters[0]} 83 ${eyeCenters[0] + 17} 69`} />
          <path d={`M${eyeCenters[1] - 17} 69 Q${eyeCenters[1]} 83 ${eyeCenters[1] + 17} 70`} />
        </g>
      ) : (
        <g className="myplant-face__eyes" style={{ transform: `scaleY(${eyeScaleY})` }}>
          {eyeCenters.map((cx, index) => (
            <g key={cx} transform={`rotate(${eyeAngles[index]} ${cx} 68)`}>
              <ellipse cx={cx} cy="68" rx="22" ry="27" fill={`url(#${idPrefix}-sclera)`} stroke="#263820" strokeWidth="2.8" />
              <g clipPath={`url(#${idPrefix}-eye-${index === 0 ? 'left' : 'right'})`} transform={`translate(${gazeX} 0)`}>
                <ellipse cx={cx} cy="70" rx="18" ry="24" fill={`url(#${idPrefix}-iris)`} />
                <ellipse cx={cx} cy="73" rx="11.3" ry="16.5" fill="#071510" opacity=".76" />
                <ellipse cx={cx - 6.1} cy="57" rx="6.6" ry="8.1" fill="#fff" />
                <ellipse cx={cx - 1.4} cy="61" rx="2.7" ry="3.4" fill="#ffffffd9" />
                <circle cx={cx + 6.2} cy="75" r="3.25" fill="#d6ff68" />
                <ellipse cx={cx + 1} cy="88" rx="11" ry="5.2" fill="#9cde49" opacity=".32" />
              </g>
            </g>
          ))}
        </g>
      )}
      <g className="myplant-face__brows">
        <path transform={`translate(${-eyeSpacingDelta} 0)`} d="M49 36 C56 27 69 22 82 26 C85 27 87 30 85 32 C74 29 63 30 52 39 C50 40 48 39 49 36Z" />
        <path transform={`translate(${eyeSpacingDelta} 0)`} d="M115 32 C113 30 115 27 118 26 C131 22 144 27 151 36 C152 39 150 40 148 39 C137 30 126 29 115 32Z" />
      </g>
      {delighted ? (
        <g className="myplant-face__smile">
          <path className="myplant-face__mouth myplant-face__mouth--happy" d="M84 106 C91 103 96 102 100 103 C104 102 109 103 116 106 C115 119 109 127 100 130 C91 127 85 119 84 106Z" />
          <path className="myplant-face__mouth-highlight" d="M87 119 C94 116 106 116 113 119 C111 126 106 129 100 130 C94 129 89 126 87 119Z" />
        </g>
      ) : asleep ? (
        <path className="myplant-face__mouth" d="M92 112 Q100 106 108 112" />
      ) : expression === 'watering' ? (
        <ellipse className="myplant-face__mouth myplant-face__mouth--watering" cx="100" cy="113" rx="8" ry="11" />
      ) : (
        <g className="myplant-face__smile">
          <path className="myplant-face__mouth myplant-face__mouth--happy" d="M84 106 C91 103 96 102 100 103 C104 102 109 103 116 106 C115 119 109 127 100 130 C91 127 85 119 84 106Z" />
          <path className="myplant-face__mouth-highlight" d="M87 119 C94 116 106 116 113 119 C111 126 106 129 100 130 C94 129 89 126 87 119Z" />
        </g>
      )}
    </svg>
  );
}

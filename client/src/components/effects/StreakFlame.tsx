import { useId } from 'react';

/**
 * Chama da sequência, desenhada à mão (substitui o fire-streak.json): acende com um "pop",
 * fica tremulando e solta faíscas. Só CSS/SVG; com "reduzir movimento" fica parada.
 */
export function StreakFlame({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`streak-flame ${className}`.trim()} viewBox="0 0 200 220" aria-hidden focusable="false">
      <defs>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0.2" stopColor="#ffb347" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff7a1a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-outer`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb02e" />
          <stop offset="0.55" stopColor="#ff7a1a" />
          <stop offset="1" stopColor="#f0520f" />
        </linearGradient>
        <linearGradient id={`${id}-inner`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3a8" />
          <stop offset="1" stopColor="#ffc93c" />
        </linearGradient>
      </defs>
      <ellipse className="streak-flame__halo" cx="100" cy="130" rx="96" ry="90" fill={`url(#${id}-halo)`} />
      <g className="streak-flame__body">
        <path
          className="streak-flame__outer"
          d="M100 14c10 26 46 44 50 92 3 40-20 82-50 82s-55-34-52-74c2-26 16-38 22-58 4 14 10 22 18 26-2-26 2-46 12-68z"
          fill={`url(#${id}-outer)`}
        />
        <path
          className="streak-flame__inner"
          d="M102 84c6 16 28 28 28 56 0 24-14 40-30 40s-30-14-29-36c1-14 9-22 13-32 4 8 8 12 12 14-1-16 1-30 6-42z"
          fill={`url(#${id}-inner)`}
        />
        <ellipse cx="86" cy="76" rx="6" ry="12" fill="#fff" opacity="0.35" transform="rotate(-20 86 76)" />
      </g>
      <g className="streak-flame__sparks" fill="#ffd35c">
        <circle cx="58" cy="70" r="4" />
        <circle cx="146" cy="58" r="3" />
        <circle cx="134" cy="22" r="2.6" />
        <circle cx="66" cy="30" r="2.2" />
      </g>
    </svg>
  );
}

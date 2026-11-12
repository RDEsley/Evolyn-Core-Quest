import { useId } from 'react';

/** The working head is centered near (43, 43) in the cursor's 64×64 viewBox. */
export function RakeIcon({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const teeth = [18, 25, 32, 39, 46].map((x) => `M${x} 43v9q0 3 3 3`).join(' ');

  return (
    <svg
      className={`myplant-rake-icon ${className}`.trim()}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}-wood`}
          x1="28"
          y1="20"
          x2="36"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#f6d194" />
          <stop offset=".42" stopColor="#d79a58" />
          <stop offset="1" stopColor="#a36236" />
        </linearGradient>
        <linearGradient
          id={`${id}-metal`}
          x1="16"
          y1="39"
          x2="47"
          y2="55"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#effff1" />
          <stop offset=".45" stopColor="#9edbc6" />
          <stop offset="1" stopColor="#469b8b" />
        </linearGradient>
      </defs>
      <g transform="rotate(-45 32 32)" strokeLinecap="round" strokeLinejoin="round">
        <rect
          x="28.5"
          y="7"
          width="7"
          height="31"
          rx="3.5"
          fill={`url(#${id}-wood)`}
          stroke="#79472e"
          strokeWidth="1.7"
        />
        <path d="M30.5 18v15" stroke="#ffe7b7" strokeWidth="1.2" />
        <rect
          x="28"
          y="9"
          width="8"
          height="5"
          rx="2"
          fill="#377a65"
          stroke="#245546"
          strokeWidth="1.2"
        />
        <path d="M30 10.5h4" stroke="#90cda8" strokeWidth="1.1" />

        <path d="m24 41 8-6 8 6" stroke="#725333" strokeWidth="5" />
        <path d="m24 41 8-6 8 6" stroke="#e9bf70" strokeWidth="2.6" />
        <rect
          x="28"
          y="33"
          width="8"
          height="7"
          rx="1.8"
          fill="#f5ce81"
          stroke="#866038"
          strokeWidth="1.5"
        />
        <circle cx="32" cy="36.5" r="1.15" fill="#866038" />

        <path d={teeth} stroke="#245e54" strokeWidth="5.4" />
        <path d={teeth} stroke={`url(#${id}-metal)`} strokeWidth="3" />
        <rect
          x="14.5"
          y="39.5"
          width="35"
          height="5.5"
          rx="2.3"
          fill={`url(#${id}-metal)`}
          stroke="#245e54"
          strokeWidth="1.7"
        />
        <path d="M18 41h27" stroke="#f0fff0" strokeWidth="1.2" />
      </g>
    </svg>
  );
}

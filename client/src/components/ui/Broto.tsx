import { useId, type CSSProperties } from 'react';

export type BrotoMood = 'happy' | 'wink' | 'party' | 'sleepy' | 'worried';

interface BrotoProps {
  mood?: BrotoMood;
  /** Largura em pixels; a altura acompanha a proporção do desenho. */
  size?: number;
  /** Respira, balança as folhas e pisca. Desligado sozinho com "reduzir movimento". */
  animated?: boolean;
  className?: string;
  /** Sem título o desenho é decorativo e some para leitores de tela. */
  title?: string;
}

const INK = '#2b2550';

/** Broto, o assistente do Evolyn: um broto de óculos desenhado em SVG. */
export function Broto({
  mood = 'happy',
  size = 96,
  animated = true,
  className = '',
  title,
}: BrotoProps) {
  const id = useId();
  const leaf = `${id}-leaf`;
  const body = `${id}-body`;
  const closedLeft = mood === 'sleepy' || mood === 'party';
  const closedRight = closedLeft || mood === 'wink';
  const lidPath = mood === 'party' ? 'q4.5 -5.5 9 0' : 'q4.5 3.5 9 0';

  return (
    <span
      className={`broto broto--${mood}${animated ? ' broto--animated' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--broto-size': `${size}px` } as CSSProperties}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 120 132" width="100%" height="100%" focusable="false">
        <defs>
          <linearGradient id={leaf} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#2fae63" />
            <stop offset="1" stopColor="#bdf36c" />
          </linearGradient>
          <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fffdf6" />
            <stop offset="1" stopColor="#efe7cf" />
          </linearGradient>
        </defs>

        <ellipse className="broto__shadow" cx="60" cy="123" rx="30" ry="5.5" fill="#000" opacity="0.2" />

        <g className="broto__body">
          <path d="M60 52V32" stroke="#2fae63" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <path
            className="broto__leaf broto__leaf--l"
            d="M60 34C44 35 33 26 31 11c16-1 27 8 29 23z"
            fill={`url(#${leaf})`}
          />
          <path
            className="broto__leaf broto__leaf--r"
            d="M60 34C61 15 75 4 95 4c1 19-13 31-35 30z"
            fill={`url(#${leaf})`}
          />

          <path
            d="M60 48c24 0 36 14 38 34 2 22-14 34-38 34S20 104 22 82c2-20 14-34 38-34z"
            fill={`url(#${body})`}
          />

          <ellipse cx="33.5" cy="96" rx="5.5" ry="3.5" fill="#ff9db5" opacity="0.75" />
          <ellipse cx="86.5" cy="96" rx="5.5" ry="3.5" fill="#ff9db5" opacity="0.75" />

          <g className="broto__eyes">
            {closedLeft ? (
              <path d={`M41.5 85${lidPath}`} stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            ) : (
              <>
                <ellipse cx="46" cy="84" rx="4.6" ry="5.6" fill={INK} />
                <circle cx="47.6" cy="81.8" r="1.5" fill="#fff" />
              </>
            )}
            {closedRight ? (
              <path d={`M69.5 85${lidPath}`} stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
            ) : (
              <>
                <ellipse cx="74" cy="84" rx="4.6" ry="5.6" fill={INK} />
                <circle cx="75.6" cy="81.8" r="1.5" fill="#fff" />
              </>
            )}
          </g>

          <g fill="rgb(255 255 255 / 0.28)" stroke={INK} strokeWidth="2.6">
            <circle cx="46" cy="84" r="11.5" />
            <circle cx="74" cy="84" r="11.5" />
            <path d="M57.5 82q2.5-2.5 5 0" fill="none" strokeLinecap="round" />
          </g>

          {mood === 'worried' ? (
            <>
              <path d="M39 70l11 3M81 70l-11 3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
              <path d="M54 101q6-5 12 0" stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
              <path d="M95 60q5 7 0 11-5-4 0-11z" fill="#9ad7ff" />
            </>
          ) : mood === 'party' ? (
            <>
              <path d="M51.5 97q8.5 10.5 17 0z" fill={INK} />
              <ellipse cx="60" cy="102" rx="3.4" ry="2" fill="#ff7a93" />
            </>
          ) : mood === 'sleepy' ? (
            <path d="M56.5 99.5q3.5 2.5 7 0" stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M53.5 97.5q6.5 6.5 13 0" stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          )}

          <g fill="#2fae63">
            <path d="M60 109l-7.5-4v8z" />
            <path d="M60 109l7.5-4v8z" />
            <circle cx="60" cy="109" r="2.3" fill="#1f8f4d" />
          </g>
        </g>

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
      </svg>
    </span>
  );
}

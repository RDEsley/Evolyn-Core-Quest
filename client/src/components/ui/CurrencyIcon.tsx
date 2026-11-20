import { useId, type CSSProperties } from 'react';

interface CurrencyIconProps {
  variant?: 'leaf' | 'golden';
  size?: number;
  className?: string;
  animated?: boolean;
  title?: string;
  'aria-hidden'?: boolean;
}

function CurrencyIcon({
  variant = 'leaf',
  size = 18,
  className = '',
  animated = false,
  title,
  'aria-hidden': ariaHidden = true,
}: CurrencyIconProps) {
  const gradientId = `currency-${useId().replace(/:/g, '')}`;
  const isGolden = variant === 'golden';
  const style = { '--currency-icon-size': `${size}px` } as CSSProperties;

  return (
    <span
      className={`currency-icon currency-icon--${variant} ${animated ? 'currency-icon--animated' : ''} ${className}`.trim()}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : ariaHidden}
    >
      <svg viewBox="0 0 32 32" focusable="false" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="6" y1="6" x2="26" y2="28" gradientUnits="userSpaceOnUse">
            {isGolden ? (
              <>
                <stop offset="0" stopColor="#fff6a8" />
                <stop offset="0.38" stopColor="#ffd23a" />
                <stop offset="0.7" stopColor="#f2a516" />
                <stop offset="1" stopColor="#c76d08" />
              </>
            ) : (
              <>
                <stop offset="0" stopColor="#b6f7b4" />
                <stop offset="0.42" stopColor="#4ade6e" />
                <stop offset="1" stopColor="#16a34a" />
              </>
            )}
          </linearGradient>
        </defs>

        <path className="currency-icon__stem" d="M8 24.5 3.6 29" />
        <path
          className="currency-icon__leaf"
          d="M28 3.6C15 3.2 4.6 9.4 4.4 19.6c-.1 4.2 3 7.4 7.2 7.4C21 27 28.6 17.6 28 3.6Z"
          fill={`url(#${gradientId})`}
        />
        <path className="currency-icon__shade" d="M28 3.6c.5 14-7 23.4-16.4 23.4-2.6 0-4.6-1.2-5.8-3 8.6 2.4 21.4-3.4 22.2-20.4Z" />
        <path className="currency-icon__vein" d="M7.4 25.4C12 17.6 18.4 11 26 6.4" />
        <path className="currency-icon__vein currency-icon__vein--side" d="M12.2 20.4l-.3-5.2M16.6 15.8l-.2-4.8M11.6 21.2 6.8 20.2M16 16.8l-4.4-.9" />
        <path className="currency-icon__highlight" d="M9.4 12.4c3.2-3.2 7.4-4.8 12-5.2" />

        {isGolden ? (
          <>
            <path className="currency-icon__ring" d="M5.6 19.4c1.6-3 4-5.4 7-7" />
            <path className="currency-icon__sparkle" d="M26.6.8l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.1-2.9-2.9-1.1 2.9-1.1z" />
            <path className="currency-icon__sparkle currency-icon__sparkle--small" d="M5 5.4l.7 1.7 1.7.7-1.7.7L5 10.2l-.7-1.7-1.7-.7 1.7-.7z" />
          </>
        ) : (
          <path className="currency-icon__dew" d="M20.6 8.8c.8-1.4 1.9-1.9 2.5-1.2-.1 1.6-.9 2.7-2 2.9-.8.1-1-.7-.5-1.7Z" />
        )}
      </svg>
    </span>
  );
}

export function GameLeafIcon(props: Omit<CurrencyIconProps, 'variant'>) {
  return <CurrencyIcon {...props} variant="leaf" />;
}

export function GoldenLeafIcon(props: Omit<CurrencyIconProps, 'variant'>) {
  return <CurrencyIcon {...props} variant="golden" />;
}

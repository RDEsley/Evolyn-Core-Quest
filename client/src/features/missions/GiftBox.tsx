import { useId } from 'react';
import type { MissionGiftTier } from '@shared/economy/mission-gift';

const COLORS: Record<MissionGiftTier, { top: string; bottom: string; edge: string; ribbon: string; ribbonEdge: string }> = {
  comum: { top: '#5fe391', bottom: '#2fae63', edge: '#1f7f47', ribbon: '#ffd84d', ribbonEdge: '#d9a514' },
  epico: { top: '#b98cff', bottom: '#7a4ae6', edge: '#5330b0', ribbon: '#ffd84d', ribbonEdge: '#d9a514' },
  lendario: { top: '#ffe27a', bottom: '#f5a623', edge: '#c47410', ribbon: '#ff5d8f', ribbonEdge: '#c9306a' },
};

/** Caixa de presente desenhada (cor por nível). A tampa é um grupo próprio para a animação de abrir. */
export function GiftBox({ tier, size = 160, className = '' }: { tier: MissionGiftTier; size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const c = COLORS[tier];
  return (
    <svg className={`gift-box gift-box--${tier} ${className}`.trim()} width={size} height={size} viewBox="0 0 160 160" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.top} />
          <stop offset="1" stopColor={c.bottom} />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="148" rx="50" ry="7" fill="#000" opacity="0.25" />
      <g className="gift-box__base">
        <rect x="28" y="70" width="104" height="74" rx="12" fill={`url(#${id}-body)`} />
        <rect x="28" y="128" width="104" height="16" rx="8" fill={c.edge} opacity="0.55" />
        <rect x="70" y="70" width="20" height="74" fill={c.ribbon} />
        <rect x="70" y="70" width="5" height="74" fill="#fff" opacity="0.35" />
        <path d="M40 82v40" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="gift-box__lid">
        <rect x="20" y="52" width="120" height="24" rx="9" fill={c.top} />
        <rect x="20" y="68" width="120" height="8" rx="4" fill={c.edge} opacity="0.5" />
        <rect x="68" y="52" width="24" height="24" fill={c.ribbon} />
        <path d="M80 52c-14-22-38-20-34-6 3 9 20 8 34 6z" fill={c.ribbon} stroke={c.ribbonEdge} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M80 52c14-22 38-20 34-6-3 9-20 8-34 6z" fill={c.ribbon} stroke={c.ribbonEdge} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="80" cy="52" r="7" fill={c.ribbonEdge} />
      </g>
      {tier !== 'comum' ? (
        <g className="gift-box__sparkles" fill="#fff">
          <path d="M138 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
          <path d="M20 40l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
          {tier === 'lendario' ? <path d="M146 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" /> : null}
        </g>
      ) : null}
    </svg>
  );
}

import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import type { EvTone } from '@/components/ui/tone';
import { formatWalletAmount } from '@/lib/format-wallet-amount';
import { registerXpBarTarget, XP_BAR_TARGET_PRIORITY } from '@/lib/xp-bar-target-registry';
import { openStore } from '@/lib/api/store';

export interface TopNavbarProps {
  level: number;
  xpInLevel: number;
  xpToNext: number;
  isMaxLevel?: boolean;
  streak: number;
  /** Rótulo curto da sequência, por exemplo "sem" (semanas). */
  streakUnit?: string;
  leaves: number;
  golden: number;
  leavesPulse?: number | null;
  goldenPulse?: number | null;
  /** Incrementa a cada grupo de pousos de XP: brilho no anel. */
  xpLandPulse?: number;
  onLevelClick?: () => void;
  /** Ações à direita (caixa de entrada). */
  actions?: ReactNode;
  /** Conteúdo logo abaixo da barra (faixa "sem internet"). */
  below?: ReactNode;
}

interface WalletPillProps {
  tone: Extract<EvTone, 'brand' | 'dourada'>;
  pulseTone: 'leaf' | 'golden';
  icon: ReactNode;
  amount: number;
  label: string;
  pulse?: number | null;
}

function WalletPill({ tone, pulseTone, icon, amount, label, pulse }: WalletPillProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const onLanded = (event: Event) => {
      const detail = (event as CustomEvent<{ tone?: string }>).detail;
      const eventTone = detail?.tone ?? (event.type === 'evolyn:leaf-pulse' ? 'leaf' : undefined);
      if (eventTone !== pulseTone || reduceMotion || !ref.current) return;
      ref.current.classList.remove('is-hit');
      void ref.current.offsetWidth;
      ref.current.classList.add('is-hit');
    };
    window.addEventListener('evolyn:leaf-pulse', onLanded);
    window.addEventListener('evolyn:leaf-flight-landed', onLanded);
    return () => {
      window.removeEventListener('evolyn:leaf-pulse', onLanded);
      window.removeEventListener('evolyn:leaf-flight-landed', onLanded);
    };
  }, [pulseTone, reduceMotion]);

  return (
    <button
      ref={ref}
      type="button"
      className="ev-pill ev-pill--wallet"
      data-tone={tone}
      aria-label={`${formatWalletAmount(amount)} ${label}. Abrir a loja`}
      onClick={() => openStore(pulseTone === 'leaf' ? 'pets' : 'douradas')}
      {...(pulseTone === 'leaf' ? { 'data-leaf-target': '' } : { 'data-golden-leaf-target': '' })}
    >
      {icon}
      <span aria-hidden>{formatWalletAmount(amount)}</span>
      <AnimatePresence mode="popLayout">
        {pulse != null && pulse !== 0 ? (
          <motion.span
            key={`${pulse}-${amount}`}
            className={`ev-pill__pulse${pulse < 0 ? ' is-spend' : ''}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: reduceMotion ? 0 : -10 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -18 }}
            aria-hidden
          >
            {pulse > 0 ? '+' : ''}
            {pulse}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </button>
  );
}

/** Barra superior: nível, sequência, carteira e caixa de entrada. */
export function TopNavbar({
  level,
  xpInLevel,
  xpToNext,
  isMaxLevel = false,
  streak,
  streakUnit = 'sem',
  leaves,
  golden,
  leavesPulse,
  goldenPulse,
  xpLandPulse = 0,
  onLevelClick,
  actions,
  below,
}: TopNavbarProps) {
  const ringRef = useRef<HTMLButtonElement>(null);
  const progress = isMaxLevel ? 1 : xpToNext > 0 ? xpInLevel / xpToNext : 0;

  useEffect(() => registerXpBarTarget(ringRef.current, XP_BAR_TARGET_PRIORITY.navbar), []);

  return (
    <header className="top-navbar ev fixed top-0 right-0 left-0 z-50 md:left-64">
      <div className="ev-topbar">
        <button
          ref={ringRef}
          type="button"
          className={`ev-topbar__level${xpLandPulse > 0 ? ' is-landing' : ''}`}
          data-xp-bar-target
          onClick={onLevelClick}
          aria-label={
            isMaxLevel
              ? `Nível ${level}, máximo`
              : `Nível ${level}, ${Math.round(progress * 100)}% para o próximo. Ver progresso`
          }
        >
          <ProgressRing value={progress} size={42} stroke={4.5} tone="xp">
            <span className="ev-topbar__level-num">{level}</span>
          </ProgressRing>
        </button>
        <span className="ev-topbar__spacer" />
        <span
          className={`ev-pill${streak > 0 ? '' : ' is-dormant'}`}
          data-tone="treino"
          role="group"
          aria-label={`Sequência de ${streak} ${streakUnit === 'sem' ? (streak === 1 ? 'semana' : 'semanas') : streakUnit}`}
        >
          <Flame size={16} strokeWidth={2.8} aria-hidden />
          <span aria-hidden>{streak}</span>
          <small aria-hidden>{streakUnit}</small>
        </span>
        <WalletPill
          tone="brand"
          pulseTone="leaf"
          icon={<GameLeafIcon size={19} aria-hidden />}
          amount={leaves}
          label="Folhas"
          pulse={leavesPulse}
        />
        <WalletPill
          tone="dourada"
          pulseTone="golden"
          icon={<GoldenLeafIcon size={19} aria-hidden />}
          amount={golden}
          label="Folhas douradas"
          pulse={goldenPulse}
        />
        {actions}
      </div>
      {below}
    </header>
  );
}

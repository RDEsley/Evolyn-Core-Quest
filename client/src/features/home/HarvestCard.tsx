import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CountUp } from '@/components/ui/CountUp';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { Broto } from '@/components/ui/Broto';
import { claimHarvest, type HarvestResult } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { showGameToast } from '@/lib/game-toast';
import { playHarvestReveal, playLeafCollect } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import type { IUserDocument } from '@/types';

type Phase = 'idle' | 'shaking' | 'reveal';

/** Tempo mínimo do "chacoalhar": a revelação nunca chega antes da animação fazer sentido. */
const SHAKE_MS = 750;

function revealTitle(result: HarvestResult): string {
  if (result.jackpot) return 'JACKPOT!';
  if (result.kind === 'golden') return 'Colheita dourada!';
  if (result.leaves >= 70) return 'Colheita farta!';
  if (result.leaves >= 40) return 'Boa colheita!';
  return 'Colhido!';
}

function amountOf(result: HarvestResult): number {
  return result.kind === 'golden' ? result.golden : result.leaves;
}

function Amount({ result, size }: { result: HarvestResult; size: number }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setValue(amountOf(result)), 60);
    return () => window.clearTimeout(id);
  }, [result]);
  const Icon = result.kind === 'golden' ? GoldenLeafIcon : GameLeafIcon;
  return (
    <span className="harvest-amount">
      <Icon size={size} animated />
      <span className="harvest-amount__value">
        +<CountUp value={value} duration={result.jackpot ? 1400 : 650} />
      </span>
    </span>
  );
}

/** Cesto da colheita, desenhado: folhas empilhadas (douradas na colheita dourada) com brilho. */
function HarvestBasket({ golden }: { golden: boolean }) {
  const id = useId().replace(/:/g, '');
  const leafA = golden ? '#ffe27a' : '#8ef0a8';
  const leafB = golden ? '#f5a623' : '#2fae63';
  return (
    <svg className="harvest-basket" viewBox="0 0 64 64" width="52" height="52" focusable="false">
      <defs>
        <linearGradient id={`${id}-leaf`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={leafB} />
          <stop offset="1" stopColor={leafA} />
        </linearGradient>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d99a5b" />
          <stop offset="1" stopColor="#9c5f2c" />
        </linearGradient>
      </defs>
      <path className="harvest-basket__leaf harvest-basket__leaf--l" d="M30 34C18 34 10 26 9 15c12-1 20 7 21 19z" fill={`url(#${id}-leaf)`} />
      <path className="harvest-basket__leaf harvest-basket__leaf--r" d="M32 33c1-13 11-22 24-22 0 14-9 22-24 22z" fill={`url(#${id}-leaf)`} />
      <path className="harvest-basket__leaf" d="M31 31c-3-9 0-18 8-24 4 9 1 18-8 24z" fill={leafB} />
      <path d="M8 34h48l-5 22a5 5 0 0 1-5 4H18a5 5 0 0 1-5-4z" fill={`url(#${id}-wood)`} />
      <path d="M12 42h40M14 50h36" stroke="#7a4520" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      <path d="M22 35l-2 24M32 35v24M42 35l2 24" stroke="#7a4520" strokeWidth="1.6" opacity="0.45" />
      <rect x="5" y="31" width="54" height="7" rx="3.5" fill="#e8b071" stroke="#9c5f2c" strokeWidth="1.5" />
      <path className="harvest-basket__shine" d="M50 6l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#fff" />
    </svg>
  );
}

/** Tela cheia do jackpot (também usada no painel de testes do admin). */
export function JackpotOverlay({ result, onClose }: { result: HarvestResult; onClose: (origin: HTMLElement) => void }) {
  const golden = result.kind === 'golden';
  return createPortal(
    <div className="harvest-jackpot ev" role="dialog" aria-modal="true" aria-label="Jackpot da colheita" data-kind={result.kind}>
      <div className="harvest-jackpot__rays" aria-hidden />
      <div className="harvest-jackpot__confetti" aria-hidden>
        {Array.from({ length: 18 }, (_, index) => (
          <i key={index} style={{ '--i': index } as CSSProperties} />
        ))}
      </div>
      <div className="harvest-jackpot__body">
        <Broto mood="party" size={96} />
        <p className="harvest-jackpot__title">JACKPOT!</p>
        <Amount result={result} size={56} />
        <p className="harvest-jackpot__sub">
          {golden ? 'Folhas douradas' : 'Folhas'} de uma vez só. Isso quase nunca acontece!
        </p>
        <Button autoFocus tone="dourada" size="lg" onClick={(event) => onClose(event.currentTarget)}>
          Pegar prêmio
        </Button>
      </div>
    </div>,
    document.body,
  );
}

interface HarvestCardProps {
  /** Já colhida hoje (vem do servidor): mostra o estado final em vez do botão. */
  collected: boolean;
  onUser: (user: IUserDocument) => void;
}

/**
 * Colheita do dia: o card chacoalha na hora do toque (sem esperar a rede), revela o
 * prêmio com contagem e manda as folhas voando para a carteira. Jackpot abre tela cheia.
 * Depois de colhida o card continua visível com o estado "Colhida hoje".
 */
export function HarvestCard({ collected, onUser }: HarvestCardProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<HarvestResult | null>(null);
  const [jackpotOpen, setJackpotOpen] = useState(false);
  const iconRef = useRef<HTMLSpanElement>(null);

  const fly = (claimed: HarvestResult, origin?: HTMLElement | null) => {
    const golden = claimed.kind === 'golden';
    playLeafCollect(golden ? 'golden' : 'leaf');
    emitLeafFlight(amountOf(claimed), golden ? 'golden' : 'leaf', origin ?? iconRef.current ?? undefined);
    onUser(claimed.user);
  };

  const harvest = async () => {
    if (phase !== 'idle' || collected) return;
    setPhase('shaking');
    try {
      const [claimed] = await Promise.all([
        claimHarvest(),
        new Promise((resolve) => window.setTimeout(resolve, SHAKE_MS)),
      ]);
      setResult(claimed);
      setPhase('reveal');
      playHarvestReveal(claimed.kind, claimed.jackpot);
      void successHaptic();
      if (claimed.jackpot) {
        setJackpotOpen(true);
      } else {
        window.setTimeout(() => fly(claimed), 700);
      }
    } catch (err) {
      setPhase('idle');
      showGameToast(getErrorMessage(err, 'Não foi possível colher agora.'), { variant: 'error' });
    }
  };

  const golden = result?.kind === 'golden';
  return (
    <>
      <Card
        tone={golden || result?.jackpot ? 'dourada' : 'brand'}
        variant="solid"
        art="leaves"
        shine={phase === 'idle' && !collected}
        className={`home-harvest is-${phase}${collected && phase === 'idle' ? ' is-collected' : ''}`}
        aria-live="polite"
      >
        <span ref={iconRef} className="home-harvest__plant" aria-hidden>
          <span className="home-harvest__burst" />
          <HarvestBasket golden={golden} />
          <i className="home-harvest__mini home-harvest__mini--a" />
          <i className="home-harvest__mini home-harvest__mini--b" />
          <i className="home-harvest__mini home-harvest__mini--c" />
        </span>
        {phase === 'reveal' && result ? (
          <div className="home-harvest__text home-harvest__reveal">
            <h2 className="ev-title-sm">{revealTitle(result)}</h2>
            <Amount result={result} size={26} />
          </div>
        ) : (
          <>
            <div className="home-harvest__text">
              <h2 className="ev-title-sm">{collected && phase === 'idle' ? 'Colheita feita' : 'Colheita do dia'}</h2>
              <p className="ev-text-2">
                {collected && phase === 'idle' ? 'Volte amanhã para colher de novo.' : 'Suas Folhas estão prontas!'}
              </p>
            </div>
            {collected && phase === 'idle' ? null : (
              <Button
                size="sm"
                tone="brand"
                className="home-harvest__cta"
                aria-busy={phase === 'shaking'}
                onClick={() => void harvest()}
              >
                Colher
              </Button>
            )}
          </>
        )}
      </Card>
      {jackpotOpen && result ? (
        <JackpotOverlay
          result={result}
          onClose={(origin) => {
            setJackpotOpen(false);
            fly(result, origin);
          }}
        />
      ) : null}
    </>
  );
}

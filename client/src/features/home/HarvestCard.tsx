import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
  onUser: (user: IUserDocument) => void;
}

/**
 * Colheita do dia: o card chacoalha na hora do toque (sem esperar a rede), revela o
 * prêmio com contagem e manda as folhas voando para a carteira. Jackpot abre tela cheia.
 */
export function HarvestCard({ onUser }: HarvestCardProps) {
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
    if (phase !== 'idle') return;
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
        variant="tinted"
        art="leaves"
        shine={phase === 'idle'}
        className={`home-harvest is-${phase}`}
        aria-live="polite"
      >
        <span ref={iconRef} className="home-harvest__plant" aria-hidden>
          <span className="home-harvest__burst" />
          {golden ? <GoldenLeafIcon size={34} /> : <GameLeafIcon size={34} />}
          <i className="home-harvest__mini home-harvest__mini--a" />
          <i className="home-harvest__mini home-harvest__mini--b" />
          <i className="home-harvest__mini home-harvest__mini--c" />
        </span>
        {phase === 'reveal' && result ? (
          <div className="home-harvest__text home-harvest__reveal">
            <h2 className="ev-title-sm">{revealTitle(result)}</h2>
            <Amount result={result} size={26} />
            <p className="ev-text-2">Próxima colheita às 00:00.</p>
          </div>
        ) : (
          <>
            <div className="home-harvest__text">
              <h2 className="ev-title-sm">Colheita do dia</h2>
              <p className="ev-text-2">Pronta para colher. Renova às 00:00.</p>
            </div>
            <Button
              size="sm"
              tone="brand"
              className="home-harvest__cta"
              aria-busy={phase === 'shaking'}
              onClick={() => void harvest()}
            >
              Colher
            </Button>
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

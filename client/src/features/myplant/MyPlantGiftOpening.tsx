import { useEffect, useState } from 'react';
import { Gift, PackageOpen, Snowflake, X, Zap } from 'lucide-react';
import type { PlantGiftKind, PlantGiftReward } from '@shared/myplant';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { Modal } from '@/components/ui/Modal';
import { formatWalletAmount } from '@/lib/format-wallet-amount';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { playGiftOpeningSound, playSuccess, stopGiftOpeningSound } from '@/lib/sounds';
import { playClick } from '@/lib/sounds';
import './myplant-gift.css';

const CLOSED_GIFT_URL = '/assets/Gift.json';
const OPENING_GIFT_URL = '/assets/OpeningGift.json';

export interface MyPlantGiftReceipt {
  kind: PlantGiftKind;
  rewards: PlantGiftReward[];
  preview?: boolean;
}

interface GiftSelection {
  id: string;
  kind: PlantGiftKind;
  preview: boolean;
}

interface Props {
  gift: GiftSelection | null;
  receipt: MyPlantGiftReceipt | null;
  claiming: boolean;
  error: string | null;
  onOpen: () => void;
  onContinue: (origin: HTMLElement) => void;
  onClose: () => void;
}

export function MyPlantGiftOpening({ gift, receipt, claiming, error, onOpen, onContinue, onClose }: Props) {
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [revealed, setRevealed] = useState(false);
  const closedAnimation = useLottieAsset(CLOSED_GIFT_URL, gift !== null && !reducedMotion);
  const openingAnimation = useLottieAsset(OPENING_GIFT_URL, gift !== null && !reducedMotion);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => setRevealed(false), [gift?.id]);

  useEffect(() => {
    if (!receipt) return undefined;
    if (reducedMotion) {
      setRevealed(true);
      return undefined;
    }
    // The opening asset lasts 3.1 s. This also covers an unavailable or paused renderer.
    const timer = window.setTimeout(() => setRevealed(true), 3_400);
    return () => window.clearTimeout(timer);
  }, [receipt, reducedMotion]);

  const opening = receipt !== null && !revealed;
  useEffect(() => {
    if (!opening) return undefined;
    playGiftOpeningSound(playSuccess);
    return () => stopGiftOpeningSound(90);
  }, [opening]);
  const canDismiss = !claiming && !opening;
  const hasReward = (receipt?.rewards.length ?? 0) > 0;
  const title = gift?.kind === 'mega' ? 'Mega Plant' : 'Presente da MyPlant';
  const dismiss = () => {
    if (!canDismiss) return;
    playClick();
    onClose();
  };

  return (
    <Modal
      open={gift !== null}
      onClose={dismiss}
      disableDismiss={!canDismiss}
      labelledBy="myplant-gift-title"
      panelClassName={`myplant-gift-modal${gift?.kind === 'mega' ? ' myplant-gift-modal--mega' : ''}`}
    >
      {gift ? (
        <section className="myplant-gift-opening" aria-describedby="myplant-gift-description">
          {canDismiss ? (
            <button type="button" className="myplant-gift-opening__close" onClick={dismiss} aria-label="Fechar presente">
              <X size={19} aria-hidden="true" />
            </button>
          ) : null}
          <p className="myplant-gift-opening__eyebrow">{gift.preview ? 'Prévia local · sem gravação' : 'Um presente para você'}</p>
          <h2 id="myplant-gift-title">{receipt && revealed ? `${title} aberto!` : title}</h2>
          <div className={`myplant-gift-opening__stage${opening ? ' is-opening' : ''}${gift.kind === 'mega' ? ' is-mega' : ''}`} aria-hidden="true">
            <div className="myplant-gift-opening__halo" />
            {opening && openingAnimation ? (
              <LottieView data={openingAnimation} loop={false} contain onComplete={() => setRevealed(true)} />
            ) : !receipt && closedAnimation ? (
              <LottieView data={closedAnimation} loop contain />
            ) : (
              <Gift size={72} strokeWidth={1.7} />
            )}
          </div>
          {!receipt ? (
            <>
              <p id="myplant-gift-description" className="myplant-gift-opening__description">
                {claiming ? 'Confirmando seu presente…' : 'Toque para descobrir o que sua árvore preparou.'}
              </p>
              {error ? <p className="myplant-gift-opening__error" role="alert">{error}</p> : null}
              <button type="button" className="myplant-gift-opening__action" disabled={claiming} onClick={onOpen}>
                {claiming ? 'Abrindo…' : 'Abrir presente'}
              </button>
            </>
          ) : opening ? (
            <p id="myplant-gift-description" className="myplant-gift-opening__description" role="status">Abrindo seu presente…</p>
          ) : (
            <>
              <p id="myplant-gift-description" className="myplant-gift-opening__description">
                {receipt.preview ? 'Prévia local: nenhuma recompensa foi gravada.' : hasReward ? 'Recompensa confirmada. Continue para ver seus saldos atualizados.' : 'Presente aberto.'}
              </p>
              {hasReward ? (
                <div className="myplant-gift-opening__rewards" aria-live="polite">
                  {receipt.rewards.map((reward, index) => {
                    const key = `${reward.type}-${index}`;
                    const quantity = formatWalletAmount(reward.amount);
                    const itemLabel = reward.type === 'item'
                      ? reward.label || reward.item_id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase('pt-BR'))
                      : null;
                    const label = reward.type === 'leaves'
                      ? reward.amount === 1 ? 'Folha' : 'Folhas'
                      : reward.type === 'golden_leaves'
                        ? reward.amount === 1 ? 'Folha Dourada' : 'Folhas Douradas'
                        : reward.type === 'xp' ? 'XP' : itemLabel!;
                    const icon = reward.type === 'leaves'
                      ? <GameLeafIcon size={34} aria-hidden />
                      : reward.type === 'golden_leaves'
                        ? <GoldenLeafIcon size={34} aria-hidden />
                        : reward.type === 'xp'
                          ? <Zap size={31} aria-hidden />
                          : reward.item_id === 'frozen_streak' ? <Snowflake size={31} aria-hidden /> : <PackageOpen size={31} aria-hidden />;
                    return <span className={`myplant-gift-reward myplant-gift-reward--${reward.type}`} key={key} role="group" aria-label={`${quantity} ${label}`}>
                      <i>{icon}</i><strong>{quantity}</strong><small>{label}</small>
                    </span>;
                  })}
                </div>
              ) : null}
              <button type="button" className="myplant-gift-opening__action" onClick={(event) => onContinue(event.currentTarget)}>Continuar</button>
            </>
          )}
        </section>
      ) : null}
    </Modal>
  );
}

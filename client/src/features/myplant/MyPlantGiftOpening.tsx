import { GARDEN_ITEM_BY_ID, GARDEN_RARITY_LABELS } from '@shared/myplant-catalog';
import { GardenItemPreview } from './GardenItemPreview';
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

function getRewardLabel(reward: PlantGiftReward): string {
  if (reward.type === 'leaves') return reward.amount === 1 ? 'Folha' : 'Folhas';
  if (reward.type === 'golden_leaves') return reward.amount === 1 ? 'Folha Dourada' : 'Folhas Douradas';
  if (reward.type === 'xp') return 'XP';
  return reward.label || reward.item_id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

function getRewardIcon(reward: PlantGiftReward, size: number) {
  if ((reward.type === 'plant_species' || reward.type === 'plant_cosmetic') && GARDEN_ITEM_BY_ID[reward.item_id]) return <GardenItemPreview item={GARDEN_ITEM_BY_ID[reward.item_id]} size={size} />;
  if (reward.type === 'leaves') return <GameLeafIcon size={size} aria-hidden />;
  if (reward.type === 'golden_leaves') return <GoldenLeafIcon size={size} aria-hidden />;
  if (reward.type === 'xp') return <Zap size={size} aria-hidden />;
  return reward.item_id === 'frozen_streak'
    ? <Snowflake size={size} aria-hidden />
    : <PackageOpen size={size} aria-hidden />;
}

function GiftRewardCard({ reward }: { reward: PlantGiftReward }) {
  const quantity = formatWalletAmount(reward.amount);
  const label = getRewardLabel(reward);
  return (
    <span className={`myplant-gift-reward myplant-gift-reward--${reward.type}`} role="group" aria-label={`${quantity} ${label}`}>
      <i>{getRewardIcon(reward, 34)}</i>
      <strong>{quantity}</strong>
      <small>{label}</small>
      {'rarity' in reward && reward.rarity ? <small>{GARDEN_RARITY_LABELS[reward.rarity]}</small> : null}
      {reward.type === 'leaves' && reward.compensated ? <small>Compensação</small> : null}
    </span>
  );
}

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
  const [rewardStep, setRewardStep] = useState(0);
  const [showMegaSummary, setShowMegaSummary] = useState(false);
  const closedAnimation = useLottieAsset(CLOSED_GIFT_URL, gift !== null && !reducedMotion);
  const openingAnimation = useLottieAsset(OPENING_GIFT_URL, gift !== null && !reducedMotion);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    setRevealed(false);
    setRewardStep(0);
    setShowMegaSummary(false);
  }, [gift?.id]);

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
  const hasReward = (receipt?.rewards.length ?? 0) > 0;
  const megaRewardFlow = receipt?.kind === 'mega' && hasReward;
  const activeReward = megaRewardFlow ? receipt?.rewards[rewardStep] : undefined;
  const showingMegaSummary = Boolean(megaRewardFlow && showMegaSummary && revealed);
  const showingMegaReward = Boolean(megaRewardFlow && !showMegaSummary && revealed && activeReward);
  const canDismiss = !claiming && !opening && !(megaRewardFlow && revealed);
  const title = gift?.kind === 'mega' ? 'Mega Plant' : 'Presente da MyPlant';
  const handleContinue = (origin: HTMLElement) => {
    if (megaRewardFlow && !showMegaSummary && receipt) {
      if (rewardStep < receipt.rewards.length - 1) setRewardStep((step) => step + 1);
      else setShowMegaSummary(true);
      return;
    }
    onContinue(origin);
  };
  const continueLabel = megaRewardFlow && !showMegaSummary
    ? rewardStep < (receipt?.rewards.length ?? 0) - 1 ? 'Próximo item' : 'Ver resumo'
    : 'Continuar';
  const dismiss = () => {
    if (!canDismiss) return;
    playClick();
    onClose();
  };
  const continueGift = (origin: HTMLElement) => {
    playClick();
    handleContinue(origin);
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
          {!showingMegaSummary ? (
            <div className={`myplant-gift-opening__stage${opening ? ' is-opening' : ''}${gift.kind === 'mega' ? ' is-mega' : ''}${showingMegaReward ? ' is-reward' : ''}`} aria-hidden="true">
              <div className="myplant-gift-opening__halo" />
              {opening && openingAnimation ? (
                <LottieView data={openingAnimation} loop={false} contain onComplete={() => setRevealed(true)} />
              ) : !receipt && closedAnimation ? (
                <LottieView data={closedAnimation} loop contain />
              ) : showingMegaReward && activeReward ? (
                <span className={`myplant-gift-opening__mega-icon myplant-gift-reward--${activeReward.type}`}>
                  {getRewardIcon(activeReward, 58)}
                </span>
              ) : (
                <Gift size={72} strokeWidth={1.7} />
              )}
            </div>
          ) : null}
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
          ) : showingMegaReward && activeReward && receipt ? (
            <>
              <p id="myplant-gift-description" className="myplant-gift-opening__description" role="status">
                Recompensa {rewardStep + 1} de {receipt.rewards.length}
              </p>
              <div className="myplant-gift-opening__mega-reward" role="group" aria-label={`Recompensa ${rewardStep + 1} de ${receipt.rewards.length}: ${formatWalletAmount(activeReward.amount)} ${getRewardLabel(activeReward)}`}>
                <strong>{formatWalletAmount(activeReward.amount)}</strong>
                <small>{getRewardLabel(activeReward)}</small>
              </div>
              <button type="button" className="myplant-gift-opening__action" onClick={(event) => continueGift(event.currentTarget)}>
                {continueLabel}
              </button>
            </>
          ) : (
            <>
              <p id="myplant-gift-description" className="myplant-gift-opening__description">
                {receipt.preview
                  ? 'Prévia local: nenhuma recompensa foi gravada.'
                  : showingMegaSummary
                    ? 'Resumo das recompensas confirmadas. Continue para ver a coleta.'
                    : hasReward
                      ? 'Recompensa confirmada. Continue para ver seus saldos atualizados.'
                      : 'Presente aberto.'}
              </p>
              {hasReward ? (
                <div
                  className="myplant-gift-opening__rewards"
                  aria-live="polite"
                  role={showingMegaSummary ? 'region' : undefined}
                  aria-label={showingMegaSummary ? 'Recompensas' : undefined}
                >
                  {receipt.rewards.map((reward, index) => <GiftRewardCard key={`${reward.type}-${index}`} reward={reward} />)}
                </div>
              ) : null}
              <button
                type="button"
                className="myplant-gift-opening__action"
                onClick={(event) => continueGift(event.currentTarget)}
              >
                {continueLabel}
              </button>
            </>
          )}
        </section>
      ) : null}
    </Modal>
  );
}

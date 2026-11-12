import { Check, Cloud, Gift, LockKeyhole, Play, Snowflake, Sparkles, X, Zap } from 'lucide-react';
import type { LevelRewardItem, LevelRewardTrackNode } from '@shared/progression/level-reward-types';
import { isMegaPlantLevel } from '@shared/progression/level-reward-types';
import { levelPathNormalGiftRollCount } from '@shared/progression/level-path-gifts';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { Modal } from '@/components/ui/Modal';
import { RewardChest } from './EvolutionLandscape';
import { rewardItemAriaLabel } from './evolution-map';

export function RewardIcon({ item }: { item: LevelRewardItem }) {
  if (item.type === 'xp') return <Zap size={23} aria-hidden />;
  if (item.type === 'leaves') return <GameLeafIcon size={25} aria-hidden />;
  if (item.type === 'golden_leaves') return <GoldenLeafIcon size={25} aria-hidden />;
  if (item.type === 'frozen_streak') return <Snowflake size={23} aria-hidden />;
  return <Sparkles size={23} aria-hidden />;
}

export function EvolutionRewardDetail({
  node,
  concealed,
  busy,
  onClose,
  onClaim,
  onAd,
}: {
  node: LevelRewardTrackNode;
  concealed: boolean;
  busy: boolean;
  onClose: () => void;
  onClaim: () => void;
  onAd: () => void;
}) {
  const mega = isMegaPlantLevel(node.level);
  const bonus = node.reward.lane === 'premium';
  const adLocked = !node.claimed && (node.lockedByAd ?? node.lockedByPass);
  const gifts = levelPathNormalGiftRollCount(node.level, node.reward.lane);
  return (
    <Modal
      open
      onClose={onClose}
      disableDismiss={busy}
      variant="bare"
      overlayClassName="evolution-detail-overlay"
      panelClassName="evolution-detail"
      labelledBy="evolution-detail-title"
    >
      <div
        className={`evolution-detail__head${mega && !concealed ? ' is-mega' : ''}${bonus && !concealed ? ' is-bonus' : ''}`}
      >
        <span className="evolution-detail__eyebrow">
          {concealed ? 'UM NOVO DESTINO' : mega ? 'MARCO ESPECIAL' : 'TESOUROS DO CAMINHO'}
        </span>
        <button
          type="button"
          className="evolution-icon-button evolution-detail__close"
          onClick={onClose}
          disabled={busy}
          aria-label="Fechar recompensas"
        >
          <X size={20} />
        </button>
        <div className="evolution-detail__art" aria-hidden>
          {concealed ? <Cloud size={76} /> : <RewardChest mega={mega} bonus={bonus} />}
        </div>
        <h2 id="evolution-detail-title">
          {concealed
            ? 'Um mistério espera por você'
            : mega
              ? 'Mega Plant'
              : node.claimed
                ? 'Tesouro conquistado'
                : 'Tesouros deste marco'}
        </h2>
        <span className="evolution-detail__level">
          Nível {node.level} <span>·</span>{' '}
          {concealed
            ? 'A descobrir'
            : node.claimed
              ? 'Coletado'
              : bonus
                ? 'Bônus por anúncio'
                : 'Recompensa grátis'}
        </span>
      </div>
      <div className="evolution-detail__content">
        {concealed ? (
          <div className="evolution-detail__mystery">
            <LockKeyhole size={24} aria-hidden />
            <p>Continue evoluindo para revelar as recompensas deste nível.</p>
          </div>
        ) : (
          <>
            <h3>{node.claimed ? 'Recompensa deste marco' : 'Neste baú'}</h3>
            <ul className="evolution-detail__loot">
              {mega ? (
                <li className="evolution-detail__loot-item is-mega">
                  <span className="evolution-detail__loot-icon">
                    <Sparkles size={24} aria-hidden />
                  </span>
                  <span>
                    <strong>Mega Plant</strong>
                    <small>Até 5 surpresas ao abrir</small>
                  </span>
                </li>
              ) : null}
              {gifts > 0 ? (
                <li className="evolution-detail__loot-item is-gift">
                  <span className="evolution-detail__loot-icon">
                    <Gift size={24} aria-hidden />
                  </span>
                  <span>
                    <strong>
                      {gifts} presente{gifts > 1 ? 's' : ''}
                    </strong>
                    <small>Conteúdo revelado na abertura</small>
                  </span>
                </li>
              ) : null}
              {node.reward.items.map((item, index) => (
                <li
                  key={`${item.type}-${index}`}
                  className={`evolution-detail__loot-item is-${item.type}`}
                >
                  <span className="evolution-detail__loot-icon">
                    <RewardIcon item={item} />
                  </span>
                  <strong>{rewardItemAriaLabel(item)}</strong>
                </li>
              ))}
            </ul>
            <p className="evolution-detail__note">
              {node.claimed
                ? 'Você já coletou este marco. Os itens sorteados foram exibidos na abertura.'
                : adLocked
                  ? 'O bônus precisa de um anúncio. Os vídeos ainda não estão disponíveis.'
                  : node.canClaim
                    ? 'Essa conquista é sua. Abra o baú e descubra!'
                    : `Ganhe XP para alcançar o nível ${node.level} e liberar este baú.`}
            </p>
          </>
        )}
      </div>
      <footer className="evolution-detail__footer">
        {node.claimed ? (
          <button type="button" className="evolution-button is-secondary" onClick={onClose}>
            <Check size={19} aria-hidden /> Já coletado
          </button>
        ) : !concealed && node.canClaim ? (
          <button type="button" className="evolution-button" disabled={busy} onClick={onClaim}>
            <Gift size={19} aria-hidden />
            {busy ? 'Coletando…' : 'Coletar recompensa'}
          </button>
        ) : !concealed && adLocked ? (
          <button
            type="button"
            className="evolution-button is-violet"
            disabled={busy}
            onClick={onAd}
          >
            <Play size={17} aria-hidden /> Sobre o bônus por anúncio
          </button>
        ) : (
          <button type="button" className="evolution-button is-secondary" disabled>
            <LockKeyhole size={17} aria-hidden /> Disponível no nível {node.level}
          </button>
        )}
      </footer>
    </Modal>
  );
}

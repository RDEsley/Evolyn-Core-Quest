import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Gift,
  LockKeyhole,
  Snowflake,
  Sparkles,
  Sprout,
  Zap,
} from 'lucide-react';
import { COSMETIC_BY_ID } from '@shared/cosmetics';
import type {
  LevelPathGiftRoll,
  LevelRewardClaimResponse,
  LevelRewardItem,
  LevelRewardTrackNode,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import { isMegaPlantLevel } from '@shared/progression/level-reward-types';
import { levelPathNormalGiftRollCount } from '@shared/progression/level-path-gifts';
import { MAX_ACCOUNT_LEVEL } from '@shared/types/xp-level';
import { FloatingRewardBurst, type FloatingRewardBurstItem, type FloatingRewardType } from '@/components/effects/FloatingRewardAmount';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { LottieView } from '@/components/ui/LottieView';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/PageLoader';
import { useApp } from '@/hooks/useApp';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import {
  claimAllLevelRewards,
  claimLevelReward,
  getLevelRewardTrack,
} from '@/lib/api/level-rewards';
import { showGameToast } from '@/lib/game-toast';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { successHaptic } from '@/lib/platform/native-runtime';
import { playGiftOpeningSound, playSuccess, stopGiftOpeningSound } from '@/lib/sounds/engine';

const CONFETTI_URL = '/assets/Confetti.json';
const GIFT_LOTTIE_URL = '/assets/Gift.json';
const OPENING_GIFT_LOTTIE_URL = '/assets/OpeningGift.json';
const OPENING_SAFETY_MS = 3_400;
const OPENING_ASSET_FALLBACK_MS = 1_800;
const REDUCED_OPENING_MS = 450;

interface LocationState {
  focusLevel?: number;
  fromLevelUp?: boolean;
}

function rewardItemLabel(item: LevelRewardItem): string {
  if (item.type === 'xp') return `+${item.amount}`;
  if (item.type === 'leaves') return `${item.amount}`;
  if (item.type === 'golden_leaves') return `${item.amount}`;
  if (item.type === 'frozen_streak') return `${item.amount}`;
  return COSMETIC_BY_ID[item.cosmeticId]?.nome ?? 'Cosmético';
}

function rewardItemAriaLabel(item: LevelRewardItem): string {
  if (item.type === 'xp') return `+${item.amount} XP`;
  if (item.type === 'leaves') return `${item.amount} Folhas`;
  if (item.type === 'golden_leaves') {
    return `${item.amount} Folha${item.amount === 1 ? '' : 's'} dourada${item.amount === 1 ? '' : 's'}`;
  }
  if (item.type === 'frozen_streak') return `${item.amount} Frozen Streak`;
  return COSMETIC_BY_ID[item.cosmeticId]?.nome ?? 'Cosmético exclusivo';
}

function giftRollToDisplayItem(roll: LevelPathGiftRoll): LevelRewardItem | null {
  if ((roll.xp ?? 0) > 0 || roll.type === 'xp') return { type: 'xp', amount: roll.xp ?? 0 };
  if ((roll.leaves ?? 0) > 0 || roll.type === 'leaves') return { type: 'leaves', amount: roll.leaves ?? 0 };
  if ((roll.golden ?? 0) > 0 || roll.type === 'golden') {
    return { type: 'golden_leaves', amount: roll.golden ?? 0 };
  }
  if ((roll.frozen ?? 0) > 0 || roll.type === 'frozen') {
    return { type: 'frozen_streak', amount: roll.frozen ?? 0, fallbackLeaves: 25 };
  }
  if (roll.cosmetic_id) {
    return { type: 'cosmetic', cosmeticId: roll.cosmetic_id, fallbackLeaves: 0 };
  }
  return null;
}

function megaRarityLabel(rarity: 'common' | 'uncommon' | 'rare' | 'very_rare'): string {
  if (rarity === 'very_rare') return 'Muito raro';
  if (rarity === 'rare') return 'Raro';
  if (rarity === 'uncommon') return 'Incomum';
  return 'Comum';
}

function RewardIcon({ item }: { item: LevelRewardItem }) {
  if (item.type === 'xp') return <Zap size={18} aria-hidden />;
  if (item.type === 'leaves') return <GameLeafIcon size={20} aria-hidden />;
  if (item.type === 'golden_leaves') return <GoldenLeafIcon size={20} aria-hidden />;
  if (item.type === 'frozen_streak') return <Snowflake size={18} aria-hidden />;
  return <Sparkles size={18} aria-hidden />;
}

function GiftLottieIcon({ size = 28, ready = false }: { size?: number; ready?: boolean }) {
  const data = useLottieAsset(GIFT_LOTTIE_URL, true);
  return (
    <span
      className={['level-path-gift-lottie', ready ? 'is-ready' : ''].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {data ? <LottieView data={data} loop={ready} speed={ready ? 1 : 0.85} contain /> : <Gift size={size * 0.55} />}
    </span>
  );
}

function GiftCluster({
  lane,
  mega,
  level,
  claimable,
}: {
  lane: 'free' | 'premium';
  mega: boolean;
  level: number;
  claimable: boolean;
}) {
  const normalGifts = levelPathNormalGiftRollCount(level, lane);
  const count = mega ? normalGifts : Math.max(normalGifts, 1);
  return (
    <div
      className={[
        'level-path-gifts',
        lane === 'premium' ? 'level-path-gifts--pass' : '',
        mega ? 'level-path-gifts--mega' : '',
        claimable ? 'is-ready' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden
    >
      {mega ? (
        <span className="level-path-gift level-path-gift--mega">
          <GiftLottieIcon size={32} ready={claimable} />
          <em>Mega</em>
        </span>
      ) : null}
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={[
            'level-path-gift',
            'level-path-gift--lottie',
            lane === 'premium' ? 'level-path-gift--pass' : '',
            mega ? 'level-path-gift--accent' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <GiftLottieIcon size={mega ? 22 : 28} ready={claimable} />
        </span>
      ))}
    </div>
  );
}

function LevelNode({
  node,
  busy,
  disabled,
  inClouds,
  onClaim,
  onPassLocked,
}: {
  node: LevelRewardTrackNode;
  busy: boolean;
  disabled: boolean;
  inClouds: boolean;
  onClaim: (level: number, origin: HTMLElement) => void;
  onPassLocked: () => void;
}) {
  const label = node.reward.items.map(rewardItemAriaLabel).join(', ');
  const side = node.level % 2 === 0 ? 'right' : 'left';
  const lane = node.reward.lane;
  const fogged = inClouds && !node.claimed && node.level > 0;
  const mega = isMegaPlantLevel(node.level);
  const economyItems = node.reward.items.filter(
    (item) => item.type === 'leaves' || item.type === 'golden_leaves' || item.type === 'frozen_streak' || item.type === 'xp',
  );
  const otherItems = node.reward.items.filter(
    (item) => item.type === 'cosmetic',
  );

  return (
    <article
      id={`level-path-node-${node.level}`}
      className={[
        'level-path-node',
        `level-path-node--${side}`,
        `level-path-node--${node.status}`,
        `level-path-node--${node.reward.checkpoint}`,
        `level-path-node--lane-${lane}`,
        fogged ? 'level-path-node--clouded' : '',
        node.lockedByPass ? 'level-path-node--pass-locked' : '',
        mega ? 'level-path-node--mega' : '',
        node.canClaim ? 'is-collectable' : '',
        node.claimed ? 'is-claimed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-level={node.level}
      data-lane={lane}
    >
      <div className="level-path-node__stem-dot" aria-hidden>
        {node.claimed ? (
          <Check size={17} />
        ) : node.canClaim ? (
          <Gift size={17} />
        ) : node.lockedByPass ? (
          <LockKeyhole size={15} />
        ) : (
          node.level
        )}
      </div>
      <button
        type="button"
        className="level-path-node__card"
        disabled={disabled || (!node.canClaim && !node.lockedByPass)}
        aria-disabled={(!node.canClaim && !node.lockedByPass) || disabled}
        onClick={(event) => {
          if (node.lockedByPass && !disabled) {
            onPassLocked();
            return;
          }
          if (node.canClaim && !disabled) onClaim(node.level, event.currentTarget);
        }}
        aria-label={
          fogged
            ? `Nível ${node.level}. Ainda envolvido pelas nuvens.`
            : `Nível ${node.level}. ${lane === 'premium' ? 'Level Pass. ' : 'Grátis. '}${
                mega ? 'Mega Plant. ' : ''
              }${
                node.canClaim
                  ? `Recompensa disponível: ${label}. Coletar.`
                  : node.claimed
                    ? `Recompensa coletada: ${label}.`
                    : node.lockedByPass
                      ? 'Recompensa do Level Pass. Toque para conhecer o pass.'
                      : label
                        ? `Recompensa futura: ${label}.`
                        : 'Recompensa futura.'
              }`
        }
      >
        {node.claimed ? (
          <span className="level-path-node__collected-mark" aria-hidden>
            COLETADA
          </span>
        ) : null}
        <span className="level-path-node__top">
          <span className="level-path-node__lane" data-lane={lane}>
            {lane === 'premium' ? (
              <>
                <Crown size={11} aria-hidden /> Pass
              </>
            ) : (
              <>
                <Sprout size={11} aria-hidden /> Grátis
              </>
            )}
          </span>
          {mega ? <span className="level-path-node__mega-badge">Mega Plant</span> : null}
        </span>
        <span className="level-path-node__level">
          Nível {node.level}
          {node.isCurrent && <small>Você está aqui</small>}
        </span>
        {!fogged ? (
          <span className="level-path-node__loot-row">
            <GiftCluster
              lane={lane}
              mega={mega}
              level={node.level}
              claimable={node.canClaim && !node.claimed}
            />
            {economyItems.map((item, index) => (
              <span
                key={`${item.type}-${index}`}
                className={`level-path-node__loot level-path-node__loot--${item.type}`}
                title={rewardItemAriaLabel(item)}
              >
                <RewardIcon item={item} />
                <em>{rewardItemLabel(item)}</em>
              </span>
            ))}
            {otherItems.map((item, index) => (
              <span
                key={`cosmetic-${'cosmeticId' in item ? item.cosmeticId : index}`}
                className="level-path-node__loot level-path-node__loot--cosmetic"
                title={rewardItemAriaLabel(item)}
              >
                <RewardIcon item={item} />
              </span>
            ))}
          </span>
        ) : null}
        {fogged && (
          <span className="level-path-node__fog-hint">
            <LockKeyhole size={12} aria-hidden /> Nas nuvens
          </span>
        )}
        {!node.claimed && <span className="level-path-node__status">
          {busy ? (
            'Coletando…'
          ) : node.canClaim ? (
            'Coletar agora'
          ) : node.claimed ? (
            'Coletada'
          ) : node.lockedByPass ? (
            <span className="level-path-node__locked">
              <LockKeyhole size={12} aria-hidden /> Desbloquear Pass
            </span>
          ) : (
            <span className="level-path-node__locked">
              <LockKeyhole size={12} aria-hidden /> Bloqueado
            </span>
          )}
        </span>}
      </button>
    </article>
  );
}

function rewardItemToFloating(
  item: LevelRewardItem,
): { amount: number; rewardType: FloatingRewardType } | null {
  if (item.type === 'xp' && item.amount > 0) return { amount: item.amount, rewardType: 'xp' };
  if (item.type === 'leaves' && item.amount > 0) return { amount: item.amount, rewardType: 'leaves' };
  if (item.type === 'golden_leaves' && item.amount > 0) {
    return { amount: item.amount, rewardType: 'golden' };
  }
  return null;
}

function giftRollToFloating(
  roll: LevelPathGiftRoll,
): { amount: number; rewardType: FloatingRewardType } | null {
  if ((roll.xp ?? 0) > 0 || roll.type === 'xp') {
    const amount = roll.xp ?? 0;
    return amount > 0 ? { amount, rewardType: 'xp' } : null;
  }
  if ((roll.leaves ?? 0) > 0 || roll.type === 'leaves') {
    const amount = roll.leaves ?? 0;
    return amount > 0 ? { amount, rewardType: 'leaves' } : null;
  }
  if ((roll.golden ?? 0) > 0 || roll.type === 'golden') {
    const amount = roll.golden ?? 0;
    return amount > 0 ? { amount, rewardType: 'golden' } : null;
  }
  return null;
}

function buildClaimFloatingItems(result: LevelRewardClaimResponse): FloatingRewardBurstItem[] {
  const dropItems: FloatingRewardBurstItem[] = [];

  for (const reward of result.rewards) {
    for (const drop of reward.megaPlant?.drops ?? []) {
      const numeric = rewardItemToFloating(drop.item);
      if (!numeric) continue;
      dropItems.push({
        key: `mega-${reward.level}-${drop.slot}`,
        amount: numeric.amount,
        rewardType: numeric.rewardType,
      });
    }
    (reward.giftRolls ?? []).forEach((roll, index) => {
      const numeric = giftRollToFloating(roll);
      if (!numeric) return;
      dropItems.push({
        key: `gift-${reward.level}-${index}`,
        amount: numeric.amount,
        rewardType: numeric.rewardType,
      });
    });
  }

  if (dropItems.length > 0) return dropItems;

  const { summary } = result;
  const items: FloatingRewardBurstItem[] = [];
  if ((summary.xp ?? 0) > 0) {
    items.push({ key: 'summary-xp', amount: summary.xp ?? 0, rewardType: 'xp' });
  }
  if (summary.leaves > 0) {
    items.push({ key: 'summary-leaves', amount: summary.leaves, rewardType: 'leaves' });
  }
  if (summary.goldenLeaves > 0) {
    items.push({ key: 'summary-golden', amount: summary.goldenLeaves, rewardType: 'golden' });
  }
  return items;
}

function ClaimSummary({
  result,
  reduceMotion,
  onClose,
}: {
  result: LevelRewardClaimResponse;
  reduceMotion: boolean;
  onClose: (origin?: HTMLElement) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const { summary } = result;
  const megaRewards = result.rewards.filter((reward) => reward.megaPlant?.resolved);
  const giftRolls = result.rewards.flatMap((reward) =>
    (reward.giftRolls ?? []).map((roll, index) => ({
      key: `${reward.level}-${index}`,
      level: reward.level,
      roll,
    })),
  );
  const floatingItems = useMemo(() => buildClaimFloatingItems(result), [result]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openingSoundPlayed = useRef(false);
  const multi = result.claimedLevels.length > 1;
  const confettiData = useLottieAsset(CONFETTI_URL, revealed && !reduceMotion);
  const openingData = useLottieAsset(OPENING_GIFT_LOTTIE_URL, !reduceMotion);

  useEffect(() => {
    if (revealed) {
      closeRef.current?.focus();
      return undefined;
    }
    const timer = window.setTimeout(() => setRevealed(true), reduceMotion ? REDUCED_OPENING_MS : OPENING_SAFETY_MS);
    return () => window.clearTimeout(timer);
  }, [reduceMotion, revealed]);

  useEffect(() => {
    if (revealed || reduceMotion || openingData) return undefined;
    const timer = window.setTimeout(() => setRevealed(true), OPENING_ASSET_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [openingData, reduceMotion, revealed]);

  useEffect(() => {
    if (revealed) return undefined;
    if (!openingSoundPlayed.current) {
      openingSoundPlayed.current = true;
      playGiftOpeningSound(playSuccess);
      void successHaptic();
    }
    return () => stopGiftOpeningSound(90);
  }, [revealed]);

  return (
    <Modal
      open
      onClose={() => onClose(closeRef.current ?? undefined)}
      disableDismiss={!revealed}
      variant="bare"
      overlayClassName="level-claim-overlay"
      panelClassName="level-claim-shell"
      labelledBy="level-claim-title"
      autoFocus={false}
    >
      {revealed && !reduceMotion && confettiData ? (
        <div className="level-claim-confetti" aria-hidden>
          <LottieView data={confettiData} loop={false} contain />
        </div>
      ) : null}
      <motion.div
        className={`level-claim-card${megaRewards.length > 0 ? ' level-claim-card--mega' : ''}${!revealed ? ' level-claim-card--opening' : ''}`}
        initial={reduceMotion ? false : { y: 24, scale: 0.94 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      >
        {revealed ? <FloatingRewardBurst items={floatingItems} reduceMotion={reduceMotion} /> : null}
        {!revealed ? (
          <>
            <p className="level-claim-card__eyebrow">Caminho da Evolução</p>
            <h2 id="level-claim-title">{megaRewards.length > 0 ? 'Mega Plant' : 'Seu presente'}</h2>
            <div className="level-claim-opening" aria-hidden>
              {openingData && !reduceMotion ? (
                <LottieView data={openingData} loop={false} contain onComplete={() => setRevealed(true)} />
              ) : reduceMotion ? <Gift size={92} /> : <GiftLottieIcon size={160} ready />}
            </div>
            <p className="level-claim-opening__status" role="status">Abrindo seu presente…</p>
          </>
        ) : (
          <>
        <span className="level-claim-card__burst" aria-hidden>
          {megaRewards.length > 0 ? <Gift /> : <Sparkles />}
        </span>
        <p className="level-claim-card__eyebrow">Caminho da Evolução</p>
        <h2 id="level-claim-title">
          {multi
            ? `${result.claimedLevels.length} recompensas coletadas`
            : megaRewards.length > 0
              ? 'Mega Plant aberto!'
              : 'Presente aberto!'}
        </h2>
        {megaRewards.length > 0 ? (
          <div className="level-claim-card__mega-packs" aria-label="Drops recebidos no Mega Plant">
            {megaRewards.map((reward) => (
              <section key={reward.level} className="level-claim-card__mega-pack">
                <strong>Mega Plant · Nível {reward.level}</strong>
                <div>
                  {reward.megaPlant?.drops.map((drop) => (
                    <span key={`${reward.level}-${drop.slot}`} data-rarity={drop.rarity}>
                      <RewardIcon item={drop.item} />
                      <b>{rewardItemAriaLabel(drop.item)}</b>
                      <small>{megaRarityLabel(drop.rarity)}</small>
                    </span>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : null}
        {giftRolls.length > 0 ? (
          <div className="level-claim-card__mega-packs" aria-label="Presentes aleatórios">
            <section className="level-claim-card__mega-pack">
              <strong>Presentes abertos</strong>
              <div>
                {giftRolls.map(({ key, roll }) => {
                  const item = giftRollToDisplayItem(roll);
                  return (
                    <span key={key}>
                      {item ? <RewardIcon item={item} /> : <Gift size={18} aria-hidden />}
                      <b>{item ? rewardItemAriaLabel(item) : 'Presente'}</b>
                    </span>
                  );
                })}
              </div>
            </section>
          </div>
        ) : null}
        <div className="level-claim-card__rewards">
                          {(summary.xp ?? 0) > 0 && (
            <p>
              <Zap size={23} /> +{summary.xp} XP
            </p>
          )}
          {summary.leaves > 0 && (
            <p>
              <GameLeafIcon size={25} /> +{summary.leaves} Folhas
            </p>
          )}
          {summary.goldenLeaves > 0 && (
            <p>
              <GoldenLeafIcon size={25} /> +{summary.goldenLeaves} Folhas douradas
            </p>
          )}
          {summary.frozenStreak > 0 && (
            <p>
              <Snowflake size={23} /> +{summary.frozenStreak} Frozen Streak
            </p>
          )}
        </div>
        {summary.cosmeticIds.length > 0 && (
          <div className="level-claim-card__new-items">
            <strong>Novos itens</strong>
            {summary.cosmeticIds.map((id) => (
              <span key={id}>Novo · {COSMETIC_BY_ID[id]?.nome ?? id}</span>
            ))}
          </div>
        )}
        <button ref={closeRef} type="button" onClick={(event) => onClose(event.currentTarget)}>
          Continuar
        </button>
          </>
        )}
      </motion.div>
    </Modal>
  );
}

function LevelPassModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="level-pass-modal" role="dialog" aria-modal="true" aria-labelledby="level-pass-modal-title">
      <button type="button" className="level-pass-modal__backdrop" aria-label="Fechar" onClick={onClose} />
      <div className="level-pass-modal__card">
        <span className="level-pass-modal__orb" aria-hidden>
          <Crown size={26} />
        </span>
        <p className="level-pass-modal__eyebrow">Evolyn · Level Pass</p>
        <h2 id="level-pass-modal-title">Desbloqueie a trilha Pass</h2>
        <ul className="level-pass-modal__perks">
          <li>Recompensas nos níveis pares</li>
          <li>Mais Folhas e Folhas douradas</li>
          <li>3 presentes por marco Pass · Mega Plant a cada 5</li>
        </ul>
        <p className="level-pass-modal__note">
          Compra ainda não está disponível neste ambiente. Quando liberarmos, você ativa o Pass por aqui.
        </p>
        <button type="button" className="level-pass-modal__primary" onClick={onClose}>
          Entendi
        </button>
      </div>
    </div>
  );
}

export function LevelPathPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = Boolean(useReducedMotion());
  const { refresh } = useApp();
  const [track, setTrack] = useState<LevelRewardTrackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyLevel, setBusyLevel] = useState<number | 'all' | null>(null);
  const [summary, setSummary] = useState<LevelRewardClaimResponse | null>(null);
  const [returnHint, setReturnHint] = useState<{ visible: boolean; direction: 'up' | 'down' }>({
    visible: false,
    direction: 'up',
  });
  const [passModal, setPassModal] = useState(false);
  const currentNodeRef = useRef<HTMLElement | null>(null);
  const didInitialScrollRef = useRef(false);
  const settledSummaryRef = useRef<LevelRewardClaimResponse | null>(null);

  const openPassUpsell = useCallback(() => {
    setPassModal(true);
  }, []);

  const closeSummary = useCallback((origin?: HTMLElement) => {
    if (!summary || settledSummaryRef.current === summary) return;
    settledSummaryRef.current = summary;
    setSummary(null);
    if (!reduceMotion) {
      emitLeafFlight(summary.summary.leaves, 'leaf', origin);
      emitLeafFlight(summary.summary.goldenLeaves, 'golden', origin);
    }
  }, [reduceMotion, summary]);

  const updateReturnHint = useCallback(() => {
    const node = currentNodeRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const edge = 112;
    const inView = rect.top >= edge && rect.bottom <= window.innerHeight - edge;
    if (inView) {
      setReturnHint({ visible: false, direction: 'up' });
      return;
    }
    setReturnHint({ visible: true, direction: rect.top < edge ? 'up' : 'down' });
  }, []);

  const loadTrack = useCallback(async () => {
    try {
      setTrack(await getLevelRewardTrack());
    } catch {
      showGameToast('Não foi possível carregar o Caminho de Evolução.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrack();
  }, [loadTrack]);

  useEffect(() => {
    if (!track || didInitialScrollRef.current) return;
    didInitialScrollRef.current = true;
    const state = location.state as LocationState | null;
    const targetLevel = state?.fromLevelUp && state.focusLevel ? state.focusLevel : track.currentLevel;
    const target = document.getElementById(`level-path-node-${targetLevel}`);
    currentNodeRef.current = target;
    window.setTimeout(() => {
      target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      updateReturnHint();
    }, 80);
    if (state?.fromLevelUp) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate, reduceMotion, track, updateReturnHint]);

  useEffect(() => {
    if (!track) return;
    currentNodeRef.current = document.getElementById(`level-path-node-${track.currentLevel}`);
    updateReturnHint();
    window.addEventListener('scroll', updateReturnHint, { passive: true });
    window.addEventListener('resize', updateReturnHint);
    return () => {
      window.removeEventListener('scroll', updateReturnHint);
      window.removeEventListener('resize', updateReturnHint);
    };
  }, [track, updateReturnHint]);

  useEffect(() => {
    if (!track) return undefined;
    const nodes = document.querySelectorAll<HTMLElement>('.level-path-node');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle('level-path-node--visible', entry.isIntersecting);
        }
      },
      { rootMargin: '180px 0px' },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [track]);

  const claim = async (level: number) => {
    setBusyLevel(level);
    try {
      const result = await claimLevelReward(level);
      if (!result.alreadyClaimed) {
        setSummary(result);
      }
      await Promise.all([loadTrack(), refresh()]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      showGameToast(
        /Level Pass/i.test(message)
          ? 'Essa recompensa faz parte do Level Pass.'
          : 'Não foi possível coletar essa recompensa.',
        { variant: 'error' },
      );
    } finally {
      setBusyLevel(null);
    }
  };

  const claimAll = async () => {
    setBusyLevel('all');
    try {
      const result = await claimAllLevelRewards();
      if (!result.alreadyClaimed) {
        setSummary(result);
      }
      await Promise.all([loadTrack(), refresh()]);
    } catch {
      showGameToast('Não foi possível coletar as recompensas.', { variant: 'error' });
    } finally {
      setBusyLevel(null);
    }
  };

  const nextReward = useMemo(
    () => track?.nodes.find((node) => node.level > (track?.currentLevel ?? 0)),
    [track],
  );

  const cloudTier = useMemo(() => {
    if (!track) return 1;
    const ahead = track.nodes.filter((node) => node.level > track.currentLevel).length;
    return Math.min(4, 1 + Math.floor(ahead / 6));
  }, [track]);

  if (loading) return <PageLoader />;
  if (!track) {
    return (
      <div className="level-path-error">
        <p>O caminho não pôde ser carregado.</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadTrack();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="level-path-page">
      <GamePageHeader
        eyebrow="Sua jornada"
        title="Caminho da Evolução"
        onBack={() => navigate(-1)}
        backIcon="x"
        backAlign="right"
        backAriaLabel="Fechar Caminho da Evolução"
      />
      <section className="level-path-hero">
        <div className="level-path-hero__glow" aria-hidden />
        <div className="level-path-hero__row">
          <div className="level-path-hero__level">
            <span>Nível atual</span>
            <strong>{track.currentLevel}</strong>
          </div>
          <div className="level-path-hero__meta">
            <p>
              {track.isMaxLevel
                ? `Nível ${MAX_ACCOUNT_LEVEL} · Máximo alcançado`
                : nextReward
                  ? `Próximo marco · Nível ${nextReward.level}`
                  : 'Seu próximo marco está logo adiante.'}
            </p>
            <div className="level-path-hero__lanes" aria-label="Legendas da trilha">
              <span className="level-path-hero__chip is-free">
                <Sprout size={12} aria-hidden /> Grátis
              </span>
              <span className="level-path-hero__chip is-pass">
                <Crown size={12} aria-hidden /> Pass
              </span>
              <span className="level-path-hero__chip is-mega">
                <Gift size={12} aria-hidden /> Mega Plant
              </span>
            </div>
          </div>
        </div>
        {track.unclaimedCount > 0 && (
          <button
            type="button"
            className="level-path-hero__claim"
            onClick={() => void claimAll()}
            disabled={busyLevel !== null || summary !== null}
          >
            <Gift size={18} />
            {busyLevel === 'all' ? 'Coletando…' : `Coletar disponíveis · ${track.unclaimedCount}`}
          </button>
        )}
        {!track.hasLevelPass && (
          <button type="button" className="level-path-hero__pass-link" onClick={openPassUpsell}>
            <Crown size={14} aria-hidden /> Conhecer Level Pass
          </button>
        )}
      </section>

      <section
        className="level-path-track level-path-track--upward"
        aria-label="Trilha de recompensas por nível"
        data-cloud-tier={cloudTier}
        style={{ '--level-path-cloud-tier': cloudTier } as CSSProperties}
      >
        <div className="level-path-track__sky" aria-hidden />
        <div className="level-path-track__clouds" aria-hidden>
          <span className="level-path-cloud level-path-cloud--a" />
          <span className="level-path-cloud level-path-cloud--b" />
          <span className="level-path-cloud level-path-cloud--c" />
          <span className="level-path-cloud level-path-cloud--d" />
          <span className="level-path-cloud level-path-cloud--e" />
          <span className="level-path-cloud level-path-cloud--f" />
          <span className="level-path-cloud level-path-cloud--g" />
          <span className="level-path-cloud level-path-cloud--h" />
        </div>
        <div className="level-path-track__stem" aria-hidden />
        <div className="level-path-track__nodes">
          {track.nodes.map((node) => {
            const inClouds =
              track.cloudFromLevel != null &&
              node.level >= track.cloudFromLevel &&
              node.level > track.currentLevel;
            return (
              <LevelNode
                key={node.level}
                node={node}
                busy={busyLevel === node.level}
                disabled={busyLevel !== null || summary !== null}
                inClouds={inClouds}
                onClaim={(level) => void claim(level)}
                onPassLocked={openPassUpsell}
              />
            );
          })}
        </div>
        <div className="level-path-track__base" aria-hidden>
          <img
            className="level-path-track__footer-art"
            src="/media/level-path/track-footer.png"
            alt=""
            draggable={false}
          />
        </div>
      </section>

      {returnHint.visible && (
        <button
          type="button"
          className={[
            'level-path-return',
            returnHint.direction === 'down' ? 'level-path-return--down' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() =>
            currentNodeRef.current?.scrollIntoView({
              behavior: reduceMotion ? 'auto' : 'smooth',
              block: 'center',
            })
          }
        >
          {returnHint.direction === 'down' ? (
            <ChevronDown size={17} aria-hidden />
          ) : (
            <ChevronUp size={17} aria-hidden />
          )}
          Voltar ao meu nível
        </button>
      )}
      <AnimatePresence>
        {summary && (
          <ClaimSummary
            result={summary}
            reduceMotion={reduceMotion}
            onClose={closeSummary}
          />
        )}
      </AnimatePresence>
      <LevelPassModal open={passModal} onClose={() => setPassModal(false)} />
    </div>
  );
}

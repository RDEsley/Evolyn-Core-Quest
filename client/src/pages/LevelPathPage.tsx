import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gift,
  MapPin,
  Play,
  Snowflake,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { COSMETIC_BY_ID } from '@shared/cosmetics';
import type {
  LevelPathGiftRoll,
  LevelRewardClaimResponse,
  LevelRewardItem,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import { MAX_ACCOUNT_LEVEL } from '@shared/types/xp-level';
import {
  FloatingRewardBurst,
  type FloatingRewardBurstItem,
  type FloatingRewardType,
} from '@/components/effects/FloatingRewardAmount';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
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

import { EvolutionMap } from '@/features/level-path/EvolutionMap';
import { EvolutionLandscape, RewardChest } from '@/features/level-path/EvolutionLandscape';
import { EvolutionRewardDetail, RewardIcon } from '@/features/level-path/EvolutionRewardDetail';
import {
  isRewardConcealed,
  LEVELS_PER_REGION,
  regionAppearance,
  regionForLevel,
  rewardItemAriaLabel,
} from '@/features/level-path/evolution-map';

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

function giftRollToDisplayItem(roll: LevelPathGiftRoll): LevelRewardItem | null {
  if ((roll.xp ?? 0) > 0 || roll.type === 'xp') return { type: 'xp', amount: roll.xp ?? 0 };
  if ((roll.leaves ?? 0) > 0 || roll.type === 'leaves')
    return { type: 'leaves', amount: roll.leaves ?? 0 };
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

function GiftLottieIcon({ size = 28, ready = false }: { size?: number; ready?: boolean }) {
  const data = useLottieAsset(GIFT_LOTTIE_URL, true);
  return (
    <span
      className={['level-path-gift-lottie', ready ? 'is-ready' : ''].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {data ? (
        <LottieView data={data} loop={ready} speed={ready ? 1 : 0.85} contain />
      ) : (
        <Gift size={size * 0.55} />
      )}
    </span>
  );
}

function rewardItemToFloating(
  item: LevelRewardItem,
): { amount: number; rewardType: FloatingRewardType } | null {
  if (item.type === 'xp' && item.amount > 0) return { amount: item.amount, rewardType: 'xp' };
  if (item.type === 'leaves' && item.amount > 0)
    return { amount: item.amount, rewardType: 'leaves' };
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
    const timer = window.setTimeout(
      () => setRevealed(true),
      reduceMotion ? REDUCED_OPENING_MS : OPENING_SAFETY_MS,
    );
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
        {revealed ? (
          <FloatingRewardBurst items={floatingItems} reduceMotion={reduceMotion} />
        ) : null}
        {!revealed ? (
          <>
            <p className="level-claim-card__eyebrow">Caminho da Evolução</p>
            <h2 id="level-claim-title">{megaRewards.length > 0 ? 'Mega Plant' : 'Seu presente'}</h2>
            <div className="level-claim-opening" aria-hidden>
              {openingData && !reduceMotion ? (
                <LottieView
                  data={openingData}
                  loop={false}
                  contain
                  onComplete={() => setRevealed(true)}
                />
              ) : reduceMotion ? (
                <Gift size={92} />
              ) : (
                <GiftLottieIcon size={160} ready />
              )}
            </div>
            <p className="level-claim-opening__status" role="status">
              Abrindo seu presente…
            </p>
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
              <div
                className="level-claim-card__mega-packs"
                aria-label="Drops recebidos no Mega Plant"
              >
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

function RewardAdModal({ level, onClose }: { level: number | null; onClose: () => void }) {
  return (
    <Modal
      open={level !== null}
      onClose={onClose}
      variant="bare"
      overlayClassName="level-ad-modal"
      panelClassName="level-ad-modal__card"
      labelledBy="level-ad-modal-title"
      describedBy="level-ad-modal-note"
    >
      <span className="level-ad-modal__orb" aria-hidden>
        <Play size={26} />
      </span>
      <p className="level-ad-modal__eyebrow">Caminho da Evolução · Nível {level}</p>
      <h2 id="level-ad-modal-title">Anúncios indisponíveis</h2>
      <p id="level-ad-modal-note" className="level-ad-modal__note">
        Esta recompensa será liberada após assistir a um anúncio. Ainda não há vídeos disponíveis no
        Evolyn.
      </p>
      <button type="button" className="level-ad-modal__primary" onClick={onClose}>
        Entendi
      </button>
    </Modal>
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
  const [region, setRegion] = useState<number | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [focusLevel, setFocusLevel] = useState<number | null>(null);
  const [adLevel, setAdLevel] = useState<number | null>(null);
  const claimPending = useRef(false);
  const settledSummary = useRef<LevelRewardClaimResponse | null>(null);
  const handledLocation = useRef<string | null>(null);

  const loadTrack = useCallback(async () => {
    try {
      setTrack(await getLevelRewardTrack());
    } catch {
      showGameToast('Não foi possível carregar o Caminho da Evolução.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrack();
  }, [loadTrack]);

  const maxRegion = regionForLevel(track?.nodes.at(-1)?.level ?? 1);
  const activeRegion = Math.min(region ?? regionForLevel(track?.currentLevel ?? 1), maxRegion);
  const selectedNode = track?.nodes.find((node) => node.level === selectedLevel);

  useEffect(() => {
    if (!track || handledLocation.current === location.key) return;
    handledLocation.current = location.key;
    const state = location.state as LocationState | null;
    if (!state?.focusLevel) return;
    const target = Math.max(
      1,
      Math.min(state.focusLevel, track.nodes.at(-1)?.level ?? track.currentLevel),
    );
    setRegion(regionForLevel(target));
    setFocusLevel(target);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate, track]);

  useEffect(() => {
    if (focusLevel === null) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(`level-path-node-${focusLevel}`);
      target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      target?.querySelector('button')?.focus({ preventScroll: true });
      setFocusLevel(null);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [activeRegion, focusLevel, reduceMotion]);

  const closeSummary = useCallback(
    (origin?: HTMLElement) => {
      if (!summary || settledSummary.current === summary) return;
      settledSummary.current = summary;
      setSummary(null);
      if (!reduceMotion) {
        emitLeafFlight(summary.summary.leaves, 'leaf', origin);
        emitLeafFlight(summary.summary.goldenLeaves, 'golden', origin);
      }
    },
    [reduceMotion, summary],
  );

  const collect = async (level: number | 'all') => {
    if (claimPending.current || summary) return;
    claimPending.current = true;
    setBusyLevel(level);
    try {
      const result = level === 'all' ? await claimAllLevelRewards() : await claimLevelReward(level);
      setSelectedLevel(null);
      if (!result.alreadyClaimed) setSummary(result);
      await Promise.all([loadTrack(), refresh()]);
    } catch {
      showGameToast('Não foi possível coletar a recompensa. Tente novamente.', {
        variant: 'error',
      });
    } finally {
      claimPending.current = false;
      setBusyLevel(null);
    }
  };

  const jumpToCurrent = () => {
    if (!track) return;
    setRegion(regionForLevel(track.currentLevel));
    setFocusLevel(track.currentLevel);
  };

  if (loading) return <PageLoader />;
  if (!track)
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

  const appearance = regionAppearance(activeRegion);
  const startLevel = activeRegion * LEVELS_PER_REGION + 1;
  const endLevel = Math.min(
    startLevel + LEVELS_PER_REGION - 1,
    track.nodes.at(-1)?.level ?? startLevel,
  );
  const nextMegaLevel = Math.min(MAX_ACCOUNT_LEVEL, Math.ceil((track.currentLevel + 1) / 5) * 5);
  const nextMega = track.nodes.find((node) => node.level === nextMegaLevel);
  const collected = track.nodes.filter((node) => node.claimed).length;
  const chapterCollected = track.nodes.filter(
    (node) => node.claimed && regionForLevel(node.level) === activeRegion,
  ).length;
  const disabled = busyLevel !== null || summary !== null;

  return (
    <div className="evolution-page">
      <header className="evolution-page__header">
        <button
          type="button"
          className="evolution-icon-button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
        >
          <ArrowLeft size={22} />
        </button>
        <div>
          <span>SUA AVENTURA</span>
          <h1>Caminho da evolução</h1>
        </div>
        <Compass className="evolution-page__compass" size={30} aria-hidden />
      </header>

      <div className="evolution-page__layout">
        <aside className="evolution-dashboard" aria-label="Sua evolução">
          <section className="evolution-hero">
            <div className="evolution-hero__copy">
              <span className="evolution-eyebrow">
                <Sparkles size={13} aria-hidden /> CADA PASSO É UMA CONQUISTA
              </span>
              <h2>
                Uma jornada.
                <br />
                <em>Infinitas descobertas.</em>
              </h2>
              <p>Crie hábitos, ganhe XP e encontre tesouros pelo caminho.</p>
            </div>
            <EvolutionLandscape />
            <div className="evolution-hero__stats">
              <span className="evolution-hero__level">
                <small>SEU NÍVEL</small>
                <strong>{track.currentLevel}</strong>
              </span>
              <span>
                <strong>
                  {track.isMaxLevel ? 'Você chegou ao topo!' : 'Sua aventura está crescendo'}
                </strong>
                <small>
                  {collected} marco{collected === 1 ? '' : 's'} coletado{collected === 1 ? '' : 's'}
                </small>
              </span>
              <Star size={24} aria-hidden />
            </div>
          </section>

          <section className="evolution-treasure" aria-label="Próximo marco especial">
            <RewardChest mega className="evolution-treasure__chest" />
            <div>
              <span>{track.isMaxLevel ? 'JORNADA COMPLETA' : 'PRÓXIMO GRANDE TESOURO'}</span>
              <h3>
                {track.isMaxLevel
                  ? 'Nível máximo alcançado'
                  : `Mega Plant · Nível ${nextMegaLevel}`}
              </h3>
              <p>
                {track.isMaxLevel
                  ? 'Celebre tudo o que conquistou.'
                  : 'Um baú especial cheio de surpresas.'}
              </p>
            </div>
            {nextMega && !isRewardConcealed(nextMega, track) && !track.isMaxLevel ? (
              <button
                type="button"
                className="evolution-treasure__preview"
                aria-label={`Ver Mega Plant do nível ${nextMegaLevel}`}
                disabled={disabled}
                onClick={() => setSelectedLevel(nextMegaLevel)}
              >
                <ChevronRight size={22} />
              </button>
            ) : null}
          </section>

          <div className={`evolution-collection${track.unclaimedCount > 0 ? ' has-rewards' : ''}`}>
            <span className="evolution-collection__icon">
              <Gift size={23} aria-hidden />
            </span>
            <div>
              <strong>
                {track.unclaimedCount > 0
                  ? `${track.unclaimedCount} recompensa${track.unclaimedCount > 1 ? 's' : ''} esperando`
                  : 'Cada conquista conta'}
              </strong>
              <p>
                {track.unclaimedCount > 0
                  ? 'Seus tesouros já podem ser abertos.'
                  : 'Continue ganhando XP para abrir novos baús.'}
              </p>
            </div>
            {track.unclaimedCount > 0 ? (
              <button
                type="button"
                className="evolution-button"
                onClick={() => void collect('all')}
                disabled={disabled}
              >
                {busyLevel === 'all' ? 'Coletando…' : 'Coletar disponíveis'}
                <Sparkles size={17} aria-hidden />
              </button>
            ) : null}
          </div>
          <div className="evolution-guide">
            <span>
              <i className="is-ready" /> Disponível
            </span>
            <span>
              <i className="is-claimed" /> Coletado
            </span>
            <span>
              <Play size={12} aria-hidden /> Bônus por anúncio
            </span>
          </div>
        </aside>

        <div className="evolution-journey">
          <nav className="evolution-region-nav" aria-label="Navegar pelos trechos">
            <div className="evolution-region-nav__top">
              <span>CAPÍTULO {String(activeRegion + 1).padStart(2, '0')}</span>
              <button type="button" onClick={jumpToCurrent} className="evolution-current-button">
                <MapPin size={14} aria-hidden /> Meu nível
              </button>
            </div>
            <div className="evolution-region-nav__controls">
              <button
                type="button"
                className="evolution-icon-button"
                disabled={activeRegion === 0 || disabled}
                onClick={() => {
                  setRegion(activeRegion - 1);
                  setFocusLevel(null);
                }}
                aria-label="Trecho anterior"
              >
                <ChevronLeft size={21} />
              </button>
              <div className="evolution-region-nav__select">
                <label className="sr-only" htmlFor="evolution-region">
                  Escolher trecho
                </label>
                <select
                  id="evolution-region"
                  value={activeRegion}
                  disabled={disabled}
                  onChange={(event) => {
                    setRegion(Number(event.target.value));
                    setFocusLevel(null);
                  }}
                >
                  {Array.from({ length: maxRegion + 1 }, (_, index) => (
                    <option key={index} value={index}>
                      {String(index + 1).padStart(2, '0')} · {regionAppearance(index).name}
                    </option>
                  ))}
                </select>
                <h2>
                  {appearance.name}
                  <ChevronDown size={13} aria-hidden />
                </h2>
                <span>
                  Níveis {startLevel}–{endLevel} <b>·</b> {chapterCollected} coletados
                </span>
              </div>
              <button
                type="button"
                className="evolution-icon-button"
                disabled={activeRegion >= maxRegion || disabled}
                onClick={() => {
                  setRegion(activeRegion + 1);
                  setFocusLevel(null);
                }}
                aria-label="Próximo trecho"
              >
                <ChevronRight size={21} />
              </button>
            </div>
            <p className="evolution-region-nav__description">{appearance.description}</p>
          </nav>
          <EvolutionMap
            track={track}
            region={activeRegion}
            selectedLevel={selectedLevel}
            disabled={disabled}
            onSelect={setSelectedLevel}
          />
        </div>
      </div>

      {selectedNode ? (
        <EvolutionRewardDetail
          node={selectedNode}
          concealed={isRewardConcealed(selectedNode, track)}
          busy={busyLevel !== null}
          onClose={() => setSelectedLevel(null)}
          onClaim={() => void collect(selectedNode.level)}
          onAd={() => {
            setSelectedLevel(null);
            setAdLevel(selectedNode.level);
          }}
        />
      ) : null}
      <AnimatePresence>
        {summary ? (
          <ClaimSummary result={summary} reduceMotion={reduceMotion} onClose={closeSummary} />
        ) : null}
      </AnimatePresence>
      <RewardAdModal level={adLevel} onClose={() => setAdLevel(null)} />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronUp, Crown, Gift, LockKeyhole, Snowflake, Sparkles, Sprout } from 'lucide-react';
import { COSMETIC_BY_ID } from '@shared/cosmetics';
import type {
  LevelRewardClaimResponse,
  LevelRewardItem,
  LevelRewardTrackNode,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import { MAX_ACCOUNT_LEVEL } from '@shared/types/xp-level';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { LottieView } from '@/components/ui/LottieView';
import { PageLoader } from '@/components/ui/PageLoader';
import { useApp } from '@/hooks/useApp';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import {
  claimAllLevelRewards,
  claimLevelReward,
  getLevelRewardTrack,
} from '@/lib/api/level-rewards';
import { showGameToast } from '@/lib/game-toast';

const CONFETTI_URL = '/assets/Confetti.json';

interface LocationState {
  focusLevel?: number;
  fromLevelUp?: boolean;
}

function rewardItemLabel(item: LevelRewardItem): string {
  if (item.type === 'leaves') return `${item.amount} Folhas`;
  if (item.type === 'golden_leaves') {
    return `${item.amount} Folha${item.amount === 1 ? '' : 's'} dourada${item.amount === 1 ? '' : 's'}`;
  }
  if (item.type === 'frozen_streak') return `${item.amount} Frozen Streak`;
  return COSMETIC_BY_ID[item.cosmeticId]?.nome ?? 'Cosmético exclusivo';
}

function RewardIcon({ item }: { item: LevelRewardItem }) {
  if (item.type === 'leaves') return <GameLeafIcon size={24} aria-hidden />;
  if (item.type === 'golden_leaves') return <GoldenLeafIcon size={24} aria-hidden />;
  if (item.type === 'frozen_streak') return <Snowflake size={21} aria-hidden />;
  return <Sparkles size={21} aria-hidden />;
}

function LevelNode({
  node,
  busy,
  disabled,
  inClouds,
  onClaim,
}: {
  node: LevelRewardTrackNode;
  busy: boolean;
  disabled: boolean;
  inClouds: boolean;
  onClaim: (level: number) => void;
}) {
  const label = node.reward.items.map(rewardItemLabel).join(', ');
  const side = node.level % 2 === 0 ? 'right' : 'left';
  const lane = node.reward.lane;
  const fogged = inClouds && !node.claimed && node.level > 0;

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
        disabled={disabled || !node.canClaim}
        aria-disabled={!node.canClaim || disabled}
        onClick={() => {
          if (node.canClaim && !disabled) onClaim(node.level);
        }}
        aria-label={
          fogged
            ? `Nível ${node.level}. Ainda envolvido pelas nuvens.`
            : `Nível ${node.level}. ${lane === 'premium' ? 'Level Pass. ' : 'Free. '}${
                node.canClaim
                  ? `Recompensa disponível: ${label}. Coletar.`
                  : node.claimed
                    ? `Recompensa coletada: ${label}.`
                    : node.lockedByPass
                      ? 'Recompensa do Level Pass bloqueada.'
                      : label
                        ? `Recompensa futura: ${label}.`
                        : 'Recompensa futura.'
              }`
        }
      >
        <span className="level-path-node__lane" data-lane={lane}>
          {lane === 'premium' ? (
            <>
              <Crown size={11} aria-hidden /> Level Pass
            </>
          ) : (
            <>
              <Sprout size={11} aria-hidden /> Free
            </>
          )}
        </span>
        <span className="level-path-node__level">
          Nível {node.level}
          {node.isCurrent && <small>Você está aqui</small>}
        </span>
        {!fogged && node.reward.items.length > 0 && (
          <span className="level-path-node__rewards">
            {node.reward.items.map((item, index) => (
              <span
                key={`${item.type}-${'cosmeticId' in item ? item.cosmeticId : index}`}
                className="level-path-node__reward"
              >
                <RewardIcon item={item} />
                <span>{rewardItemLabel(item)}</span>
              </span>
            ))}
          </span>
        )}
        {fogged && (
          <span className="level-path-node__fog-hint">
            <LockKeyhole size={12} aria-hidden /> Nas nuvens
          </span>
        )}
        <span className="level-path-node__status">
          {busy ? (
            'Coletando…'
          ) : node.canClaim ? (
            'Coletar'
          ) : node.claimed ? (
            'Coletada'
          ) : node.lockedByPass ? (
            <span className="level-path-node__locked">
              <LockKeyhole size={12} aria-hidden /> Level Pass
            </span>
          ) : (
            <span className="level-path-node__locked">
              <LockKeyhole size={12} aria-hidden /> Bloqueado
            </span>
          )}
        </span>
      </button>
    </article>
  );
}

function ClaimSummary({
  result,
  reduceMotion,
  onClose,
}: {
  result: LevelRewardClaimResponse;
  reduceMotion: boolean;
  onClose: () => void;
}) {
  const { summary } = result;
  const closeRef = useRef<HTMLButtonElement>(null);
  const multi = result.claimedLevels.length > 1;
  const confettiData = useLottieAsset(CONFETTI_URL, !reduceMotion);

  useEffect(() => {
    closeRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <motion.div
      className="level-claim-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-claim-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {!reduceMotion && confettiData ? (
        <div className="level-claim-confetti" aria-hidden>
          <LottieView data={confettiData} loop={false} contain />
        </div>
      ) : null}
      <motion.div
        className="level-claim-card"
        initial={reduceMotion ? false : { y: 24, scale: 0.94 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      >
        <span className="level-claim-card__burst" aria-hidden>
          <Sparkles />
        </span>
        <p className="level-claim-card__eyebrow">Caminho de Evolução</p>
        <h2 id="level-claim-title">
          {multi
            ? `${result.claimedLevels.length} recompensas coletadas`
            : 'Sua recompensa chegou'}
        </h2>
        <div className="level-claim-card__rewards">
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
        <button ref={closeRef} type="button" onClick={onClose}>
          Continuar
        </button>
      </motion.div>
    </motion.div>
  );
}

function LevelPassModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="level-pass-modal" role="dialog" aria-modal="true" aria-labelledby="level-pass-modal-title">
      <button type="button" className="level-pass-modal__backdrop" aria-label="Fechar" onClick={onClose} />
      <div className="level-pass-modal__card">
        <Crown size={28} aria-hidden />
        <h2 id="level-pass-modal-title">Level Pass</h2>
        <p>
          Desbloqueie as recompensas pares do caminho — Folhas douradas extras, Frozen Streak e marcos
          especiais. Pagamento ainda não está configurado neste ambiente.
        </p>
        <button type="button" onClick={onClose}>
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
  const [showReturn, setShowReturn] = useState(false);
  const [passModal, setPassModal] = useState(false);
  const currentNodeRef = useRef<HTMLElement | null>(null);
  const didInitialScrollRef = useRef(false);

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
    window.setTimeout(
      () => target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }),
      80,
    );
    if (state?.fromLevelUp) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate, reduceMotion, track]);

  useEffect(() => {
    const node = currentNodeRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setShowReturn(!entry?.isIntersecting), {
      rootMargin: '-120px 0px -120px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [track]);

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
      if (!result.alreadyClaimed) setSummary(result);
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
      if (!result.alreadyClaimed) setSummary(result);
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
      <GamePageHeader eyebrow="Sua jornada" title="Caminho de Evolução" onBack={() => navigate(-1)} />
      <section className="level-path-hero">
        <div>
          <span>Nível atual</span>
          <strong>{track.currentLevel}</strong>
        </div>
        <p>
          {track.isMaxLevel
            ? `Nível ${MAX_ACCOUNT_LEVEL} · Máximo`
            : nextReward
              ? `Próximo marco · Nível ${nextReward.level}`
              : 'Seu próximo marco está logo adiante.'}
        </p>
        {track.unclaimedCount > 0 && (
          <button type="button" onClick={() => void claimAll()} disabled={busyLevel !== null}>
            <Gift size={18} />
            {busyLevel === 'all' ? 'Coletando…' : `Coletar disponíveis · ${track.unclaimedCount}`}
          </button>
        )}
        {!track.hasLevelPass && track.unclaimedPremiumCount === 0 && (
          <small className="level-path-hero__pass-hint">
            Níveis pares pedem Level Pass após o progresso legado.
          </small>
        )}
      </section>

      <section className="level-path-track level-path-track--upward" aria-label="Trilha de recompensas por nível">
        <div className="level-path-track__sky" aria-hidden />
        <div className="level-path-track__clouds" aria-hidden>
          <span className="level-path-cloud level-path-cloud--a" />
          <span className="level-path-cloud level-path-cloud--b" />
          <span className="level-path-cloud level-path-cloud--c" />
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
                disabled={busyLevel !== null}
                inClouds={inClouds}
                onClaim={(level) => void claim(level)}
              />
            );
          })}
        </div>
        <div className="level-path-track__roots" aria-hidden />
      </section>

      <section className="level-path-premium-scaffold" aria-labelledby="level-path-premium-title">
        <div className="level-path-premium-scaffold__roots" aria-hidden />
        <h2 id="level-path-premium-title">
          {track.hasLevelPass ? 'Level Pass ativo' : 'Level Pass'}
        </h2>
        <p>
          {track.hasLevelPass
            ? 'Suas recompensas pares do caminho estão liberadas.'
            : 'Recompensas pares do caminho — Folhas douradas extras, Frozen Streak e marcos especiais.'}
        </p>
        {!track.hasLevelPass && (
          <>
            <button
              type="button"
              className="level-path-premium-scaffold__cta"
              onClick={() => setPassModal(true)}
            >
              Conhecer o Level Pass
            </button>
            <small>Pagamento ainda não configurado</small>
          </>
        )}
      </section>

      {showReturn && (
        <button
          type="button"
          className="level-path-return"
          onClick={() =>
            currentNodeRef.current?.scrollIntoView({
              behavior: reduceMotion ? 'auto' : 'smooth',
              block: 'center',
            })
          }
        >
          <ChevronUp size={17} /> Voltar ao meu nível
        </button>
      )}
      <AnimatePresence>
        {summary && (
          <ClaimSummary
            result={summary}
            reduceMotion={reduceMotion}
            onClose={() => setSummary(null)}
          />
        )}
      </AnimatePresence>
      <LevelPassModal open={passModal} onClose={() => setPassModal(false)} />
    </div>
  );
}

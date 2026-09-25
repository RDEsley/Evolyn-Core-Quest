import { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { XpBar } from '@/components/ui/XpBar';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useApp } from '@/hooks/useApp';
import { getDailyGiftStatus, type DailyGiftStatus } from '@/lib/api/daily-gift';
import { requestDailyGiftOpen } from '@/lib/daily-gift-ui';
import { DAILY_XP_META_TARGET_ATTR, META_ORB_LANDED_EVENT } from '@/lib/xp-orbs';
import { ACTIVITY_DAILY_XP_CAP } from '@shared/economy/activity-xp';
import { useMidnightRefresh } from '@/context/MidnightRefreshContext';
import {
  DAILY_XP_UPDATED_EVENT,
  type DailyXpUpdatedDetail,
} from '@/lib/daily-xp-events';
import {
  applyDailyXpUpdate,
  resetDailyXpForDay,
  resolveDailyXpValue,
  type DailyXpLiveState,
} from '@/lib/daily-xp-state';
import { resolveDailyGiftReadyState } from '@/lib/daily-gift-ready';
import { getTodaySaoPaulo } from '@/lib/timezone';

const GIFT_LOTTIE_URL = '/assets/Gift.json';

/**
 * Meta diária do pool de Atividades/Checks (100 XP) — Presente Diário.
 * Treinos e missões ficam fora deste teto.
 */
export function DailyXpMetaCard({
  focusGift = false,
  onFocusGiftHandled,
}: {
  focusGift?: boolean;
  onFocusGiftHandled?: () => void;
} = {}) {
  const { stats, refresh } = useApp();
  const [tipOpen, setTipOpen] = useState(false);
  const [gift, setGift] = useState<DailyGiftStatus | null>(null);
  const [valuePulse, setValuePulse] = useState(false);
  const [giftHighlight, setGiftHighlight] = useState(false);
  const [liveXp, setLiveXp] = useState<DailyXpLiveState>(() => ({
    dayKey: getTodaySaoPaulo(),
    value: null,
  }));
  const liveXpRef = useRef(liveXp);
  const giftRequestId = useRef(0);
  const giftButtonRef = useRef<HTMLButtonElement | null>(null);
  const giftLottie = useLottieAsset(GIFT_LOTTIE_URL);

  const activityXp = resolveDailyXpValue(liveXp, gift, stats?.activity_xp_hoje);
  const activityCap =
    gift?.activity_xp_cap ??
    stats?.activity_xp_limite ??
    ACTIVITY_DAILY_XP_CAP;

  const loadGift = useCallback(() => {
    const requestId = ++giftRequestId.current;
    void getDailyGiftStatus()
      .then((nextGift) => {
        if (requestId !== giftRequestId.current) return;
        if (nextGift.day_key !== liveXpRef.current.dayKey) return;
        setGift(nextGift);
        setLiveXp((current) =>
          current.dayKey === nextGift.day_key && current.value === 0
            ? { ...current, value: null }
            : current,
        );
      })
      .catch(() => {
        if (requestId === giftRequestId.current) setGift(null);
      });
  }, []);

  useEffect(() => {
    liveXpRef.current = liveXp;
  }, [liveXp]);

  useEffect(() => {
    loadGift();
  }, [loadGift, stats?.activity_xp_hoje, stats?.xp_hoje]);

  useMidnightRefresh(() => {
    const today = getTodaySaoPaulo();
    const nextState = resetDailyXpForDay(liveXpRef.current, today);
    if (nextState !== liveXpRef.current) {
      liveXpRef.current = nextState;
      setLiveXp(nextState);
      setGift(null);
    }
    loadGift();
  });

  useEffect(() => {
    const onClaimed = () => {
      loadGift();
      void refresh();
    };
    window.addEventListener('evolyn:daily-gift-claimed', onClaimed);
    return () => window.removeEventListener('evolyn:daily-gift-claimed', onClaimed);
  }, [loadGift, refresh]);

  useEffect(() => {
    if (!focusGift) return;
    const node = giftButtonRef.current;
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setGiftHighlight(true);
      window.setTimeout(() => setGiftHighlight(false), 1600);
    }
    onFocusGiftHandled?.();
  }, [focusGift, onFocusGiftHandled]);

  useEffect(() => {
    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<DailyXpUpdatedDetail>).detail;
      if (!detail) return;
      const today = getTodaySaoPaulo();
      if (detail.dayKey !== today) return;
      setLiveXp((current) =>
        applyDailyXpUpdate(resetDailyXpForDay(current, today), detail),
      );
      setGift((current) => {
        const sameDay = current?.day_key === detail.dayKey;
        const unlocked = Boolean((sameDay && current.unlocked) || detail.activityXp >= detail.cap);
        return {
          day_key: detail.dayKey,
          activity_xp_hoje: detail.activityXp,
          activity_xp_cap: detail.cap,
          unlocked,
          claimed: sameDay ? current.claimed : false,
          unlocked_at: unlocked ? current?.unlocked_at ?? new Date().toISOString() : null,
          claimed_at: sameDay ? current.claimed_at : null,
          reward: sameDay ? current.reward : null,
        };
      });
      loadGift();
    };
    const onMetaLanded = () => {
      setValuePulse(true);
      window.setTimeout(() => setValuePulse(false), 420);
    };
    window.addEventListener(DAILY_XP_UPDATED_EVENT, onUpdated);
    window.addEventListener(META_ORB_LANDED_EVENT, onMetaLanded);
    return () => {
      window.removeEventListener(DAILY_XP_UPDATED_EVENT, onUpdated);
      window.removeEventListener(META_ORB_LANDED_EVENT, onMetaLanded);
    };
  }, [loadGift]);

  const giftUi = resolveDailyGiftReadyState(gift, activityXp, activityCap);
  const giftResolved = giftUi.resolved;
  const ready = giftUi.ready;
  const claimed = giftUi.claimed;
  const blocked = giftResolved ? !ready && !claimed : true;
  const giftStateClass = !giftResolved
    ? ' is-loading'
    : claimed
      ? ' is-claimed'
      : ready
        ? ' is-ready'
        : blocked
          ? ' is-blocked'
          : '';

  return (
    <section className="daily-xp-meta glass-card p-3.5" aria-label="Metas de Atividade">
      <div className="daily-xp-meta__head">
        <div className="min-w-0">
          <h3 className="daily-xp-meta__title">Metas de Atividade</h3>
          <p className="daily-xp-meta__sub">
            {claimed
              ? 'Presente Diário já resgatado hoje'
              : ready
                ? 'Meta completa · Presente Diário liberado'
                : 'Pool de atividades e checks de hoje'}
          </p>
        </div>
        <button
          type="button"
          className="daily-xp-meta__info"
          aria-expanded={tipOpen}
          aria-controls="daily-xp-meta-tip"
          onClick={() => setTipOpen((v) => !v)}
        >
          <HelpCircle size={16} aria-hidden />
          <span className="sr-only">Sobre as Metas de Atividade</span>
        </button>
      </div>

      {tipOpen && (
        <p id="daily-xp-meta-tip" className="daily-xp-meta__tip" role="note">
          Este teto de {activityCap} XP vale só para atividades e checks. Treinos e missões
          creditam XP à parte e não entram nesta barra. Completar a meta libera o Presente
          Diário (independente do presente de Alimentação).
        </p>
      )}

      <div
        className={`daily-xp-meta__progress${ready ? ' is-gift-ready' : ''}${claimed ? ' is-gift-claimed' : ''}`}
      >
        <div className="daily-xp-meta__bar-col">
          <span
            className={`daily-xp-meta__ratio${ready ? ' is-ready' : ''}${valuePulse ? ' is-pulse' : ''}`}
          >
            {activityXp}/{activityCap}
          </span>
          <div className="daily-xp-meta__bar-target" {...{ [DAILY_XP_META_TARGET_ATTR]: '' }}>
            <XpBar
              value={Math.min(activityXp, activityCap)}
              max={activityCap}
              variant="daily"
              showValues={false}
              pulseWhenFull={ready && !claimed}
              hint={claimed ? 'Presente do dia já resgatado' : undefined}
            />
          </div>
        </div>
        <button
          type="button"
          id="presente-diario"
          ref={giftButtonRef}
          data-focus-target="presente-diario"
          className={`daily-xp-meta__gift-cta${giftStateClass}${giftHighlight ? ' is-focus-pulse' : ''}`}
          onClick={() => {
            if (!ready || claimed) return;
            requestDailyGiftOpen();
          }}
          disabled={!giftResolved || !ready || claimed}
          aria-disabled={!giftResolved || !ready || claimed}
          tabIndex={claimed || !ready ? -1 : 0}
          aria-busy={!giftResolved}
          aria-label={
            !giftResolved
              ? 'Carregando status do presente'
              : ready && !claimed
                ? 'Abrir presente diário'
                : claimed
                  ? 'Presente já resgatado'
                  : 'Presente ainda bloqueado'
          }
        >
          {ready && !claimed ? <span className="daily-xp-meta__gift-aura" aria-hidden /> : null}
          <span className="daily-xp-meta__gift-lottie" aria-hidden>
            {giftLottie && giftResolved ? (
              <LottieView data={giftLottie} loop={ready && !claimed} contain />
            ) : (
              <span className="daily-xp-meta__gift-skeleton" />
            )}
          </span>
        </button>
      </div>
    </section>
  );
}

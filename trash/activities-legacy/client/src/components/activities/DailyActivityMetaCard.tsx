import { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { XpBar } from '@/components/ui/XpBar';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useApp } from '@/hooks/useApp';
import { getDailyGiftStatus, type DailyGiftStatus } from '@/lib/api/daily-gift';
import { requestDailyGiftOpen } from '@/lib/daily-gift-ui';
import { ACTIVITY_META_TARGET_ATTR, ACTIVITY_META_ORB_LANDED_EVENT } from '@/lib/xp-orbs';
import { ACTIVITY_META_POINTS_TARGET, ACTIVITY_NOTE_DAILY_XP_CAP } from '@shared/economy/activity-xp';
import { useMidnightRefresh } from '@/context/MidnightRefreshContext';
import {
  DAILY_ACTIVITY_META_UPDATED_EVENT,
  type DailyActivityMetaUpdatedDetail,
} from '@/lib/daily-activity-meta-events';
import {
  applyDailyActivityMetaUpdate,
  resetDailyActivityMetaForDay,
  resolveDailyActivityMetaValue,
  type DailyActivityMetaLiveState,
} from '@/lib/daily-activity-meta-state';
import { resolveDailyGiftReadyState } from '@/lib/daily-gift-ready';
import { getTodaySaoPaulo } from '@/lib/timezone';

const GIFT_LOTTIE_URL = '/assets/Gift.json';

export function DailyActivityMetaCard({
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
  const [liveMeta, setLiveMeta] = useState<DailyActivityMetaLiveState>(() => ({
    dayKey: getTodaySaoPaulo(),
    value: null,
  }));
  const liveMetaRef = useRef(liveMeta);
  const giftRequestId = useRef(0);
  const giftButtonRef = useRef<HTMLButtonElement | null>(null);
  const giftLottie = useLottieAsset(GIFT_LOTTIE_URL);
  const target = gift?.activity_points_target ?? stats?.activity_points_target ?? ACTIVITY_META_POINTS_TARGET;
  const points = resolveDailyActivityMetaValue(liveMeta, gift, stats?.activity_points_today);

  const loadGift = useCallback(() => {
    const requestId = ++giftRequestId.current;
    void getDailyGiftStatus()
      .then((nextGift) => {
        if (requestId !== giftRequestId.current) return;
        if (nextGift.day_key !== liveMetaRef.current.dayKey) return;
        setGift(nextGift);
        setLiveMeta((current) =>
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
    liveMetaRef.current = liveMeta;
  }, [liveMeta]);

  useEffect(() => {
    loadGift();
  }, [loadGift, stats?.activity_points_today, stats?.xp_hoje]);

  useMidnightRefresh(() => {
    const today = getTodaySaoPaulo();
    const nextState = resetDailyActivityMetaForDay(liveMetaRef.current, today);
    if (nextState !== liveMetaRef.current) {
      liveMetaRef.current = nextState;
      setLiveMeta(nextState);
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
      const detail = (event as CustomEvent<DailyActivityMetaUpdatedDetail>).detail;
      if (!detail || detail.dayKey !== getTodaySaoPaulo()) return;
      setLiveMeta((current) =>
        applyDailyActivityMetaUpdate(resetDailyActivityMetaForDay(current, detail.dayKey), detail),
      );
      setGift((current) => {
        const sameDay = current?.day_key === detail.dayKey;
        const unlocked = Boolean((sameDay && current.unlocked) || detail.activityPoints >= detail.target);
        return {
          day_key: detail.dayKey,
          activity_points_today: detail.activityPoints,
          activity_points_target: detail.target,
          activity_xp_today: current?.activity_xp_today ?? 0,
          activity_xp_cap: current?.activity_xp_cap ?? ACTIVITY_NOTE_DAILY_XP_CAP,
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
    window.addEventListener(DAILY_ACTIVITY_META_UPDATED_EVENT, onUpdated);
    window.addEventListener(ACTIVITY_META_ORB_LANDED_EVENT, onMetaLanded);
    return () => {
      window.removeEventListener(DAILY_ACTIVITY_META_UPDATED_EVENT, onUpdated);
      window.removeEventListener(ACTIVITY_META_ORB_LANDED_EVENT, onMetaLanded);
    };
  }, [loadGift]);

  const giftUi = resolveDailyGiftReadyState(gift);
  const giftResolved = giftUi.resolved;
  const ready = giftUi.ready;
  const claimed = giftUi.claimed;
  const blocked = giftResolved && !ready && !claimed;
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
    <section className="daily-activity-meta glass-card p-3.5" aria-label="Meta de Atividade">
      <div className="daily-activity-meta__head">
        <div className="min-w-0">
          <h3 className="daily-activity-meta__title">Meta de Atividade</h3>
          <p className="daily-activity-meta__sub">
            {claimed
              ? 'Presente Diário já resgatado hoje'
              : ready
                ? 'Meta completa · Presente Diário liberado'
                : 'Atividades e Notas Rápidas somam pontos'}
          </p>
        </div>
        <button
          type="button"
          className="daily-activity-meta__info"
          aria-expanded={tipOpen}
          aria-controls="daily-activity-meta-tip"
          onClick={() => setTipOpen((value) => !value)}
        >
          <HelpCircle size={16} aria-hidden />
          <span className="sr-only">Como funciona a Meta de Atividade</span>
        </button>
      </div>

      {tipOpen && (
        <p id="daily-activity-meta-tip" className="daily-activity-meta__tip" role="note">
          Atividade: +20 pts. Nota Rápida: +5 pts. 100 pts liberam o Presente Diário. XP é separado.
        </p>
      )}

      <div
        className={`daily-activity-meta__progress${ready ? ' is-gift-ready' : ''}${claimed ? ' is-gift-claimed' : ''}`}
      >
        <div className="daily-activity-meta__bar-col">
          <span
            className={`daily-activity-meta__ratio${ready ? ' is-ready' : ''}${valuePulse ? ' is-pulse' : ''}`}
          >
            {points}/{target} pontos
          </span>
          <div className="daily-activity-meta__bar-target" {...{ [ACTIVITY_META_TARGET_ATTR]: '' }}>
            <XpBar
              value={Math.min(points, target)}
              max={target}
              ariaLabel="Pontos da Meta de Atividade"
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
          className={`daily-activity-meta__gift-cta${giftStateClass}${giftHighlight ? ' is-focus-pulse' : ''}`}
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
          {ready && !claimed ? <span className="daily-activity-meta__gift-aura" aria-hidden /> : null}
          <span className="daily-activity-meta__gift-lottie" aria-hidden>
            {giftLottie && giftResolved ? (
              <LottieView data={giftLottie} loop={ready && !claimed} contain />
            ) : (
              <span className="daily-activity-meta__gift-skeleton" />
            )}
          </span>
        </button>
      </div>
    </section>
  );
}

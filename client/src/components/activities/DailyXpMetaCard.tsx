import { useCallback, useEffect, useState } from 'react';
import { Gift, HelpCircle } from 'lucide-react';
import { XpBar } from '@/components/ui/XpBar';
import { GameButton } from '@/components/ui/GameButton';
import { useApp } from '@/hooks/useApp';
import { getDailyGiftStatus, type DailyGiftStatus } from '@/lib/api/daily-gift';
import { requestDailyGiftOpen } from '@/lib/daily-gift-ui';
import { ACTIVITY_DAILY_XP_CAP } from '@shared/economy/activity-xp';
import { useMidnightRefresh } from '@/context/MidnightRefreshContext';

/**
 * Meta diária do pool de Atividades/Checks (250 XP) — Presente Diário.
 * Treinos e missões ficam fora deste teto.
 */
export function DailyXpMetaCard() {
  const { stats, refresh } = useApp();
  const [tipOpen, setTipOpen] = useState(false);
  const [gift, setGift] = useState<DailyGiftStatus | null>(null);

  const activityXp =
    gift?.activity_xp_hoje ??
    stats?.activity_xp_hoje ??
    0;
  const activityCap =
    gift?.activity_xp_cap ??
    stats?.activity_xp_limite ??
    ACTIVITY_DAILY_XP_CAP;

  const loadGift = useCallback(() => {
    void getDailyGiftStatus()
      .then(setGift)
      .catch(() => setGift(null));
  }, []);

  useEffect(() => {
    loadGift();
  }, [loadGift, stats?.activity_xp_hoje, stats?.xp_hoje]);

  useMidnightRefresh(() => {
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

  const ready = gift
    ? Boolean(gift.unlocked && !gift.claimed)
    : activityXp >= activityCap;
  const claimed = Boolean(gift?.claimed);
  const showReadyCta = ready && !claimed;

  return (
    <section className="daily-xp-meta glass-card p-3.5" aria-label="Meta diária de atividades">
      <div className="daily-xp-meta__head">
        <div className="min-w-0">
          <h3 className="daily-xp-meta__title">Meta diária</h3>
          <p className="daily-xp-meta__sub">Atividades e checks completados hoje</p>
        </div>
        <button
          type="button"
          className="daily-xp-meta__info"
          aria-expanded={tipOpen}
          aria-controls="daily-xp-meta-tip"
          onClick={() => setTipOpen((v) => !v)}
        >
          <HelpCircle size={16} aria-hidden />
          <span className="sr-only">Sobre a meta de 250 XP</span>
        </button>
      </div>

      {tipOpen && (
        <p id="daily-xp-meta-tip" className="daily-xp-meta__tip" role="note">
          Este teto de {activityCap} XP vale só para atividades e checks. Treinos e missões
          creditam XP à parte e não entram nesta barra. Ao completar a meta, você libera o
          presente do dia.
        </p>
      )}

      <XpBar
        value={Math.min(activityXp, activityCap)}
        max={activityCap}
        variant="daily"
        pulseWhenFull={showReadyCta}
        hint={claimed ? 'Presente do dia já resgatado' : undefined}
      />

      {showReadyCta && (
        <GameButton
          className="daily-xp-meta__cta mt-3 w-full"
          onClick={() => requestDailyGiftOpen()}
        >
          <Gift size={16} aria-hidden />
          Abrir presente
        </GameButton>
      )}
    </section>
  );
}

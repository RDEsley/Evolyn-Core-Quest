import { useState } from 'react';
import { Ticket } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/hooks/useApp';
import { redeemRewardCode } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { emitXpEarned } from '@/lib/xp-orbs';
import { playSuccess } from '@/lib/sounds';

/** Códigos de recompensa: qualquer conta pode usar, uma vez por código. */
export function RewardCodeSection() {
  const { applyUser } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const redeem = async () => {
    const value = code.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      const { reward, user } = await redeemRewardCode(value);
      applyUser(user);
      playSuccess();
      if (reward.xp) emitXpEarned(reward.xp);
      const parts = [
        reward.leaves ? `${reward.leaves} Folhas` : null,
        reward.golden ? `${reward.golden} Folhas douradas` : null,
        reward.xp ? `${reward.xp} XP` : null,
        reward.frozen ? `${reward.frozen} Folga${reward.frozen > 1 ? 's' : ''}` : null,
        reward.cosmetic_id ? 'um item novo' : null,
      ].filter(Boolean);
      showGameToast(parts.length ? `Código aceito: ${parts.join(', ')}!` : 'Código aceito!', { variant: 'success' });
      setCode('');
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível usar o código.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="settings-gift"
      onSubmit={(event) => {
        event.preventDefault();
        void redeem();
      }}
    >
      <label className="sr-only" htmlFor="settings-reward-code">Código de recompensa</label>
      <Ticket size={18} aria-hidden className="settings-gift__icon" />
      <input
        id="settings-reward-code"
        className="settings-gift__input"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Digite um código"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={32}
        disabled={busy}
      />
      <Button type="submit" size="sm" tone="brand" disabled={!code.trim() || busy}>
        {busy ? 'Usando…' : 'Usar'}
      </Button>
    </form>
  );
}

import { useState } from 'react';
import { Snowflake } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { purchaseFolga } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { playPurchase } from '@/lib/sounds';
import { emitWalletChanged } from '@/lib/wallet-events';
import { formatWalletAmount } from '@/lib/format-wallet-amount';
import { FOLGA_MAX_STOCK, FOLGA_PRICE_LEAVES } from '@shared/economy/folga';
import { SettingsRow } from './SettingsRow';

/** Folgas guardadas e compra de mais uma (até o estoque máximo). */
export function FolgaRow() {
  const { user, applyUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const folgas = (user?.inventario?.itens ?? [])
    .filter((item) => item.item_id === 'frozen_streak' || item.item_id === 'energy_drink')
    .reduce((sum, item) => sum + Math.max(0, item.quantidade ?? 0), 0);
  const full = folgas >= FOLGA_MAX_STOCK;

  const buy = async () => {
    setBusy(true);
    try {
      const result = await purchaseFolga();
      applyUser(result.user);
      emitWalletChanged(result.wallet_event);
      playPurchase();
      showGameToast('Folga guardada! Ela protege uma semana difícil.', { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível comprar agora.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow
      icon={<Snowflake size={16} />}
      title={folgas > FOLGA_MAX_STOCK ? `Folgas: ${folgas}` : `Folgas: ${folgas} de ${FOLGA_MAX_STOCK}`}
      description="Cobre uma semana que não bateu a meta. Usada sozinha."
      trailing={
        <Button size="sm" tone="brand" disabled={busy || full} onClick={() => void buy()}>
          {full ? 'Completo' : `${formatWalletAmount(FOLGA_PRICE_LEAVES)} Folhas`}
        </Button>
      }
    />
  );
}

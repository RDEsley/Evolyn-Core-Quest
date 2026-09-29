import { useRef, useState } from 'react';
import { GameButton } from '@/components/ui/GameButton';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { redeemCode } from '@/lib/api/codes';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { applyAdminTestCodeResult } from '@/lib/admin-test-feedback';

export function RedeemCodeSection() {
  const { user, applyUser } = useAuth();
  const { refresh } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const actionRef = useRef<HTMLDivElement>(null);

  if (!user || user.role !== 'admin') return null;

  const execute = async () => {
    if (busyRef.current) return;
    const normalized = code.trim().toLowerCase();
    if (!normalized) {
      showGameToast('Informe um código.', { variant: 'warn' });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const executionId = crypto.randomUUID();
    try {
      const result = await redeemCode(normalized, executionId);
      const message = applyAdminTestCodeResult(
        result,
        user.id,
        actionRef.current,
        applyUser,
        refresh,
      );

      setCode('');
      showGameToast(message, { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível resgatar o código.'), {
        variant: 'error',
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="settings-gift" ref={actionRef}>
      <label className="sr-only" htmlFor="settings-redeem-code">Executar código de teste</label>
      <input
        id="settings-redeem-code"
        className="settings-gift__input"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Código de teste"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={32}
        disabled={busy}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && code.trim() && !busy) void execute();
        }}
      />
      <GameButton
        className="settings-gift__action"
        disabled={!code.trim() || busy}
        onClick={() => void execute()}
      >
        {busy ? 'Executando…' : 'Executar'}
      </GameButton>
    </div>
  );
}

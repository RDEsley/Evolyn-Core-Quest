import { useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { executeAdminTestCode } from '@/lib/api/admin';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import {
  clearAdminTestHomeCelebrations,
  queueFrozenHomeCelebration,
  queueStreakUpCelebration,
} from '@/lib/home-celebrations';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';

const CODE_PATTERN = /^[a-z]+$/;

export function AdminTestCodeSection() {
  const { user, applyUser } = useAuth();
  const { refresh } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const actionRef = useRef<HTMLDivElement>(null);

  if (user?.role !== 'admin') return null;

  const execute = async () => {
    if (busyRef.current) return;
    const normalized = code.trim().toLowerCase();
    if (!CODE_PATTERN.test(normalized)) {
      showGameToast('Informe um código de teste válido.', { variant: 'warn' });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const executionId = crypto.randomUUID();
    try {
      const result = await executeAdminTestCode(normalized, executionId);
      applyUser(result.user);

      if (result.level_up) emitProgressionFeedback({ level_up: result.level_up });
      if (result.streak_celebration) {
        queueStreakUpCelebration(
          result.streak_celebration,
          user.id,
          `qa:streak:${result.execution_id}`,
        );
      }
      if (result.frozen_celebration) {
        queueFrozenHomeCelebration({
          userId: user.id,
          ...result.frozen_celebration,
          celebrationId: `qa:frozen:${result.execution_id}`,
        });
      }
      if (result.wallet_event) {
        emitLeafFlight(
          result.wallet_event.delta,
          result.wallet_event.currency === 'golden_leaves' ? 'golden' : 'leaf',
          actionRef.current,
        );
        emitWalletChanged(result.wallet_event);
      }
      if (result.code === 'reset') clearAdminTestHomeCelebrations();
      if (result.code === 'missao' || result.code === 'reset') {
        window.dispatchEvent(new Event('evolyn:quests-changed'));
      }
      if (result.code === 'evolucao') window.dispatchEvent(new Event('evolyn:level-track-changed'));

      setCode('');
      showGameToast(
        result.replayed ? 'Execução já aplicada; nenhum efeito duplicado.' : feedbackFor(result.code),
        { variant: 'success' },
      );
      void refresh();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível executar a ferramenta.'), {
        variant: 'error',
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="settings-test-tools">
      <div className="settings-test-tools__heading">
        <span><ShieldCheck size={16} aria-hidden /> Somente ADM</span>
        <p>Ferramentas internas para validar progressão e recompensas.</p>
      </div>
      <div className="settings-gift" ref={actionRef}>
        <label className="sr-only" htmlFor="settings-test-code">Código de teste</label>
        <input
          id="settings-test-code"
          className="settings-gift__input"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Digite o código"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={16}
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
    </div>
  );
}

function feedbackFor(code: string): string {
  const messages: Record<string, string> = {
    levelup: 'Próximo nível e celebração preparados.',
    streak: 'Streak incrementado e celebração enfileirada.',
    frozen: 'Prévia real do Frozen Streak enfileirada.',
    reset: 'Estado de hoje redefinido para esta conta.',
    evolucao: 'Caminho de Evolução em modo de teste, sem alterar a economia.',
    meta: 'Meta diária completa e Presente Diário liberado.',
    missao: 'Uma missão diária está pronta para coleta de teste.',
    folhas: '+100 Folhas aplicadas.',
    dourada: '+1 Folha dourada aplicada.',
  };
  return messages[code] ?? 'Ferramenta executada.';
}

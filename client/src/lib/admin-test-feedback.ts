import type { AdminTestCode, AdminTestCodeResponse } from '@/lib/api/admin';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import {
  clearAdminTestHomeCelebrations,
  queueFrozenHomeCelebration,
  queueStreakUpCelebration,
} from '@/lib/home-celebrations';

export function applyAdminTestCodeResult(
  result: AdminTestCodeResponse,
  userId: string,
  anchor: HTMLElement | null,
  applyUser: (user: AdminTestCodeResponse['user']) => void,
  refresh: () => unknown,
): string {
  applyUser(result.user);

  if (result.level_up) emitProgressionFeedback({ level_up: result.level_up });
  if (result.streak_celebration) {
    queueStreakUpCelebration(result.streak_celebration, userId, `qa:streak:${result.execution_id}`);
  }
  if (result.frozen_celebration) {
    queueFrozenHomeCelebration({
      userId,
      ...result.frozen_celebration,
      celebrationId: `qa:frozen:${result.execution_id}`,
    });
  }
  if (result.wallet_event) {
    emitLeafFlight(
      result.wallet_event.delta,
      result.wallet_event.currency === 'golden_leaves' ? 'golden' : 'leaf',
      anchor,
    );
    emitWalletChanged(result.wallet_event);
  }
  if (result.code === 'reset') clearAdminTestHomeCelebrations();
  if (result.code === 'missao' || result.code === 'reset') {
    window.dispatchEvent(new Event('evolyn:quests-changed'));
  }
  if (result.code === 'evolucao') window.dispatchEvent(new Event('evolyn:level-track-changed'));
  void Promise.resolve(refresh()).catch(() => undefined);

  return result.replayed ? 'Esta execução já havia sido aplicada.' : adminTestSuccess(result.code);
}

export function adminTestSuccess(code: AdminTestCode): string {
  const messages: Record<AdminTestCode, string> = {
    levelup: 'Próximo nível e celebração preparados.',
    streak: 'Streak incrementado e celebração enfileirada.',
    frozen: 'Prévia real do Frozen Streak enfileirada.',
    reset: 'Estado de hoje redefinido para esta conta.',
    evolucao: 'Caminho de Evolução preparado para teste.',
    meta: 'Meta diária completa e Presente Diário liberado.',
    missao: 'Uma missão diária foi preparada para coleta de teste.',
    folhas: '+100 Folhas aplicadas.',
    dourada: '+1 Folha dourada aplicada.',
  };
  return messages[code];
}

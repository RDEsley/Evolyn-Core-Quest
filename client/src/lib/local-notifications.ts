import type { AppNotification } from '@/lib/api/notifications';
import type { DashboardStats } from '@/types';
import { getSaoPauloWeekday, getTodaySaoPaulo } from '@shared/utils/timezone';

/**
 * Avisos gerados no client a partir do estado atual (não persistem no server):
 * hoje, só o lembrete de treino nos dias do plano.
 * IDs são estáveis por dia — dispensar um aviso o silencia até o dia virar.
 */
const DISMISS_KEY = 'abdoria_local_notices_dismissed';
const SEEN_KEY = 'evolyn_local_notices_seen';

interface LocalNoticeOptions {
  /** Dias da semana do plano de treino (0 = domingo). */
  trainingDays?: number[];
  now?: Date;
}

function dismissedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function seenMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export function markLocalNoticesSeen(ids: string[]): void {
  const today = getTodaySaoPaulo();
  const seen = seenMap();
  const at = new Date().toISOString();
  for (const id of ids) {
    if (isLocalNotice(id)) seen[id] = seen[id] ?? at;
  }
  localStorage.setItem(
    SEEN_KEY,
    JSON.stringify(
      Object.fromEntries(Object.entries(seen).filter(([id]) => id.endsWith(today))),
    ),
  );
}

export function isLocalNotice(id: string): boolean {
  return id.startsWith('local-');
}

export function dismissLocalNotice(id: string): void {
  const set = dismissedSet();
  set.add(id);
  // Mantém só os ids do dia corrente pra chave não crescer para sempre.
  const today = getTodaySaoPaulo();
  localStorage.setItem(
    DISMISS_KEY,
    JSON.stringify([...set].filter((entry) => entry.endsWith(today))),
  );
}

export function buildLocalNotices(
  stats: DashboardStats | null,
  options: LocalNoticeOptions = {},
): AppNotification[] {
  if (!stats) return [];

  const nowDate = options.now ?? new Date();
  const today = getTodaySaoPaulo(nowDate);
  const now = nowDate.toISOString();
  const notices: AppNotification[] = [];

  // Só nos dias do plano de treino; a sequência é semanal e não expira à meia-noite.
  const trainingDay = options.trainingDays?.includes(getSaoPauloWeekday(nowDate)) ?? false;
  if (trainingDay && !stats.treino_hoje) {
    notices.push({
      id: `local-lembrete-${today}`,
      tipo: 'lembrete_treino',
      titulo: 'Hoje é dia de treino',
      corpo: 'Seu treino de hoje está pronto em Treino. Alguns minutos já contam para a semana.',
      payload: {},
      lida_em: now,
      criada_em: now,
    });
  }

  const dismissed = dismissedSet();
  const seen = seenMap();
  return notices
    .filter((notice) => !dismissed.has(notice.id))
    .map((notice) =>
      seen[notice.id] && !notice.lida_em ? { ...notice, lida_em: seen[notice.id] } : notice,
    );
}

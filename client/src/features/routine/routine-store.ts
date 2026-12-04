import { useEffect, useSyncExternalStore } from 'react';
import { fetchJson } from '@/lib/api/client';
import {
  enqueueOutbox,
  loadOutbox,
  OUTBOX_DONE_EVENT,
  OUTBOX_FAILED_EVENT,
  type OutboxDoneDetail,
  type OutboxEntry,
  type OutboxFailedDetail,
} from '@/offline/outbox';
import { emitXpEarned, type XpEarnedOriginRect } from '@/lib/xp-orbs';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { showGameToast } from '@/lib/game-toast';
import { emitPetEvent } from '@/lib/pet-store';
import { playRoutineCheck, playSuccess } from '@/lib/sounds';
import { routineDayXp } from '@shared/economy/xp-rules';
import { successHaptic } from '@/lib/platform/native-runtime';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import {
  addDays,
  dayProgress,
  isOnTime,
  type RoutineBlock,
  type RoutineBlockLog,
  type RoutineLogResult,
  type RoutineLogStatus,
} from '@shared/routine';
import type { IUserDocument } from '@/types';

/** Quantos dias de registros ficam em memória (semana atual + anterior). */
const LOG_WINDOW_DAYS = 13;
const KIND_BLOCK = 'routine.block';
const KIND_ARCHIVE = 'routine.archive';
const KIND_LOG = 'routine.log';

/** Última operação enviada por bloco/dia: respostas de operações antigas não podem desfazer a mais recente. */
const latestLogOp = new Map<string, string>();
const logKey = (blockId: string, dayKey: string) => `${blockId}:${dayKey}`;

export const ROUTINE_CHANGED_EVENT = 'evolyn:routine-changed';

interface RoutineState {
  userId: string | null;
  blocks: RoutineBlock[];
  logs: RoutineBlockLog[];
  loading: boolean;
  loaded: boolean;
  error: boolean;
}

let state: RoutineState = { userId: null, blocks: [], logs: [], loading: false, loaded: false, error: false };
const listeners = new Set<() => void>();
let loadSeq = 0;
let lastLoadedAt = 0;
/** Ao voltar para a Rotina ou para o Início, recarrega se a cópia tiver mais que isso. */
const STALE_AFTER_MS = 60_000;
/**
 * Dias em que o XP da rotina já foi pago ou comemorado. Vem do servidor e também fica
 * guardado no aparelho, para não comemorar duas vezes (nem offline, nem ao reabrir o app).
 */
let awardedDays = new Set<string>();
const AWARDED_KEY = 'evolyn:routine-awarded-days';

function readStoredAwardedDays(userId: string): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(`${AWARDED_KEY}:${userId}`) ?? '[]') as unknown;
    return Array.isArray(stored) ? stored.filter((day): day is string => typeof day === 'string') : [];
  } catch {
    return [];
  }
}

function markDayAwarded(dayKey: string) {
  if (awardedDays.has(dayKey)) return;
  awardedDays.add(dayKey);
  if (!state.userId) return;
  try {
    localStorage.setItem(`${AWARDED_KEY}:${state.userId}`, JSON.stringify([...awardedDays].sort().slice(-LOG_WINDOW_DAYS - 1)));
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
}

/** Fecha o dia na tela: som, XP voando e aviso. O servidor confirma o valor depois. */
function celebrateDayComplete(dayKey: string, xp: number, origin: XpEarnedOriginRect | null) {
  markDayAwarded(dayKey);
  playSuccess();
  if (xp > 0) emitXpEarned(xp, origin, 'navbar', { showAmount: true });
  showGameToast(xp > 0 ? `Rotina do dia completa! +${xp} XP` : 'Rotina do dia completa!', { variant: 'success' });
}
let applyUserRef: ((user: IUserDocument) => void) | null = null;

function setState(patch: Partial<RoutineState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
  window.dispatchEvent(new Event(ROUTINE_CHANGED_EVENT));
}

function sortBlocks(blocks: RoutineBlock[]): RoutineBlock[] {
  return [...blocks].sort((a, b) => a.sort_order - b.sort_order);
}

/** Reaplica alterações ainda não enviadas por cima do que veio do servidor/cache. */
function applyPending(blocks: RoutineBlock[], logs: RoutineBlockLog[], pending: readonly OutboxEntry[]) {
  let nextBlocks = blocks;
  let nextLogs = logs;
  for (const entry of pending) {
    if (entry.kind === KIND_BLOCK) {
      const block = entry.body as RoutineBlock;
      nextBlocks = [...nextBlocks.filter((item) => item.id !== block.id), block];
    } else if (entry.kind === KIND_ARCHIVE) {
      const id = String(entry.meta?.blockId ?? '');
      nextBlocks = nextBlocks.filter((item) => item.id !== id);
    } else if (entry.kind === KIND_LOG) {
      nextLogs = upsertLog(nextLogs, entry.meta?.log as RoutineBlockLog);
    }
  }
  return { blocks: sortBlocks(nextBlocks), logs: nextLogs };
}

function upsertLog(logs: RoutineBlockLog[], log: RoutineBlockLog | undefined): RoutineBlockLog[] {
  if (!log) return logs;
  return [...logs.filter((item) => !(item.block_id === log.block_id && item.day_key === log.day_key)), log];
}

export async function loadRoutine(userId: string): Promise<void> {
  const seq = ++loadSeq;
  if (state.userId !== userId) {
    awardedDays = new Set();
    setState({ userId, blocks: [], logs: [], loaded: false, error: false });
  }
  setState({ loading: true });
  const today = getTodaySaoPaulo();
  try {
    const [blocks, logs, pending] = await Promise.all([
      fetchJson<{ items: RoutineBlock[] }>('/routine/blocks'),
      fetchJson<{ items: RoutineBlockLog[]; awarded_days?: string[] }>(
        `/routine/logs?from=${addDays(today, -LOG_WINDOW_DAYS)}&to=${today}`,
      ),
      loadOutbox(),
    ]);
    if (seq !== loadSeq) return;
    lastLoadedAt = Date.now();
    awardedDays = new Set([...readStoredAwardedDays(userId), ...awardedDays, ...(logs.awarded_days ?? [])]);
    setState({ ...applyPending(blocks.items, logs.items, pending), loading: false, loaded: true, error: false });
  } catch {
    if (seq !== loadSeq) return;
    setState({ loading: false, loaded: state.loaded, error: !state.loaded });
  }
}

export function useRoutine(userId: string | undefined): RoutineState {
  const snapshot = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
  useEffect(() => {
    if (!userId || (state.userId === userId && state.loading)) return;
    const stale = state.loaded && Date.now() - lastLoadedAt > STALE_AFTER_MS;
    if (state.userId !== userId || !state.loaded || stale) void loadRoutine(userId);
  }, [userId]);
  return snapshot;
}

export function getRoutineState(): RoutineState {
  return state;
}

/** Permite que o store atualize o usuário (XP, nível) quando o servidor confirma. */
export function bindRoutineUserUpdater(updater: ((user: IUserDocument) => void) | null) {
  applyUserRef = updater;
}

export async function saveRoutineBlock(block: RoutineBlock): Promise<void> {
  setState({ blocks: sortBlocks([...state.blocks.filter((item) => item.id !== block.id), block]) });
  await enqueueOutbox({
    id: `block:${block.id}`,
    kind: KIND_BLOCK,
    method: 'PUT',
    path: `/routine/blocks/${block.id}`,
    body: block,
  });
}

export async function archiveRoutineBlock(blockId: string): Promise<void> {
  setState({ blocks: state.blocks.filter((item) => item.id !== blockId) });
  await enqueueOutbox({
    id: `archive:${blockId}`,
    kind: KIND_ARCHIVE,
    method: 'DELETE',
    path: `/routine/blocks/${blockId}`,
    meta: { blockId },
  });
}

/** Conclui, pula ou desfaz um bloco. Aparece na hora; o servidor confirma o XP depois. */
export async function setRoutineLog(
  block: RoutineBlock,
  dayKey: string,
  status: RoutineLogStatus,
  origin?: XpEarnedOriginRect | null,
): Promise<void> {
  const now = new Date();
  const nowMinutes = nowMinutesSaoPaulo(now);
  const onTime = dayKey === getTodaySaoPaulo(now) && isOnTime(block, nowMinutes);
  const opId = crypto.randomUUID();
  const log: RoutineBlockLog = {
    id: opId,
    block_id: block.id,
    day_key: dayKey,
    status,
    completed_at: now.toISOString(),
    on_time: onTime,
    xp_awarded: 0,
  };
  latestLogOp.set(logKey(block.id, dayKey), opId);
  const nextLogs = upsertLog(state.logs, log);
  setState({ logs: nextLogs });
  if (status === 'done') {
    void successHaptic();
    const progress = dayProgress(state.blocks, nextLogs, dayKey);
    const closesDay =
      block.kind === 'task' && progress.tasks > 0 && progress.done >= progress.tasks && !awardedDays.has(dayKey);
    if (closesDay) {
      // O XP da rotina é do dia inteiro: aparece na hora em que a última tarefa é marcada.
      celebrateDayComplete(dayKey, routineDayXp({ tasks: progress.tasks, onTime: progress.onTime }), origin ?? null);
      if (dayKey === getTodaySaoPaulo(now)) emitPetEvent('milestone');
    } else {
      playRoutineCheck(block.kind === 'task' ? progress.done - 1 : 0);
      if (dayKey === getTodaySaoPaulo(now)) emitPetEvent('celebrate');
    }
  }
  await enqueueOutbox({
    // Uma entrada por bloco/dia: tocar de novo antes de sincronizar substitui a anterior.
    id: `log:${block.id}:${dayKey}`,
    kind: KIND_LOG,
    method: 'POST',
    path: `/routine/blocks/${block.id}/log`,
    body: { op_id: opId, day_key: dayKey, status, completed_at: log.completed_at, on_time: onTime },
    meta: { log, opId },
  });
}

function onOutboxDone(event: Event) {
  const { entry, result } = (event as CustomEvent<OutboxDoneDetail>).detail;
  if (entry.kind === KIND_BLOCK) {
    const saved = result as RoutineBlock;
    if (saved?.id) setState({ blocks: sortBlocks([...state.blocks.filter((item) => item.id !== saved.id), saved]) });
    return;
  }
  if (entry.kind !== KIND_LOG) return;
  const outcome = result as RoutineLogResult & { user?: IUserDocument; streak_celebration?: unknown };
  const sent = entry.meta?.log as RoutineBlockLog | undefined;
  if (sent) {
    const key = logKey(sent.block_id, sent.day_key);
    // Marcou e desmarcou rápido: a resposta do "feito" chega depois e não pode reverter o "desfeito".
    const latest = latestLogOp.get(key);
    // Sem registro (app reaberto com envio pendente) a resposta vale; só descarta a que ficou para trás.
    if (latest !== undefined && latest !== String(entry.meta?.opId ?? '')) {
      if (outcome?.user) applyUserRef?.(outcome.user);
      return;
    }
    latestLogOp.delete(key);
  }
  if (outcome?.log) setState({ logs: upsertLog(state.logs, outcome.log) });
  if (outcome?.user) applyUserRef?.(outcome.user);
  if (!outcome || outcome.duplicate) return;
  // Normalmente a tela já comemorou ao marcar a última tarefa; isto cobre o caso em que
  // só o servidor sabia que o dia fechou (outra aba, bloco criado em outro aparelho).
  if (outcome.day_complete && outcome.log && !awardedDays.has(outcome.log.day_key)) {
    celebrateDayComplete(outcome.log.day_key, outcome.xp_ganho, null);
  }
  emitProgressionFeedback({
    level_up: outcome.level_up ?? null,
    streak_celebration: (outcome.streak_celebration as Parameters<typeof emitProgressionFeedback>[0]['streak_celebration']) ?? null,
    userId: state.userId ?? undefined,
  });
}

function onOutboxFailed(event: Event) {
  const { entry, message } = (event as CustomEvent<OutboxFailedDetail>).detail;
  if (!entry.kind.startsWith('routine.')) return;
  showGameToast(message || 'Uma alteração da rotina não foi aceita.', { variant: 'error' });
  if (state.userId) void loadRoutine(state.userId);
}

if (typeof window !== 'undefined') {
  window.addEventListener(OUTBOX_DONE_EVENT, onOutboxDone);
  window.addEventListener(OUTBOX_FAILED_EVENT, onOutboxFailed);
  // Tarefa concluída pelo "Concluir" da notificação (service worker): recarrega o dia.
  navigator.serviceWorker?.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'evolyn:routine-changed' && state.userId) void loadRoutine(state.userId);
  });
}

/** Minutos do dia agora, no fuso oficial do app. */
export function nowMinutesSaoPaulo(now = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(now)
    .split(':')
    .map(Number);
  return (h % 24) * 60 + m;
}


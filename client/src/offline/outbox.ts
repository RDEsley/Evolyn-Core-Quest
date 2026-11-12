import { createStore, get, set, type UseStore } from 'idb-keyval';
import { fetchJson } from '@/lib/api/client';
import { ApiError } from '@/lib/api-errors';
import { subscribeNetworkState } from './network-status';
import { getHttpCacheScope } from './http-cache';

/**
 * Fila de alterações feitas sem internet (ou enquanto a resposta não chega).
 *
 * Cada entrada é uma requisição idempotente (o servidor aceita repetir). A fila é
 * persistida por conta em IndexedDB, roda em ordem e é retomada quando a conexão
 * volta, quando o app reabre ou volta ao primeiro plano.
 */

export interface OutboxEntry {
  id: string;
  /** Domínio, para quem precisa reaplicar alterações pendentes por cima dos dados do servidor. */
  kind: string;
  method: 'PUT' | 'POST' | 'DELETE' | 'PATCH';
  path: string;
  body?: unknown;
  createdAt: number;
  /** Dados livres para a tela (ex.: origem da animação de XP). Não vão para o servidor. */
  meta?: Record<string, unknown>;
}

export const OUTBOX_DONE_EVENT = 'evolyn:outbox-done';
export const OUTBOX_FAILED_EVENT = 'evolyn:outbox-failed';

export interface OutboxDoneDetail {
  entry: OutboxEntry;
  result: unknown;
}

export interface OutboxFailedDetail {
  entry: OutboxEntry;
  message: string;
}

let store: UseStore | null = null;
let memory: OutboxEntry[] = [];
let loadedScope: string | null | undefined;
let flushing: Promise<void> | null = null;
const listeners = new Set<() => void>();

function db(): UseStore | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!store) store = createStore('evolyn-offline', 'outbox');
  return store;
}

function key(scope: string) {
  return `outbox::${scope}`;
}

function emit() {
  listeners.forEach((listener) => listener());
}

async function ensureLoaded(): Promise<string | null> {
  const scope = getHttpCacheScope();
  if (scope === loadedScope) return scope;
  loadedScope = scope;
  memory = [];
  const target = db();
  if (scope && target) {
    try {
      memory = ((await get(key(scope), target)) as OutboxEntry[] | undefined) ?? [];
    } catch {
      memory = [];
    }
  }
  emit();
  return scope;
}

async function persist(scope: string | null) {
  const target = db();
  if (!scope || !target) return;
  try {
    await set(key(scope), memory, target);
  } catch {
    // Sem armazenamento: a fila vive só na memória enquanto o app está aberto.
  }
}

export function getOutboxEntries(): readonly OutboxEntry[] {
  return memory;
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Lê a fila da conta atual (útil antes de reaplicar alterações pendentes). */
export async function loadOutbox(): Promise<readonly OutboxEntry[]> {
  await ensureLoaded();
  return memory;
}

export async function enqueueOutbox(entry: Omit<OutboxEntry, 'createdAt'>): Promise<void> {
  const scope = await ensureLoaded();
  // A mesma alteração (mesmo id) substitui a anterior ainda não enviada.
  memory = [...memory.filter((item) => item.id !== entry.id), { ...entry, createdAt: Date.now() }];
  await persist(scope);
  emit();
  void flushOutbox();
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.code === 'NETWORK' || error.code === 'TIMEOUT') return true;
  const status = error.status ?? 0;
  return status >= 500 || status === 408 || status === 429 || status === 401;
}

async function runFlush() {
  const scope = await ensureLoaded();
  if (!scope) return;
  while (memory.length > 0) {
    const entry = memory[0]!;
    try {
      const result = await fetchJson(entry.path, {
        method: entry.method,
        body: entry.body === undefined ? undefined : JSON.stringify(entry.body),
      });
      memory = memory.filter((item) => item !== entry);
      await persist(scope);
      emit();
      window.dispatchEvent(new CustomEvent<OutboxDoneDetail>(OUTBOX_DONE_EVENT, { detail: { entry, result } }));
    } catch (error) {
      if (isRetryable(error)) return;
      memory = memory.filter((item) => item !== entry);
      await persist(scope);
      emit();
      window.dispatchEvent(
        new CustomEvent<OutboxFailedDetail>(OUTBOX_FAILED_EVENT, {
          detail: { entry, message: error instanceof Error ? error.message : 'Alteração recusada.' },
        }),
      );
    }
  }
}

/** Envia o que estiver pendente. Chamadas simultâneas compartilham a mesma execução. */
export function flushOutbox(): Promise<void> {
  if (flushing) return flushing;
  flushing = runFlush().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Descarta a fila de uma conta (logout). */
export async function clearOutbox(scope: string | null): Promise<void> {
  memory = [];
  loadedScope = undefined;
  const target = db();
  if (scope && target) {
    try {
      await set(key(scope), [], target);
    } catch {
      /* melhor esforço */
    }
  }
  emit();
}

let started = false;

/** Liga os gatilhos de reenvio. Chamado uma vez quando o app autenticado monta. */
export function startOutbox(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  subscribeNetworkState((state) => {
    if (state === 'online') void flushOutbox();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flushOutbox();
  });
  window.setInterval(() => {
    // Sem depender do estado: rede "instável" só se resolve tentando.
    if (memory.length > 0) void flushOutbox();
  }, 30_000);
  void flushOutbox();
}

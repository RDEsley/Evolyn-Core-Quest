import { createStore, del, delMany, get, keys, set, type UseStore } from 'idb-keyval';

/**
 * Cache de leituras para uso offline.
 *
 * Toda resposta GET bem-sucedida da API é guardada por conta. Quando a rede falha,
 * `fetchJson` devolve a última cópia salva. Nada aqui é fonte de verdade: o servidor
 * continua decidindo tudo; o cache só evita tela vazia sem internet.
 */

interface CachedResponse {
  savedAt: number;
  data: unknown;
}

/** Leituras mais velhas que isso não são mostradas (evita dados muito antigos). */
export const HTTP_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Rotas que nunca vão para o cache (sessão, segredos ou respostas de uso único). */
const NEVER_CACHE = [/^\/auth\//, /^\/admin\//, /^\/calendar\/google\/connect/, /^\/cron\//];

let store: UseStore | null = null;
let cacheScope: string | null = null;

function getStore(): UseStore | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!store) store = createStore('evolyn-offline', 'http-cache');
  return store;
}

/** Conta dona do cache. Sem conta ativa nada é lido nem gravado. */
export function setHttpCacheScope(userId: string | null): void {
  cacheScope = userId;
}

export function getHttpCacheScope(): string | null {
  return cacheScope;
}

export function isCacheablePath(path: string): boolean {
  return !NEVER_CACHE.some((pattern) => pattern.test(path));
}

function cacheKey(scope: string, path: string): string {
  return `${scope}::${path}`;
}

export async function writeHttpCache(path: string, data: unknown): Promise<void> {
  const scope = cacheScope;
  const target = getStore();
  if (!scope || !target || !isCacheablePath(path)) return;
  try {
    await set(cacheKey(scope, path), { savedAt: Date.now(), data } satisfies CachedResponse, target);
  } catch {
    // Armazenamento cheio ou bloqueado: o app segue funcionando online.
  }
}

export async function readHttpCache<T>(path: string): Promise<{ data: T; savedAt: number } | null> {
  const scope = cacheScope;
  const target = getStore();
  if (!scope || !target || !isCacheablePath(path)) return null;
  try {
    const entry = (await get(cacheKey(scope, path), target)) as CachedResponse | undefined;
    if (!entry || Date.now() - entry.savedAt > HTTP_CACHE_MAX_AGE_MS) return null;
    return { data: entry.data as T, savedAt: entry.savedAt };
  } catch {
    return null;
  }
}

/** Apaga o cache de uma conta (logout) ou de todas. */
export async function clearHttpCache(userId?: string | null): Promise<void> {
  const target = getStore();
  if (!target) return;
  try {
    const all = (await keys(target)) as string[];
    const doomed = userId ? all.filter((key) => key.startsWith(`${userId}::`)) : all;
    if (doomed.length) await delMany(doomed, target);
  } catch {
    // Melhor esforço.
  }
}

/** Remove uma leitura específica, por exemplo depois de uma alteração local. */
export async function dropHttpCache(path: string): Promise<void> {
  const scope = cacheScope;
  const target = getStore();
  if (!scope || !target) return;
  try {
    await del(cacheKey(scope, path), target);
  } catch {
    // Melhor esforço.
  }
}

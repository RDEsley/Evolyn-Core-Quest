import { getToken, clearToken } from '@/lib/auth-storage';
import { mapHttpStatus, toApiError } from '@/lib/api-errors';
import { readHttpCache, writeHttpCache } from '@/offline/http-cache';
import { reportRequestOutcome } from '@/offline/network-status';

function resolveApiBase(configuredBase: string | undefined): string {
  const base = configuredBase?.trim().replace(/\/+$/, '');
  if (!base) return '/api';
  return base.endsWith('/api') ? base : `${base}/api`;
}

const API_BASE = resolveApiBase(import.meta.env.VITE_API_BASE_URL);
const REQUEST_TIMEOUT_MS = 20_000;

/** Disparado quando uma leitura veio do cache local porque a rede falhou. */
export const SERVED_FROM_CACHE_EVENT = 'evolyn:served-from-cache';

/** Confere se o servidor voltou a responder. Usado enquanto o app está marcado como offline. */
export async function probeConnection(): Promise<void> {
  try {
    await fetch(`${API_BASE}/health`, { cache: 'no-store' });
    reportRequestOutcome('reached-server');
  } catch {
    // Continua offline; a próxima tentativa decide.
  }
}

function isGet(options?: RequestInit): boolean {
  return !options?.method || options.method.toUpperCase() === 'GET';
}

export async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getToken();
  const controller = new AbortController();
  const callerSignal = options?.signal;
  const cancelFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) cancelFromCaller();
  else callerSignal?.addEventListener('abort', cancelFromCaller, { once: true });
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options?.headers,
        },
      });
    } catch (error) {
      // Cancelado por quem chamou: não é falta de internet.
      if (callerSignal?.aborted) throw error;
      reportRequestOutcome('network-failure');
      if (token && isGet(options)) {
        const cached = await readHttpCache<T>(path);
        if (cached) {
          window.dispatchEvent(
            new CustomEvent(SERVED_FROM_CACHE_EVENT, { detail: { path, savedAt: cached.savedAt } }),
          );
          return cached.data;
        }
      }
      throw error;
    }

    reportRequestOutcome('reached-server');

    if (response.status === 401) {
      clearToken();
      window.dispatchEvent(new Event('abdoria:unauthorized'));
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const serverMessage = (body as { error?: string }).error;
      const mapped = mapHttpStatus(response.status, serverMessage);
      if (typeof (body as { code?: unknown }).code === 'string') mapped.domainCode = (body as { code: string }).code;
      throw mapped;
    }

    const data = (await response.json()) as T;
    if (token && isGet(options)) void writeHttpCache(path, data);
    return data;
  } catch (error) {
    throw toApiError(error);
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', cancelFromCaller);
  }
}

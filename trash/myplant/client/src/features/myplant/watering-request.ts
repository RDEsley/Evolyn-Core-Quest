import { ApiError } from '@/lib/api-errors';

function isAmbiguousWateringFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.code === 'NETWORK' || error.code === 'TIMEOUT' || error.code === 'UNKNOWN') return true;
  return error.code === 'HTTP'
    && (error.status === 408 || error.status === 425 || error.status === 429 || (error.status ?? 0) >= 500);
}

export async function requestWateringWithRecovery<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (firstError) {
    if (!isAmbiguousWateringFailure(firstError)) throw firstError;
    return request();
  }
}

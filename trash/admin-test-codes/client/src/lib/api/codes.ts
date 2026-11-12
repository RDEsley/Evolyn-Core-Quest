import { fetchJson } from './client';
import type { AdminTestCodeResponse } from './admin';

export type RedeemCodeResponse = AdminTestCodeResponse;

export function redeemCode(code: string, executionId?: string): Promise<RedeemCodeResponse> {
  return fetchJson('/admin/test-code', {
    method: 'POST',
    body: JSON.stringify({
      code,
      ...(executionId ? { execution_id: executionId } : {}),
    }),
  });
}

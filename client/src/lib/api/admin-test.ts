import type { IUserDocument } from '@/types';
import { fetchJson } from './client';

/** Ferramentas do painel de testes (só admin; agem na própria conta). */
export const adminTestResetDay = () =>
  fetchJson<{ day_key: string; user: IUserDocument }>('/admin/test/reset-day', { method: 'POST', body: '{}' });

export const adminTestResetAccount = () =>
  fetchJson<{ user: IUserDocument }>('/admin/test/reset-account', {
    method: 'POST',
    body: JSON.stringify({ confirm: 'ZERAR' }),
  });

export const adminTestGrant = (input: { leaves?: number; golden?: number; xp?: number }) =>
  fetchJson<{ leaves: number; golden: number; xp: number; user: IUserDocument | null }>('/admin/test/grant', {
    method: 'POST',
    body: JSON.stringify(input),
  });

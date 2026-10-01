import { fetchJson } from './client';
import type { AppRatingEntry, Banimento, ReportMotivo, ReportStatus, UserRole } from '@/types';
import type { IUserDocument, LevelUpCelebration, StreakCelebration } from '@/types';

export type AdminTestCode =
  | 'levelup'
  | 'streak'
  | 'frozen'
  | 'reset'
  | 'evolucao'
  | 'meta'
  | 'missao'
  | 'folhas'
  | 'dourada';

export interface AdminTestCodeResponse {
  code: AdminTestCode;
  execution_id: string;
  replayed: boolean;
  user: IUserDocument;
  level_up: LevelUpCelebration | null;
  streak_celebration: StreakCelebration | null;
  frozen_celebration: { preserved_streak: number; frozen_days: string[] } | null;
  wallet_event: {
    currency: 'leaves' | 'golden_leaves';
    delta: number;
    balanceAfter: number;
    source: 'admin_test';
  } | null;
  activity_points_today?: number;
  activity_points_target?: number;
  activity_xp_today?: number;
  activity_xp_cap?: number;
  daily_gift_ready?: boolean;
  mission_preview_id?: string | null;
  evolution_preview?: boolean;
  day_reset?: string;
}

export function executeAdminTestCode(
  code: string,
  executionId: string,
): Promise<AdminTestCodeResponse> {
  return fetchJson('/admin/test-code', {
    method: 'POST',
    body: JSON.stringify({ code, execution_id: executionId }),
  });
}

export interface AdminUserEntry {
  id: string;
  nome: string;
  email: string;
  tag: string | null;
  role: UserRole;
  coins: number;
  gems: number;
  nivel_xp: number;
  streak_atual: number;
  banimento: Banimento | null;
  is_guest: boolean;
  created_at?: string;
}

export interface AdminOverviewResponse {
  ratings_count: number;
  ratings_distribution: Record<number, number>;
  media_estrelas: number | null;
  total_usuarios: number;
  pending_reports: number;
  pending_support: number;
  checked_at: string;
}

export interface AdminPageResponse<T> {
  page: number;
  hasMore: boolean;
  items: T[];
}

export type SupportKind = 'bug' | 'suggestion' | 'feedback';
export type SupportStatus = 'pending' | 'in_progress' | 'resolved' | 'archived';

export interface SupportMessageEntry {
  id: string;
  user_id: string;
  kind: SupportKind;
  status: SupportStatus;
  texto: string;
  metadata: {
    route?: string;
    release?: string;
    build?: string;
    platform?: 'web' | 'android' | 'ios';
    runtime?: 'web' | 'pwa' | 'capacitor';
    viewport?: { width: number; height: number };
    reduced_motion?: boolean;
    online?: boolean;
  };
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  nome?: string;
}

export interface AdminReportEntry {
  id: string;
  reporter_id: string;
  reporter_nome: string;
  reported_id: string;
  reported_nome: string;
  motivo: ReportMotivo;
  descricao: string | null;
  status: ReportStatus;
  criado_em: string;
  revisado_por: string | null;
  revisado_por_nome?: string | null;
  revisado_em: string | null;
  reported_user: AdminUserEntry | null;
}

export function getAdminOverview(): Promise<AdminOverviewResponse> {
  return fetchJson('/admin/overview');
}

export function getAdminUsers(q = '', page = 0): Promise<{ users: AdminUserEntry[]; page: number; hasMore: boolean }> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  params.set('page', String(page));
  return fetchJson(`/admin/users?${params}`);
}

export function patchAdminUser(
  id: string,
  data: Partial<{ nome: string; senha: string; coins: number; gems: number; role: UserRole }>,
): Promise<{ user: AdminUserEntry }> {
  return fetchJson(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
}

export function banAdminUser(
  id: string,
  data: { tipo: 'ban' | 'suspensao'; motivo: string; dias?: number },
): Promise<{ user: AdminUserEntry }> {
  return fetchJson(`/admin/users/${id}/ban`, { method: 'POST', body: JSON.stringify(data) });
}

export function unbanAdminUser(id: string): Promise<{ user: AdminUserEntry }> {
  return fetchJson(`/admin/users/${id}/unban`, { method: 'POST' });
}

/** Apaga a conta de outro usuário em definitivo (admin only). */
export function deleteAdminUser(id: string): Promise<{ ok: boolean }> {
  return fetchJson(`/admin/users/${id}`, { method: 'DELETE' });
}

export function getAdminReportsPendingCount(): Promise<{ count: number; pending_support: number }> {
  return fetchJson('/admin/reports/pending-count');
}

export function getAdminReports(
  status: ReportStatus | 'todos' = 'pendente',
  page = 0,
): Promise<{ reports: AdminReportEntry[]; page: number; hasMore: boolean }> {
  return fetchJson(`/admin/reports?status=${status}&page=${page}`);
}

export function getAdminRatings(page = 0): Promise<{ ratings: AppRatingEntry[]; page: number; hasMore: boolean }> {
  return fetchJson(`/admin/ratings?page=${page}`);
}

export function resolveAdminReport(
  id: string,
  status: 'revisado' | 'arquivado',
): Promise<{ report: AdminReportEntry }> {
  return fetchJson(`/admin/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export function submitAppRating(
  estrelas: number,
  comentario?: string,
): Promise<{ ok: boolean; user: import('@/types').IUserDocument }> {
  return fetchJson('/users/me/rating', {
    method: 'POST',
    body: JSON.stringify({ estrelas, comentario }),
  });
}

export function submitAppSuggestion(
  texto: string,
): Promise<{ ok: boolean; user: import('@/types').IUserDocument }> {
  return fetchJson('/users/me/suggestion', {
    method: 'POST',
    body: JSON.stringify({ texto }),
  });
}

export function submitSupportMessage(
  kind: SupportKind,
  texto: string,
  metadata?: Record<string, unknown>,
): Promise<{ ok: boolean; user: import('@/types').IUserDocument }> {
  return fetchJson('/users/me/support', {
    method: 'POST',
    body: JSON.stringify({ kind, texto, metadata }),
  });
}

export function getAdminSupport(params?: {
  status?: SupportStatus | 'all';
  kind?: SupportKind | 'all';
  page?: number;
}): Promise<{ messages: SupportMessageEntry[]; page: number; hasMore: boolean }> {
  const q = new URLSearchParams();
  if (params?.status) q.set('status', params.status);
  if (params?.kind) q.set('kind', params.kind);
  q.set('page', String(params?.page ?? 0));
  return fetchJson(`/admin/support?${q}`);
}

export function patchAdminSupport(
  id: string,
  status: SupportStatus,
): Promise<{ message: SupportMessageEntry }> {
  return fetchJson(`/admin/support/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

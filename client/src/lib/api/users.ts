import type {
  IUserDocument,
  AbTrainingProfileV2,
  MolduraId,
  OnboardingPayload,
  PublicProfile,
  UpdateUserDadosResponse,
  UserDadosSalvos,
} from '@/types';
import { fetchJson } from './client';

export interface MolduraStatusResponse {
  first: number;
  second: number;
  third: number;
  secret_items: number;
  desbloqueadas: MolduraId[];
  equipada: MolduraId | null;
}

export function getMe(): Promise<IUserDocument> {
  return fetchJson('/users/me');
}

export function getPublicProfile(userId: string): Promise<PublicProfile> {
  return fetchJson(`/users/${userId}/public`);
}

export function updateMe(
  data: Partial<Omit<IUserDocument, 'preferencias'>> & {
    preferencias?: Partial<IUserDocument['preferencias']>;
  },
): Promise<IUserDocument> {
  return fetchJson('/users/me', { method: 'PATCH', body: JSON.stringify(data) });
}

export function confirmPersonalReminderDelivery(reminderId: string, scheduledAt: string): Promise<IUserDocument> {
  return fetchJson('/users/me/lembretes/confirmar-entrega', {
    method: 'POST',
    body: JSON.stringify({ reminder_id: reminderId, scheduled_at: scheduledAt }),
  });
}

export function updateUserDados(data: Partial<UserDadosSalvos>): Promise<UpdateUserDadosResponse> {
  return fetchJson('/users/me/dados', { method: 'PATCH', body: JSON.stringify(data) });
}

export interface SavedWorkoutSlotPurchase {
  status: 'purchased' | 'already_applied';
  slot: number;
  currency: 'golden_leaves';
  amount: 1000;
  balance_after: number;
  workout_slots: number;
}

export function purchaseSavedWorkoutSlot(idempotencyKey: string): Promise<{
  purchase: SavedWorkoutSlotPurchase;
  user: IUserDocument;
}> {
  return fetchJson('/users/me/workout-slots/purchase', {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}

export function completeOnboarding(data: OnboardingPayload): Promise<IUserDocument> {
  return fetchJson('/users/me/onboarding', { method: 'PATCH', body: JSON.stringify(data) });
}

export function updateAbTrainingProfileV2(profile: AbTrainingProfileV2): Promise<IUserDocument> {
  return fetchJson('/users/me/ab-training-profile-v2', {
    method: 'PUT',
    body: JSON.stringify({ profile }),
  });
}

export function updateAbTrainingReminderV2(reminder: { enabled: boolean; time: string }): Promise<IUserDocument> {
  return fetchJson('/users/me/ab-training-profile-v2/reminder', {
    method: 'PATCH',
    body: JSON.stringify(reminder),
  });
}

export function changeName(nome: string): Promise<{ user: IUserDocument; custo_pago: number }> {
  return fetchJson('/users/me/name', { method: 'POST', body: JSON.stringify({ nome }) });
}

export function uploadProfilePhoto(dataUrl: string): Promise<{ user: IUserDocument }> {
  return fetchJson('/users/me/avatar', {
    method: 'POST',
    body: JSON.stringify({ data_url: dataUrl }),
  });
}

export function removeProfilePhoto(): Promise<{ user: IUserDocument }> {
  return fetchJson('/users/me/avatar', { method: 'DELETE' });
}

export function deleteAccount(): Promise<{ ok: boolean }> {
  return fetchJson('/users/me', { method: 'DELETE' });
}

export function grantLembreteXp(
  itemId: string,
  dayKey: string,
): Promise<{
  user: IUserDocument;
  xp_ganho: number;
  meta_points_gained: number;
  activity_points_today: number;
  activity_points_target: number;
  activity_xp_today: number;
  activity_xp_cap: number;
  duplicate: boolean;
  first_of_day: boolean;
}> {
  return fetchJson('/users/me/lembrete-xp', {
    method: 'POST',
    body: JSON.stringify({ item_id: itemId, day_key: dayKey }),
  });
}

export function getMolduraStatus(): Promise<MolduraStatusResponse> {
  return fetchJson('/users/me/molduras');
}

export function equipMoldura(moldura: MolduraId | null): Promise<{ user: IUserDocument }> {
  return fetchJson('/users/me/moldura', { method: 'POST', body: JSON.stringify({ moldura }) });
}

import { fetchJson } from './client';

export interface GoogleCalendarStatus {
  available: boolean;
  connected: boolean;
  account: string | null;
  calendar_id: string | null;
  calendar_name: string | null;
  last_synced_at: string | null;
  reconnect_required: boolean;
  preferences: GoogleCalendarPreferences;
}

export interface GoogleCalendarPreferences {
  auto_sync: boolean;
  activities: boolean;
  routines: boolean;
  workout: boolean;
  reminders: boolean;
}

export interface GoogleCalendarOption {
  id: string;
  name: string;
  primary: boolean;
  time_zone: string;
}

export interface GoogleCalendarSuggestion {
  id: string;
  title: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  all_day_date: string | null;
  recurrence: string[];
}

export const googleCalendarApi = {
  status: () => fetchJson<GoogleCalendarStatus>('/calendar/google/status'),
  connect: () =>
    fetchJson<{ authorization_url: string }>('/calendar/google/connect', {
      method: 'POST',
      body: '{}',
    }),
  calendars: () => fetchJson<GoogleCalendarOption[]>('/calendar/google/calendars'),
  select: (calendarId: string) =>
    fetchJson<GoogleCalendarOption>('/calendar/google/calendar', {
      method: 'PUT',
      body: JSON.stringify({ calendar_id: calendarId }),
    }),
  preferences: (preferences: GoogleCalendarPreferences) =>
    fetchJson<GoogleCalendarStatus>('/calendar/google/preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences),
    }),
  sync: () => fetchJson('/calendar/google/sync', { method: 'POST', body: '{}' }),
  syncIfStale: () =>
    fetchJson<{ skipped: boolean; reason?: string }>('/calendar/google/sync-if-stale', { method: 'POST', body: '{}' }),
  suggestions: () => fetchJson<GoogleCalendarSuggestion[]>('/calendar/google/suggestions'),
  dismiss: (id: string) =>
    fetchJson(`/calendar/google/suggestions/${id}/dismiss`, {
      method: 'POST',
      body: '{}',
    }),
  convert: (id: string, type: 'activity' | 'routine' | 'reminder') =>
    fetchJson(`/calendar/google/suggestions/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),
  disconnect: () => fetchJson('/calendar/google', { method: 'DELETE' }),
};

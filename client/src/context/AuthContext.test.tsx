import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useContext, useEffect, type ContextType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext';
import { AuthContext } from './auth-context';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(), clearToken: vi.fn(), clearNotifications: vi.fn(), sync: vi.fn(),
  unsubscribe: vi.fn(), clearAccount: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ getMe: vi.fn().mockResolvedValue({ id: 'user-1' }), login: vi.fn(), register: vi.fn(), logoutApi: mocks.logout }));
vi.mock('@/lib/auth-storage', () => ({ getToken: () => 'valid-token', clearToken: mocks.clearToken, setToken: vi.fn(), setSavedEmail: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@/lib/platform/notification-scheduler', () => ({ clearDeliveredSystemNotifications: mocks.clearNotifications, notificationScheduler: { sync: mocks.sync } }));
vi.mock('@/lib/platform/web-push', () => ({ removeWebPushSubscription: mocks.unsubscribe }));
vi.mock('@/lib/sounds', () => ({ setSfxPack: vi.fn(), setSoundSettings: vi.fn() }));
vi.mock('@/lib/user-dados', () => ({ clearLegacyLocalData: vi.fn() }));
vi.mock('@/lib/reminder-sources', () => ({ clearReminderSources: mocks.clearAccount }));
vi.mock('@/lib/workout-session-storage', () => ({ webWorkoutSessionStorage: { clear: vi.fn() } }));
vi.mock('@/lib/workout-duration', () => ({ clearWorkoutDurationSession: vi.fn() }));

let context: NonNullable<ContextType<typeof AuthContext>>;
function Consumer() {
  const value = useContext(AuthContext);
  useEffect(() => { if (value) context = value; }, [value]);
  if (!value) throw new Error('Missing auth provider');
  return <span>{value.loading ? 'loading' : value.user?.id ?? 'signed-out'}</span>;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.logout.mockResolvedValue({ ok: true });
  mocks.clearNotifications.mockResolvedValue(undefined);
  mocks.sync.mockResolvedValue(undefined);
  mocks.unsubscribe.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('logout cleanup and server revocation', () => {
  it('still attempts server logout when notification cleanup fails', async () => {
    mocks.clearNotifications.mockRejectedValue(new Error('Native notification cleanup unavailable'));
    mocks.sync.mockRejectedValue(new Error('Schedule cleanup unavailable'));
    mocks.unsubscribe.mockRejectedValue(new Error('Push cleanup unavailable'));
    render(<AuthProvider><Consumer /></AuthProvider>);
    await waitFor(() => expect(context.user?.id).toBe('user-1'));
    await act(async () => { await context.logout(); });
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(mocks.clearToken).toHaveBeenCalledOnce();
    expect(context.user).toBeNull();
  });
  it('clears local state while propagating a failed remote revocation', async () => {
    mocks.logout.mockRejectedValue(new Error('Server unavailable'));
    render(<AuthProvider><Consumer /></AuthProvider>);
    await waitFor(() => expect(context.user?.id).toBe('user-1'));
    await act(async () => { await expect(context.logout()).rejects.toThrow('Server unavailable'); });
    expect(mocks.clearToken).toHaveBeenCalledOnce();
    expect(mocks.clearAccount).toHaveBeenCalledOnce();
    expect(context.user).toBeNull();
  });
});

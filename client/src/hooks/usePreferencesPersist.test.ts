import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePreferencesPersist } from './usePreferencesPersist';
import type { PersonalizedReminder } from '@shared/reminders';

const mocks = vi.hoisted(() => ({
  user: { id: 'qa', preferencias: { notificacoes_opt_out: false, lembretes_personalizados: ['old-snapshot'] as unknown[] } },
  update: vi.fn(), confirm: vi.fn(), applyAuth: vi.fn(), applyApp: vi.fn(), refresh: vi.fn(), toast: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ updateMe: mocks.update, confirmPersonalReminderDelivery: mocks.confirm }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.toast }));
vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ user: mocks.user, applyUser: mocks.applyApp, refresh: mocks.refresh }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ applyUser: mocks.applyAuth }) }));

describe('partial notification preference persistence', () => {
  let account = 0;
  const once: PersonalizedReminder = {
    version: 2, id: 'delivered-a', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
    sound: 'silent', enabled: true, schedule: { kind: 'once', at: '2026-10-01T15:00:00.000Z' },
    createdAt: '2026-10-01T14:00:00.000Z', updatedAt: '2026-10-01T14:00:00.000Z',
  };
  beforeEach(() => {
    mocks.user = { id: `qa-${++account}`, preferencias: { notificacoes_opt_out: false, lembretes_personalizados: ['old-snapshot'] } };
    mocks.applyAuth.mockReset();
    mocks.applyApp.mockReset();
    mocks.refresh.mockReset().mockResolvedValue(undefined);
    mocks.toast.mockReset();
    mocks.confirm.mockReset();
    mocks.update.mockReset().mockResolvedValue({
      ...mocks.user, preferencias: { notificacoes_opt_out: true, lembretes_personalizados: ['new-server-reminder'] },
    });
  });
  it.each(['persist', 'persistStrict'] as const)('%s sends only the changed fields and accepts newer server reminders', async (method) => {
    const { result } = renderHook(() => usePreferencesPersist());
    await act(async () => result.current[method]({ notificacoes_opt_out: true }));
    expect(mocks.update).toHaveBeenCalledWith({ preferencias: { notificacoes_opt_out: true } });
    expect(mocks.applyAuth).toHaveBeenLastCalledWith(expect.objectContaining({
      preferencias: { notificacoes_opt_out: true, lembretes_personalizados: ['new-server-reminder'] },
    }));
  });

  it('reports an earlier failed reminder patch while preserving a newer successful preference patch', async () => {
    mocks.update.mockRejectedValueOnce(new Error('Falha de ativação')).mockResolvedValueOnce({
      ...mocks.user,
      preferencias: { ...mocks.user.preferencias, music_volume: 0.4 },
    });
    const { result } = renderHook(() => usePreferencesPersist());
    await act(async () => {
      const activation = result.current.persist({ lembretes_personalizados: ['new-reminder'] });
      const volume = result.current.persist({ music_volume: 0.4 });
      await Promise.all([activation, volume]);
    });
    expect(mocks.update.mock.calls.map(([payload]) => payload)).toEqual([
      { preferencias: { lembretes_personalizados: ['new-reminder'] } },
      { preferencias: { music_volume: 0.4 } },
    ]);
    expect(mocks.toast).toHaveBeenCalledWith('Falha de ativação', { variant: 'error' });
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.applyAuth).toHaveBeenLastCalledWith(expect.objectContaining({
      preferencias: { ...mocks.user.preferencias, music_volume: 0.4 },
    }));
  });

  it.each(['persist', 'persistStrict'] as const)('rebases %s captured during pending ACK without reactivating the delivered reminder', async (method) => {
    const other = { ...once, id: 'edited-b' };
    mocks.user.preferencias.lembretes_personalizados = [once, other];
    let stored = mocks.user.preferencias;
    let finish!: () => void;
    mocks.confirm.mockImplementation(() => new Promise((resolve) => {
      finish = () => {
        stored = { ...stored, lembretes_personalizados: [{ ...once, enabled: false, updatedAt: '2026-10-01T15:01:00.000Z' }, other] };
        resolve({ ...mocks.user, preferencias: stored });
      };
    }));
    mocks.update.mockImplementation(async ({ preferencias }) => {
      stored = { ...stored, ...preferencias };
      return { ...mocks.user, preferencias: stored };
    });
    const { result } = renderHook(() => usePreferencesPersist());
    await act(async () => {
      const ack = result.current.confirmReminderDelivery(once.id, '2026-10-01T15:00:00.000Z');
      await Promise.resolve();
      await Promise.resolve();
      const edit = result.current[method]({
        lembretes_personalizados: [once, { ...other, title: 'Título editado', updatedAt: '2026-10-01T15:02:00.000Z' }],
      });
      finish();
      await Promise.all([ack, edit]);
    });
    expect(mocks.confirm).toHaveBeenCalledExactlyOnceWith(once.id, '2026-10-01T15:00:00.000Z');
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ preferencias: { lembretes_personalizados: [
      expect.objectContaining({ id: once.id, enabled: false }),
      expect.objectContaining({ id: other.id, title: 'Título editado' }),
    ] } });
    expect(mocks.applyAuth).toHaveBeenLastCalledWith(expect.objectContaining({ preferencias: stored }));
  });

  it.each(['same instant', 'new instant'] as const)('preserves an explicit rearm with %s while ACK is pending', async (kind) => {
    mocks.user.preferencias.lembretes_personalizados = [once];
    let finish!: (value: unknown) => void;
    mocks.confirm.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => usePreferencesPersist());
    const rearmed: PersonalizedReminder = {
      ...once, updatedAt: '2027-10-01T15:02:00.000Z',
      schedule: kind === 'new instant' ? { kind: 'once', at: '2026-10-02T15:00:00.000Z' } : once.schedule,
    };
    await act(async () => {
      const ack = result.current.confirmReminderDelivery(once.id, '2026-10-01T15:00:00.000Z');
      await Promise.resolve();
      await Promise.resolve();
      const edit = result.current.persist({ lembretes_personalizados: [rearmed] });
      finish({ ...mocks.user, preferencias: { ...mocks.user.preferencias, lembretes_personalizados: [{ ...once, enabled: false }] } });
      await Promise.all([ack, edit]);
    });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ preferencias: { lembretes_personalizados: [rearmed] } });
  });

  it('discards receipts and pending ACK responses after switching accounts', async () => {
    mocks.user.preferencias.lembretes_personalizados = [once];
    let finish!: (value: unknown) => void;
    mocks.confirm.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const { result, rerender } = renderHook(() => usePreferencesPersist());
    let ack!: Promise<void>;
    await act(async () => {
      ack = result.current.confirmReminderDelivery(once.id, '2026-10-01T15:00:00.000Z');
      await Promise.resolve();
      await Promise.resolve();
    });
    const old = mocks.user;
    mocks.user = { id: 'another-account', preferencias: { notificacoes_opt_out: false, lembretes_personalizados: [once] } };
    rerender();
    mocks.applyAuth.mockClear();
    await act(async () => {
      finish({ ...old, preferencias: { ...old.preferencias, lembretes_personalizados: [{ ...once, enabled: false }] } });
      await ack;
    });
    expect(mocks.applyAuth).not.toHaveBeenCalled();
    await act(async () => result.current.persist({ lembretes_personalizados: [once] }));
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ preferencias: { lembretes_personalizados: [once] } });
  });
});

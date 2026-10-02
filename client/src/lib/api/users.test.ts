import { describe, expect, it, vi } from 'vitest';
import { confirmPersonalReminderDelivery } from './users';

const mocks = vi.hoisted(() => ({ fetch: vi.fn().mockResolvedValue({ id: 'qa' }) }));
vi.mock('./client', () => ({ fetchJson: mocks.fetch }));

describe('personal reminder delivery API', () => {
  it('sends only the reminder and original scheduled instant to the authenticated endpoint', async () => {
    await confirmPersonalReminderDelivery('once-qa', '2026-10-01T12:00:00-03:00');
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith('/users/me/lembretes/confirmar-entrega', {
      method: 'POST',
      body: JSON.stringify({ reminder_id: 'once-qa', scheduled_at: '2026-10-01T12:00:00-03:00' }),
    });
  });
});

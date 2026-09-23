import { describe, expect, it } from 'vitest';
import { idempotencyKeyToUuid } from '../../shared/utils/idempotency.js';

describe('idempotencyKeyToUuid', () => {
  it('converte uma chave de ocorrÃªncia num UUID estÃ¡vel e vÃ¡lido', async () => {
    const key = 'activity-notification:activity:abc:08:00:2026-09-23';
    const value = await idempotencyKeyToUuid(key);
    expect(await idempotencyKeyToUuid(key)).toBe(value);
    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeRedeemCode } from '../src/data/code-registry.js';
import { REDEEM_INVALID_FOR_ACCOUNT } from '../src/services/code-redeem.js';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('admin-only QA codes', () => {
  it('does not expose a public redemption route or UI', () => {
    const page = read('client/src/pages/SettingsPage.tsx');
    expect(page).toContain("user?.role === 'admin'");
    expect(page).toContain('Códigos de teste');
    expect(read('server/src/app.ts')).not.toContain("app.use('/api/codes'");
    expect(read('client/src/lib/api/codes.ts')).toContain("'/admin/test-code'");
  });

  it('contains no former public promo registry', () => {
    const registry = read('server/src/data/code-registry.ts');
    for (const code of ['abdoria', 'discord', 'hexa2026']) expect(registry).not.toContain(code);
    expect(normalizeRedeemCode(' LEVELUP ')).toBe('levelup');
  });

  it('keeps non-admin failures generic', () => {
    const service = read('server/src/services/code-redeem.ts');
    expect(service).toContain(REDEEM_INVALID_FOR_ACCOUNT);
    expect(service).toContain("!== 'admin'");
    expect(service).not.toMatch(/Apenas administradores/);
  });
});

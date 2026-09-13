import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findPublicCodeDefinition,
  isPublicCodeActive,
  resolveCodeAccess,
} from '../src/data/code-registry.js';
import { REDEEM_INVALID_FOR_ACCOUNT } from '../src/services/code-redeem.js';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('code redeem (public UI, server policy)', () => {
  it('shows Resgatar código for any authenticated user on Settings', () => {
    const page = read('client/src/pages/SettingsPage.tsx');
    expect(page).toContain('Resgatar código');
    expect(page).toContain('RedeemCodeSection');
    expect(page).not.toContain('AdminTestCodeSection');
    expect(page).not.toMatch(/role\s*===\s*'admin'/);
    const section = read('client/src/components/settings/RedeemCodeSection.tsx');
    expect(section).not.toContain('admin_only');
    expect(section).not.toMatch(/ADMIN_TEST_CODES|Somente ADM/);
  });

  it('mounts POST /api/codes/redeem with auth and rate limit', () => {
    expect(read('server/src/app.ts')).toContain("app.use('/api/codes', codesRouter)");
    const route = read('server/src/routes/codes.ts');
    expect(route).toContain('requireAuth');
    expect(route).toContain("bucket: 'code-redeem'");
  });

  it('keeps legacy public promos disabled in the registry', () => {
    for (const code of ['abdoria', 'discord', 'hexa2026']) {
      const definition = findPublicCodeDefinition(code);
      expect(definition?.access).toBe('public');
      expect(definition?.enabled).toBe(false);
      expect(resolveCodeAccess(code)).toBe('public');
      expect(isPublicCodeActive(definition!, '2026-09-12')).toBe(false);
    }
  });

  it('classifies QA tools as admin_only', () => {
    expect(resolveCodeAccess('levelup')).toBe('admin_only');
    expect(resolveCodeAccess('dourada')).toBe('admin_only');
    expect(resolveCodeAccess('unknown-promo')).toBeNull();
  });

  it('rejects non-admin attempts on admin_only codes with a generic message', () => {
    const service = read('server/src/services/code-redeem.ts');
    expect(service).toContain(REDEEM_INVALID_FOR_ACCOUNT);
    expect(service).toContain("access === 'admin_only'");
    expect(service).not.toMatch(/Apenas administradores/);
  });
});

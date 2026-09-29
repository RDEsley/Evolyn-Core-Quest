import { describe, expect, it } from 'vitest';
import {
  AdminInputError,
  canModerateTarget,
  normalizeAdminSearch,
  parseAdminBanInput,
  parseAdminPage,
  parseAdminUserPatch,
  sanitizeSupportMetadata,
} from '../src/utils/admin-validation.js';

describe('admin request validation', () => {
  it('accepts bounded integer pages and rejects malformed or excessive offsets', () => {
    expect(parseAdminPage(undefined)).toBe(0);
    expect(parseAdminPage('12')).toBe(12);
    expect(() => parseAdminPage('-1')).toThrow(AdminInputError);
    expect(() => parseAdminPage('1.5')).toThrow(AdminInputError);
    expect(() => parseAdminPage('10001')).toThrow(AdminInputError);
  });

  it('normalizes searchable text without leaving PostgREST filter operators', () => {
    expect(normalizeAdminSearch(' #Ána,role.eq.admin (Teste) ')).toBe('Ánarole.eq.admin Teste');
    expect(normalizeAdminSearch('richard+qa@evolyn.app')).toBe('richard+qa@evolyn.app');
    expect(() => normalizeAdminSearch('x'.repeat(101))).toThrow(AdminInputError);
  });

  it('accepts only explicit account fields with bounded integer balances', () => {
    expect(parseAdminUserPatch({ nome: '  Joana  ', coins: 10, gems: 0, role: 'moderador' })).toEqual({
      nome: 'Joana', coins: 10, gems: 0, role: 'moderador',
    });
    expect(() => parseAdminUserPatch({ role: 'admin', is_guest: true })).toThrow(AdminInputError);
    expect(() => parseAdminUserPatch({ gems: -1 })).toThrow(AdminInputError);
    expect(() => parseAdminUserPatch({ coins: 1.2 })).toThrow(AdminInputError);
    expect(() => parseAdminUserPatch({ coins: Number.MAX_SAFE_INTEGER })).toThrow(AdminInputError);
    expect(() => parseAdminUserPatch({ nome: '   ' })).toThrow(AdminInputError);
    expect(() => parseAdminUserPatch({})).toThrow(AdminInputError);
  });

  it('validates punishment reason and suspension duration before mutation', () => {
    expect(parseAdminBanInput({ tipo: 'suspensao', motivo: 'Spam repetido', dias: 7 })).toEqual({
      tipo: 'suspensao', motivo: 'Spam repetido', dias: 7,
    });
    expect(() => parseAdminBanInput({ tipo: 'suspensao', motivo: 'Spam', dias: 1.5 })).toThrow(AdminInputError);
    expect(() => parseAdminBanInput({ tipo: 'ban', motivo: 'ok', role: 'admin' })).toThrow(AdminInputError);
  });
});

describe('moderation boundaries', () => {
  const admin = { id: 'admin-id', role: 'admin' as const };
  const moderator = { id: 'moderator-id', role: 'moderador' as const };

  it('lets staff act only on allowed targets and always blocks self-moderation', () => {
    expect(canModerateTarget(moderator, { id: 'user-id', role: 'user' })).toBe(true);
    expect(canModerateTarget(moderator, { id: 'other-mod', role: 'moderador' })).toBe(false);
    expect(canModerateTarget(moderator, { id: 'root', role: 'admin' })).toBe(false);
    expect(canModerateTarget(moderator, moderator)).toBe(false);
    expect(canModerateTarget(admin, { id: 'other-mod', role: 'moderador' })).toBe(true);
    expect(canModerateTarget(admin, { id: 'root', role: 'admin' })).toBe(false);
    expect(canModerateTarget(admin, admin)).toBe(false);
  });
});

describe('support metadata privacy', () => {
  it('keeps only bounded technical fields and drops arbitrary or secret-like values', () => {
    expect(sanitizeSupportMetadata({
      route: '/treino?email=private@example.com#section',
      release: '0.8.1',
      build: 'a1b2c3d4',
      platform: 'ios',
      runtime: 'pwa',
      viewport: { width: 390, height: 844 },
      reduced_motion: true,
      online: false,
      token: 'never-store-this',
      cookie: 'secret',
      form_fields: { password: 'secret' },
    })).toEqual({
      route: '/treino',
      release: '0.8.1',
      build: 'a1b2c3d4',
      platform: 'ios',
      runtime: 'pwa',
      viewport: { width: 390, height: 844 },
      reduced_motion: true,
      online: false,
    });
  });
});

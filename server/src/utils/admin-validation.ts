import { NOME_MAX_LENGTH, NOME_MIN_LENGTH, type UserRole } from '../types/index.js';

export class AdminInputError extends Error {
  readonly status = 400;
}

export const ADMIN_PAGE_SIZE = 25;
const MAX_ADMIN_PAGE = 10_000;
const MAX_ADMIN_BALANCE = 1_000_000_000;

export function parseAdminPage(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) {
    throw new AdminInputError('Página inválida.');
  }
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 0 || page > MAX_ADMIN_PAGE) {
    throw new AdminInputError('Página fora do limite.');
  }
  return page;
}

/** Removes PostgREST filter syntax while keeping ordinary names, tags and emails searchable. */
export function normalizeAdminSearch(value: unknown, maxLength = 100): string {
  if (typeof value !== 'string') throw new AdminInputError('Busca inválida.');
  if (value.length > maxLength) throw new AdminInputError('Busca muito longa.');
  return value
    .normalize('NFKC')
    .trim()
    .replace(/[^\p{L}\p{N}@.+\- ]/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, maxLength);
}

export function isAdminUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function assertAdminUuid(value: unknown): asserts value is string {
  if (!isAdminUuid(value)) throw new AdminInputError('Identificador inválido.');
}

export interface AdminUserPatch {
  nome?: string;
  senha?: string;
  coins?: number;
  gems?: number;
  role?: UserRole;
}

export function parseAdminUserPatch(value: unknown): AdminUserPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AdminInputError('Dados da conta inválidos.');
  }
  const body = value as Record<string, unknown>;
  const allowed = new Set(['nome', 'senha', 'coins', 'gems', 'role']);
  if (Object.keys(body).some((key) => !allowed.has(key))) {
    throw new AdminInputError('Campo de conta não permitido.');
  }
  const patch: AdminUserPatch = {};

  if ('nome' in body) {
    if (typeof body.nome !== 'string') throw new AdminInputError('Nome inválido.');
    const nome = body.nome.trim();
    if (nome.length < NOME_MIN_LENGTH || nome.length > NOME_MAX_LENGTH) {
      throw new AdminInputError(`Nome deve ter de ${NOME_MIN_LENGTH} a ${NOME_MAX_LENGTH} caracteres.`);
    }
    patch.nome = nome;
  }
  if ('senha' in body) {
    if (typeof body.senha !== 'string' || body.senha.length < 8 || body.senha.length > 128) {
      throw new AdminInputError('A nova senha deve ter de 8 a 128 caracteres.');
    }
    patch.senha = body.senha;
  }
  for (const field of ['coins', 'gems'] as const) {
    if (!(field in body)) continue;
    const amount = body[field];
    if (
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > MAX_ADMIN_BALANCE
    ) {
      throw new AdminInputError(`${field === 'coins' ? 'Folhas' : 'Folhas douradas'} deve ser um inteiro entre 0 e ${MAX_ADMIN_BALANCE}.`);
    }
    patch[field] = amount;
  }
  if ('role' in body) {
    if (body.role !== 'user' && body.role !== 'moderador' && body.role !== 'admin') {
      throw new AdminInputError('Papel inválido.');
    }
    patch.role = body.role;
  }
  if (Object.keys(patch).length === 0) throw new AdminInputError('Nenhuma alteração informada.');
  return patch;
}

export interface AdminBanInput {
  tipo: 'ban' | 'suspensao';
  motivo: string;
  dias?: number;
}

export function parseAdminBanInput(value: unknown): AdminBanInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AdminInputError('Dados de moderação inválidos.');
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !['tipo', 'motivo', 'dias'].includes(key))) {
    throw new AdminInputError('Campo de moderação não permitido.');
  }
  if (body.tipo !== 'ban' && body.tipo !== 'suspensao') {
    throw new AdminInputError('Tipo inválido (ban ou suspensao).');
  }
  if (typeof body.motivo !== 'string') throw new AdminInputError('Informe o motivo.');
  const motivo = body.motivo.trim();
  if (!motivo || motivo.length > 300) throw new AdminInputError('Motivo deve ter de 1 a 300 caracteres.');
  if (body.tipo === 'ban') return { tipo: body.tipo, motivo };
  if (!Number.isSafeInteger(body.dias) || Number(body.dias) < 1 || Number(body.dias) > 365) {
    throw new AdminInputError('Suspensão exige duração inteira de 1 a 365 dias.');
  }
  return { tipo: body.tipo, motivo, dias: Number(body.dias) };
}

export function canModerateTarget(
  actor: { id: string; role: UserRole },
  target: { id: string; role: UserRole },
): boolean {
  if (actor.id === target.id || target.role === 'admin') return false;
  return actor.role !== 'moderador' || target.role === 'user';
}

export interface SafeSupportMetadata extends Record<string, unknown> {
  route?: string;
  release?: string;
  build?: string;
  platform?: 'web' | 'android' | 'ios';
  runtime?: 'web' | 'pwa' | 'capacitor';
  viewport?: { width: number; height: number };
  reduced_motion?: boolean;
  online?: boolean;
}

/** Stores and exposes only low-risk technical fields; never forwards arbitrary client JSON. */
export function sanitizeSupportMetadata(value: unknown): SafeSupportMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const safe: SafeSupportMetadata = {};

  if (typeof source.route === 'string') {
    const route = source.route.split(/[?#]/, 1)[0];
    if (route.length <= 120 && /^\/[\p{L}\p{N}/_-]*$/u.test(route)) safe.route = route;
  }
  if (typeof source.release === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[a-zA-Z0-9.-]{1,32})?$/.test(source.release)) {
    safe.release = source.release;
  }
  if (typeof source.build === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(source.build)) {
    safe.build = source.build;
  }
  if (source.platform === 'web' || source.platform === 'android' || source.platform === 'ios') {
    safe.platform = source.platform;
  }
  if (source.runtime === 'web' || source.runtime === 'pwa' || source.runtime === 'capacitor') {
    safe.runtime = source.runtime;
  }
  if (source.viewport && typeof source.viewport === 'object' && !Array.isArray(source.viewport)) {
    const viewport = source.viewport as Record<string, unknown>;
    const width = viewport.width;
    const height = viewport.height;
    if (
      typeof width === 'number' && Number.isSafeInteger(width) && width >= 200 && width <= 10_000 &&
      typeof height === 'number' && Number.isSafeInteger(height) && height >= 200 && height <= 10_000
    ) {
      safe.viewport = { width, height };
    }
  }
  if (typeof source.reduced_motion === 'boolean') safe.reduced_motion = source.reduced_motion;
  if (typeof source.online === 'boolean') safe.online = source.online;
  return safe;
}

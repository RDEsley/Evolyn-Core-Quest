import { getDb } from '../db.js';

const MAX_BYTES = 1_500_000;

export interface ParsedAvatarUpload {
  buffer: Buffer;
  contentType: string;
}

/** Valida e decodifica um data URL de imagem (jpeg/png/webp, até 1,5MB). */
export function parseAvatarDataUrl(dataUrl: unknown): ParsedAvatarUpload | { error: string } {
  if (typeof dataUrl !== 'string') return { error: 'Imagem inválida.' };
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return { error: 'Formato de imagem não suportado (use JPEG, PNG ou WebP).' };

  const [, contentType, base64] = match;
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.byteLength === 0) return { error: 'Imagem vazia.' };
  if (buffer.byteLength > MAX_BYTES) {
    return { error: 'Imagem muito grande (máx. 1,5MB após compressão).' };
  }

  return { buffer, contentType };
}

function publicOrigin(): string {
  return (process.env.PUBLIC_APP_URL?.trim() || 'https://evolyn-core-quest.vercel.app').replace(/\/+$/, '');
}

/** Grava a foto de perfil e retorna a URL pública (com cache-buster). */
export async function uploadAvatar(userId: string, upload: ParsedAvatarUpload): Promise<string> {
  const { error } = await getDb().from('profile_avatars').upsert({
    user_id: userId,
    content_type: upload.contentType,
    data: `\\x${upload.buffer.toString('hex')}`,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Falha no upload da foto: ${error.message}`);
  return `${publicOrigin()}/api/avatars/${userId}?v=${Date.now()}`;
}

export async function readAvatar(userId: string): Promise<{ contentType: string; data: Buffer } | null> {
  const { data, error } = await getDb()
    .from('profile_avatars')
    .select('content_type,data')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { contentType: String(data.content_type), data: Buffer.from(String(data.data).slice(2), 'hex') };
}

export async function removeAvatar(userId: string): Promise<void> {
  const { error } = await getDb().from('profile_avatars').delete().eq('user_id', userId);
  if (error) throw error;
}

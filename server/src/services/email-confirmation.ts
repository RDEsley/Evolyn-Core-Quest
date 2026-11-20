import { createClient } from '@supabase/supabase-js';
import { getSupabase } from '../db.js';

export interface EmailStatus {
  verified: boolean;
  required: boolean;
  /** false enquanto o envio de código não está configurado (template + SMTP no Supabase). */
  available: boolean;
}

/** Só liga com EMAIL_VERIFICATION_ENABLED=true, depois de configurar o template e o SMTP no Supabase. */
export function emailVerificationEnabled(): boolean {
  return process.env.EMAIL_VERIFICATION_ENABLED === 'true';
}

function authClient() {
  const url = process.env.SUPABASE_URL?.trim() ?? '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  if (!url || !key) throw new Error('Supabase não configurado.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function getEmailStatus(userId: string): Promise<EmailStatus> {
  const { data, error } = await getSupabase()
    .from('email_verification_status')
    .select('required,verified_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  const available = emailVerificationEnabled();
  return { verified: Boolean(data?.verified_at), required: available && data?.required === true, available };
}

/** Marca a conta recém-criada como "precisa verificar". Falha aqui não pode impedir o cadastro. */
export async function markEmailVerificationRequired(userId: string): Promise<void> {
  if (!emailVerificationEnabled()) return;
  const { error } = await getSupabase()
    .from('email_verification_status')
    .upsert({ user_id: userId, required: true, updated_at: new Date().toISOString() });
  if (error) console.error('markEmailVerificationRequired error:', error);
}

/** Pede ao Supabase Auth que envie o código de 6 dígitos para o email. */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await authClient().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw Object.assign(new Error(error.message), { status: error.status ?? 502 });
}

/** Confere o código; se certo, grava a verificação e apaga o usuário temporário do Supabase Auth. */
export async function confirmEmailCode(userId: string, email: string, code: string): Promise<boolean> {
  const client = authClient();
  const { data, error } = await client.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
  if (error || !data.user) return false;
  const now = new Date().toISOString();
  const { error: saveError } = await getSupabase()
    .from('email_verification_status')
    .upsert({ user_id: userId, verified_at: now, updated_at: now });
  if (saveError) throw saveError;
  // O Supabase Auth serviu só para conferir o código: não deixa conta paralela para trás.
  await client.auth.admin.deleteUser(data.user.id).catch(() => undefined);
  return true;
}

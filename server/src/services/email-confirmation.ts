import { getDb } from '../db.js';

export interface EmailStatus {
  verified: boolean;
  required: boolean;
  /** false enquanto não houver um provedor de envio de código configurado. */
  available: boolean;
}

/** O envio de código dependia do Supabase Auth e nunca foi ligado; volta quando houver um provedor de email. */
export async function getEmailStatus(userId: string): Promise<EmailStatus> {
  const { data, error } = await getDb()
    .from('email_verification_status')
    .select('verified_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return { verified: Boolean(data?.verified_at), required: false, available: false };
}

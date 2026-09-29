import { getSupabase } from '../db.js';
import type { AppRatingEntry } from '../types/index.js';

export const Ratings = {
  /** Uma avaliação por usuário — reenviar substitui a anterior. */
  async upsert(userId: string, estrelas: number, comentario: string | null): Promise<void> {
    const sb = getSupabase();
    const { error } = await sb.from('app_ratings').upsert(
      {
        user_id: userId,
        estrelas,
        comentario,
        atualizada_em: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    if (error) throw error;
  },

  async summary(): Promise<{ total: number; average: number | null; distribution: Record<number, number> }> {
    const sb = getSupabase();
    const distribution = Object.fromEntries([1, 2, 3, 4, 5].map((stars) => [stars, 0]));
    const counts = await Promise.all(
      [1, 2, 3, 4, 5].map(async (stars) => {
        const { count, error } = await sb
          .from('app_ratings')
          .select('id', { count: 'exact', head: true })
          .eq('estrelas', stars);
        if (error) throw error;
        return { stars, count: count ?? 0 };
      }),
    );
    for (const { stars, count } of counts) distribution[stars] = count;
    const total = counts.reduce((sum, item) => sum + item.count, 0);
    const weighted = counts.reduce((sum, item) => sum + item.stars * item.count, 0);
    return {
      total,
      average: total > 0 ? Math.round((weighted / total) * 10) / 10 : null,
      distribution,
    };
  },

  async listPage(offset: number, limit: number): Promise<{ items: AppRatingEntry[]; hasMore: boolean }> {
    const { data, error } = await getSupabase()
      .from('app_ratings')
      .select('id, user_id, estrelas, comentario, criada_em, profiles(nome)')
      .order('criada_em', { ascending: false })
      .order('id', { ascending: true })
      .range(offset, offset + limit);
    if (error) throw error;
    const rows = data ?? [];
    const items = rows.slice(0, limit).map((row) => {
      const profile = (row as { profiles?: { nome?: string } | { nome?: string }[] }).profiles;
      const nome = Array.isArray(profile) ? profile[0]?.nome : profile?.nome;
      return {
        id: String(row.id),
        user_id: String(row.user_id),
        nome: nome ?? 'Jogador',
        estrelas: Number(row.estrelas),
        comentario: (row.comentario as string | null) ?? null,
        criada_em: String(row.criada_em),
      };
    });
    return { items, hasMore: rows.length > limit };
  },
};

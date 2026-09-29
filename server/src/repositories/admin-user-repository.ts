import { getSupabase } from '../db.js';
import type { Banimento, UserRole } from '../types/index.js';
import { normalizeAdminSearch } from '../utils/admin-validation.js';

export interface AdminUserSummary {
  id: string;
  nome: string;
  email: string;
  tag: string | null;
  role: UserRole;
  coins: number;
  gems: number;
  nivel_xp: number;
  streak_atual: number;
  banimento: Banimento | null;
  is_guest: boolean;
  created_at: string;
}

type AdminProfileRow = {
  id: string;
  nome: string;
  email: string;
  tag?: string | null;
  role?: UserRole | null;
  gems?: number | null;
  banimento?: Banimento | null;
  is_guest: boolean;
  is_demo_npc: boolean;
  cosmeticos?: { moedas?: number | null } | null;
  gamificacao?: { nivel_xp?: number | null; streak_atual?: number | null } | null;
  created_at: string;
};

const ADMIN_USER_SELECT =
  'id, nome, email, tag, role, gems, banimento, is_guest, is_demo_npc, cosmeticos, gamificacao, created_at';

function mapAdminUser(row: AdminProfileRow): AdminUserSummary {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email,
    tag: row.tag ?? null,
    role: row.role ?? 'user',
    coins: Number(row.cosmeticos?.moedas ?? 0),
    gems: Number(row.gems ?? 0),
    nivel_xp: Number(row.gamificacao?.nivel_xp ?? 0),
    streak_atual: Number(row.gamificacao?.streak_atual ?? 0),
    banimento: row.banimento ?? null,
    is_guest: row.is_guest,
    created_at: row.created_at,
  };
}

export const AdminUsers = {
  async count(): Promise<number> {
    const { count, error } = await getSupabase()
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_demo_npc', false);
    if (error) throw error;
    return count ?? 0;
  },

  async listPage(query: string, offset: number, limit: number): Promise<AdminUserSummary[]> {
    const q = normalizeAdminSearch(query);
    if (query.trim() && !q) return [];

    let request = getSupabase()
      .from('profiles')
      .select(ADMIN_USER_SELECT)
      .eq('is_demo_npc', false)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true });
    if (q) {
      const pattern = `*${q}*`;
      request = request.or(`nome.ilike.${pattern},email.ilike.${pattern},tag.ilike.${pattern}`);
    }
    const { data, error } = await request.range(offset, offset + limit - 1);
    if (error) throw error;
    return ((data ?? []) as unknown as AdminProfileRow[]).map(mapAdminUser);
  },

  async findByIds(ids: string[]): Promise<AdminUserSummary[]> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return [];
    const { data, error } = await getSupabase()
      .from('profiles')
      .select(ADMIN_USER_SELECT)
      .in('id', uniqueIds);
    if (error) throw error;
    return ((data ?? []) as unknown as AdminProfileRow[]).map(mapAdminUser);
  },
};

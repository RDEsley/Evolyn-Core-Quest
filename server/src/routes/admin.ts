import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, UserMutable, sanitizeUser } from '../domain/User.js';
import { resetTestAccount, resetTestDay } from '../services/admin-test.js';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { Ratings } from '../repositories/rating-repository.js';
import { AdminUsers, type AdminUserSummary } from '../repositories/admin-user-repository.js';
import {
  SupportMessages,
  isSupportKind,
  isSupportStatus,
  type SupportStatus,
} from '../repositories/support-repository.js';
import { UserReports, type UserReportRow } from '../repositories/report-repository.js';
import { removeAvatar } from '../services/avatar-storage.js';
import { getSupabase } from '../db.js';
import { parseRewardCodeInput } from '../utils/reward-code-input.js';
import { syncAdminMoldura, unlockEverythingForUser } from '../services/shop.js';
import {
  type Banimento,
  type ReportStatus,
  type UserRole,
} from '../types/index.js';
import type { UserLean } from '../types/user-record.js';
import {
  ADMIN_PAGE_SIZE,
  AdminInputError,
  assertAdminUuid,
  canModerateTarget,
  normalizeAdminSearch,
  parseAdminBanInput,
  parseAdminPage,
  parseAdminUserPatch,
  sanitizeSupportMetadata,
} from '../utils/admin-validation.js';

export const adminRouter = Router();

adminRouter.use(requireAuth);

function roleOf(user: { role?: UserRole | null }): UserRole {
  return user.role ?? 'user';
}

/** Carrega o ator e barra quem não é staff; guarda em res.locals.actor. */
adminRouter.use(async (req: AuthRequest, res, next) => {
  try {
    const actor = await User.findById(req.userId!);
    if (!actor || !['admin', 'moderador'].includes(roleOf(actor))) {
      res.status(403).json({ error: 'Acesso restrito à moderação.' });
      return;
    }
    res.locals.actor = actor;
    next();
  } catch (error) {
    console.error('admin actor error:', error);
    res.status(500).json({ error: 'Erro de autenticação.' });
  }
});

function actorOf(res: Response): UserMutable {
  return res.locals.actor as UserMutable;
}

function requireAdmin(res: Response): boolean {
  if (roleOf(actorOf(res)) !== 'admin') {
    res.status(403).json({ error: 'Apenas administradores.' });
    return false;
  }
  return true;
}

function toAdminEntry(user: UserLean | UserMutable | AdminUserSummary) {
  if ('coins' in user) {
    return {
      id: user.id,
      nome: user.nome,
      email: user.email,
      tag: user.tag ?? null,
      role: roleOf(user),
      coins: user.coins,
      gems: user.gems ?? 0,
      nivel_xp: user.nivel_xp,
      streak_atual: user.streak_atual,
      banimento: user.banimento ?? null,
      is_guest: user.is_guest,
      created_at: user.created_at,
    };
  }
  return {
    id: user.id,
    nome: user.nome,
    email: user.email,
    tag: user.tag ?? null,
    role: roleOf(user),
    coins: user.cosmeticos?.moedas ?? 0,
    gems: user.gems ?? 0,
    nivel_xp: user.gamificacao?.nivel_xp ?? 0,
    streak_atual: user.gamificacao?.streak_atual ?? 0,
    banimento: user.banimento ?? null,
    is_guest: user.is_guest,
  };
}

adminRouter.get('/overview', async (_req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const [totalUsers, ratingSummary, pendingReports, pendingSupport] = await Promise.all([
      AdminUsers.count(),
      Ratings.summary(),
      UserReports.countPending(),
      SupportMessages.countPending(),
    ]);
    res.json({
      ratings_count: ratingSummary.total,
      ratings_distribution: ratingSummary.distribution,
      media_estrelas: ratingSummary.average,
      total_usuarios: totalUsers,
      pending_reports: pendingReports,
      pending_support: pendingSupport,
      checked_at: new Date().toISOString(),
    });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('GET /api/admin/overview error:', error);
    res.status(status).json({ error: 'Erro ao carregar o resumo administrativo.' });
  }
});

adminRouter.get('/ratings', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const page = parseAdminPage(req.query.page);
    const { items, hasMore } = await Ratings.listPage(page * ADMIN_PAGE_SIZE, ADMIN_PAGE_SIZE);
    res.json({ ratings: items, page, hasMore });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('GET /api/admin/ratings error:', error);
    res.status(status).json({ error: 'Erro ao listar avaliações.' });
  }
});

adminRouter.get('/support', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const statusParam = req.query.status ?? 'pending';
    const kindParam = req.query.kind ?? 'all';
    if (
      typeof statusParam !== 'string' ||
      (statusParam !== 'all' && !isSupportStatus(statusParam)) ||
      typeof kindParam !== 'string' ||
      (kindParam !== 'all' && !isSupportKind(kindParam))
    ) {
      throw new AdminInputError('Filtro da Inbox inválido.');
    }
    const page = parseAdminPage(req.query.page);
    const { items, hasMore } = await SupportMessages.listPage({
      status: statusParam as SupportStatus | 'all',
      kind: kindParam as 'all' | 'bug' | 'suggestion' | 'feedback',
      offset: page * ADMIN_PAGE_SIZE,
      limit: ADMIN_PAGE_SIZE,
    });
    res.json({
      messages: items.map((message) => ({
        ...message,
        metadata: message.kind === 'bug' ? sanitizeSupportMetadata(message.metadata) : {},
      })),
      page,
      hasMore,
    });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('GET /api/admin/support error:', error);
    res.status(status).json({ error: 'Erro ao listar mensagens de suporte.' });
  }
});

adminRouter.patch('/support/:id', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    assertAdminUuid(req.params.id);
    const status = (req.body as { status?: string } | null)?.status;
    if (!isSupportStatus(status)) {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }
    const message = await SupportMessages.updateStatus(req.params.id, status);
    if (!message) {
      res.status(404).json({ error: 'Mensagem não encontrada.' });
      return;
    }
    res.json({
      message: {
        ...message,
        metadata: message.kind === 'bug' ? sanitizeSupportMetadata(message.metadata) : {},
      },
    });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('PATCH /api/admin/support/:id error:', error);
    res.status(status).json({ error: 'Erro ao atualizar mensagem.' });
  }
});

/** Contador leve pro badge do botão de admin — sem puxar avaliações/sugestões. */
adminRouter.get('/reports/pending-count', async (_req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const [reports, support] = await Promise.all([UserReports.countPending(), SupportMessages.countPending()]);
    res.json({ count: reports, pending_support: support });
  } catch (error) {
    console.error('GET /api/admin/reports/pending-count error:', error);
    res.status(500).json({ error: 'Erro ao contar pendências.' });
  }
});

function toReportEntry(
  row: UserReportRow,
  names: Map<string, string>,
  reportedUser: AdminUserSummary | null,
) {
  return {
    id: row.id,
    reporter_id: row.reporter_id,
    reporter_nome: names.get(row.reporter_id) ?? 'Usuário',
    reported_id: row.reported_id,
    reported_nome: names.get(row.reported_id) ?? 'Usuário',
    motivo: row.motivo,
    descricao: row.descricao,
    status: row.status,
    criado_em: row.criado_em,
    revisado_por: row.revisado_por,
    revisado_por_nome: row.revisado_por ? names.get(row.revisado_por) ?? null : null,
    revisado_em: row.revisado_em,
    reported_user: reportedUser ? toAdminEntry(reportedUser) : null,
  };
}

adminRouter.get('/reports', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const statusParam = req.query.status ?? 'pendente';
    if (
      typeof statusParam !== 'string' ||
      !['pendente', 'revisado', 'arquivado', 'todos'].includes(statusParam)
    ) {
      throw new AdminInputError('Filtro de moderação inválido.');
    }
    const status = statusParam as ReportStatus | 'todos';
    const page = parseAdminPage(req.query.page);
    const { items: rows, hasMore } = await UserReports.listPage(
      status,
      page * ADMIN_PAGE_SIZE,
      ADMIN_PAGE_SIZE,
    );

    const ids = new Set<string>();
    rows.forEach((row) => {
      ids.add(row.reporter_id);
      ids.add(row.reported_id);
      if (row.revisado_por) ids.add(row.revisado_por);
    });
    const involved = await AdminUsers.findByIds([...ids]);
    const names = new Map<string, string>();
    const userById = new Map<string, AdminUserSummary>();
    involved.forEach((adminUser) => {
      names.set(adminUser.id, adminUser.nome);
      userById.set(adminUser.id, adminUser);
    });

    res.json({
      reports: rows.map((row) => toReportEntry(row, names, userById.get(row.reported_id) ?? null)),
      page,
      hasMore,
    });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('GET /api/admin/reports error:', error);
    res.status(status).json({ error: 'Erro ao listar denúncias.' });
  }
});

/** Marca uma denúncia como revisada (ação tomada) ou arquivada (sem ação). */
adminRouter.patch('/reports/:id', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    assertAdminUuid(req.params.id);
    const status = (req.body as { status?: string } | null)?.status;
    if (status !== 'revisado' && status !== 'arquivado') {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }
    const row = await UserReports.resolve(req.params.id, status, actorOf(res).id);
    if (!row) {
      res.status(404).json({ error: 'Denúncia não encontrada.' });
      return;
    }
    const involved = await AdminUsers.findByIds([row.reporter_id, row.reported_id, row.revisado_por ?? '']);
    const names = new Map(involved.map((user) => [user.id, user.nome]));
    const reportedUser = involved.find((user) => user.id === row.reported_id) ?? null;
    res.json({ report: toReportEntry(row, names, reportedUser) });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('PATCH /api/admin/reports/:id error:', error);
    res.status(status).json({ error: 'Erro ao atualizar denúncia.' });
  }
});

adminRouter.get('/users', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const rawQuery = req.query.q ?? '';
    if (typeof rawQuery !== 'string') throw new AdminInputError('Busca inválida.');
    const query = rawQuery.trim();
    const page = parseAdminPage(req.query.page);
    const safeQuery = query ? normalizeAdminSearch(query) : '';
    const users = query && !safeQuery
      ? []
      : await AdminUsers.listPage(safeQuery, page * ADMIN_PAGE_SIZE, ADMIN_PAGE_SIZE + 1);
    res.json({
      users: users.slice(0, ADMIN_PAGE_SIZE).map(toAdminEntry),
      page,
      hasMore: users.length > ADMIN_PAGE_SIZE,
    });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('GET /api/admin/users error:', error);
    res.status(status).json({ error: 'Erro ao listar usuários.' });
  }
});

adminRouter.patch('/users/:id', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    assertAdminUuid(req.params.id);
    const patch = parseAdminUserPatch(req.body);
    const user = await User.findById(req.params.id, { select: '+passwordHash' });
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const columns = new Set<Parameters<typeof user.saveColumns>[0][number]>();

    if (patch.nome !== undefined) {
      user.nome = patch.nome;
      columns.add('nome');
    }
    if (patch.senha !== undefined) {
      user.passwordHash = await bcrypt.hash(patch.senha, 10);
      columns.add('password_hash');
    }
    if (patch.coins !== undefined) {
      user.cosmeticos.moedas = patch.coins;
      columns.add('cosmeticos');
    }
    if (patch.gems !== undefined) {
      if (user.gems === undefined) {
        res.status(400).json({ error: 'Coluna gems ainda não migrada.' });
        return;
      }
      user.gems = patch.gems;
      columns.add('gems');
    }
    if (patch.role !== undefined) {
      if (user.role === undefined) {
        res.status(400).json({ error: 'Coluna role ainda não migrada.' });
        return;
      }
      if (user.id === actorOf(res).id && patch.role !== 'admin') {
        res.status(400).json({ error: 'Você não pode rebaixar a si mesmo.' });
        return;
      }
      user.role = patch.role;
      // Ao virar/deixar de ser admin, concede/revoga a moldura exclusiva e
      // remove da semanal se acabou de ser promovido a admin (fica oculto).
      syncAdminMoldura(user);
      columns.add('role');
      columns.add('cosmeticos');
      if (patch.role === 'admin') {
        user.preferencias = { ...user.preferencias, admin_visivel_ranking: false };
        // ADM sempre entra com tudo desbloqueado — sem precisar de código.
        unlockEverythingForUser(user);
        columns.add('preferencias');
        columns.add('dados_salvos');
        columns.add('gamificacao');
      }
    }

    await user.saveColumns([...columns]);
    res.json({ user: toAdminEntry(user) });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('PATCH /api/admin/users/:id error:', error);
    res.status(status).json({
      error: error instanceof AdminInputError ? error.message : 'Erro ao atualizar usuário.',
    });
  }
});

/** Banir (permanente) ou suspender (com prazo) — modelo Discord. */
adminRouter.post('/users/:id/ban', async (req: AuthRequest, res) => {
  try {
    assertAdminUuid(req.params.id);
    const actor = actorOf(res);
    const target = await User.findById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (target.banimento === undefined) {
      res.status(400).json({ error: 'Coluna banimento ainda não migrada.' });
      return;
    }
    if (!canModerateTarget({ id: actor.id, role: roleOf(actor) }, { id: target.id, role: roleOf(target) })) {
      res.status(403).json({ error: 'Sem permissão sobre este usuário.' });
      return;
    }

    const { tipo, motivo, dias } = parseAdminBanInput(req.body);
    let ate: string | null = null;
    if (tipo === 'suspensao') {
      ate = new Date(Date.now() + Number(dias) * 86_400_000).toISOString();
    }

    const banimento: Banimento = {
      tipo,
      motivo,
      ate,
      aplicado_por: actor.nome,
      aplicado_em: new Date().toISOString(),
    };
    target.banimento = banimento;
    await target.saveColumns(['banimento']);
    res.json({ user: toAdminEntry(target) });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('POST /api/admin/users/:id/ban error:', error);
    res.status(status).json({
      error: error instanceof AdminInputError ? error.message : 'Erro ao aplicar punição.',
    });
  }
});

adminRouter.post('/users/:id/unban', async (req: AuthRequest, res) => {
  try {
    assertAdminUuid(req.params.id);
    const actor = actorOf(res);
    const target = await User.findById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (target.banimento === undefined) {
      res.status(400).json({ error: 'Coluna banimento ainda não migrada.' });
      return;
    }
    if (!canModerateTarget({ id: actor.id, role: roleOf(actor) }, { id: target.id, role: roleOf(target) })) {
      res.status(403).json({ error: 'Sem permissão sobre este usuário.' });
      return;
    }
    if (!target.banimento) {
      res.json({ user: toAdminEntry(target) });
      return;
    }
    target.banimento = null;
    await target.saveColumns(['banimento']);
    res.json({ user: toAdminEntry(target) });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('POST /api/admin/users/:id/unban error:', error);
    res.status(status).json({
      error: error instanceof AdminInputError ? error.message : 'Erro ao remover punição.',
    });
  }
});

/** Apaga a conta de outro usuário em definitivo — mesma rota de cascade de DELETE /users/me. */
adminRouter.delete('/users/:id', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    assertAdminUuid(req.params.id);
    const actor = actorOf(res);
    const target = await User.findById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (target.id === actor.id) {
      res.status(400).json({ error: 'Use "Deletar minha conta" nas Configurações.' });
      return;
    }
    if (roleOf(target) === 'admin') {
      res.status(403).json({ error: 'Não é possível apagar outro administrador.' });
      return;
    }
    await User.deleteById(target.id);
    if (target.avatar_url) {
      try {
        await removeAvatar(target.id);
      } catch (avatarError) {
        console.error('Admin user avatar cleanup failed after account deletion:', avatarError);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    const status = error instanceof AdminInputError ? error.status : 500;
    if (status >= 500) console.error('DELETE /api/admin/users/:id error:', error);
    res.status(status).json({
      error: error instanceof AdminInputError ? error.message : 'Erro ao apagar a conta.',
    });
  }
});

/* Códigos de recompensa: criar um código é inserir uma linha em reward_codes. */
const REWARD_CODE_COLUMNS = 'code,leaves,golden,xp,frozen,max_uses,uses,expires_at,active,note,created_at';

adminRouter.get('/reward-codes', async (_req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const { data, error } = await getSupabase()
      .from('reward_codes')
      .select(REWARD_CODE_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    res.json({ codes: data ?? [] });
  } catch (error) {
    console.error('GET /api/admin/reward-codes error:', error);
    res.status(500).json({ error: 'Erro ao listar códigos.' });
  }
});

adminRouter.post('/reward-codes', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const parsed = parseRewardCodeInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { data, error } = await getSupabase()
      .from('reward_codes')
      .insert(parsed.value)
      .select(REWARD_CODE_COLUMNS)
      .single();
    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'Esse código já existe.' });
        return;
      }
      throw error;
    }
    res.status(201).json({ code: data });
  } catch (error) {
    console.error('POST /api/admin/reward-codes error:', error);
    res.status(500).json({ error: 'Erro ao criar código.' });
  }
});

adminRouter.patch('/reward-codes/:code', async (req: AuthRequest, res) => {
  try {
    if (!requireAdmin(res)) return;
    const code = String(req.params.code ?? '').toLowerCase();
    if (!/^[a-z0-9]{3,32}$/.test(code) || typeof req.body?.active !== 'boolean') {
      res.status(400).json({ error: 'Pedido inválido.' });
      return;
    }
    const { data, error } = await getSupabase()
      .from('reward_codes')
      .update({ active: req.body.active })
      .eq('code', code)
      .select(REWARD_CODE_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      res.status(404).json({ error: 'Código não encontrado.' });
      return;
    }
    res.json({ code: data });
  } catch (error) {
    console.error('PATCH /api/admin/reward-codes/:code error:', error);
    res.status(500).json({ error: 'Erro ao atualizar código.' });
  }
});

// ——— Painel de testes (só admin, só na própria conta) ———

function testFail(res: Response, route: string, error: unknown) {
  console.error(`POST /api/admin/test/${route} error:`, error);
  const status = (error as { status?: number })?.status ?? 500;
  res.status(status).json({ error: status === 500 ? 'Falha no teste.' : (error as Error).message });
}

adminRouter.post('/test/reset-day', async (req: AuthRequest, res) => {
  if (!requireAdmin(res)) return;
  try {
    res.json(await resetTestDay(req.userId!));
  } catch (error) {
    testFail(res, 'reset-day', error);
  }
});

adminRouter.post('/test/reset-account', async (req: AuthRequest, res) => {
  if (!requireAdmin(res)) return;
  if (req.body?.confirm !== 'ZERAR') {
    res.status(400).json({ error: 'Confirme digitando ZERAR.' });
    return;
  }
  try {
    res.json(await resetTestAccount(req.userId!));
  } catch (error) {
    testFail(res, 'reset-account', error);
  }
});

/** Credita Folhas, douradas e XP na própria conta para testar compras e níveis. */
adminRouter.post('/test/grant', async (req: AuthRequest, res) => {
  if (!requireAdmin(res)) return;
  const clamp = (value: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
  const leaves = clamp(req.body?.leaves, 100_000);
  const golden = clamp(req.body?.golden, 5_000);
  const xp = clamp(req.body?.xp, 200_000);
  try {
    const { error } = await getSupabase().rpc('evolyn_wallet_grant', {
      p_user_id: req.userId!,
      p_xp: xp,
      p_leaves: leaves,
      p_golden: golden,
      p_frozen: 0,
      p_cosmetic_id: null,
    });
    if (error) throw error;
    const user = await User.findById(req.userId!);
    res.json({ leaves, golden, xp, user: user ? sanitizeUser(user) : null });
  } catch (error) {
    testFail(res, 'grant', error);
  }
});

import express, { Router } from 'express';
import { PET_IDS, petUnlockKey } from '../../../shared/pets.js';
import { User, sanitizeUser } from '../domain/User.js';
import { getSupabase } from '../db.js';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import {
  ADMIN_MOLDURA_ID,
  CURRENCY_NAME,
  NAME_CHANGE_COST,
  NOME_MAX_LENGTH,
  NOME_MIN_LENGTH,
  calcImc,
  isBanimentoAtivo,
  suggestNivel,
  type MolduraId,
} from '../types/index.js';
import { COSMETICS } from '../data/cosmetics.js';
import { syncAdminMoldura, unlockEverythingForUser } from '../services/shop.js';
import { Ratings } from '../repositories/rating-repository.js';
import { Suggestions } from '../repositories/suggestion-repository.js';
import {
  SupportMessages,
  isSupportKind,
} from '../repositories/support-repository.js';
import { sanitizeSupportMetadata } from '../utils/admin-validation.js';
import {
  awardMoedaFromXp,
  awardSkillUnlockXp,
  countNewSkillUnlocks,
  ensureMoedaWallet,
  readMoedaBalance,
} from '../services/economy.js';
import { parseAvatarDataUrl, removeAvatar, uploadAvatar } from '../services/avatar-storage.js';
import { molduraStatusForUser } from '../services/molduras.js';
import { mergePreferencias, mergeSimulacaoDefinicao } from '../utils/user-patch.js';
import { focoToObjetivo, sanitizePerfilTreino } from '../utils/training-profile.js';
import { patchAbTrainingReminderOnly, sanitizeAbTrainingProfileV2 } from '../utils/ab-training-profile.js';
import { buildPlanoTreino } from '../../../shared/training-plan.js';
import { mergeDadosSalvos, resolveDadosSalvosForUser } from '../utils/user-dados.js';
import { resolveBlocoNotas } from '../../../shared/bloco-notas.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';
import { syncUserGamification } from '../services/gamification.js';
import { maybeUnlockDailyGift } from '../services/daily-gift.js';
import { disconnectGoogleCalendar } from '../services/google-calendar.js';
import {
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
} from '../../../shared/economy/activity-xp.js';
import { sanitizePublicProfile } from '../utils/sanitize-user.js';
import { LeaderboardPodiumHistory } from '../repositories/leaderboard-podium-repository.js';
import { WorkoutHistory } from '../repositories/workout-history-repository.js';
import { Follows } from '../repositories/follow-repository.js';
import { ProfileLikes } from '../repositories/like-repository.js';
import { ProfileViews } from '../repositories/view-repository.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import {
  computePersonalRecords,
  type PersonalRecordExerciseInput,
} from '../../../shared/personal-records.js';
import { censorProfanity } from '../../../shared/utils/profanity.js';
import { ensureUserTag } from '../services/user-tag.js';
import { isPersonalReminderId } from '../../../shared/reminders.js';

export const usersRouter = Router();

usersRouter.use(requireAuth);

async function loadCurrentUser(userId: string) {
  return User.findById(userId, { lean: true });
}

/** true quando o estado da moldura de admin não bate com o papel atual. */
function adminMolduraNeedsSync(user: {
  role?: string | null;
  cosmeticos?: { desbloqueados?: string[] } | null;
}): boolean {
  if (user.role === undefined) return false;
  const tem = user.cosmeticos?.desbloqueados?.includes(ADMIN_MOLDURA_ID) ?? false;
  return user.role === 'admin' ? !tem : tem;
}

/**
 * true quando a conta é ADM mas ainda não tem tudo desbloqueado — cobre o
 * caso do primeiro ADM (promovido direto no Supabase via migração SQL, sem
 * passar pelo painel), que nunca chamaria `unlockEverythingForUser` sozinho.
 * ADM tem que estar sempre com tudo liberado, não só a partir da promoção
 * pelo painel.
 */
function adminUnlockNeedsSync(user: {
  role?: string | null;
  cosmeticos?: { desbloqueados?: string[] } | null;
}): boolean {
  if (user.role !== 'admin') return false;
  // Conquistas ficam de fora: o ADM tem o próprio progresso real.
  // Confere item a item: pets na lista não podem esconder um cosmético faltando.
  const unlocked = new Set(user.cosmeticos?.desbloqueados ?? []);
  return COSMETICS.some((item) => !unlocked.has(item.id)) || PET_IDS.some((pet) => !unlocked.has(petUnlockKey(pet)));
}

usersRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    const user = await loadCurrentUser(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (isBanimentoAtivo(user.banimento)) {
      res.status(403).json({ error: 'Conta suspensa ou banida.', banimento: user.banimento });
      return;
    }
    await ensureUserTag(user);

    // Promoção/rebaixamento feito direto no Supabase precisa refletir a moldura
    // de admin já na primeira carga do perfil — reconcilia se estiver defasada.
    // Mesma lógica pro desbloqueio completo: ADM tem que estar sempre com tudo
    // liberado, mesmo quem virou admin direto no banco (sem passar pelo painel).
    if (adminMolduraNeedsSync(user) || adminUnlockNeedsSync(user)) {
      const mutable = await User.findById(req.userId!);
      if (mutable) {
        syncAdminMoldura(mutable);
        if (adminUnlockNeedsSync(mutable)) {
          unlockEverythingForUser(mutable);
        }
        await mutable.save();
        res.json(sanitizeUser(mutable));
        return;
      }
    }

    res.json(sanitizeUser(user));
  } catch (error) {
    console.error('GET /api/users/me error:', error);
    res.status(500).json({ error: 'Erro ao buscar usuário.' });
  }
});

usersRouter.post('/me/lembretes/confirmar-entrega', async (req: AuthRequest, res) => {
  const body = req.body as { reminder_id?: unknown; scheduled_at?: unknown } | undefined;
  const reminderId = typeof body?.reminder_id === 'string' ? body.reminder_id.trim() : '';
  const scheduledAt = typeof body?.scheduled_at === 'string' ? body.scheduled_at : '';
  if (!reminderId || reminderId.length > 160 || !isPersonalReminderId(reminderId)
    || scheduledAt.length > 100 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledAt)
    || !Number.isFinite(new Date(scheduledAt).getTime())) {
    res.status(400).json({ error: 'Confirmação de lembrete inválida.' });
    return;
  }
  try {
    const { error } = await getSupabase().rpc('acknowledge_personal_reminder_delivery', {
      p_user_id: req.userId!,
      p_reminder_id: reminderId,
      p_scheduled_at: scheduledAt,
      p_delivered_at: new Date().toISOString(),
    });
    if (error) throw error;
    const user = await loadCurrentUser(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    res.json(sanitizeUser(user));
  } catch (error) {
    console.error('POST /api/users/me/lembretes/confirmar-entrega error:', error);
    res.status(500).json({ error: 'Erro ao confirmar entrega do lembrete.' });
  }
});

/** Sugestão/opinião do app (popup de 7 dias de streak) — vai pro painel do ADM. */
usersRouter.post('/me/suggestion', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const texto = String((req.body as { texto?: string }).texto ?? '')
      .trim()
      .slice(0, 800);
    if (texto.length < 5) {
      res.status(400).json({ error: 'Escreva pelo menos 5 caracteres.' });
      return;
    }
    const clean = censorProfanity(texto);
    await Suggestions.create(user.id, clean);
    // Dual-write: inbox de suporte também recebe sugestões legadas.
    await SupportMessages.create(user.id, {
      kind: 'suggestion',
      texto: clean,
      metadata: { source: 'suggestion_prompt' },
    }).catch(() => undefined);
    user.preferencias = { ...user.preferencias, sugestao_respondida: true };
    await user.saveColumns(['preferencias']);
    res.json({ ok: true, user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /api/users/me/suggestion error:', error);
    res.status(500).json({ error: 'Erro ao enviar sugestão.' });
  }
});

/** Inbox de suporte — bug / sugestão / feedback (usuário autenticado). */
usersRouter.post('/me/support', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const body = req.body as {
      kind?: string;
      texto?: string;
      metadata?: Record<string, unknown>;
    };
    if (!isSupportKind(body.kind)) {
      res.status(400).json({ error: 'Tipo de mensagem inválido.' });
      return;
    }
    const texto = String(body.texto ?? '')
      .trim()
      .slice(0, 800);
    if (texto.length < 5) {
      res.status(400).json({ error: 'Escreva pelo menos 5 caracteres.' });
      return;
    }
    const clean = censorProfanity(texto);
    const metadata = body.kind === 'bug' ? sanitizeSupportMetadata(body.metadata) : {};
    const row = await SupportMessages.create(user.id, {
      kind: body.kind,
      texto: clean,
      metadata,
    });
    if (body.kind === 'suggestion') {
      await Suggestions.create(user.id, clean).catch(() => undefined);
      user.preferencias = { ...user.preferencias, sugestao_respondida: true };
      await user.saveColumns(['preferencias']);
    }
    res.status(201).json({ ok: true, message: row, user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /api/users/me/support error:', error);
    res.status(500).json({ error: 'Erro ao enviar mensagem de suporte.' });
  }
});

/** Avaliação do app (popup de 3 dias de streak) — uma por conta, reenvio substitui. */
usersRouter.post('/me/rating', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const { estrelas, comentario } = req.body as { estrelas?: number; comentario?: string };
    const stars = Math.round(Number(estrelas));
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
      res.status(400).json({ error: 'Avaliação deve ser de 1 a 5 estrelas.' });
      return;
    }
    const texto = String(comentario ?? '')
      .trim()
      .slice(0, 500);
    await Ratings.upsert(user.id, stars, texto ? censorProfanity(texto) : null);
    user.preferencias = { ...user.preferencias, avaliacao_respondida: true };
    await user.saveColumns(['preferencias']);
    res.json({ ok: true, user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /api/users/me/rating error:', error);
    res.status(500).json({ error: 'Erro ao salvar avaliação.' });
  }
});

const ACHIEVEMENT_HIGHLIGHT_ORDER = { lendaria: 0, dificil: 1, media: 2, facil: 3 } as const;

/** Perfil público de outro usuário (ranking, amigos) — whitelist positiva. */
usersRouter.get('/:id/public', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(String(req.params.id), { lean: true });
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    // Não bloqueia a resposta por causa disso — se falhar (tabela ainda não
    // aplicada), o perfil continua carregando normal, só a visita não conta.
    void ProfileViews.record(req.userId!, user.id);

    const [
      podio,
      history,
      targetFollowing,
      targetFollowers,
      meFollowing,
      likesTotal,
      euCurti,
      visualizacoes,
    ] = await Promise.all([
      LeaderboardPodiumHistory.countsForUser(user.id),
      WorkoutHistory.find({ usuario_id: user.id }),
      Follows.followingIds(user.id),
      Follows.followerIds(user.id),
      Follows.followingIds(req.userId!),
      ProfileLikes.countFor(user.id),
      ProfileLikes.hasLiked(req.userId!, user.id),
      ProfileViews.countFor(user.id),
    ]);

    const records_top = [
      ...computePersonalRecords(
        history.map((h) => ({
          exercicios: h.exercicios as unknown as PersonalRecordExerciseInput[],
          concluido_em: h.concluido_em,
        })),
      ).values(),
    ]
      .sort((a, b) => b.melhor_valor - a.melhor_valor)
      .slice(0, 3)
      .map(({ slug, nome, melhor_valor, unidade }) => ({ slug, nome, melhor_valor, unidade }));

    const unlocked = new Set(user.gamificacao.conquistas);
    const destaque = ACHIEVEMENTS.filter((a) => unlocked.has(a.id))
      .sort(
        (a, b) =>
          ACHIEVEMENT_HIGHLIGHT_ORDER[a.dificuldade] - ACHIEVEMENT_HIGHLIGHT_ORDER[b.dificuldade],
      )
      .slice(0, 6)
      .map(({ id, titulo, icon, dificuldade }) => ({ id, titulo, icon, dificuldade }));

    const targetFollowerSet = new Set(targetFollowers);
    const amigos = targetFollowing.filter((id) => targetFollowerSet.has(id)).length;
    const seguindo = meFollowing.includes(user.id);
    const segueVoce = targetFollowing.includes(req.userId!);

    res.json(
      sanitizePublicProfile(user, podio, {
        records_top,
        conquistas: {
          desbloqueadas: unlocked.size,
          total: ACHIEVEMENTS.length,
          destaque,
        },
        social: {
          followers: targetFollowers.length,
          following: targetFollowing.length,
          amigos,
        },
        likes: { total: likesTotal, eu_curti: euCurti },
        visualizacoes,
        relacao: { seguindo, segue_voce: segueVoce, amigo: seguindo && segueVoce },
      }),
    );
  } catch (error) {
    console.error('GET /api/users/:id/public error:', error);
    res.status(500).json({ error: 'Erro ao buscar perfil.' });
  }
});

usersRouter.patch('/me', async (req: AuthRequest, res) => {
  try {
    const current = await loadCurrentUser(req.userId!);
    if (!current) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    // 'nome' saiu daqui: troca de nome tem rota própria (1ª grátis, depois paga).
    const allowed = [
      'idade',
      'peso_kg',
      'altura_cm',
      'nivel',
      'objetivo',
      'simulacao_definicao',
      'preferencias',
    ] as const;
    const update: Record<string, unknown> = {};

    for (const key of allowed) {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    }

    if (req.body.descricao !== undefined) {
      const descricao =
        typeof req.body.descricao === 'string'
          ? censorProfanity(req.body.descricao.trim().slice(0, 160))
          : '';
      update.descricao = descricao || null;
    }

    if (req.body.preferencias !== undefined) {
      const mergedPrefs = mergePreferencias(current.preferencias, req.body.preferencias);
      delete mergedPrefs.equipamentos;
      update.preferencias = mergedPrefs;
    }

    if (req.body.simulacao_definicao !== undefined) {
      update.simulacao_definicao = mergeSimulacaoDefinicao(
        current.simulacao_definicao,
        req.body.simulacao_definicao,
      );
    }

    if (update.peso_kg && update.altura_cm) {
      update.imc = calcImc(Number(update.peso_kg), Number(update.altura_cm));
    } else if (update.peso_kg || update.altura_cm) {
      if (current.peso_kg && current.altura_cm) {
        const peso = Number(update.peso_kg ?? current.peso_kg);
        const altura = Number(update.altura_cm ?? current.altura_cm);
        update.imc = calcImc(peso, altura);
      }
    }

    const user = await User.findByIdAndUpdate(req.userId!, { $set: update }, { new: true });

    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    res.json(sanitizeUser(user));
  } catch (error) {
    console.error('PATCH /api/users/me error:', error);
    res.status(500).json({ error: 'Erro ao atualizar perfil.' });
  }
});

/** Status das molduras de avatar (pódios, itens secretos, desbloqueadas, equipada). */
usersRouter.get('/me/molduras', async (req: AuthRequest, res) => {
  try {
    const user = await loadCurrentUser(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    res.json(await molduraStatusForUser(user));
  } catch (error) {
    console.error('GET /api/users/me/molduras error:', error);
    res.status(500).json({ error: 'Erro ao buscar molduras.' });
  }
});

/** Equipa (ou remove, com null) uma moldura desbloqueada. */
usersRouter.post('/me/moldura', async (req: AuthRequest, res) => {
  try {
    const moldura = req.body?.moldura as MolduraId | null | undefined;
    if (moldura != null && !['bronze', 'prata', 'ouro', 'especial'].includes(moldura)) {
      res.status(400).json({ error: 'Moldura inválida.' });
      return;
    }

    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (moldura != null) {
      const status = await molduraStatusForUser(user);
      if (!status.desbloqueadas.includes(moldura)) {
        res.status(400).json({ error: 'Você ainda não desbloqueou essa moldura.' });
        return;
      }
    }

    user.cosmeticos.moldura_equipada = moldura ?? null;
    // Última borda equipada vence: o avatar de identidade passa a mostrar a de pódio.
    user.cosmeticos.borda_perfil_fonte = 'podio';
    await user.save();

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /api/users/me/moldura error:', error);
    res.status(500).json({ error: 'Erro ao equipar moldura.' });
  }
});

/** A primeira troca de nome é grátis; as seguintes custam Folhas. */
usersRouter.post('/me/name', async (req: AuthRequest, res) => {
  try {
    const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim() : '';
    if (nome.length < NOME_MIN_LENGTH || nome.length > NOME_MAX_LENGTH) {
      res.status(400).json({
        error: `Nome deve ter entre ${NOME_MIN_LENGTH} e ${NOME_MAX_LENGTH} caracteres.`,
      });
      return;
    }

    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (nome === user.nome) {
      res.json({ user: sanitizeUser(user), custo_pago: 0 });
      return;
    }

    const trocas = user.nome_trocas ?? 0;
    let custoPago = 0;
    if (trocas >= 1) {
      ensureMoedaWallet(user);
      const saldo = readMoedaBalance(user);
      if (saldo < NAME_CHANGE_COST) {
        res.status(400).json({
          error: `Trocar de nome novamente custa ${NAME_CHANGE_COST.toLocaleString('pt-BR')} ${CURRENCY_NAME} — saldo insuficiente.`,
        });
        return;
      }
      user.cosmeticos.moedas = saldo - NAME_CHANGE_COST;
      custoPago = NAME_CHANGE_COST;
    }

    user.nome = nome;
    user.nome_trocas = trocas + 1;
    await user.save();

    res.json({ user: sanitizeUser(user), custo_pago: custoPago });
  } catch (error) {
    console.error('POST /api/users/me/name error:', error);
    res.status(500).json({ error: 'Erro ao trocar o nome.' });
  }
});

/** Upload da foto de perfil (data URL JPEG/PNG/WebP, já comprimida no client). */
usersRouter.post('/me/avatar', express.json({ limit: '3mb' }), async (req: AuthRequest, res) => {
  try {
    const parsed = parseAvatarDataUrl(req.body?.data_url);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    user.avatar_url = await uploadAvatar(user.id, parsed);
    await user.save();

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /api/users/me/avatar error:', error);
    res.status(500).json({ error: 'Erro ao enviar a foto de perfil.' });
  }
});

usersRouter.delete('/me/avatar', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    await removeAvatar(user.id);
    user.avatar_url = null;
    await user.save();

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error('DELETE /api/users/me/avatar error:', error);
    res.status(500).json({ error: 'Erro ao remover a foto de perfil.' });
  }
});

/** Apaga a conta em definitivo. Cascade no banco cuida do resto (ver User.deleteById). */
usersRouter.delete('/me', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (user.avatar_url) {
      await removeAvatar(user.id);
    }
    await disconnectGoogleCalendar(user.id);
    await User.deleteById(user.id);

    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/users/me error:', error);
    res.status(500).json({ error: 'Erro ao apagar a conta.' });
  }
});

usersRouter.patch('/me/dados', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const currentDados = resolveDadosSalvosForUser(user.dados_salvos);
    const patch = { ...(req.body ?? {}) } as Record<string, unknown>;
    // Capacity is changed only by the server-side purchase RPC.
    delete patch.treinos_slots;
    if ('treinos_salvos' in patch && !Array.isArray(patch.treinos_salvos)) {
      res.status(400).json({ error: 'A lista de treinos salvos é inválida.' });
      return;
    }
    const dados = mergeDadosSalvos(currentDados, patch);
    const maximumSavedWorkouts = Math.max(user.saved_workout_slots ?? 1, currentDados.treinos_salvos.length);
    if (dados.treinos_salvos.length > maximumSavedWorkouts) {
      res.status(409).json({ error: 'Desbloqueie um slot para salvar outro treino.' });
      return;
    }
    const previousUnlocked = currentDados.exercicios_desbloqueados;
    const newUnlockCount = countNewSkillUnlocks(previousUnlocked, dados.exercicios_desbloqueados);

    user.set('dados_salvos', dados);

    let xpGanhoHabilidades = 0;
    if (newUnlockCount > 0) {
      xpGanhoHabilidades = awardSkillUnlockXp(user, newUnlockCount);
      awardMoedaFromXp(user);
    }

    await user.saveColumns(newUnlockCount > 0
      ? ['dados_salvos', 'gamificacao', 'xp_diario', 'cosmeticos']
      : ['dados_salvos']);

    if (newUnlockCount > 0) {
      await syncUserGamification(req.userId!);
    }

    const refreshed = await User.findById(req.userId!, { lean: true });
    if (!refreshed) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    res.json({ user: sanitizeUser(refreshed), xp_ganho_habilidades: xpGanhoHabilidades });
  } catch (error) {
    console.error('PATCH /api/users/me/dados error:', error);
    res.status(500).json({ error: 'Erro ao salvar dados da conta.' });
  }
});

usersRouter.post('/me/workout-slots/purchase', async (req: AuthRequest, res) => {
  try {
    const idempotencyKey = req.body?.idempotency_key;
    if (typeof idempotencyKey !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      res.status(400).json({ error: 'Chave de compra inválida.' });
      return;
    }

    const { data, error } = await getSupabase().rpc('purchase_saved_workout_slot_atomic', {
      p_user_id: req.userId!,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;

    const purchase = data as {
      status: 'purchased' | 'already_applied' | 'max_capacity' | 'insufficient_balance';
      amount?: number;
      currency?: 'golden_leaves';
      balance_after?: number;
      workout_slots?: number;
    } | null;
    if (!purchase) throw new Error('Falha ao comprar slot de treino.');
    if (purchase.status === 'max_capacity') {
      res.status(409).json({ error: 'Você já possui o máximo de três treinos salvos.', purchase });
      return;
    }
    if (purchase.status === 'insufficient_balance') {
      res.status(409).json({ error: 'Você precisa de 1 000 Folhas Douradas para liberar este slot.', purchase });
      return;
    }

    const refreshed = await User.findById(req.userId!, { lean: true });
    if (!refreshed) {
      res.status(404).json({ error: 'Usuário não encontrado após a compra.' });
      return;
    }
    res.json({ purchase, user: sanitizeUser(refreshed) });
  } catch (error) {
    console.error('POST /api/users/me/workout-slots/purchase error:', error);
    res.status(500).json({ error: 'Não foi possível liberar o slot de treino.' });
  }
});

/** Conceder a recompensa de uma Nota Rápida usa RPC atômica, com id anti-farm por dia. */
usersRouter.post('/me/lembrete-xp', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const itemId = String(req.body?.item_id ?? '').trim();
    const dayKey = String(req.body?.day_key ?? '').trim();
    const today = getTodaySaoPaulo();

    if (!itemId || !dayKey) {
      res.status(400).json({ error: 'item_id e day_key são obrigatórios.' });
      return;
    }
    if (dayKey !== today) {
      res.status(400).json({ error: 'day_key inválido para hoje.' });
      return;
    }

    const notas = resolveBlocoNotas(user.preferencias);
    const nota = notas.find((n) => n.id === itemId);
    if (!nota) {
      res.status(404).json({ error: 'Lembrete não encontrado.' });
      return;
    }

    const { data, error } = await getSupabase().rpc('award_quick_note_atomic', {
      p_user_id: user.id,
      p_item_id: itemId,
      p_day_key: today,
    });
    if (error) throw error;
    const result = data as {
      xp_ganho: number;
      meta_points_gained: number;
      activity_points_today: number;
      activity_points_target: number;
      activity_xp_today: number;
      activity_xp_cap: number;
      duplicate: boolean;
      first_of_day: boolean;
    };

    if (result.activity_points_today >= ACTIVITY_META_POINTS_TARGET) {
      await maybeUnlockDailyGift(user.id, today);
    }
    const refreshed = await User.findById(user.id);
    if (!refreshed) {
      res.status(404).json({ error: 'Usuário não encontrado após conceder a recompensa.' });
      return;
    }
    res.json({
      ...result,
      user: sanitizeUser(refreshed),
      activity_points_target: ACTIVITY_META_POINTS_TARGET,
      activity_xp_cap: ACTIVITY_NOTE_DAILY_XP_CAP,
    });
  } catch (error) {
    console.error('POST /api/users/me/lembrete-xp error:', error);
    res.status(500).json({ error: 'Erro ao conceder XP.' });
  }
});

usersRouter.patch('/me/onboarding', async (req: AuthRequest, res) => {
  try {
    const current = await loadCurrentUser(req.userId!);
    if (!current) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const update: Record<string, unknown> = {};

    const fields = [
      'nome',
      'idade',
      'peso_kg',
      'altura_cm',
      'nivel',
      'objetivo',
      'simulacao_definicao',
      'preferencias',
      'onboarding_completed',
    ] as const;
    for (const key of fields) {
      if (body[key] !== undefined) update[key] = body[key];
    }

    if (body.preferencias !== undefined) {
      const mergedPrefs = mergePreferencias(current.preferencias, body.preferencias);
      delete mergedPrefs.equipamentos;
      update.preferencias = mergedPrefs;
    }

    const perfilTreino = sanitizePerfilTreino(body.perfil_treino);
    if (perfilTreino) {
      update.perfil_treino = perfilTreino;
      update.plano_treino = buildPlanoTreino(perfilTreino, new Date().toISOString());
      // Mantém a coluna objetivo coerente pro tiered-match de presets.
      update.objetivo = focoToObjetivo(perfilTreino.foco);
    }

    if (body.simulacao_definicao !== undefined) {
      update.simulacao_definicao = mergeSimulacaoDefinicao(
        current.simulacao_definicao,
        body.simulacao_definicao,
      );
    }

    if (body.terms_accepted === true) {
      update.terms_accepted_at = new Date();
    }

    if (update.peso_kg != null && update.altura_cm != null) {
      update.imc = calcImc(Number(update.peso_kg), Number(update.altura_cm));
    }

    if (update.idade && update.imc && body.nivel === undefined && !update.nivel) {
      update.nivel = suggestNivel(Number(update.idade), Number(update.imc));
    }

    if (body.skip && !update.onboarding_completed) {
      update.onboarding_completed = true;
    }

    const user = await User.findByIdAndUpdate(req.userId!, { $set: update }, { new: true });

    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    res.json(sanitizeUser(user));
  } catch (error) {
    console.error('PATCH /api/users/me/onboarding error:', error);
    res.status(500).json({ error: 'Erro no onboarding.' });
  }
});

/** Regrava o perfil de treino inteiro (re-onboarding/Configurações) e regenera o plano. */
usersRouter.put('/me/training-profile', async (req: AuthRequest, res) => {
  try {
    const perfilTreino = sanitizePerfilTreino(req.body?.perfil_treino ?? req.body);
    if (!perfilTreino) {
      res.status(400).json({ error: 'Perfil de treino inválido.' });
      return;
    }

    const current = await loadCurrentUser(req.userId!);
    if (!current) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const update: Record<string, unknown> = {
      perfil_treino: perfilTreino,
      plano_treino: buildPlanoTreino(perfilTreino, new Date().toISOString()),
      objetivo: focoToObjetivo(perfilTreino.foco),
    };

    const user = await User.findByIdAndUpdate(req.userId!, { $set: update }, { new: true });
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    res.json(sanitizeUser(user));
  } catch (error) {
    console.error('PUT /api/users/me/training-profile error:', error);
    res.status(500).json({ error: 'Erro ao salvar perfil de treino.' });
  }
});

/** Perfil abdominal V2; o perfil legado permanece intacto para rollback. */
usersRouter.put('/me/ab-training-profile-v2', async (req: AuthRequest, res) => {
  try {
    const profile = sanitizeAbTrainingProfileV2(req.body?.profile ?? req.body);
    if (!profile) {
      res.status(400).json({ error: 'Perfil abdominal inválido.' });
      return;
    }
    const current = await loadCurrentUser(req.userId!);
    if (!current) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const preferencias = mergePreferencias(current.preferencias, {
      ab_training_profile_v2: profile,
      descanso_padrao_seg: profile.rest_seconds,
    });
    // Limpa a configuração legada: equipamento não altera mais o Evolyn.
    delete preferencias.equipamentos;
    const update: Record<string, unknown> = {
      ab_training_profile_v2: profile,
      preferencias,
      objetivo: 'resistencia',
      perfil_treino: current.perfil_treino,
      plano_treino: null,
    };
    const user = await User.findByIdAndUpdate(req.userId!, { $set: update }, { new: true });
    res.json(sanitizeUser(user!));
  } catch (error) {
    console.error('PUT /api/users/me/ab-training-profile-v2 error:', error);
    res.status(500).json({ error: 'Erro ao salvar perfil abdominal.' });
  }
});

/** Atualiza somente o aviso do plano; os dias e demais escolhas permanecem intactos. */
usersRouter.patch('/me/ab-training-profile-v2/reminder', async (req: AuthRequest, res) => {
  try {
    const current = await loadCurrentUser(req.userId!);
    if (!current?.ab_training_profile_v2) {
      res.status(404).json({ error: 'Configure seu plano de treino antes do lembrete.' });
      return;
    }
    const profile = patchAbTrainingReminderOnly(current.ab_training_profile_v2, req.body);
    if (!profile) {
      res.status(400).json({ error: 'Configuração de lembrete inválida.' });
      return;
    }
    const updated = await User.findByIdAndUpdate(
      req.userId!,
      { $set: { 'ab_training_profile_v2.training_reminder': profile.training_reminder } },
      { new: true },
    );
    if (!updated) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    res.json(sanitizeUser(updated));
  } catch (error) {
    console.error('PATCH /api/users/me/ab-training-profile-v2/reminder error:', error);
    res.status(500).json({ error: 'Erro ao salvar aviso de treino.' });
  }
});

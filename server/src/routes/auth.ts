import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, sanitizeUser } from '../domain/User.js';
import { signToken, requireAuth, type AuthRequest } from '../middleware/auth.js';
import { revokeAuthToken } from '../services/auth-token-revocations.js';
import {
  DEFAULT_PREFERENCIAS,
  DEFAULT_XP_DIARIO,
  isBanimentoAtivo,
  NOME_MAX_LENGTH,
  NOME_MIN_LENGTH,
} from '../types/index.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';
import { verifyEmailIsReal } from '../services/email-verification.js';
import { getEmailStatus } from '../services/email-confirmation.js';
import { consumeAuthRateLimit, type AuthRateLimitRule } from '../services/auth-rate-limit.js';

export const authRouter = Router();

const AUTH_RATE_LIMITS = {
  register: { bucket: 'register', limit: 5, windowSeconds: 3600, blockSeconds: 3600 },
  login: { bucket: 'login', limit: 8, windowSeconds: 900, blockSeconds: 900 },
  forgotPassword: {
    bucket: 'forgot_password',
    limit: 5,
    windowSeconds: 3600,
    blockSeconds: 3600,
  },
} satisfies Record<string, AuthRateLimitRule>;

async function allowAuthAttempt(
  req: Request,
  res: Response,
  rule: AuthRateLimitRule,
  identity?: string,
): Promise<boolean> {
  const [addressResult, identityResult] = await Promise.all([
    consumeAuthRateLimit(req, {
      ...rule,
      bucket: `${rule.bucket}:address`,
      limit: rule.limit * 4,
    }),
    consumeAuthRateLimit(req, rule, identity),
  ]);
  if (addressResult.allowed && identityResult.allowed) return true;
  res.setHeader(
    'Retry-After',
    String(Math.max(addressResult.retry_after_seconds, identityResult.retry_after_seconds)),
  );
  res.status(429).json({ error: 'Muitas tentativas. Aguarde um pouco e tente novamente.' });
  return false;
}

authRouter.post('/register', async (req, res) => {
  try {
    const { email, password, nome } = req.body as {
      email?: string;
      password?: string;
      nome?: string;
    };

    if (!(await allowAuthAttempt(req, res, AUTH_RATE_LIMITS.register, email))) return;

    if (!email || !password || !nome) {
      res.status(400).json({ error: 'Email, senha e nome são obrigatórios.' });
      return;
    }

    const nomeTrimmed = nome.trim();
    if (nomeTrimmed.length < NOME_MIN_LENGTH || nomeTrimmed.length > NOME_MAX_LENGTH) {
      res.status(400).json({
        error: `Nome deve ter entre ${NOME_MIN_LENGTH} e ${NOME_MAX_LENGTH} caracteres.`,
      });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Senha deve ter pelo menos 8 caracteres.' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();

    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      res.status(409).json({ error: 'Email já cadastrado.' });
      return;
    }

    const verification = await verifyEmailIsReal(normalizedEmail);
    if (!verification.valid) {
      res.status(400).json({ error: verification.reason ?? 'Email inválido.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const today = getTodaySaoPaulo();

    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
      nome: nomeTrimmed,
      preferencias: DEFAULT_PREFERENCIAS,
      xp_diario: { ...DEFAULT_XP_DIARIO, data_reset: today },
      onboarding_completed: false,
    });

    const token = signToken(user.id.toString());
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /auth/register error:', error);
    res.status(500).json({ error: 'Erro ao criar conta.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!(await allowAuthAttempt(req, res, AUTH_RATE_LIMITS.login, email))) return;

    if (!email || !password) {
      res.status(400).json({ error: 'Email e senha são obrigatórios.' });
      return;
    }

    const user = await User.findOne(
      { email: email.toLowerCase().trim() },
      { select: '+passwordHash' },
    );
    if (!user?.passwordHash) {
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    if (isBanimentoAtivo(user.banimento)) {
      const ban = user.banimento!;
      res.status(403).json({
        error:
          ban.tipo === 'ban'
            ? `Conta banida: ${ban.motivo}`
            : `Conta suspensa até ${new Date(ban.ate!).toLocaleDateString('pt-BR')}: ${ban.motivo}`,
        banimento: ban,
      });
      return;
    }

    const token = signToken(user.id.toString());
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('POST /auth/login error:', error);
    res.status(500).json({ error: 'Erro ao fazer login.' });
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    await revokeAuthToken(req.authToken!, req.tokenExpiresAt!);
    res.json({ ok: true });
  } catch {
    res.status(503).json({ error: 'Não foi possível encerrar a sessão no servidor. Tente novamente.' });
  }
});

authRouter.get('/email/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json(await getEmailStatus(req.userId!));
  } catch (error) {
    console.error('GET /auth/email/status error:', error);
    res.status(500).json({ error: 'Erro ao consultar a verificação de email.' });
  }
});

authRouter.post(['/email/send-code', '/email/verify'], requireAuth, (_req: AuthRequest, res) => {
  res.status(503).json({ error: 'A confirmação de email ainda não está disponível. Avisaremos quando liberar.' });
});

authRouter.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body as { email?: string };

    if (!(await allowAuthAttempt(req, res, AUTH_RATE_LIMITS.forgotPassword, email))) return;

    if (!email?.trim()) {
      res.status(400).json({ error: 'Informe o email.' });
      return;
    }

    res.status(503).json({
      error: 'A recuperação automática ainda não está disponível na beta. Fale com o suporte.',
    });
  } catch (error) {
    console.error('POST /auth/forgot-password error:', error);
    res.status(500).json({ error: 'Erro ao processar solicitação.' });
  }
});

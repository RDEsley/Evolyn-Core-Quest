import { Router, type Request } from 'express';
import { User } from '../domain/User.js';
import { xpLevelFromTotal } from '../types/index.js';
import { petShareImage, PET_BY_ID, equippedPetId } from '../../../shared/pets.js';

/**
 * Links de convite com prévia bonita: `/u/<id>` devolve um HTML mínimo com as tags
 * Open Graph (nome, nível, semanas e a imagem do pet da pessoa) e manda para o perfil.
 * Robôs de prévia (WhatsApp, Telegram, X) não rodam JavaScript; por isso o servidor.
 */
export const shareRouter = Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALLBACK_ORIGIN = 'https://evolyn-core-quest.vercel.app';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

function originOf(req: Request): string {
  const configured = process.env.PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = req.get('x-forwarded-host') ?? req.get('host');
  if (!host) return FALLBACK_ORIGIN;
  const proto = req.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function renderSharePage(input: {
  origin: string;
  target: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
}): string {
  const t = escapeHtml(input.title);
  const d = escapeHtml(input.description);
  const url = escapeHtml(`${input.origin}${input.target}`);
  const image = escapeHtml(`${input.origin}${input.image}`);
  const alt = escapeHtml(input.imageAlt);
  const target = escapeHtml(input.target);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${t}</title>
<meta name="description" content="${d}" />
<meta property="og:type" content="profile" />
<meta property="og:site_name" content="Evolyn" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:title" content="${t}" />
<meta property="og:description" content="${d}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${image}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${alt}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${t}" />
<meta name="twitter:description" content="${d}" />
<meta name="twitter:image" content="${image}" />
<meta name="theme-color" content="#2d3166" />
<meta http-equiv="refresh" content="0;url=${target}" />
<link rel="canonical" href="${url}" />
</head><body style="margin:0;background:#2d3166;color:#fff;font-family:sans-serif;display:grid;place-items:center;min-height:100vh">
<a href="${target}" style="color:#8ff0b3">Abrir no Evolyn</a>
</body></html>`;
}

async function profileShare(req: Request, res: import('express').Response) {
  const id = String(req.params.id ?? '');
  const origin = originOf(req);
  if (!UUID.test(id)) {
    res.redirect(302, '/');
    return;
  }
  try {
    const user = await User.findById(id, { lean: true });
    if (!user || !user.onboarding_completed) {
      res.redirect(302, '/');
      return;
    }
    const firstName = user.nome.split(' ')[0] || user.nome;
    const level = xpLevelFromTotal(user.gamificacao.nivel_xp);
    const weeks = Number(user.gamificacao.semanas_atual ?? 0);
    const pet = equippedPetId({
      pet_equipado: user.cosmeticos?.pet_equipado,
      desbloqueados: user.cosmeticos?.desbloqueados,
      conquistas: user.gamificacao?.conquistas,
    });
    const parts = [`Nível ${level}`];
    if (weeks > 0) parts.push(`${weeks} ${weeks === 1 ? 'semana seguida' : 'semanas seguidas'}`);
    const tag = user.tag ? ` Me adiciona: #${user.tag}.` : '';
    res.set('Cache-Control', 'public, max-age=0, s-maxage=300');
    res.type('html').send(
      renderSharePage({
        origin,
        target: `/perfil/${id}`,
        title: `${firstName} está evoluindo no Evolyn`,
        description: `${parts.join(' · ')}. Rotina, treino e alimentação com um assistente que avisa na hora certa.${tag}`,
        image: petShareImage(pet),
        imageAlt: `${PET_BY_ID[pet].nome}, o pet de ${firstName} no Evolyn`,
      }),
    );
  } catch (error) {
    console.error('GET /u/:id error:', error);
    res.redirect(302, `/perfil/${id}`);
  }
}

shareRouter.get('/u/:id', profileShare);
shareRouter.get('/api/share/u/:id', profileShare);

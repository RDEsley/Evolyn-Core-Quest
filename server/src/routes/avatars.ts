import { Router } from 'express';
import { readAvatar } from '../services/avatar-storage.js';

/** Foto de perfil pública: carregada por `<img>`, que não envia o token da sessão. */
export const avatarsRouter = Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

avatarsRouter.get('/:userId', async (req, res) => {
  try {
    const avatar = UUID.test(req.params.userId) ? await readAvatar(req.params.userId) : null;
    if (!avatar) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).end();
      return;
    }
    // A URL salva no perfil muda a cada upload (?v=), então a imagem pode ficar em cache.
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.setHeader('Content-Type', avatar.contentType);
    res.send(avatar.data);
  } catch (error) {
    console.error('GET /api/avatars error:', error);
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).end();
  }
});

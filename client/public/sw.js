/* Service worker do Evolyn: app disponível offline + Web Push.
   A lista de arquivos e o build são injetados no build (scripts/build-sw.mjs).
   Em desenvolvimento a lista fica vazia e nada é guardado. */
const PRECACHE = self.__EVOLYN_PRECACHE__ || [];
const BUILD = self.__EVOLYN_BUILD__ || 'dev';
const SHELL_CACHE = `evolyn-shell-${BUILD}`;
const MEDIA_CACHE = 'evolyn-media-v1';
const MEDIA_PREFIXES = ['/media/', '/assets/', '/fonts/', '/brand/'];

self.addEventListener('install', (event) => {
  if (PRECACHE.length === 0) return;
  // Sem skipWaiting: o build novo só assume quando o app fecha ou o usuário toca em Atualizar.
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith('evolyn-shell-') && name !== SHELL_CACHE)
          .map((name) => caches.delete(name)),
      ),
    ),
  );
});

self.addEventListener('fetch', (event) => {
  if (PRECACHE.length === 0) return;
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Dados e versão sempre vêm da rede; o cache de dados é feito pelo próprio app.
  if (url.pathname.startsWith('/api/') || url.pathname === '/version.json' || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('/index.html', { cacheName: SHELL_CACHE }).then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && MEDIA_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
          const copy = response.clone();
          caches.open(MEDIA_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});

/** Ativação sob demanda — só quando o app pede SKIP_WAITING (Atualizar agora). */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let incoming;
  try {
    incoming = event.data.json();
  } catch {
    return;
  }

  const title = typeof incoming?.title === 'string' ? incoming.title.trim() : '';
  const body = typeof incoming?.body === 'string' ? incoming.body.trim() : '';
  if (!title || !body) return;

  const payload = {
    title,
    body,
    tag:
      typeof incoming.tag === 'string' && incoming.tag.trim()
        ? incoming.tag
        : 'evolyn-reminder',
    icon:
      typeof incoming.icon === 'string' && incoming.icon
        ? incoming.icon
        : '/media/notifications/icons/evolyn-192.png',
    badge:
      typeof incoming.badge === 'string' && incoming.badge
        ? incoming.badge
        : '/media/notifications/icons/evolyn-96.png',
    data: {
      source: 'evolyn',
      url:
        typeof incoming.data?.url === 'string' && incoming.data.url.startsWith('/')
          ? incoming.data.url
          : '/',
      reminderId: typeof incoming.data?.reminderId === 'string' ? incoming.data.reminderId : '',
      occurrenceKey: typeof incoming.data?.occurrenceKey === 'string' ? incoming.data.occurrenceKey : '',
      actionKind: typeof incoming.data?.actionKind === 'string' ? incoming.data.actionKind : '',
      waterAmountMl: Number.isFinite(Number(incoming.data?.waterAmountMl))
        ? Number(incoming.data.waterAmountMl)
        : undefined,
      actionToken: typeof incoming.data?.actionToken === 'string' ? incoming.data.actionToken : '',
    },
  };

  const actions = Array.isArray(incoming.actions)
    ? incoming.actions
        .filter((item) => item && typeof item.action === 'string' && typeof item.title === 'string')
        .slice(0, 2)
    : [];

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      // Each scheduled occurrence must alert even if the previous one is still visible.
      renotify: true,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      data: payload.data,
      actions,
    }),
  );
});

/** Conclui a tarefa da rotina direto do aviso. Devolve false se precisar abrir o app. */
async function completeFromNotification(data) {
  try {
    const response = await fetch('/api/routine/notification-done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: data.actionToken }),
    });
    if (!response.ok) return false;
    const result = await response.json().catch(() => ({}));
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: 'evolyn:routine-changed' });
    await self.registration.showNotification(result.day_complete ? 'Rotina do dia completa!' : 'Feito!', {
      body: result.day_complete && result.xp ? `+${result.xp} XP no Evolyn.` : 'Marcado na sua rotina.',
      tag: `${data.reminderId || 'evolyn'}:done`,
      icon: '/media/notifications/icons/evolyn-192.png',
      badge: '/media/notifications/icons/evolyn-96.png',
      silent: true,
      data: { source: 'evolyn', url: '/rotina' },
    });
    return true;
  } catch {
    return false;
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  const action = event.action;
  const data = event.notification.data || {};
  if (action === 'complete' && data.actionToken) {
    // Sem abrir o app; se falhar (sem rede, token vencido), cai no caminho antigo e abre a Rotina.
    event.waitUntil(
      completeFromNotification(data).then((ok) => (ok ? undefined : openTarget(targetUrl, action, data))),
    );
    return;
  }
  event.waitUntil(openTarget(targetUrl, action, data));
});

function openTarget(targetUrl, action, data) {
  const target = new URL(targetUrl, self.location.origin);
  if (action === 'complete' || action === 'water') {
    target.searchParams.set('notification_action', action);
    if (data.reminderId) target.searchParams.set('reminder_id', data.reminderId);
    if (data.occurrenceKey) target.searchParams.set('occurrence_key', data.occurrenceKey);
    if (data.waterAmountMl) target.searchParams.set('amount_ml', String(data.waterAmountMl));
  }
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if ('focus' in client) {
        client.navigate(target.toString());
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(target.toString());
    return undefined;
  });
}

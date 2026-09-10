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
    },
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      data: payload.data,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    }),
  );
});

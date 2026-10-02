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

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  const action = event.action;
  const data = event.notification.data || {};
  const target = new URL(targetUrl, self.location.origin);
  if (action === 'complete' || action === 'water') {
    target.searchParams.set('notification_action', action);
    if (data.reminderId) target.searchParams.set('reminder_id', data.reminderId);
    if (data.occurrenceKey) target.searchParams.set('occurrence_key', data.occurrenceKey);
    if (data.waterAmountMl) target.searchParams.set('amount_ml', String(data.waterAmountMl));
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(target.toString());
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target.toString());
      return undefined;
    }),
  );
});

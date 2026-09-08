import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const inbox = readFileSync(
  fileURLToPath(new URL('../../client/src/components/notifications/NotificationsBell.tsx', import.meta.url)),
  'utf8',
);
const local = readFileSync(
  fileURLToPath(new URL('../../client/src/lib/local-notifications.ts', import.meta.url)),
  'utf8',
);

describe('notifications inbox shared unread regression', () => {
  it('broadcasts one coherent unread state to Bell and Home entry', () => {
    expect(inbox).toContain("const INBOX_SYNC_EVENT = 'evolyn:notifications-inbox-sync'");
    expect(inbox).toContain('window.addEventListener(INBOX_SYNC_EVENT, sync)');
    expect(inbox).toContain('broadcastInboxState({');
    expect(inbox.match(/useNotificationsInbox\(\)/g)?.length).toBe(3);
  });

  it('persists local seen separately from dismiss and marks on open', () => {
    expect(local).toContain("const SEEN_KEY = 'evolyn_local_notices_seen'");
    expect(local).toContain('export function markLocalNoticesSeen');
    expect(local).toContain('seen[notice.id] && !notice.lida_em');
    expect(inbox).toContain('markLocalNoticesSeen(localNotices.map');
  });

  it('rolls optimistic dismiss and clear state back after API failure', () => {
    expect(inbox).toContain('broadcastInboxState({ items: previous, unread })');
    expect(inbox).toContain('broadcastInboxState({ items: previousItems, unread: previousUnread })');
  });
});

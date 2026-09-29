import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('Admin Control Center API contracts', () => {
  const routes = read('server/src/routes/admin.ts');

  it('keeps authentication and roles server-authoritative', () => {
    expect(routes).toContain('adminRouter.use(requireAuth)');
    expect(routes).toContain("!['admin', 'moderador'].includes(roleOf(actor))");
    expect(routes).toContain("roleOf(actorOf(res)) !== 'admin'");
    expect(routes).toContain("adminRouter.patch('/users/:id'");
    expect(routes).toContain('parseAdminUserPatch(req.body)');
    expect(routes).toContain('canModerateTarget');
    expect(routes).toContain("adminRouter.post('/users/:id/unban'");
  });

  it('keeps the first overview request limited to exact summaries', () => {
    const overview = routes.slice(routes.indexOf("adminRouter.get('/overview'"), routes.indexOf("adminRouter.get('/ratings'"));
    expect(overview).toContain('AdminUsers.count()');
    expect(overview).toContain('Ratings.summary()');
    expect(overview).toContain('UserReports.countPending()');
    expect(overview).toContain('SupportMessages.countPending()');
    expect(overview).not.toContain('User.find(');
    expect(overview).not.toContain('listAll');
    expect(overview).not.toContain('SupportMessages.list');
  });

  it('uses bounded page queries and batches report user lookups', () => {
    expect(routes).toContain("adminRouter.get('/users'");
    expect(routes).toContain('page * ADMIN_PAGE_SIZE');
    expect(routes).toContain('hasMore: users.length > ADMIN_PAGE_SIZE');
    expect(routes).toContain('SupportMessages.listPage');
    expect(routes).toContain('UserReports.listPage');
    expect(routes).toContain('Ratings.listPage');
    expect(routes).toContain('AdminUsers.findByIds');
  });

  it('does not expose stored support metadata without an allowlist', () => {
    expect(routes).toContain('sanitizeSupportMetadata(message.metadata)');
    const supportPatch = routes.slice(routes.indexOf("adminRouter.patch('/support/:id'"), routes.indexOf("adminRouter.get('/reports/pending-count'"));
    expect(supportPatch).toContain('metadata: message.kind === \'bug\' ? sanitizeSupportMetadata(message.metadata) : {}');
    const users = read('server/src/routes/users.ts');
    expect(users).toContain('body.kind === \'bug\' ? sanitizeSupportMetadata(body.metadata) : {}');
  });
});

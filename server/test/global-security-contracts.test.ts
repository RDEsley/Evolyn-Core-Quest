import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
function sources(path: string): string[] {
  return readdirSync(resolve(root, path), { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? sources(`${path}/${entry.name}`) : /\.(ts|tsx|js)$/.test(entry.name) ? [read(`${path}/${entry.name}`)] : []);
}
describe('global security contracts', () => {
  it('does not expose service credentials or privileged database clients in browser sources', () => {
    for (const source of sources('client/src')) {
      expect(source).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|VITE_\w*(SERVICE_ROLE|SECRET_KEY)|createClient\([^)]*supabase/i);
    }
  });
  it('externalizes shell code and stages compatible web CSP without enforcing unverified restrictions', () => {
    const html = read('client/index.html');
    expect(html).not.toMatch(/<script\b(?![^>]*\bsrc=)[^>]*>|<style\b/);
    expect(html).toContain('/boot-shell.js'); expect(html).toContain('/boot-shell.css');
    expect(read('client/public/boot-shell.js')).toContain('evolyn:app-ready');
    const config = JSON.parse(read('vercel.json'));
    const headers = config.headers[0].headers;
    const csp = headers.find((header: { key: string }) => header.key === 'Content-Security-Policy-Report-Only').value;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain('https://fonts.googleapis.com');
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).not.toContain("'unsafe-eval'");
  });
  it('restricts revocations and application tables without adding permissive RLS policies', () => {
    const grants = read('supabase/migrations/20261004200014_global_service_only_grants.sql');
    const auth = read('supabase/migrations/20261004200017_auth_token_revocations.sql');
    expect(grants).toContain('from public, anon, authenticated');
    expect(grants).toContain('grant select on table public.health_ping to anon');
    expect(grants + auth).not.toMatch(/create policy|using\s*\(true\)/i);
    expect(auth).toContain('enable row level security');
    expect(auth).toContain('expires_at < now()');
  });
  it('keeps rewarded ads disabled rather than accepting a watched client boolean', () => {
    expect(read('server/src/services/level-rewards.ts')).toContain('rewardedAdsAvailable: false');
    const plant = read('server/src/routes/plant.ts');
    expect(plant).toMatch(/post\('\/boost\/rewarded'[\s\S]*?status\(503\)/);
    for (const source of [plant, read('server/src/routes/level-rewards.ts')]) {
      expect(source).not.toMatch(/req\.body\.watched|watched\s*===\s*true/);
    }
  });
  it('keeps active economy notes consistent with points and the separate XP cap', () => {
    const notes = read('docs/internal/NOTES.md');
    expect(notes).toContain('## Fonte atual da economia');
    expect(notes).toContain('ACTIVITY_NOTE_DAILY_XP_CAP = 500');
    expect(notes).not.toMatch(/ACTIVITY_DAILY_XP_CAP = 100|NOTA_XP_POR_CHECK = 1|DailyXpMetaCard|activity_ganho_hoje >= 100/);
    expect(read('docs/internal/DEVLOG.md')).toContain('## HISTÓRICO');
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914154500_cron_job_run_details_retention_14d.sql'),
  'utf8',
).toLowerCase();

describe('pg_cron history retention migration', () => {
  it('keeps 14 days and schedules one stable daily cleanup job', () => {
    expect(sql).toContain("'evolyn-cron-job-run-details-retention'");
    expect(sql).toContain("interval '14 days'");
    expect(sql).toContain("'17 4 * * *'");
    expect(sql).toContain('delete from cron.job_run_details');
  });

  it('does not modify jobs or Evolyn business data', () => {
    expect(sql).not.toMatch(/delete\s+from\s+cron\.job(?:\s|;)/);
    expect(sql).not.toContain('update cron.job');
    expect(sql).not.toContain('evolyn-reminder-push');
    expect(sql).not.toContain('delete from public.');
  });
});

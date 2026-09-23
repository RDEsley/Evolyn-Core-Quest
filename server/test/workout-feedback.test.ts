import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');

describe('feedback pós-treino', () => {
  it('permite somente três respostas de esforço e registra dor em campo separado', () => {
    const sql = readFileSync(
      resolve(root, 'supabase/migrations/20260923145519_workout_completion_feedback.sql'),
      'utf8',
    );
    const route = readFileSync(resolve(root, 'server/src/routes/workouts.ts'), 'utf8');
    expect(sql).toContain("('easy', 'adequate', 'difficult')");
    expect(sql).toContain('pain_reported boolean not null default false');
    expect(sql).toContain('h.id = p_workout_history_id and h.usuario_id = p_user_id');
    expect(sql).toContain('on conflict (workout_history_id) do update');
    expect(sql).toContain('grant execute on function public.save_workout_completion_feedback');
    expect(route).toContain("workoutsRouter.post('/feedback'");
    expect(route).toContain("typeof painReported !== 'boolean'");
  });
});

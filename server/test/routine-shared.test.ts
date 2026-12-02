import { describe, expect, it } from 'vitest';
import {
  blockState,
  blocksForDay,
  dayProgress,
  isOnTime,
  normalizeRoutineBlock,
  suggestForTitle,
  weekStartOf,
  type RoutineBlock,
} from '../../shared/routine/index.js';
import { deriveRoutineBlockReminders, routineBlockIdFromReminderId, reminderDeepLinkUrl, isPersonalReminderId } from '../../shared/reminders.js';
import { reminderActionKind } from '../../shared/notification-catalog.js';

const ID = '11111111-1111-4111-8111-111111111111';
const block = (patch: Partial<RoutineBlock> = {}): RoutineBlock => ({
  id: ID, title: 'Estudar japonês', icon: 'languages', tone: 'xp', kind: 'task', start_time: '20:00',
  duration_min: 60, weekdays: [1, 3], once_date: null,
  reminder: { enabled: true, offset_min: 0, at_end: false, follow_up: false }, steps: [], sort_order: 0, ...patch,
});

describe('Rotina: agenda', () => {
  it('ordena por horário e deixa "qualquer hora" no fim', () => {
    const list = blocksForDay([block({ id: 'b', start_time: null }), block({ id: 'a', start_time: '07:30' }), block()], '2026-11-09');
    expect(list.map((item) => item.id)).toEqual(['a', ID, 'b']);
  });
  it('bloco criado depois do horário não cobra aquele dia (plano montado à noite)', () => {
    // 2026-11-09 é segunda; criado às 21h de Brasília (00h UTC do dia 10).
    const breakfast = block({ start_time: '07:30', duration_min: 20, created_at: '2026-11-10T00:00:00.000Z' });
    const lateNight = block({ id: 'late', start_time: '22:00', created_at: '2026-11-10T00:00:00.000Z' });
    expect(blocksForDay([breakfast, lateNight], '2026-11-09').map((item) => item.id)).toEqual(['late']);
    expect(dayProgress([breakfast, lateNight], [], '2026-11-09').tasks).toBe(1);
    // Na próxima ocorrência o bloco aparece normalmente.
    expect(blocksForDay([breakfast], '2026-11-11')).toHaveLength(1);
    // Sem data de criação (bloco ainda só no aparelho) nada muda.
    expect(blocksForDay([block({ start_time: '07:30' })], '2026-11-09')).toHaveLength(1);
  });
  it('bloco de data única só aparece naquele dia', () => {
    const once = block({ weekdays: [], once_date: '2026-11-12' });
    expect(blocksForDay([once], '2026-11-12')).toHaveLength(1);
    expect(blocksForDay([once], '2026-11-19')).toHaveLength(0);
  });
  it('estados: a seguir, agora, atrasado, aviso passado e feito', () => {
    expect(blockState(block(), undefined, 'today', 19 * 60)).toBe('next');
    expect(blockState(block(), undefined, 'today', 20 * 60 + 10)).toBe('now');
    expect(blockState(block(), undefined, 'today', 22 * 60)).toBe('late');
    expect(blockState(block({ kind: 'notice' }), undefined, 'past', 0)).toBe('notice-past');
    expect(blockState(block(), { status: 'done' }, 'today', 0)).toBe('done');
  });
  it('no horário: de 30 min antes até 60 min depois do fim', () => {
    expect(isOnTime(block(), 19 * 60 + 30)).toBe(true);
    expect(isOnTime(block(), 22 * 60)).toBe(true);
    expect(isOnTime(block(), 22 * 60 + 1)).toBe(false);
  });
  it('progresso conta só tarefas', () => {
    const blocks = [block(), block({ id: 'n', kind: 'notice' })];
    const logs = [{ id: 'l', block_id: ID, day_key: '2026-11-09', status: 'done' as const, completed_at: 'x', on_time: true, xp_awarded: 20 }];
    expect(dayProgress(blocks, logs, '2026-11-09')).toEqual({ tasks: 1, done: 1, onTime: 1 });
  });
  it('semana começa na segunda', () => {
    expect(weekStartOf('2026-11-15')).toBe('2026-11-09');
    expect(weekStartOf('2026-11-09')).toBe('2026-11-09');
  });
});

describe('Rotina: validação e sugestões', () => {
  it('recusa sem nome ou sem dias', () => {
    expect(normalizeRoutineBlock({ ...block(), title: ' ' })).toMatchObject({ ok: false });
    expect(normalizeRoutineBlock({ ...block(), weekdays: [] })).toMatchObject({ ok: false });
  });
  it('sem horário não avisa', () => {
    const parsed = normalizeRoutineBlock({ ...block(), start_time: null });
    expect(parsed.ok && parsed.block.reminder.enabled).toBe(false);
  });
  it('sugere pelo nome sem casar palavras curtas no meio', () => {
    expect(suggestForTitle('Correr no parque')).toMatchObject({ icon: 'footprints', tone: 'treino' });
    expect(suggestForTitle('Acabou o trabalho')).toMatchObject({ kind: 'notice' });
    expect(suggestForTitle('Orar')).toMatchObject({ icon: 'hand-heart' });
    expect(suggestForTitle('agora')).toBeNull();
  });
});

describe('Rotina: avisos', () => {
  it('gera início com antecedência, fim e lembrete de novo', () => {
    const list = deriveRoutineBlockReminders([block({ reminder: { enabled: true, offset_min: 10, at_end: true, follow_up: true } })]);
    expect(list.map((item) => item.id)).toEqual([`block:${ID}:start`, `block:${ID}:end`, `block:${ID}:follow`]);
    expect(list[0]!.schedule).toEqual({ kind: 'recurring', times: ['19:50'], weekdays: [1, 3] });
    expect(list[1]!.schedule).toMatchObject({ times: ['21:00'] });
    expect(list[2]!.schedule).toMatchObject({ times: ['21:15'] });
  });
  it('não lembra de novo o que já foi feito hoje e ignora bloco sem horário', () => {
    const list = deriveRoutineBlockReminders(
      [block({ reminder: { enabled: true, offset_min: 0, at_end: false, follow_up: true } }), block({ id: 'x', start_time: null })],
      { doneToday: new Set([ID]) },
    );
    expect(list.map((item) => item.id)).toEqual([`block:${ID}:start`]);
  });
  it('aviso de bloco é derivado, abre o bloco e tarefa tem "Concluir"', () => {
    expect(isPersonalReminderId(`block:${ID}:start`)).toBe(false);
    expect(routineBlockIdFromReminderId(`block-notice:${ID}:end`)).toBe(ID);
    expect(reminderDeepLinkUrl(`block:${ID}:start`)).toBe(`/rotina?bloco=${ID}`);
    expect(reminderActionKind(`block:${ID}:start`)).toBe('activity');
    expect(reminderActionKind(`block-notice:${ID}:start`)).toBe('notice');
  });
});

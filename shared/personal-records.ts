import type { ModoExercicio, PersonalRecordNotice, WorkoutExerciseEntry } from './types/index.js';

export interface ExercisePersonalRecord {
  slug: string;
  nome: string;
  modo: ModoExercicio;
  melhor_valor: number;
  unidade: 'reps' | 'segundos';
  concluido_em: string;
}

function recordKey(ex: Pick<PersonalRecordExerciseInput, 'slug' | 'modo'>): string {
  return `${ex.slug}:${ex.modo}`;
}

/**
 * Campos mínimos pra calcular PR — mais estreito que `WorkoutExerciseEntry`
 * de propósito, pra outros consumidores (ex.: o feed narrativo do Mapa da
 * Campanha) reusarem o mesmo cálculo sem precisar montar o shape completo.
 */
export type PersonalRecordExerciseInput = Pick<
  WorkoutExerciseEntry,
  'slug' | 'nome' | 'modo' | 'series' | 'repeticoes_realizadas'
> & {
  /** Opcional aqui (WorkoutExerciseEntry exige, mas exercícios em modo reps não têm). */
  duracao_segundos?: number;
};

/**
 * Volume da sessão para o exercício: série × repetições (modo reps) ou
 * série × duração do hold (modo tempo). Cresce de verdade com o nível do
 * usuário e o esquema de reps escolhido, mesmo sem input livre de esforço.
 */
function exerciseVolume(
  ex: Pick<
    PersonalRecordExerciseInput,
    'modo' | 'series' | 'repeticoes_realizadas' | 'duracao_segundos'
  >,
): number {
  const series = ex.series ?? 1;
  if (ex.modo === 'tempo') return series * (ex.duracao_segundos ?? 0);
  return series * (ex.repeticoes_realizadas ?? 0);
}

export function computePersonalRecords(
  histories: Array<{ exercicios: PersonalRecordExerciseInput[]; concluido_em: Date | string }>,
): Map<string, ExercisePersonalRecord> {
  const records = new Map<string, ExercisePersonalRecord>();
  for (const history of histories) {
    for (const ex of history.exercicios) {
      if (!ex.modo) continue;
      const valor = exerciseVolume(ex);
      if (valor <= 0) continue;
      const current = records.get(recordKey(ex));
      if (current && valor <= current.melhor_valor) continue;
      records.set(recordKey(ex), {
        slug: ex.slug,
        nome: ex.nome,
        modo: ex.modo,
        melhor_valor: valor,
        unidade: ex.modo === 'tempo' ? 'segundos' : 'reps',
        concluido_em:
          typeof history.concluido_em === 'string'
            ? history.concluido_em
            : history.concluido_em.toISOString(),
      });
    }
  }
  return records;
}

/** Compara o volume da sessão recém-concluída contra os recordes anteriores (exclui esta sessão). */
export function diffNewPersonalRecords(
  previous: Map<string, ExercisePersonalRecord>,
  currentExercises: PersonalRecordExerciseInput[],
): PersonalRecordNotice[] {
  const sessionBest = new Map<string, { slug: string; nome: string; modo: ModoExercicio; valor: number }>();
  for (const ex of currentExercises) {
    if (!ex.modo) continue;
    const valor = exerciseVolume(ex);
    if (valor <= 0) continue;
    const existing = sessionBest.get(recordKey(ex));
    if (!existing || valor > existing.valor) {
      sessionBest.set(recordKey(ex), { slug: ex.slug, nome: ex.nome, modo: ex.modo, valor });
    }
  }

  const notices: PersonalRecordNotice[] = [];
  for (const [, ex] of sessionBest) {
    const prev = previous.get(`${ex.slug}:${ex.modo}`);
    if (prev && ex.valor > prev.melhor_valor) {
      notices.push({
        slug: ex.slug,
        nome: ex.nome,
        modo: ex.modo,
        valor_anterior: prev.melhor_valor,
        valor_novo: ex.valor,
        unidade: ex.modo === 'tempo' ? 'segundos' : 'reps',
      });
    }
  }
  return notices;
}

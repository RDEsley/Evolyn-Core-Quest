import {
  ABDOMINAL_TRAINING_FOCUS_ORDER,
  getAbdominalTrainingMeta,
} from '../../../shared/abdominal-training-catalog.js';
import type { NivelUsuario, RestricaoFisica } from '../types/index.js';
import type { ExerciseDocument } from '../repositories/exercise-repository.js';

const LEVEL_RANK: Record<NivelUsuario, number> = {
  iniciante: 1,
  intermediario: 2,
  avancado: 3,
};

const MAX_EXERCISE_LEVEL: Record<NivelUsuario, number> = {
  iniciante: 2,
  intermediario: 3,
  avancado: 4,
};

const PRIORITY_RANK: Record<string, number> = {
  S: 0,
  A: 1,
  B: 2,
  dinamico: 2,
  isometrico: 2,
  C: 3,
};

function seededJitter(seed: string, slug: string): number {
  let hash = 0;
  for (const char of `${seed}:${slug}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % 1000) / 1000;
}

export function filterEligibleAbdominalExercises(
  catalog: ExerciseDocument[],
  options: {
    level: NivelUsuario;
    restrictions?: Iterable<RestricaoFisica>;
    blockedSlugs?: Iterable<string>;
  },
): ExerciseDocument[] {
  const restrictions = new Set(options.restrictions ?? []);
  const blocked = new Set(options.blockedSlugs ?? []);
  return catalog.filter((exercise) => {
    const meta = getAbdominalTrainingMeta(exercise.slug);
    return Boolean(
      meta &&
        exercise.nivel <= MAX_EXERCISE_LEVEL[options.level] &&
        LEVEL_RANK[meta.minimumLevel] <= LEVEL_RANK[options.level] &&
        !blocked.has(exercise.slug) &&
        !exercise.contraindicacoes.some((item) => restrictions.has(item as RestricaoFisica)),
    );
  });
}

/** Seleciona uma fila previsível por dia, mas penaliza repetição e padrões duplicados. */
export function selectVariedAbdominalExercises(
  candidates: ExerciseDocument[],
  options: {
    target: number;
    seed: string;
    preferredSlugs?: Iterable<string>;
    recentUsage?: ReadonlyMap<string, number>;
  },
): ExerciseDocument[] {
  const preferred = new Set(options.preferredSlugs ?? []);
  const recent = options.recentUsage ?? new Map<string, number>();
  const selected: ExerciseDocument[] = [];
  const remaining = [...new Map(candidates.map((item) => [item.slug, item])).values()];
  const focusCounts = new Map(ABDOMINAL_TRAINING_FOCUS_ORDER.map((focus) => [focus, 0]));

  while (selected.length < options.target && remaining.length > 0) {
    remaining.sort((a, b) => {
      const score = (exercise: ExerciseDocument) => {
        const meta = getAbdominalTrainingMeta(exercise.slug);
        const focusPenalty = meta ? (focusCounts.get(meta.focus) ?? 0) * 4 : 20;
        const recentPenalty = (recent.get(exercise.slug) ?? 0) * 7;
        const preferredBonus = preferred.has(exercise.slug) ? -3 : 0;
        return (
          (PRIORITY_RANK[exercise.prioridade] ?? 3) +
          focusPenalty +
          recentPenalty +
          preferredBonus +
          seededJitter(options.seed, exercise.slug) * 2
        );
      };
      return score(a) - score(b);
    });
    const next = remaining.shift();
    if (!next) break;
    selected.push(next);
    const focus = getAbdominalTrainingMeta(next.slug)?.focus;
    if (focus) focusCounts.set(focus, (focusCounts.get(focus) ?? 0) + 1);
  }

  return selected;
}

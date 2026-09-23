import type { NivelUsuario } from './types/index.js';

export type AbdominalTrainingFocus =
  | 'flexao'
  | 'lower_emphasis'
  | 'obliquos'
  | 'estabilizacao'
  | 'dynamic_core';

export interface AbdominalExerciseTrainingMeta {
  focus: AbdominalTrainingFocus;
  minimumLevel: NivelUsuario;
  aliases: readonly string[];
}

/**
 * Taxonomia de produto do Treino abdominal. Os campos persistidos antigos
 * (superior/inferior/core/completo) continuam válidos para compatibilidade;
 * esta camada descreve o padrão de movimento usado pela recomendação 2.0.
 */
export const ABDOMINAL_TRAINING_META = {
  crunch: { focus: 'flexao', minimumLevel: 'iniciante', aliases: ['abdominal curto'] },
  'reverse-crunch': {
    focus: 'lower_emphasis',
    minimumLevel: 'iniciante',
    aliases: ['abdominal reverso', 'abdominal invertido'],
  },
  'bicycle-crunch': {
    focus: 'obliquos',
    minimumLevel: 'iniciante',
    aliases: ['abdominal bicicleta', 'bicicleta'],
  },
  'mountain-climbers': {
    focus: 'dynamic_core',
    minimumLevel: 'intermediario',
    aliases: ['escalador', 'mountain climber'],
  },
  'leg-raises': {
    focus: 'lower_emphasis',
    minimumLevel: 'intermediario',
    aliases: ['elevacao de pernas', 'leg raise'],
  },
  plank: { focus: 'estabilizacao', minimumLevel: 'iniciante', aliases: ['prancha'] },
  'heel-touches': {
    focus: 'obliquos',
    minimumLevel: 'iniciante',
    aliases: ['toque nos calcanhares', 'heel touch'],
  },
  'hollow-hold': {
    focus: 'estabilizacao',
    minimumLevel: 'intermediario',
    aliases: ['hollow body hold', 'posicao oca'],
  },
  'scissor-kicks': {
    focus: 'lower_emphasis',
    minimumLevel: 'intermediario',
    aliases: ['tesoura abdominal', 'tesoura'],
  },
  'windshield-wipers': {
    focus: 'obliquos',
    minimumLevel: 'avancado',
    aliases: ['limpador de para-brisa'],
  },
  'plank-jacks': {
    focus: 'dynamic_core',
    minimumLevel: 'intermediario',
    aliases: ['prancha com polichinelo'],
  },
  'v-hold': {
    focus: 'estabilizacao',
    minimumLevel: 'avancado',
    aliases: ['posicao em v', 'isometria em v'],
  },
  'russian-twist': {
    focus: 'obliquos',
    minimumLevel: 'intermediario',
    aliases: ['rotacao russa'],
  },
  'flutter-kicks': {
    focus: 'lower_emphasis',
    minimumLevel: 'intermediario',
    aliases: ['chutes alternados'],
  },
  'sit-up': {
    focus: 'flexao',
    minimumLevel: 'intermediario',
    aliases: ['abdominal completo', 'sit up'],
  },
  'side-plank': {
    focus: 'estabilizacao',
    minimumLevel: 'iniciante',
    aliases: ['prancha lateral'],
  },
  'spiderman-plank': {
    focus: 'obliquos',
    minimumLevel: 'intermediario',
    aliases: ['prancha homem aranha', 'spiderman'],
  },
  'knee-tucks': {
    focus: 'lower_emphasis',
    minimumLevel: 'iniciante',
    aliases: ['joelhos ao peito sentado', 'seated knee tucks'],
  },
  'cross-crunch': {
    focus: 'obliquos',
    minimumLevel: 'iniciante',
    aliases: ['abdominal cruzado'],
  },
  'frog-crunch': {
    focus: 'flexao',
    minimumLevel: 'iniciante',
    aliases: ['abdominal sapo'],
  },
  'reverse-crunch-hip-lift': {
    focus: 'lower_emphasis',
    minimumLevel: 'avancado',
    aliases: ['abdominal reverso com elevacao de quadril'],
  },
  'v-ups': {
    focus: 'flexao',
    minimumLevel: 'avancado',
    aliases: ['abdominal em v', 'v up'],
  },
  'sprinter-sit-up': {
    focus: 'dynamic_core',
    minimumLevel: 'avancado',
    aliases: ['abdominal velocista', 'sprinter'],
  },
  'plank-knee-to-elbow': {
    focus: 'dynamic_core',
    minimumLevel: 'intermediario',
    aliases: ['prancha joelho ao cotovelo'],
  },
  'plank-hip-dips': {
    focus: 'obliquos',
    minimumLevel: 'intermediario',
    aliases: ['prancha com rotacao de quadril', 'hip dips'],
  },
  'cross-body-mountain-climbers': {
    focus: 'dynamic_core',
    minimumLevel: 'avancado',
    aliases: ['escalador cruzado'],
  },
  'standing-cross-crunch': {
    focus: 'dynamic_core',
    minimumLevel: 'iniciante',
    aliases: ['abdominal cruzado em pe'],
  },
} as const satisfies Readonly<Record<string, AbdominalExerciseTrainingMeta>>;

export type ActiveAbdominalExerciseSlug = keyof typeof ABDOMINAL_TRAINING_META;

export const ABDOMINAL_TRAINING_FOCUS_ORDER: readonly AbdominalTrainingFocus[] = [
  'flexao',
  'lower_emphasis',
  'obliquos',
  'estabilizacao',
  'dynamic_core',
];

export const ABDOMINAL_TRAINING_FOCUS_LABELS: Record<AbdominalTrainingFocus, string> = {
  flexao: 'Reto abdominal',
  lower_emphasis: 'Controle pélvico',
  obliquos: 'Oblíquos',
  estabilizacao: 'Estabilidade',
  dynamic_core: 'Core dinâmico',
};

export function getAbdominalTrainingMeta(slug: string): AbdominalExerciseTrainingMeta | null {
  return ABDOMINAL_TRAINING_META[slug as ActiveAbdominalExerciseSlug] ?? null;
}

export function isAbdominalTrainingExercise(slug: string): slug is ActiveAbdominalExerciseSlug {
  return getAbdominalTrainingMeta(slug) != null;
}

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

export function isEligibleAbdominalExercise(
  exercise: {
    slug: string;
    nivel: number;
    ativo?: boolean;
    contraindicacoes?: Iterable<string>;
  },
  options: {
    level: NivelUsuario;
    restrictions?: Iterable<string>;
    blockedSlugs?: Iterable<string>;
  },
): boolean {
  const meta = getAbdominalTrainingMeta(exercise.slug);
  if (!meta || exercise.ativo === false) return false;
  if (exercise.nivel > MAX_EXERCISE_LEVEL[options.level]) return false;
  if (LEVEL_RANK[meta.minimumLevel] > LEVEL_RANK[options.level]) return false;
  if (new Set(options.blockedSlugs ?? []).has(exercise.slug)) return false;
  const restrictions = new Set(options.restrictions ?? []);
  return ![...(exercise.contraindicacoes ?? [])].some((item) => restrictions.has(item));
}

export function countAbdominalTrainingFocusSessions(
  sessions: ReadonlyArray<ReadonlyArray<{ slug?: unknown }>>,
): Record<AbdominalTrainingFocus, number> {
  const counts = Object.fromEntries(
    ABDOMINAL_TRAINING_FOCUS_ORDER.map((focus) => [focus, 0]),
  ) as Record<AbdominalTrainingFocus, number>;

  for (const exercises of sessions) {
    const sessionFocuses = new Set<AbdominalTrainingFocus>();
    for (const exercise of exercises) {
      const focus =
        typeof exercise.slug === 'string' ? getAbdominalTrainingMeta(exercise.slug)?.focus : null;
      if (focus) sessionFocuses.add(focus);
    }
    for (const focus of sessionFocuses) counts[focus] += 1;
  }

  return counts;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function matchesAbdominalExerciseSearch(
  exercise: { slug: string; nome: string; nome_pt?: string },
  query: string,
): boolean {
  const normalizedQuery = normalizeSearchText(query.trim());
  if (!normalizedQuery) return true;
  const meta = getAbdominalTrainingMeta(exercise.slug);
  return [exercise.nome, exercise.nome_pt ?? '', exercise.slug, ...(meta?.aliases ?? [])].some((term) =>
    normalizeSearchText(term).includes(normalizedQuery),
  );
}

import type {
  IWorkoutPreset,
  NivelUsuario,
  Objetivo,
  TreinoBase,
} from '../../types/index.js';
import { getExerciseParamsForNivel } from '../../types/index.js';
import { allExercises } from './all-exercises.js';

const exercisesBySlug = new Map(allExercises.map((item) => [item.slug, item]));

const SERIES_BY_LEVEL: Record<NivelUsuario, number> = {
  iniciante: 2,
  intermediario: 3,
  avancado: 3,
};

interface PresetBlueprint {
  ciclo: TreinoBase;
  title: string;
  descriptions: Record<NivelUsuario, string>;
  objective: Objetivo;
  slugs: Record<NivelUsuario, string[]>;
}

const BLUEPRINTS: PresetBlueprint[] = [
  {
    ciclo: 'A',
    title: 'Fundamentos',
    objective: 'manutencao',
    descriptions: {
      iniciante: 'Base técnica com flexão, controle pélvico, oblíquos e estabilidade.',
      intermediario: 'Fundamentos com mais variedade e controle de movimento.',
      avancado: 'Fundamentos em volume consistente, sem sacrificar a execução.',
    },
    slugs: {
      iniciante: ['crunch', 'reverse-crunch', 'heel-touches', 'plank'],
      intermediario: ['crunch', 'knee-tucks', 'bicycle-crunch', 'side-plank', 'plank'],
      avancado: [
        'sit-up',
        'reverse-crunch',
        'russian-twist',
        'hollow-hold',
        'plank-knee-to-elbow',
      ],
    },
  },
  {
    ciclo: 'B',
    title: 'Reto abdominal',
    objective: 'definicao',
    descriptions: {
      iniciante: 'Flexões curtas do tronco com execução controlada.',
      intermediario: 'Maior estímulo do reto abdominal com amplitudes variadas.',
      avancado: 'Flexões exigentes de tronco e quadril para praticantes experientes.',
    },
    slugs: {
      iniciante: ['crunch', 'frog-crunch', 'reverse-crunch', 'plank'],
      intermediario: ['crunch', 'frog-crunch', 'sit-up', 'bicycle-crunch', 'hollow-hold'],
      avancado: ['crunch', 'sit-up', 'v-ups', 'jackknife-sit-up', 'hollow-hold'],
    },
  },
  {
    ciclo: 'C',
    title: 'Controle pélvico',
    objective: 'forca',
    descriptions: {
      iniciante: 'Aprenda a aproximar a pelve das costelas sem embalo.',
      intermediario: 'Elevações e alternâncias com a lombar sob controle.',
      avancado: 'Progressões de alavanca longa e elevação de quadril.',
    },
    slugs: {
      iniciante: ['reverse-crunch', 'knee-tucks', 'plank', 'heel-touches'],
      intermediario: [
        'reverse-crunch',
        'knee-tucks',
        'scissor-kicks',
        'flutter-kicks',
        'plank',
      ],
      avancado: [
        'leg-raises',
        'reverse-crunch-hip-lift',
        'scissor-kicks',
        'v-hold',
        'hollow-hold',
      ],
    },
  },
  {
    ciclo: 'D',
    title: 'Oblíquos',
    objective: 'definicao',
    descriptions: {
      iniciante: 'Flexões diagonais e laterais de baixa complexidade.',
      intermediario: 'Rotação e estabilidade lateral em diferentes posições.',
      avancado: 'Oblíquos sob maior alavanca, rotação e controle.',
    },
    slugs: {
      iniciante: ['heel-touches', 'cross-crunch', 'bicycle-crunch', 'side-plank'],
      intermediario: [
        'bicycle-crunch',
        'russian-twist',
        'side-plank',
        'spiderman-plank',
        'plank-hip-dips',
      ],
      avancado: [
        'windshield-wipers',
        'plank-hip-dips',
        'spiderman-plank',
        'russian-twist',
        'side-plank',
      ],
    },
  },
  {
    ciclo: 'E',
    title: 'Estabilidade',
    objective: 'resistencia',
    descriptions: {
      iniciante: 'Pranchas acessíveis para construir controle do tronco.',
      intermediario: 'Anti-extensão e estabilidade lateral com mais tempo sob tensão.',
      avancado: 'Isometrias de alto controle sem depender de equipamento.',
    },
    slugs: {
      iniciante: ['plank', 'side-plank', 'reverse-crunch', 'standing-cross-crunch'],
      intermediario: ['plank', 'side-plank', 'hollow-hold', 'plank-knee-to-elbow'],
      avancado: ['hollow-hold', 'v-hold', 'side-plank', 'plank-hip-dips', 'leg-raises'],
    },
  },
  {
    ciclo: 'F',
    title: 'Core dinâmico',
    objective: 'resistencia',
    descriptions: {
      iniciante: 'Coordenação e ritmo com movimentos abdominais de baixo impacto.',
      intermediario: 'Pranchas dinâmicas e flexões alternadas com pausas adequadas.',
      avancado: 'Core e condicionamento em movimentos rápidos que mantêm função abdominal.',
    },
    slugs: {
      iniciante: ['standing-cross-crunch', 'cross-crunch', 'knee-tucks', 'plank'],
      intermediario: [
        'plank-jacks',
        'plank-knee-to-elbow',
        'bicycle-crunch',
        'spiderman-plank',
        'mountain-climbers',
      ],
      avancado: [
        'mountain-climbers',
        'cross-body-mountain-climbers',
        'sprinter-sit-up',
        'plank-jacks',
        'spiderman-plank',
      ],
    },
  },
  {
    ciclo: 'G',
    title: 'Intensidade Evolyn',
    objective: 'forca',
    descriptions: {
      iniciante: 'Preparação equilibrada para progredir com segurança.',
      intermediario: 'Sessão completa que alterna força, estabilidade e ritmo.',
      avancado: 'Seleção avançada com padrões complementares e recuperação suficiente.',
    },
    slugs: {
      iniciante: ['crunch', 'reverse-crunch', 'cross-crunch', 'plank'],
      intermediario: [
        'sit-up',
        'scissor-kicks',
        'russian-twist',
        'hollow-hold',
        'plank-jacks',
      ],
      avancado: [
        'v-ups',
        'reverse-crunch-hip-lift',
        'windshield-wipers',
        'hollow-hold',
        'cross-body-mountain-climbers',
      ],
    },
  },
];

const LEVEL_LABEL: Record<NivelUsuario, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Evolyn',
};

function buildPreset(blueprint: PresetBlueprint, nivel: NivelUsuario): IWorkoutPreset {
  const exercicios = blueprint.slugs[nivel].map((slug) => {
    const definition = exercisesBySlug.get(slug);
    if (!definition) throw new Error(`Preset ${blueprint.ciclo}: exercício ativo ausente: ${slug}`);
    const params = getExerciseParamsForNivel(definition, nivel);
    return {
      slug,
      series: SERIES_BY_LEVEL[nivel],
      modo: params.modo,
      repeticoes: params.modo === 'reps' ? params.repeticoes : undefined,
      tempo_seg: params.modo === 'tempo' ? params.tempo_seg : undefined,
      descanso_seg: params.descanso_seg,
    };
  });

  return {
    nome: `${blueprint.title} — ${LEVEL_LABEL[nivel]}`,
    nivel,
    objetivo: blueprint.objective,
    ciclo_id: blueprint.ciclo,
    descricao: blueprint.descriptions[nivel],
    recomendado: true,
    exercicios,
  };
}

export const workoutPresets: IWorkoutPreset[] = BLUEPRINTS.flatMap((blueprint) =>
  (['iniciante', 'intermediario', 'avancado'] as const).map((nivel) =>
    buildPreset(blueprint, nivel),
  ),
);

export const ACTIVE_WORKOUT_PRESET_NAMES = workoutPresets.map((preset) => preset.nome);

import type {
  ExerciseLevelParams,
  ExerciseLaterality,
  IExercise,
  MusculoPrincipal,
  Prioridade,
} from '../../types/index.js';
import { withCustomParams } from '../../utils/exercise-params.js';
import { exerciseMediaFileName } from '../../../../shared/exercise-media.js';
import { prioritySExercises } from './priority-s-exercises.js';
import { EXERCISE_CONTRAINDICACOES } from './exercise-groups.js';

interface ExerciseSeedBase {
  slug: string;
  nome: string;
  nome_pt: string;
  nivel: 1 | 2 | 3 | 4;
  musculo_principal: MusculoPrincipal;
  musculos_secundarios?: MusculoPrincipal[];
  prioridade: Prioridade;
  modo: IExercise['modo'];
  laterality?: ExerciseLaterality;
  descricao: string;
}

function exercise(base: ExerciseSeedBase, params: Partial<ExerciseLevelParams>): IExercise {
  return withCustomParams(
    {
      ...base,
      tempo_recomendado: 30,
      media: { gif: exerciseMediaFileName(base.slug) },
      ativo: true,
      equipamento: null,
      grupos: ['abdomen'],
      contraindicacoes: EXERCISE_CONTRAINDICACOES[base.slug] ?? [],
    },
    params,
  );
}

const additionalAbdominalExercises: IExercise[] = [
  exercise(
    {
      slug: 'heel-touches',
      nome: 'Heel Touches',
      nome_pt: 'Toque nos calcanhares',
      nivel: 1,
      musculo_principal: 'obliquos',
      prioridade: 'A',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Inclinação lateral curta do tronco com tensão abdominal contínua.',
    },
    { repeticoes_iniciante: 12, repeticoes_intermediario: 16, repeticoes_avancado: 20 },
  ),
  exercise(
    {
      slug: 'hollow-hold',
      nome: 'Hollow Hold',
      nome_pt: 'Posição oca',
      nivel: 3,
      musculo_principal: 'core',
      prioridade: 'isometrico',
      modo: 'tempo',
      descricao: 'Anti-extensão avançada com lombar controlada contra o chão.',
    },
    {
      tempo_seg_iniciante: 15,
      tempo_seg_intermediario: 25,
      tempo_seg_avancado: 40,
      descanso_seg_iniciante: 50,
      descanso_seg_intermediario: 40,
      descanso_seg_avancado: 30,
    },
  ),
  exercise(
    {
      slug: 'scissor-kicks',
      nome: 'Scissor Kicks',
      nome_pt: 'Tesoura abdominal',
      nivel: 2,
      musculo_principal: 'inferior',
      prioridade: 'A',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Cruzamento alternado das pernas mantendo a pelve estável.',
    },
    { repeticoes_iniciante: 10, repeticoes_intermediario: 14, repeticoes_avancado: 18 },
  ),
  exercise(
    {
      slug: 'windshield-wipers',
      nome: 'Windshield Wipers',
      nome_pt: 'Limpador de para-brisa',
      nivel: 4,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['core'],
      prioridade: 'B',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Rotação controlada das pernas com forte exigência dos oblíquos.',
    },
    {
      repeticoes_iniciante: 4,
      repeticoes_intermediario: 6,
      repeticoes_avancado: 10,
      descanso_seg_iniciante: 60,
      descanso_seg_intermediario: 50,
      descanso_seg_avancado: 40,
    },
  ),
  exercise(
    {
      slug: 'plank-jacks',
      nome: 'Plank Jacks',
      nome_pt: 'Prancha com polichinelo',
      nivel: 2,
      musculo_principal: 'core',
      musculos_secundarios: ['completo'],
      prioridade: 'dinamico',
      modo: 'tempo',
      descricao: 'Prancha dinâmica que combina estabilização abdominal e ritmo.',
    },
    { tempo_seg_iniciante: 15, tempo_seg_intermediario: 25, tempo_seg_avancado: 35 },
  ),
  exercise(
    {
      slug: 'v-hold',
      nome: 'V-Hold',
      nome_pt: 'Posição em V',
      nivel: 4,
      musculo_principal: 'core',
      musculos_secundarios: ['inferior'],
      prioridade: 'isometrico',
      modo: 'tempo',
      descricao: 'Isometria avançada em V com tronco alto e abdômen firme.',
    },
    {
      tempo_seg_iniciante: 10,
      tempo_seg_intermediario: 20,
      tempo_seg_avancado: 30,
      descanso_seg_iniciante: 60,
      descanso_seg_intermediario: 50,
      descanso_seg_avancado: 40,
    },
  ),
  exercise(
    {
      slug: 'russian-twist',
      nome: 'Russian Twist',
      nome_pt: 'Rotação russa',
      nivel: 2,
      musculo_principal: 'obliquos',
      prioridade: 'A',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Rotação de tronco sentada com amplitude que preserve o controle lombar.',
    },
    { repeticoes_iniciante: 10, repeticoes_intermediario: 14, repeticoes_avancado: 18 },
  ),
  exercise(
    {
      slug: 'flutter-kicks',
      nome: 'Flutter Kicks',
      nome_pt: 'Chutes alternados',
      nivel: 2,
      musculo_principal: 'inferior',
      prioridade: 'A',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Alternância curta das pernas sem perder o controle da lombar.',
    },
    { repeticoes_iniciante: 12, repeticoes_intermediario: 16, repeticoes_avancado: 20 },
  ),
  exercise(
    {
      slug: 'sit-up',
      nome: 'Sit-Up',
      nome_pt: 'Abdominal completo',
      nivel: 2,
      musculo_principal: 'superior',
      musculos_secundarios: ['core'],
      prioridade: 'A',
      modo: 'reps',
      descricao: 'Flexão ampla do tronco, executada sem puxar o pescoço ou usar impulso.',
    },
    {
      repeticoes_iniciante: 8,
      repeticoes_intermediario: 12,
      repeticoes_avancado: 16,
      descanso_seg_iniciante: 50,
      descanso_seg_intermediario: 40,
      descanso_seg_avancado: 30,
    },
  ),
  exercise(
    {
      slug: 'side-plank',
      nome: 'Side Plank',
      nome_pt: 'Prancha lateral',
      nivel: 2,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['core'],
      prioridade: 'isometrico',
      modo: 'tempo',
      laterality: 'per_side',
      descricao: 'Anti-inclinação lateral, sustentada separadamente em cada lado.',
    },
    {
      tempo_seg_iniciante: 15,
      tempo_seg_intermediario: 25,
      tempo_seg_avancado: 35,
      descanso_seg_iniciante: 45,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
  exercise(
    {
      slug: 'spiderman-plank',
      nome: 'Spiderman Plank',
      nome_pt: 'Prancha Homem-Aranha',
      nivel: 3,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['core'],
      prioridade: 'B',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Prancha com aproximação lateral do joelho e quadril estável.',
    },
    { repeticoes_iniciante: 6, repeticoes_intermediario: 10, repeticoes_avancado: 14 },
  ),
  exercise(
    {
      slug: 'knee-tucks',
      nome: 'Seated Knee Tucks',
      nome_pt: 'Joelhos ao peito sentado',
      nivel: 1,
      musculo_principal: 'inferior',
      musculos_secundarios: ['core'],
      prioridade: 'A',
      modo: 'reps',
      descricao: 'Flexão de quadril e tronco sentada, com amplitude fácil de ajustar.',
    },
    { repeticoes_iniciante: 8, repeticoes_intermediario: 12, repeticoes_avancado: 16 },
  ),
  exercise(
    {
      slug: 'cross-crunch',
      nome: 'Cross Crunch',
      nome_pt: 'Abdominal cruzado',
      nivel: 1,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['superior'],
      prioridade: 'A',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Flexão diagonal curta, aproximando o ombro do joelho oposto.',
    },
    { repeticoes_iniciante: 8, repeticoes_intermediario: 12, repeticoes_avancado: 16 },
  ),
  exercise(
    {
      slug: 'frog-crunch',
      nome: 'Frog Crunch',
      nome_pt: 'Abdominal sapo',
      nivel: 1,
      musculo_principal: 'superior',
      musculos_secundarios: ['core'],
      prioridade: 'A',
      modo: 'reps',
      descricao: 'Crunch com solas dos pés unidas, usando uma amplitude curta e confortável.',
    },
    { repeticoes_iniciante: 8, repeticoes_intermediario: 12, repeticoes_avancado: 16 },
  ),
  exercise(
    {
      slug: 'reverse-crunch-hip-lift',
      nome: 'Reverse Crunch with Hip Lift',
      nome_pt: 'Abdominal reverso com elevação de quadril',
      nivel: 3,
      musculo_principal: 'inferior',
      musculos_secundarios: ['core'],
      prioridade: 'B',
      modo: 'reps',
      descricao: 'Progressão do abdominal reverso com elevação vertical curta da pelve.',
    },
    {
      repeticoes_iniciante: 5,
      repeticoes_intermediario: 8,
      repeticoes_avancado: 12,
      descanso_seg_iniciante: 55,
      descanso_seg_intermediario: 45,
      descanso_seg_avancado: 35,
    },
  ),
  exercise(
    {
      slug: 'v-ups',
      nome: 'V-Ups',
      nome_pt: 'Abdominal em V',
      nivel: 4,
      musculo_principal: 'superior',
      musculos_secundarios: ['inferior'],
      prioridade: 'B',
      modo: 'reps',
      descricao: 'Flexão simultânea do tronco e das pernas com alto controle corporal.',
    },
    {
      repeticoes_iniciante: 4,
      repeticoes_intermediario: 7,
      repeticoes_avancado: 10,
      descanso_seg_iniciante: 60,
      descanso_seg_intermediario: 50,
      descanso_seg_avancado: 40,
    },
  ),
  exercise(
    {
      slug: 'sprinter-sit-up',
      nome: 'Sprinter Sit-Up',
      nome_pt: 'Abdominal velocista',
      nivel: 3,
      musculo_principal: 'completo',
      musculos_secundarios: ['obliquos'],
      prioridade: 'dinamico',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Abdominal alternado com ação coordenada de braços e joelhos.',
    },
    {
      repeticoes_iniciante: 6,
      repeticoes_intermediario: 10,
      repeticoes_avancado: 14,
      descanso_seg_iniciante: 55,
      descanso_seg_intermediario: 40,
      descanso_seg_avancado: 30,
    },
  ),
  exercise(
    {
      slug: 'plank-knee-to-elbow',
      nome: 'Plank Knee-to-Elbow',
      nome_pt: 'Prancha com joelho ao cotovelo',
      nivel: 2,
      musculo_principal: 'core',
      musculos_secundarios: ['obliquos'],
      prioridade: 'dinamico',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Prancha lenta com joelho à frente e controle do tronco.',
    },
    { repeticoes_iniciante: 6, repeticoes_intermediario: 10, repeticoes_avancado: 14 },
  ),
  exercise(
    {
      slug: 'plank-hip-dips',
      nome: 'Plank Hip Dips',
      nome_pt: 'Prancha com rotação de quadril',
      nivel: 3,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['core'],
      prioridade: 'B',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Rotação pélvica alternada em prancha de antebraços.',
    },
    { repeticoes_iniciante: 6, repeticoes_intermediario: 10, repeticoes_avancado: 14 },
  ),
  exercise(
    {
      slug: 'cross-body-mountain-climbers',
      nome: 'Cross-Body Mountain Climbers',
      nome_pt: 'Escalador cruzado',
      nivel: 3,
      musculo_principal: 'completo',
      musculos_secundarios: ['obliquos', 'core'],
      prioridade: 'dinamico',
      modo: 'tempo',
      laterality: 'alternating',
      descricao: 'Escalador diagonal com rotação controlada e demanda dos oblíquos.',
    },
    {
      tempo_seg_iniciante: 15,
      tempo_seg_intermediario: 25,
      tempo_seg_avancado: 35,
      descanso_seg_iniciante: 55,
      descanso_seg_intermediario: 40,
      descanso_seg_avancado: 30,
    },
  ),
  exercise(
    {
      slug: 'standing-cross-crunch',
      nome: 'Standing Cross Crunch',
      nome_pt: 'Abdominal cruzado em pé',
      nivel: 1,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['completo'],
      prioridade: 'dinamico',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Flexão diagonal em pé que combina coordenação e ativação dos oblíquos.',
    },
    { repeticoes_iniciante: 10, repeticoes_intermediario: 14, repeticoes_avancado: 18 },
  ),
];

export const allExercises: IExercise[] = [...prioritySExercises, ...additionalAbdominalExercises].map(
  (item) => ({
    ...item,
    equipamento: null,
    grupos: ['abdomen'],
    contraindicacoes: EXERCISE_CONTRAINDICACOES[item.slug] ?? [],
  }),
);

import type { ExerciseLevelParams, ExerciseLaterality, IExercise } from '../../types/index.js';
import { withCustomParams } from '../../utils/exercise-params.js';
import { exerciseMediaFileName } from '../../../../shared/exercise-media.js';

type CoreExercise = Omit<IExercise, keyof ExerciseLevelParams> & {
  laterality?: ExerciseLaterality;
};

function prescribed(
  exercise: CoreExercise,
  params: Parameters<typeof withCustomParams>[1],
): IExercise {
  return withCustomParams(exercise, params);
}

/** Movimentos fundamentais do catálogo abdominal, todos sem equipamento. */
export const prioritySExercises: IExercise[] = [
  prescribed(
    {
      slug: 'crunch',
      nome: 'Crunch',
      nome_pt: 'Abdominal curto',
      nivel: 1,
      musculo_principal: 'superior',
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'reps',
      descricao: 'Flexão curta e controlada do tronco com ênfase no reto abdominal.',
      media: { gif: exerciseMediaFileName('crunch') },
      ativo: true,
    },
    {
      repeticoes_iniciante: 10,
      repeticoes_intermediario: 14,
      repeticoes_avancado: 18,
      descanso_seg_iniciante: 45,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
  prescribed(
    {
      slug: 'reverse-crunch',
      nome: 'Reverse Crunch',
      nome_pt: 'Abdominal reverso',
      nivel: 1,
      musculo_principal: 'inferior',
      musculos_secundarios: ['core'],
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'reps',
      descricao: 'Retroversão da pelve e elevação curta do quadril, sem embalo das pernas.',
      media: { gif: exerciseMediaFileName('reverse-crunch') },
      ativo: true,
    },
    {
      repeticoes_iniciante: 8,
      repeticoes_intermediario: 12,
      repeticoes_avancado: 15,
      descanso_seg_iniciante: 45,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
  prescribed(
    {
      slug: 'bicycle-crunch',
      nome: 'Bicycle Crunch',
      nome_pt: 'Abdominal bicicleta',
      nivel: 2,
      musculo_principal: 'obliquos',
      musculos_secundarios: ['superior'],
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'reps',
      laterality: 'alternating',
      descricao: 'Flexão e rotação alternadas do tronco com ritmo controlado.',
      media: { gif: exerciseMediaFileName('bicycle-crunch') },
      ativo: true,
    },
    {
      repeticoes_iniciante: 10,
      repeticoes_intermediario: 14,
      repeticoes_avancado: 18,
      descanso_seg_iniciante: 45,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
  prescribed(
    {
      slug: 'mountain-climbers',
      nome: 'Mountain Climbers',
      nome_pt: 'Escalador',
      nivel: 3,
      musculo_principal: 'completo',
      musculos_secundarios: ['core'],
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'tempo',
      laterality: 'alternating',
      descricao: 'Core dinâmico em prancha alta, mantendo quadril e tronco estáveis.',
      media: { gif: exerciseMediaFileName('mountain-climbers') },
      ativo: true,
    },
    {
      tempo_seg_iniciante: 15,
      tempo_seg_intermediario: 25,
      tempo_seg_avancado: 35,
      descanso_seg_iniciante: 50,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
  prescribed(
    {
      slug: 'leg-raises',
      nome: 'Leg Raises',
      nome_pt: 'Elevação de pernas',
      nivel: 3,
      musculo_principal: 'inferior',
      musculos_secundarios: ['core'],
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'reps',
      descricao: 'Elevação das pernas com controle lombopélvico e sem impulso.',
      media: { gif: exerciseMediaFileName('leg-raises') },
      ativo: true,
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
  prescribed(
    {
      slug: 'plank',
      nome: 'Plank',
      nome_pt: 'Prancha',
      nivel: 1,
      musculo_principal: 'core',
      tempo_recomendado: 30,
      prioridade: 'S',
      modo: 'tempo',
      descricao: 'Anti-extensão abdominal com o corpo alinhado sobre os antebraços.',
      media: { gif: exerciseMediaFileName('plank') },
      ativo: true,
    },
    {
      tempo_seg_iniciante: 20,
      tempo_seg_intermediario: 30,
      tempo_seg_avancado: 45,
      descanso_seg_iniciante: 45,
      descanso_seg_intermediario: 35,
      descanso_seg_avancado: 25,
    },
  ),
];

import { suggestForTitle } from './suggest.js';
import { DEFAULT_ROUTINE_REMINDER, type RoutineBlock, type RoutineBlockKind } from './types.js';

/** Modelos de rotina oferecidos no onboarding ("Monte sua rotina"). */
export type RoutineTemplateId = 'trabalho' | 'estudante' | 'home_office' | 'em_branco';

interface TemplateBlock {
  title: string;
  start_time: string;
  duration_min: number;
  weekdays: number[];
  kind?: RoutineBlockKind;
}

export interface RoutineTemplate {
  id: RoutineTemplateId;
  label: string;
  description: string;
  blocks: readonly TemplateBlock[];
}

const WEEKDAYS = [1, 2, 3, 4, 5];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const TRAINING_DAYS = [1, 3, 5];

export const ROUTINE_TEMPLATES: readonly RoutineTemplate[] = [
  {
    id: 'trabalho',
    label: 'Trabalho 9h–18h',
    description: 'Expediente fixo, treino no fim do dia.',
    blocks: [
      { title: 'Acordar', start_time: '07:00', duration_min: 15, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Café da manhã', start_time: '07:30', duration_min: 20, weekdays: EVERY_DAY },
      { title: 'Trabalho', start_time: '09:00', duration_min: 540, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Almoço', start_time: '12:00', duration_min: 60, weekdays: EVERY_DAY },
      { title: 'Treino', start_time: '18:30', duration_min: 45, weekdays: TRAINING_DAYS },
      { title: 'Jantar', start_time: '19:30', duration_min: 40, weekdays: EVERY_DAY },
      { title: 'Ler', start_time: '21:30', duration_min: 20, weekdays: EVERY_DAY },
      { title: 'Dormir', start_time: '23:00', duration_min: 30, weekdays: EVERY_DAY, kind: 'notice' },
    ],
  },
  {
    id: 'estudante',
    label: 'Estudante',
    description: 'Aulas de manhã, estudo à tarde.',
    blocks: [
      { title: 'Acordar', start_time: '06:30', duration_min: 15, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Café da manhã', start_time: '06:45', duration_min: 20, weekdays: EVERY_DAY },
      { title: 'Aulas', start_time: '07:30', duration_min: 300, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Almoço', start_time: '12:30', duration_min: 45, weekdays: EVERY_DAY },
      { title: 'Estudar', start_time: '14:00', duration_min: 120, weekdays: WEEKDAYS },
      { title: 'Treino', start_time: '17:00', duration_min: 45, weekdays: TRAINING_DAYS },
      { title: 'Revisão do dia', start_time: '20:00', duration_min: 30, weekdays: WEEKDAYS },
      { title: 'Dormir', start_time: '22:30', duration_min: 30, weekdays: EVERY_DAY, kind: 'notice' },
    ],
  },
  {
    id: 'home_office',
    label: 'Home office',
    description: 'Trabalho em casa, com pausas para se mexer.',
    blocks: [
      { title: 'Acordar', start_time: '07:30', duration_min: 15, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Alongar', start_time: '07:45', duration_min: 10, weekdays: WEEKDAYS },
      { title: 'Trabalho', start_time: '08:30', duration_min: 210, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Almoço', start_time: '12:00', duration_min: 60, weekdays: EVERY_DAY },
      { title: 'Trabalho', start_time: '13:00', duration_min: 300, weekdays: WEEKDAYS, kind: 'notice' },
      { title: 'Caminhada', start_time: '18:30', duration_min: 30, weekdays: EVERY_DAY },
      { title: 'Jantar', start_time: '19:30', duration_min: 40, weekdays: EVERY_DAY },
      { title: 'Dormir', start_time: '23:00', duration_min: 30, weekdays: EVERY_DAY, kind: 'notice' },
    ],
  },
  {
    id: 'em_branco',
    label: 'Em branco',
    description: 'Prefiro montar do zero.',
    blocks: [],
  },
];

/** Gera os blocos de um modelo com ícone e cor sugeridos pelo nome. */
export function blocksFromTemplate(id: RoutineTemplateId, newId: () => string): RoutineBlock[] {
  const template = ROUTINE_TEMPLATES.find((item) => item.id === id);
  if (!template) return [];
  return template.blocks.map((item, index) => {
    const suggestion = suggestForTitle(item.title);
    return {
      id: newId(),
      title: item.title,
      icon: suggestion?.icon ?? 'circle-check',
      tone: suggestion?.tone ?? 'rotina',
      kind: item.kind ?? 'task',
      start_time: item.start_time,
      duration_min: item.duration_min,
      weekdays: [...item.weekdays],
      once_date: null,
      reminder: { ...DEFAULT_ROUTINE_REMINDER },
      steps: [],
      sort_order: index,
    };
  });
}

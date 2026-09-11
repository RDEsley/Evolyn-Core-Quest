import type { ActivityPeriod, ActivityRecord, ActivitySchedule } from './types.js';

export interface RoutineDraftSuggestion {
  id: string;
  name: string;
  reason: string;
  activityIds: string[];
  schedule: ActivitySchedule;
  reminderEnabled: boolean;
  missingTemplateIds: string[];
  kind: 'automatic' | 'template';
}

export interface RoutineSuggestionInput {
  activities: ActivityRecord[];
  trainingDays?: number[];
}

const MAX_SUGGESTION_ITEMS = 6;

const ROUTINE_TEMPLATES: ReadonlyArray<{
  id: string;
  name: string;
  reason: string;
  templateIds: string[];
  period: ActivityPeriod;
  time: string;
}> = [
  {
    id: 'template-morning',
    name: 'Manhã leve',
    reason: 'Um começo simples para ganhar ritmo sem sobrecarregar o dia.',
    templateIds: ['tpl_cama', 'tpl_hidratar', 'tpl_meditacao'],
    period: 'manha',
    time: '08:00',
  },
  {
    id: 'template-focus',
    name: 'Foco e estudos',
    reason: 'Agrupa atividades de concentração em uma sequência curta.',
    templateIds: ['tpl_estudo', 'tpl_leitura'],
    period: 'tarde',
    time: '14:00',
  },
  {
    id: 'template-night',
    name: 'Noite organizada',
    reason: 'Ajuda a encerrar o dia com organização e desaceleração.',
    templateIds: ['tpl_organizar', 'tpl_leitura', 'tpl_descanso'],
    period: 'noite',
    time: '20:30',
  },
  {
    id: 'template-training',
    name: 'Dia de treino',
    reason: 'Organiza atividades de apoio; concluir o treino continua separado e sem XP duplicado.',
    templateIds: ['tpl_mobilidade', 'tpl_hidratar'],
    period: 'noite',
    time: '19:00',
  },
] as const;

function uniqueActive(activities: ActivityRecord[]): ActivityRecord[] {
  const seen = new Set<string>();
  return activities
    .filter((activity) => !activity.archived_at)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .filter((activity) => {
      if (seen.has(activity.id)) return false;
      seen.add(activity.id);
      return true;
    });
}

function inferredPeriod(activity: ActivityRecord): ActivityPeriod | null {
  if (activity.schedule.period) return activity.schedule.period;
  const time = activity.schedule.times?.[0];
  if (!time) return null;
  const hour = Number(time.slice(0, 2));
  if (hour < 12) return 'manha';
  if (hour < 18) return 'tarde';
  return 'noite';
}

function timeToMinutes(time: string): number {
  const [hh, mm] = time.split(':').map(Number);
  return hh * 60 + mm;
}

function primaryTime(activity: ActivityRecord): number | null {
  const time = activity.schedule.times?.[0];
  if (!time) return null;
  return timeToMinutes(time);
}

/** Agrupa atividades com horários próximos (clusters de até ~90 min). */
function clusterActivitiesByTime(activities: ActivityRecord[]): ActivityRecord[][] {
  const timed = activities
    .map((activity) => ({ activity, minutes: primaryTime(activity) }))
    .filter((entry): entry is { activity: ActivityRecord; minutes: number } => entry.minutes != null)
    .sort((a, b) => a.minutes - b.minutes);

  const clusters: ActivityRecord[][] = [];
  let bucket: ActivityRecord[] = [];
  let anchor: number | null = null;

  for (const entry of timed) {
    if (anchor == null || entry.minutes - anchor > 90) {
      if (bucket.length >= 2) clusters.push(bucket);
      bucket = [entry.activity];
      anchor = entry.minutes;
      continue;
    }
    bucket.push(entry.activity);
  }
  if (bucket.length >= 2) clusters.push(bucket);

  return clusters;
}

function scheduleForGroup(
  activities: ActivityRecord[],
  period: ActivityPeriod,
  fallbackTime: string,
  trainingDays: number[],
): ActivitySchedule {
  const withWeekdays = activities.find(
    (activity) => activity.schedule.kind === 'weekdays' && activity.schedule.weekdays?.length,
  );
  const weekdays = withWeekdays?.schedule.weekdays?.slice() ?? trainingDays;
  const time = activities.find((activity) => activity.schedule.times?.[0])?.schedule.times?.[0];
  return {
    kind: weekdays.length > 0 ? 'weekdays' : 'daily',
    weekdays,
    times: [time ?? fallbackTime],
    period,
    once_at: null,
  };
}

function automaticSuggestion(
  id: string,
  name: string,
  reason: string,
  candidates: ActivityRecord[],
  period: ActivityPeriod,
  fallbackTime: string,
  trainingDays: number[],
): RoutineDraftSuggestion | null {
  const activities = [...candidates]
    .sort(
      (a, b) =>
        Number(b.reminder.enabled) - Number(a.reminder.enabled) || a.sort_order - b.sort_order,
    )
    .slice(0, MAX_SUGGESTION_ITEMS);
  if (activities.length < 2) return null;
  return {
    id,
    name,
    reason,
    activityIds: activities.map((activity) => activity.id),
    schedule: scheduleForGroup(activities, period, fallbackTime, trainingDays),
    reminderEnabled: false,
    missingTemplateIds: [],
    kind: 'automatic',
  };
}

/** Gera no máximo três previews previsíveis; nunca persiste nem cria Activities. */
function suggestionFromCluster(
  cluster: ActivityRecord[],
  index: number,
  trainingDays: number[],
): RoutineDraftSuggestion | null {
  const period = inferredPeriod(cluster[0]) ?? 'tarde';
  const time = cluster[0].schedule.times?.[0] ?? '14:00';
  const label =
    period === 'manha' ? 'Manhã' : period === 'noite' ? 'Fim do dia' : 'Tarde';
  return automaticSuggestion(
    `auto-cluster-${index}-${time.replace(':', '')}`,
    `Bloco ${label} · ${time}`,
    'Organizada automaticamente com atividades que você planeja para horários próximos.',
    cluster,
    period,
    time,
    trainingDays,
  );
}

export function buildRoutineSuggestions({
  activities,
  trainingDays = [],
}: RoutineSuggestionInput): RoutineDraftSuggestion[] {
  const active = uniqueActive(activities);
  const timeClusters = clusterActivitiesByTime(active)
    .map((cluster, index) => suggestionFromCluster(cluster, index, trainingDays))
    .filter((item): item is RoutineDraftSuggestion => item != null);

  if (timeClusters.length > 0) {
    return timeClusters.slice(0, 3);
  }

  const groups: Array<RoutineDraftSuggestion | null> = [
    automaticSuggestion(
      'auto-morning',
      'Minha manhã',
      'Atividades que você costuma planejar para o início do dia.',
      active.filter((activity) => inferredPeriod(activity) === 'manha'),
      'manha',
      '08:00',
      [],
    ),
    automaticSuggestion(
      'auto-training-days',
      'Dias de treino',
      'Atividades de corpo agrupadas nos mesmos dias do seu plano de treino.',
      active.filter((activity) => activity.category === 'corpo'),
      'noite',
      '19:00',
      trainingDays,
    ),
    automaticSuggestion(
      'auto-focus',
      'Bloco de foco',
      'Atividades de mente reunidas para reduzir trocas durante o dia.',
      active.filter((activity) => activity.category === 'mente'),
      'tarde',
      '14:00',
      [],
    ),
    automaticSuggestion(
      'auto-evening',
      'Fim do dia',
      'Atividades planejadas para fechar o dia em sequência.',
      active.filter((activity) => inferredPeriod(activity) === 'noite'),
      'noite',
      '20:30',
      [],
    ),
  ];
  return groups.filter((item): item is RoutineDraftSuggestion => item != null).slice(0, 3);
}

export function buildRoutineTemplates(
  activities: ActivityRecord[],
  trainingDays: number[] = [],
): RoutineDraftSuggestion[] {
  const active = uniqueActive(activities);
  return ROUTINE_TEMPLATES.map((template) => {
    const matches = template.templateIds
      .map((templateId) => active.find((activity) => activity.template_id === templateId))
      .filter((activity): activity is ActivityRecord => activity != null);
    const found = new Set(matches.map((activity) => activity.template_id));
    return {
      id: template.id,
      name: template.name,
      reason: template.reason,
      activityIds: matches.map((activity) => activity.id).slice(0, MAX_SUGGESTION_ITEMS),
      schedule: scheduleForGroup(
        matches,
        template.period,
        template.time,
        template.id === 'template-training' ? trainingDays : [],
      ),
      reminderEnabled: false,
      missingTemplateIds: template.templateIds.filter((id) => !found.has(id)),
      kind: 'template' as const,
    };
  });
}

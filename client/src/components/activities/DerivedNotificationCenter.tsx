import { useMemo, useRef, useState } from 'react';
import { BellRing, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppSurface } from '@/components/ui/AppSurface';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { useAuth } from '@/hooks/useAuth';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { upsertNutritionProfile } from '@/lib/api/nutrition';
import { updateMyPlantSettings } from '@/lib/api/plant';
import { updateAbTrainingReminderV2 } from '@/lib/api/users';
import { showGameToast } from '@/lib/game-toast';
import {
  deriveActivityReminders,
  deriveNutritionReminders,
  deriveTrainingReminder,
  deriveWeightReminder,
  generateReminderIntervalTimes,
  normalizeReminderWeekdays,
  PERSONAL_NOTIFICATION_VERSION,
  summarizePersonalNotificationSchedule,
  type PersonalizedReminder,
} from '@shared/reminders';
import { DEFAULT_REMINDER_SOUND } from '@shared/reminder-sounds';
import { normalizeTrainingReminder } from '@shared/ab-training-profile';
import { normalizeWeightReminder, MEAL_TYPE_LABELS, type NutritionMealReminder, type NutritionWeightReminder, type WeightReminderCadence } from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import type { ActivityRecord } from '@shared/activities';
import { useReminderSources } from '@/hooks/useReminderSources';
import type { ReminderSources as ProfileSnapshot } from '@/lib/reminder-sources';
import type { IUserDocument } from '@/types';
import { ReminderIcon } from './reminder-icons';

const WEEKDAYS = [
  { value: 0, label: 'D' }, { value: 1, label: 'S' }, { value: 2, label: 'T' },
  { value: 3, label: 'Q' }, { value: 4, label: 'Q' }, { value: 5, label: 'S' }, { value: 6, label: 'S' },
] as const;

type SourceKind = 'activity' | 'training' | 'weight' | 'meal' | 'myplant';
type DerivedEntry = {
  id: string;
  kind: SourceKind;
  title: string;
  reminder: PersonalizedReminder;
  enabled: boolean;
  hint?: string;
  activity?: ActivityRecord;
  meal?: NutritionMealReminder;
};

function safeReminder(
  id: string,
  title: string,
  message: string,
  icon: PersonalizedReminder['icon'],
  color: PersonalizedReminder['color'],
  times: string[],
  weekdays: number[],
  enabled: boolean,
  interval?: { minutes: number; start: string; end: string },
): PersonalizedReminder {
  const now = new Date().toISOString();
  return {
    version: PERSONAL_NOTIFICATION_VERSION,
    id,
    title,
    message,
    icon,
    color,
    sound: DEFAULT_REMINDER_SOUND,
    schedule: { kind: 'recurring', times, weekdays, ...(interval ? { interval } : {}) },
    enabled,
    createdAt: now,
    updatedAt: now,
  };
}

function formatWeekdays(days: number[]): string {
  const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return normalizeReminderWeekdays(days).map((day) => labels[day]).join(', ');
}

function describeNext(reminder: PersonalizedReminder, enabled: boolean): string {
  const schedule = summarizePersonalNotificationSchedule(reminder);
  return enabled ? schedule : `Desativada · ${schedule}`;
}

function buildEntries(
  activities: ActivityRecord[],
  profile: ProfileSnapshot,
  user: IUserDocument | null,
): DerivedEntry[] {
  const entries: DerivedEntry[] = [];
  for (const activity of activities) {
    if (activity.archived_at) continue;
    const derived = deriveActivityReminders([
      { ...activity, reminder: { ...activity.reminder, enabled: true } },
    ], []).filter((reminder) => !reminder.id.endsWith(':followup'));
    for (const reminder of derived) {
      entries.push({
        id: `activity:${activity.id}`,
        kind: 'activity',
        title: activity.name,
        reminder,
        enabled: activity.reminder.enabled,
        hint: 'Este aviso acompanha os dias e horários configurados na atividade.',
        activity,
      });
    }
  }

  const training = user?.ab_training_profile_v2;
  if (training) {
    const config = normalizeTrainingReminder(training.training_reminder);
    const [reminder] = deriveTrainingReminder({
      ...training,
      training_reminder: { ...config, enabled: true },
    });
    if (reminder) {
      entries.push({
        id: 'system:training', kind: 'training', title: 'Hora de Treinar', reminder,
        enabled: config.enabled,
      });
    }
  }

  if (profile.hasNutritionProfile || profile.weightReminder || profile.latestWeightDay !== null) {
    const config = normalizeWeightReminder(profile.weightReminder);
    const displayConfig = config.cadence === 'off' ? { ...config, cadence: 'daily' as const } : config;
    const [reminder] = deriveWeightReminder(displayConfig, null, getTodaySaoPaulo());
    if (reminder) {
      const logged = profile.latestWeightDay === getTodaySaoPaulo();
      entries.push({
        id: 'nutrition:weight', kind: 'weight', title: 'Registrar Peso', reminder,
        enabled: config.cadence !== 'off', hint: logged ? 'Peso registrado hoje; o próximo aviso segue sua frequência.' : undefined,
      });
    }
  }

  for (const meal of profile.mealReminders) {
    const [reminder] = deriveNutritionReminders([{ ...meal, enabled: true }], undefined, []);
    if (!reminder) continue;
    const skipped = meal.meal_type !== 'custom' && profile.skippedMeals.includes(meal.meal_type);
    entries.push({
      id: reminder.id, kind: 'meal', title: meal.label || 'Refeição', reminder,
      enabled: meal.enabled,
      hint: skipped ? 'Esta refeição foi marcada como pulada hoje.' : undefined,
      meal,
    });
  }

  const settings = profile.plant?.settings;
  const today = profile.plant?.today;
  if (settings && today) {
    const times = generateReminderIntervalTimes(
      settings.reminder_start,
      settings.reminder_end,
      settings.reminder_interval_minutes,
    );
    entries.push({
      id: 'system:myplant:care', kind: 'myplant', title: 'Cuidar da MyPlant',
      reminder: safeReminder(
        'system:myplant:care', 'Cuidar da MyPlant',
        `Pausa para beber ${settings.cup_size_ml} ml de água.`, 'water', 'sky',
        times, [0, 1, 2, 3, 4, 5, 6], settings.reminders_enabled,
        {
          minutes: settings.reminder_interval_minutes,
          start: settings.reminder_start,
          end: settings.reminder_end,
        },
      ),
      enabled: settings.reminders_enabled,
      hint: today.water_ml >= today.goal_ml ? 'Meta de hoje concluída.' : undefined,
    });
  }

  const sourceOrder: Record<SourceKind, number> = {
    activity: 0,
    training: 1,
    weight: 2,
    meal: 3,
    myplant: 4,
  };
  return entries.sort((a, b) =>
    sourceOrder[a.kind] - sourceOrder[b.kind]
      || a.title.localeCompare(b.title, 'pt-BR')
      || a.id.localeCompare(b.id),
  );
}

function Toggle({
  id, label, checked, disabled, onChange, accessibleName, compact = false,
}: { id: string; label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; accessibleName?: string; compact?: boolean }) {
  return (
    <div className="notification-setting-toggle">
      <span className={compact ? 'sr-only' : undefined}>{label}</span>
      <GameSwitch id={id} checked={checked} disabled={disabled} ariaLabel={accessibleName ?? label} onCheckedChange={onChange} />
    </div>
  );
}

function WeekdayPicker({ value, onChange, label }: { value: number[]; onChange: (next: number[]) => void; label: string }) {
  return (
    <fieldset className="notification-weekdays">
      <legend>{label}</legend>
      <div>
        {WEEKDAYS.map((day, index) => {
          const selected = value.includes(day.value);
          return (
            <button
              key={`${day.value}-${index}`}
              type="button"
              aria-pressed={selected}
              aria-label={`${selected ? 'Remover' : 'Incluir'} ${['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][day.value]}`}
              className={selected ? 'is-selected' : ''}
              onClick={() => onChange(normalizeReminderWeekdays(selected ? value.filter((item) => item !== day.value) : [...value, day.value]))}
            >{day.label}</button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function DerivedNotificationCenter({
  activities,
  updateActivity,
}: {
  activities: ActivityRecord[];
  updateActivity: (id: string, body: Record<string, unknown>) => Promise<ActivityRecord>;
}) {
  const { user, applyUser } = useAuth();
  const { confirmAction } = useConfirmation();
  const { canDeliverReminders, capability, ensureCanEnableReminder, openSettings } = useEnsureReminderPermission();
  const { snapshot, setSnapshot, loading, error, retry } = useReminderSources(user?.id ?? '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [time, setTime] = useState('19:00');
  const [cadence, setCadence] = useState<WeightReminderCadence>('off');
  const [days, setDays] = useState<number[]>([]);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('20:00');
  const [interval, setInterval] = useState(120);
  const editorBaseline = useRef<{ id: string; value: string } | null>(null);

  const entries = useMemo(() => buildEntries(activities, snapshot, user), [activities, snapshot, user]);

  const currentEditorValues = (entry: DerivedEntry) => {
    if (entry.kind === 'training') return { time };
    if (entry.kind === 'weight') return { time, cadence, days, dayOfMonth };
    if (entry.kind === 'meal') return { time, days };
    if (entry.kind === 'myplant') return { start, end, interval };
    return {};
  };

  const closeEditor = async () => {
    if (savingId === editingId) return;
    const entry = entries.find((item) => item.id === editingId);
    const baseline = editorBaseline.current;
    if (entry && baseline?.id === entry.id && JSON.stringify(currentEditorValues(entry)) !== baseline.value
      && !(await confirmAction({
        title: 'Descartar alterações?',
        description: 'As configurações deste aviso ainda não foram salvas.',
        confirmLabel: 'Descartar',
        variant: 'destructive',
      }))) return;
    editorBaseline.current = null;
    setEditingId(null);
  };

  const openEditor = (entry: DerivedEntry) => {
    setEditingId(entry.id);
    if (entry.kind === 'training') {
      const config = normalizeTrainingReminder(user?.ab_training_profile_v2?.training_reminder);
      setTime(config.time);
      editorBaseline.current = { id: entry.id, value: JSON.stringify({ time: config.time }) };
    } else if (entry.kind === 'weight') {
      const config = normalizeWeightReminder(snapshot.weightReminder);
      setTime(config.time);
      setCadence(config.cadence);
      setDays(config.weekdays);
      setDayOfMonth(config.day_of_month);
      editorBaseline.current = { id: entry.id, value: JSON.stringify({ time: config.time, cadence: config.cadence, days: config.weekdays, dayOfMonth: config.day_of_month }) };
    } else if (entry.kind === 'meal' && entry.meal) {
      setTime(entry.meal.time);
      setDays(entry.meal.weekdays);
      editorBaseline.current = { id: entry.id, value: JSON.stringify({ time: entry.meal.time, days: entry.meal.weekdays }) };
    } else if (entry.kind === 'myplant' && snapshot.plant?.settings) {
      setStart(snapshot.plant.settings.reminder_start);
      setEnd(snapshot.plant.settings.reminder_end);
      setInterval(snapshot.plant.settings.reminder_interval_minutes);
      editorBaseline.current = { id: entry.id, value: JSON.stringify({ start: snapshot.plant.settings.reminder_start, end: snapshot.plant.settings.reminder_end, interval: snapshot.plant.settings.reminder_interval_minutes }) };
    } else {
      editorBaseline.current = { id: entry.id, value: '{}' };
    }
  };

  const requestEnable = async (on: boolean, wasEnabled: boolean): Promise<boolean> => {
    if (!on || wasEnabled) return true;
    return ensureCanEnableReminder();
  };

  const saveEntry = async (entry: DerivedEntry, enabled: boolean) => {
    if (!await requestEnable(enabled, entry.enabled)) return;
    setSavingId(entry.id);
    try {
      if (entry.kind === 'activity' && entry.activity) {
        await updateActivity(entry.activity.id, {
          reminder: { ...entry.activity.reminder, enabled },
        });
      } else if (entry.kind === 'training' && user?.ab_training_profile_v2) {
        const config = normalizeTrainingReminder(user.ab_training_profile_v2.training_reminder);
        const updated = await updateAbTrainingReminderV2({ enabled, time: config.time });
        applyUser(updated);
      } else if (entry.kind === 'weight') {
        const config = normalizeWeightReminder(snapshot.weightReminder);
        const next: NutritionWeightReminder = {
          ...config,
          cadence: enabled ? (config.cadence === 'off' ? 'daily' : config.cadence) : 'off',
        };
        const updated = await upsertNutritionProfile({ preferences: { weight_reminder: next } });
        setSnapshot((current) => ({ ...current, weightReminder: updated.preferences.weight_reminder ?? next }));
        window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
      } else if (entry.kind === 'meal' && entry.meal) {
        const nextMeals = snapshot.mealReminders.map((meal) => meal.meal_type === entry.meal?.meal_type && meal.label === entry.meal?.label
          ? { ...meal, enabled }
          : meal);
        const updated = await upsertNutritionProfile({ preferences: { meal_reminders: nextMeals } });
        setSnapshot((current) => ({ ...current, mealReminders: updated.preferences.meal_reminders ?? nextMeals }));
        window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
      } else if (entry.kind === 'myplant' && snapshot.plant) {
        const saved = await updateMyPlantSettings({
          reminders_enabled: enabled,
        });
        setSnapshot((current) => current.plant
          ? { ...current, plant: { ...current.plant, settings: saved } }
          : current);
        window.dispatchEvent(new Event('evolyn:myplant-reminders-updated'));
      }
      showGameToast(enabled ? 'Notificação atualizada.' : 'Notificação desativada.', { variant: 'success' });
    } catch {
      showGameToast('Não foi possível salvar esta notificação.', { variant: 'error' });
    } finally {
      setSavingId(null);
    }
  };

  const saveSchedule = async (entry: DerivedEntry) => {
    const shouldBeEnabled = entry.kind === 'weight' ? cadence !== 'off' : entry.enabled;
    if (!await requestEnable(shouldBeEnabled, entry.enabled)) return;
    setSavingId(entry.id);
    try {
      if (entry.kind === 'training' && user?.ab_training_profile_v2) {
        const current = normalizeTrainingReminder(user.ab_training_profile_v2.training_reminder);
        const updated = await updateAbTrainingReminderV2({ enabled: current.enabled, time });
        applyUser(updated);
      } else if (entry.kind === 'weight') {
        const next = { ...normalizeWeightReminder(snapshot.weightReminder), cadence, time, weekdays: days.length ? days : [1], day_of_month: dayOfMonth };
        const updated = await upsertNutritionProfile({ preferences: { weight_reminder: next } });
        setSnapshot((current) => ({ ...current, weightReminder: updated.preferences.weight_reminder ?? next }));
        window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
      } else if (entry.kind === 'meal' && entry.meal) {
        const nextMeals = snapshot.mealReminders.map((meal) => meal.meal_type === entry.meal?.meal_type && meal.label === entry.meal?.label
          ? { ...meal, time, weekdays: days.length ? days : [1] }
          : meal);
        const updated = await upsertNutritionProfile({ preferences: { meal_reminders: nextMeals } });
        setSnapshot((current) => ({ ...current, mealReminders: updated.preferences.meal_reminders ?? nextMeals }));
        window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
      } else if (entry.kind === 'myplant' && snapshot.plant) {
        const saved = await updateMyPlantSettings({ reminder_start: start, reminder_end: end, reminder_interval_minutes: interval });
        setSnapshot((current) => current.plant ? { ...current, plant: { ...current.plant, settings: saved } } : current);
        window.dispatchEvent(new Event('evolyn:myplant-reminders-updated'));
      }
      editorBaseline.current = { id: entry.id, value: JSON.stringify(currentEditorValues(entry)) };
      showGameToast('Horário salvo.', { variant: 'success' });
    } catch {
      showGameToast('Não foi possível salvar o horário.', { variant: 'error' });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return <section className="evolyn-notifications" aria-labelledby="evolyn-notifications-title"><header className="evolyn-notifications__heading"><div><h2 id="evolyn-notifications-title" className="game-section-title"><BellRing size={17} aria-hidden /> Notificações do Sistema</h2><p>Avisos ligados às atividades e preferências das suas áreas.</p></div></header><div className="derived-reminders-loading" role="status"><p>Carregando notificações do Sistema…</p><span className="derived-reminders-loading__card" /><span className="derived-reminders-loading__card" /></div></section>;
  }

  return (
    <section className="evolyn-notifications" aria-labelledby="evolyn-notifications-title">
      <header className="evolyn-notifications__heading">
        <div>
          <h2 id="evolyn-notifications-title" className="game-section-title"><BellRing size={17} aria-hidden /> Notificações do Sistema</h2>
          <p>Avisos ligados às atividades e preferências das suas áreas.</p>
        </div>
      </header>
      {error && (
        <div className="notification-permission-banner" role="status">
          <div><p>Não foi possível atualizar todos os avisos. Os dados anteriores foram mantidos.</p></div>
          <button type="button" onClick={() => void retry()}>Tentar novamente</button>
        </div>
      )}
      {!canDeliverReminders ? (
        <aside className="notification-permission-banner">
          <div><strong>Ative as notificações</strong><p>{capability === 'denied' ? 'A permissão foi negada. Libere o Evolyn nas configurações do dispositivo.' : capability === 'opt_out' ? 'As notificações estão desativadas nas configurações do Evolyn.' : 'Escolha receber avisos para acompanhar o seu dia.'}</p></div>
          <button type="button" onClick={() => {
            void ensureCanEnableReminder().then((enabled) => {
              if (!enabled && (capability === 'denied' || capability === 'opt_out')) void openSettings?.();
            });
          }}>{capability === 'denied' || capability === 'opt_out' ? 'Abrir ajustes' : 'Ativar'}</button>
        </aside>
      ) : null}
      {entries.length === 0 ? (
        <div className="personal-notifications__empty"><BellRing size={24} aria-hidden /><p>Nenhuma notificação do Sistema configurada.</p><small>Os avisos aparecem aqui quando uma fonte compatível está disponível.</small></div>
      ) : entries.map((entry) => (
        <article key={entry.id} className={`personal-notification-card personal-notification-card--derived${entry.enabled ? '' : ' is-disabled'}`}>
          <div className="personal-notification-card__hit personal-notification-card__hit--static">
            <span className="personal-notification-card__icon" aria-hidden><ReminderIcon icon={entry.reminder.icon} /></span>
            <span className="personal-notification-card__content personal-notification-card__content--derived">
              <span className="personal-notification-card__derived-head"><strong className="personal-notification-card__derived-title">{entry.title}</strong><span className="reminder-source-badge">{entry.kind === 'activity' ? 'Atividade' : entry.kind === 'training' ? 'Treino' : entry.kind === 'weight' || entry.kind === 'meal' ? 'Alimentação' : 'MyPlant'}</span></span>
              <small>{describeNext(entry.reminder, entry.enabled)}</small>
              {entry.hint ? <small className="notification-source-hint">{entry.hint}</small> : null}
            </span>
          </div>
          <Toggle id={`derived-toggle-${entry.id}`} label={`${entry.enabled ? 'Desativar' : 'Ativar'} ${entry.title}`} compact accessibleName={`${entry.enabled ? 'Desativar' : 'Ativar'} ${entry.title}`} checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => void saveEntry(entry, checked)} />
          <button type="button" className="personal-notification-card__action" aria-label={`Editar ${entry.title}`} title={`Editar ${entry.title}`} onClick={() => openEditor(entry)}><Pencil size={18} aria-hidden /></button>
          {editingId === entry.id ? (
            <AppSurface open onClose={closeEditor} labelledBy={`notification-source-editor-title-${entry.id}`} className="notification-source-workspace" coverBottomNav showCloseButton>
            <div className="notification-source-editor">
              <div className="notification-source-editor__title"><h2 id={`notification-source-editor-title-${entry.id}`}>Editar notificação</h2></div>
              {entry.kind === 'activity' && entry.activity ? <><Toggle id={`activity-editor-${entry.id}`} label="Receber aviso desta atividade" checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => void saveEntry(entry, checked)} /><p>Os dias, horários e antecedência continuam definidos na atividade.</p><Link to="/atividades?tab=hoje" state={{ editActivityId: entry.activity.id }}>Abrir atividade</Link></> : null}
              {entry.kind === 'training' ? <><Toggle id={`training-editor-${entry.id}`} label="Receber aviso de treino" checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => void saveEntry(entry, checked)} /><p>Nos seus dias de treino: {formatWeekdays(user?.ab_training_profile_v2?.training_days ?? [])}. Este aviso não altera seu plano.</p><label>Horário<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label><button type="button" disabled={savingId === entry.id} onClick={() => void saveSchedule(entry)}>Salvar horário</button><Link to="/treino">Abrir treino</Link></> : null}
              {entry.kind === 'weight' ? <><Toggle id={`weight-editor-${entry.id}`} label="Ativar lembrete de peso" checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => { if (checked && cadence === 'off') setCadence('daily'); void saveEntry(entry, checked); }} /><label>Frequência<select value={cadence} onChange={(event) => setCadence(event.target.value as WeightReminderCadence)}><option value="off">Desativado</option><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="custom">Dias escolhidos</option></select></label>{cadence !== 'off' ? <><label>Horário<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>{cadence === 'weekly' ? <WeekdayPicker value={days.slice(0, 1)} onChange={(next) => setDays(next.slice(-1))} label="Dia da semana" /> : null}{cadence === 'custom' ? <WeekdayPicker value={days} onChange={setDays} label="Dias da semana" /> : null}{cadence === 'monthly' ? <label>Dia do mês<input type="number" min={1} max={31} value={dayOfMonth} onChange={(event) => setDayOfMonth(Math.max(1, Math.min(31, Number(event.target.value) || 1)))} /></label> : null}</> : null}<button type="button" disabled={savingId === entry.id} onClick={() => void saveSchedule(entry)}>Salvar frequência</button><Link to="/alimentacao?tab=progresso">Abrir progresso</Link></> : null}
              {entry.kind === 'meal' && entry.meal ? <><strong>{entry.meal.label || 'Refeição'}</strong><small>{entry.meal.meal_type === 'custom' ? 'Personalizada' : MEAL_TYPE_LABELS[entry.meal.meal_type]}</small><Toggle id={`meal-editor-${entry.id}`} label="Receber este aviso" checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => void saveEntry(entry, checked)} /><label>Horário<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label><WeekdayPicker value={days} onChange={setDays} label="Dias da semana" /><button type="button" disabled={savingId === entry.id} onClick={() => void saveSchedule(entry)}>Salvar horário</button><Link to="/alimentacao">Abrir alimentação</Link></> : null}
              {entry.kind === 'myplant' && snapshot.plant?.settings ? <><Toggle id={`plant-editor-${entry.id}`} label="Receber aviso de água" checked={entry.enabled} disabled={savingId === entry.id} onChange={(checked) => void saveEntry(entry, checked)} /><label>Início da janela<input type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label><label>Fim da janela<input type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></label><label>Intervalo<select value={interval} onChange={(event) => setInterval(Number(event.target.value))}><option value={60}>A cada 1 hora</option><option value={120}>A cada 2 horas</option><option value={180}>A cada 3 horas</option><option value={240}>A cada 4 horas</option></select></label><button type="button" disabled={savingId === entry.id} onClick={() => void saveSchedule(entry)}>Salvar horário</button><Link to="/myplant">Abrir MyPlant</Link></> : null}
            </div>
            </AppSurface>
          ) : null}
        </article>
      ))}
    </section>
  );
}

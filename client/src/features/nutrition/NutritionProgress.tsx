import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, BellRing, CalendarDays, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  getNutritionStats,
  getWeightLogs,
  saveWeightLog,
  upsertNutritionProfile,
} from '@/lib/api/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import {
  DEFAULT_WEIGHT_REMINDER,
  mergeWeightLog,
  normalizeWeightReminder,
  summarizeWeightLogs,
  type NutritionProfile,
  type NutritionWeightReminder,
  type WeightLogRecord,
} from '@shared/nutrition';
import { useAuth } from '@/hooks/useAuth';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { NutritionPlanImport } from './NutritionPlanImport';

type WeightPeriod = 7 | 30 | 90 | 'all';

const PERIODS: Array<{ value: WeightPeriod; label: string }> = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
  { value: 90, label: '90d' },
  { value: 'all', label: 'Tudo' },
];
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function formatRecordedAt(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(value));
}

function WeightChart({ logs }: { logs: WeightLogRecord[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const width = 360;
  const height = 172;
  const padX = 24;
  const padY = 24;
  const values = logs.map((log) => log.weight_kg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.5, max - min);
  const coords = logs.map((log, index) => ({
    log,
    x: padX + (index / Math.max(1, logs.length - 1)) * (width - padX * 2),
    y: height - padY - ((log.weight_kg - min) / span) * (height - padY * 2),
  }));
  const points = coords.map(({ x, y }) => `${x},${y}`).join(' ');
  const selected = logs.find((log) => log.id === selectedId) ?? logs.at(-1) ?? null;

  return (
    <div className="nutrition-weight-chart">
      <div className="nutrition-weight-chart__detail" aria-live="polite">
        <strong>{selected?.weight_kg.toFixed(1)} kg</strong>
        <span>{selected ? formatRecordedAt(selected.recorded_at) : ''}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Evolução de ${logs[0]!.weight_kg.toFixed(1)} para ${logs.at(-1)!.weight_kg.toFixed(1)} quilos`}>
        <defs>
          <linearGradient id="weight-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10b981" stopOpacity=".24" />
            <stop offset="1" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={padX} x2={width - padX} y1={height - padY} y2={height - padY} className="nutrition-weight-chart__axis" />
        <polygon points={`${padX},${height - padY} ${points} ${width - padX},${height - padY}`} fill="url(#weight-area)" />
        <polyline fill="none" className="nutrition-weight-chart__line" points={points} />
        {coords.map(({ log, x, y }) => (
          <circle
            key={log.id}
            cx={x}
            cy={y}
            r={selected?.id === log.id ? 6 : 4}
            className="nutrition-weight-chart__point"
            tabIndex={0}
            role="button"
            aria-label={`${log.weight_kg.toFixed(1)} quilos em ${formatRecordedAt(log.recorded_at)}`}
            onClick={() => setSelectedId(log.id)}
            onFocus={() => setSelectedId(log.id)}
          />
        ))}
      </svg>
    </div>
  );
}

function describeReminder(config: NutritionWeightReminder): string {
  if (config.cadence === 'off') return 'Desligado';
  if (config.cadence === 'daily') return `Todos os dias · ${config.time}`;
  if (config.cadence === 'weekly') return `${WEEKDAYS[config.weekdays[0] ?? 1]} · ${config.time}`;
  if (config.cadence === 'monthly') return `Dia ${config.day_of_month} · ${config.time}`;
  return `${config.weekdays.length} dias/semana · ${config.time}`;
}

export function NutritionProgress({
  profile,
  onProfileSaved,
  weightOpen,
  onWeightOpenChange,
  showContent = true,
  onOpenPlan,
  requestImportOpen = false,
  onImportRequestHandled,
}: {
  profile: NutritionProfile;
  onProfileSaved: (profile: NutritionProfile) => void;
  weightOpen: boolean;
  onWeightOpenChange: (open: boolean) => void;
  showContent?: boolean;
  onOpenPlan?: () => void;
  requestImportOpen?: boolean;
  onImportRequestHandled?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const { ensureCanEnableReminder } = useEnsureReminderPermission();
  const today = getTodaySaoPaulo();
  const [period, setPeriod] = useState<WeightPeriod>(30);
  const [weightSeries, setWeightSeries] = useState<Awaited<ReturnType<typeof getWeightLogs>> | null>(null);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getNutritionStats>> | null>(null);
  const [weightValue, setWeightValue] = useState(String(user?.peso_kg ?? ''));
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [reminder, setReminder] = useState(() => normalizeWeightReminder(profile.preferences.weight_reminder));
  const requestEpoch = useRef(0);
  const lastImportAt =
    typeof profile.preferences?.plan_imported_at === 'string'
      ? profile.preferences.plan_imported_at
      : null;

  useEffect(() => {
    if (!requestImportOpen) return;
    setImportOpen(true);
    onImportRequestHandled?.();
  }, [requestImportOpen, onImportRequestHandled]);

  const loadProgress = useCallback(async (nextPeriod: WeightPeriod) => {
    const epoch = ++requestEpoch.current;
    setLoading(true);
    try {
      const [weights, nextStats] = await Promise.all([
        getWeightLogs(nextPeriod),
        getNutritionStats(nextPeriod === 'all' ? 90 : nextPeriod),
      ]);
      if (epoch !== requestEpoch.current) return;
      setWeightSeries(weights);
      setStats(nextStats);
    } catch {
      if (epoch === requestEpoch.current) setWeightSeries(null);
    } finally {
      if (epoch === requestEpoch.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!showContent && !weightOpen) return;
    void loadProgress(period);
    return () => {
      requestEpoch.current += 1;
    };
  }, [loadProgress, period, showContent, weightOpen]);

  useEffect(() => {
    if (weightOpen) setWeightValue(String(weightSeries?.latest?.weight_kg ?? user?.peso_kg ?? ''));
  }, [weightOpen, weightSeries?.latest?.weight_kg, user?.peso_kg]);

  useEffect(() => {
    setReminder(normalizeWeightReminder(profile.preferences.weight_reminder));
  }, [profile.preferences.weight_reminder]);

  const summary = useMemo(() => summarizeWeightLogs(weightSeries?.logs ?? []), [weightSeries?.logs]);

  const saveWeight = async () => {
    const value = Number(weightValue.replace(',', '.'));
    if (!Number.isFinite(value) || value < 30 || value > 300) {
      showGameToast('Informe um peso entre 30 e 300 kg.', { variant: 'warn' });
      return;
    }
    setSaving(true);
    try {
      const hadToday = weightSeries?.logs.some((item) => item.day_key === today) ?? false;
      const saved = await saveWeightLog({ weight_kg: value, day_key: today });
      setWeightSeries((current) => current ? {
        ...current,
        latest: saved,
        logs: mergeWeightLog(current.logs, saved),
      } : { from: today, to: today, latest: saved, logs: [saved] });
      onWeightOpenChange(false);
      window.dispatchEvent(new CustomEvent('evolyn:nutrition-weight-updated', { detail: saved }));
      showGameToast(hadToday ? 'Peso de hoje atualizado.' : 'Peso registrado.', { variant: 'success' });
      void refreshUser();
      void loadProgress(period);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível salvar o peso.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const saveReminder = async () => {
    if (reminder.cadence !== 'off' && !(await ensureCanEnableReminder())) return;
    setSaving(true);
    try {
      const saved = await upsertNutritionProfile({
        preferences: { ...profile.preferences, weight_reminder: reminder },
      });
      onProfileSaved(saved);
      window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
      setReminderOpen(false);
      showGameToast('Lembrete de pesagem atualizado.', { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível salvar o lembrete.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return <>
    {showContent && <div className="nutrition-progress-layout">
      {stats ? (
        <section className="nutrition-progress-insight" aria-label="Resumo do período">
          <strong>Últimos {stats.days} dias</strong>
          <ul className="nutrition-progress-insight__stats">
            <li>
              <em>{stats.days_with_logs}</em>
              <span>dias registrados</span>
            </li>
            <li>
              <em>{stats.avg_calories != null ? stats.avg_calories.toLocaleString('pt-BR') : '—'}</em>
              <span>kcal média</span>
            </li>
            <li>
              <em>{stats.avg_protein_g != null ? `${Math.round(stats.avg_protein_g)}g` : '—'}</em>
              <span>proteína média</span>
            </li>
            <li>
              <em>
                {stats.meals_logged}/{stats.meals_planned}
              </em>
              <span>refeições</span>
            </li>
          </ul>
          <p>{Math.round(stats.consistency_pct)}% de consistência · sem diagnóstico.</p>
        </section>
      ) : null}
      <section className="nutrition-progress nutrition-surface-card">
        <header className="nutrition-section-head">
          <div><span>Seu progresso</span><h3><Scale size={17} aria-hidden /> Evolução do peso</h3></div>
          <GameButton size="sm" className="!w-auto px-3" onClick={() => onWeightOpenChange(true)}>Registrar</GameButton>
        </header>
        <div className="nutrition-day-nav" role="tablist" aria-label="Período do gráfico">
          {PERIODS.map(({ value, label }) => <button key={label} type="button" role="tab" aria-selected={period === value} className={period === value ? 'is-on' : undefined} onClick={() => setPeriod(value)}>{label}</button>)}
        </div>
        {loading && !weightSeries ? <div className="nutrition-chart-loading" aria-label="Carregando evolução" /> : null}
        {!loading && (weightSeries?.logs.length ?? 0) === 0 ? <div className="nutrition-empty nutrition-empty--weight"><Scale size={26} aria-hidden /><strong>Comece sua linha de evolução</strong><p>Uma medida por dia é suficiente. O Evolyn usa sempre o registro mais recente do dia.</p><GameButton variant="secondary" onClick={() => onWeightOpenChange(true)}>Registrar primeiro peso</GameButton></div> : null}
        {(weightSeries?.logs.length ?? 0) === 1 ? <div className="nutrition-single-weight"><strong>{weightSeries!.logs[0]!.weight_kg.toFixed(1)} kg</strong><span>{formatRecordedAt(weightSeries!.logs[0]!.recorded_at)}</span><p>Registre em outro dia para formar sua tendência.</p></div> : null}
        {(weightSeries?.logs.length ?? 0) >= 2 ? <WeightChart logs={weightSeries!.logs} /> : null}
        {summary && <div className="nutrition-weight-stats">
          <div><small>Atual</small><strong>{summary.current.toFixed(1)} kg</strong></div>
          <div><small>Variação</small><strong className={summary.delta > 0 ? 'is-up' : summary.delta < 0 ? 'is-down' : ''}>{summary.delta > 0 ? '+' : ''}{summary.delta.toFixed(1)} kg</strong></div>
          <div><small>Faixa</small><strong>{summary.min.toFixed(1)}–{summary.max.toFixed(1)}</strong></div>
        </div>}
        {summary && <p className="nutrition-chart-summary">{summary.trend === 'stable' ? 'Peso estável no período.' : summary.trend === 'up' ? <><TrendingUp size={14} /> Tendência de alta no período.</> : <><TrendingDown size={14} /> Tendência de queda no período.</>} Variação bruta, sem interpretação clínica.</p>}
      </section>

      <section className="nutrition-progress-side nutrition-surface-card">
        <button type="button" className="nutrition-reminder-card" onClick={() => setReminderOpen(true)}>
          <span className="nutrition-reminder-card__icon"><BellRing size={18} aria-hidden /></span>
          <span><strong>Lembrete de pesagem</strong><small>{describeReminder(normalizeWeightReminder(profile.preferences.weight_reminder))}</small></span><span aria-hidden>›</span>
        </button>
        {stats && <div className="nutrition-consistency"><strong><Activity size={15} aria-hidden /> Consistência alimentar</strong><p>{stats.days_with_logs} de {stats.days} dias com refeição registrada.</p><div className="nutrition-consistency__bar"><span style={{ width: `${Math.min(100, (stats.days_with_logs / stats.days) * 100)}%` }} /></div></div>}
        {weightSeries?.latest && <div className="nutrition-latest-log"><CalendarDays size={16} aria-hidden /><span><strong>Última pesagem</strong><small>{formatRecordedAt(weightSeries.latest.recorded_at)}</small></span><b>{weightSeries.latest.weight_kg.toFixed(1)} kg</b></div>}
        <section className="nutrition-plan-card" aria-label="Plano alimentar">
          <strong>Plano alimentar</strong>
          <p>Veja ou substitua o plano que alimenta refeições, horários e recomendações.</p>
          <div className="nutrition-plan-card__actions">
            <GameButton size="sm" className="!w-auto px-3" onClick={() => onOpenPlan?.()}>
              Ver plano atual
            </GameButton>
            <GameButton
              size="sm"
              variant="secondary"
              className="!w-auto px-3"
              onClick={() => setImportOpen(true)}
            >
              Importar / substituir
            </GameButton>
            {lastImportAt ? (
              <GameButton
                size="sm"
                variant="ghost"
                className="!w-auto px-3"
                onClick={() => {
                  void (async () => {
                    try {
                      const saved = await upsertNutritionProfile({
                        preferences: {
                          ...profile.preferences,
                          imported_meal_plan: null,
                          plan_imported_at: null,
                        },
                      });
                      onProfileSaved(saved);
                      showGameToast('Plano importado removido. Histórico de refeições mantido.', {
                        variant: 'success',
                      });
                    } catch (error) {
                      showGameToast(getErrorMessage(error, 'Não foi possível remover o plano.'), {
                        variant: 'error',
                      });
                    }
                  })();
                }}
              >
                Remover plano
              </GameButton>
            ) : null}
          </div>
          {lastImportAt ? (
            <small>Última importação: {new Date(lastImportAt).toLocaleDateString('pt-BR')}</small>
          ) : (
            <small>Nenhuma importação registrada ainda.</small>
          )}
          {importOpen ? (
            <div className="nutrition-plan-card__import">
              <NutritionPlanImport
                profile={profile}
                onProfileChange={onProfileSaved}
                onApplied={() => setImportOpen(false)}
              />
            </div>
          ) : null}
        </section>
        <p className="text-xs text-stone-500">Metas são referência de bem-estar — não substituem orientação profissional.</p>
      </section>
    </div>}

    <Modal open={weightOpen} onClose={() => onWeightOpenChange(false)} labelledBy="nutrition-weight-title" autoFocus={false}>
      <h2 id="nutrition-weight-title" className="text-base font-extrabold text-stone-800">Registrar peso</h2>
      <p className="nutrition-modal-copy">Se já registrou hoje, este valor substitui o anterior e atualiza o horário.</p>
      <label className="nutrition-weight-input"><input className="game-input" inputMode="decimal" value={weightValue} onChange={(event) => setWeightValue(event.target.value)} placeholder="70,0" /><span>kg</span></label>
      <div className="mt-4 flex justify-end gap-2"><GameButton variant="ghost" className="!w-auto px-4" onClick={() => onWeightOpenChange(false)} disabled={saving}>Cancelar</GameButton><GameButton className="!w-auto px-5" onClick={() => void saveWeight()} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</GameButton></div>
    </Modal>

    <Modal open={reminderOpen} onClose={() => setReminderOpen(false)} labelledBy="nutrition-weight-reminder-title" autoFocus={false}>
      <h2 id="nutrition-weight-reminder-title" className="text-base font-extrabold text-stone-800">Lembrete de pesagem</h2>
      <p className="nutrition-modal-copy">Se você já tiver pesado na janela escolhida, o Evolyn não envia outro aviso.</p>
      <label className="nutrition-field-block mt-3"><span className="nutrition-field-label">Frequência</span><select className="game-input" value={reminder.cadence} onChange={(event) => setReminder((current) => ({ ...current, cadence: event.target.value as NutritionWeightReminder['cadence'] }))}><option value="off">Desligado</option><option value="daily">Diário</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="custom">Personalizado</option></select></label>
      {reminder.cadence !== 'off' && <label className="nutrition-field-block mt-3"><span className="nutrition-field-label">Horário</span><input className="game-input" type="time" value={reminder.time} onChange={(event) => setReminder((current) => ({ ...current, time: event.target.value }))} /></label>}
      {(reminder.cadence === 'weekly' || reminder.cadence === 'custom') && <div className="nutrition-field-block mt-3"><span className="nutrition-field-label">Dias</span><div className="nutrition-weekdays">{WEEKDAYS.map((label, day) => <button key={day} type="button" aria-pressed={reminder.weekdays.includes(day)} className={reminder.weekdays.includes(day) ? 'is-on' : undefined} onClick={() => setReminder((current) => ({ ...current, weekdays: current.cadence === 'weekly' ? [day] : current.weekdays.includes(day) ? current.weekdays.filter((item) => item !== day) : [...current.weekdays, day].sort() }))}>{label}</button>)}</div></div>}
      {reminder.cadence === 'monthly' && <label className="nutrition-field-block mt-3"><span className="nutrition-field-label">Dia do mês</span><input className="game-input" type="number" min={1} max={31} value={reminder.day_of_month} onChange={(event) => setReminder((current) => ({ ...current, day_of_month: Math.min(31, Math.max(1, Number(event.target.value) || 1)) }))} /></label>}
      <div className="mt-4 flex justify-end gap-2"><GameButton variant="ghost" className="!w-auto px-4" onClick={() => { setReminder(normalizeWeightReminder(profile.preferences.weight_reminder ?? DEFAULT_WEIGHT_REMINDER)); setReminderOpen(false); }} disabled={saving}>Cancelar</GameButton><GameButton className="!w-auto px-5" onClick={() => void saveReminder()} disabled={saving}>Salvar</GameButton></div>
    </Modal>
  </>;
}

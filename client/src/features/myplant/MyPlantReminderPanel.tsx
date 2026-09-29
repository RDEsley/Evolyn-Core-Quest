import { useEffect, useState } from 'react';
import { BellRing, Clock3, CupSoda, Droplets, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  MYPLANT_WATER_GOAL_MAX_ML,
  MYPLANT_WATER_GOAL_MIN_ML,
  type PlantSettings,
  type PlantWaterGoalMode,
} from '@shared/myplant';

interface MyPlantReminderPanelProps {
  id?: string;
  settings: PlantSettings;
  saving: boolean;
  recommendedGoalMl: number;
  recommendationPersonalized: boolean;
  onChange: (patch: Partial<PlantSettings>) => void;
}

const STANDARD_GOALS = [1000, 1500, 2000, 2500, 3000, 3500];

export function MyPlantReminderPanel({
  id,
  settings,
  saving,
  recommendedGoalMl,
  recommendationPersonalized,
  onChange,
}: MyPlantReminderPanelProps) {
  const [customGoal, setCustomGoal] = useState(String(settings.daily_water_goal_ml));

  useEffect(() => setCustomGoal(String(settings.daily_water_goal_ml)), [settings.daily_water_goal_ml]);

  const chooseMode = (mode: PlantWaterGoalMode) => {
    if (mode === 'recommended') {
      onChange({ water_goal_mode: mode, daily_water_goal_ml: recommendedGoalMl });
      return;
    }
    const currentIsPreset = STANDARD_GOALS.includes(settings.daily_water_goal_ml);
    onChange({
      water_goal_mode: mode,
      daily_water_goal_ml: mode === 'standard' && !currentIsPreset ? 2_000 : settings.daily_water_goal_ml,
    });
  };

  const saveCustomGoal = () => {
    const parsed = Math.round(Number(customGoal));
    if (!Number.isFinite(parsed)) {
      setCustomGoal(String(settings.daily_water_goal_ml));
      return;
    }
    const next = Math.min(MYPLANT_WATER_GOAL_MAX_ML, Math.max(MYPLANT_WATER_GOAL_MIN_ML, parsed));
    setCustomGoal(String(next));
    onChange({ water_goal_mode: 'custom', daily_water_goal_ml: next });
  };

  return (
    <section id={id} className="myplant-reminders-view" aria-labelledby="myplant-reminders-title">
      <header className="myplant-reminders-view__head">
        <span aria-hidden><BellRing strokeWidth={2.7} /></span>
        <div>
          <h2 id="myplant-reminders-title">Hidratação e lembretes</h2>
          <p>Meta diária, tamanho do copo e avisos para beber água.</p>
        </div>
        <b className={settings.reminders_enabled ? 'is-on' : ''}>
          {settings.reminders_enabled ? 'Ativos' : 'Pausados'}
        </b>
      </header>

      <div className="myplant-settings" aria-label="Configurações de hidratação">
        <label className="myplant-settings__toggle">
          <span>
            <Droplets aria-hidden />
            <span><strong>Lembrar de beber água</strong><small>O jardim avisa você ao longo do dia.</small></span>
          </span>
          <input disabled={saving} type="checkbox" checked={settings.reminders_enabled} onChange={(event) => onChange({ reminders_enabled: event.target.checked })} />
        </label>

        <div className="myplant-settings__pair">
          <label><span><Clock3 aria-hidden /> Início</span><input disabled={saving} type="time" value={settings.reminder_start} onChange={(event) => onChange({ reminder_start: event.target.value })} /></label>
          <label><span><Clock3 aria-hidden /> Fim</span><input disabled={saving} type="time" value={settings.reminder_end} onChange={(event) => onChange({ reminder_end: event.target.value })} /></label>
        </div>

        <div className="myplant-settings__pair">
          <label>
            <span><BellRing aria-hidden /> Frequência</span>
            <select disabled={saving} value={settings.reminder_interval_minutes} onChange={(event) => onChange({ reminder_interval_minutes: Number(event.target.value) })}>
              <option value={60}>A cada 1 hora</option><option value={120}>A cada 2 horas</option><option value={180}>A cada 3 horas</option><option value={240}>A cada 4 horas</option>
            </select>
          </label>
          <label>
            <span><CupSoda aria-hidden /> Meu copo</span>
            <select disabled={saving} value={settings.cup_size_ml} onChange={(event) => onChange({ cup_size_ml: Number(event.target.value) })}>
              {[150, 200, 250, 300, 350, 500].map((ml) => <option key={ml} value={ml}>{ml} ml</option>)}
            </select>
          </label>
        </div>

        <fieldset className="myplant-water-goal">
          <legend><Droplets aria-hidden /> Meta diária</legend>
          <div className="myplant-water-goal__modes" aria-label="Tipo da meta diária">
            {([
              ['standard', 'Padrão', Droplets],
              ['custom', 'Personalizada', SlidersHorizontal],
              ['recommended', 'Recomendada', Sparkles],
            ] as const).map(([mode, label, Icon]) => (
              <button key={mode} type="button" disabled={saving} className={settings.water_goal_mode === mode ? 'is-active' : ''} aria-pressed={settings.water_goal_mode === mode} onClick={() => chooseMode(mode)}>
                <Icon aria-hidden /> {label}
              </button>
            ))}
          </div>

          {settings.water_goal_mode === 'custom' ? (
            <label className="myplant-water-goal__custom">
              <span>Quantidade por dia</span>
              <span><input disabled={saving} type="number" min={MYPLANT_WATER_GOAL_MIN_ML} max={MYPLANT_WATER_GOAL_MAX_ML} step={50} inputMode="numeric" value={customGoal} onChange={(event) => setCustomGoal(event.target.value)} onBlur={saveCustomGoal} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /><b>ml</b></span>
              <small>Entre 250 e 10.000 ml.</small>
            </label>
          ) : settings.water_goal_mode === 'recommended' ? (
            <div className="myplant-water-goal__recommendation">
              <strong>{recommendedGoalMl.toLocaleString('pt-BR')} ml por dia</strong>
              <small>{recommendationPersonalized ? 'Estimativa baseada no peso e na faixa etária informados em Alimentação.' : 'Referência de 2.000 ml enquanto peso, altura e idade não estiverem completos.'}</small>
            </div>
          ) : (
            <label className="myplant-water-goal__standard">
              <span>Valor diário</span>
              <select disabled={saving} value={STANDARD_GOALS.includes(settings.daily_water_goal_ml) ? settings.daily_water_goal_ml : 2_000} onChange={(event) => onChange({ water_goal_mode: 'standard', daily_water_goal_ml: Number(event.target.value) })}>
                {STANDARD_GOALS.map((ml) => <option key={ml} value={ml}>{ml.toLocaleString('pt-BR')} ml</option>)}
              </select>
            </label>
          )}
        </fieldset>

        <output className="myplant-settings__status" aria-live="polite">{saving ? 'Salvando…' : 'Alterações salvas automaticamente'}</output>
      </div>
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { BellRing, ChevronDown, Clock3, CupSoda, Droplets, SlidersHorizontal } from 'lucide-react';
import {
  MYPLANT_WATER_GOAL_MAX_ML,
  MYPLANT_WATER_GOAL_MIN_ML,
  type PlantSettings,
  type PlantWaterGoalMode,
} from '@shared/myplant';
import { GameSwitch } from '@/components/ui/GameSwitch';

interface MyPlantReminderPanelProps {
  id?: string;
  view?: 'all' | 'hydration' | 'notifications';
  settings: PlantSettings;
  saving: boolean;
  recommendedGoalMl: number;
  recommendationPersonalized: boolean;
  onChange: (patch: Partial<PlantSettings>) => void;
}

const STANDARD_GOALS = [1000, 1500, 2000, 2500, 3000, 3500];

function HydrationSelect({ label, value, options, disabled, onChange }: {
  label: string;
  value: number;
  options: { value: number; label: string }[];
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const openList = () => { setActiveIndex(selectedIndex); setOpen(true); };
  const choose = (next: number) => { onChange(next); setOpen(false); rootRef.current?.querySelector('button')?.focus(); };

  return (
    <div className="myplant-hydration-select" ref={rootRef}>
      <button type="button" className="myplant-hydration-select__trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => open ? setOpen(false) : openList()} onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); openList(); }
      }}>
        <span>{options[selectedIndex]?.label}</span><ChevronDown size={17} aria-hidden />
      </button>
      {open ? <div className="myplant-hydration-select__list" role="listbox" aria-label={label} onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') { setOpen(false); if (event.key === 'Escape') { event.preventDefault(); rootRef.current?.querySelector('button')?.focus(); } }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex((current) => (current + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(options[activeIndex].value); }
        if (event.key === 'Home') { event.preventDefault(); setActiveIndex(0); }
        if (event.key === 'End') { event.preventDefault(); setActiveIndex(options.length - 1); }
      }}>
        {options.map((option, index) => <button key={option.value} ref={(node) => { optionRefs.current[index] = node; }} type="button" role="option" aria-selected={option.value === value} tabIndex={index === activeIndex ? 0 : -1} onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(option.value)}>{option.label}</button>)}
      </div> : null}
    </div>
  );
}

export function MyPlantReminderPanel({
  id,
  view = 'all',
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
        <span aria-hidden>{view === 'hydration' ? <Droplets strokeWidth={2.7} /> : <BellRing strokeWidth={2.7} />}</span>
        <div>
          <h2 id="myplant-reminders-title">{view === 'hydration' ? 'Hidratação' : view === 'notifications' ? 'Notificações de água' : 'Hidratação e lembretes'}</h2>
          <p>{view === 'hydration' ? 'Acompanhe sua meta e ajuste o tamanho do copo.' : view === 'notifications' ? 'Escolha quando o jardim deve lembrar você de beber água.' : 'Meta diária, tamanho do copo e avisos para beber água.'}</p>
        </div>
        {view !== 'hydration' ? <b className={settings.reminders_enabled ? 'is-on' : ''}>
          {settings.reminders_enabled ? 'Ativos' : 'Pausados'}
        </b> : null}
      </header>

      <div className="myplant-settings" aria-label="Configurações de hidratação">
        {view !== 'hydration' ? <div className="myplant-settings__toggle">
          <span>
            <Droplets aria-hidden />
            <span><strong>Lembrar de beber água</strong><small>O jardim avisa você ao longo do dia.</small></span>
          </span>
          <GameSwitch ariaLabel="Lembrar de beber água" disabled={saving} checked={settings.reminders_enabled} onCheckedChange={(checked) => onChange({ reminders_enabled: checked })} />
        </div> : null}

        {view !== 'hydration' ? <div className="myplant-settings__pair myplant-settings__pair--time">
          <label><span><Clock3 aria-hidden /> Início</span><input disabled={saving} type="time" lang="pt-BR" value={settings.reminder_start} onChange={(event) => onChange({ reminder_start: event.target.value })} /></label>
          <label><span><Clock3 aria-hidden /> Fim</span><input disabled={saving} type="time" lang="pt-BR" value={settings.reminder_end} onChange={(event) => onChange({ reminder_end: event.target.value })} /></label>
        </div> : null}

        {view !== 'hydration' ? <div className="myplant-settings__pair">
          <label>
            <span><BellRing aria-hidden /> Frequência</span>
            <HydrationSelect label="Frequência" disabled={saving} value={settings.reminder_interval_minutes} onChange={(value) => onChange({ reminder_interval_minutes: value })} options={[60, 120, 180, 240].map((value) => ({ value, label: `A cada ${value / 60} ${value === 60 ? 'hora' : 'horas'}` }))} />
          </label>
          {view === 'all' ? <label>
            <span><CupSoda aria-hidden /> Meu copo</span>
            <HydrationSelect label="Meu copo" disabled={saving} value={settings.cup_size_ml} onChange={(value) => onChange({ cup_size_ml: value })} options={[150, 200, 250, 300, 350, 500].map((value) => ({ value, label: `${value} ml` }))} />
          </label> : null}
        </div> : null}

        {view !== 'notifications' ? <fieldset className="myplant-water-goal">
          <legend><Droplets aria-hidden /> Meta diária</legend>
          <div className="myplant-water-goal__modes" aria-label="Tipo da meta diária">
            {([
              ['standard', 'Padrão', Droplets],
              ['custom', 'Personalizada', SlidersHorizontal],
              ['recommended', 'Recomendada', Droplets],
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
              <HydrationSelect label="Valor diário" disabled={saving} value={STANDARD_GOALS.includes(settings.daily_water_goal_ml) ? settings.daily_water_goal_ml : 2_000} onChange={(value) => onChange({ water_goal_mode: 'standard', daily_water_goal_ml: value })} options={STANDARD_GOALS.map((value) => ({ value, label: `${value.toLocaleString('pt-BR')} ml` }))} />
            </label>
          )}
          {view === 'hydration' ? <label className="myplant-settings__cup-size">
            <span><CupSoda aria-hidden /> Meu copo</span>
            <HydrationSelect label="Meu copo" disabled={saving} value={settings.cup_size_ml} onChange={(value) => onChange({ cup_size_ml: value })} options={[150, 200, 250, 300, 350, 500].map((value) => ({ value, label: `${value} ml` }))} />
          </label> : null}
        </fieldset>
        : null}

        <output className="myplant-settings__status" aria-live="polite">{saving ? 'Salvando…' : 'Alterações salvas automaticamente'}</output>
      </div>
    </section>
  );
}

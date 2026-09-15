import { BellRing, Clock3, CupSoda, Droplets } from 'lucide-react';
import type { PlantSettings } from '@shared/myplant';

interface MyPlantReminderPanelProps {
  settings: PlantSettings;
  saving: boolean;
  onChange: (patch: Partial<PlantSettings>) => void;
}

export function MyPlantReminderPanel({ settings, saving, onChange }: MyPlantReminderPanelProps) {
  return (
    <section className="myplant-reminders-view" aria-labelledby="myplant-reminders-title">
      <header className="myplant-reminders-view__head">
        <span aria-hidden><BellRing strokeWidth={2.7} /></span>
        <div>
          <h2 id="myplant-reminders-title">Lembretes de cuidado</h2>
          <p>Organize as pausas para beber água sem sair do jardim.</p>
        </div>
        <b className={settings.reminders_enabled ? 'is-on' : ''}>
          {settings.reminders_enabled ? 'Ativos' : 'Pausados'}
        </b>
      </header>

      <div className="myplant-settings" aria-label="Configurações de cuidado">
        <label className="myplant-settings__toggle">
          <span>
            <Droplets aria-hidden />
            <span><strong>Lembrar de beber água</strong><small>O jardim avisa você ao longo do dia.</small></span>
          </span>
          <input
            disabled={saving}
            type="checkbox"
            checked={settings.reminders_enabled}
            onChange={(event) => onChange({ reminders_enabled: event.target.checked })}
          />
        </label>

        <div className="myplant-settings__pair">
          <label>
            <span><Clock3 aria-hidden /> Início</span>
            <input
              disabled={saving}
              type="time"
              value={settings.reminder_start}
              onChange={(event) => onChange({ reminder_start: event.target.value })}
            />
          </label>
          <label>
            <span><Clock3 aria-hidden /> Fim</span>
            <input
              disabled={saving}
              type="time"
              value={settings.reminder_end}
              onChange={(event) => onChange({ reminder_end: event.target.value })}
            />
          </label>
        </div>

        <div className="myplant-settings__pair">
          <label>
            <span><BellRing aria-hidden /> Frequência</span>
            <select
              disabled={saving}
              value={settings.reminder_interval_minutes}
              onChange={(event) => onChange({ reminder_interval_minutes: Number(event.target.value) })}
            >
              <option value={60}>A cada 1 hora</option>
              <option value={120}>A cada 2 horas</option>
              <option value={180}>A cada 3 horas</option>
              <option value={240}>A cada 4 horas</option>
            </select>
          </label>
          <label>
            <span><CupSoda aria-hidden /> Meu copo</span>
            <select
              disabled={saving}
              value={settings.cup_size_ml}
              onChange={(event) => onChange({ cup_size_ml: Number(event.target.value) })}
            >
              {[150, 200, 250, 300, 350, 500].map((ml) => (
                <option key={ml} value={ml}>{ml} ml</option>
              ))}
            </select>
          </label>
        </div>

        <label className="myplant-settings__goal">
          <span><Droplets aria-hidden /> Meta diária</span>
          <select
            disabled={saving}
            value={settings.daily_water_goal_ml}
            onChange={(event) => onChange({ daily_water_goal_ml: Number(event.target.value) })}
          >
            {[1000, 1500, 2000, 2500, 3000, 3500].map((ml) => (
              <option key={ml} value={ml}>{ml.toLocaleString('pt-BR')} ml</option>
            ))}
          </select>
        </label>

        <output className="myplant-settings__status" aria-live="polite">
          {saving ? 'Salvando…' : 'Alterações salvas automaticamente'}
        </output>
      </div>
    </section>
  );
}

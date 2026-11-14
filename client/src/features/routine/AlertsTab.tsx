import { useEffect, useState } from 'react';
import { AlarmClock, BellRing } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Button } from '@/components/ui/Button';
import { canScheduleExactAlarms, requestExactAlarms } from '@/lib/platform/notification-scheduler';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { ReminderCenter } from '@/components/activities/ReminderCenter';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import type { RoutineBlock } from '@shared/routine';
import { BlockIcon } from './BlockIcon';

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** "Todo dia", "Seg a sex", "Fim de semana" ou "Seg, Qua, Sex" (letras soltas como "S T Q" eram ambíguas). */
function describeDays(weekdays: number[]): string {
  const set = new Set(weekdays);
  if (set.size === 7) return 'Todo dia';
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Seg a sex';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Fim de semana';
  // Semana começando na segunda, como no resto do app.
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d)).map((d) => DAY_NAMES[d]).join(', ');
}

function describe(block: RoutineBlock): string {
  const days = block.once_date ? block.once_date.split('-').reverse().join('/') : describeDays(block.weekdays);
  const offset = block.reminder.offset_min ? ` · ${block.reminder.offset_min} min antes` : '';
  return `${days} · ${block.start_time}${offset}`;
}

/** Central de avisos: os da rotina, os pessoais e os fixos (treino e alimentação). */
export function AlertsTab({ blocks, onToggle, onOpen }: {
  blocks: RoutineBlock[];
  onToggle: (block: RoutineBlock, enabled: boolean) => void;
  onOpen: (block: RoutineBlock) => void;
}) {
  const { ensureCanEnableReminder } = useEnsureReminderPermission();
  const timed = blocks.filter((block) => block.start_time);
  const [exactMissing, setExactMissing] = useState(false);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const check = () => void canScheduleExactAlarms().then((ok) => setExactMissing(!ok));
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  return (
    <div className="routine-alerts">
      {exactMissing ? (
        <section className="ev-card ev-card--tinted routine-alerts__exact" data-tone="xp" role="status">
          <AlarmClock size={22} aria-hidden />
          <div>
            <strong>Avisos na hora exata</strong>
            <p className="ev-text-2">Sem esta permissão o Android pode atrasar os avisos em alguns minutos.</p>
          </div>
          <Button size="sm" tone="xp" onClick={() => void requestExactAlarms().then((ok) => setExactMissing(!ok))}>
            Permitir
          </Button>
        </section>
      ) : null}
      <section className="ev-card routine-alerts__section" data-tone="rotina">
        <header className="routine-alerts__head">
          <span className="ev-icon-badge ev-icon-badge--sm">
            <BellRing size={18} aria-hidden />
          </span>
          <div>
            <h3 className="ev-title-sm">Da rotina</h3>
            <p className="ev-text-3">Um aviso por bloco com horário. Edite o bloco para mudar a antecedência.</p>
          </div>
        </header>
        {timed.length === 0 ? <p className="ev-text-2">Crie blocos com horário para receber avisos.</p> : null}
        <ul className="routine-alerts__list">
          {timed.map((block) => (
            <li key={block.id} className="routine-alerts__item" data-tone={block.tone}>
              <button type="button" className="routine-alerts__open" onClick={() => onOpen(block)}>
                <span className="ev-icon-badge ev-icon-badge--sm ev-icon-badge--soft">
                  <BlockIcon icon={block.icon} size={16} />
                </span>
                <span>
                  <strong>{block.title}</strong>
                  <small className="ev-text-3">{describe(block)}</small>
                </span>
              </button>
              <GameSwitch
                checked={block.reminder.enabled}
                ariaLabel={`${block.reminder.enabled ? 'Desativar' : 'Ativar'} aviso de ${block.title}`}
                onCheckedChange={async (enabled) => {
                  if (enabled && !(await ensureCanEnableReminder())) return;
                  onToggle(block, enabled);
                }}
              />
            </li>
          ))}
        </ul>
      </section>

      <ReminderCenter activities={[]} updateActivity={async () => { throw new Error('Atividades foram substituídas pela Rotina.'); }} />
    </div>
  );
}

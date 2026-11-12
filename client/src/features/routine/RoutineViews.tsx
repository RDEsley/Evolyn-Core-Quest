import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import type { XpEarnedOriginRect } from '@/lib/xp-orbs';
import {
  blockState,
  blocksForDay,
  dayProgress,
  latestLogByBlock,
  timeToMinutes,
  weekDays,
  weekdayOfDayKey,
  type BlockState,
  type RoutineBlock,
  type RoutineBlockLog,
} from '@shared/routine';
import { BlockCard } from './BlockCard';
import { BlockIcon } from './BlockIcon';

const SHORT_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export interface DayViewProps {
  blocks: RoutineBlock[];
  logs: RoutineBlockLog[];
  dayKey: string;
  today: string;
  nowMinutes: number;
  onOpen: (block: RoutineBlock) => void;
  onToggle: (block: RoutineBlock, done: boolean, origin: XpEarnedOriginRect | null) => void;
  onSkip: (block: RoutineBlock) => void;
  onFocus?: (block: RoutineBlock) => void;
}

function relationOf(dayKey: string, today: string): 'past' | 'today' | 'future' {
  return dayKey < today ? 'past' : dayKey > today ? 'future' : 'today';
}

/** Blocos do dia com seus estados (helper das visões). */
function useDayItems({ blocks, logs, dayKey, today, nowMinutes }: Pick<DayViewProps, 'blocks' | 'logs' | 'dayKey' | 'today' | 'nowMinutes'>) {
  return useMemo(() => {
    const byBlock = latestLogByBlock(logs, dayKey);
    const relation = relationOf(dayKey, today);
    return blocksForDay(blocks, dayKey).map((block) => ({
      block,
      state: blockState(block, byBlock.get(block.id), relation, nowMinutes) as BlockState,
    }));
  }, [blocks, logs, dayKey, today, nowMinutes]);
}

export function WeekStrip({
  blocks,
  logs,
  dayKey,
  today,
  onSelect,
}: Pick<DayViewProps, 'blocks' | 'logs' | 'dayKey' | 'today'> & { onSelect: (day: string) => void }) {
  return (
    <div className="routine-weekstrip" role="tablist" aria-label="Dias da semana">
      {weekDays(dayKey).map((day) => {
        const progress = dayProgress(blocks, logs, day);
        const selected = day === dayKey;
        return (
          <button
            key={day}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`routine-weekstrip__day${selected ? ' is-selected' : ''}${day === today ? ' is-today' : ''}`}
            data-tone="rotina"
            onClick={() => onSelect(day)}
            aria-label={`${SHORT_DAYS[weekdayOfDayKey(day)]} ${Number(day.slice(8))}: ${progress.done} de ${progress.tasks} tarefas`}
          >
            <small>{SHORT_DAYS[weekdayOfDayKey(day)]}</small>
            <ProgressRing value={progress.tasks ? progress.done / progress.tasks : 0} size={34} stroke={4} tone={progress.tasks && progress.done >= progress.tasks ? 'brand' : 'rotina'}>
              <b>{Number(day.slice(8))}</b>
            </ProgressRing>
          </button>
        );
      })}
    </div>
  );
}

export function AgendaView(props: DayViewProps & { onCreate: () => void }) {
  const items = useDayItems(props);
  const timed = items.filter((item) => item.block.start_time);
  const anytime = items.filter((item) => !item.block.start_time);
  const relation = relationOf(props.dayKey, props.today);
  const canLog = relation !== 'future';

  if (items.length === 0) {
    return (
      <div className="routine-empty">
        <Broto mood="sleepy" size={96} />
        <h3 className="ev-title-md">Nada marcado para este dia</h3>
        <p className="ev-text-2">Monte sua rotina uma vez e o Evolyn avisa na hora certa.</p>
        <Button tone="brand" onClick={props.onCreate}>
          <Plus size={18} aria-hidden /> Criar bloco
        </Button>
      </div>
    );
  }

  const render = ({ block, state }: (typeof items)[number]) => (
    <li key={block.id} className="routine-agenda__row">
      <span className="routine-agenda__time">
        {block.start_time ? (
          <>
            <b>{block.start_time}</b>
          </>
        ) : null}
      </span>
      <BlockCard
        block={block}
        state={state}
        onOpen={() => props.onOpen(block)}
        onToggle={canLog ? (origin) => props.onToggle(block, state !== 'done', origin) : undefined}
        onSkip={canLog ? () => props.onSkip(block) : undefined}
        onFocus={props.onFocus && props.dayKey === props.today ? () => props.onFocus?.(block) : undefined}
      />
    </li>
  );

  return (
    <div className="routine-agenda">
      {timed.length ? <ol className="routine-agenda__list">{timed.map(render)}</ol> : null}
      {anytime.length ? (
        <section>
          <h3 className="ev-eyebrow routine-agenda__group">Qualquer hora</h3>
          <ol className="routine-agenda__list routine-agenda__list--anytime">{anytime.map(render)}</ol>
        </section>
      ) : null}
    </div>
  );
}

/** Quadro do dia: A fazer · Agora · Feito. */
export function BoardView(props: DayViewProps) {
  const items = useDayItems(props).filter((item) => item.block.kind === 'task');
  const canLog = relationOf(props.dayKey, props.today) !== 'future';
  const columns: Array<{ id: string; title: string; states: BlockState[] }> = [
    { id: 'todo', title: 'A fazer', states: ['next', 'anytime', 'late'] },
    { id: 'now', title: 'Agora', states: ['now'] },
    { id: 'done', title: 'Feito', states: ['done', 'skipped'] },
  ];
  return (
    <div className="routine-board">
      {columns.map((column) => {
        const list = items.filter((item) => column.states.includes(item.state));
        return (
          <section key={column.id} className={`routine-board__col routine-board__col--${column.id}`}>
            <h3 className="routine-board__title">
              {column.title} <span className="ev-text-3">{list.length}</span>
            </h3>
            {list.length === 0 ? <p className="routine-board__empty ev-text-3">Vazio</p> : null}
            {list.map(({ block, state }) => (
              <BlockCard
                key={block.id}
                block={block}
                state={state}
                compact
                onOpen={() => props.onOpen(block)}
                onToggle={canLog ? (origin) => props.onToggle(block, state !== 'done', origin) : undefined}
              />
            ))}
          </section>
        );
      })}
    </div>
  );
}

const HOUR_PX = 44;

/** Grade da semana por hora. Tocar num espaço vazio cria um bloco naquele dia e hora. */
export function WeekGrid({
  blocks,
  dayKey,
  today,
  onOpen,
  onCreateAt,
}: Pick<DayViewProps, 'blocks' | 'dayKey' | 'today' | 'onOpen'> & { onCreateAt: (weekday: number, time: string) => void }) {
  const days = weekDays(dayKey);
  const timed = blocks.filter((block) => block.start_time);
  const startHour = Math.max(0, Math.min(6, ...timed.map((block) => Math.floor(timeToMinutes(block.start_time!) / 60))));
  const endHour = Math.min(24, Math.max(23, ...timed.map((block) => Math.ceil((timeToMinutes(block.start_time!) + block.duration_min) / 60))));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);

  return (
    <div className="routine-week" style={{ ['--hour-px' as string]: `${HOUR_PX}px` }}>
      <div className="routine-week__head">
        <span />
        {days.map((day) => (
          <span key={day} className={day === today ? 'is-today' : ''}>
            {SHORT_DAYS[weekdayOfDayKey(day)].slice(0, 1)}
            <b>{Number(day.slice(8))}</b>
          </span>
        ))}
      </div>
      <div className="routine-week__body" style={{ height: hours.length * HOUR_PX }}>
        <div className="routine-week__hours" aria-hidden>
          {hours.map((hour) => (
            <span key={hour} style={{ top: (hour - startHour) * HOUR_PX }}>
              {String(hour).padStart(2, '0')}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const weekday = weekdayOfDayKey(day);
          const dayBlocks = blocksForDay(blocks, day).filter((block) => block.start_time);
          return (
            <div key={day} className="routine-week__col">
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  className="routine-week__slot"
                  style={{ top: (hour - startHour) * HOUR_PX, height: HOUR_PX }}
                  aria-label={`Criar bloco ${SHORT_DAYS[weekday]} às ${hour}h`}
                  onClick={() => onCreateAt(weekday, `${String(hour).padStart(2, '0')}:00`)}
                />
              ))}
              {dayBlocks.map((block) => {
                const top = ((timeToMinutes(block.start_time!) - startHour * 60) / 60) * HOUR_PX;
                const height = Math.max(18, (block.duration_min / 60) * HOUR_PX - 2);
                return (
                  <button
                    key={block.id}
                    type="button"
                    className={`routine-week__block${block.kind === 'notice' ? ' is-notice' : ''}`}
                    data-tone={block.tone}
                    style={{ top, height }}
                    onClick={() => onOpen(block)}
                    aria-label={`${block.title}, ${SHORT_DAYS[weekday]} ${block.start_time}`}
                  >
                    <BlockIcon icon={block.icon} size={13} />
                    {height >= 34 ? <span>{block.title}</span> : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

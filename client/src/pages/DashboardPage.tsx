import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronRight, Dumbbell, Flame, Gift, Leaf, Medal, Plus, Trophy, Utensils, X } from 'lucide-react';
import { nextWeekSeal, WEEK_SEAL_LABEL, weekSeal } from '@shared/streak/week-seal';
import { Broto, type BrotoMood } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { PageLoader } from '@/components/ui/PageLoader';
import { NotificationOptInPrompt } from '@/components/dashboard/NotificationOptInPrompt';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { getHomeSnapshot, type HomeSnapshot } from '@/lib/api/home';
import { claimHarvest, type DailyGoal, type QuestStatus } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { DAILY_GOAL_CLAIMED_EVENT, requestGiftOpen } from '@/lib/daily-gift-ui';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { showGameToast } from '@/lib/game-toast';
import { captureXpOrigin, emitXpEarned } from '@/lib/xp-orbs';
import { playLeafCollect, playSuccess, playUnlock } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { BlockIcon } from '@/features/routine/BlockIcon';
import { loadRoutine, nowMinutesSaoPaulo, ROUTINE_CHANGED_EVENT, setRoutineLog, useRoutine } from '@/features/routine/routine-store';
import {
  blockState,
  blocksForDay,
  dayProgress,
  latestLogByBlock,
  minutesToTime,
  timeToMinutes,
  weekdayOfDayKey,
  type RoutineBlock,
  type RoutineBlockLog,
} from '@shared/routine';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { openStore } from '@/lib/api/store';
import '@/styles/ev-home.css';
import '@/styles/ev-store.css';

const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const GOAL_TONE = { rotina: 'rotina', treino: 'treino', alimentacao: 'alimentacao' } as const;
const GOAL_ICON = {
  rotina: <Check size={22} strokeWidth={3} />,
  treino: <Dumbbell size={20} strokeWidth={2.6} />,
  alimentacao: <Utensils size={20} strokeWidth={2.6} />,
};
const SCOPE_LABEL = { daily: 'Hoje', weekly: 'Semana', monthly: 'Mês' } as const;
const rise = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

function greeting(): string {
  const hour = Math.floor(nowMinutesSaoPaulo() / 60);
  return hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}

function formatToday(dayKey: string): string {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

function useHome() {
  const [home, setHome] = useState<HomeSnapshot | null>(null);
  const [error, setError] = useState(false);
  const timer = useRef<number | null>(null);
  const load = useCallback(async () => {
    try {
      setHome(await getHomeSnapshot());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const reloadSoon = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void load(), 1200);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const events = [DAILY_GOAL_CLAIMED_EVENT, ROUTINE_CHANGED_EVENT, 'evolyn:quests-changed'];
    events.forEach((name) => window.addEventListener(name, reloadSoon));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      events.forEach((name) => window.removeEventListener(name, reloadSoon));
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);
  return { home, error, reload: load, setHome };
}

/** Missões que o servidor acabou de liquidar: comemora uma vez. */
function useQuestCelebration(quests: QuestStatus[] | undefined, onRewarded: () => void) {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = (quests ?? []).filter((quest) => quest.just_rewarded && !seen.current.has(quest.id));
    if (!fresh.length) return;
    fresh.forEach((quest) => seen.current.add(quest.id));
    playUnlock();
    const xp = fresh.reduce((sum, quest) => sum + quest.xp, 0);
    const leaves = fresh.reduce((sum, quest) => sum + quest.leaves, 0);
    if (xp > 0) emitXpEarned(xp);
    if (leaves > 0) emitLeafFlight(leaves, 'leaf');
    showGameToast(fresh.length === 1 ? `Missão concluída: ${fresh[0]!.title}` : `${fresh.length} missões concluídas!`, {
      variant: 'success',
    });
    // O servidor já creditou XP e Folhas: traz o saldo novo para a barra superior.
    onRewarded();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage a uma nova lista de missões
  }, [quests]);
}

function NowCard({ blocks, logs, today }: { blocks: RoutineBlock[]; logs: RoutineBlockLog[]; today: string }) {
  const now = nowMinutesSaoPaulo();
  const byBlock = latestLogByBlock(logs, today);
  const items = blocksForDay(blocks, today).map((block) => ({
    block,
    state: blockState(block, byBlock.get(block.id), 'today', now),
  }));
  // Tarefas vêm primeiro: um aviso longo ("Trabalho 9–18h") não pode esconder o que falta marcar.
  const tasks = items.filter((item) => item.block.kind === 'task');
  const noticeNow = items.find((item) => item.block.kind === 'notice' && item.state === 'now');
  const currentTask =
    tasks.find((item) => item.state === 'now') ??
    tasks.find((item) => item.state === 'next' && item.block.start_time) ??
    tasks.find((item) => item.state === 'late' || item.state === 'anytime');
  const current = currentTask ?? noticeNow ?? items.find((item) => item.state === 'next' && item.block.start_time);
  const sideNotice = currentTask && noticeNow ? noticeNow.block : null;

  if (blocks.length === 0) {
    return (
      <Card tone="rotina" variant="solid" art="grid" className="home-now">
        <div className="home-now__text">
          <p className="ev-eyebrow">Comece por aqui</p>
          <h2 className="ev-title-lg">Monte sua rotina</h2>
          <p className="home-now__sub">Organize a semana uma vez. O Evolyn avisa na hora certa.</p>
        </div>
        <Link to="/rotina" className="ev-btn ev-btn--soft home-now__cta">
          <Plus size={18} aria-hidden /> Criar
        </Link>
      </Card>
    );
  }
  if (!current) {
    return (
      <Card tone="brand" variant="solid" art="confetti" className="home-now">
        <div className="home-now__text">
          <p className="ev-eyebrow">Rotina de hoje</p>
          <h2 className="ev-title-lg">Tudo certo por hoje!</h2>
          <p className="home-now__sub">Descanse. Amanhã tem mais.</p>
        </div>
      </Card>
    );
  }
  const { block, state } = current;
  const eyebrow =
    state === 'now' ? 'Agora' : state === 'late' ? 'Ficou para trás' : block.start_time ? `A seguir · ${block.start_time}` : 'Qualquer hora';
  return (
    <Card tone={block.tone} variant="solid" art="waves" className="home-now">
      <div className="home-now__text">
        <p className="ev-eyebrow">{eyebrow}</p>
        <h2 className="ev-title-lg home-now__title">
          <BlockIcon icon={block.icon} size={22} /> <span>{block.title}</span>
        </h2>
        {sideNotice ? (
          <p className="home-now__notice">
            <BlockIcon icon={sideNotice.icon} size={14} /> Agora: {sideNotice.title}
            {sideNotice.start_time ? ` até ${minutesToTime(timeToMinutes(sideNotice.start_time) + sideNotice.duration_min)}` : ''}
          </p>
        ) : null}
        <Link to="/rotina" className="home-now__link">
          Ver rotina <ChevronRight size={14} aria-hidden />
        </Link>
      </div>
      {block.kind === 'task' ? (
        <button
          type="button"
          className="ev-check ev-check--lg home-now__check"
          aria-pressed={false}
          aria-label={`Concluir ${block.title}`}
          onClick={(event) => void setRoutineLog(block, today, 'done', captureXpOrigin(event.currentTarget))}
        >
          <Check size={28} strokeWidth={3.2} />
        </button>
      ) : null}
    </Card>
  );
}

function GoalsCard({ goals }: { goals: DailyGoal[] }) {
  if (goals.length === 0) return null;
  const done = goals.filter((goal) => goal.complete).length;
  return (
    <section>
      <div className="ev-section-head">
        <h2 className="ev-title-md">Metas de hoje</h2>
        <span className="ev-text-3">
          {done} de {goals.length}
        </span>
      </div>
      <Card className="home-goals" style={{ gridTemplateColumns: `repeat(${goals.length}, minmax(0, 1fr))` }}>
        {goals.map((goal) => {
          const ready = goal.complete && !goal.claimed;
          return (
            <div key={goal.id} className="home-goal" data-tone={GOAL_TONE[goal.id]}>
              <ProgressRing
                value={goal.target ? goal.progress / goal.target : 0}
                size={64}
                stroke={7}
                tone={GOAL_TONE[goal.id]}
                label={`${goal.label}: ${goal.progress} de ${goal.target}`}
              >
                <span className="ev-text-tone">{goal.claimed ? <Check size={22} strokeWidth={3} /> : GOAL_ICON[goal.id]}</span>
              </ProgressRing>
              <strong>{goal.label}</strong>
              {ready ? (
                <Button size="sm" tone="xp" className="home-goal__gift ev-shine" onClick={() => requestGiftOpen(`goal:${goal.id}`)}>
                  <Gift size={15} aria-hidden /> Abrir
                </Button>
              ) : (
                <span className="ev-text-3 home-goal__count">{goal.claimed ? 'Aberto' : `${goal.progress}/${goal.target}`}</span>
              )}
            </div>
          );
        })}
      </Card>
    </section>
  );
}

function WeekCard({ week, today }: { week: HomeSnapshot['week']; today: string }) {
  const active = new Set(week.active);
  const missing = Math.max(0, week.goal - week.active.length);
  const seal = weekSeal(week.active.length, week.goal);
  const next = nextWeekSeal(week.active.length, week.goal);
  return (
    <section>
      <div className="ev-section-head">
        <h2 className="ev-title-md">Sua semana</h2>
        <Chip tone="treino" variant={week.streak > 0 ? 'solid' : 'soft'}>
          <Flame size={13} strokeWidth={3} aria-hidden /> {week.streak} {week.streak === 1 ? 'semana' : 'semanas'}
        </Chip>
      </div>
      <Card className="home-week">
        <div className="home-week__days">
          {week.days.map((day) => (
            <span key={day} className={`home-day${active.has(day) ? ' is-done' : ''}${day === today ? ' is-today' : ''}`}>
              <i>{active.has(day) ? <Check size={14} strokeWidth={3.4} /> : null}</i>
              {DAY_LETTERS[weekdayOfDayKey(day)]}
            </span>
          ))}
        </div>
        <div className="home-week__foot">
          {seal ? (
            <span className={`home-seal home-seal--${seal}`}>
              <Medal size={15} strokeWidth={2.6} aria-hidden /> {WEEK_SEAL_LABEL[seal]}
            </span>
          ) : null}
          <p className="ev-text-2 home-week__hint">
            {week.secured
              ? next
                ? `Semana garantida! ${next.missing === 1 ? 'Mais 1 dia' : `Mais ${next.missing} dias`} para o ${WEEK_SEAL_LABEL[next.seal].toLowerCase()}.`
                : 'Semana perfeita: todos os dias ativos!'
              : `${week.active.length} de ${week.goal} dias ativos. ${missing === 1 ? 'Falta 1 dia' : `Faltam ${missing} dias`} para garantir a semana.`}
          </p>
        </div>
      </Card>
    </section>
  );
}

const PET_NUDGE_KEY = 'evolyn:pet-nudge-dismissed';

/** Convite leve para escolher um pet: aparece a partir da 2ª abertura do app, até a pessoa escolher ou dispensar. */
function PetNudge() {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(PET_NUDGE_KEY) !== '1' && Number(localStorage.getItem('evolyn:visits') ?? 0) >= 2;
    } catch {
      return false;
    }
  });
  if (!visible) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(PET_NUDGE_KEY, '1');
    } catch {
      /* sem armazenamento: some só nesta visita */
    }
    setVisible(false);
  };
  return (
    <Card tone="lilas" variant="tinted" className="pet-nudge">
      <Broto mood="wink" size={64} />
      <div className="pet-nudge__text">
        <p>Psiu! Eu posso mudar de visual. Quer escolher quem te acompanha no Evolyn?</p>
        <Button size="sm" tone="lilas" onClick={() => openStore('pets')}>
          Escolher meu pet
        </Button>
      </div>
      <button type="button" className="pet-nudge__close" aria-label="Agora não" onClick={dismiss}>
        <X size={18} aria-hidden />
      </button>
    </Card>
  );
}

function QuestsCard({ quests }: { quests: QuestStatus[] }) {
  const [scope, setScope] = useState<QuestStatus['scope']>('daily');
  const list = quests.filter((quest) => quest.scope === scope);
  return (
    <section>
      <div className="ev-section-head">
        <h2 className="ev-title-md">Missões</h2>
        <div className="home-quests__scopes" role="tablist" aria-label="Período das missões">
          {(['daily', 'weekly', 'monthly'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={scope === id} className={scope === id ? 'is-active' : ''} onClick={() => setScope(id)}>
              {SCOPE_LABEL[id]}
            </button>
          ))}
        </div>
      </div>
      <Card className="home-quests" tone="xp">
        {list.length === 0 ? <p className="ev-text-3 home-quests__empty">Nenhuma missão neste período.</p> : null}
        {list.map((quest) => (
          <div key={quest.id} className={`home-quest${quest.claimed ? ' is-done' : ''}`}>
            <span className="ev-icon-badge ev-icon-badge--sm ev-icon-badge--soft">
              {quest.claimed ? <Check size={16} strokeWidth={3} /> : <Trophy size={16} strokeWidth={2.6} />}
            </span>
            <div className="home-quest__body">
              <strong>{quest.title}</strong>
              <span className="ev-text-3">{quest.description}</span>
              <div className="ev-bar">
                <span className="ev-bar__fill" style={{ width: `${quest.progress > 0 ? Math.min(100, Math.max(4, (quest.progress / Math.max(1, quest.goal)) * 100)) : 0}%` }} />
              </div>
            </div>
            <Chip tone="xp" variant={quest.claimed ? 'solid' : 'soft'}>
              {quest.claimed ? 'Feito' : `+${quest.xp} XP`}
            </Chip>
          </div>
        ))}
      </Card>
    </section>
  );
}

/** Início: o painel do dia (rotina, colheita, metas, semana, missões e atalhos). */
export function DashboardPage() {
  const { user, refreshUser } = useAuth();
  const { applyUser } = useApp();
  const routine = useRoutine(user?.id);
  const { home, error, reload, setHome } = useHome();
  const reduceMotion = useReducedMotion();
  const [harvesting, setHarvesting] = useState(false);
  const today = getTodaySaoPaulo();
  useQuestCelebration(home?.quests, () => void refreshUser());

  const progress = useMemo(() => dayProgress(routine.blocks, routine.logs, today), [routine.blocks, routine.logs, today]);
  const mood: BrotoMood =
    progress.tasks > 0 && progress.done >= progress.tasks ? 'party' : nowMinutesSaoPaulo() >= 22 * 60 ? 'sleepy' : 'happy';
  const firstName = user?.nome?.split(' ')[0] ?? '';
  const left = progress.tasks - progress.done;

  const harvest = async (origin: HTMLElement) => {
    if (harvesting) return;
    setHarvesting(true);
    try {
      const result = await claimHarvest();
      applyUser(result.user);
      playLeafCollect('leaf');
      void successHaptic();
      emitLeafFlight(result.leaves, 'leaf', origin);
      if (result.jackpot) playSuccess();
      showGameToast(result.jackpot ? `JACKPOT! +${result.leaves} Folhas!` : `+${result.leaves} Folhas colhidas`, { variant: 'success' });
      if (result.golden > 0) {
        window.setTimeout(() => {
          playLeafCollect('golden');
          emitLeafFlight(result.golden, 'golden', origin);
          showGameToast(`E vieram ${result.golden} ${result.golden === 1 ? 'Folha dourada' : 'Folhas douradas'} junto!`, {
            variant: 'success',
          });
        }, 1400);
      }
      setHome((current) => (current ? { ...current, harvest: { pending_days: 0, ready: false } } : current));
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível colher agora.'), { variant: 'error' });
    } finally {
      setHarvesting(false);
    }
  };

  if (!home && !error) return <PageLoader />;

  return (
    <motion.div
      className="ev home-page"
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: reduceMotion ? 0 : 0.06 } } }}
    >
      <motion.header variants={rise} className="home-hello">
        <Broto mood={mood} size={64} />
        <div>
          <p className="ev-eyebrow">{formatToday(today)}</p>
          <h1 className="ev-title-lg">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="ev-text-2 home-hello__sub">
            {!routine.loaded
              ? 'Que bom ter você aqui.'
              : progress.tasks === 0
              ? 'Hoje está livre na rotina.'
              : left <= 0
                ? 'Rotina de hoje completa!'
                : `${left} ${left === 1 ? 'bloco falta' : 'blocos faltam'} para fechar o dia.`}
          </p>
        </div>
      </motion.header>

      <NotificationOptInPrompt />

      {routine.loaded ? (
        <motion.div variants={rise}>
          <NowCard blocks={routine.blocks} logs={routine.logs} today={today} />
        </motion.div>
      ) : routine.error ? (
        <Card className="home-error" role="alert">
          <p>Não foi possível carregar sua rotina.</p>
          <Button size="sm" variant="soft" onClick={() => user && void loadRoutine(user.id)}>
            Tentar de novo
          </Button>
        </Card>
      ) : null}

      {home?.harvest.ready ? (
        <motion.div variants={rise}>
          <Card tone="brand" variant="tinted" art="leaves" shine className="home-harvest">
            <span className="ev-icon-badge" aria-hidden>
              <Leaf size={22} strokeWidth={2.6} />
            </span>
            <div className="home-harvest__text">
              <h2 className="ev-title-sm">Colheita do dia</h2>
              <p className="ev-text-2">
                {home.harvest.pending_days > 1
                  ? `${home.harvest.pending_days} colheitas guardadas esperando você.`
                  : 'Suas Folhas estão prontas.'}
              </p>
            </div>
            <Button size="sm" tone="brand" disabled={harvesting} onClick={(event) => void harvest(event.currentTarget)}>
              {harvesting ? 'Colhendo…' : 'Colher'}
            </Button>
          </Card>
        </motion.div>
      ) : null}

      {error && !home ? (
        <Card className="home-error" role="alert">
          <p>Não foi possível carregar o painel.</p>
          <Button size="sm" variant="soft" onClick={() => void reload()}>
            Tentar de novo
          </Button>
        </Card>
      ) : null}

      {home ? (
        <>
          <motion.div variants={rise}>
            <GoalsCard goals={home.goals} />
          </motion.div>
          <motion.div variants={rise}>
            <WeekCard week={home.week} today={today} />
          </motion.div>
          {user && !user.cosmeticos?.pet_equipado ? <PetNudge /> : null}
          <motion.div variants={rise}>
            <QuestsCard quests={home.quests} />
          </motion.div>
        </>
      ) : null}

      <motion.div variants={rise} className="home-shortcuts">
        <Link to="/treino" className="ev-card ev-card--solid ev-art ev-art--topo home-shortcut" data-tone="treino">
          <Dumbbell size={24} strokeWidth={2.4} aria-hidden />
          <strong>Treino</strong>
          <span>
            {(user?.ab_training_profile_v2?.training_days ?? []).includes(weekdayOfDayKey(today)) ? 'Hoje é dia de treino' : 'Treinar agora'}
          </span>
        </Link>
        <Link to="/alimentacao" className="ev-card ev-card--solid ev-art ev-art--dots home-shortcut" data-tone="alimentacao">
          <Utensils size={24} strokeWidth={2.4} aria-hidden />
          <strong>Alimentação</strong>
          <span>Registrar refeição</span>
        </Link>
      </motion.div>
    </motion.div>
  );
}

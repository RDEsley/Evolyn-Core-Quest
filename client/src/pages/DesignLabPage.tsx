import { useEffect, useState, type ReactNode } from 'react';
import {
  Bell,
  BedDouble,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  CircleHelp,
  Coffee,
  Dumbbell,
  Flame,
  Footprints,
  Gift,
  Home,
  Languages,
  Leaf,
  Music2,
  Pause,
  Plus,
  SkipForward,
  Sparkles,
  UserRound,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import { Broto, type BrotoMood } from '@/components/ui/Broto';
import { BrotoLoader } from '@/components/ui/BrotoLoader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import type { EvArt, EvTone } from '@/components/ui/tone';
import '@/styles/design-lab.css';

type Palette = 'crepusculo' | 'lavanda';

const PALETTES: ReadonlyArray<{ id: Palette; name: string; note: string }> = [
  { id: 'crepusculo', name: 'Crepúsculo', note: 'Azul-violeta médio, texto claro' },
  { id: 'lavanda', name: 'Lavanda', note: 'Lilás médio-claro, texto escuro' },
];

const TONES: ReadonlyArray<{ id: EvTone; name: string; use: string }> = [
  { id: 'brand', name: 'Marca', use: 'Início, ações principais, Folhas' },
  { id: 'rotina', name: 'Céu', use: 'Rotina' },
  { id: 'treino', name: 'Coral', use: 'Treino' },
  { id: 'alimentacao', name: 'Lima', use: 'Alimentação' },
  { id: 'xp', name: 'Sol', use: 'XP e missões' },
  { id: 'social', name: 'Rosa', use: 'Perfil e amigos' },
  { id: 'dourada', name: 'Ouro', use: 'Folhas douradas' },
  { id: 'lilas', name: 'Lilás', use: 'Noite, descanso' },
  { id: 'perigo', name: 'Alerta', use: 'Erros e exclusões' },
];

const ARTS: ReadonlyArray<{ id: EvArt; name: string; tone: EvTone }> = [
  { id: 'waves', name: 'Ondas', tone: 'rotina' },
  { id: 'leaves', name: 'Folhas', tone: 'brand' },
  { id: 'rays', name: 'Raios', tone: 'xp' },
  { id: 'topo', name: 'Curvas', tone: 'treino' },
  { id: 'dots', name: 'Pontos', tone: 'social' },
  { id: 'sparkles', name: 'Brilhos', tone: 'dourada' },
  { id: 'confetti', name: 'Confete', tone: 'alimentacao' },
  { id: 'grid', name: 'Agenda', tone: 'lilas' },
  { id: 'aurora', name: 'Aurora', tone: 'rotina' },
];

const MOODS: ReadonlyArray<{ id: BrotoMood; name: string }> = [
  { id: 'happy', name: 'Feliz' },
  { id: 'wink', name: 'Piscando' },
  { id: 'party', name: 'Comemorando' },
  { id: 'sleepy', name: 'Dormindo' },
  { id: 'worried', name: 'Preocupado' },
];

const NAV: ReadonlyArray<{ label: string; tone: EvTone; icon: ReactNode }> = [
  { label: 'Início', tone: 'brand', icon: <Home size={20} strokeWidth={2.6} /> },
  { label: 'Rotina', tone: 'rotina', icon: <CalendarDays size={20} strokeWidth={2.6} /> },
  { label: 'Treino', tone: 'treino', icon: <Dumbbell size={20} strokeWidth={2.6} /> },
  { label: 'Alimentação', tone: 'alimentacao', icon: <Utensils size={20} strokeWidth={2.6} /> },
  { label: 'Perfil', tone: 'social', icon: <UserRound size={20} strokeWidth={2.6} /> },
];

function TopBar() {
  return (
    <header className="ev-topbar">
      <span className="ev-topbar__level" data-tone="xp">
        <ProgressRing value={0.62} size={40} stroke={4.5} tone="xp">
          <span className="ev-topbar__level-num">12</span>
        </ProgressRing>
      </span>
      <span className="ev-topbar__spacer" />
      <span className="ev-pill" data-tone="treino">
        <Flame size={16} strokeWidth={2.8} aria-hidden />8<small>sem</small>
      </span>
      <span className="ev-pill" data-tone="brand">
        <Leaf size={16} strokeWidth={2.8} aria-hidden />
        1.240
      </span>
      <span className="ev-pill" data-tone="dourada">
        <Sparkles size={16} strokeWidth={2.8} aria-hidden />7
      </span>
      <span className="ev-topbar__icon-btn">
        <Bell size={18} strokeWidth={2.6} aria-hidden />
        <i className="ev-topbar__dot" />
      </span>
    </header>
  );
}

function BottomNav({ active }: { active: number }) {
  return (
    <nav className="ev-bottomnav" aria-label="Exemplo de menu">
      {NAV.map((item, index) => (
        <span
          key={item.label}
          className={`ev-bottomnav__item${index === active ? ' is-active' : ''}`}
          data-tone={item.tone}
        >
          <span className="ev-bottomnav__icon">{item.icon}</span>
          <span className="ev-bottomnav__label">{item.label}</span>
        </span>
      ))}
    </nav>
  );
}

function Phone({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure className="lab-phone">
      <div className="lab-phone__screen ev-bg">{children}</div>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

function HomeMock() {
  return (
    <Phone title="Início">
      <TopBar />
      <div className="lab-offline ev-offline">
        <WifiOff size={14} strokeWidth={2.8} aria-hidden /> Sem internet · 2 alterações guardadas
      </div>
      <div className="lab-phone__body">
        <div className="lab-greeting">
          <Broto size={62} mood="happy" />
          <div>
            <p className="ev-eyebrow">Quarta, 11 de novembro</p>
            <h3 className="ev-title-lg">Boa noite, Richard</h3>
            <p className="ev-text-2 lab-small">Faltam 3 blocos para fechar o dia.</p>
          </div>
        </div>

        <Card tone="rotina" variant="solid" art="waves" className="lab-now">
          <div className="lab-now__text">
            <p className="ev-eyebrow">Agora · até 21:00</p>
            <h3 className="ev-title-lg">Estudar japonês</h3>
            <div className="lab-row">
              <Chip variant="plain">60 min</Chip>
              <Chip variant="plain">
                <Bell size={12} strokeWidth={3} aria-hidden /> na hora
              </Chip>
            </div>
          </div>
          <button type="button" className="ev-check ev-check--lg lab-now__check" aria-pressed="false" aria-label="Concluir">
            <Check size={28} strokeWidth={3.2} />
          </button>
        </Card>

        <Card tone="brand" variant="tinted" art="leaves" shine className="lab-harvest">
          <span className="ev-icon-badge" data-tone="brand">
            <Leaf size={22} strokeWidth={2.6} />
          </span>
          <div className="lab-grow">
            <h3 className="ev-title-sm">Colheita do dia</h3>
            <p className="ev-text-2 lab-small">Suas Folhas estão prontas.</p>
          </div>
          <Button size="sm" tone="brand">
            Colher
          </Button>
        </Card>

        <section>
          <div className="ev-section-head">
            <h3 className="ev-title-md">Metas de hoje</h3>
            <span className="ev-text-3 lab-small">1 de 3</span>
          </div>
          <Card className="lab-goals">
            {(
              [
                { tone: 'rotina', value: 2 / 3, label: 'Rotina', count: '2/3', icon: <CalendarDays size={20} strokeWidth={2.6} /> },
                { tone: 'treino', value: 1, label: 'Treino', count: 'Feito', icon: <Gift size={20} strokeWidth={2.6} /> },
                { tone: 'alimentacao', value: 1 / 4, label: 'Alimentação', count: '1/4', icon: <Utensils size={20} strokeWidth={2.6} /> },
              ] as const
            ).map((goal) => (
              <div key={goal.label} className="lab-goal" data-tone={goal.tone}>
                <ProgressRing value={goal.value} size={62} stroke={7} tone={goal.tone}>
                  <span className="ev-text-tone">{goal.icon}</span>
                </ProgressRing>
                <strong>{goal.label}</strong>
                <span className="ev-text-3 lab-small">{goal.count}</span>
              </div>
            ))}
          </Card>
        </section>

        <section>
          <div className="ev-section-head">
            <h3 className="ev-title-md">Sua semana</h3>
            <Chip tone="treino">
              <Flame size={12} strokeWidth={3} aria-hidden /> 8 semanas
            </Chip>
          </div>
          <Card className="lab-week">
            <div className="lab-week__days">
              {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((day, index) => (
                <span key={`${day}-${index}`} className={`lab-day${index < 2 ? ' is-done' : index === 2 ? ' is-today' : ''}`}>
                  <i>{index < 2 ? <Check size={14} strokeWidth={3.4} /> : null}</i>
                  {day}
                </span>
              ))}
            </div>
            <p className="ev-text-2 lab-small">2 de 3 dias ativos. Mais um e a semana está garantida.</p>
          </Card>
        </section>

        <section>
          <div className="ev-section-head">
            <h3 className="ev-title-md">Missões</h3>
            <span className="ev-link" data-tone="xp">Ver todas</span>
          </div>
          <Card className="lab-quests">
            {[
              { title: 'Conclua 3 blocos hoje', value: 2 / 3, reward: '+15 XP' },
              { title: 'Um bloco no horário', value: 1, reward: 'Feito' },
              { title: 'Registre uma refeição', value: 0, reward: '+15 XP' },
            ].map((quest) => (
              <div key={quest.title} className="lab-quest" data-tone="xp">
                <div className="lab-grow">
                  <strong>{quest.title}</strong>
                  <div className="ev-bar">
                    <span className="ev-bar__fill" style={{ width: `${Math.max(6, quest.value * 100)}%` }} />
                  </div>
                </div>
                <Chip tone="xp" variant={quest.value >= 1 ? 'solid' : 'soft'}>
                  {quest.reward}
                </Chip>
              </div>
            ))}
          </Card>
        </section>
      </div>
      <BottomNav active={0} />
    </Phone>
  );
}

const BLOCKS: ReadonlyArray<{
  time: string;
  end: string;
  title: string;
  tone: EvTone;
  icon: ReactNode;
  state: 'done' | 'now' | 'next';
  kind?: 'aviso';
}> = [
  { time: '07:30', end: '08:00', title: 'Correr', tone: 'treino', icon: <Footprints size={18} strokeWidth={2.6} />, state: 'done' },
  { time: '09:00', end: '13:00', title: 'Trabalhar', tone: 'rotina', icon: <Briefcase size={18} strokeWidth={2.6} />, state: 'done', kind: 'aviso' },
  { time: '13:00', end: '15:00', title: 'Descansar', tone: 'lilas', icon: <Coffee size={18} strokeWidth={2.6} />, state: 'done', kind: 'aviso' },
  { time: '20:00', end: '21:00', title: 'Estudar japonês', tone: 'xp', icon: <Languages size={18} strokeWidth={2.6} />, state: 'now' },
  { time: '21:00', end: '21:30', title: 'Preparar pra dormir', tone: 'social', icon: <BedDouble size={18} strokeWidth={2.6} />, state: 'next' },
];

function RoutineMock() {
  return (
    <Phone title="Rotina · Agenda">
      <TopBar />
      <div className="lab-phone__body">
        <h3 className="ev-title-xl">Rotina</h3>
        <div className="ev-seg" role="tablist" aria-label="Visões da rotina" data-tone="rotina">
          {['Agenda', 'Semana', 'Quadro', 'Avisos'].map((tab, index) => (
            <span key={tab} className="ev-seg__item" role="tab" aria-selected={index === 0}>
              {tab}
            </span>
          ))}
        </div>

        <div className="lab-weekstrip">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day, index) => (
            <span key={day} className={`lab-weekstrip__day${index === 2 ? ' is-selected' : ''}`} data-tone="rotina">
              <small>{day}</small>
              <ProgressRing value={[1, 0.8, 0.6, 0, 0, 0, 0][index]} size={30} stroke={4} tone="rotina">
                <b>{9 + index}</b>
              </ProgressRing>
            </span>
          ))}
        </div>

        <ol className="lab-agenda">
          {BLOCKS.map((block) => (
            <li key={block.title} className={`lab-block lab-block--${block.state}`} data-tone={block.tone}>
              <span className="lab-block__time">
                <b>{block.time}</b>
                <small>{block.end}</small>
              </span>
              <Card
                tone={block.tone}
                variant={block.state === 'now' ? 'tinted' : 'plain'}
                art={block.state === 'now' ? 'aurora' : undefined}
                className="lab-block__card"
              >
                <span className={`ev-icon-badge ev-icon-badge--sm${block.state === 'done' ? ' ev-icon-badge--soft' : ''}`}>
                  {block.icon}
                </span>
                <span className="lab-grow">
                  <strong>{block.title}</strong>
                  <span className="lab-row">
                    {block.state === 'now' ? <Chip tone={block.tone} variant="solid">Agora</Chip> : null}
                    {block.kind === 'aviso' ? <Chip variant="plain">Só aviso</Chip> : null}
                    <span className="ev-text-3 lab-small">
                      {block.state === 'done' && !block.kind ? '+20 XP · pontual' : block.state === 'next' ? 'em 1 h' : ''}
                    </span>
                  </span>
                </span>
                {block.kind === 'aviso' ? (
                  <Bell size={18} strokeWidth={2.6} className="ev-text-3" aria-hidden />
                ) : (
                  <button
                    type="button"
                    className="ev-check"
                    aria-pressed={block.state === 'done'}
                    aria-label={`Concluir ${block.title}`}
                  >
                    <Check size={20} strokeWidth={3.2} />
                  </button>
                )}
              </Card>
            </li>
          ))}
        </ol>
      </div>
      <span className="lab-fab">
        <Button icon round tone="brand" aria-label="Novo bloco">
          <Plus size={24} strokeWidth={3} />
        </Button>
      </span>
      <BottomNav active={1} />
    </Phone>
  );
}

function PlayerMock() {
  return (
    <Phone title="Player de treino">
      <div className="lab-player" data-tone="treino">
        <header className="lab-player__top">
          <span className="ev-topbar__icon-btn">
            <X size={18} strokeWidth={2.8} aria-hidden />
          </span>
          <div className="lab-player__segments" aria-hidden>
            {[1, 1, 1, 0.5, 0, 0, 0].map((fill, index) => (
              <i key={index}>
                <b style={{ width: `${fill * 100}%` }} />
              </i>
            ))}
          </div>
          <span className="ev-num lab-small">12:34</span>
          <span className="ev-topbar__icon-btn">
            <Music2 size={18} strokeWidth={2.6} aria-hidden />
          </span>
        </header>

        <Card tone="treino" variant="tinted" art="topo" className="lab-player__stage">
          <Dumbbell size={72} strokeWidth={1.6} className="ev-text-tone" aria-hidden />
          <span className="lab-player__help ev-chip ev-chip--plain">
            <CircleHelp size={13} strokeWidth={2.8} aria-hidden /> Como fazer
          </span>
        </Card>

        <div className="lab-player__info">
          <p className="ev-eyebrow">Exercício 4 de 7 · Série 2 de 3</p>
          <h3 className="ev-title-xl">Prancha</h3>
        </div>

        <ProgressRing value={0.6} size={148} stroke={12} tone="treino" className="lab-player__timer">
          <span className="ev-num lab-player__time">0:24</span>
          <span className="ev-text-2 lab-small">de 0:40</span>
        </ProgressRing>

        <div className="lab-player__dock">
          <Button variant="soft" size="lg" icon aria-label="Pausar">
            <Pause size={24} strokeWidth={2.8} />
          </Button>
          <Button size="lg" tone="treino" block>
            Próximo <SkipForward size={20} strokeWidth={2.8} />
          </Button>
        </div>
      </div>
    </Phone>
  );
}

/** Laboratório de design: só existe em desenvolvimento. Serve para escolher a paleta. */
export function DesignLabPage() {
  const [palette, setPalette] = useState<Palette>(() => {
    const requested = new URLSearchParams(window.location.search).get('paleta');
    return requested === 'lavanda' ? 'lavanda' : 'crepusculo';
  });

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.palette;
    root.dataset.palette = palette;
    return () => {
      if (previous) root.dataset.palette = previous;
      else delete root.dataset.palette;
    };
  }, [palette]);

  return (
    <div className="ev ev-bg design-lab">
      <header className="design-lab__header">
        <div>
          <p className="ev-eyebrow">Evolyn 1.0 · só em desenvolvimento</p>
          <h1 className="ev-title-xl">Laboratório de design</h1>
        </div>
        <div className="design-lab__palettes" role="radiogroup" aria-label="Paleta">
          {PALETTES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={palette === item.id}
              className={`design-lab__palette${palette === item.id ? ' is-active' : ''}`}
              onClick={() => setPalette(item.id)}
            >
              <strong>{item.name}</strong>
              <small>{item.note}</small>
            </button>
          ))}
        </div>
      </header>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Telas de exemplo</h2>
        <div className="design-lab__phones">
          <HomeMock />
          <RoutineMock />
          <PlayerMock />
        </div>
      </section>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Cores por área</h2>
        <div className="design-lab__grid">
          {TONES.map((tone) => (
            <Card key={tone.id} tone={tone.id} variant="solid" className="lab-swatch">
              <strong className="ev-title-sm">{tone.name}</strong>
              <span className="lab-small">{tone.use}</span>
            </Card>
          ))}
        </div>
      </section>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Fundos de cartão</h2>
        <div className="design-lab__grid">
          {ARTS.map((art) => (
            <Card key={art.id} tone={art.tone} variant="tinted" art={art.id} className="lab-art">
              <strong className="ev-title-sm">{art.name}</strong>
              <span className="ev-text-2 lab-small">Cartão suave</span>
            </Card>
          ))}
          {ARTS.slice(0, 3).map((art) => (
            <Card key={`${art.id}-solid`} tone={art.tone} variant="solid" art={art.id} className="lab-art">
              <strong className="ev-title-sm">{art.name}</strong>
              <span className="lab-small">Cartão cheio</span>
            </Card>
          ))}
        </div>
      </section>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Botões, etiquetas e progresso</h2>
        <Card className="lab-controls">
          <div className="lab-row lab-row--wrap">
            <Button size="lg">Começar</Button>
            <Button tone="rotina">Novo bloco</Button>
            <Button tone="treino">Treinar</Button>
            <Button tone="xp">Coletar</Button>
            <Button variant="soft">Depois</Button>
            <Button variant="ghost">Cancelar</Button>
            <Button tone="perigo" size="sm">
              Excluir
            </Button>
            <Button disabled>Indisponível</Button>
          </div>
          <div className="lab-row lab-row--wrap">
            <Chip tone="rotina">30 min</Chip>
            <Chip tone="treino" variant="solid">Agora</Chip>
            <Chip tone="xp">+15 XP</Chip>
            <Chip tone="alimentacao">2 de 4</Chip>
            <Chip tone="social">3 amigos</Chip>
            <Chip variant="plain">Só aviso</Chip>
          </div>
          <div className="lab-row lab-row--wrap">
            {(['brand', 'rotina', 'treino', 'alimentacao', 'xp'] as const).map((tone, index) => (
              <ProgressRing key={tone} value={(index + 1) / 5} size={58} tone={tone} label={`${(index + 1) * 20}%`}>
                <span className="ev-num">{(index + 1) * 20}</span>
              </ProgressRing>
            ))}
            <div className="lab-grow" data-tone="brand">
              <div className="ev-bar">
                <span className="ev-bar__fill" style={{ width: '64%' }} />
              </div>
            </div>
          </div>
        </Card>
      </section>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Broto e carregamento</h2>
        <div className="design-lab__grid design-lab__grid--moods">
          {MOODS.map((mood) => (
            <Card key={mood.id} className="lab-mood">
              <Broto mood={mood.id} size={88} />
              <strong>{mood.name}</strong>
            </Card>
          ))}
          <Card className="lab-mood">
            <BrotoLoader size={88} />
          </Card>
        </div>
      </section>

      <section className="design-lab__section">
        <h2 className="ev-title-lg">Texto</h2>
        <Card className="lab-type">
          <p className="ev-eyebrow">Sobretítulo</p>
          <h3 className="ev-title-xl">Título grande 1.240</h3>
          <h3 className="ev-title-lg">Título de seção</h3>
          <h3 className="ev-title-md">Título de cartão</h3>
          <p>Texto principal: organize sua semana uma vez e deixe o Evolyn lembrar você na hora certa.</p>
          <p className="ev-text-2">Texto secundário: detalhes, horários e contagens.</p>
          <p className="ev-text-3">Texto de apoio: dicas e observações.</p>
          <p className="lab-row lab-row--wrap">
            <BookOpen size={18} aria-hidden /> Ícones seguem a cor do texto ou da área.
          </p>
        </Card>
      </section>
    </div>
  );
}

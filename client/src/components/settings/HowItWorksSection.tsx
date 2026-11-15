import { Award, CalendarClock, Dumbbell, Flame, Gift, Leaf, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import type { EvTone } from '@/components/ui/tone';
import {
  HARVEST_GOLDEN_MAX,
  HARVEST_GOLDEN_MIN,
  HARVEST_JACKPOT_GOLDEN,
  HARVEST_JACKPOT_LEAVES,
  HARVEST_LEAVES_MAX,
  HARVEST_LEAVES_MIN,
} from '@shared/economy/daily-harvest';
import { WORKOUT_DAILY_XP_MAX, WORKOUT_DAILY_XP_MIN } from '@shared/economy/workout-xp';
import {
  ROUTINE_BLOCK_XP,
  ROUTINE_ON_TIME_BONUS_XP,
  ROUTINE_PERFECT_DAY_MIN_TASKS,
  ROUTINE_PERFECT_DAY_XP,
} from '@shared/economy/xp-rules';
import { MAX_ACCOUNT_LEVEL } from '@shared/types/xp-level';

interface Rule {
  icon: LucideIcon;
  tone: EvTone;
  title: string;
  lines: string[];
}

/** "Como funciona": as regras do jogo em linguagem simples. Limites internos não aparecem. */
export function HowItWorksSection({ weeklyGoal }: { weeklyGoal: number }) {
  const rules: Rule[] = [
    {
      icon: CalendarClock,
      tone: 'rotina',
      title: 'Rotina',
      lines: [
        `O XP da rotina chega quando você conclui todas as tarefas do dia: ${ROUTINE_BLOCK_XP} XP por tarefa, mais ${ROUTINE_ON_TIME_BONUS_XP} por cada uma feita no horário.`,
        `Com ${ROUTINE_PERFECT_DAY_MIN_TASKS} tarefas ou mais no dia, fechar tudo é um dia perfeito: +${ROUTINE_PERFECT_DAY_XP} XP.`,
        'O XP do dia é pago uma vez. Desmarcar e marcar de novo não muda nada.',
        'Blocos "só aviso" lembram você, mas não entram no progresso.',
      ],
    },
    {
      icon: Dumbbell,
      tone: 'treino',
      title: 'Treino',
      lines: [
        `O primeiro treino do dia rende de ${WORKOUT_DAILY_XP_MIN} a ${WORKOUT_DAILY_XP_MAX} XP.`,
        'Treinos extras ficam no seu histórico e contam para recordes e missões.',
      ],
    },
    {
      icon: UtensilsCrossed,
      tone: 'alimentacao',
      title: 'Alimentação',
      lines: ['Registrar uma refeição deixa o dia ativo e conta para as missões de alimentação.'],
    },
    {
      icon: Leaf,
      tone: 'brand',
      title: 'Folhas',
      lines: [
        `Todo dia tem uma colheita no Início: de ${HARVEST_LEAVES_MIN} a ${HARVEST_LEAVES_MAX} Folhas ou, com sorte, de ${HARVEST_GOLDEN_MIN} a ${HARVEST_GOLDEN_MAX} Folhas douradas.`,
        `Muito raramente sai o prêmio máximo: ${HARVEST_JACKPOT_LEAVES} Folhas ou ${HARVEST_JACKPOT_GOLDEN} douradas.`,
        'A colheita renova às 00:00 e não acumula: a de hoje some à meia-noite.',
        'Toque nas suas Folhas, no alto da tela, para abrir a Loja: lá ficam os pets e as trocas.',
        'Folhas douradas compram os pets mais raros e podem virar Folhas (1 dourada = 100 Folhas, com bônus nos pacotes maiores).',
        'Folhas também compram Folgas, em Configurações › Sequência.',
      ],
    },
    {
      icon: Gift,
      tone: 'dourada',
      title: 'Missões e presentes',
      lines: [
        'Todo dia há 3 missões. Cada uma concluída dá um presente para coletar no Início: Comum (1 recompensa), Épico (3) ou Lendário (4), conforme a dificuldade.',
        'Cada recompensa é uma borda de perfil (Comum, Rara, Épica, Lendária ou Secreta) ou Folhas. Borda repetida vira Folhas.',
        'Missões semanais e mensais pagam XP e Folhas sozinhas.',
      ],
    },
    {
      icon: Flame,
      tone: 'treino',
      title: 'Sequência',
      lines: [
        `A semana conta quando você fica ativo em ${weeklyGoal} ${weeklyGoal === 1 ? 'dia' : 'dias'} (sua meta). Dia ativo é qualquer bloco, treino ou refeição registrada.`,
        'Uma Folga protege uma semana que não deu certo.',
        'Selo da semana: bronze ao bater a meta, prata com 2 dias a mais e ouro com os 7 dias.',
      ],
    },
    {
      icon: Award,
      tone: 'xp',
      title: 'Nível',
      lines: [`Todo XP fica guardado e sobe seu nível, até o nível ${MAX_ACCOUNT_LEVEL}.`],
    },
  ];

  return (
    <ul className="howto" id="regras-xp">
      {rules.map(({ icon: Icon, tone, title, lines }) => (
        <li key={title} className="howto__item" data-tone={tone}>
          <span className="howto__icon" aria-hidden>
            <Icon size={18} />
          </span>
          <div>
            <strong className="howto__title">{title}</strong>
            {lines.map((line) => (
              <p key={line} className="howto__line">{line}</p>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

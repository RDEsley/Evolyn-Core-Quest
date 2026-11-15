import { BellRing, CalendarClock, Dumbbell, Flame, Gift, ShoppingBag, UserRound, UtensilsCrossed } from 'lucide-react';
import type { TutorialSlide } from './TutorialOverlay';

export const ONBOARDING_TUTORIAL_SLIDES: readonly TutorialSlide[] = [
  {
    broto: 'happy',
    tone: 'brand',
    title: 'Seu dia no Evolyn',
    body: 'Oi! Eu sou seu assistente. Monte sua rotina uma vez e eu aviso na hora certa. Cada passo vira progresso, até sem internet.',
  },
  {
    icon: CalendarClock,
    tone: 'rotina',
    title: 'Sua semana em blocos',
    body: 'Em Rotina, crie blocos com horário, duração e dias. Veja em Agenda, Semana ou Quadro e toque no ✓ quando fizer (no Quadro, dá para arrastar até Feito). Feche todas as tarefas do dia para ganhar o XP da rotina.',
  },
  {
    icon: BellRing,
    tone: 'lilas',
    title: 'Avisos na hora certa',
    body: 'Cada bloco avisa no início, um pouco antes ou no fim. A aba Avisos junta tudo, com os avisos fixos de treino e refeições. Dá para concluir pela própria notificação.',
  },
  {
    icon: Dumbbell,
    tone: 'treino',
    title: 'Treino de hoje',
    body: 'Em Treino, toque em Começar: a sessão vem do seu plano. Troque o treino, crie o seu ou escolha exercícios na Biblioteca.',
  },
  {
    icon: UtensilsCrossed,
    tone: 'alimentacao',
    title: 'Alimentação sem complicação',
    body: 'Escolha suas preferências, siga o plano do dia e registre cada refeição com um toque. Toque num alimento para trocar ou ajustar a porção.',
  },
  {
    icon: Gift,
    tone: 'dourada',
    title: 'Colheita, metas e presentes',
    body: 'Todo dia tem uma colheita no Início, que renova à meia-noite. Cumpra as metas do dia para abrir presentes com bordas de perfil. As missões se completam sozinhas.',
  },
  {
    icon: Flame,
    tone: 'treino',
    title: 'Sequência de semanas',
    body: 'A semana conta quando você fica ativo na quantidade de dias da sua meta (3 por padrão, ajustável nas Configurações). Uma Folga protege uma semana difícil, e a semana rende selo bronze, prata ou ouro.',
  },
  {
    icon: ShoppingBag,
    tone: 'dourada',
    broto: 'wink',
    title: 'Escolha seu pet',
    body: 'Toque nas suas Folhas, no alto da tela, para abrir a Loja. Lá você escolhe quem te acompanha no app: alguns pets saem com Folhas, outros com Folhas douradas ou conquistas.',
  },
  {
    icon: UserRound,
    tone: 'lilas',
    broto: 'party',
    title: 'Seu perfil e amigos',
    body: 'No Perfil ficam sua evolução e suas conquistas. Adicione amigos pela #tag, mande convites e vejam quem tem mais dias ativos na semana.',
  },
];

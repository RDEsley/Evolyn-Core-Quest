import { Dumbbell, Flame, Leaf, ListChecks, ScrollText, Sprout, UtensilsCrossed } from 'lucide-react';
import type { TutorialSlide } from './TutorialOverlay';

export const ONBOARDING_TUTORIAL_SLIDES: readonly TutorialSlide[] = [
  {
    icon: Flame,
    title: 'Seu dia no Evolyn',
    body: 'Na Home, acompanhe seu progresso e o próximo passo. Uma ação válida de treino, atividade, alimentação ou hidratação garante seu Dia Ativo.',
  },
  {
    icon: Dumbbell,
    title: 'Treine no seu ritmo',
    body: 'Hoje traz sua sessão recomendada. Em Treinos, crie e salve suas próprias filas. Use a Biblioteca para escolher exercícios e ajustar a sessão.',
  },
  {
    icon: ListChecks,
    title: 'Atividades e Notas Rápidas',
    body: 'Organize atividades por dia e horário. A primeira conclusão do dia dá 20 pontos por atividade e 5 por Nota Rápida. Com 100 pontos, abra o Presente Diário.',
  },
  {
    icon: ScrollText,
    title: 'Missões e recompensas',
    body: 'Abra a aba Missões em Atividades para acompanhar os objetivos e coletar suas recompensas. A Home leva você até lá quando houver algo pronto.',
  },
  {
    icon: Sprout,
    title: 'Sua árvore MyPlant',
    body: 'Segure para regar, use o rastelo nas Folhas e toque nos presentes. Os dias de cuidado avançam a jornada; os dias de vida mostram a idade da árvore.',
  },
  {
    icon: UtensilsCrossed,
    title: 'Alimentação sem complicação',
    body: 'Escolha suas preferências e acompanhe o Plano do dia. Registrar usa 1× por padrão; toque nos alimentos para editar porções, trocar ou remover itens.',
  },
  {
    icon: Leaf,
    title: 'XP, pontos e seu jeito',
    body: 'XP se acumula e aumenta seu nível. Pontos são a Meta de Atividade, separados do XP. Nas Configurações, escolha seu pacote de sons e ajuste os volumes.',
  },
];

import { Dumbbell, Flame, Sparkles, Timer, Trophy } from 'lucide-react';
import { LevelXpSection } from '@/components/gamification/LevelXpSection';
import { StatTile } from '@/components/ui/StatTile';
import { formatTrainingDuration } from '@/lib/utils';
import {
  MAX_ACCOUNT_LEVEL,
  xpProgressFromTotal,
  type DashboardStats,
} from '@/types';

interface Props {
  stats: DashboardStats;
}

export function ProfileProgressPanel({ stats }: Props) {

  const { level, xpInLevel, xpToNext, isMaxLevel } = xpProgressFromTotal(stats.nivel_xp);
  const xpParaLevelUp = Math.max(0, xpToNext - xpInLevel);
  const unlockedAchievements = stats.conquistas.filter((c) => c.desbloqueada).length;
  const achievementsPct =
    stats.conquistas.length > 0
      ? Math.round((unlockedAchievements / stats.conquistas.length) * 100)
      : 0;

  return (
    <div className="game-profile-progress flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          tone="treino"
          icon={<Dumbbell className="text-emerald-600" size={20} />}
          title="Exercícios"
          value={String(stats.total_exercicios)}
          hint="Total concluído na conta"
        />
        <StatTile
          tone="xp"
          icon={<Timer className="text-sky-600" size={20} />}
          title="Tempo"
          value={formatTrainingDuration(stats.total_segundos ?? stats.total_minutos * 60)}
          hint="Só sessões de treino"
        />
        <StatTile
          tone="streak"
          icon={<Flame className="text-orange-500" size={20} />}
          title="Streak Evolyn"
          value={stats.streak_atual}
          hint={`Recorde: ${stats.streak_maior} dias`}
        />
        <StatTile
          tone="rotina"
          icon={<Timer className="text-emerald-700" size={20} />}
          title="Dias ativos"
          value={String(stats.dias_ativos_30 ?? '—')}
          hint="Últimos 30 dias"
        />
        <StatTile
          tone="conquista"
          icon={
            <Trophy className="text-amber-600" size={20} fill="currentColor" fillOpacity={0.18} />
          }
          title="Conquistas"
          value={`${unlockedAchievements}/${stats.conquistas.length}`}
          hint={
            unlockedAchievements > 0
              ? `${achievementsPct}% da jornada conquistada`
              : 'Sua jornada de herói começa agora'
          }
        />
        <StatTile
          tone="xp-deep"
          icon={<Sparkles className="text-cyan-600" size={20} />}
          title="Nível"
          value={String(level)}
          hint={isMaxLevel ? `Nível ${MAX_ACCOUNT_LEVEL} · Máximo` : `${xpInLevel}/${xpToNext} XP para o próximo`}
        />
      </div>

      <LevelXpSection
        stats={stats}
        level={level}
        xpInLevel={xpInLevel}
        xpToNext={xpToNext}
        xpParaLevelUp={xpParaLevelUp}
        showRulesLink
      />

    </div>
  );
}

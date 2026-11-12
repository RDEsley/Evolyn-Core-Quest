import {
  ArrowDownCircle,
  Activity,
  MoveHorizontal,
  Anchor,
  Zap,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import {
  ABDOMINAL_TRAINING_FOCUS_LABELS,
  ABDOMINAL_TRAINING_FOCUS_ORDER,
  type AbdominalTrainingFocus,
} from '@shared/abdominal-training-catalog';
import { usePageEntranceReady } from '@/hooks/usePageEntranceReady';

interface Props {
  muscles: Record<AbdominalTrainingFocus, number>;
}

const MUSCLE_ICONS: Record<AbdominalTrainingFocus, LucideIcon> = {
  flexao: Activity,
  lower_emphasis: ArrowDownCircle,
  obliquos: MoveHorizontal,
  estabilizacao: Anchor,
  dynamic_core: Zap,
};

export function MuscleBarChart({ muscles }: Props) {
  const pageReady = usePageEntranceReady();
  const total = Object.values(muscles).reduce((sum, count) => sum + count, 0);
  const maxMuscle = Math.max(...Object.values(muscles), 1);
  const entries = ABDOMINAL_TRAINING_FOCUS_ORDER.map((muscle) => ({
    muscle,
    count: muscles[muscle],
  }));
  const mostTrained = entries.reduce(
    (best, item) => (item.count > best.count ? item : best),
    entries[0],
  );
  const leastTrained = entries
    .filter((item) => item.count > 0)
    .reduce((best, item) => (item.count < best.count ? item : best), mostTrained);

  if (total === 0) {
    return (
      <div className="muscle-bars__empty" role="status">
        <Activity size={17} aria-hidden />
        <p>
          Seu mapa começa no próximo treino
        </p>
      </div>
    );
  }

  return (
    <div className="muscle-bars">
      {mostTrained.count > 0 && (
        <div className="muscle-bars__chips">
          <span className="ev-chip" data-tone="brand">
            <TrendingUp size={12} aria-hidden />
            {ABDOMINAL_TRAINING_FOCUS_LABELS[mostTrained.muscle]}
          </span>
          {leastTrained && leastTrained.muscle !== mostTrained.muscle && (
            <span className="ev-chip" data-tone="dourada">
              <TrendingDown size={12} aria-hidden />
              {ABDOMINAL_TRAINING_FOCUS_LABELS[leastTrained.muscle]}
            </span>
          )}
        </div>
      )}

      <div className="muscle-bars__list">
        {ABDOMINAL_TRAINING_FOCUS_ORDER.map((muscle) => {
          const count = muscles[muscle];
          const pct = (count / maxMuscle) * 100;
          const isMost = muscle === mostTrained.muscle && count > 0;
          const isLeast =
            muscle === leastTrained?.muscle && count > 0 && muscle !== mostTrained.muscle;
          const Icon = MUSCLE_ICONS[muscle];
          return (
            <div key={muscle} className={`muscle-bars__row${isMost ? ' is-most' : isLeast ? ' is-least' : ''}`}>
              <span className="muscle-bars__icon">
                <Icon size={14} aria-hidden />
              </span>
              <div className="muscle-bars__body">
                <div className="muscle-bars__label">
                  <span>
                    {ABDOMINAL_TRAINING_FOCUS_LABELS[muscle]}
                  </span>
                  <b>{count}x</b>
                </div>
                <div className="muscle-bars__track">
                  <div
                    className="muscle-bars__fill"
                    style={{ width: pageReady ? `${pct}%` : '0%' }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

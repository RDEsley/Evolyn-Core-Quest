import type { DayNutritionSummary, NutritionGoal } from '@shared/nutrition';

type DayPayload = DayNutritionSummary & {
  suggestions?: Array<{ kind: string; message: string; hint?: string }>;
};

const GOAL_LABEL: Partial<Record<NutritionGoal, string>> = {
  lose: 'Déficit leve',
  maintain: 'Manutenção',
  gain: 'Superávit leve',
  track: 'Acompanhamento',
};

function MacroTile({
  label,
  tone,
  value,
  target,
  showTarget,
}: {
  label: string;
  tone: 'protein' | 'carbs' | 'fat';
  value: number;
  target: number | null | undefined;
  showTarget: boolean;
}) {
  const pct =
    showTarget && target != null && target > 0
      ? Math.min(100, Math.round((value / target) * 100))
      : null;
  return (
    <div className={`nutrition-macro-tile is-${tone}`}>
      <strong>
        {label}
        {showTarget && target != null
          ? `: ${Math.round(value)}/${Math.round(target)} g`
          : `: ${Math.round(value)} g`}
      </strong>
      <small>{showTarget && target != null ? `${pct ?? 0}% da meta` : 'hoje'}</small>
      {pct != null && (
        <div className="nutrition-bar nutrition-bar--sm" aria-hidden>
          <i style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export function NutritionDaySummary({
  day,
  animateTotals = false,
  goal,
}: {
  day: DayPayload | null;
  animateTotals?: boolean;
  goal?: NutritionGoal | null;
}) {
  const totals = day?.totals;
  const targets = day?.targets;
  const hasTargets =
    targets != null &&
    targets.target_mode !== 'none' &&
    (targets.calorie_target != null ||
      targets.protein_target_g != null ||
      targets.carbs_target_g != null ||
      targets.fat_target_g != null);

  const calories = Math.round(totals?.calories ?? 0);
  const calorieTarget = targets?.calorie_target;
  const remaining =
    hasTargets && calorieTarget != null ? Math.round(calorieTarget - calories) : null;
  const caloriePct =
    hasTargets && calorieTarget != null && calorieTarget > 0
      ? Math.min(100, Math.round((calories / calorieTarget) * 100))
      : null;

  const hint =
    remaining == null
      ? 'Acompanhe o que você registrou hoje.'
      : remaining > 0
        ? `Faltam ~${remaining} kcal para sua referência de hoje.`
        : remaining < 0
          ? `Você passou ~${Math.abs(remaining)} kcal da referência de hoje.`
          : 'Você chegou na referência de kcal de hoje.';

  return (
    <section
      className={`nutrition-summary${animateTotals ? ' nutrition-summary--pulse' : ''}`}
      aria-label="Resumo do dia"
    >
      <div className="nutrition-summary__ambient" aria-hidden />
      <div className="nutrition-summary__calories">
        <div className="nutrition-summary__head">
          <strong className="nutrition-summary__kcal">{calories}</strong>
          {hasTargets && (
            <span className="nutrition-status-chip is-ref">
              {GOAL_LABEL[goal ?? 'maintain'] ??
                (targets?.target_mode === 'estimated' ? 'Estimada' : 'Manual')}
            </span>
          )}
        </div>
        <span>
          {hasTargets && calorieTarget != null
            ? `de ${Math.round(calorieTarget)} kcal · ${caloriePct ?? 0}%`
            : 'kcal hoje'}
        </span>
        {caloriePct != null && (
          <div className="nutrition-bar" aria-hidden>
            <i style={{ width: `${caloriePct}%` }} />
          </div>
        )}
        <p className="nutrition-summary__hint">{hint}</p>
      </div>
      <div className="nutrition-macros">
        <MacroTile
          label="Proteína"
          tone="protein"
          value={totals?.protein_g ?? 0}
          target={targets?.protein_target_g}
          showTarget={hasTargets}
        />
        <MacroTile
          label="Carbo"
          tone="carbs"
          value={totals?.carbs_g ?? 0}
          target={targets?.carbs_target_g}
          showTarget={hasTargets}
        />
        <MacroTile
          label="Gorduras"
          tone="fat"
          value={totals?.fat_g ?? 0}
          target={targets?.fat_target_g}
          showTarget={hasTargets}
        />
      </div>
    </section>
  );
}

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
  value: number | null;
  target: number | null | undefined;
  showTarget: boolean;
}) {
  const pct =
    value != null && showTarget && target != null && target > 0
      ? Math.min(100, Math.round((value / target) * 100))
      : null;
  const shownValue = value == null ? '—' : Math.round(value);
  return (
    <div className={`nutrition-macro-tile is-${tone}`}>
      <strong>
        {label}
        {showTarget && target != null
          ? `: ${shownValue}/${Math.round(target)} g`
          : `: ${shownValue} g`}
      </strong>
      <small>
        {value == null ? 'sem registro' : showTarget && target != null ? `${pct ?? 0}% da meta` : 'hoje'}
      </small>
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
  const hasLogs = (day?.log_count ?? 0) > 0;
  const targets = day?.targets;
  const hasTargets =
    targets != null &&
    targets.target_mode !== 'none' &&
    (targets.calorie_target != null ||
      targets.protein_target_g != null ||
      targets.carbs_target_g != null ||
      targets.fat_target_g != null);

  const calories = hasLogs ? Math.round(totals?.calories ?? 0) : null;
  const calorieTarget = targets?.calorie_target;
  const remaining =
    hasLogs && hasTargets && calorieTarget != null && calories != null
      ? Math.round(calorieTarget - calories)
      : null;
  const caloriePct =
    calories != null && hasLogs && hasTargets && calorieTarget != null && calorieTarget > 0
      ? Math.min(100, Math.round((calories / calorieTarget) * 100))
      : null;

  const hint =
    !hasLogs
      ? 'Ainda não há refeições registradas hoje.'
      : remaining == null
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
          <strong className="nutrition-summary__kcal">{calories ?? '—'}</strong>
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
            : hasLogs ? 'kcal hoje' : 'kcal · sem registro'}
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
          value={hasLogs ? totals?.protein_g ?? 0 : null}
          target={targets?.protein_target_g}
          showTarget={hasTargets}
        />
        <MacroTile
          label="Carbo"
          tone="carbs"
          value={hasLogs ? totals?.carbs_g ?? 0 : null}
          target={targets?.carbs_target_g}
          showTarget={hasTargets}
        />
        <MacroTile
          label="Gorduras"
          tone="fat"
          value={hasLogs ? totals?.fat_g ?? 0 : null}
          target={targets?.fat_target_g}
          showTarget={hasTargets}
        />
      </div>
    </section>
  );
}

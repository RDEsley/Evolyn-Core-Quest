import type { NutritionGoal, NutritionTargetMode } from './types.js';
import type { SexoBiologico } from '../types/index.js';

export interface EstimateTargetsInput {
  goal: NutritionGoal;
  sexo?: SexoBiologico | null;
  idade?: number | null;
  peso_kg?: number | null;
  altura_cm?: number | null;
  /** Fator de atividade (1.2–1.9). Default sedentário leve se ausente. */
  activity_factor?: number | null;
}

export interface EstimatedTargets {
  target_mode: Extract<NutritionTargetMode, 'estimated'>;
  calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  activity_factor: number;
  bmr: number;
  tdee: number;
  missing: string[];
}

/** Mifflin–St Jeor + ajustes conservadores. Wellness — não é prescrição clínica. */
export function estimateNutritionTargets(input: EstimateTargetsInput): EstimatedTargets | null {
  const missing: string[] = [];
  if (input.peso_kg == null || !Number.isFinite(input.peso_kg) || input.peso_kg < 30) {
    missing.push('peso');
  }
  if (input.altura_cm == null || !Number.isFinite(input.altura_cm) || input.altura_cm < 120) {
    missing.push('altura');
  }
  // The estimator is intentionally adult-only. Younger users must choose a
  // manual target with guidance appropriate to their context.
  if (input.idade == null || !Number.isFinite(input.idade) || input.idade < 18) {
    missing.push('idade');
  }
  if (!input.sexo) missing.push('sexo');
  if (missing.length > 0 || input.goal === 'track') return null;

  const peso = Number(input.peso_kg);
  const altura = Number(input.altura_cm);
  const idade = Number(input.idade);
  const sexo = input.sexo!;
  const activity =
    input.activity_factor && input.activity_factor >= 1.2 && input.activity_factor <= 1.9
      ? input.activity_factor
      : 1.375;

  const bmr =
    sexo === 'masculino'
      ? 10 * peso + 6.25 * altura - 5 * idade + 5
      : 10 * peso + 6.25 * altura - 5 * idade - 161;
  const tdee = bmr * activity;

  let calories = tdee;
  if (input.goal === 'lose') calories = tdee - 300;
  if (input.goal === 'gain') calories = tdee + 250;
  // Conservador: não abaixo de ~22 kcal/kg nem acima de ~40 kcal/kg.
  const minCal = Math.max(1400, Math.round(peso * 22));
  const maxCal = Math.round(peso * 40);
  const desiredCalories = Math.round(calories / 10) * 10;
  // A conflicting envelope is unavailable, not a reason to silently clamp a
  // maintain/gain/lose target to an unrelated value.
  if (maxCal < minCal || desiredCalories < minCal || desiredCalories > maxCal) return null;
  calories = desiredCalories;

  const protein = Math.round(peso * (input.goal === 'gain' ? 1.8 : 1.6));
  const fat = Math.round((calories * 0.28) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  return {
    target_mode: 'estimated',
    calorie_target: calories,
    protein_target_g: protein,
    carbs_target_g: carbs,
    fat_target_g: fat,
    activity_factor: activity,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    missing: [],
  };
}

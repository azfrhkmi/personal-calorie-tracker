export type SexOption = "male" | "female" | "unspecified";
export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";
export type FitnessObjective = "lose" | "maintain" | "gain";

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export interface ProfileCalculationInput {
  age: number;
  sex: SexOption;
  heightCm: number;
  currentWeightKg: number;
  activityLevel: ActivityLevel;
  objective: FitnessObjective;
}

export interface ProfileTargetsResult {
  bmr: number;
  tdee: number;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  deficitNote?: string;
}

/**
 * Calculates BMR using the Mifflin-St Jeor equation.
 * When sex is omitted ("unspecified"), uses the neutral midpoint constant (-78).
 */
export function calculateBmr(
  age: number,
  sex: SexOption,
  heightCm: number,
  weightKg: number
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === "male") return Math.round(base + 5);
  if (sex === "female") return Math.round(base - 161);
  return Math.round(base - 78);
}

/**
 * Calculates TDEE, safe calorie target (never prescribing extreme deficits),
 * and balanced macronutrient targets in grams.
 */
export function calculateProfileTargets(
  input: ProfileCalculationInput
): ProfileTargetsResult {
  const bmr = calculateBmr(
    input.age,
    input.sex,
    input.heightCm,
    input.currentWeightKg
  );
  const multiplier = ACTIVITY_MULTIPLIERS[input.activityLevel] ?? 1.55;
  const tdee = Math.round(bmr * multiplier);

  // Enforce evidence-based safe minimum floors (never prescribe extreme deficits)
  const safeMinimum =
    input.sex === "male" ? 1500 : input.sex === "female" ? 1200 : 1350;

  let calorieTarget = tdee;
  let deficitNote: string | undefined;

  if (input.objective === "lose") {
    const rawTarget = tdee - 450;
    calorieTarget = Math.max(safeMinimum, Math.round(rawTarget));
    if (rawTarget < safeMinimum) {
      deficitNote = `Target clamped to a safe minimum of ${safeMinimum} kcal/day to avoid an extreme calorie deficit.`;
    }
  } else if (input.objective === "gain") {
    calorieTarget = Math.round(tdee + 300);
  }

  // Protein: 1.6 - 1.8 g/kg, capped at 35% of daily calories
  const proteinPerKg =
    input.objective === "lose"
      ? 1.8
      : input.objective === "gain"
        ? 1.7
        : 1.6;
  const maxProteinG = Math.round((calorieTarget * 0.35) / 4);
  const proteinTargetG = Math.min(
    maxProteinG,
    Math.max(45, Math.round(input.currentWeightKg * proteinPerKg))
  );

  // Fat: ~27% of calories (minimum 35g for hormonal health)
  const fatTargetG = Math.max(35, Math.round((calorieTarget * 0.27) / 9));

  // Carbs: remaining calories (minimum 50g)
  const remainingKcal = Math.max(
    200,
    calorieTarget - proteinTargetG * 4 - fatTargetG * 9
  );
  const carbsTargetG = Math.max(50, Math.round(remainingKcal / 4));

  return {
    bmr,
    tdee,
    calorieTarget,
    proteinTargetG,
    carbsTargetG,
    fatTargetG,
    deficitNote,
  };
}

export interface Per100gMacros {
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export interface PortionNutrients {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Exact formula required by spec:
 * Nutrient amount = Nutrient per 100g * Portion weight / 100
 */
export function calculateNutrientsForPortion(
  food: Per100gMacros,
  portionG: number
): PortionNutrients {
  const safePortion = Math.max(0, portionG);
  return {
    calories: Math.round((food.caloriesPer100g * safePortion) / 100),
    proteinG: round1((food.proteinPer100g * safePortion) / 100),
    carbsG: round1((food.carbsPer100g * safePortion) / 100),
    fatG: round1((food.fatPer100g * safePortion) / 100),
  };
}

const EXERCISE_MET: Record<string, number> = {
  walking: 3.5,
  running: 9.0,
  cycling: 7.5,
  push_ups: 6.0,
  squats: 5.5,
  skipping: 10.0,
  dumbbell: 5.0,
  custom: 4.5,
};

/**
 * Estimates exercise calorie expenditure using standard MET values.
 * Results are explicitly treated as estimates.
 */
export function estimateExerciseCalories(params: {
  category: string;
  durationMin: number;
  sets?: number | null;
  reps?: number | null;
  weightKg?: number;
}): number {
  const met = EXERCISE_MET[params.category] ?? 4.5;
  const weight = params.weightKg && params.weightKg > 0 ? params.weightKg : 70;
  let effectiveMinutes = params.durationMin;

  // If user logs sets & reps without duration, estimate ~1.5 min active/rest per set
  if (effectiveMinutes <= 0 && params.sets && params.sets > 0) {
    effectiveMinutes = Math.max(2, params.sets * 1.5);
  }

  if (effectiveMinutes <= 0) return 0;
  return Math.round((met * 3.5 * weight * effectiveMinutes) / 200);
}

export function getLocalDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getLocalTimeStr(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateStr(dt);
}

export function getDateRangeList(endDateStr: string, days: number): string[] {
  const list: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    list.push(addDaysToDateStr(endDateStr, -i));
  }
  return list;
}

export function kgToLb(kg: number): number {
  return round1(kg * 2.20462262);
}

export function lbToKg(lb: number): number {
  return round1(lb / 2.20462262);
}

import { z } from "zod";
import {
  calculateNutrientsForPortion,
  calculateProfileTargets,
  estimateExerciseCalories,
  getDateRangeList,
  getLocalDateStr,
  round1,
} from "./calculations";
import { BUILTIN_FOODS, type NutritionFoodItem } from "./nutrition-catalog";
import {
  buildDeterministicLocalInsights,
  escapeCsvCell,
  type DailyReportBreakdown,
  type WeeklyReportPayload,
} from "./reports";
import type { AggregatedWeeklyStats } from "./ai/types";

export const LOCAL_STORAGE_KEY = "caloriepulse_local_store_v1";

export type MealCategory = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS";

export interface LocalProfile {
  name: string;
  age: number;
  sex: "male" | "female" | "unspecified";
  heightCm: number;
  currentWeightKg: number;
  startingWeightKg: number;
  targetWeightKg: number;
  activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active";
  objective: "lose" | "maintain" | "gain";
  bmr: number;
  tdee: number;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  macroOverride: boolean;
}

export interface LocalMealItem {
  id: string;
  foodId: string | null;
  foodName: string;
  portionG: number;
  quantityLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: string;
  isAiEstimate: boolean;
  confidence?: number | null;
  cookingMethod?: string | null;
  ingredients?: string[];
}

export interface LocalMeal {
  id: string;
  dateStr: string;
  category: MealCategory;
  timeStr: string;
  notes?: string | null;
  aiUsed: boolean;
  aiProvider?: "GEMINI" | "OLLAMA" | "MANUAL" | null;
  items: LocalMealItem[];
  createdAt: string;
}

export interface LocalSavedMeal {
  id: string;
  name: string;
  category: MealCategory;
  items: Omit<LocalMealItem, "id">[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  useCount: number;
}

export interface LocalWeightEntry {
  id: string;
  dateStr: string;
  weightKg: number;
  note?: string | null;
  createdAt: string;
}

export interface LocalBodyMeasurement {
  id: string;
  dateStr: string;
  waistCm?: number | null;
  chestCm?: number | null;
  hipsCm?: number | null;
  armsCm?: number | null;
  thighsCm?: number | null;
  note?: string | null;
}

export interface LocalExerciseEntry {
  id: string;
  dateStr: string;
  timeStr: string;
  category: string;
  name: string;
  durationMin: number;
  sets?: number | null;
  reps?: number | null;
  distanceKm?: number | null;
  estimatedCalories: number;
  isEstimate: boolean;
  notes?: string | null;
}

export interface LocalWaterEntry {
  id: string;
  dateStr: string;
  timeStr: string;
  amountMl: number;
  note?: string | null;
}

export interface LocalPreferences {
  language: "en" | "ms";
  theme: "dark" | "light" | "system";
  waterTargetMl: number;
  weightUnit: "kg" | "lb";
  subtractExerciseCalories: boolean;
  activeProvider: "GEMINI" | "OLLAMA" | "MANUAL";
  geminiModel: string;
  ollamaEndpoint: string;
  ollamaModel: string;
}

export interface LocalAITelemetry {
  quotaExhausted: boolean;
  quotaExhaustedAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastErrorCode: string | null;
  localRequestsToday: number;
  localRequestsDate: string | null;
  localRequestsTotal: number;
}

export interface CalorieTrackerStore {
  version: number;
  profile: LocalProfile | null;
  meals: LocalMeal[];
  customFoods: NutritionFoodItem[];
  savedMeals: LocalSavedMeal[];
  weights: LocalWeightEntry[];
  measurements: LocalBodyMeasurement[];
  exercises: LocalExerciseEntry[];
  waterEntries: LocalWaterEntry[];
  preferences: LocalPreferences;
  aiTelemetry: LocalAITelemetry;
}

const mealCategoryEnum = z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACKS"]);

const localMealItemSchema = z.object({
  id: z.string().min(1),
  foodId: z.string().nullable().optional().default(null),
  foodName: z.string().min(1).max(150),
  portionG: z.number().min(0.1).max(5000),
  quantityLabel: z.string().max(80).default("100g"),
  calories: z.number().min(0).max(10000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1000),
  fatG: z.number().min(0).max(1000),
  source: z.string().max(150).default("Manual Entry"),
  isAiEstimate: z.boolean().default(false),
  confidence: z.number().min(0).max(1).nullable().optional(),
  cookingMethod: z.string().max(120).nullable().optional(),
  ingredients: z.array(z.string().max(80)).optional(),
});

const localMealSchema = z.object({
  id: z.string().min(1),
  dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: mealCategoryEnum,
  timeStr: z.string().regex(/^\d{2}:\d{2}$/),
  notes: z.string().max(500).nullable().optional(),
  aiUsed: z.boolean().default(false),
  aiProvider: z.enum(["GEMINI", "OLLAMA", "MANUAL"]).nullable().optional(),
  items: z.array(localMealItemSchema),
  createdAt: z.string().default(() => new Date().toISOString()),
});

const nutritionFoodItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  localName: z.string().max(120).nullable().optional(),
  category: z.string().min(1).max(60),
  servingName: z.string().min(1).max(80),
  servingSizeG: z.number().min(1).max(5000),
  caloriesPer100g: z.number().min(0).max(1200),
  proteinPer100g: z.number().min(0).max(100),
  carbsPer100g: z.number().min(0).max(100),
  fatPer100g: z.number().min(0).max(100),
  fiberPer100g: z.number().min(0).max(100).default(0),
  barcode: z.string().max(64).nullable().optional(),
  source: z.string().max(150),
  isVerified: z.boolean().default(false),
  isCustom: z.boolean().default(true),
  notes: z.string().max(500).nullable().optional(),
});

const localProfileSchema = z.object({
  name: z.string().min(1).max(80),
  age: z.number().int().min(13).max(110),
  sex: z.enum(["male", "female", "unspecified"]),
  heightCm: z.number().min(90).max(250),
  currentWeightKg: z.number().min(25).max(350),
  startingWeightKg: z.number().min(25).max(350),
  targetWeightKg: z.number().min(25).max(350),
  activityLevel: z.enum([
    "sedentary",
    "light",
    "moderate",
    "active",
    "very_active",
  ]),
  objective: z.enum(["lose", "maintain", "gain"]),
  bmr: z.number().int().min(500).max(6000),
  tdee: z.number().int().min(600).max(8000),
  calorieTarget: z.number().int().min(1000).max(8000),
  proteinTargetG: z.number().int().min(20).max(500),
  carbsTargetG: z.number().int().min(20).max(900),
  fatTargetG: z.number().int().min(15).max(400),
  macroOverride: z.boolean().default(false),
});

export const storeBackupSchema = z.object({
  version: z.number().default(1),
  profile: localProfileSchema.nullable().default(null),
  meals: z.array(localMealSchema).default([]),
  customFoods: z.array(nutritionFoodItemSchema).default([]),
  savedMeals: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(120),
        category: mealCategoryEnum,
        items: z.array(localMealItemSchema.omit({ id: true })),
        totalCalories: z.number(),
        totalProteinG: z.number(),
        totalCarbsG: z.number(),
        totalFatG: z.number(),
        useCount: z.number().int().default(0),
      })
    )
    .default([]),
  weights: z
    .array(
      z.object({
        id: z.string().min(1),
        dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        weightKg: z.number().min(20).max(400),
        note: z.string().max(300).nullable().optional(),
        createdAt: z.string().default(() => new Date().toISOString()),
      })
    )
    .default([]),
  measurements: z
    .array(
      z.object({
        id: z.string().min(1),
        dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        waistCm: z.number().nullable().optional(),
        chestCm: z.number().nullable().optional(),
        hipsCm: z.number().nullable().optional(),
        armsCm: z.number().nullable().optional(),
        thighsCm: z.number().nullable().optional(),
        note: z.string().max(300).nullable().optional(),
      })
    )
    .default([]),
  exercises: z
    .array(
      z.object({
        id: z.string().min(1),
        dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        timeStr: z.string().regex(/^\d{2}:\d{2}$/),
        category: z.string(),
        name: z.string(),
        durationMin: z.number().int().min(0),
        sets: z.number().int().nullable().optional(),
        reps: z.number().int().nullable().optional(),
        distanceKm: z.number().nullable().optional(),
        estimatedCalories: z.number().min(0),
        isEstimate: z.boolean().default(true),
        notes: z.string().nullable().optional(),
      })
    )
    .default([]),
  waterEntries: z
    .array(
      z.object({
        id: z.string().min(1),
        dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        timeStr: z.string().regex(/^\d{2}:\d{2}$/),
        amountMl: z.number().int().min(10).max(5000),
        note: z.string().nullable().optional(),
      })
    )
    .default([]),
  preferences: z
    .object({
      language: z.enum(["en", "ms"]).default("en"),
      theme: z.enum(["dark", "light", "system"]).default("dark"),
      waterTargetMl: z.number().int().min(500).max(10000).default(2500),
      weightUnit: z.enum(["kg", "lb"]).default("kg"),
      subtractExerciseCalories: z.boolean().default(false),
      activeProvider: z.enum(["GEMINI", "OLLAMA", "MANUAL"]).default("GEMINI"),
      geminiModel: z.string().default("gemini-3.8-flash"),
      ollamaEndpoint: z.string().default("http://127.0.0.1:11434"),
      ollamaModel: z.string().default("llava"),
    })
    .default({
      language: "en",
      theme: "dark",
      waterTargetMl: 2500,
      weightUnit: "kg",
      subtractExerciseCalories: false,
      activeProvider: "GEMINI",
      geminiModel: "gemini-3.8-flash",
      ollamaEndpoint: "http://127.0.0.1:11434",
      ollamaModel: "llava",
    }),
  aiTelemetry: z
    .object({
      quotaExhausted: z.boolean().default(false),
      quotaExhaustedAt: z.string().nullable().default(null),
      lastSuccessAt: z.string().nullable().default(null),
      lastError: z.string().nullable().default(null),
      lastErrorCode: z.string().nullable().default(null),
      localRequestsToday: z.number().int().default(0),
      localRequestsDate: z.string().nullable().default(null),
      localRequestsTotal: z.number().int().default(0),
    })
    .default({
      quotaExhausted: false,
      quotaExhaustedAt: null,
      lastSuccessAt: null,
      lastError: null,
      lastErrorCode: null,
      localRequestsToday: 0,
      localRequestsDate: null,
      localRequestsTotal: 0,
    }),
});

export function makeLocalId(prefix = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyStore(): CalorieTrackerStore {
  return {
    version: 1,
    profile: null,
    meals: [],
    customFoods: [],
    savedMeals: [],
    weights: [],
    measurements: [],
    exercises: [],
    waterEntries: [],
    preferences: {
      language: "en",
      theme: "dark",
      waterTargetMl: 2500,
      weightUnit: "kg",
      subtractExerciseCalories: false,
      activeProvider: "GEMINI",
      geminiModel: "gemini-3.8-flash",
      ollamaEndpoint: "http://127.0.0.1:11434",
      ollamaModel: "llava",
    },
    aiTelemetry: {
      quotaExhausted: false,
      quotaExhaustedAt: null,
      lastSuccessAt: null,
      lastError: null,
      lastErrorCode: null,
      localRequestsToday: 0,
      localRequestsDate: null,
      localRequestsTotal: 0,
    },
  };
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadStoreFromBackend(
  backend?: StorageBackend | null
): CalorieTrackerStore {
  const target =
    backend ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target) return createEmptyStore();
  try {
    const raw = target.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsedJson = JSON.parse(raw);
    const validated = storeBackupSchema.safeParse(parsedJson);
    if (!validated.success) return createEmptyStore();
    return validated.data;
  } catch {
    return createEmptyStore();
  }
}

export function saveStoreToBackend(
  store: CalorieTrackerStore,
  backend?: StorageBackend | null
): void {
  const target =
    backend ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.error("Failed to persist to localStorage:", err);
  }
}

export function getAllCatalogFoods(
  store: CalorieTrackerStore
): NutritionFoodItem[] {
  return [...store.customFoods, ...BUILTIN_FOODS];
}

export function upsertProfileInStore(
  store: CalorieTrackerStore,
  input: {
    name: string;
    age: number;
    sex: "male" | "female" | "unspecified";
    heightCm: number;
    currentWeightKg: number;
    targetWeightKg: number;
    activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active";
    objective: "lose" | "maintain" | "gain";
    macroOverride?: boolean;
    calorieTarget?: number;
    proteinTargetG?: number;
    carbsTargetG?: number;
    fatTargetG?: number;
  }
): CalorieTrackerStore {
  const calc = calculateProfileTargets({
    age: input.age,
    sex: input.sex,
    heightCm: input.heightCm,
    currentWeightKg: input.currentWeightKg,
    activityLevel: input.activityLevel,
    objective: input.objective,
  });

  const useOverride = Boolean(
    input.macroOverride &&
      input.calorieTarget &&
      input.proteinTargetG &&
      input.carbsTargetG &&
      input.fatTargetG
  );

  const profile: LocalProfile = {
    name: input.name,
    age: input.age,
    sex: input.sex,
    heightCm: input.heightCm,
    currentWeightKg: input.currentWeightKg,
    startingWeightKg: store.profile?.startingWeightKg ?? input.currentWeightKg,
    targetWeightKg: input.targetWeightKg,
    activityLevel: input.activityLevel,
    objective: input.objective,
    bmr: calc.bmr,
    tdee: calc.tdee,
    calorieTarget: useOverride ? input.calorieTarget! : calc.calorieTarget,
    proteinTargetG: useOverride ? input.proteinTargetG! : calc.proteinTargetG,
    carbsTargetG: useOverride ? input.carbsTargetG! : calc.carbsTargetG,
    fatTargetG: useOverride ? input.fatTargetG! : calc.fatTargetG,
    macroOverride: useOverride,
  };

  const weights =
    store.weights.length === 0
      ? [
          {
            id: makeLocalId("w"),
            dateStr: getLocalDateStr(),
            weightKg: input.currentWeightKg,
            note: "Initial profile weight",
            createdAt: new Date().toISOString(),
          },
        ]
      : store.weights;

  return { ...store, profile, weights };
}

export function addMealToStore(
  store: CalorieTrackerStore,
  input: {
    dateStr: string;
    category: MealCategory;
    timeStr: string;
    notes?: string | null;
    aiUsed?: boolean;
    aiProvider?: "GEMINI" | "OLLAMA" | "MANUAL" | null;
    items: Array<Omit<LocalMealItem, "id"> & { id?: string }>;
  }
): CalorieTrackerStore {
  const newMeal: LocalMeal = {
    id: makeLocalId("meal"),
    dateStr: input.dateStr,
    category: input.category,
    timeStr: input.timeStr,
    notes: input.notes ?? null,
    aiUsed: Boolean(input.aiUsed),
    aiProvider: input.aiProvider ?? "MANUAL",
    createdAt: new Date().toISOString(),
    items: input.items.map((item) => ({
      ...item,
      id: item.id || makeLocalId("item"),
      portionG: round1(item.portionG),
      quantityLabel: item.quantityLabel || `${round1(item.portionG)}g`,
      calories: Math.round(item.calories),
      proteinG: round1(item.proteinG),
      carbsG: round1(item.carbsG),
      fatG: round1(item.fatG),
    })),
  };

  return {
    ...store,
    meals: [...store.meals, newMeal],
  };
}

export function updateMealItemInStore(
  store: CalorieTrackerStore,
  mealId: string,
  itemId: string,
  patch: {
    foodName?: string;
    portionG?: number;
    calories?: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
    category?: MealCategory;
  }
): CalorieTrackerStore {
  const allFoods = getAllCatalogFoods(store);
  const sourceMeal = store.meals.find((m) => m.id === mealId);
  if (!sourceMeal) return store;
  const existing = sourceMeal.items.find((i) => i.id === itemId);
  if (!existing) return store;

  const nextPortion = patch.portionG ?? existing.portionG;
  let nextCalories = patch.calories ?? existing.calories;
  let nextProtein = patch.proteinG ?? existing.proteinG;
  let nextCarbs = patch.carbsG ?? existing.carbsG;
  let nextFat = patch.fatG ?? existing.fatG;

  if (
    patch.portionG !== undefined &&
    patch.calories === undefined &&
    patch.proteinG === undefined &&
    patch.carbsG === undefined &&
    patch.fatG === undefined
  ) {
    const refFood = existing.foodId
      ? allFoods.find((f) => f.id === existing.foodId)
      : null;
    if (refFood) {
      const calc = calculateNutrientsForPortion(refFood, nextPortion);
      nextCalories = calc.calories;
      nextProtein = calc.proteinG;
      nextCarbs = calc.carbsG;
      nextFat = calc.fatG;
    } else if (existing.portionG > 0) {
      const ratio = nextPortion / existing.portionG;
      nextCalories = Math.round(existing.calories * ratio);
      nextProtein = round1(existing.proteinG * ratio);
      nextCarbs = round1(existing.carbsG * ratio);
      nextFat = round1(existing.fatG * ratio);
    }
  }

  const updatedItem: LocalMealItem = {
    ...existing,
    foodName: patch.foodName ?? existing.foodName,
    portionG: round1(nextPortion),
    quantityLabel:
      patch.portionG !== undefined
        ? `${round1(nextPortion)}g`
        : existing.quantityLabel,
    calories: Math.round(nextCalories),
    proteinG: round1(nextProtein),
    carbsG: round1(nextCarbs),
    fatG: round1(nextFat),
  };

  if (patch.category && patch.category !== sourceMeal.category) {
    // Move item to a meal with the new category on the same date
    const mealsWithoutItem = store.meals
      .map((m) =>
        m.id === mealId
          ? { ...m, items: m.items.filter((i) => i.id !== itemId) }
          : m
      )
      .filter((m) => m.items.length > 0);

    const movedMeal: LocalMeal = {
      id: makeLocalId("meal"),
      dateStr: sourceMeal.dateStr,
      category: patch.category,
      timeStr: sourceMeal.timeStr,
      aiUsed: sourceMeal.aiUsed,
      aiProvider: sourceMeal.aiProvider,
      createdAt: new Date().toISOString(),
      items: [updatedItem],
    };
    return { ...store, meals: [...mealsWithoutItem, movedMeal] };
  }

  return {
    ...store,
    meals: store.meals.map((m) =>
      m.id === mealId
        ? {
            ...m,
            items: m.items.map((i) => (i.id === itemId ? updatedItem : i)),
          }
        : m
    ),
  };
}

export function deleteMealItemFromStore(
  store: CalorieTrackerStore,
  mealId: string,
  itemId: string
): CalorieTrackerStore {
  return {
    ...store,
    meals: store.meals
      .map((m) =>
        m.id === mealId
          ? { ...m, items: m.items.filter((i) => i.id !== itemId) }
          : m
      )
      .filter((m) => m.items.length > 0),
  };
}

export function clearDayMealsInStore(
  store: CalorieTrackerStore,
  dateStr: string
): CalorieTrackerStore {
  return {
    ...store,
    meals: store.meals.filter((m) => m.dateStr !== dateStr),
  };
}

export function clearAllHistoryInStore(
  store: CalorieTrackerStore
): CalorieTrackerStore {
  return {
    ...store,
    meals: [],
    weights: [],
    measurements: [],
    exercises: [],
    waterEntries: [],
  };
}

export function addExerciseToStore(
  store: CalorieTrackerStore,
  input: {
    dateStr: string;
    timeStr: string;
    category: string;
    name: string;
    durationMin: number;
    sets?: number | null;
    reps?: number | null;
    distanceKm?: number | null;
    estimatedCalories?: number;
    notes?: string | null;
  }
): CalorieTrackerStore {
  const estimatedCalories =
    input.estimatedCalories !== undefined
      ? Math.round(input.estimatedCalories)
      : estimateExerciseCalories({
          category: input.category,
          durationMin: input.durationMin,
          sets: input.sets,
          reps: input.reps,
          weightKg: store.profile?.currentWeightKg,
        });

  return {
    ...store,
    exercises: [
      ...store.exercises,
      {
        id: makeLocalId("ex"),
        dateStr: input.dateStr,
        timeStr: input.timeStr,
        category: input.category,
        name: input.name,
        durationMin: input.durationMin,
        sets: input.sets ?? null,
        reps: input.reps ?? null,
        distanceKm: input.distanceKm ?? null,
        estimatedCalories,
        isEstimate: true,
        notes: input.notes ?? null,
      },
    ],
  };
}

export function getDashboardSummaryForDate(
  store: CalorieTrackerStore,
  dateStr: string
) {
  const meals = store.meals
    .filter((m) => m.dateStr === dateStr)
    .sort((a, b) => a.timeStr.localeCompare(b.timeStr));

  const waterEntries = store.waterEntries
    .filter((w) => w.dateStr === dateStr)
    .sort((a, b) => b.timeStr.localeCompare(a.timeStr));

  const exerciseEntries = store.exercises
    .filter((e) => e.dateStr === dateStr)
    .sort((a, b) => b.timeStr.localeCompare(a.timeStr));

  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const meal of meals) {
    for (const item of meal.items) {
      calories += item.calories;
      proteinG += item.proteinG;
      carbsG += item.carbsG;
      fatG += item.fatG;
    }
  }

  const waterMl = waterEntries.reduce((acc, w) => acc + w.amountMl, 0);
  const exerciseCalories = Math.round(
    exerciseEntries.reduce((acc, e) => acc + e.estimatedCalories, 0)
  );
  const exerciseMinutes = exerciseEntries.reduce(
    (acc, e) => acc + e.durationMin,
    0
  );

  const weekDates = getDateRangeList(dateStr, 7);
  const weeklyMap = new Map<string, number>();
  for (const d of weekDates) weeklyMap.set(d, 0);
  for (const m of store.meals) {
    if (weeklyMap.has(m.dateStr)) {
      const sum = m.items.reduce((acc, i) => acc + i.calories, 0);
      weeklyMap.set(m.dateStr, (weeklyMap.get(m.dateStr) ?? 0) + sum);
    }
  }
  const weeklyCalories = weekDates.map((d) => ({
    dateStr: d,
    label: d.slice(5),
    calories: Math.round(weeklyMap.get(d) ?? 0),
  }));

  const sortedWeights = [...store.weights].sort((a, b) =>
    a.dateStr.localeCompare(b.dateStr)
  );
  const weightOnOrBefore = [...sortedWeights]
    .reverse()
    .find((w) => w.dateStr <= dateStr);
  const latestAny = sortedWeights[sortedWeights.length - 1];

  const baseTargetCalories = store.profile?.calorieTarget ?? null;
  const effectiveTargetCalories =
    baseTargetCalories !== null && store.preferences.subtractExerciseCalories
      ? baseTargetCalories + exerciseCalories
      : baseTargetCalories;

  return {
    dateStr,
    meals,
    waterEntries,
    exerciseEntries,
    totals: {
      calories: Math.round(calories),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
      waterMl,
      exerciseCalories,
      exerciseMinutes,
      baseTargetCalories,
      effectiveTargetCalories,
    },
    currentWeight:
      weightOnOrBefore?.weightKg ??
      latestAny?.weightKg ??
      store.profile?.currentWeightKg ??
      null,
    weeklyCalories,
  };
}

export function computeWeeklyReportFromStore(
  store: CalorieTrackerStore,
  endDateStr: string
): WeeklyReportPayload {
  const dates = getDateRangeList(endDateStr, 7);
  const startDateStr = dates[0];

  const byDate = new Map<string, DailyReportBreakdown>();
  for (const d of dates) {
    byDate.set(d, {
      dateStr: d,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      waterMl: 0,
      exerciseCalories: 0,
      exerciseMinutes: 0,
      mealCount: 0,
    });
  }

  const foodFreq = new Map<string, number>();
  for (const meal of store.meals) {
    const day = byDate.get(meal.dateStr);
    if (!day) continue;
    day.mealCount += 1;
    for (const item of meal.items) {
      day.calories += item.calories;
      day.proteinG += item.proteinG;
      day.carbsG += item.carbsG;
      day.fatG += item.fatG;
      const key = item.foodName.trim();
      foodFreq.set(key, (foodFreq.get(key) ?? 0) + 1);
    }
  }

  for (const ex of store.exercises) {
    const day = byDate.get(ex.dateStr);
    if (!day) continue;
    day.exerciseCalories += ex.estimatedCalories;
    day.exerciseMinutes += ex.durationMin;
  }

  for (const w of store.waterEntries) {
    const day = byDate.get(w.dateStr);
    if (!day) continue;
    day.waterMl += w.amountMl;
  }

  const dailyBreakdown = dates.map((d) => {
    const row = byDate.get(d)!;
    return {
      ...row,
      calories: Math.round(row.calories),
      proteinG: round1(row.proteinG),
      carbsG: round1(row.carbsG),
      fatG: round1(row.fatG),
      exerciseCalories: Math.round(row.exerciseCalories),
    };
  });

  const loggedDays = dailyBreakdown.filter((d) => d.mealCount > 0);
  const daysLogged = loggedDays.length;
  const target = store.profile?.calorieTarget ?? null;

  const avgDailyCalories =
    daysLogged > 0
      ? Math.round(
          loggedDays.reduce((acc, d) => acc + d.calories, 0) / daysLogged
        )
      : 0;
  const avgDailyProteinG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.proteinG, 0) / daysLogged)
      : 0;
  const avgDailyCarbsG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.carbsG, 0) / daysLogged)
      : 0;
  const avgDailyFatG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.fatG, 0) / daysLogged)
      : 0;

  let daysOnOrBelowTarget = 0;
  let daysAboveTarget = 0;
  if (target) {
    for (const d of loggedDays) {
      if (d.calories <= target) daysOnOrBelowTarget++;
      else daysAboveTarget++;
    }
  }

  const topFoods = Array.from(foodFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  const windowWeights = store.weights
    .filter((w) => w.dateStr >= startDateStr && w.dateStr <= endDateStr)
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const windowExercises = store.exercises.filter(
    (e) => e.dateStr >= startDateStr && e.dateStr <= endDateStr
  );
  const waterDays = dailyBreakdown.filter((d) => d.waterMl > 0);
  const avgWaterMl =
    waterDays.length > 0
      ? Math.round(
          waterDays.reduce((acc, d) => acc + d.waterMl, 0) / waterDays.length
        )
      : 0;

  const stats: AggregatedWeeklyStats = {
    periodStart: startDateStr,
    periodEnd: endDateStr,
    daysLogged,
    dailyCalorieTarget: target,
    avgDailyCalories,
    avgDailyProteinG,
    avgDailyCarbsG,
    avgDailyFatG,
    daysOnOrBelowTarget,
    daysAboveTarget,
    topFoods,
    weightStartKg: windowWeights.length > 0 ? windowWeights[0].weightKg : null,
    weightEndKg:
      windowWeights.length > 0
        ? windowWeights[windowWeights.length - 1].weightKg
        : null,
    exerciseSessions: windowExercises.length,
    totalExerciseMinutes: windowExercises.reduce(
      (acc, e) => acc + e.durationMin,
      0
    ),
    avgWaterMl,
  };

  return {
    stats,
    dailyBreakdown,
    localInsights: buildDeterministicLocalInsights(
      stats,
      store.profile?.proteinTargetG ?? null
    ),
  };
}

export function exportStoreToJsonString(store: CalorieTrackerStore): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "CaloriePulse (Database-Free Edition)",
      ...store,
    },
    null,
    2
  );
}

export function importStoreFromJsonString(rawJson: string): CalorieTrackerStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid JSON backup file.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Backup file must contain a JSON object.");
  }

  // Strip any unexpected/sensitive keys such as API keys before schema parse
  const sanitized = { ...(parsed as Record<string, unknown>) };
  delete sanitized.GEMINI_API_KEY;
  delete sanitized.apiKey;

  const validated = storeBackupSchema.safeParse(sanitized);
  if (!validated.success) {
    const issue = validated.error.issues[0];
    throw new Error(
      `Invalid backup format${issue ? `: ${issue.path.join(".")} — ${issue.message}` : "."}`
    );
  }
  return validated.data;
}

export function exportMealsToCsvString(store: CalorieTrackerStore): string {
  const rows: string[][] = [
    [
      "Date",
      "Time",
      "Meal Category",
      "Food Name",
      "Portion (g)",
      "Calories (kcal)",
      "Protein (g)",
      "Carbs (g)",
      "Fat (g)",
      "Source",
      "AI Estimate",
    ],
  ];

  const sortedMeals = [...store.meals].sort((a, b) =>
    `${b.dateStr} ${b.timeStr}`.localeCompare(`${a.dateStr} ${a.timeStr}`)
  );

  for (const m of sortedMeals) {
    for (const item of m.items) {
      rows.push([
        m.dateStr,
        m.timeStr,
        m.category,
        item.foodName,
        String(item.portionG),
        String(item.calories),
        String(item.proteinG),
        String(item.carbsG),
        String(item.fatG),
        item.source,
        item.isAiEstimate ? "Yes" : "No",
      ]);
    }
  }

  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

export function exportWeightsToCsvString(store: CalorieTrackerStore): string {
  const rows: string[][] = [["Date", "Weight (kg)", "Note"]];
  const sorted = [...store.weights].sort((a, b) =>
    b.dateStr.localeCompare(a.dateStr)
  );
  for (const w of sorted) {
    rows.push([w.dateStr, String(w.weightKg), w.note || ""]);
  }
  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

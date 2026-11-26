import { z } from "zod";

export const dateStrSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format");

export const timeStrSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Expected HH:mm time format");

export const mealCategorySchema = z.enum([
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "SNACKS",
]);

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80).default("Personal Profile"),
  age: z.coerce.number().int().min(13).max(110),
  sex: z.enum(["male", "female", "unspecified"]).default("unspecified"),
  heightCm: z.coerce.number().min(90).max(250),
  currentWeightKg: z.coerce.number().min(25).max(350),
  startingWeightKg: z.coerce.number().min(25).max(350).optional(),
  targetWeightKg: z.coerce.number().min(25).max(350),
  activityLevel: z.enum([
    "sedentary",
    "light",
    "moderate",
    "active",
    "very_active",
  ]),
  objective: z.enum(["lose", "maintain", "gain"]),
  calorieTarget: z.coerce.number().int().min(1000).max(8000).optional(),
  proteinTargetG: z.coerce.number().int().min(20).max(500).optional(),
  carbsTargetG: z.coerce.number().int().min(20).max(900).optional(),
  fatTargetG: z.coerce.number().int().min(15).max(400).optional(),
  macroOverride: z.boolean().optional(),
});

export const foodSchema = z.object({
  name: z.string().trim().min(1).max(120),
  localName: z.string().trim().max(120).optional().nullable(),
  category: z.string().trim().min(1).max(60).default("Custom"),
  servingName: z.string().trim().min(1).max(80).default("1 serving"),
  servingSizeG: z.coerce.number().min(1).max(5000).default(100),
  caloriesPer100g: z.coerce.number().min(0).max(1200),
  proteinPer100g: z.coerce.number().min(0).max(100),
  carbsPer100g: z.coerce.number().min(0).max(100),
  fatPer100g: z.coerce.number().min(0).max(100),
  fiberPer100g: z.coerce.number().min(0).max(100).default(0),
  barcode: z.string().trim().max(64).optional().nullable(),
  source: z
    .string()
    .trim()
    .max(120)
    .default("User Custom Entry"),
  isVerified: z.boolean().default(false),
  isCustom: z.boolean().default(true),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const mealItemInputSchema = z.object({
  foodId: z.string().optional().nullable(),
  foodName: z.string().trim().min(1).max(150),
  portionG: z.coerce.number().min(1).max(5000),
  quantityLabel: z.string().trim().max(80).optional().nullable(),
  calories: z.coerce.number().min(0).max(10000),
  proteinG: z.coerce.number().min(0).max(1000),
  carbsG: z.coerce.number().min(0).max(1000),
  fatG: z.coerce.number().min(0).max(1000),
  source: z.string().trim().max(120).default("Manual Entry"),
  isAiEstimate: z.boolean().default(false),
  confidence: z.number().min(0).max(1).optional().nullable(),
  cookingMethod: z.string().trim().max(120).optional().nullable(),
  ingredients: z.array(z.string().trim().max(80)).optional(),
});

export const mealCreateSchema = z.object({
  dateStr: dateStrSchema,
  category: mealCategorySchema,
  timeStr: timeStrSchema,
  notes: z.string().trim().max(500).optional().nullable(),
  imagePath: z.string().trim().max(255).optional().nullable(),
  aiUsed: z.boolean().default(false),
  aiProvider: z.enum(["GEMINI", "OLLAMA", "MANUAL"]).optional().nullable(),
  items: z.array(mealItemInputSchema).min(1, "At least one food item is required"),
});

export const mealItemUpdateSchema = z.object({
  foodName: z.string().trim().min(1).max(150).optional(),
  portionG: z.coerce.number().min(1).max(5000).optional(),
  quantityLabel: z.string().trim().max(80).optional().nullable(),
  calories: z.coerce.number().min(0).max(10000).optional(),
  proteinG: z.coerce.number().min(0).max(1000).optional(),
  carbsG: z.coerce.number().min(0).max(1000).optional(),
  fatG: z.coerce.number().min(0).max(1000).optional(),
  category: mealCategorySchema.optional(),
});

export const weightEntrySchema = z.object({
  dateStr: dateStrSchema,
  weightKg: z.coerce.number().min(20).max(400),
  note: z.string().trim().max(300).optional().nullable(),
});

export const bodyMeasurementSchema = z.object({
  dateStr: dateStrSchema,
  waistCm: z.coerce.number().min(20).max(300).optional().nullable(),
  chestCm: z.coerce.number().min(20).max(300).optional().nullable(),
  hipsCm: z.coerce.number().min(20).max(300).optional().nullable(),
  armsCm: z.coerce.number().min(10).max(150).optional().nullable(),
  thighsCm: z.coerce.number().min(15).max(200).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
});

export const exerciseEntrySchema = z.object({
  dateStr: dateStrSchema,
  timeStr: timeStrSchema,
  category: z.enum([
    "walking",
    "running",
    "cycling",
    "push_ups",
    "squats",
    "skipping",
    "dumbbell",
    "custom",
  ]),
  name: z.string().trim().min(1).max(120),
  durationMin: z.coerce.number().int().min(0).max(1440).default(0),
  sets: z.coerce.number().int().min(0).max(200).optional().nullable(),
  reps: z.coerce.number().int().min(0).max(2000).optional().nullable(),
  distanceKm: z.coerce.number().min(0).max(500).optional().nullable(),
  estimatedCalories: z.coerce.number().min(0).max(10000).optional(),
  isEstimate: z.boolean().default(true),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const waterEntrySchema = z.object({
  dateStr: dateStrSchema,
  timeStr: timeStrSchema,
  amountMl: z.coerce.number().int().min(10).max(5000),
  note: z.string().trim().max(200).optional().nullable(),
});

export const savedMealSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: mealCategorySchema.default("LUNCH"),
  items: z.array(mealItemInputSchema).min(1),
});

export const aiFoodItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  local_name: z.string().trim().max(160).optional(),
  estimated_weight_g: z.number().min(1).max(3000),
  portion_description: z.string().trim().max(180).optional(),
  possible_ingredients: z.array(z.string().trim().max(100)).optional(),
  cooking_method: z.string().trim().max(100).optional(),
  confidence: z.number().min(0).max(1),
  uncertainty: z.string().trim().max(400).optional(),
  fallback_calories_per_100g: z.number().min(0).max(1000).optional(),
  fallback_protein_per_100g: z.number().min(0).max(100).optional(),
  fallback_carbs_per_100g: z.number().min(0).max(100).optional(),
  fallback_fat_per_100g: z.number().min(0).max(100).optional(),
});

export const aiFoodRecognitionSchema = z.object({
  foods: z.array(aiFoodItemSchema).min(1).max(20),
  notes: z
    .string()
    .trim()
    .max(600)
    .default("Portion estimates are visual approximations."),
});

export const aiWeeklyInsightSchema = z.object({
  weekly_summary: z.string().trim().min(1).max(1000),
  positive_observations: z.array(z.string().trim().max(300)).min(1).max(6),
  areas_for_improvement: z.array(z.string().trim().max(300)).min(1).max(6),
  practical_suggestions: z.array(z.string().trim().max(300)).min(1).max(6),
});

export const aiSettingsUpdateSchema = z.object({
  activeProvider: z.enum(["GEMINI", "OLLAMA", "MANUAL"]).optional(),
  geminiModel: z.string().trim().min(1).max(100).optional(),
  ollamaEndpoint: z
    .string()
    .trim()
    .url("Must be a valid local URL like http://127.0.0.1:11434")
    .optional(),
  ollamaModel: z.string().trim().min(1).max(100).optional(),
  resetQuotaFlag: z.boolean().optional(),
});

export const appSettingsUpdateSchema = z.object({
  language: z.enum(["en", "ms"]).optional(),
  theme: z.enum(["dark", "light", "system"]).optional(),
  waterTargetMl: z.coerce.number().int().min(500).max(10000).optional(),
  weightUnit: z.enum(["kg", "lb"]).optional(),
  subtractExerciseCalories: z.boolean().optional(),
  pinEnabled: z.boolean().optional(),
  newPin: z.string().regex(/^\d{4,8}$/, "PIN must be 4 to 8 digits").optional(),
});

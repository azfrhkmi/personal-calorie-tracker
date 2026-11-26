import { describe, expect, it } from "vitest";
import {
  calculateBmr,
  calculateNutrientsForPortion,
  calculateProfileTargets,
  estimateExerciseCalories,
  kgToLb,
  lbToKg,
} from "../lib/calculations";
import { resolveScannedFoodsAgainstCatalog } from "../lib/food-matcher";
import { INITIAL_FOODS } from "../lib/seed-data";
import {
  createPinSessionToken,
  hashPin,
  isValidSafeFilename,
  sanitizeErrorMessage,
  verifyPin,
  verifyPinSessionToken,
} from "../lib/security";
import type { Food } from "../generated/prisma/client";

describe("Nutrition & Fitness Calculations", () => {
  it("computes Mifflin-St Jeor BMR accurately for male, female, and unspecified", () => {
    expect(calculateBmr(30, "male", 175, 70)).toBe(1649);
    expect(calculateBmr(30, "female", 165, 60)).toBe(1320);
    expect(calculateBmr(30, "unspecified", 170, 65)).toBe(1485);
  });

  it("never prescribes extreme calorie deficits on lose weight objective", () => {
    const res = calculateProfileTargets({
      age: 40,
      sex: "female",
      heightCm: 152,
      currentWeightKg: 48,
      activityLevel: "sedentary",
      objective: "lose",
    });
    expect(res.calorieTarget).toBeGreaterThanOrEqual(1200);
    expect(res.deficitNote).toContain("safe minimum");
  });

  it("calculates exact portion nutrients via Per100g * PortionG / 100", () => {
    const result = calculateNutrientsForPortion(
      {
        caloriesPer100g: 170,
        proteinPer100g: 4.5,
        carbsPer100g: 23.0,
        fatPer100g: 6.8,
      },
      180
    );
    expect(result.calories).toBe(306);
    expect(result.proteinG).toBe(8.1);
    expect(result.carbsG).toBe(41.4);
    expect(result.fatG).toBe(12.2);
  });

  it("estimates exercise calories from duration or sets", () => {
    const walk = estimateExerciseCalories({
      category: "walking",
      durationMin: 30,
      weightKg: 70,
    });
    expect(walk).toBeGreaterThan(100);

    const pushups = estimateExerciseCalories({
      category: "push_ups",
      durationMin: 0,
      sets: 4,
      reps: 15,
      weightKg: 70,
    });
    expect(pushups).toBeGreaterThan(0);
  });

  it("converts kg and lb cleanly", () => {
    const lb = kgToLb(70);
    expect(lb).toBeCloseTo(154.3, 1);
    expect(lbToKg(lb)).toBeCloseTo(70, 0);
  });
});

describe("Food Catalog Matching & AI Estimate Labeling", () => {
  const catalog: Food[] = INITIAL_FOODS.map((f, i) => ({
    id: i + 1,
    name: f.name,
    localName: f.localName ?? null,
    category: f.category,
    servingName: f.servingName,
    servingSizeG: f.servingSizeG,
    caloriesPer100g: f.caloriesPer100g,
    proteinPer100g: f.proteinPer100g,
    carbsPer100g: f.carbsPer100g,
    fatPer100g: f.fatPer100g,
    fiberPer100g: f.fiberPer100g,
    barcode: null,
    source: f.source,
    isVerified: f.isVerified,
    isCustom: f.isCustom,
    notes: f.notes ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));

  it("matches known local foods and uses local DB macros instead of AI fallback", () => {
    const resolved = resolveScannedFoodsAgainstCatalog(
      [
        {
          name: "Nasi Lemak",
          estimated_weight_g: 180,
          confidence: 0.85,
          fallback_calories_per_100g: 999,
        },
        {
          name: "Boiled Egg",
          estimated_weight_g: 50,
          confidence: 0.95,
        },
        {
          name: "Exotic Mystery Fruit Salad",
          estimated_weight_g: 100,
          confidence: 0.55,
          fallback_calories_per_100g: 80,
          fallback_protein_per_100g: 1,
          fallback_carbs_per_100g: 19,
          fallback_fat_per_100g: 0.5,
        },
      ],
      catalog
    );

    expect(resolved[0].isAiEstimate).toBe(false);
    expect(resolved[0].matchedFoodName).toBe("Nasi Lemak");
    expect(resolved[0].calories).toBe(306); // 170 * 180 / 100, NOT 999!

    expect(resolved[1].isAiEstimate).toBe(false);
    expect(resolved[1].matchedFoodName).toBe("Boiled Egg");

    expect(resolved[2].isAiEstimate).toBe(true);
    expect(resolved[2].foodId).toBeNull();
    expect(resolved[2].source).toContain("AI Visual Estimate");
  });
});

describe("Security Helpers", () => {
  it("hashes and verifies single-user PINs and session tokens", () => {
    const hashed = hashPin("2468");
    expect(verifyPin("2468", hashed)).toBe(true);
    expect(verifyPin("0000", hashed)).toBe(false);

    const token = createPinSessionToken(hashed);
    expect(verifyPinSessionToken(token, hashed)).toBe(true);
    expect(verifyPinSessionToken("bad.token", hashed)).toBe(false);
  });

  it("sanitizes API keys from error messages and prevents path traversal", () => {
    const leaked = new Error("Failed with AIzaSyDummySecretKey123456789012345");
    expect(sanitizeErrorMessage(leaked)).not.toContain("AIzaSy");
    expect(sanitizeErrorMessage(leaked)).toContain("[REDACTED_API_KEY]");

    expect(isValidSafeFilename("meal_123_abc.jpg")).toBe(true);
    expect(isValidSafeFilename("../../.env.local")).toBe(false);
  });
});

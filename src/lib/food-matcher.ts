import type { Food } from "@/generated/prisma/client";
import { calculateNutrientsForPortion, round1 } from "./calculations";
import type { AIFoodItem } from "./ai/types";

export interface EnrichedScannedFood {
  tempId: string;
  foodId: number | null;
  name: string;
  matchedFoodName: string | null;
  portionG: number;
  quantityLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  source: string;
  isAiEstimate: boolean;
  isVerified: boolean;
  confidence: number;
  cookingMethod?: string;
  possibleIngredients: string[];
  uncertainty?: string;
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findBestFoodMatch(
  query: string,
  localName: string | undefined,
  foods: Food[]
): Food | null {
  const candidates = [query, localName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(normalizeName);

  if (candidates.length === 0) return null;

  // 1. Exact match on name or localName
  for (const cand of candidates) {
    const exact = foods.find(
      (f) =>
        normalizeName(f.name) === cand ||
        (f.localName && normalizeName(f.localName) === cand)
    );
    if (exact) return exact;
  }

  // 2. Substring / token overlap scoring
  let bestFood: Food | null = null;
  let bestScore = 0;

  for (const food of foods) {
    const fNames = [food.name, food.localName || ""]
      .map(normalizeName)
      .filter(Boolean);

    for (const cand of candidates) {
      const candTokens = cand.split(" ").filter((t) => t.length > 2);
      for (const fName of fNames) {
        if (fName.includes(cand) || cand.includes(fName)) {
          const score = 0.85;
          if (score > bestScore) {
            bestScore = score;
            bestFood = food;
          }
        } else if (candTokens.length > 0) {
          const fTokens = new Set(fName.split(" ").filter((t) => t.length > 2));
          let matches = 0;
          for (const t of candTokens) {
            if (fTokens.has(t)) matches++;
          }
          const score = matches / Math.max(candTokens.length, fTokens.size, 1);
          if (score >= 0.5 && score > bestScore) {
            bestScore = score;
            bestFood = food;
          }
        }
      }
    }
  }

  return bestFood;
}

/**
 * Maps AI-detected items against the local SQLite nutrition catalog.
 * Whenever a local food matches, nutritional values are computed strictly from
 * the local database using: Nutrient = Per100g * PortionG / 100.
 * Unmatched items display an AI estimate clearly labeled as an AI estimate.
 */
export function resolveScannedFoodsAgainstCatalog(
  aiFoods: AIFoodItem[],
  foods: Food[]
): EnrichedScannedFood[] {
  return aiFoods.map((item, idx) => {
    const match = findBestFoodMatch(item.name, item.local_name, foods);
    const portionG = Math.max(1, Math.round(item.estimated_weight_g));

    if (match) {
      const calc = calculateNutrientsForPortion(match, portionG);
      return {
        tempId: `scan-${idx}-${Date.now()}`,
        foodId: match.id,
        name: item.name,
        matchedFoodName: match.name,
        portionG,
        quantityLabel:
          item.portion_description || `${portionG}g (${match.servingName})`,
        calories: calc.calories,
        proteinG: calc.proteinG,
        carbsG: calc.carbsG,
        fatG: calc.fatG,
        caloriesPer100g: match.caloriesPer100g,
        proteinPer100g: match.proteinPer100g,
        carbsPer100g: match.carbsPer100g,
        fatPer100g: match.fatPer100g,
        source: match.source,
        isAiEstimate: false,
        isVerified: match.isVerified,
        confidence: item.confidence,
        cookingMethod: item.cooking_method,
        possibleIngredients: item.possible_ingredients ?? [],
        uncertainty: item.uncertainty,
      };
    }

    // No match in local SQLite catalog -> mark explicitly as AI Estimate
    const cal100 = item.fallback_calories_per_100g ?? 160;
    const prot100 = item.fallback_protein_per_100g ?? 7;
    const carb100 = item.fallback_carbs_per_100g ?? 18;
    const fat100 = item.fallback_fat_per_100g ?? 6;
    const calc = calculateNutrientsForPortion(
      {
        caloriesPer100g: cal100,
        proteinPer100g: prot100,
        carbsPer100g: carb100,
        fatPer100g: fat100,
      },
      portionG
    );

    return {
      tempId: `scan-${idx}-${Date.now()}`,
      foodId: null,
      name: item.name,
      matchedFoodName: null,
      portionG,
      quantityLabel: item.portion_description || `${portionG}g (estimated)`,
      calories: calc.calories,
      proteinG: calc.proteinG,
      carbsG: calc.carbsG,
      fatG: calc.fatG,
      caloriesPer100g: round1(cal100),
      proteinPer100g: round1(prot100),
      carbsPer100g: round1(carb100),
      fatPer100g: round1(fat100),
      source: "AI Visual Estimate (Not in Local DB)",
      isAiEstimate: true,
      isVerified: false,
      confidence: item.confidence,
      cookingMethod: item.cooking_method,
      possibleIngredients: item.possible_ingredients ?? [],
      uncertainty:
        item.uncertainty ||
        "No matching item found in local database; review and adjust values.",
    };
  });
}

import { INITIAL_FOODS } from "./seed-data";

export interface NutritionFoodItem {
  id: string;
  name: string;
  localName?: string | null;
  category: string;
  servingName: string;
  servingSizeG: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  barcode?: string | null;
  source: string;
  isVerified: boolean;
  isCustom: boolean;
  notes?: string | null;
}

export const BUILTIN_FOODS: NutritionFoodItem[] = INITIAL_FOODS.map(
  (item, idx) => ({
    id: `builtin-${idx + 1}`,
    name: item.name,
    localName: item.localName ?? null,
    category: item.category,
    servingName: item.servingName,
    servingSizeG: item.servingSizeG,
    caloriesPer100g: item.caloriesPer100g,
    proteinPer100g: item.proteinPer100g,
    carbsPer100g: item.carbsPer100g,
    fatPer100g: item.fatPer100g,
    fiberPer100g: item.fiberPer100g,
    barcode: null,
    source: item.source,
    isVerified: item.isVerified,
    isCustom: false,
    notes: item.notes ?? null,
  })
);

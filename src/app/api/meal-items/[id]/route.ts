import { NextResponse } from "next/server";
import { calculateNutrientsForPortion, round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { deleteUploadedImage } from "@/lib/security";
import { mealItemUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return jsonError("Invalid meal item ID", 400);
    }

    const parsed = await parseJsonBody(request, mealItemUpdateSchema);
    if (!parsed.ok) return parsed.response;
    const input = parsed.data;

    const existing = await prisma.mealItem.findUnique({
      where: { id: itemId },
      include: { food: true, meal: true },
    });
    if (!existing) return jsonError("Meal item not found", 404);

    // Move item to a different meal category on the same date if requested
    let targetMealId = existing.mealId;
    if (input.category && input.category !== existing.meal.category) {
      const siblingMeal = await prisma.meal.create({
        data: {
          dateStr: existing.meal.dateStr,
          category: input.category,
          timeStr: existing.meal.timeStr,
          aiUsed: existing.meal.aiUsed,
          aiProvider: existing.meal.aiProvider,
        },
      });
      targetMealId = siblingMeal.id;
    }

    let nextCalories = input.calories ?? existing.calories;
    let nextProtein = input.proteinG ?? existing.proteinG;
    let nextCarbs = input.carbsG ?? existing.carbsG;
    let nextFat = input.fatG ?? existing.fatG;
    const nextPortion = input.portionG ?? existing.portionG;

    // If portionG changed and user didn't supply explicit macro overrides, recalculate proportionally
    if (
      input.portionG !== undefined &&
      input.calories === undefined &&
      input.proteinG === undefined &&
      input.carbsG === undefined &&
      input.fatG === undefined
    ) {
      if (existing.food) {
        const calc = calculateNutrientsForPortion(existing.food, nextPortion);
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

    const updated = await prisma.mealItem.update({
      where: { id: itemId },
      data: {
        mealId: targetMealId,
        foodName: input.foodName ?? existing.foodName,
        portionG: round1(nextPortion),
        quantityLabel:
          input.quantityLabel !== undefined
            ? input.quantityLabel
            : input.portionG !== undefined
              ? `${round1(nextPortion)}g`
              : existing.quantityLabel,
        calories: Math.round(nextCalories),
        proteinG: round1(nextProtein),
        carbsG: round1(nextCarbs),
        fatG: round1(nextFat),
      },
    });

    // Clean up old meal if item was moved out and left it empty
    if (targetMealId !== existing.mealId) {
      const remaining = await prisma.mealItem.count({
        where: { mealId: existing.mealId },
      });
      if (remaining === 0) {
        await prisma.meal.delete({ where: { id: existing.mealId } });
      }
    }

    return NextResponse.json({ item: updated });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return jsonError("Invalid meal item ID", 400);
    }

    const existing = await prisma.mealItem.findUnique({
      where: { id: itemId },
      include: { meal: true },
    });
    if (!existing) return jsonError("Meal item not found", 404);

    await prisma.mealItem.delete({ where: { id: itemId } });

    const remaining = await prisma.mealItem.count({
      where: { mealId: existing.mealId },
    });
    if (remaining === 0) {
      if (existing.meal.imagePath) {
        await deleteUploadedImage(existing.meal.imagePath);
      }
      await prisma.meal.delete({ where: { id: existing.mealId } });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

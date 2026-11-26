import { NextResponse } from "next/server";
import { z } from "zod";
import { getLocalDateStr, getLocalTimeStr, round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import {
  dateStrSchema,
  mealCategorySchema,
  mealItemInputSchema,
  timeStrSchema,
} from "@/lib/validation";

const quickLogSchema = z.object({
  dateStr: dateStrSchema.default(getLocalDateStr()),
  timeStr: timeStrSchema.default(getLocalTimeStr()),
  category: mealCategorySchema.optional(),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const savedId = Number(id);
    if (!Number.isInteger(savedId) || savedId <= 0) {
      return jsonError("Invalid saved meal ID", 400);
    }

    const parsed = await parseJsonBody(request, quickLogSchema);
    if (!parsed.ok) return parsed.response;

    const saved = await prisma.savedMeal.findUnique({ where: { id: savedId } });
    if (!saved) return jsonError("Saved meal not found", 404);

    const parsedItems = z
      .array(mealItemInputSchema)
      .safeParse(JSON.parse(saved.itemsJson));
    if (!parsedItems.success) {
      return jsonError("Saved meal items data is invalid", 500);
    }

    const meal = await prisma.meal.create({
      data: {
        dateStr: parsed.data.dateStr,
        timeStr: parsed.data.timeStr,
        category: parsed.data.category || saved.category,
        notes: `Logged from saved meal: ${saved.name}`,
        aiUsed: false,
        aiProvider: "MANUAL",
        items: {
          create: parsedItems.data.map((item) => ({
            foodId: item.foodId || null,
            foodName: item.foodName,
            portionG: round1(item.portionG),
            quantityLabel: item.quantityLabel || `${round1(item.portionG)}g`,
            calories: Math.round(item.calories),
            proteinG: round1(item.proteinG),
            carbsG: round1(item.carbsG),
            fatG: round1(item.fatG),
            source: item.source,
            isAiEstimate: item.isAiEstimate,
          })),
        },
      },
      include: { items: true },
    });

    await prisma.savedMeal.update({
      where: { id: savedId },
      data: { useCount: { increment: 1 } },
    });

    return NextResponse.json({ meal }, { status: 201 });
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
    const savedId = Number(id);
    if (!Number.isInteger(savedId) || savedId <= 0) {
      return jsonError("Invalid saved meal ID", 400);
    }

    const existing = await prisma.savedMeal.findUnique({ where: { id: savedId } });
    if (!existing) return jsonError("Saved meal not found", 404);

    await prisma.savedMeal.delete({ where: { id: savedId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

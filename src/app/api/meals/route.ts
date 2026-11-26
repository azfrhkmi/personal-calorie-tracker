import { NextResponse } from "next/server";
import { getLocalDateStr, round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { dateStrSchema, mealCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getLocalDateStr();
    const parsedDate = dateStrSchema.safeParse(rawDate);
    if (!parsedDate.success) {
      return jsonError("Invalid date parameter", 400);
    }

    const meals = await prisma.meal.findMany({
      where: { dateStr: parsedDate.data },
      include: { items: { orderBy: { id: "asc" } } },
      orderBy: [{ timeStr: "asc" }, { id: "asc" }],
    });

    return NextResponse.json({ dateStr: parsedDate.data, meals });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, mealCreateSchema);
    if (!parsed.ok) return parsed.response;

    const input = parsed.data;
    const meal = await prisma.meal.create({
      data: {
        dateStr: input.dateStr,
        category: input.category,
        timeStr: input.timeStr,
        notes: input.notes || null,
        imagePath: input.imagePath || null,
        aiUsed: input.aiUsed,
        aiProvider: input.aiProvider || null,
        items: {
          create: input.items.map((item) => ({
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
            confidence: item.confidence ?? null,
            cookingMethod: item.cookingMethod || null,
            ingredientsJson: item.ingredients
              ? JSON.stringify(item.ingredients)
              : null,
          })),
        },
      },
      include: { items: true },
    });

    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

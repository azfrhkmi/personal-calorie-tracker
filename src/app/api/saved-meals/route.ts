import { NextResponse } from "next/server";
import { round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { savedMealSchema } from "@/lib/validation";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const savedMeals = await prisma.savedMeal.findMany({
      orderBy: [{ useCount: "desc" }, { updatedAt: "desc" }],
    });
    return NextResponse.json({ savedMeals });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, savedMealSchema);
    if (!parsed.ok) return parsed.response;

    const { name, category, items } = parsed.data;
    const totalCalories = Math.round(
      items.reduce((acc, i) => acc + i.calories, 0)
    );
    const totalProteinG = round1(items.reduce((acc, i) => acc + i.proteinG, 0));
    const totalCarbsG = round1(items.reduce((acc, i) => acc + i.carbsG, 0));
    const totalFatG = round1(items.reduce((acc, i) => acc + i.fatG, 0));

    const savedMeal = await prisma.savedMeal.create({
      data: {
        name,
        category,
        itemsJson: JSON.stringify(items),
        totalCalories,
        totalProteinG,
        totalCarbsG,
        totalFatG,
      },
    });

    return NextResponse.json({ savedMeal }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { foodSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim().toLowerCase() || "";
    const category = searchParams.get("category")?.trim() || "";
    const barcode = searchParams.get("barcode")?.trim() || "";

    if (barcode) {
      const match = await prisma.food.findUnique({ where: { barcode } });
      return NextResponse.json({ foods: match ? [match] : [] });
    }

    const foods = await prisma.food.findMany({
      where: category && category !== "ALL" ? { category } : undefined,
      orderBy: [{ isCustom: "desc" }, { name: "asc" }],
    });

    const filtered = q
      ? foods.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.localName && f.localName.toLowerCase().includes(q)) ||
            f.category.toLowerCase().includes(q)
        )
      : foods;

    return NextResponse.json({ foods: filtered });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, foodSchema);
    if (!parsed.ok) return parsed.response;

    const data = parsed.data;
    if (data.barcode) {
      const existing = await prisma.food.findUnique({
        where: { barcode: data.barcode },
      });
      if (existing) {
        return jsonError(
          `A food item with barcode ${data.barcode} already exists (${existing.name}).`,
          409
        );
      }
    }

    const food = await prisma.food.create({
      data: {
        name: data.name,
        localName: data.localName || null,
        category: data.category,
        servingName: data.servingName,
        servingSizeG: data.servingSizeG,
        caloriesPer100g: data.caloriesPer100g,
        proteinPer100g: data.proteinPer100g,
        carbsPer100g: data.carbsPer100g,
        fatPer100g: data.fatPer100g,
        fiberPer100g: data.fiberPer100g,
        barcode: data.barcode || null,
        source: data.source,
        isVerified: data.isVerified,
        isCustom: data.isCustom,
        notes: data.notes || null,
      },
    });

    return NextResponse.json({ food }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

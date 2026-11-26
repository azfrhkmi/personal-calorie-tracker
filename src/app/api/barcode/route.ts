import { NextResponse } from "next/server";
import { round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  requirePinUnlocked,
} from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const code = (searchParams.get("code") || "").replace(/[^0-9A-Za-z-]/g, "");
    if (!code || code.length < 4) {
      return jsonError("Enter a valid barcode (at least 4 characters)", 400);
    }

    // 1. Check local SQLite catalog first
    const localFood = await prisma.food.findUnique({ where: { barcode: code } });
    if (localFood) {
      return NextResponse.json({
        found: true,
        sourceType: "LOCAL_DB",
        product: {
          name: localFood.name,
          localName: localFood.localName,
          category: localFood.category,
          servingName: localFood.servingName,
          servingSizeG: localFood.servingSizeG,
          caloriesPer100g: localFood.caloriesPer100g,
          proteinPer100g: localFood.proteinPer100g,
          carbsPer100g: localFood.carbsPer100g,
          fatPer100g: localFood.fatPer100g,
          fiberPer100g: localFood.fiberPer100g,
          barcode: code,
          source: localFood.source,
          isVerified: localFood.isVerified,
          existingFoodId: localFood.id,
        },
      });
    }

    // 2. Query Open Food Facts public v2 API with required User-Agent
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
        {
          headers: {
            "User-Agent": "CaloriePulse/1.0 (https://localhost; personal-tracker)",
          },
          signal: controller.signal,
          cache: "no-store",
        }
      );

      if (!res.ok) {
        return NextResponse.json({
          found: false,
          sourceType: "OPEN_FOOD_FACTS_UNAVAILABLE",
          message: `Open Food Facts returned HTTP ${res.status}. You can enter this product manually below.`,
        });
      }

      const data = (await res.json()) as {
        status?: number;
        product?: {
          product_name?: string;
          brands?: string;
          serving_quantity?: string | number;
          serving_size?: string;
          nutriments?: Record<string, number | undefined>;
        };
      };

      if (data.status !== 1 || !data.product) {
        return NextResponse.json({
          found: false,
          sourceType: "NOT_FOUND",
          message: `Barcode ${code} was not found in Open Food Facts. You can add it manually and save to your local database.`,
        });
      }

      const p = data.product;
      const n = p.nutriments || {};
      const kcal100 =
        typeof n["energy-kcal_100g"] === "number"
          ? n["energy-kcal_100g"]
          : typeof n["energy_100g"] === "number"
            ? Math.round(n["energy_100g"] / 4.184)
            : 0;
      const servingQty = Number(p.serving_quantity) || 100;

      const productName = [p.product_name, p.brands]
        .filter(Boolean)
        .join(" — ")
        .trim() || `Barcode ${code}`;

      return NextResponse.json({
        found: true,
        sourceType: "OPEN_FOOD_FACTS",
        product: {
          name: productName,
          localName: null,
          category: "Packaged",
          servingName: p.serving_size || "100g",
          servingSizeG: servingQty > 0 ? servingQty : 100,
          caloriesPer100g: round1(kcal100),
          proteinPer100g: round1(Number(n.proteins_100g) || 0),
          carbsPer100g: round1(Number(n.carbohydrates_100g) || 0),
          fatPer100g: round1(Number(n.fat_100g) || 0),
          fiberPer100g: round1(Number(n.fiber_100g) || 0),
          barcode: code,
          source: "Open Food Facts (User Review Recommended)",
          isVerified: false,
          existingFoodId: null,
        },
      });
    } catch {
      return NextResponse.json({
        found: false,
        sourceType: "OPEN_FOOD_FACTS_UNAVAILABLE",
        message:
          "Could not reach Open Food Facts (offline or timed out). You can still log or create the product manually.",
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

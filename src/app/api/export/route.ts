import { NextResponse } from "next/server";
import { getLocalDateStr } from "@/lib/calculations";
import { escapeCsvCell } from "@/lib/reports";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  requirePinUnlocked,
} from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "json";
    const scope = searchParams.get("type") || "all";
    const today = getLocalDateStr();

    const [profile, foods, meals, weights, measurements, exercises, waters, savedMeals] =
      await Promise.all([
        prisma.userProfile.findUnique({ where: { id: 1 } }),
        prisma.food.findMany({ orderBy: { name: "asc" } }),
        prisma.meal.findMany({
          include: { items: true },
          orderBy: [{ dateStr: "desc" }, { timeStr: "desc" }],
        }),
        prisma.weightEntry.findMany({ orderBy: { dateStr: "desc" } }),
        prisma.bodyMeasurement.findMany({ orderBy: { dateStr: "desc" } }),
        prisma.exerciseEntry.findMany({ orderBy: [{ dateStr: "desc" }, { timeStr: "desc" }] }),
        prisma.waterEntry.findMany({ orderBy: [{ dateStr: "desc" }, { timeStr: "desc" }] }),
        prisma.savedMeal.findMany({ orderBy: { name: "asc" } }),
      ]);

    if (format === "json") {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: "CaloriePulse Personal Calorie Tracker",
        profile,
        foods,
        meals,
        weights,
        measurements,
        exercises,
        waters,
        savedMeals,
      };
      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="caloriepulse-export-${today}.json"`,
        },
      });
    }

    // CSV export
    const rows: string[][] = [];
    if (scope === "weight") {
      rows.push(["Date", "Weight (kg)", "Note"]);
      for (const w of weights) {
        rows.push([w.dateStr, String(w.weightKg), w.note || ""]);
      }
    } else if (scope === "exercise") {
      rows.push([
        "Date",
        "Time",
        "Category",
        "Exercise",
        "Duration (min)",
        "Sets",
        "Reps",
        "Distance (km)",
        "Estimated Calories",
      ]);
      for (const e of exercises) {
        rows.push([
          e.dateStr,
          e.timeStr,
          e.category,
          e.name,
          String(e.durationMin),
          e.sets !== null ? String(e.sets) : "",
          e.reps !== null ? String(e.reps) : "",
          e.distanceKm !== null ? String(e.distanceKm) : "",
          String(e.estimatedCalories),
        ]);
      }
    } else if (scope === "water") {
      rows.push(["Date", "Time", "Amount (ml)", "Note"]);
      for (const w of waters) {
        rows.push([w.dateStr, w.timeStr, String(w.amountMl), w.note || ""]);
      }
    } else {
      // Meals / all food logs CSV
      rows.push([
        "Date",
        "Time",
        "Meal Category",
        "Food Name",
        "Portion (g)",
        "Calories (kcal)",
        "Protein (g)",
        "Carbs (g)",
        "Fat (g)",
        "Source",
        "AI Estimate",
      ]);
      for (const m of meals) {
        for (const item of m.items) {
          rows.push([
            m.dateStr,
            m.timeStr,
            m.category,
            item.foodName,
            String(item.portionG),
            String(item.calories),
            String(item.proteinG),
            String(item.carbsG),
            String(item.fatG),
            item.source,
            item.isAiEstimate ? "Yes" : "No",
          ]);
        }
      }
    }

    const csv = rows
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\r\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="caloriepulse-${scope}-${today}.csv"`,
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

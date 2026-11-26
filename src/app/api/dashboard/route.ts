import { NextResponse } from "next/server";
import {
  getDateRangeList,
  getLocalDateStr,
  round1,
} from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { getAIStatusSummary } from "@/lib/ai/provider";
import {
  handleUnexpectedError,
  jsonError,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { dateStrSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getLocalDateStr();
    const parsedDate = dateStrSchema.safeParse(rawDate);
    if (!parsedDate.success) {
      return jsonError("Invalid date parameter (expected YYYY-MM-DD)", 400);
    }
    const dateStr = parsedDate.data;
    const weekDates = getDateRangeList(dateStr, 7);
    const weekStart = weekDates[0];

    const [
      profile,
      appSettings,
      meals,
      waterEntries,
      exerciseEntries,
      latestWeightOnOrBefore,
      latestWeightAny,
      weekMeals,
      aiStatus,
    ] = await Promise.all([
      prisma.userProfile.findUnique({ where: { id: 1 } }),
      prisma.appSettings.findUnique({ where: { id: 1 } }),
      prisma.meal.findMany({
        where: { dateStr },
        include: { items: { orderBy: { id: "asc" } } },
        orderBy: [{ timeStr: "asc" }, { id: "asc" }],
      }),
      prisma.waterEntry.findMany({
        where: { dateStr },
        orderBy: [{ timeStr: "desc" }, { id: "desc" }],
      }),
      prisma.exerciseEntry.findMany({
        where: { dateStr },
        orderBy: [{ timeStr: "desc" }, { id: "desc" }],
      }),
      prisma.weightEntry.findFirst({
        where: { dateStr: { lte: dateStr } },
        orderBy: [{ dateStr: "desc" }, { createdAt: "desc" }],
      }),
      prisma.weightEntry.findFirst({
        orderBy: [{ dateStr: "desc" }, { createdAt: "desc" }],
      }),
      prisma.meal.findMany({
        where: { dateStr: { gte: weekStart, lte: dateStr } },
        include: { items: true },
      }),
      getAIStatusSummary(),
    ]);

    let consumedCalories = 0;
    let proteinG = 0;
    let carbsG = 0;
    let fatG = 0;

    for (const meal of meals) {
      for (const item of meal.items) {
        consumedCalories += item.calories;
        proteinG += item.proteinG;
        carbsG += item.carbsG;
        fatG += item.fatG;
      }
    }

    const waterMl = waterEntries.reduce((acc, w) => acc + w.amountMl, 0);
    const exerciseCalories = Math.round(
      exerciseEntries.reduce((acc, e) => acc + e.estimatedCalories, 0)
    );
    const exerciseMinutes = exerciseEntries.reduce(
      (acc, e) => acc + e.durationMin,
      0
    );

    const weeklyMap = new Map<string, number>();
    for (const d of weekDates) weeklyMap.set(d, 0);
    for (const m of weekMeals) {
      const prev = weeklyMap.get(m.dateStr) ?? 0;
      const sum = m.items.reduce((acc, item) => acc + item.calories, 0);
      weeklyMap.set(m.dateStr, prev + sum);
    }

    const weeklyCalories = weekDates.map((d) => ({
      dateStr: d,
      label: d.slice(5),
      calories: Math.round(weeklyMap.get(d) ?? 0),
    }));

    const baseTarget = profile?.calorieTarget ?? null;
    const effectiveTarget =
      baseTarget !== null && appSettings?.subtractExerciseCalories
        ? baseTarget + exerciseCalories
        : baseTarget;

    return NextResponse.json({
      dateStr,
      profile,
      settings: appSettings
        ? {
            language: appSettings.language,
            theme: appSettings.theme,
            waterTargetMl: appSettings.waterTargetMl,
            weightUnit: appSettings.weightUnit,
            subtractExerciseCalories: appSettings.subtractExerciseCalories,
            pinEnabled: appSettings.pinEnabled,
          }
        : null,
      aiStatus,
      meals,
      waterEntries,
      exerciseEntries,
      totals: {
        calories: Math.round(consumedCalories),
        proteinG: round1(proteinG),
        carbsG: round1(carbsG),
        fatG: round1(fatG),
        waterMl,
        exerciseCalories,
        exerciseMinutes,
        baseTargetCalories: baseTarget,
        effectiveTargetCalories: effectiveTarget,
      },
      currentWeight:
        latestWeightOnOrBefore?.weightKg ??
        latestWeightAny?.weightKg ??
        profile?.currentWeightKg ??
        null,
      weeklyCalories,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

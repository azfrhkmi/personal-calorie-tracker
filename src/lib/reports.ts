import { getDateRangeList, getLocalDateStr, round1 } from "./calculations";
import { ensureDatabaseReady, prisma } from "./prisma";
import type { AIWeeklyInsightOutput, AggregatedWeeklyStats } from "./ai/types";

export interface DailyReportBreakdown {
  dateStr: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  exerciseCalories: number;
  exerciseMinutes: number;
  mealCount: number;
}

export interface WeeklyReportPayload {
  stats: AggregatedWeeklyStats;
  dailyBreakdown: DailyReportBreakdown[];
  localInsights: AIWeeklyInsightOutput;
  aiInsights: AIWeeklyInsightOutput | null;
  aiProviderUsed: string | null;
  aiError: string | null;
}

export async function buildAggregatedWeeklyReport(
  endDateStr: string = getLocalDateStr()
): Promise<{
  stats: AggregatedWeeklyStats;
  dailyBreakdown: DailyReportBreakdown[];
  localInsights: AIWeeklyInsightOutput;
}> {
  await ensureDatabaseReady();
  const dates = getDateRangeList(endDateStr, 7);
  const startDateStr = dates[0];

  const [profile, meals, weights, exercises, waters] = await Promise.all([
    prisma.userProfile.findUnique({ where: { id: 1 } }),
    prisma.meal.findMany({
      where: { dateStr: { gte: startDateStr, lte: endDateStr } },
      include: { items: true },
    }),
    prisma.weightEntry.findMany({
      where: { dateStr: { gte: startDateStr, lte: endDateStr } },
      orderBy: [{ dateStr: "asc" }, { createdAt: "asc" }],
    }),
    prisma.exerciseEntry.findMany({
      where: { dateStr: { gte: startDateStr, lte: endDateStr } },
    }),
    prisma.waterEntry.findMany({
      where: { dateStr: { gte: startDateStr, lte: endDateStr } },
    }),
  ]);

  const byDate = new Map<string, DailyReportBreakdown>();
  for (const d of dates) {
    byDate.set(d, {
      dateStr: d,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      waterMl: 0,
      exerciseCalories: 0,
      exerciseMinutes: 0,
      mealCount: 0,
    });
  }

  const foodFreq = new Map<string, number>();

  for (const meal of meals) {
    const day = byDate.get(meal.dateStr);
    if (!day) continue;
    day.mealCount += 1;
    for (const item of meal.items) {
      day.calories += item.calories;
      day.proteinG += item.proteinG;
      day.carbsG += item.carbsG;
      day.fatG += item.fatG;
      const key = item.foodName.trim();
      foodFreq.set(key, (foodFreq.get(key) ?? 0) + 1);
    }
  }

  for (const ex of exercises) {
    const day = byDate.get(ex.dateStr);
    if (!day) continue;
    day.exerciseCalories += ex.estimatedCalories;
    day.exerciseMinutes += ex.durationMin;
  }

  for (const w of waters) {
    const day = byDate.get(w.dateStr);
    if (!day) continue;
    day.waterMl += w.amountMl;
  }

  const dailyBreakdown = dates.map((d) => {
    const row = byDate.get(d)!;
    return {
      ...row,
      calories: Math.round(row.calories),
      proteinG: round1(row.proteinG),
      carbsG: round1(row.carbsG),
      fatG: round1(row.fatG),
      exerciseCalories: Math.round(row.exerciseCalories),
    };
  });

  const loggedDays = dailyBreakdown.filter((d) => d.mealCount > 0);
  const daysLogged = loggedDays.length;
  const target = profile?.calorieTarget ?? null;

  const avgDailyCalories =
    daysLogged > 0
      ? Math.round(
          loggedDays.reduce((acc, d) => acc + d.calories, 0) / daysLogged
        )
      : 0;
  const avgDailyProteinG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.proteinG, 0) / daysLogged)
      : 0;
  const avgDailyCarbsG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.carbsG, 0) / daysLogged)
      : 0;
  const avgDailyFatG =
    daysLogged > 0
      ? round1(loggedDays.reduce((acc, d) => acc + d.fatG, 0) / daysLogged)
      : 0;

  let daysOnOrBelowTarget = 0;
  let daysAboveTarget = 0;
  if (target) {
    for (const d of loggedDays) {
      if (d.calories <= target) daysOnOrBelowTarget++;
      else daysAboveTarget++;
    }
  }

  const topFoods = Array.from(foodFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  const waterDays = dailyBreakdown.filter((d) => d.waterMl > 0);
  const avgWaterMl =
    waterDays.length > 0
      ? Math.round(
          waterDays.reduce((acc, d) => acc + d.waterMl, 0) / waterDays.length
        )
      : 0;

  const stats: AggregatedWeeklyStats = {
    periodStart: startDateStr,
    periodEnd: endDateStr,
    daysLogged,
    dailyCalorieTarget: target,
    avgDailyCalories,
    avgDailyProteinG,
    avgDailyCarbsG,
    avgDailyFatG,
    daysOnOrBelowTarget,
    daysAboveTarget,
    topFoods,
    weightStartKg: weights.length > 0 ? weights[0].weightKg : null,
    weightEndKg:
      weights.length > 0 ? weights[weights.length - 1].weightKg : null,
    exerciseSessions: exercises.length,
    totalExerciseMinutes: exercises.reduce((acc, e) => acc + e.durationMin, 0),
    avgWaterMl,
  };

  const localInsights = buildDeterministicLocalInsights(
    stats,
    profile?.proteinTargetG ?? null
  );

  return { stats, dailyBreakdown, localInsights };
}

export function buildDeterministicLocalInsights(
  stats: AggregatedWeeklyStats,
  proteinTargetG: number | null
): AIWeeklyInsightOutput {
  if (stats.daysLogged === 0) {
    return {
      weekly_summary: `No meals were logged between ${stats.periodStart} and ${stats.periodEnd}. Log meals manually or with the scanner to build an accurate local trend.`,
      positive_observations: [
        "Your local SQLite database is ready to record real meals, weight, water, and exercise without fabricated placeholder stats.",
      ],
      areas_for_improvement: [
        "No nutrition logs recorded for the selected 7-day window yet.",
      ],
      practical_suggestions: [
        "Start by logging one meal today in Food Diary or scanning a dish in Food Scanner.",
        "Record your starting morning weight in Progress to establish a baseline.",
      ],
    };
  }

  const positives: string[] = [];
  const improvements: string[] = [];
  const suggestions: string[] = [];

  if (stats.daysLogged >= 5) {
    positives.push(
      `Consistent tracking across ${stats.daysLogged} of 7 days in this window.`
    );
  } else {
    improvements.push(
      `Meals were logged on ${stats.daysLogged} of 7 days; fuller logs improve weekly accuracy.`
    );
    suggestions.push(
      "Use Saved Meals in Food Diary to duplicate frequent breakfasts or lunches in one tap."
    );
  }

  if (stats.dailyCalorieTarget) {
    const diff = stats.avgDailyCalories - stats.dailyCalorieTarget;
    if (Math.abs(diff) <= 150) {
      positives.push(
        `Average daily intake (${stats.avgDailyCalories} kcal) stayed close to your ${stats.dailyCalorieTarget} kcal target.`
      );
    } else if (diff > 150) {
      improvements.push(
        `Average intake (${stats.avgDailyCalories} kcal) exceeded your ${stats.dailyCalorieTarget} kcal target by ${diff} kcal on logged days.`
      );
      suggestions.push(
        "Review portion sizes of calorie-dense oils, sauces, or sweet beverages on higher-calorie days."
      );
    } else {
      improvements.push(
        `Average intake (${stats.avgDailyCalories} kcal) was ${Math.abs(diff)} kcal under target; ensure you are eating enough to stay energized.`
      );
    }
  }

  if (proteinTargetG) {
    if (stats.avgDailyProteinG >= proteinTargetG * 0.85) {
      positives.push(
        `Strong protein intake averaging ${stats.avgDailyProteinG}g/day against your ${proteinTargetG}g goal.`
      );
    } else {
      improvements.push(
        `Protein averaged ${stats.avgDailyProteinG}g/day compared to your ${proteinTargetG}g target.`
      );
      suggestions.push(
        "Add a lean protein anchor like eggs, chicken breast, salmon, or Greek yogurt to breakfast or snacks."
      );
    }
  }

  if (stats.exerciseSessions > 0) {
    positives.push(
      `Completed ${stats.exerciseSessions} exercise session(s) totaling ${stats.totalExerciseMinutes} minutes.`
    );
  } else {
    improvements.push("No exercise sessions were logged in this 7-day period.");
    suggestions.push(
      "Even 20-30 minutes of brisk walking logged in Exercise builds momentum."
    );
  }

  if (stats.avgWaterMl > 0) {
    positives.push(`Water logging averaged ${stats.avgWaterMl} ml on tracked days.`);
  } else {
    suggestions.push("Track daily hydration in Water using quick-add buttons.");
  }

  if (suggestions.length === 0) {
    suggestions.push(
      "Keep logging meals consistently and update your weight once or twice a week."
    );
  }

  const targetSummary = stats.dailyCalorieTarget
    ? ` against a ${stats.dailyCalorieTarget} kcal target (${stats.daysOnOrBelowTarget} day(s) on/below target, ${stats.daysAboveTarget} above)`
    : "";

  return {
    weekly_summary: `Across ${stats.daysLogged} logged day(s) (${stats.periodStart} to ${stats.periodEnd}), average intake was ${stats.avgDailyCalories} kcal/day (${stats.avgDailyProteinG}g protein, ${stats.avgDailyCarbsG}g carbs, ${stats.avgDailyFatG}g fat)${targetSummary}.`,
    positive_observations: positives.length > 0 ? positives : ["Tracking habit started cleanly."],
    areas_for_improvement:
      improvements.length > 0
        ? improvements
        : ["No major gaps detected in logged nutrition metrics."],
    practical_suggestions: suggestions,
  };
}

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

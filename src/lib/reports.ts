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
}

export function buildDeterministicLocalInsights(
  stats: AggregatedWeeklyStats,
  proteinTargetG: number | null
): AIWeeklyInsightOutput {
  if (stats.daysLogged === 0) {
    return {
      weekly_summary: `No meals were logged between ${stats.periodStart} and ${stats.periodEnd}. Log meals manually or with the scanner to build an accurate local trend.`,
      positive_observations: [
        "All nutrition tracking stays privately in your browser localStorage — zero database setup required.",
      ],
      areas_for_improvement: [
        "No nutrition logs recorded for the selected 7-day window yet.",
      ],
      practical_suggestions: [
        "Start by logging one meal today in Food Diary or scanning a dish in Food Scanner.",
        "Update your daily calorie target in Settings or onboarding if needed.",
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
      "Keep logging meals consistently and export a JSON backup periodically in Settings."
    );
  }

  const targetSummary = stats.dailyCalorieTarget
    ? ` against a ${stats.dailyCalorieTarget} kcal target (${stats.daysOnOrBelowTarget} day(s) on/below target, ${stats.daysAboveTarget} above)`
    : "";

  return {
    weekly_summary: `Across ${stats.daysLogged} logged day(s) (${stats.periodStart} to ${stats.periodEnd}), average intake was ${stats.avgDailyCalories} kcal/day (${stats.avgDailyProteinG}g protein, ${stats.avgDailyCarbsG}g carbs, ${stats.avgDailyFatG}g fat)${targetSummary}.`,
    positive_observations:
      positives.length > 0 ? positives : ["Tracking habit started cleanly."],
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

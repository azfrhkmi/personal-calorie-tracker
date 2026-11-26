"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Camera,
  Droplets,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApp } from "@/components/app-context";
import { CalorieRing } from "@/components/calorie-ring";
import { ProfileForm } from "@/components/profile-form";
import { getNowTimeStr } from "@/lib/client-utils";
import { kgToLb } from "@/lib/calculations";
import { getDashboardSummaryForDate } from "@/lib/storage";

const MEAL_CATEGORIES: Array<"BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS"> = [
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "SNACKS",
];

function MacroBar({
  label,
  consumed,
  target,
  colorClass,
}: {
  label: string;
  consumed: number;
  target: number | null;
  colorClass: string;
}) {
  const pct =
    target && target > 0
      ? Math.min(100, Math.round((consumed / target) * 100))
      : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          <strong className="text-foreground">{consumed}g</strong>
          {target ? ` / ${target}g` : ""}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/80">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const {
    store,
    hydrated,
    selectedDate,
    t,
    weightUnit,
    waterTargetMl,
    saveProfile,
    addWater,
    deleteMealItem,
    clearDayMeals,
  } = useApp();

  const [showOnboarding, setShowOnboarding] = useState(false);

  const summary = useMemo(() => {
    if (!selectedDate) {
      return getDashboardSummaryForDate(store, "2026-01-01");
    }
    return getDashboardSummaryForDate(store, selectedDate);
  }, [store, selectedDate]);

  if (!hydrated || !selectedDate) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-2xl bg-muted/40" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-52 rounded-2xl bg-muted/40" />
          <div className="h-52 rounded-2xl bg-muted/40" />
        </div>
      </div>
    );
  }

  const profile = store.profile;
  const totals = summary.totals;
  const waterPct = Math.min(
    100,
    Math.round((totals.waterMl / Math.max(1, waterTargetMl)) * 100)
  );

  const formatWeight = (kg: number | null) => {
    if (kg === null) return "—";
    return weightUnit === "lb" ? `${kgToLb(kg)} lb` : `${kg} kg`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {profile ? (
              <>
                {profile.name} · Goal:{" "}
                <span className="capitalize font-medium text-foreground">
                  {profile.objective}
                </span>
              </>
            ) : (
              "Browser-stored daily tracking · Set a calorie target below or start logging anytime"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/scanner">
            <Button className="gap-2 rounded-xl h-10 px-4 font-semibold">
              <Camera className="h-4 w-4" />
              <span>{t.dashboard.scanMeal}</span>
            </Button>
          </Link>
          <Link href="/diary">
            <Button variant="outline" className="gap-2 rounded-xl h-10 px-4">
              <Plus className="h-4 w-4" />
              <span>{t.dashboard.quickLog}</span>
            </Button>
          </Link>
          {summary.meals.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => clearDayMeals(selectedDate)}
              className="gap-1.5 rounded-xl h-10 text-muted-foreground hover:text-destructive"
              title="Clear all food entries for this date"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Daily Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Optional First-Run Target Setup Card (Non-blocking so dashboard empty state is immediately visible) */}
      {!profile && (
        <Card className="glass-surface rounded-3xl border-primary/25">
          <CardContent className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-base">
                    {t.dashboard.onboardingTitle}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {t.dashboard.onboardingSubtitle}
                </p>
              </div>
              <Button
                type="button"
                variant={showOnboarding ? "secondary" : "default"}
                onClick={() => setShowOnboarding((v) => !v)}
                className="rounded-xl shrink-0"
              >
                {showOnboarding ? "Hide Form" : t.dashboard.startOnboarding}
              </Button>
            </div>
            {showOnboarding && (
              <div className="pt-2 border-t border-border">
                <ProfileForm
                  onSaveProfile={saveProfile}
                  onSaved={() => setShowOnboarding(false)}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {store.aiTelemetry.quotaExhausted && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            {t.scanner.quotaReachedNotice}. {t.scanner.manualFallbackNotice}
          </span>
          <Link href="/settings" className="underline font-medium">
            AI Settings
          </Link>
        </div>
      )}

      {/* A & B: Calorie Ring + Macronutrients */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 glass-surface rounded-3xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Daily Calories
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row items-center justify-around gap-5 pt-2">
            <CalorieRing
              consumed={totals.calories}
              target={totals.effectiveTargetCalories}
              labelRemaining={t.dashboard.remaining}
              labelOver={t.dashboard.overBy}
            />
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-3 w-full sm:w-auto">
              <div className="rounded-2xl bg-muted/45 px-4 py-3">
                <div className="text-xs text-muted-foreground">
                  {t.dashboard.consumed}
                </div>
                <div className="text-xl font-bold tabular-nums">
                  {totals.calories}{" "}
                  <span className="text-xs font-normal">kcal</span>
                </div>
              </div>
              <div className="rounded-2xl bg-muted/45 px-4 py-3">
                <div className="text-xs text-muted-foreground">
                  {t.dashboard.target}
                </div>
                <div className="text-xl font-bold tabular-nums text-primary">
                  {totals.effectiveTargetCalories ?? "—"}{" "}
                  <span className="text-xs font-normal">kcal</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 glass-surface rounded-3xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              {t.dashboard.macros}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <MacroBar
              label={t.common.protein}
              consumed={totals.proteinG}
              target={profile?.proteinTargetG ?? null}
              colorClass="bg-emerald-500"
            />
            <MacroBar
              label={t.common.carbs}
              consumed={totals.carbsG}
              target={profile?.carbsTargetG ?? null}
              colorClass="bg-sky-500"
            />
            <MacroBar
              label={t.common.fat}
              consumed={totals.fatG}
              target={profile?.fatTargetG ?? null}
              colorClass="bg-amber-500"
            />
            <div className="pt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
              {profile ? (
                <>
                  <span>
                    BMR:{" "}
                    <strong className="text-foreground tabular-nums">
                      {profile.bmr} kcal
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    TDEE:{" "}
                    <strong className="text-foreground tabular-nums">
                      {profile.tdee} kcal
                    </strong>
                  </span>
                </>
              ) : (
                <span>
                  Set your profile in Settings to view personalized BMR, TDEE,
                  and macro goals.
                </span>
              )}
              {store.preferences.subtractExerciseCalories &&
                totals.exerciseCalories > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-primary">
                      Includes +{totals.exerciseCalories} kcal exercise adjustment
                    </span>
                  </>
                )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* D: Water, Exercise, Current Weight, Weekly Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-400" />
              <span>{t.dashboard.waterIntake}</span>
            </CardTitle>
            <Link href="/water" className="text-xs text-sky-400 hover:underline">
              History
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-2xl font-bold tabular-nums">
                {totals.waterMl}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  / {waterTargetMl} ml
                </span>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${waterPct}%` }}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  addWater({
                    dateStr: selectedDate,
                    timeStr: getNowTimeStr(),
                    amountMl: 250,
                  })
                }
                className="flex-1 rounded-xl text-xs h-8"
              >
                +250ml
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  addWater({
                    dateStr: selectedDate,
                    timeStr: getNowTimeStr(),
                    amountMl: 500,
                  })
                }
                className="flex-1 rounded-xl text-xs h-8"
              >
                +500ml
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <span>{t.dashboard.exerciseSummary}</span>
            </CardTitle>
            <Link
              href="/exercise"
              className="text-xs text-primary hover:underline"
            >
              Log
            </Link>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tabular-nums">
              {totals.exerciseCalories}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                kcal est.
              </span>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {totals.exerciseMinutes} min active ·{" "}
              {summary.exerciseEntries.length} session(s)
            </p>
            <p className="text-[11px] text-muted-foreground pt-1">
              Kept separate from food target unless enabled in Settings.
            </p>
          </CardContent>
        </Card>

        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-400" />
              <span>{t.dashboard.currentWeight}</span>
            </CardTitle>
            <Link
              href="/progress"
              className="text-xs text-amber-400 hover:underline"
            >
              Track
            </Link>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tabular-nums">
              {formatWeight(summary.currentWeight)}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Target: {formatWeight(profile?.targetWeightKg ?? null)}
            </p>
            <p className="text-[11px] text-muted-foreground pt-1">
              Start: {formatWeight(profile?.startingWeightKg ?? null)}
            </p>
          </CardContent>
        </Card>

        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-1 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium">
              {t.dashboard.weeklyOverview}
            </CardTitle>
            <Link
              href="/reports"
              className="text-xs text-primary hover:underline"
            >
              Report
            </Link>
          </CardHeader>
          <CardContent className="h-[104px] pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.weeklyCalories}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.05)" }}
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="calories"
                  fill="var(--primary)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* C: Daily Meals by Category (Clear empty states when no food logged) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <Utensils className="h-4 w-4 text-primary" />
            <span>{t.dashboard.dailyMeals}</span>
          </h2>
          <Link href="/diary">
            <Button variant="ghost" size="sm" className="text-xs">
              Open Full Diary
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MEAL_CATEGORIES.map((category) => {
            const categoryMeals = summary.meals.filter(
              (m) => m.category === category
            );
            const items = categoryMeals.flatMap((m) =>
              m.items.map((item) => ({
                ...item,
                mealId: m.id,
                timeStr: m.timeStr,
              }))
            );
            const catCalories = Math.round(
              items.reduce((acc, i) => acc + i.calories, 0)
            );

            return (
              <Card key={category} className="glass-surface rounded-3xl">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {t.meals[category]}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {catCalories} kcal · {items.length} item(s)
                    </p>
                  </div>
                  <Link href={`/diary?category=${category}`}>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="rounded-xl h-8 gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t.common.add}</span>
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3">
                      {t.common.noData}
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium truncate">
                                {item.foodName}
                              </span>
                              {item.isAiEstimate && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] py-0"
                                >
                                  {t.common.aiEstimate}
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {item.portionG}g · P {item.proteinG}g · C{" "}
                              {item.carbsG}g · F {item.fatG}g · {item.timeStr}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-sm font-semibold tabular-nums">
                              {Math.round(item.calories)} kcal
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete ${item.foodName}`}
                              onClick={() =>
                                deleteMealItem(item.mealId, item.id)
                              }
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}

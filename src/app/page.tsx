"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Camera,
  Droplets,
  Plus,
  Scale,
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
import { ProfileForm, type ExistingProfileData } from "@/components/profile-form";
import { apiFetch, getNowTimeStr } from "@/lib/client-utils";
import { kgToLb } from "@/lib/calculations";

interface MealItemRow {
  id: number;
  foodName: string;
  portionG: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: string;
  isAiEstimate: boolean;
}

interface MealRow {
  id: number;
  dateStr: string;
  category: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS";
  timeStr: string;
  items: MealItemRow[];
}

interface DashboardResponse {
  dateStr: string;
  profile: ExistingProfileData | null;
  settings: {
    language: string;
    theme: string;
    waterTargetMl: number;
    weightUnit: "kg" | "lb";
    subtractExerciseCalories: boolean;
  } | null;
  aiStatus: {
    activeProvider: string;
    quotaExhausted: boolean;
    geminiConfigured: boolean;
  };
  meals: MealRow[];
  exerciseEntries: Array<{ id: number }>;
  totals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    waterMl: number;
    exerciseCalories: number;
    exerciseMinutes: number;
    baseTargetCalories: number | null;
    effectiveTargetCalories: number | null;
  };
  currentWeight: number | null;
  weeklyCalories: Array<{ dateStr: string; label: string; calories: number }>;
}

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
  const pct = target && target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0;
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
  const { selectedDate, t, weightUnit, refreshAppState } = useApp();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waterAdding, setWaterAdding] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!selectedDate) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await apiFetch<DashboardResponse>(
        `/api/dashboard?date=${encodeURIComponent(selectedDate)}`,
        { cache: "no-store" }
      );
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDashboard();
    }, 0);
    const onUpdated = () => {
      void loadDashboard();
    };
    window.addEventListener("caloriepulse:data-updated", onUpdated);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("caloriepulse:data-updated", onUpdated);
    };
  }, [loadDashboard]);

  async function handleQuickWater(amountMl: number) {
    setWaterAdding(true);
    try {
      await apiFetch("/api/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          timeStr: getNowTimeStr(),
          amountMl,
        }),
      });
      await loadDashboard();
    } catch {
      // handled silently
    } finally {
      setWaterAdding(false);
    }
  }

  async function handleDeleteMealItem(itemId: number) {
    try {
      await apiFetch(`/api/meal-items/${itemId}`, { method: "DELETE" });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete entry");
    }
  }

  if (loading && !data) {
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

  // Genuine onboarding empty state when no user profile exists yet
  if (data && !data.profile) {
    return (
      <div className="space-y-6">
        <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 max-w-2xl">
            <Badge className="bg-primary/15 text-primary border-primary/30">
              First-Run Setup · SQLite Local Storage
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {t.dashboard.onboardingTitle}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              {t.dashboard.onboardingSubtitle}
            </p>
          </div>
          <ProfileForm
            onSaved={async () => {
              await refreshAppState();
              await loadDashboard();
            }}
          />
        </div>
      </div>
    );
  }

  const profile = data?.profile ?? null;
  const totals = data?.totals ?? {
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    waterMl: 0,
    exerciseCalories: 0,
    exerciseMinutes: 0,
    baseTargetCalories: null,
    effectiveTargetCalories: null,
  };
  const waterTargetMl = data?.settings?.waterTargetMl ?? 2500;
  const waterPct = Math.min(100, Math.round((totals.waterMl / waterTargetMl) * 100));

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
            {profile?.name} · Goal:{" "}
            <span className="capitalize font-medium text-foreground">
              {profile?.objective}
            </span>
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
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {data?.aiStatus?.quotaExhausted && (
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
                  {totals.calories} <span className="text-xs font-normal">kcal</span>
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
              <span>
                BMR: <strong className="text-foreground tabular-nums">{profile?.bmr} kcal</strong>
              </span>
              <span>·</span>
              <span>
                TDEE: <strong className="text-foreground tabular-nums">{profile?.tdee} kcal</strong>
              </span>
              {data?.settings?.subtractExerciseCalories && totals.exerciseCalories > 0 && (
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
        {/* Water Card */}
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
                disabled={waterAdding}
                onClick={() => handleQuickWater(250)}
                className="flex-1 rounded-xl text-xs h-8"
              >
                +250ml
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={waterAdding}
                onClick={() => handleQuickWater(500)}
                className="flex-1 rounded-xl text-xs h-8"
              >
                +500ml
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Exercise Summary */}
        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <span>{t.dashboard.exerciseSummary}</span>
            </CardTitle>
            <Link href="/exercise" className="text-xs text-primary hover:underline">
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
              {data?.exerciseEntries?.length ?? 0} session(s)
            </p>
            <p className="text-[11px] text-muted-foreground pt-1">
              Kept separate from food target unless enabled in Settings.
            </p>
          </CardContent>
        </Card>

        {/* Current Weight */}
        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-400" />
              <span>{t.dashboard.currentWeight}</span>
            </CardTitle>
            <Link href="/progress" className="text-xs text-amber-400 hover:underline">
              Track
            </Link>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tabular-nums">
              {formatWeight(data?.currentWeight ?? null)}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Target: {formatWeight(profile?.targetWeightKg ?? null)}
            </p>
            <p className="text-[11px] text-muted-foreground pt-1">
              Start: {formatWeight(profile?.startingWeightKg ?? null)}
            </p>
          </CardContent>
        </Card>

        {/* Weekly Calorie Mini Chart */}
        <Card className="glass-surface rounded-3xl">
          <CardHeader className="pb-1 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium">
              {t.dashboard.weeklyOverview}
            </CardTitle>
            <Link href="/reports" className="text-xs text-primary hover:underline">
              Report
            </Link>
          </CardHeader>
          <CardContent className="h-[104px] pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weeklyCalories || []}>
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

      {/* C: Daily Meals by Category */}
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
            const categoryMeals = (data?.meals || []).filter(
              (m) => m.category === category
            );
            const items = categoryMeals.flatMap((m) =>
              m.items.map((item) => ({ ...item, timeStr: m.timeStr }))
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
                    <Button size="sm" variant="secondary" className="rounded-xl h-8 gap-1">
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
                                <Badge variant="outline" className="text-[10px] py-0">
                                  {t.common.aiEstimate}
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {item.portionG}g · P {item.proteinG}g · C {item.carbsG}g · F{" "}
                              {item.fatG}g · {item.timeStr}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-sm font-semibold tabular-nums">
                              {Math.round(item.calories)} kcal
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete ${item.foodName}`}
                              onClick={() => handleDeleteMealItem(item.id)}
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

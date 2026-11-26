"use client";

import React, { useMemo } from "react";
import { CheckCircle2, Download, FileText, Printer } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApp } from "@/components/app-context";
import { triggerTextDownload } from "@/lib/client-utils";
import {
  computeWeeklyReportFromStore,
  exportMealsToCsvString,
} from "@/lib/storage";

export default function ReportsPage() {
  const { store, selectedDate, t } = useApp();

  const report = useMemo(() => {
    if (!selectedDate) return null;
    return computeWeeklyReportFromStore(store, selectedDate);
  }, [store, selectedDate]);

  function handleCsvDownload() {
    const csv = exportMealsToCsvString(store);
    triggerTextDownload(
      csv,
      `caloriepulse-meals-${selectedDate || "export"}.csv`,
      "text/csv;charset=utf-8"
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.nav.reports}</h1>
          <p className="text-sm text-muted-foreground">
            Client-side weekly summary computed privately from browser storage (
            {report?.stats.periodStart || "..."} to{" "}
            {report?.stats.periodEnd || selectedDate})
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            onClick={handleCsvDownload}
            className="gap-1.5 rounded-xl"
          >
            <Download className="h-4 w-4" />
            <span>CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1.5 rounded-xl"
          >
            <Printer className="h-4 w-4" />
            <span>PDF / Print</span>
          </Button>
        </div>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Days Logged</div>
                <div className="text-xl font-bold tabular-nums mt-1">
                  {report.stats.daysLogged} / 7
                </div>
              </CardContent>
            </Card>
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Avg Calories</div>
                <div className="text-xl font-bold tabular-nums text-primary mt-1">
                  {report.stats.avgDailyCalories} kcal
                </div>
              </CardContent>
            </Card>
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Avg Macros</div>
                <div className="text-sm font-semibold tabular-nums mt-1">
                  P {report.stats.avgDailyProteinG}g · C{" "}
                  {report.stats.avgDailyCarbsG}g · F {report.stats.avgDailyFatG}g
                </div>
              </CardContent>
            </Card>
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  Target Adherence
                </div>
                <div className="text-sm font-semibold tabular-nums mt-1">
                  {report.stats.dailyCalorieTarget
                    ? `${report.stats.daysOnOrBelowTarget} on/below · ${report.stats.daysAboveTarget} above`
                    : "No profile target"}
                </div>
              </CardContent>
            </Card>
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Exercise</div>
                <div className="text-sm font-semibold tabular-nums mt-1">
                  {report.stats.exerciseSessions} session(s) ·{" "}
                  {report.stats.totalExerciseMinutes} min
                </div>
              </CardContent>
            </Card>
            <Card className="glass-surface rounded-2xl">
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Avg Water</div>
                <div className="text-xl font-bold tabular-nums text-sky-400 mt-1">
                  {report.stats.avgWaterMl} ml
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8 glass-surface rounded-3xl">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Daily Calorie Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.dailyBreakdown}>
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="dateStr"
                      tickFormatter={(v) => String(v).slice(5)}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip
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

            <Card className="lg:col-span-4 glass-surface rounded-3xl">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Most Frequent Foods
                </CardTitle>
              </CardHeader>
              <CardContent>
                {report.stats.topFoods.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No foods logged in this 7-day window.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {report.stats.topFoods.map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center justify-between text-sm rounded-xl bg-muted/40 px-3 py-2"
                      >
                        <span className="truncate font-medium">{f.name}</span>
                        <Badge variant="outline" className="tabular-nums">
                          {f.count}×
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="glass-surface rounded-3xl">
            <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span>Nutrition Analysis Summary</span>
              </CardTitle>
              <Badge variant="outline">
                Computed Locally · Never Sent to AI
              </Badge>
            </CardHeader>
            <CardContent className="space-y-5">
              <p className="text-sm leading-relaxed">
                {report.localInsights.weekly_summary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Positive Observations
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed">
                    {report.localInsights.positive_observations.map(
                      (obs, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>{obs}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Areas to Watch
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                    {report.localInsights.areas_for_improvement.map(
                      (item, idx) => (
                        <li key={idx}>{item}</li>
                      )
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                    Practical Suggestions
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                    {report.localInsights.practical_suggestions.map(
                      (item, idx) => (
                        <li key={idx}>{item}</li>
                      )
                    )}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

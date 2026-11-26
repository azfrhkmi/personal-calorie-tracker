"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  Sparkles,
} from "lucide-react";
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
import { apiFetch } from "@/lib/client-utils";
import type { WeeklyReportPayload } from "@/lib/reports";

export default function ReportsPage() {
  const { selectedDate, t } = useApp();
  const [report, setReport] = useState<WeeklyReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);

  const loadLocalReport = useCallback(async () => {
    if (!selectedDate) return;
    setLoading(true);
    try {
      const data = await apiFetch<WeeklyReportPayload>(
        `/api/reports/weekly?date=${encodeURIComponent(selectedDate)}`,
        { cache: "no-store" }
      );
      setReport(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLocalReport();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLocalReport]);

  async function handleGenerateAiReport() {
    setGeneratingAi(true);
    try {
      const data = await apiFetch<WeeklyReportPayload>("/api/reports/weekly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateStr: selectedDate }),
      });
      setReport(data);
    } finally {
      setGeneratingAi(false);
    }
  }

  const activeInsights = report?.aiInsights || report?.localInsights;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.nav.reports}</h1>
          <p className="text-sm text-muted-foreground">
            Weekly nutrition summary computed from real SQLite history (
            {report?.stats.periodStart || "..."} to{" "}
            {report?.stats.periodEnd || selectedDate})
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <Button
            type="button"
            disabled={generatingAi || loading}
            onClick={handleGenerateAiReport}
            className="gap-1.5 rounded-xl"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {generatingAi ? "Generating..." : "Optional AI Summary"}
            </span>
          </Button>
          <a href="/api/export?format=csv&type=all">
            <Button variant="outline" className="gap-1.5 rounded-xl">
              <Download className="h-4 w-4" />
              <span>CSV</span>
            </Button>
          </a>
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

      {report?.aiError && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          {report.aiError} Showing deterministic local statistics report below.
        </div>
      )}

      {report && (
        <>
          {/* Aggregated 7-Day Metrics */}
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
                <div className="text-xs text-muted-foreground">Target Adherence</div>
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

          {/* 7-Day Daily Breakdown Chart & Top Foods */}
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

          {/* Summary & Practical Suggestions */}
          {activeInsights && (
            <Card className="glass-surface rounded-3xl">
              <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <span>Nutrition Analysis Summary</span>
                </CardTitle>
                <Badge variant="outline">
                  {report.aiInsights
                    ? `AI Insights (${report.aiProviderUsed}) — Aggregated Stats Only`
                    : "Local Statistics Report"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-5">
                <p className="text-sm leading-relaxed">
                  {activeInsights.weekly_summary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Positive Observations
                    </div>
                    <ul className="space-y-1.5 text-xs leading-relaxed">
                      {activeInsights.positive_observations.map((obs, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <span>{obs}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Areas to Watch
                    </div>
                    <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                      {activeInsights.areas_for_improvement.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                      Practical Suggestions
                    </div>
                    <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                      {activeInsights.practical_suggestions.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

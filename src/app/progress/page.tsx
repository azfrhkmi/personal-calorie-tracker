"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, Plus, Ruler, Scale, Trash2 } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApp } from "@/components/app-context";
import { apiFetch, shiftDateStr } from "@/lib/client-utils";
import { kgToLb, lbToKg, round1 } from "@/lib/calculations";

interface WeightRow {
  id: number;
  dateStr: string;
  weightKg: number;
  note: string | null;
}

interface MeasurementRow {
  id: number;
  dateStr: string;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  armsCm: number | null;
  thighsCm: number | null;
  note: string | null;
}

export default function ProgressPage() {
  const { selectedDate, t, weightUnit } = useApp();
  const [entries, setEntries] = useState<WeightRow[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([]);
  const [summary, setSummary] = useState<{
    startingWeightKg: number | null;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
    deltaFromStartKg: number | null;
  }>({
    startingWeightKg: null,
    currentWeightKg: null,
    targetWeightKg: null,
    deltaFromStartKg: null,
  });

  const [customWeightDate, setWeightDate] = useState<string | null>(null);
  const weightDate = customWeightDate ?? selectedDate;
  const [weightInput, setWeightInput] = useState("");
  const [weightNote, setWeightNote] = useState("");

  // Edit weight dialog
  const [editingWeight, setEditingWeight] = useState<WeightRow | null>(null);
  const [editWeightVal, setEditWeightVal] = useState("");
  const [editWeightDate, setEditWeightDate] = useState("");
  const [editWeightNote, setEditWeightNote] = useState("");

  // Optional body measurements
  const [customMDate, setMDate] = useState<string | null>(null);
  const mDate = customMDate ?? selectedDate;
  const [waist, setWaist] = useState("");
  const [chest, setChest] = useState("");
  const [hips, setHips] = useState("");
  const [arms, setArms] = useState("");
  const [thighs, setThighs] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadProgress = useCallback(async () => {
    try {
      const [wRes, mRes] = await Promise.all([
        apiFetch<{
          entries: WeightRow[];
          summary: typeof summary;
        }>("/api/weight", { cache: "no-store" }),
        apiFetch<{ measurements: MeasurementRow[] }>("/api/measurements", {
          cache: "no-store",
        }),
      ]);
      setEntries(wRes.entries);
      setSummary(wRes.summary);
      setMeasurements(mRes.measurements);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load progress");
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProgress();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadProgress]);

  const displayWeight = (kg: number | null) => {
    if (kg === null) return "—";
    return weightUnit === "lb" ? `${kgToLb(kg)} lb` : `${kg} kg`;
  };

  async function handleAddWeight(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const val = Number(weightInput);
    if (!val || val <= 0) return;
    const kg = weightUnit === "lb" ? lbToKg(val) : val;

    try {
      await apiFetch("/api/weight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: weightDate,
          weightKg: kg,
          note: weightNote || null,
        }),
      });
      setWeightInput("");
      setWeightNote("");
      await loadProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log weight");
    }
  }

  async function handleSaveEditedWeight(e: React.FormEvent) {
    e.preventDefault();
    if (!editingWeight) return;
    const val = Number(editWeightVal);
    if (!val || val <= 0) return;
    const kg = weightUnit === "lb" ? lbToKg(val) : val;

    try {
      await apiFetch(`/api/weight/${editingWeight.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: editWeightDate,
          weightKg: kg,
          note: editWeightNote || null,
        }),
      });
      setEditingWeight(null);
      await loadProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update entry");
    }
  }

  async function handleDeleteWeight(id: number) {
    await apiFetch(`/api/weight/${id}`, { method: "DELETE" }).catch(() => null);
    await loadProgress();
  }

  async function handleAddMeasurement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/measurements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: mDate,
          waistCm: waist ? Number(waist) : null,
          chestCm: chest ? Number(chest) : null,
          hipsCm: hips ? Number(hips) : null,
          armsCm: arms ? Number(arms) : null,
          thighsCm: thighs ? Number(thighs) : null,
        }),
      });
      setWaist("");
      setChest("");
      setHips("");
      setArms("");
      setThighs("");
      await loadProgress();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save measurements"
      );
    }
  }

  async function handleDeleteMeasurement(id: number) {
    await apiFetch(`/api/measurements/${id}`, { method: "DELETE" }).catch(
      () => null
    );
    await loadProgress();
  }

  const periodProgress = useMemo(() => {
    if (entries.length < 2) return { weekly: null, monthly: null };
    const latest = entries[entries.length - 1];
    const weekCutoff = shiftDateStr(latest.dateStr, -7);
    const monthCutoff = shiftDateStr(latest.dateStr, -30);

    const weekBaseline =
      [...entries].reverse().find((e) => e.dateStr <= weekCutoff) ?? entries[0];
    const monthBaseline =
      [...entries].reverse().find((e) => e.dateStr <= monthCutoff) ?? entries[0];

    return {
      weekly: round1(latest.weightKg - weekBaseline.weightKg),
      monthly: round1(latest.weightKg - monthBaseline.weightKg),
    };
  }, [entries]);

  const chartData = useMemo(
    () =>
      entries.map((e) => ({
        date: e.dateStr.slice(5),
        fullDate: e.dateStr,
        weight: weightUnit === "lb" ? kgToLb(e.weightKg) : e.weightKg,
      })),
    [entries, weightUnit]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.nav.progress}</h1>
        <p className="text-sm text-muted-foreground">
          Weight trend, goal delta, and optional body measurements stored in SQLite.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Starting</div>
            <div className="text-lg font-bold tabular-nums mt-1">
              {displayWeight(summary.startingWeightKg)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Current</div>
            <div className="text-lg font-bold tabular-nums text-primary mt-1">
              {displayWeight(summary.currentWeightKg)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Target</div>
            <div className="text-lg font-bold tabular-nums mt-1">
              {displayWeight(summary.targetWeightKg)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Since Start</div>
            <div className="text-lg font-bold tabular-nums mt-1">
              {summary.deltaFromStartKg !== null
                ? `${summary.deltaFromStartKg > 0 ? "+" : ""}${displayWeight(
                    summary.deltaFromStartKg
                  )}`
                : "—"}
            </div>
          </CardContent>
        </Card>
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Weekly Change</div>
            <div className="text-lg font-bold tabular-nums mt-1">
              {periodProgress.weekly !== null
                ? `${periodProgress.weekly > 0 ? "+" : ""}${displayWeight(
                    periodProgress.weekly
                  )}`
                : "—"}
            </div>
          </CardContent>
        </Card>
        <Card className="glass-surface rounded-2xl">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Monthly Change</div>
            <div className="text-lg font-bold tabular-nums mt-1">
              {periodProgress.monthly !== null
                ? `${periodProgress.monthly > 0 ? "+" : ""}${displayWeight(
                    periodProgress.monthly
                  )}`
                : "—"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Weight Chart + Add Weight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Scale className="h-4 w-4 text-primary" />
              <span>Weight Trend ({weightUnit})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[270px]">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Log your first weight entry to visualize your trend.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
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
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="var(--primary)"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "var(--primary)" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Log Weight</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddWeight} className="space-y-3">
              <div className="space-y-1">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Weight ({weightUnit})</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={20}
                  placeholder={weightUnit === "lb" ? "154.0" : "70.0"}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Note (optional)</Label>
                <Input
                  placeholder="Morning weigh-in"
                  value={weightNote}
                  onChange={(e) => setWeightNote(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full h-10 rounded-xl gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Add Weight Entry</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Weight History & Body Measurements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Weight History</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[320px] overflow-y-auto divide-y divide-border">
            {entries.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">
                No weight entries logged yet.
              </p>
            ) : (
              [...entries].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-medium tabular-nums">
                      {displayWeight(entry.weightKg)} ·{" "}
                      <span className="text-muted-foreground font-normal">
                        {entry.dateStr}
                      </span>
                    </div>
                    {entry.note && (
                      <div className="text-xs text-muted-foreground">
                        {entry.note}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit weight ${entry.dateStr}`}
                      onClick={() => {
                        setEditingWeight(entry);
                        setEditWeightDate(entry.dateStr);
                        setEditWeightVal(
                          String(
                            weightUnit === "lb"
                              ? kgToLb(entry.weightKg)
                              : entry.weightKg
                          )
                        );
                        setEditWeightNote(entry.note || "");
                      }}
                      className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete weight ${entry.dateStr}`}
                      onClick={() => handleDeleteWeight(entry.id)}
                      className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Ruler className="h-4 w-4 text-sky-400" />
              <span>Body Measurements (cm, Optional)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddMeasurement} className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Date</Label>
                  <Input
                    type="date"
                    value={mDate}
                    onChange={(e) => setMDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Waist (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={waist}
                    onChange={(e) => setWaist(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Chest (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={chest}
                    onChange={(e) => setChest(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Hips (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={hips}
                    onChange={(e) => setHips(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Arms (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={arms}
                    onChange={(e) => setArms(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Thighs (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={thighs}
                    onChange={(e) => setThighs(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" variant="secondary" className="w-full rounded-xl">
                Save Measurements
              </Button>
            </form>

            {measurements.length > 0 && (
              <div className="divide-y divide-border max-h-40 overflow-y-auto pt-1">
                {measurements.map((m) => (
                  <div
                    key={m.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="tabular-nums">
                      <strong>{m.dateStr}</strong> ·{" "}
                      {[
                        m.waistCm && `Waist ${m.waistCm}`,
                        m.chestCm && `Chest ${m.chestCm}`,
                        m.hipsCm && `Hips ${m.hipsCm}`,
                        m.armsCm && `Arms ${m.armsCm}`,
                        m.thighsCm && `Thighs ${m.thighsCm}`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Recorded"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteMeasurement(m.id)}
                      className="p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Weight Dialog */}
      <Dialog
        open={Boolean(editingWeight)}
        onOpenChange={(open) => !open && setEditingWeight(null)}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Weight Entry</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEditedWeight} className="space-y-3">
            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                type="date"
                value={editWeightDate}
                onChange={(e) => setEditWeightDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Weight ({weightUnit})</Label>
              <Input
                type="number"
                step="0.1"
                value={editWeightVal}
                onChange={(e) => setEditWeightVal(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Note</Label>
              <Input
                value={editWeightNote}
                onChange={(e) => setEditWeightNote(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full rounded-xl">
              Update Weight
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

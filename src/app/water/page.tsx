"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Droplets, Plus, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApp } from "@/components/app-context";
import { apiFetch, getNowTimeStr } from "@/lib/client-utils";

interface WaterEntryRow {
  id: number;
  dateStr: string;
  timeStr: string;
  amountMl: number;
  note: string | null;
}

export default function WaterPage() {
  const { selectedDate, t, refreshAppState } = useApp();
  const [totalMl, setTotalMl] = useState(0);
  const [targetMl, setTargetMl] = useState(2500);
  const [newTargetInput, setNewTargetInput] = useState("2500");
  const [entries, setEntries] = useState<WaterEntryRow[]>([]);
  const [history, setHistory] = useState<
    Array<{ dateStr: string; label: string; amountMl: number }>
  >([]);
  const [customMl, setCustomMl] = useState("300");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWater = useCallback(async () => {
    if (!selectedDate) return;
    try {
      const res = await apiFetch<{
        totalMl: number;
        targetMl: number;
        entries: WaterEntryRow[];
        history: Array<{ dateStr: string; label: string; amountMl: number }>;
      }>(`/api/water?date=${encodeURIComponent(selectedDate)}`, {
        cache: "no-store",
      });
      setTotalMl(res.totalMl);
      setTargetMl(res.targetMl);
      setNewTargetInput(String(res.targetMl));
      setEntries(res.entries);
      setHistory(res.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load water logs");
    }
  }, [selectedDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadWater();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadWater]);

  async function addWater(amountMl: number) {
    if (!amountMl || amountMl <= 0) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          timeStr: getNowTimeStr(),
          amountMl: Math.round(amountMl),
        }),
      });
      await loadWater();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add water");
    } finally {
      setSaving(false);
    }
  }

  async function updateWaterTarget(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(newTargetInput);
    if (!val || val < 500) return;
    try {
      await apiFetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waterTargetMl: Math.round(val) }),
      });
      await refreshAppState();
      await loadWater();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update target");
    }
  }

  async function deleteEntry(id: number) {
    await apiFetch(`/api/water/${id}`, { method: "DELETE" }).catch(() => null);
    await loadWater();
    window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
  }

  const pct = Math.min(100, Math.round((totalMl / Math.max(1, targetMl)) * 100));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.nav.water}</h1>
        <p className="text-sm text-muted-foreground">
          Daily hydration tracker for {selectedDate}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-400" />
              <span>Today&apos;s Hydration</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-bold tabular-nums text-sky-400">
                  {totalMl} ml
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {pct}% of {targetMl} ml
                </span>
              </div>
              <div className="mt-3 h-3 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">
                Quick Add
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[200, 250, 350, 500].map((ml) => (
                  <Button
                    key={ml}
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => addWater(ml)}
                    className="h-11 rounded-xl font-medium tabular-nums"
                  >
                    +{ml}ml
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 items-end">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Custom Amount (ml)</Label>
                <Input
                  type="number"
                  min={10}
                  max={5000}
                  value={customMl}
                  onChange={(e) => setCustomMl(e.target.value)}
                />
              </div>
              <Button
                type="button"
                disabled={saving}
                onClick={() => addWater(Number(customMl))}
                className="h-9 rounded-xl gap-1.5 px-4"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </Button>
            </div>

            <form
              onSubmit={updateWaterTarget}
              className="flex gap-2 items-end pt-3 border-t border-border"
            >
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Daily Water Target (ml)</Label>
                <Input
                  type="number"
                  min={500}
                  max={10000}
                  value={newTargetInput}
                  onChange={(e) => setNewTargetInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" className="h-9 rounded-xl">
                Update Goal
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              7-Day Hydration History (ml)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={history}>
                  <XAxis
                    dataKey="label"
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
                    dataKey="amountMl"
                    fill="#0A84FF"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-border max-h-48 overflow-y-auto">
              {entries.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3">
                  No water entries logged for {selectedDate}.
                </p>
              ) : (
                entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-2 flex items-center justify-between text-sm"
                  >
                    <span className="tabular-nums">
                      <strong className="text-sky-400">+{entry.amountMl} ml</strong>{" "}
                      <span className="text-xs text-muted-foreground">
                        at {entry.timeStr}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteEntry(entry.id)}
                      className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

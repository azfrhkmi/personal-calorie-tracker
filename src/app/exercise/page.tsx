"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Edit3, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { apiFetch, getNowTimeStr } from "@/lib/client-utils";
import { estimateExerciseCalories } from "@/lib/calculations";

const EXERCISE_CATEGORIES = [
  { id: "walking", label: "Walking" },
  { id: "running", label: "Running" },
  { id: "cycling", label: "Cycling" },
  { id: "push_ups", label: "Push-ups" },
  { id: "squats", label: "Squats" },
  { id: "skipping", label: "Skipping" },
  { id: "dumbbell", label: "Dumbbell exercises" },
  { id: "custom", label: "Other custom exercise" },
] as const;

interface ExerciseRow {
  id: number;
  dateStr: string;
  timeStr: string;
  category: string;
  name: string;
  durationMin: number;
  sets: number | null;
  reps: number | null;
  distanceKm: number | null;
  estimatedCalories: number;
  isEstimate: boolean;
  notes: string | null;
}

export default function ExercisePage() {
  const { selectedDate, t } = useApp();
  const [entries, setEntries] = useState<ExerciseRow[]>([]);
  const [category, setCategory] = useState<string>("walking");
  const [name, setName] = useState("Brisk Walk");
  const [durationMin, setDurationMin] = useState("30");
  const [sets, setSets] = useState("");
  const [reps, setReps] = useState("");
  const [distanceKm, setDistanceKm] = useState("");
  const [caloriesOverride, setCaloriesOverride] = useState("");
  const [notes, setNotes] = useState("");

  const [editing, setEditing] = useState<ExerciseRow | null>(null);
  const [editDuration, setEditDuration] = useState("0");
  const [editCalories, setEditCalories] = useState("0");
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadExercises = useCallback(async () => {
    if (!selectedDate) return;
    try {
      const res = await apiFetch<{ entries: ExerciseRow[] }>(
        `/api/exercise?date=${encodeURIComponent(selectedDate)}`,
        { cache: "no-store" }
      );
      setEntries(res.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load exercises");
    }
  }, [selectedDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadExercises();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadExercises]);

  const liveEstimate = estimateExerciseCalories({
    category,
    durationMin: Number(durationMin) || 0,
    sets: sets ? Number(sets) : null,
    reps: reps ? Number(reps) : null,
  });

  async function handleAddExercise(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/exercise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          timeStr: getNowTimeStr(),
          category,
          name: name.trim(),
          durationMin: Number(durationMin) || 0,
          sets: sets ? Number(sets) : null,
          reps: reps ? Number(reps) : null,
          distanceKm: distanceKm ? Number(distanceKm) : null,
          estimatedCalories: caloriesOverride
            ? Number(caloriesOverride)
            : liveEstimate,
          isEstimate: true,
          notes: notes || null,
        }),
      });
      setCaloriesOverride("");
      setNotes("");
      await loadExercises();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log exercise");
    }
  }

  async function handleUpdateExercise(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/exercise/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          durationMin: Number(editDuration) || 0,
          estimatedCalories: Number(editCalories) || 0,
        }),
      });
      setEditing(null);
      await loadExercises();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update exercise");
    }
  }

  async function handleDelete(id: number) {
    await apiFetch(`/api/exercise/${id}`, { method: "DELETE" }).catch(
      () => null
    );
    await loadExercises();
    window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
  }

  const totalBurned = Math.round(
    entries.reduce((acc, e) => acc + e.estimatedCalories, 0)
  );
  const totalMinutes = entries.reduce((acc, e) => acc + e.durationMin, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.nav.exercise}</h1>
        <p className="text-sm text-muted-foreground">
          {selectedDate} · {totalMinutes} min · {totalBurned} kcal (Estimated
          expenditure kept separate from food goal unless enabled in Settings)
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Log Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddExercise} className="space-y-3">
              <div className="space-y-1">
                <Label>Category</Label>
                <select
                  value={category}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setCategory(cat);
                    const found = EXERCISE_CATEGORIES.find((c) => c.id === cat);
                    if (found && cat !== "custom") setName(found.label);
                  }}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                >
                  {EXERCISE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Exercise Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Duration (min)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Distance (km, opt.)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Sets (opt.)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={sets}
                    onChange={(e) => setSets(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Reps (opt.)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={reps}
                    onChange={(e) => setReps(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">
                  Estimated Calories Burned (Auto estimate: {liveEstimate} kcal)
                </Label>
                <Input
                  type="number"
                  min={0}
                  placeholder={`Auto: ${liveEstimate} kcal`}
                  value={caloriesOverride}
                  onChange={(e) => setCaloriesOverride(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Notes (optional)</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full h-10 rounded-xl gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Log Exercise</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <span>Logged Exercises ({selectedDate})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {entries.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No workouts logged for {selectedDate}.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {entries.map((ex) => (
                  <div
                    key={ex.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{ex.name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {t.common.estimate}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {ex.timeStr}
                        {ex.durationMin > 0 ? ` · ${ex.durationMin} min` : ""}
                        {ex.sets ? ` · ${ex.sets} sets` : ""}
                        {ex.reps ? ` × ${ex.reps} reps` : ""}
                        {ex.distanceKm ? ` · ${ex.distanceKm} km` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-semibold tabular-nums text-primary">
                        ~{Math.round(ex.estimatedCalories)} kcal
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(ex);
                          setEditName(ex.name);
                          setEditDuration(String(ex.durationMin));
                          setEditCalories(String(ex.estimatedCalories));
                        }}
                        className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ex.id)}
                        className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg"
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
      </div>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Exercise</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateExercise} className="space-y-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Duration (min)</Label>
              <Input
                type="number"
                min={0}
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Estimated Calories Burned</Label>
              <Input
                type="number"
                min={0}
                value={editCalories}
                onChange={(e) => setEditCalories(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full rounded-xl">
              Save Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

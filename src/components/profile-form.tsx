"use client";

import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  calculateProfileTargets,
  type ActivityLevel,
  type FitnessObjective,
  type SexOption,
} from "@/lib/calculations";
import { apiFetch } from "@/lib/client-utils";
import { AlertCircle, CheckCircle2, Sparkles } from "lucide-react";

export interface ExistingProfileData {
  name: string;
  age: number;
  sex: string;
  heightCm: number;
  currentWeightKg: number;
  startingWeightKg: number;
  targetWeightKg: number;
  activityLevel: string;
  objective: string;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  macroOverride: boolean;
  bmr?: number;
  tdee?: number;
}

interface ProfileFormProps {
  initialProfile?: ExistingProfileData | null;
  onSaved?: () => void;
  compact?: boolean;
}

export function ProfileForm({
  initialProfile,
  onSaved,
  compact = false,
}: ProfileFormProps) {
  const [name, setName] = useState(initialProfile?.name || "Personal Profile");
  const [age, setAge] = useState(String(initialProfile?.age || 28));
  const [sex, setSex] = useState<SexOption>(
    (initialProfile?.sex as SexOption) || "unspecified"
  );
  const [heightCm, setHeightCm] = useState(
    String(initialProfile?.heightCm || 170)
  );
  const [currentWeightKg, setCurrentWeightKg] = useState(
    String(initialProfile?.currentWeightKg || 70)
  );
  const [targetWeightKg, setTargetWeightKg] = useState(
    String(initialProfile?.targetWeightKg || 65)
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    (initialProfile?.activityLevel as ActivityLevel) || "moderate"
  );
  const [objective, setObjective] = useState<FitnessObjective>(
    (initialProfile?.objective as FitnessObjective) || "lose"
  );
  const [macroOverride, setMacroOverride] = useState<boolean>(
    Boolean(initialProfile?.macroOverride)
  );
  const [calorieTarget, setCalorieTarget] = useState(
    String(initialProfile?.calorieTarget || 2000)
  );
  const [proteinTargetG, setProteinTargetG] = useState(
    String(initialProfile?.proteinTargetG || 130)
  );
  const [carbsTargetG, setCarbsTargetG] = useState(
    String(initialProfile?.carbsTargetG || 210)
  );
  const [fatTargetG, setFatTargetG] = useState(
    String(initialProfile?.fatTargetG || 60)
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const preview = useMemo(() => {
    const numAge = Number(age) || 28;
    const numH = Number(heightCm) || 170;
    const numW = Number(currentWeightKg) || 70;
    return calculateProfileTargets({
      age: Math.min(110, Math.max(13, numAge)),
      sex,
      heightCm: Math.min(250, Math.max(90, numH)),
      currentWeightKg: Math.min(350, Math.max(25, numW)),
      activityLevel,
      objective,
    });
  }, [age, sex, heightCm, currentWeightKg, activityLevel, objective]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      await apiFetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          age: Number(age),
          sex,
          heightCm: Number(heightCm),
          currentWeightKg: Number(currentWeightKg),
          targetWeightKg: Number(targetWeightKg),
          activityLevel,
          objective,
          macroOverride,
          ...(macroOverride
            ? {
                calorieTarget: Number(calorieTarget),
                proteinTargetG: Number(proteinTargetG),
                carbsTargetG: Number(carbsTargetG),
                fatTargetG: Number(fatTargetG),
              }
            : {}),
        }),
      });
      setSavedNotice("Profile and nutrition targets saved to local SQLite.");
      if (onSaved) onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="prof-name">Profile Name</Label>
          <Input
            id="prof-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-age">Age (years)</Label>
          <Input
            id="prof-age"
            type="number"
            min={13}
            max={110}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-sex">Sex (for BMR formula)</Label>
          <select
            id="prof-sex"
            value={sex}
            onChange={(e) => setSex(e.target.value as SexOption)}
            className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="unspecified">Prefer not to specify (midpoint)</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-height">Height (cm)</Label>
          <Input
            id="prof-height"
            type="number"
            step="0.5"
            min={90}
            max={250}
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-weight">Current Weight (kg)</Label>
          <Input
            id="prof-weight"
            type="number"
            step="0.1"
            min={25}
            max={350}
            value={currentWeightKg}
            onChange={(e) => setCurrentWeightKg(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-target-weight">Target Weight (kg)</Label>
          <Input
            id="prof-target-weight"
            type="number"
            step="0.1"
            min={25}
            max={350}
            value={targetWeightKg}
            onChange={(e) => setTargetWeightKg(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
          <Label htmlFor="prof-activity">Activity Level</Label>
          <select
            id="prof-activity"
            value={activityLevel}
            onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
            className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="sedentary">Sedentary (desk job, little exercise)</option>
            <option value="light">Lightly Active (1-3 days/week)</option>
            <option value="moderate">Moderately Active (3-5 days/week)</option>
            <option value="active">Very Active (6-7 days/week)</option>
            <option value="very_active">Athlete / Physical job</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-objective">Fitness Objective</Label>
          <select
            id="prof-objective"
            value={objective}
            onChange={(e) => setObjective(e.target.value as FitnessObjective)}
            className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="lose">Lose weight (moderate deficit)</option>
            <option value="maintain">Maintain weight</option>
            <option value="gain">Gain weight (lean surplus)</option>
          </select>
        </div>
      </div>

      {/* Live Mifflin-St Jeor Estimate Preview */}
      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Sparkles className="h-4 w-4" />
            <span>Estimated Mifflin-St Jeor Targets (Guidance Only)</span>
          </div>
          <span className="text-xs text-muted-foreground">
            Not medical advice
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="rounded-xl bg-background/60 p-2.5">
            <div className="text-[11px] text-muted-foreground">BMR</div>
            <div className="text-base font-bold tabular-nums">{preview.bmr} kcal</div>
          </div>
          <div className="rounded-xl bg-background/60 p-2.5">
            <div className="text-[11px] text-muted-foreground">TDEE</div>
            <div className="text-base font-bold tabular-nums">{preview.tdee} kcal</div>
          </div>
          <div className="rounded-xl bg-background/60 p-2.5 border border-primary/30">
            <div className="text-[11px] text-primary">Suggested Goal</div>
            <div className="text-base font-bold tabular-nums text-primary">
              {preview.calorieTarget} kcal
            </div>
          </div>
          <div className="rounded-xl bg-background/60 p-2.5">
            <div className="text-[11px] text-muted-foreground">Protein / Fat</div>
            <div className="text-sm font-semibold tabular-nums">
              {preview.proteinTargetG}g / {preview.fatTargetG}g
            </div>
          </div>
          <div className="rounded-xl bg-background/60 p-2.5 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-muted-foreground">Carbs</div>
            <div className="text-sm font-semibold tabular-nums">
              {preview.carbsTargetG}g
            </div>
          </div>
        </div>

        {preview.deficitNote && (
          <p className="text-xs text-amber-400">{preview.deficitNote}</p>
        )}
      </div>

      {/* Optional Manual Override */}
      <div className="rounded-2xl border border-border p-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">Manual Target Override</div>
            <div className="text-xs text-muted-foreground">
              Customize your daily calorie and macro targets manually.
            </div>
          </div>
          <Switch
            checked={macroOverride}
            onCheckedChange={(checked) => {
              setMacroOverride(checked);
              if (checked && !initialProfile?.macroOverride) {
                setCalorieTarget(String(preview.calorieTarget));
                setProteinTargetG(String(preview.proteinTargetG));
                setCarbsTargetG(String(preview.carbsTargetG));
                setFatTargetG(String(preview.fatTargetG));
              }
            }}
          />
        </div>

        {macroOverride && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="ovr-kcal">Calories (kcal)</Label>
              <Input
                id="ovr-kcal"
                type="number"
                min={1000}
                max={8000}
                value={calorieTarget}
                onChange={(e) => setCalorieTarget(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ovr-prot">Protein (g)</Label>
              <Input
                id="ovr-prot"
                type="number"
                min={20}
                max={500}
                value={proteinTargetG}
                onChange={(e) => setProteinTargetG(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ovr-carbs">Carbs (g)</Label>
              <Input
                id="ovr-carbs"
                type="number"
                min={20}
                max={900}
                value={carbsTargetG}
                onChange={(e) => setCarbsTargetG(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ovr-fat">Fat (g)</Label>
              <Input
                id="ovr-fat"
                type="number"
                min={15}
                max={400}
                value={fatTargetG}
                onChange={(e) => setFatTargetG(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <Button
        type="submit"
        disabled={saving}
        className={compact ? "w-full sm:w-auto h-10 rounded-xl" : "w-full sm:w-auto h-11 px-6 rounded-xl font-semibold"}
      >
        {saving ? "Saving..." : initialProfile ? "Update Profile & Targets" : "Create Profile & Start Tracking"}
      </Button>
    </form>
  );
}

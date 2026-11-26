"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useApp, type ThemeMode } from "@/components/app-context";
import { ProfileForm } from "@/components/profile-form";
import { getTodayDateStr, triggerTextDownload } from "@/lib/client-utils";
import {
  exportMealsToCsvString,
  exportStoreToJsonString,
  exportWeightsToCsvString,
} from "@/lib/storage";

interface VerifiedModelOption {
  id: string;
  label: string;
  note: string;
}

export default function SettingsPage() {
  const {
    store,
    todayStr,
    language,
    theme,
    weightUnit,
    serverAIConfig,
    saveProfile,
    updatePreferences,
    resetQuotaFlag,
    clearAllHistory,
    importBackupJson,
    refreshServerAiStatus,
    t,
  } = useApp();

  const [verifiedModels, setVerifiedModels] = useState<VerifiedModelOption[]>(
    []
  );
  const [liveModels, setLiveModels] = useState<
    Array<{ name: string; displayName?: string }>
  >([]);
  const [aiTestMsg, setAiTestMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  const [waterTargetInput, setWaterTargetInput] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ai/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.verifiedFreeTierModels) {
          setVerifiedModels(data.verifiedFreeTierModels);
        }
      })
      .catch(() => null);
  }, []);

  async function runAiAction(
    action: "test_gemini" | "test_ollama" | "list_gemini_models"
  ) {
    setTestingAi(true);
    setAiTestMsg(null);
    try {
      const res = await fetch("/api/ai/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          model:
            action === "test_ollama"
              ? store.preferences.ollamaModel
              : store.preferences.geminiModel,
          endpoint: store.preferences.ollamaEndpoint,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiTestMsg({ ok: false, text: data?.error || "Test failed" });
        return;
      }

      if (action === "list_gemini_models") {
        setLiveModels(data.models || []);
        setAiTestMsg({
          ok: true,
          text: `Discovered ${data.models?.length || 0} Free-Tier-eligible Flash/Gemma model(s).`,
        });
      } else {
        setAiTestMsg({ ok: true, text: data.message });
      }
      await refreshServerAiStatus();
    } catch {
      setAiTestMsg({ ok: false, text: "Network error reaching AI route." });
    } finally {
      setTestingAi(false);
    }
  }

  function handleExportJson() {
    const json = exportStoreToJsonString(store);
    triggerTextDownload(
      json,
      `caloriepulse-backup-${todayStr || getTodayDateStr()}.json`,
      "application/json;charset=utf-8"
    );
    setStatusMsg("JSON backup exported.");
  }

  function handleExportMealsCsv() {
    const csv = exportMealsToCsvString(store);
    triggerTextDownload(
      csv,
      `caloriepulse-meals-${todayStr || getTodayDateStr()}.csv`,
      "text/csv;charset=utf-8"
    );
    setStatusMsg("Meals CSV exported.");
  }

  function handleExportWeightCsv() {
    const csv = exportWeightsToCsvString(store);
    triggerTextDownload(
      csv,
      `caloriepulse-weight-${todayStr || getTodayDateStr()}.csv`,
      "text/csv;charset=utf-8"
    );
    setStatusMsg("Weight CSV exported.");
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      importBackupJson(text);
      setStatusMsg("Browser backup restored and validated successfully.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to restore backup file"
      );
    }
  }

  const prefs = store.preferences;
  const telemetry = store.aiTelemetry;
  const localRequestsToday =
    telemetry.localRequestsDate === (todayStr || getTodayDateStr())
      ? telemetry.localRequestsToday
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.nav.settings}</h1>
        <p className="text-sm text-muted-foreground">
          Daily targets, Zero-Cost Gemini configuration, browser localStorage
          backups, and preferences.
        </p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Personal Profile & Calorie Targets */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Personal Profile &amp; Nutrition Targets
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm
            key={
              store.profile
                ? `${store.profile.age}-${store.profile.calorieTarget}`
                : "new"
            }
            initialProfile={store.profile}
            onSaveProfile={saveProfile}
            compact
          />
        </CardContent>
      </Card>

      {/* AI Provider Settings — Stateless Zero Cost */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Cpu className="h-5 w-5 text-primary" />
              <span>AI Food Recognition Settings (Zero-Cost Policy)</span>
            </CardTitle>
            <Badge
              variant={telemetry.quotaExhausted ? "destructive" : "secondary"}
            >
              {telemetry.quotaExhausted
                ? "Gemini Quota Reached (Paused)"
                : prefs.activeProvider === "GEMINI"
                  ? serverAIConfig?.geminiConfigured
                    ? "Gemini Free Tier Ready"
                    : "Gemini Key Missing on Server"
                  : prefs.activeProvider === "OLLAMA"
                    ? "Ollama Optional Local"
                    : "Manual Mode"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            <code>GEMINI_API_KEY</code> is configured solely in server
            environment variables (<code>.env.local</code> or Vercel Environment
            Variables) — never stored in <code>localStorage</code> or client
            bundles.
          </p>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-muted/40 p-3">
              <div className="text-[11px] text-muted-foreground">
                Active Provider
              </div>
              <div className="text-sm font-semibold mt-0.5">
                {prefs.activeProvider}
              </div>
            </div>
            <div className="rounded-2xl bg-muted/40 p-3">
              <div className="text-[11px] text-muted-foreground">
                Local Scans (Today / Total)
              </div>
              <div className="text-sm font-semibold tabular-nums mt-0.5">
                {localRequestsToday} / {telemetry.localRequestsTotal}
              </div>
            </div>
            <div className="rounded-2xl bg-muted/40 p-3">
              <div className="text-[11px] text-muted-foreground">
                Last Success
              </div>
              <div className="text-xs font-medium mt-0.5">
                {telemetry.lastSuccessAt
                  ? new Date(telemetry.lastSuccessAt).toLocaleString()
                  : "None yet"}
              </div>
            </div>
            <div className="rounded-2xl bg-muted/40 p-3">
              <div className="text-[11px] text-muted-foreground">
                Server Gemini Key
              </div>
              <div className="text-sm font-semibold mt-0.5">
                {serverAIConfig?.geminiConfigured ? "Configured" : "Not set"}
              </div>
            </div>
          </div>

          {telemetry.lastError && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
              <div className="font-semibold">
                Recent Error ({telemetry.lastErrorCode || "AI_ERROR"}):
              </div>
              <div>{telemetry.lastError}</div>
            </div>
          )}

          {serverAIConfig?.quotaNotice && (
            <p className="text-[11px] text-muted-foreground">
              {serverAIConfig.quotaNotice}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Active AI Mode</Label>
              <select
                value={prefs.activeProvider}
                onChange={(e) =>
                  updatePreferences({
                    activeProvider: e.target.value as
                      | "GEMINI"
                      | "OLLAMA"
                      | "MANUAL",
                  })
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="GEMINI">Gemini Free Tier (Recommended)</option>
                <option value="OLLAMA">Ollama Local AI (Local Only)</option>
                <option value="MANUAL">Manual Entry Only (No AI)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Gemini Free Tier Model ID</Label>
              <select
                value={
                  verifiedModels.some((m) => m.id === prefs.geminiModel)
                    ? prefs.geminiModel
                    : "__custom__"
                }
                onChange={(e) => {
                  if (e.target.value !== "__custom__") {
                    updatePreferences({ geminiModel: e.target.value });
                  }
                }}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {verifiedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                {!verifiedModels.some((m) => m.id === prefs.geminiModel) && (
                  <option value="__custom__">Custom ({prefs.geminiModel})</option>
                )}
              </select>
              <Input
                value={prefs.geminiModel}
                onChange={(e) =>
                  updatePreferences({ geminiModel: e.target.value })
                }
                placeholder="gemini-3.8-flash"
                className="h-8 text-xs mt-1"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Ollama Local Endpoint &amp; Model (Optional)</Label>
              <Input
                value={prefs.ollamaEndpoint}
                onChange={(e) =>
                  updatePreferences({ ollamaEndpoint: e.target.value })
                }
                placeholder="http://127.0.0.1:11434"
                className="h-9 text-xs"
              />
              <Input
                value={prefs.ollamaModel}
                onChange={(e) =>
                  updatePreferences({ ollamaModel: e.target.value })
                }
                placeholder="llava"
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          {liveModels.length > 0 && (
            <div className="rounded-2xl border border-border bg-muted/30 p-3 space-y-2">
              <div className="text-xs font-medium">
                Live Free-Tier-Eligible Models Returned by Server Key:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {liveModels.map((m) => (
                  <Button
                    key={m.name}
                    type="button"
                    size="xs"
                    variant={
                      prefs.geminiModel === m.name ? "default" : "outline"
                    }
                    onClick={() => updatePreferences({ geminiModel: m.name })}
                  >
                    {m.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {aiTestMsg && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                aiTestMsg.ok
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-destructive/40 bg-destructive/10 text-destructive"
              }`}
            >
              {aiTestMsg.text}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={testingAi}
              onClick={() => runAiAction("test_gemini")}
              className="rounded-xl"
            >
              Test Gemini Connection
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={testingAi}
              onClick={() => runAiAction("list_gemini_models")}
              className="rounded-xl"
            >
              Discover Gemini Models
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={testingAi}
              onClick={() => runAiAction("test_ollama")}
              className="rounded-xl"
            >
              Test Local Ollama
            </Button>
            {telemetry.quotaExhausted && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  resetQuotaFlag();
                  setStatusMsg("Quota pause flag cleared.");
                }}
                className="rounded-xl gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reset Quota Pause</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Display Preferences */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Display, Units &amp; Goals
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label>Language</Label>
              <select
                value={language}
                onChange={(e) =>
                  updatePreferences({
                    language: e.target.value as "en" | "ms",
                  })
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="en">English</option>
                <option value="ms">Bahasa Melayu</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Theme</Label>
              <select
                value={theme}
                onChange={(e) =>
                  updatePreferences({ theme: e.target.value as ThemeMode })
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="dark">Dark (Default)</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Weight Units</Label>
              <select
                value={weightUnit}
                onChange={(e) =>
                  updatePreferences({
                    weightUnit: e.target.value as "kg" | "lb",
                  })
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Daily Water Target (ml)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={500}
                  max={10000}
                  value={waterTargetInput ?? String(prefs.waterTargetMl)}
                  onChange={(e) => setWaterTargetInput(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const val = Number(waterTargetInput ?? prefs.waterTargetMl);
                    if (val >= 500) {
                      updatePreferences({ waterTargetMl: Math.round(val) });
                      setWaterTargetInput(null);
                      setStatusMsg("Water target updated.");
                    }
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border p-3">
            <div>
              <div className="text-sm font-medium">
                Add Exercise Calories to Daily Food Target
              </div>
              <div className="text-xs text-muted-foreground">
                Off by default to keep food intake and exercise separate.
              </div>
            </div>
            <Switch
              checked={prefs.subtractExerciseCalories}
              onCheckedChange={(checked) =>
                updatePreferences({ subtractExerciseCalories: checked })
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Browser Backup, Export & Clear History */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-primary" />
            <span>Browser Storage Backup, Export &amp; History Management</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Your daily logs are stored exclusively in this browser&apos;s{" "}
            <code>localStorage</code> and are never sent to Gemini or saved in a
            remote database.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleExportJson}
              className="gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4" />
              <span>Export JSON Backup</span>
            </Button>

            <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-input bg-background px-3.5 text-sm font-medium hover:bg-muted gap-1.5">
              <Upload className="h-4 w-4" />
              <span>Import JSON Backup</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreBackup}
                className="hidden"
              />
            </label>

            <Button
              type="button"
              variant="outline"
              onClick={handleExportMealsCsv}
              className="gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4" />
              <span>Export Meals CSV</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleExportWeightCsv}
              className="gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4" />
              <span>Export Weight CSV</span>
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                clearAllHistory();
                setStatusMsg("Cleared all food, weight, exercise, and water history.");
              }}
              className="gap-1.5 rounded-xl ml-auto"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear History</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

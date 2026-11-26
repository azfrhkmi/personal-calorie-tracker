"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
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
import {
  ProfileForm,
  type ExistingProfileData,
} from "@/components/profile-form";
import { apiFetch } from "@/lib/client-utils";

interface AIStatusFull {
  activeProvider: "GEMINI" | "OLLAMA" | "MANUAL";
  geminiConfigured: boolean;
  geminiModel: string;
  quotaExhausted: boolean;
  quotaExhaustedAt: string | null;
  ollamaEndpoint: string;
  ollamaModel: string;
  ollamaAvailable: boolean;
  ollamaServerReachable: boolean;
  ollamaInstalledModels: string[];
  ollamaError?: string;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastErrorCode: string | null;
  localRequestsToday: number;
  localRequestsTotal: number;
  quotaNotice: string;
}

interface VerifiedModelOption {
  id: string;
  label: string;
  note: string;
}

export default function SettingsPage() {
  const {
    language,
    setLanguageLocal,
    theme,
    setThemeLocal,
    weightUnit,
    setWeightUnitLocal,
    refreshAppState,
    t,
  } = useApp();

  const [profile, setProfile] = useState<ExistingProfileData | null>(null);
  const [waterTargetMl, setWaterTargetMl] = useState("2500");
  const [subtractExercise, setSubtractExercise] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [hasPinConfigured, setHasPinConfigured] = useState(false);
  const [newPin, setNewPin] = useState("");

  // AI settings
  const [aiStatus, setAiStatus] = useState<AIStatusFull | null>(null);
  const [verifiedModels, setVerifiedModels] = useState<VerifiedModelOption[]>(
    []
  );
  const [liveModels, setLiveModels] = useState<
    Array<{ name: string; displayName?: string }>
  >([]);
  const [activeProvider, setActiveProvider] = useState<
    "GEMINI" | "OLLAMA" | "MANUAL"
  >("GEMINI");
  const [geminiModel, setGeminiModel] = useState("gemini-3.8-flash");
  const [ollamaEndpoint, setOllamaEndpoint] = useState(
    "http://127.0.0.1:11434"
  );
  const [ollamaModel, setOllamaModel] = useState("llava");
  const [aiTestMsg, setAiTestMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  // LAN & local files
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [uploads, setUploads] = useState<
    Array<{ filename: string; sizeBytes: number; createdAt: string }>
  >([]);
  const [uploadsTotalBytes, setUploadsTotalBytes] = useState(0);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAllSettings = useCallback(async () => {
    try {
      const [profRes, appRes, aiRes, healthRes, uploadsRes] = await Promise.all([
        apiFetch<{ profile: ExistingProfileData | null }>("/api/profile"),
        apiFetch<{
          settings: {
            language: "en" | "ms";
            theme: ThemeMode;
            waterTargetMl: number;
            weightUnit: "kg" | "lb";
            subtractExerciseCalories: boolean;
            pinEnabled: boolean;
            hasPinConfigured: boolean;
          };
        }>("/api/settings"),
        apiFetch<{
          status: AIStatusFull;
          verifiedFreeTierModels: VerifiedModelOption[];
        }>("/api/ai/settings"),
        apiFetch<{ lanAddresses: string[] }>("/api/health"),
        apiFetch<{
          files: Array<{
            filename: string;
            sizeBytes: number;
            createdAt: string;
          }>;
          totalBytes: number;
        }>("/api/uploads"),
      ]);

      setProfile(profRes.profile);
      setWaterTargetMl(String(appRes.settings.waterTargetMl));
      setSubtractExercise(appRes.settings.subtractExerciseCalories);
      setPinEnabled(appRes.settings.pinEnabled);
      setHasPinConfigured(appRes.settings.hasPinConfigured);

      setAiStatus(aiRes.status);
      setVerifiedModels(aiRes.verifiedFreeTierModels);
      setActiveProvider(aiRes.status.activeProvider);
      setGeminiModel(aiRes.status.geminiModel);
      setOllamaEndpoint(aiRes.status.ollamaEndpoint);
      setOllamaModel(aiRes.status.ollamaModel);

      setLanAddresses(healthRes.lanAddresses || []);
      setUploads(uploadsRes.files || []);
      setUploadsTotalBytes(uploadsRes.totalBytes || 0);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load settings"
      );
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAllSettings();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAllSettings]);

  async function saveAppPreferences(overrides?: Record<string, unknown>) {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{
        settings: {
          language: "en" | "ms";
          theme: ThemeMode;
          weightUnit: "kg" | "lb";
          pinEnabled: boolean;
          hasPinConfigured: boolean;
        };
      }>("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          theme,
          weightUnit,
          waterTargetMl: Number(waterTargetMl) || 2500,
          subtractExerciseCalories: subtractExercise,
          pinEnabled,
          ...(newPin.trim() ? { newPin: newPin.trim() } : {}),
          ...overrides,
        }),
      });
      setNewPin("");
      setPinEnabled(res.settings.pinEnabled);
      setHasPinConfigured(res.settings.hasPinConfigured);
      setStatusMsg("App preferences saved.");
      await refreshAppState();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save settings"
      );
    }
  }

  async function saveAiSettings(resetQuotaFlag = false) {
    setErrorMsg(null);
    setAiTestMsg(null);
    try {
      const res = await apiFetch<{ status: AIStatusFull }>("/api/ai/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeProvider,
          geminiModel,
          ollamaEndpoint,
          ollamaModel,
          resetQuotaFlag,
        }),
      });
      setAiStatus(res.status);
      setStatusMsg(
        resetQuotaFlag
          ? "AI settings saved and quota pause flag cleared."
          : "AI configuration saved."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update AI settings"
      );
    }
  }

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
          model: action === "test_ollama" ? ollamaModel : geminiModel,
          endpoint: ollamaEndpoint,
        }),
      });
      const data = await res.json();
      if (data.status) setAiStatus(data.status);

      if (!res.ok) {
        setAiTestMsg({ ok: false, text: data?.error || "Test failed" });
        return;
      }

      if (action === "list_gemini_models") {
        setLiveModels(data.models || []);
        setAiTestMsg({
          ok: true,
          text: `Discovered ${data.models?.length || 0} Free-Tier-eligible Flash/Gemma model(s) from Google AI Studio.`,
        });
      } else {
        setAiTestMsg({ ok: true, text: data.message });
      }
    } catch {
      setAiTestMsg({ ok: false, text: "Network error reaching backend." });
    } finally {
      setTestingAi(false);
    }
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await apiFetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      setStatusMsg("SQLite backup restored successfully.");
      await refreshAppState();
      await loadAllSettings();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to restore backup file"
      );
    }
  }

  async function handleDeleteSingleImage(filename: string) {
    await apiFetch(`/api/uploads/${encodeURIComponent(filename)}`, {
      method: "DELETE",
    }).catch(() => null);
    await loadAllSettings();
  }

  async function handleClearAllImages() {
    await apiFetch("/api/uploads", { method: "DELETE" }).catch(() => null);
    setStatusMsg("All locally stored meal images deleted.");
    await loadAllSettings();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.nav.settings}</h1>
        <p className="text-sm text-muted-foreground">
          Profile targets, Zero-Cost AI providers, local SQLite backups, PIN
          security, and iPhone LAN access.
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
            key={profile ? `${profile.age}-${profile.calorieTarget}` : "new"}
            initialProfile={profile}
            compact
            onSaved={async () => {
              await refreshAppState();
              await loadAllSettings();
            }}
          />
        </CardContent>
      </Card>

      {/* AI Provider Settings — Strict Zero Cost */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Cpu className="h-5 w-5 text-primary" />
              <span>AI Food Recognition Settings (Zero-Cost Policy)</span>
            </CardTitle>
            <Badge
              variant={aiStatus?.quotaExhausted ? "destructive" : "secondary"}
            >
              {aiStatus?.quotaExhausted
                ? "Gemini Quota Reached (Paused)"
                : aiStatus?.activeProvider === "GEMINI"
                  ? aiStatus.geminiConfigured
                    ? "Gemini Free Tier Ready"
                    : "Gemini Key Missing"
                  : aiStatus?.activeProvider === "OLLAMA"
                    ? aiStatus.ollamaAvailable
                      ? "Ollama Local Ready"
                      : "Ollama Not Reachable"
                    : "Manual Mode"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            API keys are stored only in <code>.env.local</code> on your laptop —
            never in SQLite or browser storage. Paid models and automatic billing
            fallbacks are strictly disabled.
          </p>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Live Telemetry Panel */}
          {aiStatus && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-muted/40 p-3">
                <div className="text-[11px] text-muted-foreground">
                  Active Provider
                </div>
                <div className="text-sm font-semibold mt-0.5">
                  {aiStatus.activeProvider}
                </div>
              </div>
              <div className="rounded-2xl bg-muted/40 p-3">
                <div className="text-[11px] text-muted-foreground">
                  Local Requests (Today / Total)
                </div>
                <div className="text-sm font-semibold tabular-nums mt-0.5">
                  {aiStatus.localRequestsToday} / {aiStatus.localRequestsTotal}
                </div>
              </div>
              <div className="rounded-2xl bg-muted/40 p-3">
                <div className="text-[11px] text-muted-foreground">
                  Last Success
                </div>
                <div className="text-xs font-medium mt-0.5">
                  {aiStatus.lastSuccessAt
                    ? new Date(aiStatus.lastSuccessAt).toLocaleString()
                    : "None yet"}
                </div>
              </div>
              <div className="rounded-2xl bg-muted/40 p-3">
                <div className="text-[11px] text-muted-foreground">
                  Gemini Key Status
                </div>
                <div className="text-sm font-semibold mt-0.5">
                  {aiStatus.geminiConfigured
                    ? "Configured in .env.local"
                    : "Not set"}
                </div>
              </div>
            </div>
          )}

          {aiStatus?.lastError && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
              <div className="font-semibold">
                Recent Error ({aiStatus.lastErrorCode || "AI_ERROR"}):
              </div>
              <div>{aiStatus.lastError}</div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            {aiStatus?.quotaNotice}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Active AI Mode</Label>
              <select
                value={activeProvider}
                onChange={(e) =>
                  setActiveProvider(
                    e.target.value as "GEMINI" | "OLLAMA" | "MANUAL"
                  )
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="GEMINI">Gemini Free Tier (Cloud Free)</option>
                <option value="OLLAMA">Ollama Local AI (Optional)</option>
                <option value="MANUAL">Manual Entry Only (No AI)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Gemini Free Tier Model ID</Label>
              <select
                value={
                  verifiedModels.some((m) => m.id === geminiModel)
                    ? geminiModel
                    : "__custom__"
                }
                onChange={(e) => {
                  if (e.target.value !== "__custom__") {
                    setGeminiModel(e.target.value);
                  }
                }}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {verifiedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                {!verifiedModels.some((m) => m.id === geminiModel) && (
                  <option value="__custom__">Custom ({geminiModel})</option>
                )}
              </select>
              <Input
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                placeholder="gemini-3.8-flash"
                className="h-8 text-xs mt-1"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Ollama Local Endpoint &amp; Vision Model</Label>
              <Input
                value={ollamaEndpoint}
                onChange={(e) => setOllamaEndpoint(e.target.value)}
                placeholder="http://127.0.0.1:11434"
                className="h-9 text-xs"
              />
              <Input
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                placeholder="llava"
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          {liveModels.length > 0 && (
            <div className="rounded-2xl border border-border bg-muted/30 p-3 space-y-2">
              <div className="text-xs font-medium">
                Live Models Returned by Your Gemini Key (Click to select):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {liveModels.map((m) => (
                  <Button
                    key={m.name}
                    type="button"
                    size="xs"
                    variant={geminiModel === m.name ? "default" : "outline"}
                    onClick={() => setGeminiModel(m.name)}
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
              onClick={() => saveAiSettings(false)}
              className="rounded-xl"
            >
              Save AI Configuration
            </Button>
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
              Test Ollama Connection
            </Button>
            {aiStatus?.quotaExhausted && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => saveAiSettings(true)}
                className="rounded-xl gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reset Quota Pause</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Preferences & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Display, Units &amp; Goals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Language</Label>
                <select
                  value={language}
                  onChange={(e) => {
                    const lang = e.target.value as "en" | "ms";
                    setLanguageLocal(lang);
                  }}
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
                  onChange={(e) => setThemeLocal(e.target.value as ThemeMode)}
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
                    setWeightUnitLocal(e.target.value as "kg" | "lb")
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="kg">Kilograms (kg)</option>
                  <option value="lb">Pounds (lb)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Daily Water Target (ml)</Label>
                <Input
                  type="number"
                  min={500}
                  max={10000}
                  value={waterTargetMl}
                  onChange={(e) => setWaterTargetMl(e.target.value)}
                />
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
                checked={subtractExercise}
                onCheckedChange={setSubtractExercise}
              />
            </div>

            <Button
              type="button"
              onClick={() => saveAppPreferences()}
              className="rounded-xl"
            >
              Save Preferences
            </Button>
          </CardContent>
        </Card>

        {/* PIN Security & LAN iPhone Access */}
        <Card className="glass-surface rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Security &amp; iPhone Wi-Fi Access</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-border p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" />
                  <div>
                    <div className="text-sm font-medium">
                      Single-User PIN Protection
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Recommended when sharing over home Wi-Fi.
                    </div>
                  </div>
                </div>
                <Switch
                  checked={pinEnabled}
                  onCheckedChange={setPinEnabled}
                />
              </div>
              <div className="flex gap-2">
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder={
                    hasPinConfigured
                      ? "Enter new 4-8 digit PIN (optional)"
                      : "Set 4-8 digit PIN"
                  }
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => saveAppPreferences()}
                >
                  Apply PIN
                </Button>
              </div>
            </div>

            <div className="rounded-2xl bg-muted/40 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Smartphone className="h-4 w-4 text-sky-400" />
                <span>Open on iPhone Safari (Same Wi-Fi)</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Start server with <code>npm run dev:lan</code>, then open:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {lanAddresses.length === 0 ? (
                  <code className="text-xs">http://&lt;laptop-ip&gt;:3000</code>
                ) : (
                  lanAddresses.map((ip) => (
                    <code
                      key={ip}
                      className="rounded-lg bg-background px-2.5 py-1 text-xs font-mono border border-border"
                    >
                      http://{ip}:3000
                    </code>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Backup, Export & Local Images */}
      <Card className="glass-surface rounded-3xl">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-primary" />
            <span>SQLite Backup, Export &amp; Local Photo Storage</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <a href="/api/backup">
              <Button variant="outline" className="gap-1.5 rounded-xl">
                <Download className="h-4 w-4" />
                <span>Download Full Backup (.json)</span>
              </Button>
            </a>
            <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-input bg-background px-3.5 text-sm font-medium hover:bg-muted gap-1.5">
              <Upload className="h-4 w-4" />
              <span>Restore Backup (.json)</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreBackup}
                className="hidden"
              />
            </label>
            <a href="/api/export?format=csv&type=all">
              <Button variant="outline" className="gap-1.5 rounded-xl">
                <Download className="h-4 w-4" />
                <span>Export Meals CSV</span>
              </Button>
            </a>
            <a href="/api/export?format=csv&type=weight">
              <Button variant="outline" className="gap-1.5 rounded-xl">
                <Download className="h-4 w-4" />
                <span>Export Weight CSV</span>
              </Button>
            </a>
            <a href="/api/export?format=json">
              <Button variant="outline" className="gap-1.5 rounded-xl">
                <Download className="h-4 w-4" />
                <span>Export All JSON</span>
              </Button>
            </a>
          </div>

          <div className="rounded-2xl border border-border p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium">
                  Locally Stored Meal Photos ({uploads.length})
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  Total disk usage: {Math.round(uploadsTotalBytes / 1024)} KB in{" "}
                  <code>data/uploads/</code>
                </div>
              </div>
              {uploads.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleClearAllImages}
                  className="rounded-xl gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete All Photos</span>
                </Button>
              )}
            </div>

            {uploads.length > 0 && (
              <div className="divide-y divide-border max-h-40 overflow-y-auto">
                {uploads.map((f) => (
                  <div
                    key={f.filename}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono truncate">{f.filename}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-muted-foreground tabular-nums">
                        {Math.round(f.sizeBytes / 1024)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSingleImage(f.filename)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

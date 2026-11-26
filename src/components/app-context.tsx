"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getDictionary, type Dictionary, type Language } from "@/lib/i18n";
import {
  flushOfflineMealQueue,
  getOfflineMealQueue,
  getTodayDateStr,
} from "@/lib/client-utils";

export type ThemeMode = "dark" | "light" | "system";

interface AppContextValue {
  selectedDate: string;
  todayStr: string;
  setSelectedDate: (date: string) => void;
  language: Language;
  setLanguageLocal: (lang: Language) => void;
  theme: ThemeMode;
  setThemeLocal: (theme: ThemeMode) => void;
  weightUnit: "kg" | "lb";
  setWeightUnitLocal: (unit: "kg" | "lb") => void;
  waterTargetMl: number;
  hasProfile: boolean;
  pinEnabled: boolean;
  pinUnlocked: boolean;
  isOnline: boolean;
  offlineQueueCount: number;
  t: Dictionary;
  refreshAppState: () => Promise<void>;
  setPinUnlockedState: (unlocked: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [todayStr, setTodayStr] = useState<string>("");
  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [weightUnit, setWeightUnit] = useState<"kg" | "lb">("kg");
  const [waterTargetMl, setWaterTargetMl] = useState<number>(2500);
  const [hasProfile, setHasProfile] = useState<boolean>(true);
  const [pinEnabled, setPinEnabled] = useState<boolean>(false);
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(0);

  const applyThemeClass = useCallback((mode: ThemeMode) => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const useDark = mode === "dark" || (mode === "system" && prefersDark);
    root.classList.toggle("dark", useDark);
  }, []);

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme, applyThemeClass]);

  const refreshAppState = useCallback(async () => {
    try {
      const healthRes = await fetch("/api/health", { cache: "no-store" });
      if (!healthRes.ok) return;
      const health = await healthRes.json();
      setHasProfile(Boolean(health.hasProfile));
      setPinEnabled(Boolean(health.pinEnabled));
      setPinUnlocked(Boolean(health.pinUnlocked));

      if (health.pinUnlocked) {
        const settingsRes = await fetch("/api/settings", { cache: "no-store" });
        if (settingsRes.ok) {
          const { settings } = await settingsRes.json();
          if (settings) {
            setLanguage(settings.language === "ms" ? "ms" : "en");
            setTheme(
              ["dark", "light", "system"].includes(settings.theme)
                ? settings.theme
                : "dark"
            );
            setWeightUnit(settings.weightUnit === "lb" ? "lb" : "kg");
            setWaterTargetMl(settings.waterTargetMl || 2500);
          }
        }
      }
    } catch {
      // Offline or startup race; retain current UI defaults cleanly
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const today = getTodayDateStr();
      setTodayStr(today);
      setSelectedDate((prev) => prev || today);
      void refreshAppState();
      if (typeof window !== "undefined") {
        setIsOnline(navigator.onLine);
        setOfflineQueueCount(getOfflineMealQueue().length);
      }
    }, 0);

    if (typeof window !== "undefined") {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => null);
      }

      const handleOnline = async () => {
        setIsOnline(true);
        const synced = await flushOfflineMealQueue();
        setOfflineQueueCount(getOfflineMealQueue().length);
        if (synced > 0) {
          window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
        }
      };
      const handleOffline = () => setIsOnline(false);
      const handleQueue = () =>
        setOfflineQueueCount(getOfflineMealQueue().length);
      const handlePinReq = () => setPinUnlocked(false);

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      window.addEventListener("caloriepulse:offline-queue", handleQueue);
      window.addEventListener("caloriepulse:pin-required", handlePinReq);

      return () => {
        clearTimeout(timer);
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("caloriepulse:offline-queue", handleQueue);
        window.removeEventListener("caloriepulse:pin-required", handlePinReq);
      };
    }

    return () => clearTimeout(timer);
  }, [refreshAppState]);

  const value = useMemo<AppContextValue>(
    () => ({
      selectedDate,
      todayStr,
      setSelectedDate,
      language,
      setLanguageLocal: setLanguage,
      theme,
      setThemeLocal: setTheme,
      weightUnit,
      setWeightUnitLocal: setWeightUnit,
      waterTargetMl,
      hasProfile,
      pinEnabled,
      pinUnlocked,
      isOnline,
      offlineQueueCount,
      t: getDictionary(language),
      refreshAppState,
      setPinUnlockedState: setPinUnlocked,
    }),
    [
      selectedDate,
      todayStr,
      language,
      theme,
      weightUnit,
      waterTargetMl,
      hasProfile,
      pinEnabled,
      pinUnlocked,
      isOnline,
      offlineQueueCount,
      refreshAppState,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}

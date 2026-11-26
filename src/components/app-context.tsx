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
import { getTodayDateStr } from "@/lib/client-utils";
import { round1 } from "@/lib/calculations";
import {
  addExerciseToStore,
  addMealToStore,
  clearAllHistoryInStore,
  clearDayMealsInStore,
  createEmptyStore,
  deleteMealItemFromStore,
  getAllCatalogFoods,
  importStoreFromJsonString,
  loadStoreFromBackend,
  makeLocalId,
  saveStoreToBackend,
  updateMealItemInStore,
  upsertProfileInStore,
  type CalorieTrackerStore,
  type LocalMeal,
  type LocalMealItem,
  type LocalPreferences,
  type MealCategory,
} from "@/lib/storage";
import type { NutritionFoodItem } from "@/lib/nutrition-catalog";

export type ThemeMode = "dark" | "light" | "system";

export interface ServerAIConfigInfo {
  geminiConfigured: boolean;
  defaultGeminiModel: string;
  defaultOllamaEndpoint: string;
  defaultOllamaModel: string;
  quotaNotice: string;
}

interface AppContextValue {
  store: CalorieTrackerStore;
  hydrated: boolean;
  selectedDate: string;
  todayStr: string;
  setSelectedDate: (date: string) => void;
  language: Language;
  theme: ThemeMode;
  weightUnit: "kg" | "lb";
  waterTargetMl: number;
  hasProfile: boolean;
  catalogFoods: NutritionFoodItem[];
  serverAIConfig: ServerAIConfigInfo | null;
  t: Dictionary;
  // Store mutators (client-side localStorage only)
  saveProfile: (input: Parameters<typeof upsertProfileInStore>[1]) => void;
  addMeal: (input: {
    dateStr: string;
    category: MealCategory;
    timeStr: string;
    notes?: string | null;
    aiUsed?: boolean;
    aiProvider?: "GEMINI" | "OLLAMA" | "MANUAL" | null;
    items: Array<Omit<LocalMealItem, "id"> & { id?: string }>;
  }) => void;
  updateMealItem: (
    mealId: string,
    itemId: string,
    patch: Parameters<typeof updateMealItemInStore>[3]
  ) => void;
  deleteMealItem: (mealId: string, itemId: string) => void;
  clearDayMeals: (dateStr: string) => void;
  clearAllHistory: () => void;
  addCustomFood: (
    food: Omit<NutritionFoodItem, "id" | "isCustom">
  ) => NutritionFoodItem;
  saveMealPreset: (meal: LocalMeal) => void;
  logSavedMeal: (savedId: string, dateStr: string, timeStr: string, category: MealCategory) => void;
  deleteSavedMeal: (savedId: string) => void;
  addWeight: (input: { dateStr: string; weightKg: number; note?: string | null }) => void;
  updateWeight: (id: string, patch: { dateStr: string; weightKg: number; note?: string | null }) => void;
  deleteWeight: (id: string) => void;
  addMeasurement: (input: {
    dateStr: string;
    waistCm?: number | null;
    chestCm?: number | null;
    hipsCm?: number | null;
    armsCm?: number | null;
    thighsCm?: number | null;
  }) => void;
  deleteMeasurement: (id: string) => void;
  addExercise: (input: Parameters<typeof addExerciseToStore>[1]) => void;
  updateExercise: (
    id: string,
    patch: { name: string; durationMin: number; estimatedCalories: number }
  ) => void;
  deleteExercise: (id: string) => void;
  addWater: (input: { dateStr: string; timeStr: string; amountMl: number }) => void;
  deleteWater: (id: string) => void;
  updatePreferences: (patch: Partial<LocalPreferences>) => void;
  recordAiOutcome: (outcome: {
    ok: boolean;
    isQuotaError?: boolean;
    errorMessage?: string;
    errorCode?: string;
    countRequest?: boolean;
  }) => void;
  resetQuotaFlag: () => void;
  importBackupJson: (rawJson: string) => void;
  refreshServerAiStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<CalorieTrackerStore>(() =>
    createEmptyStore()
  );
  const [hydrated, setHydrated] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [todayStr, setTodayStr] = useState<string>("");
  const [serverAIConfig, setServerAIConfig] =
    useState<ServerAIConfigInfo | null>(null);

  const commitStore = useCallback(
    (updater: (prev: CalorieTrackerStore) => CalorieTrackerStore) => {
      setStore((prev) => {
        const next = updater(prev);
        saveStoreToBackend(next);
        return next;
      });
    },
    []
  );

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
    applyThemeClass(store.preferences.theme);
  }, [store.preferences.theme, applyThemeClass]);

  const refreshServerAiStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/settings", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        serverConfig?: ServerAIConfigInfo;
      };
      if (json.serverConfig) {
        setServerAIConfig(json.serverConfig);
      }
    } catch {
      // Offline or unreachable; UI remains functional in Manual mode
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const loaded = loadStoreFromBackend();
      const today = getTodayDateStr();
      setStore(loaded);
      setTodayStr(today);
      setSelectedDate((prev) => prev || today);
      setHydrated(true);
      void refreshServerAiStatus();
    }, 0);

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }

    return () => clearTimeout(timer);
  }, [refreshServerAiStatus]);

  const saveProfile = useCallback(
    (input: Parameters<typeof upsertProfileInStore>[1]) => {
      commitStore((prev) => upsertProfileInStore(prev, input));
    },
    [commitStore]
  );

  const addMeal = useCallback(
    (input: {
      dateStr: string;
      category: MealCategory;
      timeStr: string;
      notes?: string | null;
      aiUsed?: boolean;
      aiProvider?: "GEMINI" | "OLLAMA" | "MANUAL" | null;
      items: Array<Omit<LocalMealItem, "id"> & { id?: string }>;
    }) => {
      commitStore((prev) => addMealToStore(prev, input));
    },
    [commitStore]
  );

  const updateMealItem = useCallback(
    (
      mealId: string,
      itemId: string,
      patch: Parameters<typeof updateMealItemInStore>[3]
    ) => {
      commitStore((prev) => updateMealItemInStore(prev, mealId, itemId, patch));
    },
    [commitStore]
  );

  const deleteMealItem = useCallback(
    (mealId: string, itemId: string) => {
      commitStore((prev) => deleteMealItemFromStore(prev, mealId, itemId));
    },
    [commitStore]
  );

  const clearDayMeals = useCallback(
    (dateStr: string) => {
      commitStore((prev) => clearDayMealsInStore(prev, dateStr));
    },
    [commitStore]
  );

  const clearAllHistory = useCallback(() => {
    commitStore((prev) => clearAllHistoryInStore(prev));
  }, [commitStore]);

  const addCustomFood = useCallback(
    (food: Omit<NutritionFoodItem, "id" | "isCustom">) => {
      const created: NutritionFoodItem = {
        ...food,
        id: makeLocalId("food"),
        isCustom: true,
      };
      commitStore((prev) => ({
        ...prev,
        customFoods: [created, ...prev.customFoods],
      }));
      return created;
    },
    [commitStore]
  );

  const saveMealPreset = useCallback(
    (meal: LocalMeal) => {
      const presetName = `${meal.category} (${meal.items
        .map((i) => i.foodName)
        .slice(0, 2)
        .join(" + ")})`.slice(0, 80);
      commitStore((prev) => ({
        ...prev,
        savedMeals: [
          {
            id: makeLocalId("saved"),
            name: presetName,
            category: meal.category,
            items: meal.items.map(({ id: _omit, ...rest }) => {
              void _omit;
              return rest;
            }),
            totalCalories: Math.round(
              meal.items.reduce((acc, i) => acc + i.calories, 0)
            ),
            totalProteinG: round1(
              meal.items.reduce((acc, i) => acc + i.proteinG, 0)
            ),
            totalCarbsG: round1(
              meal.items.reduce((acc, i) => acc + i.carbsG, 0)
            ),
            totalFatG: round1(meal.items.reduce((acc, i) => acc + i.fatG, 0)),
            useCount: 0,
          },
          ...prev.savedMeals,
        ],
      }));
    },
    [commitStore]
  );

  const logSavedMeal = useCallback(
    (
      savedId: string,
      dateStr: string,
      timeStr: string,
      category: MealCategory
    ) => {
      commitStore((prev) => {
        const found = prev.savedMeals.find((s) => s.id === savedId);
        if (!found) return prev;
        const withMeal = addMealToStore(prev, {
          dateStr,
          timeStr,
          category,
          notes: `Logged from saved meal: ${found.name}`,
          aiUsed: false,
          aiProvider: "MANUAL",
          items: found.items,
        });
        return {
          ...withMeal,
          savedMeals: withMeal.savedMeals.map((s) =>
            s.id === savedId ? { ...s, useCount: s.useCount + 1 } : s
          ),
        };
      });
    },
    [commitStore]
  );

  const deleteSavedMeal = useCallback(
    (savedId: string) => {
      commitStore((prev) => ({
        ...prev,
        savedMeals: prev.savedMeals.filter((s) => s.id !== savedId),
      }));
    },
    [commitStore]
  );

  const addWeight = useCallback(
    (input: { dateStr: string; weightKg: number; note?: string | null }) => {
      commitStore((prev) => {
        const nextWeights = [
          ...prev.weights,
          {
            id: makeLocalId("w"),
            dateStr: input.dateStr,
            weightKg: round1(input.weightKg),
            note: input.note ?? null,
            createdAt: new Date().toISOString(),
          },
        ];
        const latest = [...nextWeights].sort((a, b) =>
          a.dateStr.localeCompare(b.dateStr)
        )[nextWeights.length - 1];
        return {
          ...prev,
          weights: nextWeights,
          profile: prev.profile
            ? { ...prev.profile, currentWeightKg: latest.weightKg }
            : null,
        };
      });
    },
    [commitStore]
  );

  const updateWeight = useCallback(
    (
      id: string,
      patch: { dateStr: string; weightKg: number; note?: string | null }
    ) => {
      commitStore((prev) => ({
        ...prev,
        weights: prev.weights.map((w) =>
          w.id === id
            ? {
                ...w,
                dateStr: patch.dateStr,
                weightKg: round1(patch.weightKg),
                note: patch.note ?? null,
              }
            : w
        ),
      }));
    },
    [commitStore]
  );

  const deleteWeight = useCallback(
    (id: string) => {
      commitStore((prev) => ({
        ...prev,
        weights: prev.weights.filter((w) => w.id !== id),
      }));
    },
    [commitStore]
  );

  const addMeasurement = useCallback(
    (input: {
      dateStr: string;
      waistCm?: number | null;
      chestCm?: number | null;
      hipsCm?: number | null;
      armsCm?: number | null;
      thighsCm?: number | null;
    }) => {
      commitStore((prev) => ({
        ...prev,
        measurements: [
          {
            id: makeLocalId("bm"),
            ...input,
          },
          ...prev.measurements,
        ],
      }));
    },
    [commitStore]
  );

  const deleteMeasurement = useCallback(
    (id: string) => {
      commitStore((prev) => ({
        ...prev,
        measurements: prev.measurements.filter((m) => m.id !== id),
      }));
    },
    [commitStore]
  );

  const addExercise = useCallback(
    (input: Parameters<typeof addExerciseToStore>[1]) => {
      commitStore((prev) => addExerciseToStore(prev, input));
    },
    [commitStore]
  );

  const updateExercise = useCallback(
    (
      id: string,
      patch: { name: string; durationMin: number; estimatedCalories: number }
    ) => {
      commitStore((prev) => ({
        ...prev,
        exercises: prev.exercises.map((e) =>
          e.id === id
            ? {
                ...e,
                name: patch.name,
                durationMin: patch.durationMin,
                estimatedCalories: Math.round(patch.estimatedCalories),
              }
            : e
        ),
      }));
    },
    [commitStore]
  );

  const deleteExercise = useCallback(
    (id: string) => {
      commitStore((prev) => ({
        ...prev,
        exercises: prev.exercises.filter((e) => e.id !== id),
      }));
    },
    [commitStore]
  );

  const addWater = useCallback(
    (input: { dateStr: string; timeStr: string; amountMl: number }) => {
      commitStore((prev) => ({
        ...prev,
        waterEntries: [
          ...prev.waterEntries,
          {
            id: makeLocalId("water"),
            ...input,
          },
        ],
      }));
    },
    [commitStore]
  );

  const deleteWater = useCallback(
    (id: string) => {
      commitStore((prev) => ({
        ...prev,
        waterEntries: prev.waterEntries.filter((w) => w.id !== id),
      }));
    },
    [commitStore]
  );

  const updatePreferences = useCallback(
    (patch: Partial<LocalPreferences>) => {
      commitStore((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ...patch,
        },
      }));
    },
    [commitStore]
  );

  const recordAiOutcome = useCallback(
    (outcome: {
      ok: boolean;
      isQuotaError?: boolean;
      errorMessage?: string;
      errorCode?: string;
      countRequest?: boolean;
    }) => {
      const today = getTodayDateStr();
      commitStore((prev) => {
        const sameDay = prev.aiTelemetry.localRequestsDate === today;
        const inc = outcome.countRequest === false ? 0 : 1;
        return {
          ...prev,
          aiTelemetry: {
            ...prev.aiTelemetry,
            ...(outcome.ok
              ? {
                  lastSuccessAt: new Date().toISOString(),
                  lastError: null,
                  lastErrorCode: null,
                  quotaExhausted: false,
                  quotaExhaustedAt: null,
                }
              : {
                  lastError: outcome.errorMessage ?? "AI request failed",
                  lastErrorCode: outcome.errorCode ?? "AI_ERROR",
                  ...(outcome.isQuotaError
                    ? {
                        quotaExhausted: true,
                        quotaExhaustedAt: new Date().toISOString(),
                      }
                    : {}),
                }),
            localRequestsToday: sameDay
              ? prev.aiTelemetry.localRequestsToday + inc
              : inc,
            localRequestsDate: today,
            localRequestsTotal: prev.aiTelemetry.localRequestsTotal + inc,
          },
        };
      });
    },
    [commitStore]
  );

  const resetQuotaFlag = useCallback(() => {
    commitStore((prev) => ({
      ...prev,
      aiTelemetry: {
        ...prev.aiTelemetry,
        quotaExhausted: false,
        quotaExhaustedAt: null,
        lastError: null,
        lastErrorCode: null,
      },
    }));
  }, [commitStore]);

  const importBackupJson = useCallback(
    (rawJson: string) => {
      const imported = importStoreFromJsonString(rawJson);
      commitStore(() => imported);
    },
    [commitStore]
  );

  const catalogFoods = useMemo(() => getAllCatalogFoods(store), [store]);

  const value = useMemo<AppContextValue>(
    () => ({
      store,
      hydrated,
      selectedDate,
      todayStr,
      setSelectedDate,
      language: store.preferences.language,
      theme: store.preferences.theme,
      weightUnit: store.preferences.weightUnit,
      waterTargetMl: store.preferences.waterTargetMl,
      hasProfile: Boolean(store.profile),
      catalogFoods,
      serverAIConfig,
      t: getDictionary(store.preferences.language),
      saveProfile,
      addMeal,
      updateMealItem,
      deleteMealItem,
      clearDayMeals,
      clearAllHistory,
      addCustomFood,
      saveMealPreset,
      logSavedMeal,
      deleteSavedMeal,
      addWeight,
      updateWeight,
      deleteWeight,
      addMeasurement,
      deleteMeasurement,
      addExercise,
      updateExercise,
      deleteExercise,
      addWater,
      deleteWater,
      updatePreferences,
      recordAiOutcome,
      resetQuotaFlag,
      importBackupJson,
      refreshServerAiStatus,
    }),
    [
      store,
      hydrated,
      selectedDate,
      todayStr,
      catalogFoods,
      serverAIConfig,
      saveProfile,
      addMeal,
      updateMealItem,
      deleteMealItem,
      clearDayMeals,
      clearAllHistory,
      addCustomFood,
      saveMealPreset,
      logSavedMeal,
      deleteSavedMeal,
      addWeight,
      updateWeight,
      deleteWeight,
      addMeasurement,
      deleteMeasurement,
      addExercise,
      updateExercise,
      deleteExercise,
      addWater,
      deleteWater,
      updatePreferences,
      recordAiOutcome,
      resetQuotaFlag,
      importBackupJson,
      refreshServerAiStatus,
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

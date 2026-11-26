"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bookmark,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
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
import {
  apiFetch,
  enqueueOfflineMeal,
  getNowTimeStr,
} from "@/lib/client-utils";
import { calculateNutrientsForPortion, round1 } from "@/lib/calculations";

interface FoodRecord {
  id: number;
  name: string;
  localName: string | null;
  category: string;
  servingName: string;
  servingSizeG: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  source: string;
  isVerified: boolean;
  isCustom: boolean;
  notes: string | null;
}

interface MealItemRecord {
  id: number;
  foodId: number | null;
  foodName: string;
  portionG: number;
  quantityLabel: string | null;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: string;
  isAiEstimate: boolean;
}

interface MealRecord {
  id: number;
  dateStr: string;
  category: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS";
  timeStr: string;
  notes: string | null;
  items: MealItemRecord[];
}

interface SavedMealRecord {
  id: number;
  name: string;
  category: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS";
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  useCount: number;
}

const CATEGORIES: Array<"BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS"> = [
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "SNACKS",
];

function FoodDiaryContent() {
  const { selectedDate, t, isOnline } = useApp();
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get("category");

  const [meals, setMeals] = useState<MealRecord[]>([]);
  const [foods, setFoods] = useState<FoodRecord[]>([]);
  const [savedMeals, setSavedMeals] = useState<SavedMealRecord[]>([]);
  const [query, setQuery] = useState("");
  const [foodCategoryFilter, setFoodCategoryFilter] = useState("ALL");

  const [activeMealCat, setActiveMealCat] = useState<
    "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS"
  >(
    urlCategory === "BREAKFAST" ||
      urlCategory === "LUNCH" ||
      urlCategory === "DINNER" ||
      urlCategory === "SNACKS"
      ? urlCategory
      : "LUNCH"
  );

  // Selected food modal/drawer for portion & logging
  const [selectedFood, setSelectedFood] = useState<FoodRecord | null>(null);
  const [portionG, setPortionG] = useState("100");
  const [mealTime, setMealTime] = useState("12:00");
  const [logging, setLogging] = useState(false);

  // Quick fully-manual food entry (even without catalog item)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPortion, setManualPortion] = useState("100");
  const [manualKcal, setManualKcal] = useState("250");
  const [manualProt, setManualProt] = useState("12");
  const [manualCarbs, setManualCarbs] = useState("30");
  const [manualFat, setManualFat] = useState("8");

  // Create custom food dialog
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [cfName, setCfName] = useState("");
  const [cfLocalName, setCfLocalName] = useState("");
  const [cfCategory, setCfCategory] = useState("Custom");
  const [cfServingName, setCfServingName] = useState("1 serving");
  const [cfServingSize, setCfServingSize] = useState("100");
  const [cfKcal100, setCfKcal100] = useState("150");
  const [cfProt100, setCfProt100] = useState("10");
  const [cfCarbs100, setCfCarbs100] = useState("15");
  const [cfFat100, setCfFat100] = useState("5");

  // Edit existing diary item dialog
  const [editingItem, setEditingItem] = useState<
    (MealItemRecord & { currentCategory: string }) | null
  >(null);
  const [editPortion, setEditPortion] = useState("100");
  const [editFoodName, setEditFoodName] = useState("");
  const [editCategory, setEditCategory] = useState("LUNCH");
  const [editKcal, setEditKcal] = useState("0");
  const [editProt, setEditProt] = useState("0");
  const [editCarbs, setEditCarbs] = useState("0");
  const [editFat, setEditFat] = useState("0");

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDiaryData = useCallback(async () => {
    if (!selectedDate) return;
    try {
      const [mealsRes, foodsRes, savedRes] = await Promise.all([
        apiFetch<{ meals: MealRecord[] }>(
          `/api/meals?date=${encodeURIComponent(selectedDate)}`,
          { cache: "no-store" }
        ),
        apiFetch<{ foods: FoodRecord[] }>("/api/foods", { cache: "no-store" }),
        apiFetch<{ savedMeals: SavedMealRecord[] }>("/api/saved-meals", {
          cache: "no-store",
        }),
      ]);
      setMeals(mealsRes.meals);
      setFoods(foodsRes.foods);
      setSavedMeals(savedRes.savedMeals);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load diary");
    }
  }, [selectedDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDiaryData();
    }, 0);
    const onUpdated = () => {
      void loadDiaryData();
    };
    window.addEventListener("caloriepulse:data-updated", onUpdated);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("caloriepulse:data-updated", onUpdated);
    };
  }, [loadDiaryData]);

  const foodCategories = useMemo(() => {
    const set = new Set<string>(foods.map((f) => f.category));
    return ["ALL", ...Array.from(set)];
  }, [foods]);

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods.filter((f) => {
      if (foodCategoryFilter !== "ALL" && f.category !== foodCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.localName && f.localName.toLowerCase().includes(q)) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [foods, query, foodCategoryFilter]);

  const selectedFoodNutrients = useMemo(() => {
    if (!selectedFood) return null;
    const g = Math.max(1, Number(portionG) || 0);
    return calculateNutrientsForPortion(selectedFood, g);
  }, [selectedFood, portionG]);

  async function logSelectedFood() {
    if (!selectedFood || !selectedFoodNutrients) return;
    setLogging(true);
    setError(null);
    setNotice(null);
    const g = Math.max(1, Number(portionG) || 0);
    const payload = {
      dateStr: selectedDate,
      category: activeMealCat,
      timeStr: mealTime || getNowTimeStr(),
      aiUsed: false,
      aiProvider: "MANUAL",
      items: [
        {
          foodId: selectedFood.id,
          foodName: selectedFood.name,
          portionG: g,
          quantityLabel: `${g}g`,
          calories: selectedFoodNutrients.calories,
          proteinG: selectedFoodNutrients.proteinG,
          carbsG: selectedFoodNutrients.carbsG,
          fatG: selectedFoodNutrients.fatG,
          source: selectedFood.source,
          isAiEstimate: false,
        },
      ],
    };

    try {
      if (!isOnline) {
        enqueueOfflineMeal(payload);
        setNotice(`Offline: queued "${selectedFood.name}" locally.`);
        setSelectedFood(null);
        return;
      }
      await apiFetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNotice(`Added ${selectedFood.name} (${g}g) to ${t.meals[activeMealCat]}.`);
      setSelectedFood(null);
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      if (!navigator.onLine) {
        enqueueOfflineMeal(payload);
        setNotice(`Queued "${selectedFood.name}" offline.`);
        setSelectedFood(null);
      } else {
        setError(err instanceof Error ? err.message : "Failed to log food");
      }
    } finally {
      setLogging(false);
    }
  }

  async function handleManualMealSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const payload = {
      dateStr: selectedDate,
      category: activeMealCat,
      timeStr: getNowTimeStr(),
      aiUsed: false,
      aiProvider: "MANUAL",
      items: [
        {
          foodId: null,
          foodName: manualName.trim(),
          portionG: Math.max(1, Number(manualPortion) || 100),
          quantityLabel: `${manualPortion}g`,
          calories: Math.max(0, Number(manualKcal) || 0),
          proteinG: Math.max(0, Number(manualProt) || 0),
          carbsG: Math.max(0, Number(manualCarbs) || 0),
          fatG: Math.max(0, Number(manualFat) || 0),
          source: "Manual Entry",
          isAiEstimate: false,
        },
      ],
    };

    try {
      if (!isOnline) {
        enqueueOfflineMeal(payload);
        setNotice(`Offline: queued "${manualName}" locally.`);
        setManualOpen(false);
        setManualName("");
        return;
      }
      await apiFetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setManualOpen(false);
      setManualName("");
      setNotice(`Logged ${payload.items[0].foodName}.`);
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add manual entry");
    }
  }

  async function handleCreateCustomFood(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ food: FoodRecord }>("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cfName,
          localName: cfLocalName || null,
          category: cfCategory,
          servingName: cfServingName,
          servingSizeG: Number(cfServingSize) || 100,
          caloriesPer100g: Number(cfKcal100) || 0,
          proteinPer100g: Number(cfProt100) || 0,
          carbsPer100g: Number(cfCarbs100) || 0,
          fatPer100g: Number(cfFat100) || 0,
          source: "User Custom Food",
          isVerified: false,
          isCustom: true,
        }),
      });
      setCustomFoodOpen(false);
      setCfName("");
      setCfLocalName("");
      setNotice(`Saved custom food "${res.food.name}" to local catalog.`);
      await loadDiaryData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create custom food");
    }
  }

  async function handleDeleteItem(id: number) {
    try {
      await apiFetch(`/api/meal-items/${id}`, { method: "DELETE" });
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete item");
    }
  }

  async function handleDuplicateMeal(meal: MealRecord) {
    try {
      await apiFetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          category: meal.category,
          timeStr: getNowTimeStr(),
          notes: "Duplicated meal",
          aiUsed: false,
          aiProvider: "MANUAL",
          items: meal.items.map((i) => ({
            foodId: i.foodId,
            foodName: i.foodName,
            portionG: i.portionG,
            quantityLabel: i.quantityLabel,
            calories: i.calories,
            proteinG: i.proteinG,
            carbsG: i.carbsG,
            fatG: i.fatG,
            source: i.source,
            isAiEstimate: i.isAiEstimate,
          })),
        }),
      });
      setNotice(`Duplicated ${t.meals[meal.category]} meal.`);
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to duplicate meal");
    }
  }

  async function handleSaveMealPreset(meal: MealRecord) {
    const presetName = `${t.meals[meal.category]} (${meal.items
      .map((i) => i.foodName)
      .slice(0, 2)
      .join(" + ")})`;
    try {
      await apiFetch("/api/saved-meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: presetName.slice(0, 80),
          category: meal.category,
          items: meal.items.map((i) => ({
            foodId: i.foodId,
            foodName: i.foodName,
            portionG: i.portionG,
            quantityLabel: i.quantityLabel,
            calories: i.calories,
            proteinG: i.proteinG,
            carbsG: i.carbsG,
            fatG: i.fatG,
            source: i.source,
            isAiEstimate: i.isAiEstimate,
          })),
        }),
      });
      setNotice(`Saved "${presetName}" to Frequent Meals.`);
      await loadDiaryData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save meal preset");
    }
  }

  async function handleLogSavedMeal(id: number) {
    try {
      await apiFetch(`/api/saved-meals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          timeStr: getNowTimeStr(),
          category: activeMealCat,
        }),
      });
      setNotice(`Logged saved meal to ${t.meals[activeMealCat]}.`);
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log saved meal");
    }
  }

  async function handleDeleteSavedMeal(id: number) {
    await apiFetch(`/api/saved-meals/${id}`, { method: "DELETE" }).catch(
      () => null
    );
    await loadDiaryData();
  }

  async function handleSaveEditedItem(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    try {
      await apiFetch(`/api/meal-items/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          foodName: editFoodName,
          portionG: Number(editPortion) || 100,
          category: editCategory,
          calories: Number(editKcal) || 0,
          proteinG: Number(editProt) || 0,
          carbsG: Number(editCarbs) || 0,
          fatG: Number(editFat) || 0,
        }),
      });
      setEditingItem(null);
      setNotice("Updated food entry.");
      await loadDiaryData();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update entry");
    }
  }

  const dailyTotals = useMemo(() => {
    let kcal = 0;
    let p = 0;
    let c = 0;
    let f = 0;
    for (const m of meals) {
      for (const i of m.items) {
        kcal += i.calories;
        p += i.proteinG;
        c += i.carbsG;
        f += i.fatG;
      }
    }
    return {
      kcal: Math.round(kcal),
      p: round1(p),
      c: round1(c),
      f: round1(f),
    };
  }, [meals]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.nav.diary}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {selectedDate} · {dailyTotals.kcal} kcal · P {dailyTotals.p}g · C{" "}
            {dailyTotals.c}g · F {dailyTotals.f}g
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setManualOpen(true)}
            className="rounded-xl gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>Quick Manual Entry</span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => setCustomFoodOpen(true)}
            className="rounded-xl gap-1.5"
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>New Custom Food</span>
          </Button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Search Food Catalog + Frequent Meals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 glass-surface rounded-3xl">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold">
                Nutrition Database Search
              </CardTitle>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Log to:</Label>
                <select
                  value={activeMealCat}
                  onChange={(e) =>
                    setActiveMealCat(
                      e.target.value as
                        | "BREAKFAST"
                        | "LUNCH"
                        | "DINNER"
                        | "SNACKS"
                    )
                  }
                  className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.meals[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search Nasi Lemak, Roti Canai, Salmon, Egg..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9 h-9"
                />
              </div>
              <select
                value={foodCategoryFilter}
                onChange={(e) => setFoodCategoryFilter(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-xs"
              >
                {foodCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "ALL" ? "All Categories" : cat}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>

          <CardContent className="max-h-[380px] overflow-y-auto divide-y divide-border">
            {filteredFoods.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No matching foods in catalog. Use &quot;New Custom Food&quot; or
                &quot;Quick Manual Entry&quot;.
              </p>
            ) : (
              filteredFoods.map((food) => (
                <div
                  key={food.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium">{food.name}</span>
                      {food.localName && (
                        <span className="text-xs text-muted-foreground">
                          ({food.localName})
                        </span>
                      )}
                      <Badge
                        variant={food.isVerified ? "secondary" : "outline"}
                        className="text-[10px] py-0"
                      >
                        {food.isVerified ? t.common.verified : t.common.approximate}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums mt-0.5">
                      {food.caloriesPer100g} kcal/100g · P {food.proteinPer100g}g ·
                      C {food.carbsPer100g}g · F {food.fatPer100g}g · Default:{" "}
                      {food.servingName} ({food.servingSizeG}g)
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedFood(food);
                      setPortionG(String(food.servingSizeG || 100));
                      setMealTime(getNowTimeStr());
                    }}
                    className="rounded-xl shrink-0 h-8 px-3"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    <span>Log</span>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Saved Frequent Meals */}
        <Card className="lg:col-span-5 glass-surface rounded-3xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-primary" />
              <span>Saved Frequent Meals</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[380px] overflow-y-auto">
            {savedMeals.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Log a meal below and click its bookmark icon to save frequent
                combinations here.
              </p>
            ) : (
              savedMeals.map((sm) => (
                <div
                  key={sm.id}
                  className="rounded-2xl border border-border bg-background/50 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{sm.name}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {sm.totalCalories} kcal · P {sm.totalProteinG}g · C{" "}
                      {sm.totalCarbsG}g · F {sm.totalFatG}g
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleLogSavedMeal(sm.id)}
                      className="h-8 rounded-xl text-xs"
                    >
                      Quick Log
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedMeal(sm.id)}
                      aria-label={`Delete saved meal ${sm.name}`}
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
      </div>

      {/* Logged Meals for Selected Date */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CATEGORIES.map((category) => {
          const catMeals = meals.filter((m) => m.category === category);
          const catCalories = Math.round(
            catMeals.reduce(
              (acc, m) => acc + m.items.reduce((s, i) => s + i.calories, 0),
              0
            )
          );
          return (
            <Card key={category} className="glass-surface rounded-3xl">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">
                    {t.meals[category]}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {catCalories} kcal
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setActiveMealCat(category);
                    setManualOpen(true);
                  }}
                  className="rounded-xl h-8 text-xs gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </Button>
              </CardHeader>

              <CardContent className="space-y-3">
                {catMeals.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3">
                    {t.common.noData}
                  </p>
                ) : (
                  catMeals.map((meal) => (
                    <div
                      key={meal.id}
                      className="rounded-2xl border border-border/70 bg-background/40 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="tabular-nums">{meal.timeStr}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Save as Frequent Meal"
                            onClick={() => handleSaveMealPreset(meal)}
                            className="p-1 hover:text-primary rounded"
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Duplicate meal"
                            onClick={() => handleDuplicateMeal(meal)}
                            className="p-1 hover:text-primary rounded"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-border/60">
                        {meal.items.map((item) => (
                          <div
                            key={item.id}
                            className="py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-medium truncate">
                                  {item.foodName}
                                </span>
                                {item.isAiEstimate && (
                                  <Badge variant="outline" className="text-[10px]">
                                    AI Est.
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground tabular-nums">
                                {item.portionG}g · P {item.proteinG}g · C{" "}
                                {item.carbsG}g · F {item.fatG}g
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-semibold tabular-nums">
                                {Math.round(item.calories)} kcal
                              </span>
                              <button
                                type="button"
                                aria-label={`Edit ${item.foodName}`}
                                onClick={() => {
                                  setEditingItem({
                                    ...item,
                                    currentCategory: meal.category,
                                  });
                                  setEditFoodName(item.foodName);
                                  setEditPortion(String(item.portionG));
                                  setEditCategory(meal.category);
                                  setEditKcal(String(item.calories));
                                  setEditProt(String(item.proteinG));
                                  setEditCarbs(String(item.carbsG));
                                  setEditFat(String(item.fatG));
                                }}
                                className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${item.foodName}`}
                                onClick={() => handleDeleteItem(item.id)}
                                className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Log Selected Catalog Food Dialog */}
      <Dialog
        open={Boolean(selectedFood)}
        onOpenChange={(open) => !open && setSelectedFood(null)}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{selectedFood?.name}</DialogTitle>
          </DialogHeader>
          {selectedFood && selectedFoodNutrients && (
            <div className="space-y-4">
              <div className="text-xs text-muted-foreground">
                Source: {selectedFood.source}
                {selectedFood.notes && (
                  <p className="mt-1 text-amber-400/90">{selectedFood.notes}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Portion Weight (g)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={portionG}
                    onChange={(e) => setPortionG(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Meal Category</Label>
                  <select
                    value={activeMealCat}
                    onChange={(e) =>
                      setActiveMealCat(
                        e.target.value as
                          | "BREAKFAST"
                          | "LUNCH"
                          | "DINNER"
                          | "SNACKS"
                      )
                    }
                    className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.meals[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPortionG(String(selectedFood.servingSizeG || 100))
                  }
                >
                  1 serving ({selectedFood.servingSizeG}g)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPortionG("100")}
                >
                  100g
                </Button>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-2xl bg-muted/50 p-3 text-center">
                <div>
                  <div className="text-[11px] text-muted-foreground">Calories</div>
                  <div className="font-bold tabular-nums">
                    {selectedFoodNutrients.calories}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Protein</div>
                  <div className="font-bold tabular-nums">
                    {selectedFoodNutrients.proteinG}g
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Carbs</div>
                  <div className="font-bold tabular-nums">
                    {selectedFoodNutrients.carbsG}g
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Fat</div>
                  <div className="font-bold tabular-nums">
                    {selectedFoodNutrients.fatG}g
                  </div>
                </div>
              </div>

              <Button
                type="button"
                disabled={logging}
                onClick={logSelectedFood}
                className="w-full h-11 rounded-xl font-semibold"
              >
                {logging ? "Logging..." : `Add to ${t.meals[activeMealCat]}`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Quick Manual Entry Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Quick Manual Food Entry</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleManualMealSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label>Food Name</Label>
              <Input
                placeholder="e.g. Homemade Soup"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Meal Category</Label>
                <select
                  value={activeMealCat}
                  onChange={(e) =>
                    setActiveMealCat(
                      e.target.value as
                        | "BREAKFAST"
                        | "LUNCH"
                        | "DINNER"
                        | "SNACKS"
                    )
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.meals[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Portion (g)</Label>
                <Input
                  type="number"
                  min={1}
                  value={manualPortion}
                  onChange={(e) => setManualPortion(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Calories</Label>
                <Input
                  type="number"
                  min={0}
                  value={manualKcal}
                  onChange={(e) => setManualKcal(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Protein (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={manualProt}
                  onChange={(e) => setManualProt(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Carbs (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={manualCarbs}
                  onChange={(e) => setManualCarbs(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fat (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={manualFat}
                  onChange={(e) => setManualFat(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" className="w-full h-11 rounded-xl font-semibold">
              Save Food Entry
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Custom Food Dialog */}
      <Dialog open={customFoodOpen} onOpenChange={setCustomFoodOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>Create Custom Food (Per 100g)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateCustomFood} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Food Name</Label>
                <Input
                  placeholder="e.g. Nasi Kerabu"
                  value={cfName}
                  onChange={(e) => setCfName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Local Name (optional)</Label>
                <Input
                  placeholder="e.g. Nasi Kerabu Ayam Percik"
                  value={cfLocalName}
                  onChange={(e) => setCfLocalName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Input
                  value={cfCategory}
                  onChange={(e) => setCfCategory(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Serving Label & Grams</Label>
                <div className="flex gap-2">
                  <Input
                    value={cfServingName}
                    onChange={(e) => setCfServingName(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={1}
                    value={cfServingSize}
                    onChange={(e) => setCfServingSize(e.target.value)}
                    className="w-24"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">kcal / 100g</Label>
                <Input
                  type="number"
                  min={0}
                  value={cfKcal100}
                  onChange={(e) => setCfKcal100(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Protein / 100g</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={cfProt100}
                  onChange={(e) => setCfProt100(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Carbs / 100g</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={cfCarbs100}
                  onChange={(e) => setCfCarbs100(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fat / 100g</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  value={cfFat100}
                  onChange={(e) => setCfFat100(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" className="w-full h-11 rounded-xl font-semibold">
              Save Custom Food
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Diary Item Dialog */}
      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => !open && setEditingItem(null)}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Food Entry</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEditedItem} className="space-y-4">
            <div className="space-y-1">
              <Label>Food Name</Label>
              <Input
                value={editFoodName}
                onChange={(e) => setEditFoodName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Portion (g)</Label>
                <Input
                  type="number"
                  min={1}
                  value={editPortion}
                  onChange={(e) => {
                    const nextG = Number(e.target.value) || 0;
                    setEditPortion(e.target.value);
                    if (editingItem && editingItem.portionG > 0 && nextG > 0) {
                      const ratio = nextG / editingItem.portionG;
                      setEditKcal(String(Math.round(editingItem.calories * ratio)));
                      setEditProt(String(round1(editingItem.proteinG * ratio)));
                      setEditCarbs(String(round1(editingItem.carbsG * ratio)));
                      setEditFat(String(round1(editingItem.fatG * ratio)));
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>Meal Category</Label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.meals[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Calories</Label>
                <Input
                  type="number"
                  value={editKcal}
                  onChange={(e) => setEditKcal(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Protein (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editProt}
                  onChange={(e) => setEditProt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Carbs (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editCarbs}
                  onChange={(e) => setEditCarbs(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fat (g)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={editFat}
                  onChange={(e) => setEditFat(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" className="w-full h-11 rounded-xl font-semibold">
              Update Entry
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function FoodDiaryPage() {
  return (
    <Suspense fallback={<div className="h-48 rounded-2xl bg-muted/40 animate-pulse" />}>
      <FoodDiaryContent />
    </Suspense>
  );
}

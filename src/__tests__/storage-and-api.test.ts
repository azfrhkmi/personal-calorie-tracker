import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addMealToStore,
  clearAllHistoryInStore,
  clearDayMealsInStore,
  computeWeeklyReportFromStore,
  createEmptyStore,
  deleteMealItemFromStore,
  exportMealsToCsvString,
  exportStoreToJsonString,
  getDashboardSummaryForDate,
  importStoreFromJsonString,
  loadStoreFromBackend,
  saveStoreToBackend,
  updateMealItemInStore,
  upsertProfileInStore,
  type StorageBackend,
} from "../lib/storage";
import * as geminiModule from "../lib/ai/gemini";
import { AIProviderError } from "../lib/ai/types";

function createMemoryStorage(): StorageBackend {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe("Database-Free Verification & Package Audit", () => {
  it("confirms zero SQLite or Prisma dependencies remain in package.json or codebase", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };
    expect(allDeps["@prisma/client"]).toBeUndefined();
    expect(allDeps["@prisma/adapter-better-sqlite3"]).toBeUndefined();
    expect(allDeps["better-sqlite3"]).toBeUndefined();
    expect(allDeps["prisma"]).toBeUndefined();
    expect(fs.existsSync(path.join(process.cwd(), "prisma"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "src/lib/prisma.ts"))).toBe(
      false
    );
  });
});

describe("localStorage Store Persistence, Date Grouping, Editing & Export/Import", () => {
  it("persists manual food entries, groups by calendar date, updates totals on edit/delete, and supports reset/clear", () => {
    const mem = createMemoryStorage();
    let store = createEmptyStore();

    store = upsertProfileInStore(store, {
      name: "User",
      age: 28,
      sex: "male",
      heightCm: 175,
      currentWeightKg: 72,
      targetWeightKg: 68,
      activityLevel: "moderate",
      objective: "lose",
    });

    // Day 1 Lunch
    store = addMealToStore(store, {
      dateStr: "2026-11-25",
      category: "LUNCH",
      timeStr: "12:30",
      items: [
        {
          foodId: "builtin-1",
          foodName: "Nasi Lemak",
          portionG: 180,
          quantityLabel: "180g",
          calories: 306,
          proteinG: 8.1,
          carbsG: 41.4,
          fatG: 12.2,
          source: "Approximate Culinary Reference (Editable)",
          isAiEstimate: false,
        },
      ],
    });

    // Day 2 Breakfast
    store = addMealToStore(store, {
      dateStr: "2026-11-26",
      category: "BREAKFAST",
      timeStr: "08:15",
      items: [
        {
          foodId: "builtin-9",
          foodName: "Boiled Egg",
          portionG: 100,
          quantityLabel: "100g",
          calories: 155,
          proteinG: 12.6,
          carbsG: 1.1,
          fatG: 10.6,
          source: "USDA FoodData Central Reference",
          isAiEstimate: false,
        },
      ],
    });

    // Persist & reload (simulating browser refresh)
    saveStoreToBackend(store, mem);
    const reloaded = loadStoreFromBackend(mem);
    expect(reloaded.profile?.name).toBe("User");
    expect(getDashboardSummaryForDate(reloaded, "2026-11-25").totals.calories).toBe(306);
    expect(getDashboardSummaryForDate(reloaded, "2026-11-26").totals.calories).toBe(155);

    // Edit portion on 2026-11-25 from 180g -> 200g (auto recalculates via BUILTIN_FOODS)
    const meal25 = reloaded.meals.find((m) => m.dateStr === "2026-11-25")!;
    const edited = updateMealItemInStore(
      reloaded,
      meal25.id,
      meal25.items[0].id,
      { portionG: 200 }
    );
    expect(getDashboardSummaryForDate(edited, "2026-11-25").totals.calories).toBe(340);

    // Export JSON & CSV, strip any injected secrets on import
    const exportedJson = exportStoreToJsonString(edited);
    const injectedObj = {
      ...JSON.parse(exportedJson),
      GEMINI_API_KEY: "should-be-stripped",
    };
    const imported = importStoreFromJsonString(JSON.stringify(injectedObj));
    expect((imported as unknown as Record<string, unknown>).GEMINI_API_KEY).toBeUndefined();
    expect(imported.meals.length).toBe(2);

    const csv = exportMealsToCsvString(imported);
    expect(csv).toContain("Nasi Lemak");
    expect(csv).toContain("Boiled Egg");

    // Weekly report computed strictly client-side
    const report = computeWeeklyReportFromStore(imported, "2026-11-26");
    expect(report.stats.daysLogged).toBe(2);

    // Delete single item updates totals immediately
    const afterDelete = deleteMealItemFromStore(
      imported,
      meal25.id,
      imported.meals.find((m) => m.dateStr === "2026-11-25")!.items[0].id
    );
    expect(getDashboardSummaryForDate(afterDelete, "2026-11-25").totals.calories).toBe(0);

    // Daily reset & full history clear
    const afterDayReset = clearDayMealsInStore(afterDelete, "2026-11-26");
    expect(afterDayReset.meals.length).toBe(0);

    const cleared = clearAllHistoryInStore(imported);
    expect(cleared.meals.length).toBe(0);
    expect(cleared.weights.length).toBe(0);
  });

  it("rejects malformed JSON backups on import", () => {
    expect(() => importStoreFromJsonString("{bad json")).toThrow(
      /Invalid JSON/i
    );
    expect(() =>
      importStoreFromJsonString(JSON.stringify({ meals: "not-an-array" }))
    ).toThrow(/Invalid backup format/i);
  });
});

describe("Stateless AI Food Scanner & Health Endpoints", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns stateless health status without a database", async () => {
    const { GET } = await import("../app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.mode).toBe("database-free-stateless");
    expect(json.builtinFoodCount).toBeGreaterThanOrEqual(20);
  });

  it("analyzes uploaded food photo via Gemini Free Tier and resolves nutrition from BUILTIN_FOODS", async () => {
    vi.spyOn(geminiModule, "analyzeFoodImageWithGemini").mockResolvedValueOnce({
      foods: [
        {
          name: "Nasi Lemak",
          estimated_weight_g: 180,
          confidence: 0.88,
          fallback_calories_per_100g: 999,
        },
        {
          name: "Unknown Tropical Fruit",
          estimated_weight_g: 100,
          confidence: 0.6,
          fallback_calories_per_100g: 75,
          fallback_protein_per_100g: 1,
          fallback_carbs_per_100g: 18,
          fallback_fat_per_100g: 0.2,
        },
      ],
      notes: "Portion estimates are visual approximations.",
    });

    const { POST } = await import("../app/api/ai/scan/route");
    const form = new FormData();
    form.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "meal.jpg", { type: "image/jpeg" })
    );
    form.append("provider", "GEMINI");
    form.append("geminiModel", "gemini-3.8-flash");

    const res = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.provider).toBe("GEMINI");
    expect(json.items[0].matchedFoodName).toBe("Nasi Lemak");
    expect(json.items[0].calories).toBe(306);
    expect(json.items[0].isAiEstimate).toBe(false);
    expect(json.items[1].isAiEstimate).toBe(true);
    expect(json.uncertaintyNotice).toContain("AI food recognition provides estimates");
  });

  it("stops requests immediately with 429 when quotaExhausted flag is active", async () => {
    const spy = vi.spyOn(geminiModule, "analyzeFoodImageWithGemini");
    const { POST } = await import("../app/api/ai/scan/route");

    const form = new FormData();
    form.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "meal.jpg", { type: "image/jpeg" })
    );
    form.append("provider", "GEMINI");
    form.append("quotaExhausted", "true");

    const res = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.code).toBe("GEMINI_QUOTA_EXHAUSTED");
    expect(json.isQuotaError).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns 401 when Gemini rejects invalid API key", async () => {
    vi.spyOn(geminiModule, "analyzeFoodImageWithGemini").mockRejectedValueOnce(
      new AIProviderError(
        "GEMINI_INVALID_KEY",
        "Gemini API key was rejected.",
        401,
        false
      )
    );
    const { POST } = await import("../app/api/ai/scan/route");

    const form = new FormData();
    form.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "meal.jpg", { type: "image/jpeg" })
    );
    form.append("provider", "GEMINI");

    const res = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.code).toBe("GEMINI_INVALID_KEY");
  });

  it("returns 502 cleanly when Gemini returns a malformed response payload", async () => {
    vi.spyOn(geminiModule, "analyzeFoodImageWithGemini").mockRejectedValueOnce(
      new AIProviderError(
        "GEMINI_MALFORMED_RESPONSE",
        "Gemini returned malformed JSON.",
        502,
        false
      )
    );
    const { POST } = await import("../app/api/ai/scan/route");

    const form = new FormData();
    form.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "meal.jpg", { type: "image/jpeg" })
    );
    form.append("provider", "GEMINI");

    const res = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.code).toBe("GEMINI_MALFORMED_RESPONSE");
    expect(json.isQuotaError).toBe(false);
  });

  it("retries with another Free Tier Flash model on 503 overload, but never retries on 429 quota exhaustion", async () => {
    const spy = vi
      .spyOn(geminiModule, "analyzeFoodImageWithGemini")
      .mockRejectedValueOnce(
        new AIProviderError(
          "GEMINI_MODEL_OVERLOADED",
          "Model busy (503).",
          503,
          false
        )
      )
      .mockResolvedValueOnce({
        foods: [{ name: "Taco", estimated_weight_g: 150, confidence: 0.9 }],
        notes: "Retried on sibling Free Tier Flash model.",
      });

    const { POST } = await import("../app/api/ai/scan/route");
    const form = new FormData();
    form.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "tacos.jpg", { type: "image/jpeg" })
    );
    form.append("provider", "GEMINI");
    form.append("geminiModel", "gemini-3.8-flash");

    const res = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(json.model).toBe("gemini-3.5-flash-lite");
    expect(json.items[0].name).toBe("Taco");

    // Verify 429 quota exhaustion stops immediately with zero fallback calls
    spy.mockReset();
    spy.mockRejectedValueOnce(
      new AIProviderError(
        "GEMINI_QUOTA_EXHAUSTED",
        "Gemini free quota reached.",
        429,
        true
      )
    );
    const form2 = new FormData();
    form2.append(
      "image",
      new File([Buffer.from("fake-jpeg")], "tacos.jpg", { type: "image/jpeg" })
    );
    form2.append("provider", "GEMINI");
    form2.append("geminiModel", "gemini-3.8-flash");

    const quotaRes = await POST(
      new Request("http://localhost/api/ai/scan", {
        method: "POST",
        body: form2,
      })
    );
    expect(quotaRes.status).toBe(429);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

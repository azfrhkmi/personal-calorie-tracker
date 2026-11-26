import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Point Prisma to an isolated temporary SQLite database before importing app modules
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "caloriepulse-test-"));
const testDbPath = path.join(tempDir, "test.db");
process.env.DATABASE_URL = `file:${testDbPath}`;

describe("End-to-End API & SQLite Persistence Integration", () => {
  let profilePut: typeof import("../app/api/profile/route").PUT;
  let foodsGet: typeof import("../app/api/foods/route").GET;
  let foodsPost: typeof import("../app/api/foods/route").POST;
  let mealsPost: typeof import("../app/api/meals/route").POST;
  let mealItemPatch: typeof import("../app/api/meal-items/[id]/route").PATCH;
  let mealItemDelete: typeof import("../app/api/meal-items/[id]/route").DELETE;
  let dashboardGet: typeof import("../app/api/dashboard/route").GET;
  let weightPost: typeof import("../app/api/weight/route").POST;
  let weightGet: typeof import("../app/api/weight/route").GET;
  let exercisePost: typeof import("../app/api/exercise/route").POST;
  let waterPost: typeof import("../app/api/water/route").POST;
  let exportGet: typeof import("../app/api/export/route").GET;
  let reportGet: typeof import("../app/api/reports/weekly/route").GET;
  let prisma: typeof import("../lib/prisma").prisma;
  let resetDbInitFlag: typeof import("../lib/prisma").resetDbInitFlag;

  beforeAll(async () => {
    const migrationsDir = path.join(process.cwd(), "prisma", "migrations");
    const migrationFolders = fs
      .readdirSync(migrationsDir)
      .filter((f) => fs.statSync(path.join(migrationsDir, f)).isDirectory())
      .sort();

    const db = new Database(testDbPath);
    for (const folder of migrationFolders) {
      const sqlPath = path.join(migrationsDir, folder, "migration.sql");
      if (fs.existsSync(sqlPath)) {
        db.exec(fs.readFileSync(sqlPath, "utf8"));
      }
    }
    db.close();

    const prismaMod = await import("../lib/prisma");
    prisma = prismaMod.prisma;
    resetDbInitFlag = prismaMod.resetDbInitFlag;
    resetDbInitFlag();
    await prismaMod.ensureDatabaseReady();

    profilePut = (await import("../app/api/profile/route")).PUT;
    foodsGet = (await import("../app/api/foods/route")).GET;
    foodsPost = (await import("../app/api/foods/route")).POST;
    mealsPost = (await import("../app/api/meals/route")).POST;
    mealItemPatch = (await import("../app/api/meal-items/[id]/route")).PATCH;
    mealItemDelete = (await import("../app/api/meal-items/[id]/route")).DELETE;
    dashboardGet = (await import("../app/api/dashboard/route")).GET;
    weightPost = (await import("../app/api/weight/route")).POST;
    weightGet = (await import("../app/api/weight/route")).GET;
    exercisePost = (await import("../app/api/exercise/route")).POST;
    waterPost = (await import("../app/api/water/route")).POST;
    exportGet = (await import("../app/api/export/route")).GET;
    reportGet = (await import("../app/api/reports/weekly/route")).GET;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("seeds initial Malaysian and international foods without fake meals", async () => {
    const res = await foodsGet(new Request("http://localhost/api/foods?q=nasi"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.foods.length).toBeGreaterThanOrEqual(2);
    expect(json.foods.some((f: { name: string }) => f.name === "Nasi Lemak")).toBe(
      true
    );

    const dash = await dashboardGet(
      new Request("http://localhost/api/dashboard?date=2026-11-26")
    );
    const dashJson = await dash.json();
    expect(dashJson.profile).toBeNull();
    expect(dashJson.totals.calories).toBe(0);
  });

  it("creates profile, logs meals/weight/exercise/water, updates & deletes items, and exports CSV/JSON", async () => {
    // 1. Create Profile
    const profRes = await profilePut(
      new Request("http://localhost/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Test User",
          age: 29,
          sex: "male",
          heightCm: 175,
          currentWeightKg: 74,
          targetWeightKg: 68,
          activityLevel: "moderate",
          objective: "lose",
        }),
      })
    );
    expect(profRes.status).toBe(200);
    const profJson = await profRes.json();
    expect(profJson.profile.calorieTarget).toBeGreaterThan(1500);

    // 2. Create Custom Food
    const customRes = await foodsPost(
      new Request("http://localhost/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Laksa Penang",
          category: "Malaysian",
          servingName: "1 bowl",
          servingSizeG: 350,
          caloriesPer100g: 110,
          proteinPer100g: 6,
          carbsPer100g: 16,
          fatPer100g: 2.5,
        }),
      })
    );
    expect(customRes.status).toBe(201);
    const { food: customFood } = await customRes.json();

    // 3. Log Manual Meal
    const mealRes = await mealsPost(
      new Request("http://localhost/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: "2026-11-26",
          category: "LUNCH",
          timeStr: "12:30",
          items: [
            {
              foodId: customFood.id,
              foodName: customFood.name,
              portionG: 350,
              calories: 385,
              proteinG: 21,
              carbsG: 56,
              fatG: 8.8,
              source: "User Custom Entry",
              isAiEstimate: false,
            },
          ],
        }),
      })
    );
    expect(mealRes.status).toBe(201);
    const { meal } = await mealRes.json();
    const itemId = meal.items[0].id;

    // 4. Verify Dashboard Totals reflect logged meal
    let dashRes = await dashboardGet(
      new Request("http://localhost/api/dashboard?date=2026-11-26")
    );
    let dashJson = await dashRes.json();
    expect(dashJson.totals.calories).toBe(385);

    // 5. Edit Meal Item portion -> proportional recalculation via DB food
    const patchRes = await mealItemPatch(
      new Request(`http://localhost/api/meal-items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portionG: 200 }),
      }),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(patchRes.status).toBe(200);
    const { item: patched } = await patchRes.json();
    expect(patched.calories).toBe(220);

    // 6. Log Weight, Exercise, Water
    const wPost = await weightPost(
      new Request("http://localhost/api/weight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateStr: "2026-11-26", weightKg: 73.5 }),
      })
    );
    expect(wPost.status).toBe(201);
    const wGet = await weightGet();
    const wJson = await wGet.json();
    expect(wJson.summary.currentWeightKg).toBe(73.5);

    const exPost = await exercisePost(
      new Request("http://localhost/api/exercise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: "2026-11-26",
          timeStr: "18:00",
          category: "running",
          name: "Evening Run",
          durationMin: 30,
        }),
      })
    );
    expect(exPost.status).toBe(201);

    const waPost = await waterPost(
      new Request("http://localhost/api/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: "2026-11-26",
          timeStr: "15:00",
          amountMl: 500,
        }),
      })
    );
    expect(waPost.status).toBe(201);

    // 7. Weekly Report & CSV/JSON Exports
    const repRes = await reportGet(
      new Request("http://localhost/api/reports/weekly?date=2026-11-26")
    );
    const repJson = await repRes.json();
    expect(repJson.stats.daysLogged).toBe(1);
    expect(repJson.stats.avgDailyCalories).toBe(220);

    const csvRes = await exportGet(
      new Request("http://localhost/api/export?format=csv&type=all")
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("Laksa Penang");

    const jsonRes = await exportGet(
      new Request("http://localhost/api/export?format=json")
    );
    const jsonExport = await jsonRes.json();
    expect(jsonExport.meals.length).toBe(1);

    // 8. Delete Meal Item -> Dashboard updates immediately to 0
    const delRes = await mealItemDelete(
      new Request(`http://localhost/api/meal-items/${itemId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(delRes.status).toBe(200);

    dashRes = await dashboardGet(
      new Request("http://localhost/api/dashboard?date=2026-11-26")
    );
    dashJson = await dashRes.json();
    expect(dashJson.totals.calories).toBe(0);
    expect(dashJson.totals.waterMl).toBe(500);
    expect(dashJson.totals.exerciseMinutes).toBe(30);
  });

  it("persists meals across simulated server restart and stops Gemini calls when quota is exhausted", async () => {
    // Log a meal and verify it persists when reconnecting with a fresh Prisma client
    const postRes = await mealsPost(
      new Request("http://localhost/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: "2026-11-25",
          category: "BREAKFAST",
          timeStr: "08:00",
          items: [
            {
              foodName: "Boiled Egg",
              portionG: 100,
              calories: 155,
              proteinG: 12.6,
              carbsG: 1.1,
              fatG: 10.6,
              source: "USDA FoodData Central Reference",
              isAiEstimate: false,
            },
          ],
        }),
      })
    );
    expect(postRes.status).toBe(201);

    await prisma.$disconnect();
    const { PrismaBetterSqlite3 } = await import("@prisma/adapter-better-sqlite3");
    const { PrismaClient } = await import("../generated/prisma/client");
    const freshClient = new PrismaClient({
      adapter: new PrismaBetterSqlite3({ url: `file:${testDbPath}` }),
    });
    const persistedMeals = await freshClient.meal.findMany({
      where: { dateStr: "2026-11-25" },
      include: { items: true },
    });
    expect(persistedMeals.length).toBe(1);
    expect(persistedMeals[0].items[0].foodName).toBe("Boiled Egg");
    await freshClient.$disconnect();

    // Mark quotaExhausted = true in SQLite and verify provider stops immediately without paid fallback
    await prisma.aISettings.update({
      where: { id: 1 },
      data: { activeProvider: "GEMINI", quotaExhausted: true },
    });
    const { runVisionFoodAnalysis } = await import("../lib/ai/provider");
    await expect(
      runVisionFoodAnalysis({
        base64Image: Buffer.from("fake").toString("base64"),
        mimeType: "image/jpeg",
      })
    ).rejects.toMatchObject({
      code: "GEMINI_QUOTA_EXHAUSTED",
      isQuotaError: true,
    });
  });
});

import { NextResponse } from "next/server";
import { z } from "zod";
import { getLocalDateStr } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";

const backupRestoreSchema = z.object({
  version: z.number().default(1),
  profile: z.any().nullable().optional(),
  foods: z.array(z.any()).optional().default([]),
  meals: z.array(z.any()).optional().default([]),
  weights: z.array(z.any()).optional().default([]),
  measurements: z.array(z.any()).optional().default([]),
  exercises: z.array(z.any()).optional().default([]),
  waters: z.array(z.any()).optional().default([]),
  savedMeals: z.array(z.any()).optional().default([]),
  appSettings: z.any().nullable().optional(),
});

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const today = getLocalDateStr();

    const [
      profile,
      foods,
      meals,
      weights,
      measurements,
      exercises,
      waters,
      savedMeals,
      appSettings,
    ] = await Promise.all([
      prisma.userProfile.findUnique({ where: { id: 1 } }),
      prisma.food.findMany(),
      prisma.meal.findMany({ include: { items: true } }),
      prisma.weightEntry.findMany(),
      prisma.bodyMeasurement.findMany(),
      prisma.exerciseEntry.findMany(),
      prisma.waterEntry.findMany(),
      prisma.savedMeal.findMany(),
      prisma.appSettings.findUnique({ where: { id: 1 } }),
    ]);

    // Never include pinHash or API keys in downloadable backups
    const safeAppSettings = appSettings
      ? {
          language: appSettings.language,
          theme: appSettings.theme,
          waterTargetMl: appSettings.waterTargetMl,
          weightUnit: appSettings.weightUnit,
          subtractExerciseCalories: appSettings.subtractExerciseCalories,
        }
      : null;

    const backup = {
      version: 1,
      backedUpAt: new Date().toISOString(),
      profile,
      foods,
      meals,
      weights,
      measurements,
      exercises,
      waters,
      savedMeals,
      appSettings: safeAppSettings,
    };

    return new NextResponse(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="caloriepulse-backup-${today}.json"`,
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, backupRestoreSchema);
    if (!parsed.ok) return parsed.response;

    const data = parsed.data;
    if (
      !Array.isArray(data.foods) &&
      !Array.isArray(data.meals) &&
      !data.profile
    ) {
      return jsonError("Backup file appears empty or invalid.", 400);
    }

    await prisma.$transaction(async (tx) => {
      await tx.mealItem.deleteMany();
      await tx.meal.deleteMany();
      await tx.weightEntry.deleteMany();
      await tx.bodyMeasurement.deleteMany();
      await tx.exerciseEntry.deleteMany();
      await tx.waterEntry.deleteMany();
      await tx.savedMeal.deleteMany();

      if (data.foods.length > 0) {
        await tx.food.deleteMany();
        for (const f of data.foods) {
          await tx.food.create({
            data: {
              name: String(f.name || "Food"),
              localName: f.localName ? String(f.localName) : null,
              category: String(f.category || "Custom"),
              servingName: String(f.servingName || "1 serving"),
              servingSizeG: Number(f.servingSizeG) || 100,
              caloriesPer100g: Number(f.caloriesPer100g) || 0,
              proteinPer100g: Number(f.proteinPer100g) || 0,
              carbsPer100g: Number(f.carbsPer100g) || 0,
              fatPer100g: Number(f.fatPer100g) || 0,
              fiberPer100g: Number(f.fiberPer100g) || 0,
              barcode: f.barcode ? String(f.barcode) : null,
              source: String(f.source || "Restored Backup"),
              isVerified: Boolean(f.isVerified),
              isCustom: Boolean(f.isCustom),
              notes: f.notes ? String(f.notes) : null,
            },
          });
        }
      }

      if (data.profile) {
        const p = data.profile;
        await tx.userProfile.upsert({
          where: { id: 1 },
          update: {
            name: String(p.name || "Personal Profile"),
            age: Number(p.age) || 25,
            sex: String(p.sex || "unspecified"),
            heightCm: Number(p.heightCm) || 170,
            currentWeightKg: Number(p.currentWeightKg) || 70,
            startingWeightKg: Number(p.startingWeightKg) || 70,
            targetWeightKg: Number(p.targetWeightKg) || 65,
            activityLevel: String(p.activityLevel || "moderate"),
            objective: String(p.objective || "maintain"),
            bmr: Number(p.bmr) || 1600,
            tdee: Number(p.tdee) || 2200,
            calorieTarget: Number(p.calorieTarget) || 2000,
            proteinTargetG: Number(p.proteinTargetG) || 120,
            carbsTargetG: Number(p.carbsTargetG) || 220,
            fatTargetG: Number(p.fatTargetG) || 65,
            macroOverride: Boolean(p.macroOverride),
          },
          create: {
            id: 1,
            name: String(p.name || "Personal Profile"),
            age: Number(p.age) || 25,
            sex: String(p.sex || "unspecified"),
            heightCm: Number(p.heightCm) || 170,
            currentWeightKg: Number(p.currentWeightKg) || 70,
            startingWeightKg: Number(p.startingWeightKg) || 70,
            targetWeightKg: Number(p.targetWeightKg) || 65,
            activityLevel: String(p.activityLevel || "moderate"),
            objective: String(p.objective || "maintain"),
            bmr: Number(p.bmr) || 1600,
            tdee: Number(p.tdee) || 2200,
            calorieTarget: Number(p.calorieTarget) || 2000,
            proteinTargetG: Number(p.proteinTargetG) || 120,
            carbsTargetG: Number(p.carbsTargetG) || 220,
            fatTargetG: Number(p.fatTargetG) || 65,
            macroOverride: Boolean(p.macroOverride),
          },
        });
      }

      for (const m of data.meals) {
        const items = Array.isArray(m.items) ? m.items : [];
        await tx.meal.create({
          data: {
            dateStr: String(m.dateStr),
            category: String(m.category || "LUNCH"),
            timeStr: String(m.timeStr || "12:00"),
            notes: m.notes ? String(m.notes) : null,
            imagePath: null,
            aiUsed: Boolean(m.aiUsed),
            aiProvider: m.aiProvider ? String(m.aiProvider) : null,
            items: {
              create: items.map((item: Record<string, unknown>) => ({
                foodName: String(item.foodName || "Food"),
                portionG: Number(item.portionG) || 100,
                quantityLabel: item.quantityLabel
                  ? String(item.quantityLabel)
                  : null,
                calories: Number(item.calories) || 0,
                proteinG: Number(item.proteinG) || 0,
                carbsG: Number(item.carbsG) || 0,
                fatG: Number(item.fatG) || 0,
                source: String(item.source || "Restored Backup"),
                isAiEstimate: Boolean(item.isAiEstimate),
              })),
            },
          },
        });
      }

      for (const w of data.weights) {
        await tx.weightEntry.create({
          data: {
            dateStr: String(w.dateStr),
            weightKg: Number(w.weightKg) || 70,
            note: w.note ? String(w.note) : null,
          },
        });
      }

      for (const bm of data.measurements) {
        await tx.bodyMeasurement.create({
          data: {
            dateStr: String(bm.dateStr),
            waistCm: bm.waistCm ? Number(bm.waistCm) : null,
            chestCm: bm.chestCm ? Number(bm.chestCm) : null,
            hipsCm: bm.hipsCm ? Number(bm.hipsCm) : null,
            armsCm: bm.armsCm ? Number(bm.armsCm) : null,
            thighsCm: bm.thighsCm ? Number(bm.thighsCm) : null,
            note: bm.note ? String(bm.note) : null,
          },
        });
      }

      for (const ex of data.exercises) {
        await tx.exerciseEntry.create({
          data: {
            dateStr: String(ex.dateStr),
            timeStr: String(ex.timeStr || "08:00"),
            category: String(ex.category || "custom"),
            name: String(ex.name || "Exercise"),
            durationMin: Number(ex.durationMin) || 0,
            sets: ex.sets !== null && ex.sets !== undefined ? Number(ex.sets) : null,
            reps: ex.reps !== null && ex.reps !== undefined ? Number(ex.reps) : null,
            distanceKm:
              ex.distanceKm !== null && ex.distanceKm !== undefined
                ? Number(ex.distanceKm)
                : null,
            estimatedCalories: Number(ex.estimatedCalories) || 0,
            isEstimate: ex.isEstimate !== false,
            notes: ex.notes ? String(ex.notes) : null,
          },
        });
      }

      for (const wa of data.waters) {
        await tx.waterEntry.create({
          data: {
            dateStr: String(wa.dateStr),
            timeStr: String(wa.timeStr || "09:00"),
            amountMl: Number(wa.amountMl) || 250,
            note: wa.note ? String(wa.note) : null,
          },
        });
      }

      for (const sm of data.savedMeals) {
        await tx.savedMeal.create({
          data: {
            name: String(sm.name || "Saved Meal"),
            category: String(sm.category || "LUNCH"),
            itemsJson: String(sm.itemsJson || "[]"),
            totalCalories: Number(sm.totalCalories) || 0,
            totalProteinG: Number(sm.totalProteinG) || 0,
            totalCarbsG: Number(sm.totalCarbsG) || 0,
            totalFatG: Number(sm.totalFatG) || 0,
            useCount: Number(sm.useCount) || 0,
          },
        });
      }

      if (data.appSettings) {
        await tx.appSettings.update({
          where: { id: 1 },
          data: {
            language: data.appSettings.language === "ms" ? "ms" : "en",
            theme: ["dark", "light", "system"].includes(data.appSettings.theme)
              ? data.appSettings.theme
              : "dark",
            waterTargetMl: Number(data.appSettings.waterTargetMl) || 2500,
            weightUnit: data.appSettings.weightUnit === "lb" ? "lb" : "kg",
            subtractExerciseCalories: Boolean(
              data.appSettings.subtractExerciseCalories
            ),
          },
        });
      }
    });

    return NextResponse.json({ restored: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

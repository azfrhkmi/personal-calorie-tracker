import { NextResponse } from "next/server";
import {
  calculateProfileTargets,
  getLocalDateStr,
} from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { profileSchema } from "@/lib/validation";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const profile = await prisma.userProfile.findUnique({ where: { id: 1 } });
    return NextResponse.json({ profile });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, profileSchema);
    if (!parsed.ok) return parsed.response;

    const input = parsed.data;
    const calculated = calculateProfileTargets({
      age: input.age,
      sex: input.sex,
      heightCm: input.heightCm,
      currentWeightKg: input.currentWeightKg,
      activityLevel: input.activityLevel,
      objective: input.objective,
    });

    const useOverride = Boolean(
      input.macroOverride &&
        input.calorieTarget &&
        input.proteinTargetG &&
        input.carbsTargetG &&
        input.fatTargetG
    );

    const existing = await prisma.userProfile.findUnique({ where: { id: 1 } });
    const startingWeightKg =
      input.startingWeightKg ??
      existing?.startingWeightKg ??
      input.currentWeightKg;

    const profile = await prisma.userProfile.upsert({
      where: { id: 1 },
      update: {
        name: input.name,
        age: input.age,
        sex: input.sex,
        heightCm: input.heightCm,
        currentWeightKg: input.currentWeightKg,
        startingWeightKg,
        targetWeightKg: input.targetWeightKg,
        activityLevel: input.activityLevel,
        objective: input.objective,
        bmr: calculated.bmr,
        tdee: calculated.tdee,
        calorieTarget: useOverride
          ? input.calorieTarget!
          : calculated.calorieTarget,
        proteinTargetG: useOverride
          ? input.proteinTargetG!
          : calculated.proteinTargetG,
        carbsTargetG: useOverride
          ? input.carbsTargetG!
          : calculated.carbsTargetG,
        fatTargetG: useOverride ? input.fatTargetG! : calculated.fatTargetG,
        macroOverride: useOverride,
      },
      create: {
        id: 1,
        name: input.name,
        age: input.age,
        sex: input.sex,
        heightCm: input.heightCm,
        currentWeightKg: input.currentWeightKg,
        startingWeightKg,
        targetWeightKg: input.targetWeightKg,
        activityLevel: input.activityLevel,
        objective: input.objective,
        bmr: calculated.bmr,
        tdee: calculated.tdee,
        calorieTarget: useOverride
          ? input.calorieTarget!
          : calculated.calorieTarget,
        proteinTargetG: useOverride
          ? input.proteinTargetG!
          : calculated.proteinTargetG,
        carbsTargetG: useOverride
          ? input.carbsTargetG!
          : calculated.carbsTargetG,
        fatTargetG: useOverride ? input.fatTargetG! : calculated.fatTargetG,
        macroOverride: useOverride,
      },
    });

    // Record an initial weight entry if none exists yet so Progress charts start cleanly
    const weightCount = await prisma.weightEntry.count();
    if (weightCount === 0) {
      await prisma.weightEntry.create({
        data: {
          dateStr: getLocalDateStr(),
          weightKg: input.currentWeightKg,
          note: "Initial profile weight",
        },
      });
    }

    return NextResponse.json({
      profile,
      calculated,
      guidanceNotice:
        "BMR, TDEE, and calorie targets are mathematical estimates for general guidance only, not medical advice.",
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

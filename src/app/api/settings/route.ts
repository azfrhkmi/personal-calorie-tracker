import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import {
  PIN_COOKIE_NAME,
  createPinSessionToken,
  hashPin,
} from "@/lib/security";
import { appSettingsUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const settings = await prisma.appSettings.findUniqueOrThrow({
      where: { id: 1 },
    });

    return NextResponse.json({
      settings: {
        language: settings.language,
        theme: settings.theme,
        waterTargetMl: settings.waterTargetMl,
        weightUnit: settings.weightUnit,
        subtractExerciseCalories: settings.subtractExerciseCalories,
        pinEnabled: settings.pinEnabled,
        hasPinConfigured: Boolean(settings.pinHash),
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, appSettingsUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const current = await prisma.appSettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    const input = parsed.data;

    let nextPinHash = current.pinHash;
    if (input.newPin) {
      nextPinHash = hashPin(input.newPin);
    }

    if (input.pinEnabled === true && !nextPinHash) {
      return jsonError("Set a 4-8 digit PIN before enabling PIN protection.", 400);
    }

    const updated = await prisma.appSettings.update({
      where: { id: 1 },
      data: {
        ...(input.language ? { language: input.language } : {}),
        ...(input.theme ? { theme: input.theme } : {}),
        ...(input.waterTargetMl ? { waterTargetMl: input.waterTargetMl } : {}),
        ...(input.weightUnit ? { weightUnit: input.weightUnit } : {}),
        ...(input.subtractExerciseCalories !== undefined
          ? { subtractExerciseCalories: input.subtractExerciseCalories }
          : {}),
        ...(input.pinEnabled !== undefined
          ? { pinEnabled: input.pinEnabled }
          : {}),
        pinHash: nextPinHash,
      },
    });

    const response = NextResponse.json({
      settings: {
        language: updated.language,
        theme: updated.theme,
        waterTargetMl: updated.waterTargetMl,
        weightUnit: updated.weightUnit,
        subtractExerciseCalories: updated.subtractExerciseCalories,
        pinEnabled: updated.pinEnabled,
        hasPinConfigured: Boolean(updated.pinHash),
      },
    });

    // Keep current user unlocked immediately after enabling/updating PIN
    if (updated.pinEnabled && updated.pinHash) {
      response.cookies.set({
        name: PIN_COOKIE_NAME,
        value: createPinSessionToken(updated.pinHash),
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    } else if (!updated.pinEnabled) {
      response.cookies.delete(PIN_COOKIE_NAME);
    }

    return response;
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

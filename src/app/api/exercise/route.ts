import { NextResponse } from "next/server";
import {
  estimateExerciseCalories,
  getLocalDateStr,
} from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { dateStrSchema, exerciseEntrySchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");

    if (dateParam) {
      const parsedDate = dateStrSchema.safeParse(dateParam);
      if (!parsedDate.success) return jsonError("Invalid date parameter", 400);
      const entries = await prisma.exerciseEntry.findMany({
        where: { dateStr: parsedDate.data },
        orderBy: [{ timeStr: "desc" }, { id: "desc" }],
      });
      return NextResponse.json({ entries });
    }

    const entries = await prisma.exerciseEntry.findMany({
      orderBy: [{ dateStr: "desc" }, { timeStr: "desc" }, { id: "desc" }],
      take: 100,
    });
    return NextResponse.json({ entries });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, exerciseEntrySchema);
    if (!parsed.ok) return parsed.response;

    const input = parsed.data;
    const profile = await prisma.userProfile.findUnique({ where: { id: 1 } });

    const estimatedCalories =
      input.estimatedCalories !== undefined
        ? Math.round(input.estimatedCalories)
        : estimateExerciseCalories({
            category: input.category,
            durationMin: input.durationMin,
            sets: input.sets,
            reps: input.reps,
            weightKg: profile?.currentWeightKg,
          });

    const entry = await prisma.exerciseEntry.create({
      data: {
        dateStr: input.dateStr || getLocalDateStr(),
        timeStr: input.timeStr,
        category: input.category,
        name: input.name,
        durationMin: input.durationMin,
        sets: input.sets ?? null,
        reps: input.reps ?? null,
        distanceKm: input.distanceKm ?? null,
        estimatedCalories,
        isEstimate: input.isEstimate,
        notes: input.notes || null,
      },
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

import { NextResponse } from "next/server";
import { round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { weightEntrySchema } from "@/lib/validation";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const [entries, profile] = await Promise.all([
      prisma.weightEntry.findMany({
        orderBy: [{ dateStr: "asc" }, { createdAt: "asc" }],
      }),
      prisma.userProfile.findUnique({ where: { id: 1 } }),
    ]);

    const startingWeightKg =
      entries.length > 0
        ? entries[0].weightKg
        : profile?.startingWeightKg ?? null;
    const currentWeightKg =
      entries.length > 0
        ? entries[entries.length - 1].weightKg
        : profile?.currentWeightKg ?? null;
    const targetWeightKg = profile?.targetWeightKg ?? null;

    const deltaFromStartKg =
      startingWeightKg !== null && currentWeightKg !== null
        ? round1(currentWeightKg - startingWeightKg)
        : null;

    return NextResponse.json({
      entries,
      summary: {
        startingWeightKg,
        currentWeightKg,
        targetWeightKg,
        deltaFromStartKg,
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
    const parsed = await parseJsonBody(request, weightEntrySchema);
    if (!parsed.ok) return parsed.response;

    const entry = await prisma.weightEntry.create({
      data: {
        dateStr: parsed.data.dateStr,
        weightKg: round1(parsed.data.weightKg),
        note: parsed.data.note || null,
      },
    });

    // Keep profile's currentWeightKg synchronized with the most recent logged weight
    const latest = await prisma.weightEntry.findFirst({
      orderBy: [{ dateStr: "desc" }, { createdAt: "desc" }],
    });
    if (latest) {
      await prisma.userProfile
        .update({
          where: { id: 1 },
          data: { currentWeightKg: latest.weightKg },
        })
        .catch(() => null);
    }

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

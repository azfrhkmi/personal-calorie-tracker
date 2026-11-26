import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { bodyMeasurementSchema } from "@/lib/validation";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const measurements = await prisma.bodyMeasurement.findMany({
      orderBy: [{ dateStr: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ measurements });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, bodyMeasurementSchema);
    if (!parsed.ok) return parsed.response;

    const measurement = await prisma.bodyMeasurement.create({
      data: parsed.data,
    });
    return NextResponse.json({ measurement }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

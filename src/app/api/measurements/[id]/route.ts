import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  requirePinUnlocked,
} from "@/lib/api-helpers";

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const measurementId = Number(id);
    if (!Number.isInteger(measurementId) || measurementId <= 0) {
      return jsonError("Invalid measurement ID", 400);
    }

    const existing = await prisma.bodyMeasurement.findUnique({
      where: { id: measurementId },
    });
    if (!existing) return jsonError("Measurement not found", 404);

    await prisma.bodyMeasurement.delete({ where: { id: measurementId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { exerciseEntrySchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const entryId = Number(id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return jsonError("Invalid exercise ID", 400);
    }

    const parsed = await parseJsonBody(request, exerciseEntrySchema.partial());
    if (!parsed.ok) return parsed.response;

    const existing = await prisma.exerciseEntry.findUnique({
      where: { id: entryId },
    });
    if (!existing) return jsonError("Exercise entry not found", 404);

    const entry = await prisma.exerciseEntry.update({
      where: { id: entryId },
      data: {
        ...parsed.data,
        ...(parsed.data.estimatedCalories !== undefined
          ? { estimatedCalories: Math.round(parsed.data.estimatedCalories) }
          : {}),
      },
    });

    return NextResponse.json({ entry });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const entryId = Number(id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return jsonError("Invalid exercise ID", 400);
    }

    const existing = await prisma.exerciseEntry.findUnique({
      where: { id: entryId },
    });
    if (!existing) return jsonError("Exercise entry not found", 404);

    await prisma.exerciseEntry.delete({ where: { id: entryId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

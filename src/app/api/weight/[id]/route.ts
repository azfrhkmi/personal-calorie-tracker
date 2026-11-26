import { NextResponse } from "next/server";
import { round1 } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { weightEntrySchema } from "@/lib/validation";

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
      return jsonError("Invalid weight entry ID", 400);
    }

    const parsed = await parseJsonBody(request, weightEntrySchema.partial());
    if (!parsed.ok) return parsed.response;

    const existing = await prisma.weightEntry.findUnique({ where: { id: entryId } });
    if (!existing) return jsonError("Weight entry not found", 404);

    const entry = await prisma.weightEntry.update({
      where: { id: entryId },
      data: {
        ...parsed.data,
        ...(parsed.data.weightKg !== undefined
          ? { weightKg: round1(parsed.data.weightKg) }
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
      return jsonError("Invalid weight entry ID", 400);
    }

    const existing = await prisma.weightEntry.findUnique({ where: { id: entryId } });
    if (!existing) return jsonError("Weight entry not found", 404);

    await prisma.weightEntry.delete({ where: { id: entryId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

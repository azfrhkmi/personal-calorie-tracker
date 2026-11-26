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
    const entryId = Number(id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return jsonError("Invalid water entry ID", 400);
    }

    const existing = await prisma.waterEntry.findUnique({ where: { id: entryId } });
    if (!existing) return jsonError("Water entry not found", 404);

    await prisma.waterEntry.delete({ where: { id: entryId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

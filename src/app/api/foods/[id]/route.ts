import { NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { foodSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const foodId = Number(id);
    if (!Number.isInteger(foodId) || foodId <= 0) {
      return jsonError("Invalid food ID", 400);
    }

    const parsed = await parseJsonBody(request, foodSchema.partial());
    if (!parsed.ok) return parsed.response;

    const existing = await prisma.food.findUnique({ where: { id: foodId } });
    if (!existing) return jsonError("Food not found", 404);

    const food = await prisma.food.update({
      where: { id: foodId },
      data: parsed.data,
    });

    return NextResponse.json({ food });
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
    const foodId = Number(id);
    if (!Number.isInteger(foodId) || foodId <= 0) {
      return jsonError("Invalid food ID", 400);
    }

    const existing = await prisma.food.findUnique({ where: { id: foodId } });
    if (!existing) return jsonError("Food not found", 404);

    await prisma.food.delete({ where: { id: foodId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

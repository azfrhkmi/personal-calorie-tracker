import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { deleteUploadedImage } from "@/lib/security";
import {
  dateStrSchema,
  mealCategorySchema,
  timeStrSchema,
} from "@/lib/validation";

const mealPatchSchema = z.object({
  category: mealCategorySchema.optional(),
  dateStr: dateStrSchema.optional(),
  timeStr: timeStrSchema.optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { id } = await ctx.params;
    const mealId = Number(id);
    if (!Number.isInteger(mealId) || mealId <= 0) {
      return jsonError("Invalid meal ID", 400);
    }

    const parsed = await parseJsonBody(request, mealPatchSchema);
    if (!parsed.ok) return parsed.response;

    const existing = await prisma.meal.findUnique({ where: { id: mealId } });
    if (!existing) return jsonError("Meal not found", 404);

    const meal = await prisma.meal.update({
      where: { id: mealId },
      data: parsed.data,
      include: { items: true },
    });

    return NextResponse.json({ meal });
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
    const mealId = Number(id);
    if (!Number.isInteger(mealId) || mealId <= 0) {
      return jsonError("Invalid meal ID", 400);
    }

    const existing = await prisma.meal.findUnique({ where: { id: mealId } });
    if (!existing) return jsonError("Meal not found", 404);

    if (existing.imagePath) {
      await deleteUploadedImage(existing.imagePath);
    }

    await prisma.meal.delete({ where: { id: mealId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

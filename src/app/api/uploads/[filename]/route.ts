import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  handleUnexpectedError,
  jsonError,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import {
  UPLOADS_DIR,
  deleteUploadedImage,
  isValidSafeFilename,
} from "@/lib/security";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ filename: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const { filename } = await ctx.params;
    if (!isValidSafeFilename(filename)) {
      return jsonError("Invalid filename", 400);
    }

    const fullPath = path.join(UPLOADS_DIR, filename);
    const bytes = await fs.readFile(fullPath).catch(() => null);
    if (!bytes) return jsonError("Image not found", 404);

    const ext = path.extname(filename).toLowerCase();
    const contentType =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/jpeg";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ filename: string }> }
) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const { filename } = await ctx.params;
    if (!isValidSafeFilename(filename)) {
      return jsonError("Invalid filename", 400);
    }

    const removed = await deleteUploadedImage(filename);
    await prisma.meal.updateMany({
      where: { imagePath: filename },
      data: { imagePath: null },
    });

    return NextResponse.json({ deleted: removed });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

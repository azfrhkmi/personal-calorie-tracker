import { NextResponse } from "next/server";
import {
  handleUnexpectedError,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { prisma } from "@/lib/prisma";
import {
  deleteAllUploadedImages,
  listUploadedImages,
} from "@/lib/security";

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const files = await listUploadedImages();
    const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
    return NextResponse.json({ files, totalBytes });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function DELETE() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const deletedCount = await deleteAllUploadedImages();
    await prisma.meal.updateMany({
      where: { imagePath: { not: null } },
      data: { imagePath: null },
    });
    return NextResponse.json({ deletedCount });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

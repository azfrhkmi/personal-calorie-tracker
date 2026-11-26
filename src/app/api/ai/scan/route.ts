import { NextResponse } from "next/server";
import { resolveScannedFoodsAgainstCatalog } from "@/lib/food-matcher";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  getAIStatusSummary,
  runVisionFoodAnalysis,
} from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/types";
import {
  handleUnexpectedError,
  jsonError,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  saveUploadedImage,
} from "@/lib/security";

export const UNCERTAINTY_NOTICE =
  "AI food recognition provides estimates. Actual calories may differ depending on portion size, ingredients, cooking oil and preparation methods.";

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const contentType = request.headers.get("content-type") || "";

    let imageBuffer: Buffer | null = null;
    let mimeType = "image/jpeg";
    let overrideProvider: "GEMINI" | "OLLAMA" | undefined;
    let saveLocalImage = true;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("image");
      const providerField = formData.get("provider");
      const saveField = formData.get("saveImage");

      if (providerField === "GEMINI" || providerField === "OLLAMA") {
        overrideProvider = providerField;
      }
      if (saveField === "false") {
        saveLocalImage = false;
      }

      if (!(file instanceof File)) {
        return jsonError("Missing image file", 400);
      }

      mimeType = file.type || "image/jpeg";
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase())) {
        return jsonError(
          "Unsupported image format. Please upload JPEG, PNG, or WebP.",
          400
        );
      }

      if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
        return jsonError(
          "Image file must be between 1 byte and 4 MB after compression.",
          413
        );
      }

      const arr = await file.arrayBuffer();
      imageBuffer = Buffer.from(arr);
    } else {
      const body = (await request.json().catch(() => null)) as {
        base64Image?: string;
        mimeType?: string;
        provider?: "GEMINI" | "OLLAMA";
        saveImage?: boolean;
      } | null;

      if (!body?.base64Image) {
        return jsonError("Missing image payload", 400);
      }
      mimeType = body.mimeType || "image/jpeg";
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase())) {
        return jsonError("Unsupported image format", 400);
      }

      const cleanBase64 = body.base64Image.replace(
        /^data:image\/[a-zA-Z+]+;base64,/,
        ""
      );
      imageBuffer = Buffer.from(cleanBase64, "base64");
      if (
        imageBuffer.byteLength === 0 ||
        imageBuffer.byteLength > MAX_IMAGE_BYTES
      ) {
        return jsonError(
          "Image payload exceeds 4 MB limit or is empty.",
          413
        );
      }

      if (body.provider === "GEMINI" || body.provider === "OLLAMA") {
        overrideProvider = body.provider;
      }
      if (body.saveImage === false) {
        saveLocalImage = false;
      }
    }

    const imagePath = saveLocalImage
      ? await saveUploadedImage(imageBuffer, mimeType)
      : null;

    const base64Image = imageBuffer.toString("base64");

    try {
      const aiResult = await runVisionFoodAnalysis({
        base64Image,
        mimeType,
        overrideProvider,
      });

      const foods = await prisma.food.findMany();
      const enrichedItems = resolveScannedFoodsAgainstCatalog(
        aiResult.data.foods,
        foods
      );

      return NextResponse.json({
        provider: aiResult.provider,
        model: aiResult.model,
        imagePath,
        notes: aiResult.data.notes,
        items: enrichedItems,
        uncertaintyNotice: UNCERTAINTY_NOTICE,
      });
    } catch (err) {
      if (err instanceof AIProviderError) {
        const statusSummary = await getAIStatusSummary();
        return NextResponse.json(
          {
            error: err.message,
            code: err.code,
            isQuotaError: err.isQuotaError,
            imagePath,
            ollamaAvailable: statusSummary.ollamaAvailable,
            ollamaModel: statusSummary.ollamaModel,
          },
          { status: err.httpStatus }
        );
      }
      throw err;
    }
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

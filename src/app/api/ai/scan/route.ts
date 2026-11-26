import { NextResponse } from "next/server";
import { resolveScannedFoodsAgainstCatalog } from "@/lib/food-matcher";
import { BUILTIN_FOODS } from "@/lib/nutrition-catalog";
import { runStatelessVisionFoodAnalysis } from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/types";
import { handleUnexpectedError, jsonError } from "@/lib/api-helpers";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from "@/lib/security";

export const UNCERTAINTY_NOTICE =
  "AI food recognition provides estimates. Actual calories may differ depending on portion size, ingredients, cooking oil and preparation methods.";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";

    let imageBuffer: Buffer | null = null;
    let mimeType = "image/jpeg";
    let provider: "GEMINI" | "OLLAMA" | "MANUAL" | undefined;
    let geminiModel: string | undefined;
    let ollamaEndpoint: string | undefined;
    let ollamaModel: string | undefined;
    let clientQuotaExhausted = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("image");
      const providerField = formData.get("provider");
      const modelField = formData.get("geminiModel");
      const ollamaUrlField = formData.get("ollamaEndpoint");
      const ollamaModelField = formData.get("ollamaModel");
      const quotaField = formData.get("quotaExhausted");

      if (
        providerField === "GEMINI" ||
        providerField === "OLLAMA" ||
        providerField === "MANUAL"
      ) {
        provider = providerField;
      }
      if (typeof modelField === "string" && modelField.trim()) {
        geminiModel = modelField.trim();
      }
      if (typeof ollamaUrlField === "string" && ollamaUrlField.trim()) {
        ollamaEndpoint = ollamaUrlField.trim();
      }
      if (typeof ollamaModelField === "string" && ollamaModelField.trim()) {
        ollamaModel = ollamaModelField.trim();
      }
      if (quotaField === "true") {
        clientQuotaExhausted = true;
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
        provider?: "GEMINI" | "OLLAMA" | "MANUAL";
        geminiModel?: string;
        ollamaEndpoint?: string;
        ollamaModel?: string;
        quotaExhausted?: boolean;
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

      if (
        body.provider === "GEMINI" ||
        body.provider === "OLLAMA" ||
        body.provider === "MANUAL"
      ) {
        provider = body.provider;
      }
      geminiModel = body.geminiModel;
      ollamaEndpoint = body.ollamaEndpoint;
      ollamaModel = body.ollamaModel;
      clientQuotaExhausted = Boolean(body.quotaExhausted);
    }

    const base64Image = imageBuffer.toString("base64");

    try {
      const aiResult = await runStatelessVisionFoodAnalysis({
        base64Image,
        mimeType,
        provider,
        geminiModel,
        ollamaEndpoint,
        ollamaModel,
        clientQuotaExhausted,
      });

      const enrichedItems = resolveScannedFoodsAgainstCatalog(
        aiResult.data.foods,
        BUILTIN_FOODS
      );

      return NextResponse.json({
        provider: aiResult.provider,
        model: aiResult.model,
        notes: aiResult.data.notes,
        items: enrichedItems,
        uncertaintyNotice: UNCERTAINTY_NOTICE,
      });
    } catch (err) {
      if (err instanceof AIProviderError) {
        return NextResponse.json(
          {
            error: err.message,
            code: err.code,
            isQuotaError: err.isQuotaError,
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

import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  VERIFIED_FREE_TIER_MODELS,
  isBlockedPaidModel,
  listLiveGeminiModels,
  testGeminiConnection,
} from "@/lib/ai/gemini";
import { testOllamaConnection } from "@/lib/ai/ollama";
import { getAIStatusSummary } from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/types";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { aiSettingsUpdateSchema } from "@/lib/validation";

const aiActionSchema = z.object({
  action: z.enum(["test_gemini", "test_ollama", "list_gemini_models"]),
  model: z.string().trim().optional(),
  endpoint: z.string().trim().optional(),
});

export async function GET() {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const status = await getAIStatusSummary();
    return NextResponse.json({
      status,
      verifiedFreeTierModels: VERIFIED_FREE_TIER_MODELS,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, aiSettingsUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const data = parsed.data;

    if (data.geminiModel && isBlockedPaidModel(data.geminiModel)) {
      return jsonError(
        `Model "${data.geminiModel}" is blocked by the Zero Cost Policy. Select a Gemini Free Tier Flash or Flash-Lite model.`,
        400
      );
    }

    await prisma.aISettings.update({
      where: { id: 1 },
      data: {
        ...(data.activeProvider ? { activeProvider: data.activeProvider } : {}),
        ...(data.geminiModel ? { geminiModel: data.geminiModel } : {}),
        ...(data.ollamaEndpoint ? { ollamaEndpoint: data.ollamaEndpoint } : {}),
        ...(data.ollamaModel ? { ollamaModel: data.ollamaModel } : {}),
        ...(data.resetQuotaFlag
          ? {
              quotaExhausted: false,
              quotaExhaustedAt: null,
              lastError: null,
              lastErrorCode: null,
            }
          : {}),
      },
    });

    const status = await getAIStatusSummary();
    return NextResponse.json({ status });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, aiActionSchema);
    if (!parsed.ok) return parsed.response;

    const settings = await prisma.aISettings.findUniqueOrThrow({
      where: { id: 1 },
    });

    if (parsed.data.action === "test_gemini") {
      const model = parsed.data.model || settings.geminiModel;
      try {
        const result = await testGeminiConnection(model);
        await prisma.aISettings.update({
          where: { id: 1 },
          data: {
            lastSuccessAt: new Date(),
            lastError: null,
            lastErrorCode: null,
            quotaExhausted: false,
            quotaExhaustedAt: null,
          },
        });
        return NextResponse.json({
          ok: true,
          message: `Connected to Gemini Free Tier (${result.model}).`,
          status: await getAIStatusSummary(),
        });
      } catch (err) {
        const aiErr =
          err instanceof AIProviderError
            ? err
            : new AIProviderError("GEMINI_NETWORK_ERROR", String(err), 502);
        await prisma.aISettings.update({
          where: { id: 1 },
          data: {
            lastError: aiErr.message,
            lastErrorCode: aiErr.code,
            ...(aiErr.isQuotaError
              ? { quotaExhausted: true, quotaExhaustedAt: new Date() }
              : {}),
          },
        });
        return NextResponse.json(
          {
            ok: false,
            error: aiErr.message,
            code: aiErr.code,
            isQuotaError: aiErr.isQuotaError,
            status: await getAIStatusSummary(),
          },
          { status: aiErr.httpStatus }
        );
      }
    }

    if (parsed.data.action === "test_ollama") {
      const endpoint = parsed.data.endpoint || settings.ollamaEndpoint;
      const model = parsed.data.model || settings.ollamaModel;
      try {
        const result = await testOllamaConnection(endpoint, model);
        await prisma.aISettings.update({
          where: { id: 1 },
          data: {
            lastSuccessAt: new Date(),
            lastError: null,
            lastErrorCode: null,
          },
        });
        return NextResponse.json({
          ok: true,
          message: `Ollama reachable with model "${result.model}".`,
          installedModels: result.installedModels,
          status: await getAIStatusSummary(),
        });
      } catch (err) {
        const aiErr =
          err instanceof AIProviderError
            ? err
            : new AIProviderError("OLLAMA_UNAVAILABLE", String(err), 503);
        return NextResponse.json(
          {
            ok: false,
            error: aiErr.message,
            code: aiErr.code,
            status: await getAIStatusSummary(),
          },
          { status: aiErr.httpStatus }
        );
      }
    }

    // list_gemini_models
    try {
      const models = await listLiveGeminiModels();
      return NextResponse.json({ ok: true, models });
    } catch (err) {
      const aiErr =
        err instanceof AIProviderError
          ? err
          : new AIProviderError("GEMINI_NETWORK_ERROR", String(err), 502);
      return NextResponse.json(
        { ok: false, error: aiErr.message, code: aiErr.code },
        { status: aiErr.httpStatus }
      );
    }
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

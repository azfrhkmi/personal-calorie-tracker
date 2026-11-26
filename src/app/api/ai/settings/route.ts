import { NextResponse } from "next/server";
import { z } from "zod";
import {
  VERIFIED_FREE_TIER_MODELS,
  listLiveGeminiModels,
  testGeminiConnection,
} from "@/lib/ai/gemini";
import { testOllamaConnection } from "@/lib/ai/ollama";
import { getServerAIConfigSummary } from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/types";
import { handleUnexpectedError, parseJsonBody } from "@/lib/api-helpers";

const aiActionSchema = z.object({
  action: z.enum(["test_gemini", "test_ollama", "list_gemini_models"]),
  model: z.string().trim().optional(),
  endpoint: z.string().trim().optional(),
});

export async function GET(request?: Request) {
  void request?.headers.get("accept");
  return NextResponse.json({
    serverConfig: getServerAIConfigSummary(),
    verifiedFreeTierModels: VERIFIED_FREE_TIER_MODELS,
  });
}

export async function POST(request: Request) {
  try {
    const parsed = await parseJsonBody(request, aiActionSchema);
    if (!parsed.ok) return parsed.response;

    const defaults = getServerAIConfigSummary();

    if (parsed.data.action === "test_gemini") {
      const model = parsed.data.model || defaults.defaultGeminiModel;
      try {
        const result = await testGeminiConnection(model);
        return NextResponse.json({
          ok: true,
          message: `Connected to Gemini Free Tier (${result.model}).`,
          model: result.model,
        });
      } catch (err) {
        const aiErr =
          err instanceof AIProviderError
            ? err
            : new AIProviderError("GEMINI_NETWORK_ERROR", String(err), 502);
        return NextResponse.json(
          {
            ok: false,
            error: aiErr.message,
            code: aiErr.code,
            isQuotaError: aiErr.isQuotaError,
          },
          { status: aiErr.httpStatus }
        );
      }
    }

    if (parsed.data.action === "test_ollama") {
      const endpoint = parsed.data.endpoint || defaults.defaultOllamaEndpoint;
      const model = parsed.data.model || defaults.defaultOllamaModel;
      try {
        const result = await testOllamaConnection(endpoint, model);
        return NextResponse.json({
          ok: true,
          message: `Ollama reachable with model "${result.model}".`,
          installedModels: result.installedModels,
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
          },
          { status: aiErr.httpStatus }
        );
      }
    }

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

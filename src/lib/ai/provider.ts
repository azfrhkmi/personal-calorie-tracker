import {
  FREE_TIER_OVERLOAD_FALLBACK_MODELS,
  analyzeFoodImageWithGemini,
  hasGeminiApiKey,
  isBlockedPaidModel,
} from "./gemini";
import { analyzeFoodImageWithOllama } from "./ollama";
import { AIProviderError, type VisionAnalysisResult } from "./types";

export interface StatelessScanRequestOptions {
  base64Image: string;
  mimeType: string;
  provider?: "GEMINI" | "OLLAMA" | "MANUAL";
  geminiModel?: string;
  ollamaEndpoint?: string;
  ollamaModel?: string;
  clientQuotaExhausted?: boolean;
}

export function getServerAIConfigSummary() {
  return {
    geminiConfigured: hasGeminiApiKey(),
    defaultGeminiModel:
      process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
    defaultOllamaEndpoint:
      process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434",
    defaultOllamaModel:
      process.env.OLLAMA_VISION_MODEL?.trim() || "llava",
    quotaNotice:
      "Stateless Free Tier mode: Google does not expose remaining-quota balances via API. Request counts and quota pauses are tracked locally in your browser.",
  };
}

/**
 * Stateless AI vision runner (no SQLite, no disk writes).
 * Enforces Zero-Cost Policy: Free Tier Gemini or optional user-hosted Ollama only.
 */
export async function runStatelessVisionFoodAnalysis(
  opts: StatelessScanRequestOptions
): Promise<VisionAnalysisResult> {
  const provider = opts.provider || "GEMINI";

  if (provider === "MANUAL") {
    throw new AIProviderError(
      "MANUAL_MODE_ONLY",
      "AI provider is set to Manual Entry. Switch to Gemini Free Tier in Settings or log food manually.",
      400,
      false
    );
  }

  if (provider === "GEMINI") {
    if (opts.clientQuotaExhausted) {
      throw new AIProviderError(
        "GEMINI_QUOTA_EXHAUSTED",
        "Gemini free quota reached. AI requests are paused to ensure zero charges. Use Manual Entry or reset quota status in Settings once your Free Tier quota resets.",
        429,
        true
      );
    }

    const model =
      opts.geminiModel?.trim() ||
      process.env.GEMINI_MODEL?.trim() ||
      "gemini-3.8-flash";

    if (isBlockedPaidModel(model)) {
      throw new AIProviderError(
        "GEMINI_MODEL_UNAVAILABLE",
        `Model "${model}" is blocked by the Zero Cost Policy. Select a Gemini Free Tier Flash or Flash-Lite model.`,
        400,
        false
      );
    }

    const fallbackCandidates = FREE_TIER_OVERLOAD_FALLBACK_MODELS.filter(
      (candidate) => candidate !== model && !isBlockedPaidModel(candidate)
    ).slice(0, 2);
    const modelsToTry = [model, ...fallbackCandidates];

    let lastError: unknown;
    for (const candidateModel of modelsToTry) {
      try {
        const data = await analyzeFoodImageWithGemini({
          model: candidateModel,
          base64Image: opts.base64Image,
          mimeType: opts.mimeType,
        });
        return {
          provider: "GEMINI",
          model: candidateModel,
          data,
        };
      } catch (err) {
        lastError = err;
        // Zero Cost Policy: only switch among sibling Free Tier Flash models on 503 overload,
        // timeout, or unavailable/retired model ID; never retry on 429 quota exhaustion or auth errors.
        const retryableForFreeSibling =
          err instanceof AIProviderError &&
          !err.isQuotaError &&
          (err.code === "GEMINI_MODEL_OVERLOADED" ||
            err.code === "GEMINI_TIMEOUT" ||
            err.code === "GEMINI_MODEL_UNAVAILABLE");
        if (!retryableForFreeSibling) {
          throw err;
        }
      }
    }

    throw lastError;
  }

  const endpoint =
    opts.ollamaEndpoint?.trim() ||
    process.env.OLLAMA_BASE_URL?.trim() ||
    "http://127.0.0.1:11434";
  const model =
    opts.ollamaModel?.trim() ||
    process.env.OLLAMA_VISION_MODEL?.trim() ||
    "llava";

  const data = await analyzeFoodImageWithOllama({
    endpoint,
    model,
    base64Image: opts.base64Image,
  });

  return {
    provider: "OLLAMA",
    model,
    data,
  };
}

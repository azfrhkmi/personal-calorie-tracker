import { getLocalDateStr } from "../calculations";
import { ensureDatabaseReady, prisma } from "../prisma";
import {
  analyzeFoodImageWithGemini,
  generateWeeklyInsightWithGemini,
  hasGeminiApiKey,
} from "./gemini";
import {
  analyzeFoodImageWithOllama,
  checkOllamaStatus,
  generateWeeklyInsightWithOllama,
} from "./ollama";
import {
  AIProviderError,
  type AggregatedWeeklyStats,
  type VisionAnalysisResult,
  type WeeklyReportAIResult,
} from "./types";

async function recordRequestSuccess(provider: string) {
  const today = getLocalDateStr();
  const current = await prisma.aISettings.findUnique({ where: { id: 1 } });
  const sameDay = current?.localRequestsDate === today;

  await prisma.aISettings.update({
    where: { id: 1 },
    data: {
      lastSuccessAt: new Date(),
      lastError: null,
      lastErrorCode: null,
      ...(provider === "GEMINI"
        ? {
            quotaExhausted: false,
            quotaExhaustedAt: null,
            localRequestsToday: sameDay ? (current?.localRequestsToday ?? 0) + 1 : 1,
            localRequestsDate: today,
            localRequestsTotal: (current?.localRequestsTotal ?? 0) + 1,
          }
        : {
            localRequestsToday: sameDay ? (current?.localRequestsToday ?? 0) + 1 : 1,
            localRequestsDate: today,
            localRequestsTotal: (current?.localRequestsTotal ?? 0) + 1,
          }),
    },
  });
}

async function recordRequestError(err: AIProviderError, provider: string) {
  const today = getLocalDateStr();
  const current = await prisma.aISettings.findUnique({ where: { id: 1 } });
  const sameDay = current?.localRequestsDate === today;

  await prisma.aISettings.update({
    where: { id: 1 },
    data: {
      lastError: err.message,
      lastErrorCode: err.code,
      ...(err.isQuotaError && provider === "GEMINI"
        ? {
            quotaExhausted: true,
            quotaExhaustedAt: new Date(),
          }
        : {}),
      localRequestsToday: sameDay ? (current?.localRequestsToday ?? 0) + 1 : 1,
      localRequestsDate: today,
      localRequestsTotal: (current?.localRequestsTotal ?? 0) + 1,
    },
  });
}

export async function getAIStatusSummary() {
  await ensureDatabaseReady();
  const settings = await prisma.aISettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  const ollama = await checkOllamaStatus(
    settings.ollamaEndpoint,
    settings.ollamaModel
  );
  const today = getLocalDateStr();

  return {
    activeProvider: settings.activeProvider,
    geminiConfigured: hasGeminiApiKey(),
    geminiModel: settings.geminiModel,
    quotaExhausted: settings.quotaExhausted,
    quotaExhaustedAt: settings.quotaExhaustedAt,
    ollamaEndpoint: settings.ollamaEndpoint,
    ollamaModel: settings.ollamaModel,
    ollamaAvailable: ollama.available && ollama.modelInstalled,
    ollamaServerReachable: ollama.available,
    ollamaInstalledModels: ollama.installedModels,
    ollamaError: ollama.error,
    lastSuccessAt: settings.lastSuccessAt,
    lastError: settings.lastError,
    lastErrorCode: settings.lastErrorCode,
    localRequestsToday:
      settings.localRequestsDate === today ? settings.localRequestsToday : 0,
    localRequestsTotal: settings.localRequestsTotal,
    quotaNotice:
      "Google does not expose a programmatic remaining-quota endpoint for Free Tier keys. Local counts track requests sent from this device only.",
  };
}

export async function runVisionFoodAnalysis(params: {
  base64Image: string;
  mimeType: string;
  overrideProvider?: "GEMINI" | "OLLAMA";
}): Promise<VisionAnalysisResult> {
  await ensureDatabaseReady();
  const settings = await prisma.aISettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  const provider = params.overrideProvider || settings.activeProvider;

  if (provider === "MANUAL") {
    throw new AIProviderError(
      "MANUAL_MODE_ONLY",
      "AI provider is set to Manual Entry. Switch to Gemini Free Tier or Ollama in Settings, or log foods manually.",
      400,
      false
    );
  }

  if (provider === "GEMINI") {
    // STRICT FREE TIER GUARD: If quota was hit, stop immediately without auto-upgrading or retrying
    if (settings.quotaExhausted) {
      throw new AIProviderError(
        "GEMINI_QUOTA_EXHAUSTED",
        "Gemini free quota reached. Further Gemini requests are stopped to ensure zero charges. Use Manual Entry, switch to Ollama (if available), or reset status in Settings once your daily Free Tier quota resets.",
        429,
        true
      );
    }

    try {
      const data = await analyzeFoodImageWithGemini({
        model: settings.geminiModel,
        base64Image: params.base64Image,
        mimeType: params.mimeType,
      });
      await recordRequestSuccess("GEMINI");
      return {
        provider: "GEMINI",
        model: settings.geminiModel,
        data,
      };
    } catch (err) {
      const aiErr =
        err instanceof AIProviderError
          ? err
          : new AIProviderError("GEMINI_NETWORK_ERROR", String(err), 502, false);
      await recordRequestError(aiErr, "GEMINI");
      throw aiErr;
    }
  }

  // OLLAMA local provider
  try {
    const data = await analyzeFoodImageWithOllama({
      endpoint: settings.ollamaEndpoint,
      model: settings.ollamaModel,
      base64Image: params.base64Image,
    });
    await recordRequestSuccess("OLLAMA");
    return {
      provider: "OLLAMA",
      model: settings.ollamaModel,
      data,
    };
  } catch (err) {
    const aiErr =
      err instanceof AIProviderError
        ? err
        : new AIProviderError("OLLAMA_UNAVAILABLE", String(err), 503, false);
    await recordRequestError(aiErr, "OLLAMA");
    throw aiErr;
  }
}

export async function runWeeklyReportInsights(
  stats: AggregatedWeeklyStats,
  overrideProvider?: "GEMINI" | "OLLAMA"
): Promise<WeeklyReportAIResult> {
  await ensureDatabaseReady();
  const settings = await prisma.aISettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  const provider = overrideProvider || settings.activeProvider;

  if (provider === "MANUAL") {
    throw new AIProviderError(
      "MANUAL_MODE_ONLY",
      "AI is in Manual Mode; showing locally computed report.",
      400,
      false
    );
  }

  if (provider === "GEMINI") {
    if (settings.quotaExhausted) {
      throw new AIProviderError(
        "GEMINI_QUOTA_EXHAUSTED",
        "Gemini free quota reached; showing local statistics report instead.",
        429,
        true
      );
    }
    try {
      const insights = await generateWeeklyInsightWithGemini({
        model: settings.geminiModel,
        stats,
      });
      await recordRequestSuccess("GEMINI");
      return { provider: "GEMINI", model: settings.geminiModel, insights };
    } catch (err) {
      const aiErr =
        err instanceof AIProviderError
          ? err
          : new AIProviderError("GEMINI_NETWORK_ERROR", String(err), 502, false);
      await recordRequestError(aiErr, "GEMINI");
      throw aiErr;
    }
  }

  try {
    const insights = await generateWeeklyInsightWithOllama({
      endpoint: settings.ollamaEndpoint,
      model: settings.ollamaModel,
      stats,
    });
    await recordRequestSuccess("OLLAMA");
    return { provider: "OLLAMA", model: settings.ollamaModel, insights };
  } catch (err) {
    const aiErr =
      err instanceof AIProviderError
        ? err
        : new AIProviderError("OLLAMA_UNAVAILABLE", String(err), 503, false);
    await recordRequestError(aiErr, "OLLAMA");
    throw aiErr;
  }
}

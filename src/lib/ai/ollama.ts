import {
  aiFoodRecognitionSchema,
  aiWeeklyInsightSchema,
} from "../validation";
import { sanitizeErrorMessage } from "../security";
import {
  AIProviderError,
  type AIFoodRecognitionOutput,
  type AIWeeklyInsightOutput,
  type AggregatedWeeklyStats,
} from "./types";

function normalizeBaseUrl(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/, "");
}

function isLocalHostname(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.hostname === "127.0.0.1" ||
      url.hostname === "localhost" ||
      url.hostname === "::1" ||
      url.hostname.startsWith("192.168.") ||
      url.hostname.startsWith("10.")
    );
  } catch {
    return false;
  }
}

export async function checkOllamaStatus(
  endpoint: string,
  configuredModel: string
): Promise<{
  available: boolean;
  installedModels: string[];
  modelInstalled: boolean;
  error?: string;
}> {
  const baseUrl = normalizeBaseUrl(endpoint || "http://127.0.0.1:11434");
  if (!isLocalHostname(baseUrl)) {
    return {
      available: false,
      installedModels: [],
      modelInstalled: false,
      error: "Ollama endpoint must point to localhost or a local LAN host.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        available: false,
        installedModels: [],
        modelInstalled: false,
        error: `Ollama responded with HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    const installedModels = (json.models || [])
      .map((m) => m.name || m.model || "")
      .filter(Boolean);

    const target = configuredModel.trim().toLowerCase();
    const modelInstalled = installedModels.some(
      (m) =>
        m.toLowerCase() === target || m.toLowerCase().startsWith(`${target}:`)
    );

    return {
      available: true,
      installedModels,
      modelInstalled,
    };
  } catch (err) {
    return {
      available: false,
      installedModels: [],
      modelInstalled: false,
      error:
        err instanceof Error && err.name === "AbortError"
          ? "Ollama did not respond within 3s (not running or not installed)."
          : "Ollama is not reachable at the configured local endpoint.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testOllamaConnection(
  endpoint: string,
  model: string
): Promise<{
  ok: true;
  model: string;
  installedModels: string[];
}> {
  const status = await checkOllamaStatus(endpoint, model);
  if (!status.available) {
    throw new AIProviderError(
      "OLLAMA_UNAVAILABLE",
      status.error || "Ollama is not installed or not running locally.",
      503,
      false
    );
  }
  if (!status.modelInstalled) {
    throw new AIProviderError(
      "OLLAMA_MODEL_MISSING",
      `Ollama is running, but model "${model}" is not installed. Run "ollama pull ${model}" manually if you want to use it (automatic downloads are disabled).`,
      404,
      false
    );
  }
  return {
    ok: true,
    model,
    installedModels: status.installedModels,
  };
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("No JSON object found in Ollama output");
  }
}

export async function analyzeFoodImageWithOllama(params: {
  endpoint: string;
  model: string;
  base64Image: string;
}): Promise<AIFoodRecognitionOutput> {
  await testOllamaConnection(params.endpoint, params.model);
  const baseUrl = normalizeBaseUrl(params.endpoint);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  const prompt = `Analyze this food image and respond ONLY with a valid JSON object matching this exact shape:
{
  "foods": [
    {
      "name": "Nasi Lemak",
      "local_name": "Nasi Lemak",
      "estimated_weight_g": 180,
      "portion_description": "1 scoop",
      "possible_ingredients": ["coconut rice", "sambal"],
      "cooking_method": "steamed",
      "confidence": 0.85,
      "uncertainty": "Visual approximation only",
      "fallback_calories_per_100g": 170,
      "fallback_protein_per_100g": 4.5,
      "fallback_carbs_per_100g": 23,
      "fallback_fat_per_100g": 6.8
    }
  ],
  "notes": "Portion estimates are visual approximations."
}`;

  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        prompt,
        images: [params.base64Image],
        format: "json",
        stream: false,
      }),
    });

    if (!res.ok) {
      throw new AIProviderError(
        "OLLAMA_UNAVAILABLE",
        `Ollama returned HTTP ${res.status}.`,
        502,
        false
      );
    }

    const payload = (await res.json()) as { response?: string };
    if (!payload.response) {
      throw new AIProviderError(
        "OLLAMA_MALFORMED_RESPONSE",
        "Ollama returned an empty response.",
        502,
        false
      );
    }

    const parsed = extractJsonObject(payload.response);
    const validated = aiFoodRecognitionSchema.safeParse(parsed);
    if (!validated.success) {
      throw new AIProviderError(
        "OLLAMA_MALFORMED_RESPONSE",
        "Ollama output did not match the required food JSON structure.",
        502,
        false
      );
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    throw new AIProviderError(
      "OLLAMA_UNAVAILABLE",
      `Local Ollama error: ${sanitizeErrorMessage(err)}`,
      502,
      false
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWeeklyInsightWithOllama(params: {
  endpoint: string;
  model: string;
  stats: AggregatedWeeklyStats;
}): Promise<AIWeeklyInsightOutput> {
  await testOllamaConnection(params.endpoint, params.model);
  const baseUrl = normalizeBaseUrl(params.endpoint);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  const prompt = `Review these aggregated 7-day nutrition stats (no identity info). Do not invent numbers. Respond ONLY with valid JSON:
{
  "weekly_summary": "string",
  "positive_observations": ["string"],
  "areas_for_improvement": ["string"],
  "practical_suggestions": ["string"]
}

Stats:
${JSON.stringify(params.stats, null, 2)}`;

  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        prompt,
        format: "json",
        stream: false,
      }),
    });

    if (!res.ok) {
      throw new AIProviderError(
        "OLLAMA_UNAVAILABLE",
        `Ollama returned HTTP ${res.status}.`,
        502,
        false
      );
    }

    const payload = (await res.json()) as { response?: string };
    if (!payload.response) {
      throw new AIProviderError(
        "OLLAMA_MALFORMED_RESPONSE",
        "Ollama returned an empty response.",
        502,
        false
      );
    }
    const validated = aiWeeklyInsightSchema.safeParse(
      extractJsonObject(payload.response)
    );
    if (!validated.success) {
      throw new AIProviderError(
        "OLLAMA_MALFORMED_RESPONSE",
        "Ollama weekly insight output did not match expected schema.",
        502,
        false
      );
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    throw new AIProviderError(
      "OLLAMA_UNAVAILABLE",
      `Local Ollama error: ${sanitizeErrorMessage(err)}`,
      502,
      false
    );
  } finally {
    clearTimeout(timeout);
  }
}

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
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

export const VERIFIED_FREE_TIER_MODELS = [
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash (Latest Free Tier)",
    note: "Multimodal vision & structured JSON; auto-retries via 3.5 Flash-Lite during demand spikes.",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Fast & Reliable Free Tier)",
    note: "High-throughput low-latency Free Tier model; recommended when 3.8 Flash is busy.",
  },
  {
    id: "gemini-3.6-flash",
    label: "Gemini 3.6 Flash (Free Tier)",
    note: "Alternative Free Tier Flash multimodal model.",
  },
  {
    id: "gemini-3.7-flash",
    label: "Gemini 3.7 Flash (Free Tier)",
    note: "Alternative Free Tier Flash multimodal model.",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite (Free Tier)",
    note: "Lightweight Free Tier fallback option.",
  },
] as const;

/**
 * Strict Free Tier Flash-only siblings used solely for temporary 503 overload / timeout / retired-model retries
 * (never used on 429 quota exhaustion and never includes paid-tier models).
 */
export const FREE_TIER_OVERLOAD_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
] as const;

const PAID_ONLY_MODEL_PATTERNS = [
  /\bpro\b/i,
  /-pro(?:-|$)/i,
  /\bultra\b/i,
  /\bargon\b/i,
  /\bcarbon\b/i,
  /\bimagen\b/i,
  /\bveo\b/i,
];

export function isBlockedPaidModel(modelId: string): boolean {
  return PAID_ONLY_MODEL_PATTERNS.some((re) => re.test(modelId.trim()));
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "your_free_gemini_api_key_here") return null;
  return key;
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey() !== null;
}

const GEMINI_EXCLUDED_SCHEMA_KEYS = new Set([
  "$schema",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "pattern",
  "default",
  "additionalProperties",
]);

/**
 * Converts a Zod schema into a compact JSON Schema safe for Gemini's structured
 * output compiler (avoiding "too many states for serving" 400 errors) while
 * keeping strict length/range enforcement in local Zod safeParse validation.
 */
export function toGeminiResponseJsonSchema(
  schema: z.ZodType
): Record<string, unknown> {
  const stripConstraints = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      return node.map(stripConstraints);
    }
    if (node && typeof node === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        if (GEMINI_EXCLUDED_SCHEMA_KEYS.has(key)) continue;
        out[key] = stripConstraints(val);
      }
      return out;
    }
    return node;
  };
  return stripConstraints(z.toJSONSchema(schema)) as Record<string, unknown>;
}

function omitNullFields(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(omitNullFields);
  }
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (val === null) continue;
      out[key] = omitNullFields(val);
    }
    return out;
  }
  return node;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new AIProviderError(
              "GEMINI_TIMEOUT",
              `${label} timed out after ${Math.round(ms / 1000)}s.`,
              504,
              false
            )
          );
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function classifyGeminiError(err: unknown): AIProviderError {
  if (err instanceof AIProviderError) return err;

  const errObj = err as { status?: number; code?: number; message?: string };
  const status = errObj?.status ?? errObj?.code;
  const cleanMsg = sanitizeErrorMessage(err);
  const lower = cleanMsg.toLowerCase();

  if (
    status === 429 ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return new AIProviderError(
      "GEMINI_QUOTA_EXHAUSTED",
      "Gemini free quota reached. AI requests are paused without switching to paid billing; please use Manual Entry or an available local Ollama model.",
      429,
      true
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthorized")
  ) {
    return new AIProviderError(
      "GEMINI_INVALID_KEY",
      "Gemini API key was rejected. Verify GEMINI_API_KEY in .env.local from Google AI Studio.",
      401,
      false
    );
  }

  if (
    status === 503 ||
    lower.includes('"code":503') ||
    lower.includes("high demand") ||
    lower.includes('"status":"unavailable"') ||
    lower.includes("overloaded")
  ) {
    return new AIProviderError(
      "GEMINI_MODEL_OVERLOADED",
      "This Gemini Free Tier model is temporarily busy on Google's servers (503 high demand). Please retry or choose another Free Tier Flash model in Settings.",
      503,
      false
    );
  }

  if (status === 404 || lower.includes("not found") || lower.includes("is not supported")) {
    return new AIProviderError(
      "GEMINI_MODEL_UNAVAILABLE",
      `Selected Gemini model is unavailable or unsupported (${cleanMsg}). Choose another Free Tier Flash model in Settings.`,
      404,
      false
    );
  }

  if (
    lower.includes("fetch failed") ||
    lower.includes("enotfound") ||
    lower.includes("econnrefused") ||
    lower.includes("network")
  ) {
    return new AIProviderError(
      "GEMINI_NETWORK_ERROR",
      "Network failure contacting Gemini API. Check internet access or use Manual Entry.",
      503,
      false
    );
  }

  return new AIProviderError(
    "GEMINI_NETWORK_ERROR",
    `Gemini request failed: ${cleanMsg}`,
    502,
    false
  );
}

function assertReadyForGemini(model: string): { apiKey: string; model: string } {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AIProviderError(
      "GEMINI_KEY_MISSING",
      "GEMINI_API_KEY is not configured in .env.local. Add a free Google AI Studio key or switch to Manual / Ollama.",
      400,
      false
    );
  }
  const cleanModel = model.trim() || "gemini-3.8-flash";
  if (isBlockedPaidModel(cleanModel)) {
    throw new AIProviderError(
      "GEMINI_MODEL_UNAVAILABLE",
      `Model "${cleanModel}" is blocked by the Zero Cost Policy because it appears to be a paid-tier model. Use a Free Tier Flash or Flash-Lite model.`,
      400,
      false
    );
  }
  return { apiKey, model: cleanModel };
}

export async function testGeminiConnection(model: string): Promise<{
  ok: true;
  model: string;
  reply: string;
}> {
  const { apiKey, model: targetModel } = assertReadyForGemini(model);
  const ai = new GoogleGenAI({ apiKey });

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: targetModel,
        contents: 'Respond with exactly: {"status":"ok"}',
        config: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      }),
      15000,
      "Gemini connection test"
    );
    const text = response.text?.trim() || '{"status":"ok"}';
    return { ok: true, model: targetModel, reply: text };
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function listLiveGeminiModels(): Promise<
  Array<{ name: string; displayName?: string }>
> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AIProviderError(
      "GEMINI_KEY_MISSING",
      "GEMINI_API_KEY is not configured in .env.local.",
      400,
      false
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  try {
    const pager = await withTimeout(ai.models.list(), 15000, "Gemini model list");
    const models: Array<{ name: string; displayName?: string }> = [];
    for await (const m of pager) {
      const id = (m.name || "").replace(/^models\//, "");
      if (!id || isBlockedPaidModel(id)) continue;
      if (id.includes("flash") || id.includes("gemma")) {
        models.push({ name: id, displayName: m.displayName });
      }
      if (models.length >= 20) break;
    }
    return models;
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

const FOOD_RECOGNITION_PROMPT = `Analyze this food image carefully for a personal calorie tracker.
Identify each distinct food item visible on the plate or table (including Malaysian, Asian, and international dishes).
For each item provide:
- name: clear common food name (e.g. "Nasi Lemak", "Fried Chicken", "Boiled Egg", "Cucumber", "Sambal")
- local_name: optional regional/Malaysian name if applicable
- estimated_weight_g: realistic visual weight estimate in grams
- portion_description: brief human description (e.g. "1 medium scoop", "1 drumstick")
- possible_ingredients: array of key visible ingredients
- cooking_method: visually identifiable method (e.g. "steamed", "deep-fried", "boiled", "raw", "stir-fried")
- confidence: number between 0 and 1
- uncertainty: short note if hidden oil, sauce, coconut milk, or portion overlap creates uncertainty
- fallback_calories_per_100g, fallback_protein_per_100g, fallback_carbs_per_100g, fallback_fat_per_100g: conservative approximate macro estimates per 100g in case the item is missing from the user's local food catalog.

If the image does not clearly show food, return your best cautious identification with low confidence and explain in notes.`;

export async function analyzeFoodImageWithGemini(params: {
  model: string;
  base64Image: string;
  mimeType: string;
}): Promise<AIFoodRecognitionOutput> {
  const { apiKey, model: targetModel } = assertReadyForGemini(params.model);
  const ai = new GoogleGenAI({ apiKey });

  let rawText: string | undefined;
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: targetModel,
        contents: [
          { text: FOOD_RECOGNITION_PROMPT },
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.base64Image,
            },
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: toGeminiResponseJsonSchema(aiFoodRecognitionSchema),
          temperature: 0.2,
        },
      }),
      15000,
      "Gemini food vision analysis"
    );
    rawText = response.text;
  } catch (err) {
    throw classifyGeminiError(err);
  }

  if (!rawText) {
    throw new AIProviderError(
      "GEMINI_MALFORMED_RESPONSE",
      "Gemini returned an empty response.",
      502,
      false
    );
  }

  try {
    const parsedJson = omitNullFields(JSON.parse(rawText));
    const validated = aiFoodRecognitionSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AIProviderError(
        "GEMINI_MALFORMED_RESPONSE",
        "Gemini response did not match the expected nutrition schema.",
        502,
        false
      );
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    throw new AIProviderError(
      "GEMINI_MALFORMED_RESPONSE",
      "Gemini returned malformed JSON.",
      502,
      false
    );
  }
}

export async function generateWeeklyInsightWithGemini(params: {
  model: string;
  stats: AggregatedWeeklyStats;
}): Promise<AIWeeklyInsightOutput> {
  const { apiKey, model: targetModel } = assertReadyForGemini(params.model);
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are a practical nutrition coach reviewing ONLY aggregated 7-day statistics (no personal identity data).
Do not invent numbers that are not in the stats below. Provide encouraging, realistic, non-medical observations.

Aggregated Weekly Stats:
${JSON.stringify(params.stats, null, 2)}

Return structured JSON with:
- weekly_summary: concise 2-3 sentence summary based strictly on the logged data
- positive_observations: 1 to 4 positive points observed in the numbers
- areas_for_improvement: 1 to 4 gentle constructive areas
- practical_suggestions: 1 to 4 realistic everyday tips`;

  let rawText: string | undefined;
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: targetModel,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: toGeminiResponseJsonSchema(aiWeeklyInsightSchema),
          temperature: 0.3,
        },
      }),
      25000,
      "Gemini weekly report"
    );
    rawText = response.text;
  } catch (err) {
    throw classifyGeminiError(err);
  }

  if (!rawText) {
    throw new AIProviderError(
      "GEMINI_MALFORMED_RESPONSE",
      "Gemini returned an empty weekly report.",
      502,
      false
    );
  }

  try {
    const validated = aiWeeklyInsightSchema.safeParse(JSON.parse(rawText));
    if (!validated.success) {
      throw new AIProviderError(
        "GEMINI_MALFORMED_RESPONSE",
        "Gemini weekly report did not match schema.",
        502,
        false
      );
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    throw new AIProviderError(
      "GEMINI_MALFORMED_RESPONSE",
      "Gemini returned invalid JSON for weekly report.",
      502,
      false
    );
  }
}

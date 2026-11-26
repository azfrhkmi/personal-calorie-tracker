import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyGeminiError,
  isBlockedPaidModel,
  testGeminiConnection,
  toGeminiResponseJsonSchema,
} from "../lib/ai/gemini";
import { checkOllamaStatus } from "../lib/ai/ollama";
import { AIProviderError } from "../lib/ai/types";
import {
  aiFoodRecognitionSchema,
  aiWeeklyInsightSchema,
} from "../lib/validation";

describe("Zero-Cost Gemini Safeguards & Ollama Optionality", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    vi.restoreAllMocks();
  });

  it("blocks paid-only flagship models under Zero Cost Policy", () => {
    expect(isBlockedPaidModel("gemini-3.1-pro")).toBe(true);
    expect(isBlockedPaidModel("gemini-4-argon")).toBe(true);
    expect(isBlockedPaidModel("gemini-4-carbon")).toBe(true);
    expect(isBlockedPaidModel("gemini-3.8-flash")).toBe(false);
    expect(isBlockedPaidModel("gemini-3.5-flash-lite")).toBe(false);
  });

  it("fails clearly without charging when GEMINI_API_KEY is missing", async () => {
    await expect(testGeminiConnection("gemini-3.8-flash")).rejects.toMatchObject({
      code: "GEMINI_KEY_MISSING",
      isQuotaError: false,
    });
  });

  it("classifies 401/invalid API key errors safely without exposing key", () => {
    const err = classifyGeminiError(
      new Error("401 API_KEY_INVALID key=AIzaSyTestSecret1234567890123456")
    );
    expect(err).toBeInstanceOf(AIProviderError);
    expect(err.code).toBe("GEMINI_INVALID_KEY");
    expect(err.httpStatus).toBe(401);
    expect(err.message).not.toContain("AIzaSy");
  });

  it("classifies 429 RESOURCE_EXHAUSTED as GEMINI_QUOTA_EXHAUSTED without paid fallback", () => {
    const err = classifyGeminiError({
      status: 429,
      message: "RESOURCE_EXHAUSTED: Free tier daily quota exceeded",
    });
    expect(err.code).toBe("GEMINI_QUOTA_EXHAUSTED");
    expect(err.isQuotaError).toBe(true);
    expect(err.message).toContain("Gemini free quota reached");
  });

  it("classifies 503 high-demand errors cleanly as GEMINI_MODEL_OVERLOADED", () => {
    const err = classifyGeminiError(
      new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}'
      )
    );
    expect(err.code).toBe("GEMINI_MODEL_OVERLOADED");
    expect(err.httpStatus).toBe(503);
    expect(err.isQuotaError).toBe(false);
    expect(err.message).not.toContain('{"error"');
  });

  it("validates structured AI food JSON output strictly with Zod", () => {
    const valid = aiFoodRecognitionSchema.safeParse({
      foods: [
        { name: "Nasi Lemak", estimated_weight_g: 180, confidence: 0.85 },
        { name: "Fried Chicken", estimated_weight_g: 120, confidence: 0.8 },
        { name: "Boiled Egg", estimated_weight_g: 50, confidence: 0.95 },
      ],
      notes: "Portion estimates are visual approximations.",
    });
    expect(valid.success).toBe(true);

    const invalid = aiFoodRecognitionSchema.safeParse({
      foods: [{ name: "", estimated_weight_g: -10, confidence: 2.5 }],
    });
    expect(invalid.success).toBe(false);
  });

  it("strips state-heavy length and numeric bounds from Gemini responseJsonSchema", () => {
    const foodJson = JSON.stringify(
      toGeminiResponseJsonSchema(aiFoodRecognitionSchema)
    );
    const weeklyJson = JSON.stringify(
      toGeminiResponseJsonSchema(aiWeeklyInsightSchema)
    );
    for (const serialized of [foodJson, weeklyJson]) {
      expect(serialized).not.toContain("minItems");
      expect(serialized).not.toContain("maxItems");
      expect(serialized).not.toContain("maxLength");
      expect(serialized).not.toContain("minLength");
      expect(serialized).not.toContain("minimum");
      expect(serialized).not.toContain("maximum");
      expect(serialized).not.toContain("$schema");
    }
    expect(foodJson).toContain('"foods"');
    expect(foodJson).toContain('"estimated_weight_g"');
  });

  it("gracefully handles missing local Ollama without crashing", async () => {
    const status = await checkOllamaStatus("http://127.0.0.1:59998", "llava");
    expect(status.available).toBe(false);
    expect(status.modelInstalled).toBe(false);
    expect(status.error).toBeTruthy();
  });
});

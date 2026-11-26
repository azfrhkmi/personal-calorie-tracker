import { z } from "zod";
import {
  aiFoodRecognitionSchema,
  aiWeeklyInsightSchema,
} from "../validation";

export type AIFoodRecognitionOutput = z.infer<typeof aiFoodRecognitionSchema>;
export type AIFoodItem = AIFoodRecognitionOutput["foods"][number];
export type AIWeeklyInsightOutput = z.infer<typeof aiWeeklyInsightSchema>;

export type AIProviderType = "GEMINI" | "OLLAMA" | "MANUAL";

export type AIErrorCode =
  | "GEMINI_KEY_MISSING"
  | "GEMINI_INVALID_KEY"
  | "GEMINI_QUOTA_EXHAUSTED"
  | "GEMINI_MODEL_UNAVAILABLE"
  | "GEMINI_MODEL_OVERLOADED"
  | "GEMINI_NETWORK_ERROR"
  | "GEMINI_TIMEOUT"
  | "GEMINI_MALFORMED_RESPONSE"
  | "OLLAMA_UNAVAILABLE"
  | "OLLAMA_MODEL_MISSING"
  | "OLLAMA_MALFORMED_RESPONSE"
  | "MANUAL_MODE_ONLY";

export class AIProviderError extends Error {
  public readonly code: AIErrorCode;
  public readonly httpStatus: number;
  public readonly isQuotaError: boolean;

  constructor(
    code: AIErrorCode,
    message: string,
    httpStatus = 500,
    isQuotaError = false
  ) {
    super(message);
    this.name = "AIProviderError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.isQuotaError = isQuotaError;
  }
}

export interface AggregatedWeeklyStats {
  periodStart: string;
  periodEnd: string;
  daysLogged: number;
  dailyCalorieTarget: number | null;
  avgDailyCalories: number;
  avgDailyProteinG: number;
  avgDailyCarbsG: number;
  avgDailyFatG: number;
  daysOnOrBelowTarget: number;
  daysAboveTarget: number;
  topFoods: Array<{ name: string; count: number }>;
  weightStartKg: number | null;
  weightEndKg: number | null;
  exerciseSessions: number;
  totalExerciseMinutes: number;
  avgWaterMl: number;
}

export interface VisionAnalysisResult {
  provider: "GEMINI" | "OLLAMA";
  model: string;
  data: AIFoodRecognitionOutput;
}

export interface WeeklyReportAIResult {
  provider: "GEMINI" | "OLLAMA";
  model: string;
  insights: AIWeeklyInsightOutput;
}

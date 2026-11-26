import { NextResponse } from "next/server";
import { hasGeminiApiKey } from "@/lib/ai/gemini";
import { BUILTIN_FOODS } from "@/lib/nutrition-catalog";

export async function GET(request?: Request) {
  // Touch request headers so Next.js treats this GET route dynamically at request time.
  void request?.headers.get("accept");
  return NextResponse.json({
    ok: true,
    mode: "database-free-stateless",
    geminiConfigured: hasGeminiApiKey(),
    defaultGeminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
    builtinFoodCount: BUILTIN_FOODS.length,
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getLocalDateStr } from "@/lib/calculations";
import { buildAggregatedWeeklyReport } from "@/lib/reports";
import { runWeeklyReportInsights } from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/types";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { dateStrSchema } from "@/lib/validation";

const generateReportSchema = z.object({
  dateStr: dateStrSchema.default(getLocalDateStr()),
  provider: z.enum(["GEMINI", "OLLAMA"]).optional(),
});

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getLocalDateStr();
    const parsedDate = dateStrSchema.safeParse(rawDate);
    if (!parsedDate.success) return jsonError("Invalid date parameter", 400);

    const report = await buildAggregatedWeeklyReport(parsedDate.data);
    return NextResponse.json({
      ...report,
      aiInsights: null,
      aiProviderUsed: null,
      aiError: null,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    const parsed = await parseJsonBody(request, generateReportSchema);
    if (!parsed.ok) return parsed.response;

    const report = await buildAggregatedWeeklyReport(parsed.data.dateStr);

    try {
      const aiResult = await runWeeklyReportInsights(
        report.stats,
        parsed.data.provider
      );
      return NextResponse.json({
        ...report,
        aiInsights: aiResult.insights,
        aiProviderUsed: `${aiResult.provider} (${aiResult.model})`,
        aiError: null,
      });
    } catch (err) {
      const aiMessage =
        err instanceof AIProviderError
          ? err.message
          : "AI insights unavailable; showing locally generated statistics report.";
      return NextResponse.json({
        ...report,
        aiInsights: null,
        aiProviderUsed: null,
        aiError: aiMessage,
      });
    }
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

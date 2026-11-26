import { NextResponse } from "next/server";
import { getDateRangeList, getLocalDateStr } from "@/lib/calculations";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  parseJsonBody,
  requirePinUnlocked,
} from "@/lib/api-helpers";
import { dateStrSchema, waterEntrySchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const { searchParams } = new URL(request.url);
    const rawDate = searchParams.get("date") || getLocalDateStr();
    const parsedDate = dateStrSchema.safeParse(rawDate);
    if (!parsedDate.success) return jsonError("Invalid date parameter", 400);

    const dateStr = parsedDate.data;
    const weekDates = getDateRangeList(dateStr, 7);

    const [entries, recentEntries, appSettings] = await Promise.all([
      prisma.waterEntry.findMany({
        where: { dateStr },
        orderBy: [{ timeStr: "desc" }, { id: "desc" }],
      }),
      prisma.waterEntry.findMany({
        where: { dateStr: { gte: weekDates[0], lte: dateStr } },
      }),
      prisma.appSettings.findUnique({ where: { id: 1 } }),
    ]);

    const totalMl = entries.reduce((acc, w) => acc + w.amountMl, 0);
    const byDate = new Map<string, number>();
    for (const d of weekDates) byDate.set(d, 0);
    for (const w of recentEntries) {
      byDate.set(w.dateStr, (byDate.get(w.dateStr) ?? 0) + w.amountMl);
    }

    const history = weekDates.map((d) => ({
      dateStr: d,
      label: d.slice(5),
      amountMl: byDate.get(d) ?? 0,
    }));

    return NextResponse.json({
      dateStr,
      totalMl,
      targetMl: appSettings?.waterTargetMl ?? 2500,
      entries,
      history,
    });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

export async function POST(request: Request) {
  try {
    const pinBlock = await requirePinUnlocked();
    if (pinBlock) return pinBlock;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(request, waterEntrySchema);
    if (!parsed.ok) return parsed.response;

    const entry = await prisma.waterEntry.create({
      data: parsed.data,
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return handleUnexpectedError(err);
  }
}

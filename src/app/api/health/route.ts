import os from "node:os";
import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { PIN_COOKIE_NAME, verifyPinSessionToken } from "@/lib/security";
import { hasGeminiApiKey } from "@/lib/ai/gemini";

function getLanAddresses(): string[] {
  const ips: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

export async function GET() {
  await connection();
  await ensureDatabaseReady();
  const [profile, foodCount, appSettings] = await Promise.all([
    prisma.userProfile.findUnique({ where: { id: 1 } }),
    prisma.food.count(),
    prisma.appSettings.findUnique({ where: { id: 1 } }),
  ]);

  let pinUnlocked = true;
  if (appSettings?.pinEnabled && appSettings.pinHash) {
    const cookieStore = await cookies();
    const token = cookieStore.get(PIN_COOKIE_NAME)?.value;
    pinUnlocked = verifyPinSessionToken(token, appSettings.pinHash);
  }

  return NextResponse.json({
    ok: true,
    databaseConnected: true,
    hasProfile: Boolean(profile),
    foodCount,
    geminiConfigured: hasGeminiApiKey(),
    lanAddresses: getLanAddresses(),
    pinEnabled: Boolean(appSettings?.pinEnabled),
    pinUnlocked,
  });
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { jsonError, parseJsonBody } from "@/lib/api-helpers";
import {
  PIN_COOKIE_NAME,
  createPinSessionToken,
  verifyPin,
  verifyPinSessionToken,
} from "@/lib/security";

const pinLoginSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, "PIN must be 4 to 8 digits"),
});

export async function GET() {
  await ensureDatabaseReady();
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  const pinEnabled = Boolean(settings?.pinEnabled && settings.pinHash);

  if (!pinEnabled) {
    return NextResponse.json({ pinEnabled: false, unlocked: true });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(PIN_COOKIE_NAME)?.value;
  const unlocked = verifyPinSessionToken(token, settings?.pinHash);
  return NextResponse.json({ pinEnabled: true, unlocked });
}

export async function POST(request: Request) {
  await ensureDatabaseReady();
  const parsed = await parseJsonBody(request, pinLoginSchema);
  if (!parsed.ok) return parsed.response;

  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  if (!settings?.pinEnabled || !settings.pinHash) {
    return NextResponse.json({ unlocked: true, pinEnabled: false });
  }

  if (!verifyPin(parsed.data.pin, settings.pinHash)) {
    return jsonError("Incorrect PIN", 401);
  }

  const token = createPinSessionToken(settings.pinHash);
  const res = NextResponse.json({ unlocked: true, pinEnabled: true });
  res.cookies.set({
    name: PIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    // Keep secure: false so local HTTP iPhone Safari access works on LAN IP
    secure: false,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ unlocked: false });
  res.cookies.delete(PIN_COOKIE_NAME);
  return res;
}

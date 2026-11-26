import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";
import { ensureDatabaseReady, prisma } from "./prisma";
import {
  PIN_COOKIE_NAME,
  sanitizeErrorMessage,
  verifyPinSessionToken,
} from "./security";

export function jsonError(
  message: string,
  status = 400,
  extra?: Record<string, unknown>
) {
  return NextResponse.json(
    { error: message, ...extra },
    { status }
  );
}

export async function requirePinUnlocked(): Promise<NextResponse | null> {
  await ensureDatabaseReady();
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  if (!settings?.pinEnabled || !settings.pinHash) {
    return null;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(PIN_COOKIE_NAME)?.value;
  if (!verifyPinSessionToken(token, settings.pinHash)) {
    return NextResponse.json(
      { error: "PIN unlock required", pinLocked: true },
      { status: 401 }
    );
  }
  return null;
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodSchema<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: jsonError("Invalid JSON request body", 400),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      response: jsonError(
        firstIssue?.message || "Validation failed",
        400,
        { issues: parsed.error.issues }
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function handleUnexpectedError(err: unknown): NextResponse {
  unstable_rethrow(err);
  console.error("[API Error]", sanitizeErrorMessage(err));
  return jsonError("Internal server error", 500);
}

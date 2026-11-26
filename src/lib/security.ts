import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const UPLOADS_DIR = path.resolve(process.cwd(), "data", "uploads");
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB limit
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const PIN_COOKIE_NAME = "caloriepulse_pin_session";

/**
 * Redacts potential API keys or bearer secrets from error strings before storing/logging.
 */
export function sanitizeErrorMessage(raw: unknown): string {
  const msg = raw instanceof Error ? raw.message : String(raw || "Unknown error");
  return msg
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/key=[A-Za-z0-9_-]+/gi, "key=[REDACTED]")
    .slice(0, 400);
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPin(pin: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(pin, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function getSessionSecret(pinHash: string): string {
  // Derive session HMAC key from local PIN hash + non-secret app salt so no env secret is required
  return crypto
    .createHash("sha256")
    .update(`caloriepulse-local-pin:${pinHash}`)
    .digest("hex");
}

export function createPinSessionToken(pinHash: string): string {
  const issuedAt = Date.now().toString();
  const sig = crypto
    .createHmac("sha256", getSessionSecret(pinHash))
    .update(issuedAt)
    .digest("hex");
  return `${issuedAt}.${sig}`;
}

export function verifyPinSessionToken(
  token: string | undefined,
  pinHash: string | null | undefined
): boolean {
  if (!token || !pinHash) return false;
  const [issuedAt, sig] = token.split(".");
  if (!issuedAt || !sig) return false;
  const expected = crypto
    .createHmac("sha256", getSessionSecret(pinHash))
    .update(issuedAt)
    .digest("hex");
  const actualBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isValidSafeFilename(filename: string): boolean {
  return /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename);
}

export async function saveUploadedImage(
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase())) {
    throw new Error("Unsupported image type. Use JPEG, PNG, or WebP.");
  }
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image must be non-empty and at most 4 MB.");
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const ext =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";
  const filename = `meal_${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const fullPath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(fullPath, buffer);
  return filename;
}

export async function deleteUploadedImage(filename: string): Promise<boolean> {
  if (!isValidSafeFilename(filename)) return false;
  const fullPath = path.join(UPLOADS_DIR, filename);
  try {
    await fs.unlink(fullPath);
    return true;
  } catch {
    return false;
  }
}

export async function listUploadedImages(): Promise<
  Array<{ filename: string; sizeBytes: number; createdAt: string }>
> {
  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const entries = await fs.readdir(UPLOADS_DIR);
    const results: Array<{
      filename: string;
      sizeBytes: number;
      createdAt: string;
    }> = [];
    for (const entry of entries) {
      if (!isValidSafeFilename(entry)) continue;
      const stat = await fs.stat(path.join(UPLOADS_DIR, entry));
      results.push({
        filename: entry,
        sizeBytes: stat.size,
        createdAt: stat.birthtime.toISOString(),
      });
    }
    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function deleteAllUploadedImages(): Promise<number> {
  const files = await listUploadedImages();
  let deleted = 0;
  for (const file of files) {
    if (await deleteUploadedImage(file.filename)) {
      deleted++;
    }
  }
  return deleted;
}

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB limit
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

/**
 * Redacts potential API keys or bearer secrets from error strings before returning or logging.
 */
export function sanitizeErrorMessage(raw: unknown): string {
  const msg = raw instanceof Error ? raw.message : String(raw || "Unknown error");
  return msg
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/key=[A-Za-z0-9_-]+/gi, "key=[REDACTED]")
    .slice(0, 400);
}

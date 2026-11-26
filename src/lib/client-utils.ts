"use client";

export interface CompressedImageResult {
  blob: Blob;
  file: File;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded or camera-captured image in the browser using Canvas
 * before sending it to the backend / AI provider.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image file."));
      el.src = objectUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable.");
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error("Image compression failed."));
        },
        "image/jpeg",
        quality
      );
    });

    const compressedFile = new File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") + ".jpg",
      { type: "image/jpeg" }
    );
    const previewUrl = URL.createObjectURL(blob);

    return {
      blob,
      file: compressedFile,
      previewUrl,
      originalBytes: file.size,
      compressedBytes: blob.size,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getNowTimeStr(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatReadableDate(dateStr: string, todayStr = ""): string {
  if (!dateStr) return "";
  if (todayStr && dateStr === todayStr) return "Today";
  if (todayStr && dateStr === shiftDateStr(todayStr, -1)) return "Yesterday";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// Offline Manual Meal Queue (PWA offline resilience without caching private API payloads)
const OFFLINE_QUEUE_KEY = "caloriepulse_offline_meals_v1";

export interface OfflineQueuedMeal {
  id: string;
  queuedAt: string;
  payload: Record<string, unknown>;
}

export function getOfflineMealQueue(): OfflineQueuedMeal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMeal(payload: Record<string, unknown>): OfflineQueuedMeal[] {
  const queue = getOfflineMealQueue();
  const next = [
    ...queue,
    {
      id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      queuedAt: new Date().toISOString(),
      payload,
    },
  ];
  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("caloriepulse:offline-queue"));
  return next;
}

export async function flushOfflineMealQueue(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const queue = getOfflineMealQueue();
  if (queue.length === 0) return 0;

  const remaining: OfflineQueuedMeal[] = [];
  let synced = 0;

  for (const entry of queue) {
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry.payload),
      });
      if (res.ok) {
        synced++;
      } else {
        remaining.push(entry);
      }
    } catch {
      remaining.push(entry);
    }
  }

  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new CustomEvent("caloriepulse:offline-queue"));
  return synced;
}

export async function apiFetch<T = unknown>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data?.pinLocked) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("caloriepulse:pin-required"));
    }
    throw new Error("PIN unlock required");
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
      payload?: unknown;
    };
    err.status = res.status;
    err.code = data?.code;
    err.payload = data;
    throw err;
  }
  return data as T;
}

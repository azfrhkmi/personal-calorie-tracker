import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { INITIAL_FOODS } from "./seed-data";

export function resolveDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL || "file:./prisma/dev.db";
  if (!raw.startsWith("file:")) {
    return raw;
  }
  const filePart = raw.slice("file:".length);
  if (filePart === ":memory:") {
    return raw;
  }
  const absPath = path.isAbsolute(filePart)
    ? filePart
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePart);
  return `file:${absPath}`;
}

export function getDbFilePath(): string {
  const url = resolveDatabaseUrl();
  return url.startsWith("file:") ? url.slice("file:".length) : url;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  dbInitPromise?: Promise<void>;
};

function createClient(): PrismaClient {
  const adapter = new PrismaBetterSqlite3({
    url: resolveDatabaseUrl(),
  });
  return new PrismaClient({ adapter });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function ensureDatabaseReady(): Promise<void> {
  if (!globalForPrisma.dbInitPromise) {
    globalForPrisma.dbInitPromise = (async () => {
      const defaultGeminiModel =
        process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
      const defaultOllamaUrl =
        process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";
      const defaultOllamaModel =
        process.env.OLLAMA_VISION_MODEL?.trim() || "llava";

      await prisma.aISettings.upsert({
        where: { id: 1 },
        update: {},
        create: {
          id: 1,
          activeProvider: "GEMINI",
          geminiModel: defaultGeminiModel,
          ollamaEndpoint: defaultOllamaUrl,
          ollamaModel: defaultOllamaModel,
        },
      });

      await prisma.appSettings.upsert({
        where: { id: 1 },
        update: {},
        create: {
          id: 1,
          language: "en",
          theme: "dark",
          waterTargetMl: 2500,
          weightUnit: "kg",
          subtractExerciseCalories: false,
          pinEnabled: false,
        },
      });

      const foodCount = await prisma.food.count();
      if (foodCount === 0) {
        await prisma.food.createMany({
          data: INITIAL_FOODS,
        });
      }
    })().catch((err) => {
      globalForPrisma.dbInitPromise = undefined;
      throw err;
    });
  }
  return globalForPrisma.dbInitPromise;
}

export function resetDbInitFlag(): void {
  globalForPrisma.dbInitPromise = undefined;
}

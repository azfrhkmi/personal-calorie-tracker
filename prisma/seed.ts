import "dotenv/config";
import { ensureDatabaseReady, prisma } from "../src/lib/prisma";

async function main() {
  await ensureDatabaseReady();
  const count = await prisma.food.count();
  console.log(`Database seeded and ready. Foods in catalog: ${count}`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

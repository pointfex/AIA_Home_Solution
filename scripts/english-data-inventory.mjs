import { PrismaClient } from "@prisma/client";
import { scanEnglishInventory } from "./lib/english-inventory.mjs";

// Counts only: never print record values, identifiers, or database connection strings.
const prisma = new PrismaClient();

try {
  const report = await prisma.$transaction(scanEnglishInventory, { isolationLevel: "RepeatableRead", timeout: 120000 });
  console.log(JSON.stringify({
    ...report,
    limitations: "Counts can overlap across columns. Binary files, PDFs, object storage, backups, and databases outside the public schema are not scanned.",
  }, null, 2));
} catch {
  console.error("Inventory failed. Check database availability, read permissions, and query timeout; no records were changed.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

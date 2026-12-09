import { PrismaClient, type Prisma } from "@prisma/client";
import { pathToFileURL } from "node:url";
import { catalogTaxonomy } from "../lib/catalog-taxonomy.ts";

type SeedCategory = { id: string; name: string; nameBn?: string; description?: string };

// Run inside the caller's Prisma transaction. This seed only adds missing categories.
export async function seedCatalogTaxonomy(tx: Prisma.TransactionClient) {
  async function add(category: SeedCategory, parentId: string | null, sortOrder: number) {
    const { id: slug, name, nameBn = name, description = "" } = category;
    const existing = await tx.category.findUnique({ where: { slug }, select: { id: true, parentId: true } });
    if (existing) {
      if (existing.parentId !== parentId) {
        throw new Error(`Category "${slug}" already belongs to a different parent.`);
      }
      return existing.id;
    }

    const { id } = await tx.category.create({
      data: {
        slug,
        parentId,
        sortOrder,
        status: "PUBLISHED",
        translations: {
          create: [
            { locale: "en", name, description },
            { locale: "bn", name: nameBn, description: "" },
          ],
        },
      },
      select: { id: true },
    });
    return id;
  }

  for (const [index, domain] of catalogTaxonomy.entries()) {
    const parentId = await add(domain, null, index);
    for (const [position, child] of domain.children.entries()) {
      await add(child, parentId, position);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(seedCatalogTaxonomy, { maxWait: 10000, timeout: 30000 });
    console.log("Catalog taxonomy is seeded.");
  } finally {
    await prisma.$disconnect();
  }
}

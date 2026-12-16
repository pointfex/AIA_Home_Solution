import { PrismaClient } from "@prisma/client";
import { hasLegacyTranslations } from "../lib/business/legacy-translations.ts";
import { englishContent } from "../lib/business/english-content.ts";

const apply = process.argv.includes("--apply");

function cleanJson(value) {
  return value === null || value === undefined ? value : englishContent(value);
}

async function scan(db) {
  const [products, services, content, company] = await Promise.all([
    db.product.findMany({
      select: {
        id: true,
        slug: true,
        draft: true,
        publicData: true,
        translations: { where: { locale: "en" }, select: { productId: true, locale: true, specifications: true } },
      },
    }),
    db.service.findMany({
      select: {
        id: true,
        slug: true,
        draft: true,
        publicData: true,
        translations: { where: { locale: "en" }, select: { serviceId: true, locale: true, scope: true } },
      },
    }),
    db.contentEntry.findMany({
      select: {
        id: true,
        slug: true,
        kind: true,
        draft: true,
        translations: { where: { locale: "en" }, select: { entryId: true, locale: true, body: true, seo: true } },
      },
    }),
    db.companySettings.findUnique({
      where: { id: "company" },
      select: { id: true, draft: true, contact: true, quotationTerms: true, documentFooter: true },
    }),
  ]);

  const productUpdates = products.filter(
    (p) =>
      hasLegacyTranslations([p.draft, p.publicData]) ||
      p.translations.some((t) => hasLegacyTranslations(t.specifications)),
  );
  const serviceUpdates = services.filter(
    (s) =>
      hasLegacyTranslations([s.draft, s.publicData]) ||
      s.translations.some((t) => hasLegacyTranslations(t.scope)),
  );
  const contentUpdates = content.filter(
    (c) =>
      hasLegacyTranslations(c.draft) ||
      c.translations.some((t) => hasLegacyTranslations([t.body, t.seo])),
  );
  const companyNeedsClean = Boolean(
    company &&
      hasLegacyTranslations([
        company.draft,
        company.contact,
        company.quotationTerms,
        company.documentFooter,
      ]),
  );

  return { productUpdates, serviceUpdates, contentUpdates, company: companyNeedsClean ? company : null };
}

const db = new PrismaClient();
try {
  const plan = await scan(db);
  const summary = {
    mode: apply ? "apply" : "dry-run",
    products: plan.productUpdates.length,
    services: plan.serviceUpdates.length,
    contentEntries: plan.contentUpdates.length,
    companySettings: plan.company ? 1 : 0,
  };
  console.log("SCAN:", JSON.stringify(summary));

  if (!apply) {
    console.log("Dry run complete. Re-run with --apply to clear legacy bn JSON keys (no rows deleted).");
    process.exit(0);
  }

  await db.$transaction(
    async (tx) => {
      for (const p of plan.productUpdates) {
        if (hasLegacyTranslations([p.draft, p.publicData])) {
          await tx.product.update({
            where: { id: p.id },
            data: {
              draft: cleanJson(p.draft),
              ...(p.publicData !== null ? { publicData: cleanJson(p.publicData) } : {}),
            },
          });
        }
        for (const t of p.translations) {
          if (hasLegacyTranslations(t.specifications)) {
            await tx.productTranslation.update({
              where: { productId_locale: { productId: t.productId, locale: t.locale } },
              data: { specifications: cleanJson(t.specifications) },
            });
          }
        }
      }

      for (const s of plan.serviceUpdates) {
        if (hasLegacyTranslations([s.draft, s.publicData])) {
          await tx.service.update({
            where: { id: s.id },
            data: {
              draft: cleanJson(s.draft),
              ...(s.publicData !== null ? { publicData: cleanJson(s.publicData) } : {}),
            },
          });
        }
        for (const t of s.translations) {
          if (hasLegacyTranslations(t.scope)) {
            await tx.serviceTranslation.update({
              where: { serviceId_locale: { serviceId: t.serviceId, locale: t.locale } },
              data: { scope: cleanJson(t.scope) },
            });
          }
        }
      }

      for (const c of plan.contentUpdates) {
        if (hasLegacyTranslations(c.draft)) {
          await tx.contentEntry.update({
            where: { id: c.id },
            data: { draft: cleanJson(c.draft) },
          });
        }
        for (const t of c.translations) {
          if (hasLegacyTranslations([t.body, t.seo])) {
            await tx.contentTranslation.update({
              where: { entryId_locale: { entryId: t.entryId, locale: t.locale } },
              data: {
                body: cleanJson(t.body),
                ...(t.seo !== null ? { seo: cleanJson(t.seo) } : {}),
              },
            });
          }
        }
      }

      if (plan.company) {
        await tx.companySettings.update({
          where: { id: "company" },
          data: {
            draft: cleanJson(plan.company.draft),
            contact: cleanJson(plan.company.contact),
            quotationTerms: cleanJson(plan.company.quotationTerms),
            documentFooter: cleanJson(plan.company.documentFooter),
          },
        });
      }
    },
    { maxWait: 10000, timeout: 60000 },
  );

  const after = await scan(db);
  console.log(
    "AFTER:",
    JSON.stringify({
      products: after.productUpdates.length,
      services: after.serviceUpdates.length,
      contentEntries: after.contentUpdates.length,
      companySettings: after.company ? 1 : 0,
    }),
  );
} finally {
  await db.$disconnect();
}

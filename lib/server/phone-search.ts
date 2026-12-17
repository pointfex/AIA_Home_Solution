import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { phoneSearchDigits } from "@/lib/business/phone";

const insensitive = (value: string) => ({ contains: value, mode: "insensitive" as const });

// Stored phones keep the formatting the person typed, so compare digits only (parameterised LIKE on digits).
async function phoneMatchIds(q: string) {
  const digits = phoneSearchDigits(q);
  if (!digits) return { guestIds: [] as string[], customerIds: [] as string[] };
  const like = `%${digits}%`;
  const [guests, customers] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "GuestIdentity" WHERE regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') LIKE ${like} LIMIT 200`,
    prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Customer" WHERE regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') LIKE ${like} LIMIT 200`,
  ]);
  return { guestIds: guests.map((r) => r.id), customerIds: customers.map((r) => r.id) };
}

export async function requestSearchWhere(q: string): Promise<Prisma.CustomerRequestWhereInput> {
  const digits=phoneSearchDigits(q);
  const [{guestIds,customerIds},snapshots]=await Promise.all([
    phoneMatchIds(q),
    prisma.$queryRaw<{id:string}[]>`SELECT id FROM "CustomerRequest"
      WHERE COALESCE("contactSnapshot"->>'name','') ILIKE ${`%${q}%`}
         OR COALESCE("contactSnapshot"->>'email','') ILIKE ${`%${q}%`}
         OR COALESCE("contactSnapshot"->>'phone','') ILIKE ${`%${q}%`}
         OR (${Boolean(digits)} AND regexp_replace(COALESCE("contactSnapshot"->>'phone',''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`})
      LIMIT 200`,
  ]);
  return {
    OR: [
      { reference: insensitive(q) },
      ...(snapshots.length?[{id:{in:snapshots.map(row=>row.id)}}]:[]),
      { guest: { name: insensitive(q) } },
      { guest: { email: insensitive(q) } },
      { customer: { name: insensitive(q) } },
      ...(guestIds.length ? [{ guestId: { in: guestIds } }] : []),
      ...(customerIds.length ? [{ customerId: { in: customerIds } }] : []),
    ],
  };
}

export async function quotationSearchWhere(q: string): Promise<Prisma.QuotationWhereInput> {
  const digits = phoneSearchDigits(q);
  const textLike = `%${q}%`;
  const [ids, versionMatches] = await Promise.all([
    phoneMatchIds(q),
    digits
      ? prisma.$queryRaw<{ quotationId: string }[]>`
          SELECT DISTINCT "quotationId"
          FROM "QuotationVersion"
          WHERE regexp_replace(COALESCE("clientSnapshot"->>'phone', ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
             OR COALESCE("clientSnapshot"->>'client', '') ILIKE ${textLike}
             OR COALESCE("clientSnapshot"->>'attention', '') ILIKE ${textLike}
             OR COALESCE("clientSnapshot"->>'email', '') ILIKE ${textLike}
          LIMIT 200
        `
      : prisma.$queryRaw<{ quotationId: string }[]>`
          SELECT DISTINCT "quotationId"
          FROM "QuotationVersion"
          WHERE COALESCE("clientSnapshot"->>'phone', '') ILIKE ${textLike}
             OR COALESCE("clientSnapshot"->>'client', '') ILIKE ${textLike}
             OR COALESCE("clientSnapshot"->>'attention', '') ILIKE ${textLike}
             OR COALESCE("clientSnapshot"->>'email', '') ILIKE ${textLike}
          LIMIT 200
        `,
  ]);
  const { guestIds, customerIds } = ids;
  const versionQuotationIds = versionMatches.map((r) => r.quotationId);
  return {
    OR: [
      { number: insensitive(q) },
      { customer: { name: insensitive(q) } },
      { customer: { email: insensitive(q) } },
      { customer: { phone: { contains: q } } },
      { request: { guest: { name: insensitive(q) } } },
      { request: { guest: { email: insensitive(q) } } },
      { request: { guest: { phone: { contains: q } } } },
      ...(versionQuotationIds.length ? [{ id: { in: versionQuotationIds } }] : []),
      ...(customerIds.length ? [{ customerId: { in: customerIds } }, { request: { customerId: { in: customerIds } } }] : []),
      ...(guestIds.length ? [{ request: { guestId: { in: guestIds } } }] : []),
    ],
  };
}

export async function documentSearchWhere(q: string): Promise<Prisma.BusinessDocumentWhereInput> {
  const digits = phoneSearchDigits(q);
  const textLike = `%${q}%`;
  const [{ customerIds }, versionMatches] = await Promise.all([
    phoneMatchIds(q),
    digits
      ? prisma.$queryRaw<{ documentId: string }[]>`
          SELECT DISTINCT "documentId"
          FROM "DocumentVersion"
          WHERE regexp_replace(COALESCE("recipientSnapshot"->>'phone', ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
             OR COALESCE("recipientSnapshot"->>'client', '') ILIKE ${textLike}
             OR COALESCE("recipientSnapshot"->>'email', '') ILIKE ${textLike}
          LIMIT 200
        `
      : prisma.$queryRaw<{ documentId: string }[]>`
          SELECT DISTINCT "documentId"
          FROM "DocumentVersion"
          WHERE COALESCE("recipientSnapshot"->>'phone', '') ILIKE ${textLike}
             OR COALESCE("recipientSnapshot"->>'client', '') ILIKE ${textLike}
             OR COALESCE("recipientSnapshot"->>'email', '') ILIKE ${textLike}
          LIMIT 200
        `,
  ]);
  const versionDocumentIds = versionMatches.map((r) => r.documentId);
  return {
    OR: [
      { reference: insensitive(q) },
      { customer: { name: insensitive(q) } },
      { customer: { email: insensitive(q) } },
      { customer: { phone: { contains: q } } },
      ...(versionDocumentIds.length ? [{ id: { in: versionDocumentIds } }] : []),
      ...(customerIds.length ? [{ customerId: { in: customerIds } }] : []),
    ],
  };
}

export async function saleSearchWhere(q: string, includeContactText = true): Promise<Prisma.SaleWhereInput> {
  const digits = phoneSearchDigits(q);
  const textLike = `%${q}%`;
  const [{ customerIds }, snapshotMatches] = await Promise.all([
    phoneMatchIds(q),
    digits
      ? includeContactText
        ? prisma.$queryRaw<{ id: string }[]>`
            SELECT id
            FROM "Sale"
            WHERE regexp_replace(COALESCE("customerSnapshot"->>'phone', ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
               OR COALESCE("customerSnapshot"->>'client', '') ILIKE ${textLike}
               OR COALESCE("customerSnapshot"->>'name', '') ILIKE ${textLike}
               OR COALESCE("customerSnapshot"->>'email', '') ILIKE ${textLike}
            LIMIT 200
          `
        : prisma.$queryRaw<{ id: string }[]>`
            SELECT id
            FROM "Sale"
            WHERE regexp_replace(COALESCE("customerSnapshot"->>'phone', ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
            LIMIT 200
          `
      : includeContactText
        ? prisma.$queryRaw<{ id: string }[]>`
            SELECT id
            FROM "Sale"
            WHERE COALESCE("customerSnapshot"->>'phone', '') ILIKE ${textLike}
               OR COALESCE("customerSnapshot"->>'client', '') ILIKE ${textLike}
               OR COALESCE("customerSnapshot"->>'name', '') ILIKE ${textLike}
               OR COALESCE("customerSnapshot"->>'email', '') ILIKE ${textLike}
            LIMIT 200
          `
        : Promise.resolve([] as { id: string }[]),
  ]);
  const snapshotIds = snapshotMatches.map((r) => r.id);
  return {
    OR: [
      { reference: insensitive(q) },
      { customer: { phone: { contains: q } } },
      { documents: { some: { documentVersion: { document: { reference: insensitive(q) } } } } },
      { deliveries: { some: { reference: insensitive(q) } } },
      { sourceQuotationVersion: { quotation: { number: insensitive(q) } } },
      { sourceQuotationVersion: { quotation: { request: { reference: insensitive(q) } } } },
      ...(includeContactText
        ? [
            { customer: { name: insensitive(q) } },
            { customer: { email: insensitive(q) } },
          ]
        : []),
      ...(snapshotIds.length ? [{ id: { in: snapshotIds } }] : []),
      ...(customerIds.length ? [{ customerId: { in: customerIds } }] : []),
    ],
  };
}

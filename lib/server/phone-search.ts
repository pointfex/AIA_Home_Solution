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
  const { guestIds, customerIds } = await phoneMatchIds(q);
  return {
    OR: [
      { reference: insensitive(q) },
      { guest: { name: insensitive(q) } },
      { guest: { email: insensitive(q) } },
      { customer: { name: insensitive(q) } },
      ...(guestIds.length ? [{ guestId: { in: guestIds } }] : []),
      ...(customerIds.length ? [{ customerId: { in: customerIds } }] : []),
    ],
  };
}

export async function quotationSearchWhere(q: string): Promise<Prisma.QuotationWhereInput> {
  const { guestIds, customerIds } = await phoneMatchIds(q);
  return {
    OR: [
      { number: insensitive(q) },
      { customer: { name: insensitive(q) } },
      { request: { guest: { name: insensitive(q) } } },
      ...(customerIds.length ? [{ customerId: { in: customerIds } }, { request: { customerId: { in: customerIds } } }] : []),
      ...(guestIds.length ? [{ request: { guestId: { in: guestIds } } }] : []),
    ],
  };
}

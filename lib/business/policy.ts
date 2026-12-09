export type Permission =
  | "requests.read"
  | "quotes.edit"
  | "quotes.approve"
  | "quotes.issue"
  | "documents.edit"
  | "email.send"
  | "settings.edit";
export type Principal = {
  id: string;
  role: "SUPER_ADMIN" | "ADMIN" | "STAFF" | "CUSTOMER";
  permissions: readonly Permission[];
};

// No provider exists in Phase A. Production code must never accept a principal
// supplied by browser input. Session verification belongs in a server-only adapter.
export function may(
  principal: Principal | null,
  permission: Permission,
): boolean {
  return (
    !!principal &&
    (principal.role === "SUPER_ADMIN" ||
      (principal.role !== "CUSTOMER" &&
        principal.permissions.includes(permission)))
  );
}
export type QuoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ISSUED"
  | "SENT"
  | "VIEWED"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED";
const transitions: Record<QuoteStatus, readonly QuoteStatus[]> = {
  DRAFT: ["PENDING_APPROVAL"],
  PENDING_APPROVAL: ["DRAFT", "APPROVED"],
  APPROVED: ["DRAFT", "ISSUED"],
  ISSUED: ["SENT", "EXPIRED"],
  SENT: ["VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"],
  VIEWED: ["ACCEPTED", "REJECTED", "EXPIRED"],
  ACCEPTED: [],
  REJECTED: [],
  EXPIRED: [],
};
export function assertQuoteTransition(
  from: QuoteStatus,
  to: QuoteStatus,
  principal: Principal | null,
): void {
  const permission =
    to === "APPROVED"
      ? "quotes.approve"
      : to === "ISSUED"
        ? "quotes.issue"
        : "quotes.edit";
  if (!may(principal, permission) || !transitions[from].includes(to))
    throw new Error("Quotation action is not authorized.");
}
export function canReadIssuedQuote(
  principal: Principal | null,
  grantedUserId: string | null,
  status: QuoteStatus,
): boolean {
  return (
    !!principal &&
    principal.id === grantedUserId &&
    ["ISSUED", "SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"].includes(
      status,
    )
  );
}
export function eligibleClaim(input: {
  verifiedContact: boolean;
  referenceProof: boolean;
  conflict: boolean;
  alreadyOwned: boolean;
  expired: boolean;
}): boolean {
  return (
    input.verifiedContact &&
    input.referenceProof &&
    !input.conflict &&
    !input.alreadyOwned &&
    !input.expired
  );
}

export type AvailabilityStatus = "in-stock" | "pre-order";
export type PriceVisibility = "inherit" | "show" | "hide";

// Global toggle defaults OFF; per-product "show"/"hide" overrides it explicitly.
export function resolvePublicPriceVisibility(
  globalShowPublicPrice: boolean,
  productVisibility: PriceVisibility = "inherit",
): boolean {
  if (productVisibility === "show") return true;
  if (productVisibility === "hide") return false;
  return globalShowPublicPrice;
}

export function readShowPublicPrice(numberingPreferences: unknown): boolean {
  return Boolean(
    numberingPreferences &&
      typeof numberingPreferences === "object" &&
      (numberingPreferences as Record<string, unknown>).showPublicPrice === true,
  );
}

export function categoryHierarchyError(input: {
  hasParentId: boolean;
  parentFound: boolean;
  parentHasParent: boolean;
  parentPublished: boolean;
  publishing: boolean;
  hasActiveChildren: boolean;
}):
  | "PARENT_NOT_FOUND"
  | "CATEGORY_MAX_TWO_LAYERS"
  | "CATEGORY_HAS_CHILDREN"
  | "PUBLISH_PARENT_CATEGORY_FIRST"
  | null {
  if (!input.hasParentId) return null;
  if (!input.parentFound) return "PARENT_NOT_FOUND";
  if (input.parentHasParent) return "CATEGORY_MAX_TWO_LAYERS";
  if (input.hasActiveChildren) return "CATEGORY_HAS_CHILDREN";
  if (input.publishing && !input.parentPublished)
    return "PUBLISH_PARENT_CATEGORY_FIRST";
  return null;
}

export function formatPublicPrice(amount: string, currency = "BDT"): string {
  if (!amount.trim()) return "";
  const num = Number(amount);
  if (!Number.isFinite(num)) return `${currency} ${amount}`;
  return `${currency} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)}`;
}

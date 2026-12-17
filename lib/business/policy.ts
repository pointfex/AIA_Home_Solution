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

export type AvailabilityStatus = "in-stock" | "pre-order" | "out-of-stock";
export type PriceVisibility = "inherit" | "show" | "hide";

// Prices are hidden by default; only an explicit per-product "show" exposes public pricing.
export function resolvePublicPriceVisibility(
  _globalShowPublicPrice: boolean,
  productVisibility: PriceVisibility = "hide",
): boolean {
  return productVisibility === "show";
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
  const exact=amount.trim().match(/^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/);
  if(exact){
    const fraction=exact[2]&&/[1-9]/.test(exact[2])?'.'+exact[2].padEnd(2,'0'):'';
    return `${currency} ${exact[1].replace(/\B(?=(\d{3})+(?!\d))/g,',')}${fraction}`;
  }
  const num = Number(amount);
  if (!Number.isFinite(num)) return `${currency} ${amount}`;
  return `${currency} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)}`;
}

export function hasRequestStock(quantity:string|number|null|undefined,requested=1):boolean {
  const available=Number(quantity??0);
  return Number.isFinite(available)&&Number.isInteger(requested)&&requested>0&&available>=requested;
}

export function syncAvailabilityWithStock(
  currentStatus: AvailabilityStatus | undefined,
  quantity: string | number | null | undefined,
): AvailabilityStatus {
  const status: AvailabilityStatus = currentStatus || "in-stock";
  if (status === "pre-order") return "pre-order";
  const available = Number(quantity ?? 0);
  if (!Number.isFinite(available) || available <= 0) return "out-of-stock";
  return status === "out-of-stock" ? "in-stock" : status;
}

const STOCK_SCALE = BigInt(10000);

export function parseStockUnits(
  value: string | number | null | undefined,
): bigint | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{1,12})(?:\.(\d{1,4}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * STOCK_SCALE + BigInt((match[2] || "").padEnd(4, "0"));
}

export function formatStockUnits(units: bigint): string {
  const safe = units < BigInt(0) ? BigInt(0) : units;
  const whole = safe / STOCK_SCALE;
  const frac = (safe % STOCK_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

export function maxOrderQuantity(
  availabilityStatus: AvailabilityStatus | undefined,
  availableStock: number | null | undefined,
  hardCap = 99,
): number {
  const cap = Math.max(0, Math.floor(hardCap));
  if (availabilityStatus === "out-of-stock") return 0;
  if (availabilityStatus === "pre-order") return cap;
  if (availableStock === undefined || availableStock === null) return cap;
  if (!Number.isFinite(availableStock) || availableStock <= 0) return 0;
  return Math.min(cap, Math.floor(availableStock));
}

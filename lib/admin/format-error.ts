export type ValidationIssue = {
  path?: (string | number)[];
  message?: string;
  code?: string;
};

export type ApiErrorPayload = {
  status?: number;
  error?: string;
  issues?: ValidationIssue[];
};

export class AdminApiError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = "AdminApiError";
    this.code = code;
    this.status = status;
  }
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,100}$/;

export function isValidSlug(value: string): boolean {
  return SLUG_REGEX.test(value.trim());
}

export function validateSlugField(
  value: string,
  example = "sales-executive",
): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return `Web Page Link is required. Use lowercase letters, numbers, and hyphens (for example: ${example}).`;
  }
  if (!SLUG_REGEX.test(trimmed)) {
    return `Please enter a valid page link using only lowercase letters, numbers, and hyphens (for example: ${example}).`;
  }
  return null;
}

const ERROR_CODE_MESSAGES: Record<string, string> = {
  HOMEPAGE_BANNER_LIMIT_REACHED: "You can create up to 20 additional homepage carousels.",
  HOMEPAGE_SEGMENTS_MANAGED: "Use Homepage Manager to change what appears on the homepage.",
  HOMEPAGE_MIGRATION_REQUIRED: "Apply the homepage segments database migration to use Homepage Manager.",
  HOMEPAGE_CLIENT_RESTART_REQUIRED: "Restart the app with the current Prisma client to use Homepage Manager.",
  ENGLISH_CONTENT_REQUIRED:
    "Enter website content in English.",
  LEGACY_TRANSLATIONS_REQUIRE_MIGRATION:
    "This item has older translations that must be migrated before it can be edited or published.",
  STALE_REVISION:
    "This item was updated by someone else. Please reload the page before saving your changes.",
  CONTENT_SLUG_EXISTS:
    "An item with this name or link already exists. Please choose a different one.",
  SLUG_EXISTS:
    "An item with this web page link already exists. Please choose a different link.",
  SKU_EXISTS:
    "A product with this product code (SKU) already exists. Please use a different code.",
  PRODUCT_PRICE_REQUIRED:
    "Set a unit price before showing this product's price.",
  DUPLICATE_ENTRY:
    "An item with this name or link already exists. Please choose a different one.",
  PERMISSION_DENIED:
    "You do not have permission to perform this action. Please contact an Administrator.",
  UNAUTHORIZED: "Your session has expired. Please sign in again.",
  MFA_REQUIRED:
    "Please verify your authenticator code before continuing.",
  SENSITIVE_REAUTH_REQUIRED:
    "Please confirm your password and authenticator code to continue.",
  ADMIN_MFA_SETUP_REQUIRED:
    "Set up your authenticator app before making administration changes.",
  ADMIN_MFA_CODE_REQUIRED:
    "Enter the six-digit code from your authenticator app.",
  ADMIN_MFA_CODE_INVALID:
    "That authenticator code did not match or has expired. Please enter the current code.",
  ADMIN_MFA_CODE_USED:
    "That code was already used. Please wait for a new code and try again.",
  ADMIN_MFA_UNAVAILABLE:
    "Your authenticator could not be verified. Please sign in again and check your security settings.",
  TRY_AGAIN_LATER:
    "Too many attempts. Please wait a few minutes before trying again.",
  USER_CHANGE_FORBIDDEN:
    "You do not have permission to update this user account.",
  PASSWORD_RESET_FORBIDDEN:
    "You do not have permission to reset this person's password.",
  USER_ACCESS_UNCHANGED: "This account already has that level of access.",
  PHONE_REQUIRED:
    "This person must add a phone number before joining the team.",
  IDENTITY_UNAVAILABLE:
    "That phone number or email address is already in use.",
  ACCOUNT_SUSPENDED:
    "Restore access to this account before resetting its password.",
  MODULE_NOT_ENABLED_FOR_RELEASE:
    "This feature is currently unavailable for direct updates.",
  PROJECT_NOT_FOUND:
    "This project could not be found. Please refresh the list.",
  NOTIFICATION_NOT_FOUND:
    "This notification could not be found. Please refresh the list.",
  USE_REVIEWED_ARCHIVE_ACTION:
    "Direct deletion is disabled. Please archive the item instead.",
  INVALID_QUOTATION_TOTALS:
    "Check item quantities, prices, discount, tax, and charges — one or more values are invalid.",
  INVALID_DOCUMENT_DATE: "Please enter a valid document date.",
  INVALID_VALIDITY:
    "Valid until date cannot be earlier than the document date.",
  INVALID_QUOTATION_TRANSITION:
    "This quotation has already moved to another status. Please refresh and try again.",
  INVALID_DOCUMENT_TRANSITION:
    "This document has already moved to another status. Please refresh and try again.",
  ISSUED_QUOTATION_REQUIRED:
    "Issue this quotation first before performing this action.",
  ISSUED_VERSION_REQUIRED:
    "Issue this document first before previewing or archiving a PDF.",
  QUOTATION_OWNER_IMMUTABLE:
    "The linked customer or source request cannot be changed on an existing quotation.",
  REQUEST_NOT_FOUND:
    "The selected customer request could not be found or has been archived.",
  CUSTOMER_NOT_FOUND:
    "The selected customer could not be found or has been archived.",
  QUOTATION_NOT_FOUND:
    "This quotation could not be found. Please refresh the list.",
  QUOTATION_ARCHIVED:
    "This quotation has been deleted. Please refresh the list.",
  DOCUMENT_NOT_FOUND:
    "This document could not be found. Please refresh the list.",
  DOCUMENT_ARCHIVED:
    "This document has been deleted. Please refresh the list.",
  RECIPIENT_ACCOUNT_MISMATCH: "The quotation recipient email does not match the linked customer account.",
  SAVED_ORDER_DOCUMENT_REQUIRED: "Save a current sales memo or invoice before recording the order.",
  SALE_ALREADY_RECORDED: "This document already has a recorded order. Refresh the list to view it.",
  INVALID_REPORT_RANGE: "Choose valid start and end dates, in order and within 3660 days.",
  REPORT_EXPORT_TOO_LARGE: "This report exceeds 10,000 rows. Choose a shorter period before exporting.",
  DOCUMENT_REQUEST_IMMUTABLE: "This document is already linked to another request. Create a new document to change the request.",
  RECORDED_DOCUMENT_IMMUTABLE:
    "This document is linked to a recorded order. Open its sales memo or invoice to delete the order, or create a new document to make changes.",
  RECIPIENT_EMAIL_REQUIRED:
    "Add a recipient email address to the quotation before granting customer portal access.",
  VERIFIED_CUSTOMER_ACCOUNT_REQUIRED:
    "A verified customer account matching this quotation's recipient email is required before granting portal access.",
  ARCHIVAL_UNAVAILABLE:
    "PDF archival is unavailable in this environment (check private storage or Chromium settings).",
  ARCHIVE_LIMIT_REACHED:
    "Too many PDF archive requests. Please wait a few minutes and try again.",
  PROTECTED_DOCUMENT_REQUIRES_ROOT:
    "This document references a protected root identity and can only be archived by Root Admin.",
  CATEGORY_MAX_TWO_LAYERS:
    "Categories only allow 2 layers (Parent → Sub-category). Select a top-level Parent category.",
  CATEGORY_HAS_CHILDREN:
    "This category has sub-categories, so it must stay at top level (Layer 1).",
  PUBLISH_PARENT_CATEGORY_FIRST:
    "Publish the parent category first before publishing this sub-category.",
  PUBLISH_CATEGORY_FIRST:
    "Publish the product's category (and parent category) before publishing this product.",
  ARCHIVE_OR_MOVE_CATEGORY_CONTENT_FIRST:
    "Move or archive all sub-categories, products, and services in this category before archiving it.",
  PARENT_NOT_FOUND:
    "The selected parent category could not be found or has been archived.",
  CATEGORY_CYCLE:
    "A category cannot be placed inside itself.",
  CATEGORY_ARCHIVED:
    "This category has been archived and cannot be edited.",
  CATEGORY_REQUIRED:
    "Please select an active category.",
  INSUFFICIENT_STOCK:
    "Insufficient stock available for one or more products. Reduce the quantity or restock in Inventory.",
  PRODUCT_RESERVED_IN_DOCUMENT:
    "This product has stock reserved in an active Sales Memo or Invoice. Update or delete that document before changing its SKU, unit, or archiving it.",
  INVENTORY_NOT_FOUND:
    "Inventory record not found or the product has been archived.",
  IDEMPOTENCY_CONFLICT:
    "A conflicting adjustment was already submitted with this request key. Please reload and try again.",
};

const FIELD_LABELS: Record<string, string> = {
  slug: "Web Page Link",
  sku: "Product Code (SKU)",
  title: "Title",
  name: "Name",
  description: "Description",
  categoryId: "Category",
  parentId: "Parent Category",
  productId: "Product",
  delta: "Stock Quantity Change",
  reorderPoint: "Reorder Point",
  category: "Category",
  unit: "Unit",
  unitPrice: "Unit Price",
  sortOrder: "Display Order",
  email: "Email Address",
  phone: "Phone Number",
  whatsapp: "WhatsApp Number",
  address: "Address",
  client: "Customer Name",
  items: "Line Items",
  quantity: "Quantity",
  validUntil: "Valid Until Date",
  team: "Team / Department",
  location: "Location",
  responsibilities: "Responsibilities",
  requirements: "Requirements",
  reason: "Reason",
  evidenceRef: "Reference / Evidence",
  evidence: "Verification Evidence",
  quote: "Review Text",
  rating: "Rating",
  subject: "Email Subject",
  body: "Message Content",
  to: "Recipient Email",
  templateId: "Email Template",
  key: "Template Name",
  paymentId: "Original Payment",
  amount: "Amount",
  saleId: "Sale Reference",
  note: "Note",
  dueAt: "Due Date",
  scheduledAt: "Scheduled Date & Time",
  image: "Image",
  images: "Images",
  logo: "Logo Image",
  heroImage: "Banner Image",
  cover: "Cover Image",
  deliveryReference: "Delivery Reference",
  mfaCode: "Authenticator Code",
};

function labelForPath(path?: (string | number)[]): string {
  if (!path || !path.length) return "";
  const ignored = new Set(["body", "en", "bn", "editorial", "job", "project", "review", "draft", "seo"]);
  const meaningful = path
    .filter((segment) => typeof segment === "string" && !ignored.has(segment))
    .map(String);
  const last = meaningful.at(-1) || String(path.at(-1) || "");
  if (FIELD_LABELS[last]) return FIELD_LABELS[last];
  if (!last || /^\d+$/.test(last)) return "";
  return last
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatIssue(issue: ValidationIssue): string {
  const path = issue.path || [];
  const raw = (issue.message || "").trim();
  const lower = raw.toLowerCase();
  const isSlugPath = path.some((segment) => String(segment).toLowerCase().includes("slug"));

  if (
    isSlugPath &&
    (lower.includes("pattern") ||
      lower.includes("regex") ||
      lower.includes("invalid") ||
      lower.includes("match") ||
      lower.includes("small") ||
      lower.includes("required"))
  ) {
    return "Please enter a valid page link using only lowercase letters, numbers, and hyphens (for example: sales-executive).";
  }

  const label = labelForPath(path);

  if (
    lower.includes("invalid email") ||
    (label === "Email Address" && lower.includes("invalid"))
  ) {
    return "Please enter a valid email address.";
  }

  if (lower.includes("invalid url") || lower.includes("url")) {
    return label
      ? `Please enter a valid web address for ${label}.`
      : "Please enter a valid web address.";
  }

  if (
    lower.includes("required") ||
    lower.includes("expected string") ||
    lower.includes("too_small") ||
    lower.includes("at least 1") ||
    lower.includes("nonempty")
  ) {
    return label
      ? `${label} is required.`
      : "Please fill in all required fields before saving.";
  }

  if (lower.includes("too_big") || lower.includes("at most") || lower.includes("maximum")) {
    return label
      ? `${label} is too long. Please shorten it and try again.`
      : "One of the fields is too long. Please shorten it and try again.";
  }

  if (lower.includes("invalid_type") || lower.includes("expected number") || lower.includes("nan")) {
    return label
      ? `Please enter a valid value for ${label}.`
      : "Please check the entered values and try again.";
  }

  if (lower.includes("pattern") || lower.includes("regex") || lower.includes("invalid")) {
    return label
      ? `Please enter a valid ${label.toLowerCase()}.`
      : "Some details are not in the expected format. Please check your entries and try again.";
  }

  return label
    ? `Please check ${label} and try again.`
    : "Please fill in all required fields before saving.";
}

const TECHNICAL_PATTERN =
  /prisma|zod|sql|econnrefused|syntaxerror|typeerror|unexpected token|regex|\/\^|body\.|editorial\.|invalid_type|too_small|p20\d\d|http\s*\d{3}|status\s*\d{3}|stack|json/i;

export function formatAdminError(input: ApiErrorPayload | unknown): string {
  if (input instanceof AdminApiError) {
    return input.message;
  }

  if (input && typeof input === "object" && !(input instanceof Error)) {
    const payload = input as ApiErrorPayload;
    const code = typeof payload.error === "string" ? payload.error.trim() : "";

    if (payload.status === 401) {
      return "Your session has expired. Please sign in again.";
    }
    if (payload.status === 403) {
      return "You do not have permission to perform this action. Please contact an Administrator.";
    }
    if (code && Object.hasOwn(ERROR_CODE_MESSAGES, code)) {
      return ERROR_CODE_MESSAGES[code];
    }
    if (Array.isArray(payload.issues) && payload.issues.length > 0) {
      const messages = Array.from(new Set(payload.issues.map(formatIssue)));
      return messages.slice(0, 3).join(" ");
    }
    if (payload.status === 409 || /unique|duplicate|already exists|p2002/i.test(code)) {
      return "An item with this name or link already exists. Please choose a different one.";
    }
    if (payload.status === 404) {
      return "This item could not be found. Please refresh and try again.";
    }
    if (payload.status === 422 || payload.status === 400) {
      return "Please fill in all required fields with valid details before saving.";
    }
    if (payload.status === 429) {
      return "Too many attempts. Please wait a moment and try again.";
    }
    if (payload.status && payload.status >= 500) {
      return "Something went wrong while saving your changes. Please try again.";
    }
    if (code && !TECHNICAL_PATTERN.test(code) && !/^[A-Z0-9_]+$/.test(code)) {
      return code;
    }
    return "Something went wrong while saving your changes. Please try again.";
  }

  const raw = input instanceof Error ? input.message : typeof input === "string" ? input : "";
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Something went wrong while saving your changes. Please try again.";
  }
  if (Object.hasOwn(ERROR_CODE_MESSAGES, trimmed)) {
    return ERROR_CODE_MESSAGES[trimmed];
  }
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(trimmed)) {
    return "Unable to connect to the server. Please check your internet connection and try again.";
  }
  if (/unique|duplicate|already exists|p2002/i.test(trimmed)) {
    return "An item with this name or link already exists. Please choose a different one.";
  }
  if (TECHNICAL_PATTERN.test(trimmed) || /^[A-Z0-9_]+$/.test(trimmed)) {
    return "Something went wrong while saving your changes. Please try again.";
  }
  return trimmed;
}


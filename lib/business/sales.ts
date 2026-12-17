import { amount, calculateQuote, decimal, lineTotal, type QuoteLine } from "./finance.ts";
import { emptyQuotation, type QuotationDraft } from "./quotation-draft.ts";
import { commercialDraftSchema, quotationSchema } from "./validation.ts";

export type SalesDocumentKind = "MEMO" | "INVOICE" | "RECEIPT" | "CHALLAN";
export type PaymentEntry = {
  id: string;
  amount: string;
  method: "CASH" | "BANK_TRANSFER" | "MOBILE_FINANCE";
  state: "POSTED" | "VOIDED";
  date: string;
  reference: string;
  demo: boolean;
};
export type SalesDraft = QuotationDraft & {
  kind: SalesDocumentKind;
  sourceQuotation: string | null;
  payments: PaymentEntry[];
  issuer: string;
  demo: boolean;
};
export function emptyMemo(kind: SalesDocumentKind = "MEMO"): SalesDraft {
  return {
    ...emptyQuotation(),
    kind,
    sourceQuotation: null,
    payments: [],
    issuer: "",
    demo: true,
  };
}
export function quotationToMemo(source: {
  id: string;
  status: "APPROVED" | "ISSUED" | "DRAFT";
  demo: true;
  draft: QuotationDraft;
}): SalesDraft {
  if (source.status !== "APPROVED" && source.status !== "ISSUED")
    throw new Error(
      "Select an approved or issued demonstration quotation. Draft offers cannot be converted.",
    );
  calculateQuote(source.draft);
  return {
    ...structuredClone(source.draft),
    items: source.draft.items.map((line, i) => ({
      ...line,
      id: `memo-${source.id}-${i}`,
    })),
    kind: "MEMO",
    sourceQuotation: source.id,
    payments: [],
    issuer: "",
    demo: true,
  };
}
export function paymentSummary(total: string, payments: PaymentEntry[]) {
  const ids = new Set<string>();
  let paid = BigInt(0);
  for (const p of payments) {
    if (ids.has(p.id))
      throw new Error(
        "Duplicate payment reference. A payment can only be counted once.",
      );
    ids.add(p.id);
    const value = amount(p.amount);
    if (value <= BigInt(0)) throw new Error("Payment amount must be positive.");
    if (p.state === "POSTED") paid += value;
  }
  const due = amount(total);
  if (paid > due)
    throw new Error(
      "Payments exceed this document total. Record an allocation, credit or refund separately.",
    );
  return {
    paid: decimal(paid),
    balance: decimal(due - paid),
    status: paid === BigInt(0) ? "UNPAID" : paid === due ? "PAID" : "PARTIAL",
  } as const;
}
export function commercialFieldErrors(draft: QuotationDraft & {issuer?: string}, checkValidity = false): Record<string, string> {
  const errors: Record<string, string> = {};
  const fields = Object.fromEntries(Object.keys(quotationSchema.shape).map(key => [key, draft[key as keyof QuotationDraft]]));
  if (!checkValidity) fields.validUntil = "";
  const parsed = commercialDraftSchema.safeParse(fields);
  if (!parsed.success) for (const issue of parsed.error.issues) {
    const path = [...issue.path];
    if (path[0] === "items" && typeof path[1] === "number") path[1] = draft.items[path[1]]?.id ?? path[1];
    const key = path.join(".");
    errors[key] ??= issue.message;
  }
  if ((draft.issuer || "").length > 160) errors.issuer = "Issuer must be 160 characters or fewer.";
  for (const item of draft.items) {
    if (!errors[`items.${item.id}.quantity`] && !errors[`items.${item.id}.unitPrice`]) {
      try { lineTotal(item); }
      catch { errors[`items.${item.id}.unitPrice`] = "Line total exceeds the supported document limit."; }
    }
  }
  if (!errors.taxPercent && Number(draft.taxPercent) > 100) errors.taxPercent = "Tax percentage cannot exceed 100%.";
  if (!errors.discount && draft.items.every(i => !errors[`items.${i.id}.quantity`] && !errors[`items.${i.id}.unitPrice`])) {
    try {
      const subtotal = draft.items.reduce((sum, item) => sum + amount(lineTotal(item)), BigInt(0));
      if (amount(draft.discount) > subtotal) errors.discount = "Discount cannot exceed the subtotal.";
    } catch { /* Individual line errors are already shown above. */ }
  }
  if (!Object.keys(errors).length) {
    try { calculateQuote(draft); }
    catch (error) { errors.charges = (error as Error).message; }
  }
  return errors;
}
export function memoFieldErrors(draft: SalesDraft): Record<string, string> {
  return commercialFieldErrors(draft);
}
export function paymentFormErrors(input: { saleId: string; methodId: string; amount: string; externalRef: string }): Record<keyof typeof input, string> {
  const errors = { saleId: "", methodId: "", amount: "", externalRef: "" };
  if (!input.saleId.trim() || input.saleId.length > 200) errors.saleId = "Enter a committed sale ID.";
  if (!input.methodId) errors.methodId = "Select an active payment method.";
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(input.amount) || Number(input.amount) <= 0)
    errors.amount = "Enter an amount greater than zero, with up to two decimal places.";
  if (!input.externalRef.trim()) errors.externalRef = "Enter the transaction or evidence reference.";
  else if (input.externalRef.trim().length > 200) errors.externalRef = "Use 200 characters or fewer for the reference.";
  return errors;
}
export function validateMemo(draft: SalesDraft) {
  const firstError = Object.values(memoFieldErrors(draft))[0];
  if (firstError) throw new Error(firstError);
  if (
    draft.kind === "RECEIPT" &&
    !draft.payments.some((p) => p.state === "POSTED")
  )
    throw new Error("A receipt requires a recorded demonstration payment.");
  const totals = calculateQuote(draft);
  return { ...totals, ...paymentSummary(totals.total, draft.payments) };
}
export type DemoSale = {
  id: string;
  customerId: string;
  customer: string;
  date: string;
  items: QuoteLine[];
  discount: string;
  taxPercent: string;
  charges: string;
  status: "COMMITTED" | "VOIDED";
  payments: PaymentEntry[];
  demo: true;
};
export function aggregateSales(sales: DemoSale[], start: string, end: string) {
  let total = BigInt(0),
    paid = BigInt(0),
    count = 0;
  const paymentIds = new Set<string>();
  const products = new Map<
    string,
    { code: string; name: string; quantity: number; value: bigint }
  >();
  for (const sale of sales) {
    if (sale.status !== "COMMITTED" || sale.date < start || sale.date > end)
      continue;
    for (const p of sale.payments) {
      if (paymentIds.has(p.id))
        throw Error("A payment cannot be allocated to multiple demo sales.");
      paymentIds.add(p.id);
    }
    const sum = calculateQuote(sale),
      payment = paymentSummary(sum.total, sale.payments);
    total += amount(sum.total);
    paid += amount(payment.paid);
    count++;
    for (const item of sale.items) {
      const row = products.get(item.code) || {
        code: item.code,
        name: item.description,
        quantity: 0,
        value: BigInt(0),
      };
      const [whole, frac = ""] = String(item.quantity).split(".");
      const scaled = BigInt(whole || "0") * BigInt(10000) + BigInt(frac.padEnd(4, "0").slice(0, 4));
      row.quantity = Number((BigInt(Math.round(row.quantity * 10000)) + scaled)) / 10000;
      row.value += amount(
        calculateQuote({
          items: [item],
          discount: "0",
          taxPercent: "0",
          charges: "0",
        }).total,
      );
      products.set(item.code, row);
    }
  }
  return {
    total: decimal(total),
    paid: decimal(paid),
    outstanding: decimal(total - paid),
    count,
    products: [...products.values()]
      .map((p) => ({ ...p, value: decimal(p.value) }))
      .sort((a, b) => (amount(a.value) > amount(b.value) ? -1 : 1)),
  };
}

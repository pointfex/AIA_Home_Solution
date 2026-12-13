import type { QuoteInput } from "./finance.ts";

export type QuotationDraft = QuoteInput & {
  client: string;
  attention: string;
  phone?: string;
  email: string;
  address: string;
  project: string;
  date: string;
  validUntil: string;
  terms: string;
  paymentTerms: string;
  deliveryTerms: string;
  notes: string;
};

export function emptyQuotation(): QuotationDraft {
  return {
    client: "",
    attention: "",
    phone: "",
    email: "",
    address: "",
    project: "",
    date: "",
    validUntil: "",
    terms: "",
    paymentTerms: "",
    deliveryTerms: "",
    notes: "",
    items: [],
    discount: "0",
    taxPercent: "0",
    charges: "0",
  };
}

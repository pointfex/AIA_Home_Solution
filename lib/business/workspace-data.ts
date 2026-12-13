import type { QuotationDraft } from "./documents.ts";
import type { DemoSale } from "./sales.ts";

export type DemoProduct = {
  id: string;
  sku: string;
  name: string;
  nameBn: string;
  category: string;
  price: string;
  stock: number;
  reorder: number;
  status: "PUBLISHED" | "DRAFT" | "ARCHIVED";
  unit: string;
  specifications: string;
  image: string;
  demo: true;
};

export type DemoDataset = {
  products: DemoProduct[];
  customers: {
    id: string;
    name: string;
    organization: string;
    email: string;
    phone: string;
    area: string;
    demo: true;
  }[];
  sales: DemoSale[];
  quotations: {
    id: string;
    status: "DRAFT" | "APPROVED" | "ISSUED";
    demo: true;
    draft: QuotationDraft;
  }[];
  requests: {
    id: string;
    customer: string;
    type: string;
    status: string;
    date: string;
    area: string;
    assignee: string;
    latitude: null;
    longitude: null;
    demo: true;
  }[];
  services: {
    id: string;
    name: string;
    category: string;
    status: string;
    demo: boolean;
  }[];
  commercialDocuments: {
    id: string;
    saleId: string;
    kind: "MEMO" | "INVOICE";
    status: "ISSUED";
    demo: true;
  }[];
};

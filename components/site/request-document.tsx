"use client";
import { formatPublicPrice } from "@/lib/business/policy";
import type { publicLinePrice } from "@/lib/business/public-pricing";
import { createPortal } from "react-dom";
import { useLayoutEffect, useState } from "react";
import Image from "@/components/ui/image";
import type { Locale } from "@/lib/i18n";
import type { company } from "@/lib/public-content";
import { requestCopy } from "@/lib/request-copy";
export type RequestDocumentData = {
  locale: Locale;
  products: { name: string; quantity: number; price?: ReturnType<typeof publicLinePrice> }[];
  services: string[];
  rows: { label: string; value: string }[];
  generatedAt: string;
  purpose: string;
  reference?: string;
  company: { name: string; address: string; phone: string; email: string; logo: typeof company.logos.header.light };
};
export function RequestDocument({ data }: { data: RequestDocumentData }) {
  const [container] = useState(() => {
    if (typeof document === "undefined") return null;
    const node = document.createElement("div");
    node.id = "aia-print-root";
    node.className = "print-request";
    node.lang = "en";
    return node;
  });
  useLayoutEffect(() => {
    if (!container) return;
    document.body.appendChild(container);
    return () => container.remove();
  }, [container]);
  if (!container) return null;
  const c = requestCopy(data.locale), logo = data.company.logo;
  const contactLabels = [c.name, c.phone, c.email, c.address];
  const notesLabels = [c.notes, c.customDescription];
  const contact = data.rows.filter(row => contactLabels.includes(row.label));
  const preferences = data.rows.filter(row => !contactLabels.includes(row.label) && !notesLabels.includes(row.label));
  const notes = data.rows.filter(row => notesLabels.includes(row.label));
  const hasPrices = data.products.some(item => item.price);
  const title = data.purpose === "quotation" ? "Quotation Request" : c.documentTitle;
  const details = (rows: typeof data.rows) => <dl className="print-fields">{rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>;
  return createPortal(
    <article>
      <header className="print-letterhead">
        {logo && <Image src={logo.src} alt={data.company.name} width={logo.width} height={logo.height} unoptimized loading="eager" />}
        <div className="print-company"><strong>{data.company.name}</strong><p>{data.company.address}</p><p>{[data.company.phone, data.company.email].filter(Boolean).join(" · ")}</p></div>
      </header>
      <div className="print-title-row"><h1>{title}</h1><span className="print-status">{data.reference ? "SUBMITTED · AWAITING REVIEW" : "DRAFT · NOT SUBMITTED"}</span></div>
      <div className="print-document-meta">
        {data.reference && <p><strong>Reference:</strong> {data.reference}</p>}
        <p>{c.generated}: {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" }).format(new Date(data.generatedAt))} · Asia/Dhaka</p>
      </div>
      <div className="print-details-grid">
        <section><h2>{c.details}</h2>{details(contact)}</section>
        <section><h2>{c.preferences}</h2>{details(preferences)}</section>
      </div>
      <section className="print-items"><h2>{c.selections}</h2>
        {!data.products.length && !data.services.length && <p>{c.noItems}</p>}
        {!!(data.products.length || data.services.length) && <table>
          <colgroup><col style={{ width: "9%" }} /><col style={{ width: hasPrices ? "43%" : "73%" }} /><col style={{ width: hasPrices ? "12%" : "18%" }} />{hasPrices && <><col style={{ width: "18%" }} /><col style={{ width: "18%" }} /></>}</colgroup>
          <thead><tr><th>No.</th><th>Product / service description</th><th className="print-qty">{c.quantity}</th>{hasPrices && <><th className="print-qty">Unit price</th><th className="print-qty">Line total</th></>}</tr></thead>
          <tbody>{data.products.map((item, index) => <tr key={index}><td>{index + 1}</td><td>{item.name}</td><td className="print-qty">{new Intl.NumberFormat("en").format(item.quantity)}</td>{hasPrices && <><td className="print-qty">{item.price ? formatPublicPrice(item.price.unitPrice, item.price.currency) : "—"}</td><td className="print-qty">{item.price ? formatPublicPrice(item.price.lineTotal, item.price.currency) : "—"}</td></>}</tr>)}
          {data.services.map((service, index) => <tr key={`service-${index}`}><td>{data.products.length + index + 1}</td><td>{service}<small>Service request</small></td><td className="print-qty">—</td>{hasPrices && <><td>—</td><td>—</td></>}</tr>)}</tbody>
        </table>}
      </section>
      {notes.map(row => <section className="print-notes" key={row.label}><h2>{row.label}</h2><p>{row.value}</p></section>)}
      {hasPrices && <p className="print-price-note">Only publicly displayed product prices are included. Delivery, installation and other charges are not included.</p>}
      <footer><strong>About this request</strong><p>This is a customer request. It is not a sales memo, invoice or final quotation. AIA will confirm pricing, availability and any appointment.</p>{!data.reference && <p>Saving this PDF does not submit the request to AIA.</p>}</footer>
    </article>, container,
  );
}

"use client";
import { type Locale } from "@/lib/i18n";
import { company } from "@/lib/public-content";
import { contactText, inquiryEmail, inquiryWhatsApp } from "@/lib/public-contact";
import { phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { usePublished } from "./published-provider";

export function ContactActions({ locale, message = "Hello AIA Home Solutions BD, I would like to discuss a product or service.", compact = false }: { locale: Locale; message?: string; compact?: boolean }) {
  const site = usePublished();
  const office = storefrontOffice(site, locale);
  const whatsappDigits = office.whatsapp.replace(/\D/g, "");
  const whatsapp = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?${new URLSearchParams({ text: message })}`
    : inquiryWhatsApp(message);
  const emailHref = office.email
    ? `mailto:${office.email}?${new URLSearchParams({ subject: "Service Inquiry — AIA Home Solutions BD", body: message })}`
    : inquiryEmail(message);
  const telHref = phoneHref(office.phone) || (company.contact.phone ? `tel:${company.contact.phone}` : "");
  return <div className="action-row direct-contact-actions">
    <a className={compact ? "small-action" : "button button-gold"} href={emailHref}>{contactText(locale, "email")}</a>
    {whatsapp && <a className="text-link" href={whatsapp} target="_blank" rel="noopener noreferrer">{contactText(locale, "whatsapp")}</a>}
    {!compact && telHref && <a className="text-link" href={telHref}>{contactText(locale, "call")}</a>}
  </div>;
}
export function ContactNotice({ locale, kind = "quotation" }: { locale: Locale; kind?: "quotation" | "booking" }) {
  return <div className="public-contact-notice"><p>{contactText(locale, kind)}</p><ContactActions locale={locale} /></div>;
}
export function UpdateAnnouncement({ locale }: { locale: Locale }) {
  const whatsapp = inquiryWhatsApp(company.contact.whatsappMessage[locale]);
  return <aside className="update-announcement" aria-label={("Website update")}>
    <div className="shell"><p>{contactText(locale, "announcement")}</p><span><a href={`mailto:${company.contact.email}`}>{contactText(locale, "email")}</a>{whatsapp && <> · <a href={whatsapp} target="_blank" rel="noopener noreferrer">{contactText(locale, "whatsapp")}</a></>}</span></div>
  </aside>;
}

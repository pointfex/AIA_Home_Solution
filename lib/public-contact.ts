import { text, type Locale } from "./i18n";
import { company } from "./public-content";
import { whatsappUrl } from "./whatsapp";

export const officeAddress = "2nd Floor, House 27, Road 10, Nikunja-2, Khilkhet, Dhaka-1229, Bangladesh";
export const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(officeAddress)}`;
export const publicContactCopy = {
  announcement: text("We're upgrading your digital experience. Online bookings and quotation requests are temporarily unavailable. Please contact us by email or WhatsApp."),
  quotation: text("Online quotation requests are temporarily unavailable while we prepare our enhanced website. For product inquiries and quotations, please contact info@aiagroupbd.com."),
  booking: text("Our online booking system is being upgraded. Please contact our team directly for service assistance. Online booking will return with our enhanced website."),
  projects: text("Our updated project showcase and interactive 3D previews are coming soon."),
  email: text("Email AIA"),
  whatsapp: text("WhatsApp"),
  call: text("Call our team"),
  contact: text("Contact our team"),
  copy: text("Copy inquiry"),
  copied: text("Copied. Paste this into your email or WhatsApp message."),
  copyFailed: text("Please select and copy the inquiry text below."),
  notSent: text("Opening email or WhatsApp does not send your inquiry. Review and send it in your chosen app."),
};
export function inquiryEmail(body = "", subject = "Product and service inquiry") {
  const params = new URLSearchParams({ subject, ...(body ? { body } : {}) });
  return `mailto:${company.contact.email}?${params.toString().replaceAll("+", "%20")}`;
}
export function inquiryWhatsApp(message: string) {
  return whatsappUrl(company.contact.whatsapp, message);
}
export function contactText(locale: Locale, key: keyof typeof publicContactCopy) {
  return publicContactCopy[key][locale];
}

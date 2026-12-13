import { text, type Locale } from "./i18n";

const copy = {
  others: text("Others / custom requirement"),
  customDescription: text(
    "Describe your custom requirement",
  ),
  printPdf: text("Print / Save as PDF"),
  pdfNote: text(
    "Choose Save as PDF in your browser’s print dialog to download an A4 quotation request document. This is a draft request, not a priced quotation or a confirmed appointment.",
  ),
  submitToAia: text(
    "Submit to AIA — unavailable",
  ),
  documentTitle: text(
    "Quotation & Consultation Request",
  ),
  generated: text("Document generated"),
  draft: text(
    "DRAFT REQUEST · NOT SUBMITTED",
  ),
  consultation: text("Contact for Consultation"),
  cart: text("Consultation cart"),
  add: text("Add to Cart"),
  added: text(
    "Added to your consultation cart.",
  ),
  quantity: text("Quantity"),
  remove: text("Remove"),
  clear: text("Clear cart"),
  empty: text(
    "Your consultation cart is empty.",
  ),
  cartNote: text(
    "Collect products to discuss together. This is a consultation list; availability and scope need review.",
  ),
  browse: text("Continue browsing"),
  proceed: text("Email your shortlist"),
  book: text("Contact for Service"),
  next: text("Continue"),
  back: text("Back"),
  selections: text("Your selections"),
  preferences: text("Contact & visit"),
  schedule: text("Preferred schedule"),
  details: text("Your details"),
  review: text("Review request"),
  optionalProducts: text("Optional products"),
  optionalServices: text("Optional services"),
  noItems: text(
    "No products or services selected. You can continue with a general consultation.",
  ),
  purpose: text("Request purpose"),
  mode: text("Contact or visit preference"),
  date: text("Preferred date"),
  time: text("Preferred time window"),
  alternative: text(
    "Alternative availability (optional)",
  ),
  scheduleNote: text(
    "All times are in Asia/Dhaka (UTC+06:00). This is a preference, not a confirmed appointment. AIA must confirm availability directly.",
  ),
  noSchedule: text(
    "No appointment requested. We will use your contact details to discuss your inquiry.",
  ),
  name: text("Full name"),
  phone: text("Phone number"),
  email: text("Email (optional)"),
  address: text("Site address"),
  notes: text(
    "Project description / instructions (optional)",
  ),
  localOnly: text(
    "Prepare and download your request here, then contact AIA directly. Online submission is not available yet. Nothing is sent or booked by this form. Your unsent details stay in this tab’s memory and may return when you use Back. Reload this tab to start a fresh draft. Customer details are not saved in browser storage.",
  ),
  download: text("Download request brief"),
  downloaded: text(
    "Brief prepared locally. It has not been sent to AIA and no appointment has been created.",
  ),
  submitUnavailable: text(
    "Online submission unavailable",
  ),
  validation: text(
    "Please complete the highlighted required fields with valid details.",
  ),
  edit: text("Edit"),
  notProvided: text("Not provided"),
  office: text("Office"),
  socials: text("Connect with AIA"),
  privacy: text("Privacy & request information"),
  why: text("Why choose AIA"),
  how: text("From an idea to a clear brief."),
  homeDigital: text("Home & Digital"),
  relatedProducts: text("Related products"),
  collections: text("Collections"),
  allCollections: text("All collections"),
  featured: text("Featured"),
  newArrivals: text("New Arrivals"),
  newDesigns: text("New Designs"),
  storageNote: text(
    "Cart storage is unavailable in this browser. Your selections will last for this visit only.",
  ),
};
export const requestCopy = (locale: Locale) =>
  Object.fromEntries(
    Object.entries(copy).map(([key, value]) => [key, value[locale]]),
  ) as Record<keyof typeof copy, string>;
export const requestPurposes = {
  other: text("Other / custom request"),
  consultation: text("General consultation"),
  inquiry: text("General inquiry"),
  quotation: text("Product quotation"),
  service: text("Service booking"),
  installation: text("Installation / digital setup"),
  project: text("Project discussion"),
  office: text("Office appointment"),
  assessment: text("Onsite assessment"),
};
export const contactModes = {
  phone: text("Phone consultation"),
  online: text("Online meeting"),
  office: text("Visit AIA’s office"),
  onsite: text("AIA visits my site"),
  contact: text(
    "General contact — no appointment",
  ),
};
export const timeWindows = {
  morning: text("Morning · 09:00–12:00"),
  afternoon: text("Afternoon · 12:00–17:00"),
  evening: text("Evening · 17:00–20:00"),
  flexible: text("Flexible — please contact me"),
};

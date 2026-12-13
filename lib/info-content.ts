import { dictionaries, href, text, type Locale } from "./i18n.ts";
import { infoGroups, infoPath, type InfoPageKey, type InfoSlug } from "./info-routes.ts";
import { media } from "./public-content.ts";
import type { InfoContent } from "./business/validation.ts";
import type { PublishedPage, PublicSnapshot } from "./public-snapshot.ts";

export const infoLabels = {
  info: text("Info"),
  about: text("About Us"),
  "our-team": text("Our Team"),
  certificate: text("Certificate"),
  terms: text("Terms & Conditions"),
  privacy: text("Privacy Policy"),
  "return-policy": text("Return Policy"),
} satisfies Record<InfoPageKey, Record<Locale, string>>;

const descriptions = {
  info: text("Company information, credentials, and policies for AI Home Solution BD Limited."),
  about: text("Lighting, automation, and security for homes and businesses in Bangladesh."),
  "our-team": text("Leadership and team profiles for AI Home Solution BD Limited."),
  certificate: text("Certifications, warranty information, and quality credentials."),
  terms: text("How to use the website, request a quotation, and review the terms of an order."),
  privacy: text("How the website uses the information you share and what your browser stores."),
  "return-policy": text("How to report a product issue and request a return."),
};

const policies = {
  terms: [
    [text("Using the website"), text("The website provides information about our products and services and lets you send inquiries and quotation requests. Use accurate contact and project information so our team can respond.")],
    [text("Quotations and orders"), text("Submitting a shortlist or requesting a quotation does not place an order. Review the product specifications, quantities, availability, price, and validity period in the written quotation before accepting it. Ask us to confirm any changes in writing.")],
    [text("Delivery and installation"), text("Check the accepted quotation or order documents for delivery arrangements, installation scope, site requirements, and payment terms. If your brief or site conditions change, contact us so we can review the proposed work with you.")],
    [text("Warranty, returns, and your rights"), text("Refer to your order documents for product-specific warranty and service information. The Return Policy explains how to raise a delivery or product issue. These terms do not limit rights available under applicable law.")],
  ],
  privacy: [
    [text("Request information"), text("When you submit a request online, we receive the contact details, preferences, and selected products or services you provide so our team can review it and follow up. Submission does not confirm an appointment or order. If online submission is unavailable, preparing a request does not send it to our team.")],
    [text("Browser storage"), text("The cart stores published product identifiers and quantities. Your theme preference is also saved. Names, phone numbers, email, addresses, and request notes are not stored in browser storage. Copies you download or print remain under your control.")],
    [text("Direct contact"), text("Using phone, email, or WhatsApp shares information through the service you choose.")],
  ],
  "return-policy": [
    [text("Report the issue"), text("Contact our team promptly if an item arrives damaged, appears defective, or differs from your order. Include your invoice or order reference, the affected item and quantity, and a brief description. Photos of the item, label, and packaging can help us identify the issue.")],
    [text("Keep the item available for review"), text("Retain the invoice, accessories, and packaging where available. If a product appears damaged or unsafe, stop using it. Contact us before returning or removing installed equipment so we can discuss a safe handover or inspection.")],
    [text("Returns, replacements, and refunds"), text("We review the issue against the written order or warranty terms and applicable law. Once the details are confirmed, we’ll explain the available remedy and any collection, replacement, or refund arrangements in writing. For a change-of-mind request, contact us to check the terms for your order before sending anything back.")],
    [text("Your consumer rights"), text("This process does not limit any rights or remedies available under applicable law.")],
  ],
} as const;

export type InfoDocument = InfoContent & { title: string; seo: PublishedPage["seo"] };
export const infoContactLabel = text("Contact us");
export const infoOverviewLabel = text("All information");
const infoIcons = {
  about: "architecture",
  "our-team": "users",
  certificate: "clipboard",
  terms: "file",
  privacy: "shield",
  "return-policy": "swap",
} as const satisfies Record<InfoSlug, string>;
type InfoSection = InfoContent["sections"][number];

export function infoMenuLabel(pages: PublicSnapshot["pages"], page: InfoPageKey, locale: Locale) {
  return pages[page]?.[locale]?.body.infoPage?.menuLabel || infoLabels[page][locale];
}

export function infoNavigation(pages: PublicSnapshot["pages"], locale: Locale) {
  const hub = pages.info?.[locale];
  const groupLabels = { company: text("Company"), policies: text("Policies") };
  return {
    locale,
    label: infoMenuLabel(pages, "info", locale),
    href: href(locale, "info"),
    overview: hub?.body.infoPage ? hub.title : infoOverviewLabel[locale],
    groups: (["company", "policies"] as const).map(group => ({
      id: group,
      label: groupLabels[group][locale],
      links: infoGroups[group].map(slug => ({
        slug,
        label: infoMenuLabel(pages, slug, locale),
        href: href(locale, infoPath(slug)),
        icon: infoIcons[slug],
      })),
    })),
  };
}

export type InfoNavigation = ReturnType<typeof infoNavigation>;

export function infoDocument(
  pages: PublicSnapshot["pages"],
  page: InfoPageKey,
  locale: Locale,
  source = pages[page]?.[locale],
): InfoDocument {
  if (source?.body.infoPage) return {
    summary: descriptions[page][locale],
    ...source.body.infoPage,
    title: source.title,
    seo: source.seo,
  };

  const base = {
    menuLabel: infoLabels[page][locale],
    title: source?.title.trim() || (page === "info" ? text("Company information")[locale] : infoLabels[page][locale]),
    intro: descriptions[page][locale],
    summary: descriptions[page][locale],
    seo: source?.seo || {},
    ...(page !== "info" && { contactLabel: infoContactLabel[locale] }),
  };
  const string = (key: string) => {
    const value = source?.body.copy[key];
    return typeof value === "string" ? value : undefined;
  };

  if (page === "about") {
    const d = dictionaries[locale];
    const list = source?.body.copy.approachItems;
    return {
      ...base,
      title: string("aboutTitle") || base.title,
      intro: string("aboutCopy") ?? d.aboutCopy,
      image: { src: source?.body.heroImage || media.home.src, alt: media.home.alt[locale] },
      sections: [{
        heading: string("approach") ?? d.approach,
        text: string("aboutApproach") ?? d.aboutApproach,
        list: (Array.isArray(list) ? list : d.approachItems).join("\n"),
      }],
    };
  }

  if (page === "our-team") {
    const leader = pages.about?.[locale]?.body.leadership;
    const sections: InfoSection[] = leader?.name ? [{
      heading: leader.name, text: leader.biography, detail: leader.designation,
      ...(leader.photo && { image: { src: leader.photo, alt: leader.name } }),
    }] : [];
    return { ...base, sections };
  }

  if (page === "certificate") {
    const sections: InfoSection[] = Object.keys(pages).sort().flatMap(slug => {
      if (!slug.startsWith("certificate-")) return [];
      const entry = pages[slug]?.[locale];
      if (!entry?.title.trim()) return [];
      return [{
        heading: entry.title,
        text: entry.seo.description || "",
        ...(entry.body.heroImage && { image: { src: entry.body.heroImage, alt: entry.title } }),
      }];
    });
    const warranty = pages.warranty?.[locale];
    if (warranty?.title.trim()) {
      const points = warranty.body.copy.approachItems;
      sections.push({ heading: warranty.title, text: warranty.seo.description || "",
        ...(Array.isArray(points) && { list: points.join("\n") }) });
    }
    return { ...base, sections };
  }

  if (page === "info") return { ...base, sections: [] };

  const custom = string("aboutCopy")?.trim();
  return {
    ...base,
    intro: source?.seo.description?.trim() || base.intro,
    sections: custom ? custom.split(/\n\s*\n|\n(?=## )/).map(block => {
      if (!block.startsWith("## ")) return { heading: "", text: block };
      const [heading, ...lines] = block.slice(3).split("\n");
      return { heading: heading.trim(), text: lines.join("\n") };
    }) : policies[page].map(([heading, body]) => ({ heading: heading[locale], text: body[locale] })),
  };
}

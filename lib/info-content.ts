import { dictionaries, href, text, type Locale } from "./i18n.ts";
import { infoGroups, infoPath, type InfoPageKey, type InfoSlug } from "./info-routes.ts";
import { media } from "./public-content.ts";
import type { InfoContent } from "./business/validation.ts";
import type { PublishedPage, PublicSnapshot } from "./public-snapshot.ts";

export const infoLabels = {
  info: text("Info", "তথ্য"),
  about: text("About Us", "আমাদের সম্পর্কে"),
  "our-team": text("Our Team", "আমাদের দল"),
  certificate: text("Certificate", "সনদপত্র"),
  terms: text("Terms & Conditions", "শর্তাবলি"),
  privacy: text("Privacy Policy", "গোপনীয়তা নীতি"),
  "return-policy": text("Return Policy", "ফেরত নীতি"),
} satisfies Record<InfoPageKey, Record<Locale, string>>;

const descriptions = {
  info: text("Company information, credentials, and policies for AI Home Solution BD Limited.", "এআই হোম সলিউশন বিডি লিমিটেডের পরিচয়, সনদপত্র ও নীতিমালা।"),
  about: text("Lighting, automation, and security for homes and businesses in Bangladesh.", "বাংলাদেশের বাসা ও ব্যবসাপ্রতিষ্ঠানের জন্য আলোকসজ্জা, অটোমেশন ও নিরাপত্তা।"),
  "our-team": text("Leadership and team profiles for AI Home Solution BD Limited.", "এআই হোম সলিউশন বিডি লিমিটেডের নেতৃত্ব ও দলের পরিচয়।"),
  certificate: text("Certifications, warranty information, and quality credentials.", "সনদপত্র, ওয়ারেন্টি ও গুণমানের স্বীকৃতি।"),
  terms: text("How to use the website, request a quotation, and review the terms of an order.", "ওয়েবসাইট ব্যবহার, কোটেশনের অনুরোধ ও অর্ডারের শর্ত পর্যালোচনার নির্দেশনা।"),
  privacy: text("How the website uses the information you share and what your browser stores.", "ওয়েবসাইটে দেওয়া তথ্যের ব্যবহার এবং ব্রাউজারে কী সংরক্ষিত হয়।"),
  "return-policy": text("How to report a product issue and request a return.", "পণ্যের সমস্যা জানানো ও ফেরতের অনুরোধ করার পদ্ধতি।"),
};

const policies = {
  terms: [
    [text("Using the website", "ওয়েবসাইট ব্যবহার"), text("The website provides information about our products and services and lets you send inquiries and quotation requests. Use accurate contact and project information so our team can respond.", "ওয়েবসাইটে আমাদের পণ্য ও সেবার তথ্য পাওয়া যায় এবং জিজ্ঞাসা ও কোটেশনের অনুরোধ পাঠানো যায়। আমাদের দল যেন উত্তর দিতে পারে, সে জন্য সঠিক যোগাযোগ ও প্রকল্পের তথ্য দিন।")],
    [text("Quotations and orders", "কোটেশন ও অর্ডার"), text("Submitting a shortlist or requesting a quotation does not place an order. Review the product specifications, quantities, availability, price, and validity period in the written quotation before accepting it. Ask us to confirm any changes in writing.", "পণ্যের তালিকা জমা দিলে বা কোটেশন চাইলে অর্ডার সম্পন্ন হয় না। লিখিত কোটেশন গ্রহণের আগে পণ্যের বিবরণ, পরিমাণ, প্রাপ্যতা, মূল্য ও মেয়াদ দেখুন। কোনো পরিবর্তন হলে লিখিতভাবে নিশ্চিত করতে বলুন।")],
    [text("Delivery and installation", "সরবরাহ ও স্থাপন"), text("Check the accepted quotation or order documents for delivery arrangements, installation scope, site requirements, and payment terms. If your brief or site conditions change, contact us so we can review the proposed work with you.", "সরবরাহের ব্যবস্থা, স্থাপনের পরিধি, স্থানের চাহিদা ও পরিশোধের শর্ত গৃহীত কোটেশন বা অর্ডারের নথিতে দেখুন। কাজের চাহিদা বা স্থানের অবস্থা বদলালে প্রস্তাবিত কাজ পর্যালোচনার জন্য আমাদের সঙ্গে যোগাযোগ করুন।")],
    [text("Warranty, returns, and your rights", "ওয়ারেন্টি, ফেরত ও আপনার অধিকার"), text("Refer to your order documents for product-specific warranty and service information. The Return Policy explains how to raise a delivery or product issue. These terms do not limit rights available under applicable law.", "পণ্যের ওয়ারেন্টি ও সেবার তথ্য অর্ডারের নথিতে দেখুন। পণ্য বা সরবরাহের সমস্যা জানানোর পদ্ধতি ফেরত নীতিতে দেওয়া আছে। প্রযোজ্য আইনে যে অধিকার রয়েছে, এই শর্তাবলি তা সীমিত করে না।")],
  ],
  privacy: [
    [text("Request information", "অনুরোধের তথ্য"), text("When you submit a request online, we receive the contact details, preferences, and selected products or services you provide so our team can review it and follow up. Submission does not confirm an appointment or order. If online submission is unavailable, preparing a request does not send it to our team.", "অনলাইনে অনুরোধ জমা দিলে আপনার দেওয়া যোগাযোগের তথ্য, পছন্দ এবং নির্বাচিত পণ্য বা সেবার তথ্য আমাদের দল পর্যালোচনা ও পরবর্তী যোগাযোগের জন্য পায়। অনুরোধ জমা দেওয়া মানেই সাক্ষাৎ বা অর্ডার নিশ্চিত হওয়া নয়। অনলাইনে জমা দেওয়ার সুবিধা বন্ধ থাকলে, অনুরোধ তৈরি করলেই তা আমাদের দলের কাছে যায় না।")],
    [text("Browser storage", "ব্রাউজারে সংরক্ষণ"), text("The cart stores published product identifiers and quantities. Your theme preference is also saved. Names, phone numbers, email, addresses, and request notes are not stored in browser storage. Copies you download or print remain under your control.", "কার্টে প্রকাশিত পণ্যের পরিচয় ও পরিমাণ সংরক্ষিত হয়। থিমের পছন্দও রাখা হয়। নাম, ফোন, ইমেইল, ঠিকানা ও অনুরোধের বিবরণ ব্রাউজার স্টোরেজে রাখা হয় না। ডাউনলোড বা প্রিন্ট করা কপি আপনার নিয়ন্ত্রণে থাকে।")],
    [text("Direct contact", "সরাসরি যোগাযোগ"), text("Using phone, email, or WhatsApp shares information through the service you choose.", "ফোন, ইমেইল বা WhatsApp ব্যবহার করলে আপনার নির্বাচিত সেবার মাধ্যমে তথ্য পাঠানো হয়।")],
  ],
  "return-policy": [
    [text("Report the issue", "সমস্যা জানান"), text("Contact our team promptly if an item arrives damaged, appears defective, or differs from your order. Include your invoice or order reference, the affected item and quantity, and a brief description. Photos of the item, label, and packaging can help us identify the issue.", "পণ্য ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা অর্ডারের সঙ্গে না মিললে দ্রুত আমাদের জানান। ইনভয়েস বা অর্ডার নম্বর, সংশ্লিষ্ট পণ্য ও পরিমাণ এবং সমস্যার সংক্ষিপ্ত বিবরণ দিন। পণ্য, লেবেল ও প্যাকেজিংয়ের ছবি সমস্যা শনাক্ত করতে সাহায্য করে।")],
    [text("Keep the item available for review", "পরীক্ষার জন্য পণ্যটি রাখুন"), text("Retain the invoice, accessories, and packaging where available. If a product appears damaged or unsafe, stop using it. Contact us before returning or removing installed equipment so we can discuss a safe handover or inspection.", "ইনভয়েস, আনুষঙ্গিক সামগ্রী ও প্যাকেজিং থাকলে রেখে দিন। পণ্য ক্ষতিগ্রস্ত বা অনিরাপদ মনে হলে ব্যবহার বন্ধ করুন। স্থাপিত যন্ত্র খুলে ফেলা বা ফেরত পাঠানোর আগে নিরাপদ হস্তান্তর বা পরীক্ষা নিয়ে আমাদের সঙ্গে কথা বলুন।")],
    [text("Returns, replacements, and refunds", "ফেরত, বদল ও অর্থ ফেরত"), text("We review the issue against the written order or warranty terms and applicable law. Once the details are confirmed, we’ll explain the available remedy and any collection, replacement, or refund arrangements in writing. For a change-of-mind request, contact us to check the terms for your order before sending anything back.", "আমরা লিখিত অর্ডার বা ওয়ারেন্টির শর্ত এবং প্রযোজ্য আইন অনুযায়ী সমস্যা পর্যালোচনা করি। তথ্য নিশ্চিত হলে সমাধান, পণ্য সংগ্রহ, বদল বা অর্থ ফেরতের ব্যবস্থা লিখিতভাবে জানাব। মত পরিবর্তনের কারণে ফেরত দিতে চাইলে পণ্য পাঠানোর আগে অর্ডারের শর্ত জানতে আমাদের সঙ্গে যোগাযোগ করুন।")],
    [text("Your consumer rights", "আপনার ভোক্তা অধিকার"), text("This process does not limit any rights or remedies available under applicable law.", "এই প্রক্রিয়া প্রযোজ্য আইনে থাকা কোনো অধিকার বা প্রতিকার সীমিত করে না।")],
  ],
} as const;

export type InfoDocument = InfoContent & { title: string; seo: PublishedPage["seo"] };
export const infoContactLabel = text("Contact us", "যোগাযোগ");
export const infoOverviewLabel = text("All information", "সব তথ্য");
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
  const groupLabels = { company: text("Company", "প্রতিষ্ঠান"), policies: text("Policies", "নীতিমালা") };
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
    title: source?.title.trim() || (page === "info" ? text("Company information", "প্রতিষ্ঠানের তথ্য")[locale] : infoLabels[page][locale]),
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

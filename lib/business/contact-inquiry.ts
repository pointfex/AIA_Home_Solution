import { z } from "zod";

export type ContactPreferredChannel = "phone" | "whatsapp" | "email";

export type ContactTopicId = "general" | "product" | "project" | "support";

export const contactTopics: readonly {
  id: ContactTopicId;
  label: { en: string; bn: string };
}[] = [
  { id: "general", label: { en: "General inquiry", bn: "সাধারণ জিজ্ঞাসা" } },
  { id: "product", label: { en: "Product & pricing question", bn: "পণ্য ও মূল্য সম্পর্কিত প্রশ্ন" } },
  { id: "project", label: { en: "Lighting or smart-home project", bn: "লাইটিং বা স্মার্ট-হোম প্রকল্প" } },
  { id: "support", label: { en: "Support & after-sales", bn: "সহায়তা ও বিক্রয়-পরবর্তী সেবা" } },
];

export type ContactInquiryFields = {
  name: string;
  phone: string;
  email: string;
  topic: ContactTopicId;
  preferredCommunication: ContactPreferredChannel;
  message: string;
  consent: boolean;
  website?: string;
};

export type ContactFieldErrors = Partial<Record<"name" | "phone" | "email" | "message" | "consent", string>>;

const phonePattern = /^\+?[\d\s()-]{8,24}$/;
const googleMapsHostPattern = /^(?:maps\.|www\.)?google\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2,3})$/;

function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isValidInquiryPhone(value: string): boolean {
  const trimmed = value.trim();
  return phonePattern.test(trimmed) && trimmed.replace(/\D/g, "").length >= 8;
}

export function validateContactInquiryFields(
  fields: ContactInquiryFields,
  locale: "en" | "bn",
): ContactFieldErrors {
  const errors: ContactFieldErrors = {};
  const bn = locale === "bn";
  const name = fields.name.trim();
  const phone = fields.phone.trim();
  const email = fields.email.trim();
  const message = fields.message.trim();

  if (name.length < 2 || name.length > 120) {
    errors.name = bn ? "অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।" : "Enter your full name (at least 2 characters).";
  }
  if (!isValidInquiryPhone(phone)) {
    errors.phone = bn ? "একটি সঠিক ফোন নম্বর দিন (কমপক্ষে ৮ সংখ্যা)।" : "Enter a valid phone number (at least 8 digits).";
  }
  if (fields.preferredCommunication === "email" && !email) {
    errors.email = bn ? "ইমেইলে উত্তর পেতে আপনার ইমেইল ঠিকানা লিখুন।" : "Email is required when you choose email follow-up.";
  } else if (email && !z.email().safeParse(email).success) {
    errors.email = bn ? "একটি সঠিক ইমেইল ঠিকানা লিখুন।" : "Enter a valid email address.";
  }
  if (message.length < 10 || message.length > 9000) {
    errors.message = bn ? "অনুগ্রহ করে আপনার বার্তাটি লিখুন (কমপক্ষে ১০ অক্ষর)।" : "Write your message (at least 10 characters).";
  }
  if (!fields.consent) {
    errors.consent = bn ? "বার্তা পাঠাতে আপনার সম্মতি প্রয়োজন।" : "Please confirm consent so our team can respond.";
  }
  return errors;
}

export function buildContactInquiryPayload(
  fields: ContactInquiryFields,
  idempotencyKey: string,
) {
  const topic = contactTopics.find((item) => item.id === fields.topic) ?? contactTopics[0];
  const message = fields.message.trim();
  return {
    idempotencyKey,
    kind: "ENQUIRY" as const,
    name: fields.name.trim(),
    email: fields.email.trim(),
    phone: fields.phone.trim(),
    address: "",
    requirements: `Topic: ${topic.label.en}\n\n${message}`,
    preferredCommunication: fields.preferredCommunication,
    items: [],
    website: fields.website ?? "",
    consent: true as const,
  };
}

export function parseContactRequirements(raw: string): { topic?: string; message: string } {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  const match = normalized.match(/^Topic:\s*(.+?)(?:\n{2,}|\n)([\s\S]*)$/);
  if (!match) return { message: normalized };
  return { topic: match[1].trim(), message: match[2].trim() };
}

export function contactErrorMessage(code: string | undefined, locale: "en" | "bn"): string {
  const bn = locale === "bn";
  switch (code) {
    case "REQUEST_LIMIT_REACHED":
      return bn
        ? "অল্প সময়ে অনেকগুলো বার্তা পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।"
        : "Too many messages sent recently. Please wait a few minutes and try again.";
    case "INVALID_REQUEST":
      return bn
        ? "অনুগ্রহ করে চিহ্নিত ঘরগুলো সঠিক তথ্য দিয়ে পূরণ করুন।"
        : "Please review your details and try sending again.";
    case "REQUEST_SUBMISSION_NOT_CONFIGURED":
      return bn
        ? "অনলাইন বার্তা পাঠানো এই মুহূর্তে চালু নেই। অনুগ্রহ করে সরাসরি ফোন বা WhatsApp ব্যবহার করুন।"
        : "Online inquiry submission is currently unavailable. Please contact us directly by phone, WhatsApp, or email.";
    case "IDEMPOTENCY_CONFLICT":
      return bn
        ? "এই বার্তাটি আগে থেকেই প্রক্রিয়াধীন। অনুগ্রহ করে আবার চেষ্টা করুন।"
        : "This submission key conflicted with an earlier message. Please retry.";
    default:
      return bn
        ? "বার্তা পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন বা সরাসরি যোগাযোগ করুন।"
        : "Could not send your message right now. Please try again or reach us directly.";
  }
}

export function parseGoogleMapsCoordinates(rawUrl: string): { latitude: number; longitude: number } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !googleMapsHostPattern.test(host)) return null;
  const candidate = [
    parsed.searchParams.get("q"),
    parsed.searchParams.get("query"),
    parsed.searchParams.get("ll"),
    parsed.searchParams.get("center"),
    parsed.searchParams.get("pb"),
    safeDecodeUri(parsed.pathname + parsed.hash),
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");
  const embedLngLat = candidate.match(/!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/);
  const directCoords =
    candidate.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
    candidate.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ||
    candidate.match(/(?:^|[^\d.-])(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)(?:$|[^\d.-])/);
  const pair = directCoords
    ? [Number(directCoords[1]), Number(directCoords[2])]
    : embedLngLat
      ? [Number(embedLngLat[2]), Number(embedLngLat[1])]
      : null;
  if (!pair) return null;
  const [latitude, longitude] = pair;
  if (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  ) {
    return { latitude, longitude };
  }
  return null;
}

export function phoneHref(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 5) return null;
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

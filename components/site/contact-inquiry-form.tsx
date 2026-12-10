"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import {
  buildContactInquiryPayload,
  contactErrorMessage,
  contactTopics,
  validateContactInquiryFields,
  type ContactFieldErrors,
  type ContactPreferredChannel,
  type ContactTopicId,
} from "@/lib/business/contact-inquiry";
import { href, type Locale } from "@/lib/i18n";
import { usePublished } from "./published-provider";
import { ProjectBrief } from "./project-brief";

const channelOptions: readonly {
  id: ContactPreferredChannel;
  label: { en: string; bn: string };
  icon: "phone" | "whatsapp" | "mail";
}[] = [
  { id: "phone", label: { en: "Phone", bn: "ফোন" }, icon: "phone" },
  { id: "whatsapp", label: { en: "WhatsApp", bn: "WhatsApp" }, icon: "whatsapp" },
  { id: "email", label: { en: "Email", bn: "ইমেইল" }, icon: "mail" },
];

export function ContactInquiryForm({ locale }: { locale: Locale }) {
  const { connected } = usePublished();
  const baseId = useId();
  const bn = locale === "bn";

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<ContactTopicId>("general");
  const [preferredCommunication, setPreferredCommunication] =
    useState<ContactPreferredChannel>("phone");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<ContactFieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);

  if (!connected) {
    return <ProjectBrief locale={locale} />;
  }

  function clearError(field: keyof ContactFieldErrors) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (submitError) setSubmitError("");
    idempotencyKey.current = null;
  }

  function resetForm() {
    setName("");
    setPhone("");
    setEmail("");
    setTopic("general");
    setPreferredCommunication("phone");
    setMessage("");
    setConsent(false);
    setWebsite("");
    setErrors({});
    setSubmitError("");
    setSubmittedRef(null);
    idempotencyKey.current = null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = {
      name,
      phone,
      email,
      topic,
      preferredCommunication,
      message,
      consent,
      website,
    };
    const nextErrors = validateContactInquiryFields(fields, locale);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSubmitError(
        bn
          ? "অনুগ্রহ করে চিহ্নিত ঘরগুলো পূরণ করুন।"
          : "Please check the highlighted fields before sending.",
      );
      return;
    }

    setBusy(true);
    setSubmitError("");
    idempotencyKey.current ||= crypto.randomUUID();
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildContactInquiryPayload(fields, idempotencyKey.current)),
      });
      const data = (await response.json().catch(() => ({}))) as {
        reference?: string;
        error?: string;
      };
      if (!response.ok || !data.reference) {
        if ([409, 422, 429].includes(response.status)) idempotencyKey.current = null;
        setSubmitError(contactErrorMessage(data.error, locale));
        return;
      }
      setSubmittedRef(data.reference);
    } catch {
      setSubmitError(contactErrorMessage(undefined, locale));
    } finally {
      setBusy(false);
    }
  }

  if (submittedRef) {
    return (
      <section className="quotation-form contact-confirmation" role="status" aria-live="polite">
        <div className="contact-confirmation-badge">
          <Icon name="check" />
          <span>{bn ? "বার্তা পৌঁছেছে" : "Message received"}</span>
        </div>
        <h2>{bn ? "ধন্যবাদ, আমরা আপনার বার্তা পেয়েছি।" : "Thank you — your message is with our team."}</h2>
        <p>
          {bn
            ? "আমাদের অ্যাডমিন ও স্টাফ টিম আপনার জিজ্ঞাসা পর্যালোচনা করে আপনার পছন্দের মাধ্যমে দ্রুত যোগাযোগ করবে।"
            : "Our admin and staff team can now review your inquiry and follow up through your preferred channel."}
        </p>
        <div className="contact-ref-box">
          <span>{bn ? "রেফারেন্স নম্বর" : "Reference number"}</span>
          <strong>{submittedRef}</strong>
        </div>
        <div className="contact-confirmation-actions">
          <button type="button" className="button button-gold" onClick={resetForm}>
            {bn ? "নতুন বার্তা পাঠান" : "Send another message"}
          </button>
          <Link className="button button-outline" href={href(locale, "products")}>
            {bn ? "পণ্য দেখুন" : "Explore products"}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form className="quotation-form contact-inquiry-form" onSubmit={onSubmit} noValidate aria-labelledby={`${baseId}-title`}>
      <h2 id={`${baseId}-title`}>{bn ? "সরাসরি বার্তা পাঠান" : "Send us a message"}</h2>
      <p className="contact-form-lead">
        {bn
          ? "যেকোনো প্রশ্ন, পণ্যের পরামর্শ বা প্রকল্পের আলোচনার জন্য সরাসরি বার্তা পাঠান।"
          : "Have a question about products, pricing, or your space? Send a direct inquiry to our team."}
      </p>

      <div className="contact-honeypot" aria-hidden="true">
        <label htmlFor={`${baseId}-website`}>Website</label>
        <input
          id={`${baseId}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <div className="form-grid">
        <label className="field" htmlFor={`${baseId}-name`}>
          <span>{bn ? "পূর্ণ নাম *" : "Full name *"}</span>
          <input
            id={`${baseId}-name`}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={120}
            value={name}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${baseId}-name-err` : undefined}
            placeholder={bn ? "আপনার নাম" : "Your full name"}
            onChange={(event) => {
              setName(event.target.value);
              clearError("name");
            }}
          />
          {errors.name && (
            <small id={`${baseId}-name-err`} className="contact-field-error" role="alert">
              {errors.name}
            </small>
          )}
        </label>

        <label className="field" htmlFor={`${baseId}-phone`}>
          <span>{bn ? "ফোন নম্বর *" : "Phone number *"}</span>
          <input
            id={`${baseId}-phone`}
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={24}
            value={phone}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? `${baseId}-phone-err` : undefined}
            placeholder="+880 17XX-XXXXXX"
            onChange={(event) => {
              setPhone(event.target.value);
              clearError("phone");
            }}
          />
          {errors.phone && (
            <small id={`${baseId}-phone-err`} className="contact-field-error" role="alert">
              {errors.phone}
            </small>
          )}
        </label>

        <label className="field" htmlFor={`${baseId}-email`}>
          <span>
            {preferredCommunication === "email"
              ? bn
                ? "ইমেইল ঠিকানা *"
                : "Email address *"
              : bn
                ? "ইমেইল (ঐচ্ছিক)"
                : "Email (optional)"}
          </span>
          <input
            id={`${baseId}-email`}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${baseId}-email-err` : undefined}
            placeholder="name@example.com"
            onChange={(event) => {
              setEmail(event.target.value);
              clearError("email");
            }}
          />
          {errors.email && (
            <small id={`${baseId}-email-err`} className="contact-field-error" role="alert">
              {errors.email}
            </small>
          )}
        </label>

        <label className="field" htmlFor={`${baseId}-topic`}>
          <span>{bn ? "বিষয়" : "Topic"}</span>
          <select
            id={`${baseId}-topic`}
            name="topic"
            value={topic}
            onChange={(event) => {
              setTopic(event.target.value as ContactTopicId);
              idempotencyKey.current = null;
            }}
          >
            {contactTopics.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label[locale]}
              </option>
            ))}
          </select>
        </label>

        <div className="field field-wide">
          <span>{bn ? "কোন মাধ্যমে উত্তর পেতে চান?" : "Preferred reply method"}</span>
          <div className="contact-channel-pills" role="group" aria-label={bn ? "পছন্দের যোগাযোগ মাধ্যম" : "Preferred reply method"}>
            {channelOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className="contact-channel-pill"
                aria-pressed={preferredCommunication === option.id}
                onClick={() => {
                  setPreferredCommunication(option.id);
                  clearError("email");
                }}
              >
                <Icon name={option.icon} />
                <span>{option.label[locale]}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="field field-wide" htmlFor={`${baseId}-message`}>
          <span>{bn ? "আপনার বার্তা *" : "Your message *"}</span>
          <textarea
            id={`${baseId}-message`}
            name="message"
            rows={4}
            required
            maxLength={9000}
            value={message}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? `${baseId}-message-err` : undefined}
            placeholder={
              bn
                ? "আপনার প্রয়োজন, পণ্যের নাম বা প্রশ্ন সম্পর্কে লিখুন..."
                : "Tell us what you are looking for, your location, or any questions..."
            }
            onChange={(event) => {
              setMessage(event.target.value);
              clearError("message");
            }}
          />
          {errors.message && (
            <small id={`${baseId}-message-err`} className="contact-field-error" role="alert">
              {errors.message}
            </small>
          )}
        </label>

        <div className="field field-wide">
          <label className="contact-consent" htmlFor={`${baseId}-consent`}>
            <input
              id={`${baseId}-consent`}
              name="consent"
              type="checkbox"
              checked={consent}
              aria-invalid={Boolean(errors.consent)}
              aria-describedby={errors.consent ? `${baseId}-consent-err` : undefined}
              onChange={(event) => {
                setConsent(event.target.checked);
                clearError("consent");
              }}
            />
            <span>
              {bn
                ? "আমি সম্মতি দিচ্ছি যে AIA আমার যোগাযোগের তথ্য সংরক্ষণ করে উত্তর দিতে পারবে।"
                : "I agree to AIA storing this inquiry so our team can respond."}
            </span>
          </label>
          {errors.consent && (
            <small id={`${baseId}-consent-err`} className="contact-field-error" role="alert">
              {errors.consent}
            </small>
          )}
        </div>
      </div>

      {submitError && (
        <p className="notice contact-submit-error" role="alert">
          {submitError}
        </p>
      )}

      <div className="contact-submit-row">
        <button type="submit" className="button button-gold" disabled={busy}>
          {busy ? (bn ? "পাঠানো হচ্ছে..." : "Sending...") : bn ? "বার্তা পাঠান" : "Send message"}
        </button>
      </div>
    </form>
  );
}


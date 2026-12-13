"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";

type Receipt = { reference: string; uploadToken?: string; resumeUploaded?: boolean };
type FieldErrors = {
  name?: string;
  phone?: string;
  email?: string;
  consent?: string;
  resume?: string;
};

const MAX_CV_BYTES = 2 * 1024 * 1024;
const NAME_REGEX = /^(?=.*\p{L}[\p{L}\s.'-]*$)[\p{L}\s.'-]{2,160}$/u;
const PHONE_CHAR_REGEX = /^\+?[\d\s()-]{7,40}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isPdfFile(file: File) {
  return file.type === "application/pdf" && file.name.toLowerCase().endsWith(".pdf");
}

function validatePhone(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "Phone number is required.";
  if (!PHONE_CHAR_REGEX.test(trimmed)) {
    return "Enter a valid phone number (e.g. +880 1700-000000 or 01700000000).";
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    return "Phone number must contain between 8 and 15 digits.";
  }
  if (/^01\d+$/.test(digits) && !/^01[3-9]\d{8}$/.test(digits)) {
    return "Enter a valid 11-digit Bangladesh mobile number (013–019).";
  }
  return undefined;
}

export function CareerApplication({
  slug,
  jobTitle,
  onClose,
}: {
  slug: string;
  jobTitle?: string;
  onClose?: () => void;
}) {
  const key = useRef<string | null>(null);
  const receipt = useRef<Receipt | null>(null);
  const payload = useRef<Record<string, unknown> | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [experience, setExperience] = useState("");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneRef, setDoneRef] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] || null;
    setError("");
    if (!selected) {
      setFile(null);
      setFieldErrors((prev) => ({ ...prev, resume: undefined }));
      return;
    }
    if (!isPdfFile(selected)) {
      event.target.value = "";
      setFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        resume: "Only PDF files (.pdf) are accepted.",
      }));
      return;
    }
    if (selected.size > MAX_CV_BYTES) {
      event.target.value = "";
      setFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        resume: "CV file size must be 2 MB or smaller.",
      }));
      return;
    }
    setFieldErrors((prev) => ({ ...prev, resume: undefined }));
    setFile(selected);
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = "Full name is required.";
    } else if (!NAME_REGEX.test(trimmedName)) {
      errors.name = "Enter a valid full name using letters (at least 2 characters).";
    }

    const phoneError = validatePhone(phone);
    if (phoneError) errors.phone = phoneError;

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
      errors.email = "Enter a valid email address (e.g. name@example.com).";
    }

    if (!consent) {
      errors.consent = "Please confirm consent before submitting your application.";
    }

    if (!file) {
      errors.resume = "Please upload your CV as a PDF file (max 2 MB).";
    } else if (!isPdfFile(file)) {
      errors.resume = "Only PDF files (.pdf) are accepted.";
    } else if (file.size > MAX_CV_BYTES) {
      errors.resume = "CV file size must be 2 MB or smaller.";
    }

    return errors;
  }

  async function getReceipt() {
    const response = await fetch("/api/careers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload.current),
    });
    const data = (await response.json().catch(() => ({}))) as Receipt & { error?: string };
    if (!response.ok) throw new Error(data.error || "SUBMISSION_FAILED");
    receipt.current = data;
    setSaved(true);
    return receipt.current;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || doneRef) return;

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError("");
      const formEl = e.currentTarget;
      requestAnimationFrame(() => {
        formEl.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

    setBusy(true);
    setError("");
    setFieldErrors({});

    try {
      if (!receipt.current) {
        key.current ??= crypto.randomUUID();
        payload.current = {
          jobSlug: slug,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          experience: experience.trim(),
          consent: true,
          website: "",
          idempotencyKey: key.current,
          resumeUpload: true,
        };
        await getReceipt();
      }

      if (!receipt.current!.resumeUploaded && file) {
        let current = receipt.current!;
        const send = () => {
          const data = new FormData();
          data.set("file", file);
          return fetch("/api/careers/resume", {
            method: "POST",
            headers: { Authorization: "Bearer " + current.uploadToken },
            body: data,
          });
        };
        let response = await send();
        if (response.status === 403) {
          current = await getReceipt();
          if (!current.resumeUploaded) response = await send();
        }
        if (!current.resumeUploaded) {
          const result = (await response.json().catch(() => ({}))) as { error?: string };
          if (!response.ok) throw new Error(result.error || "RESUME_UPLOAD_FAILED");
        }
      }

      setDoneRef(receipt.current!.reference);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "UPLOAD_TOO_LARGE") {
        setFieldErrors((prev) => ({ ...prev, resume: "CV file size must be 2 MB or smaller." }));
      } else if (code === "PDF_RESUME_REQUIRED") {
        setFieldErrors((prev) => ({ ...prev, resume: "Please upload a valid PDF file (.pdf)." }));
      } else if (saved || receipt.current) {
        setError("Your details were saved, but the PDF upload did not finish. Click Retry CV upload.");
      } else if (code === "APPLICATIONS_CLOSED") {
        setError("Applications for this opportunity are currently closed.");
      } else if (code === "APPLICATION_LIMIT_REACHED") {
        setError("Too many submissions. Please wait a few minutes and try again.");
      } else {
        setError("Please check your details and PDF CV, then try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (doneRef) {
    return (
      <div className="storefront-career-confirmation" role="status" aria-live="polite">
        <span className="storefront-career-confirm-badge" aria-hidden="true">
          <Icon name="check" />
        </span>
        <h2 className="subheading">Thank you, {name.trim()}!</h2>
        <p>
          Your application
          {jobTitle ? (
            <>
              {" "}
              for <strong>{jobTitle}</strong>
            </>
          ) : null}{" "}
          has been received.
        </p>
        <div className="storefront-career-ref-box">
          <span>Application Reference ID</span>
          <strong>{doneRef}</strong>
        </div>
        <p className="content-note">
          Thank you for applying. AIA Home Solutions will contact you via phone or email for further updates.
        </p>
        {onClose ? (
          <button type="button" className="button button-gold" onClick={onClose}>
            Done / Close
          </button>
        ) : (
          <Link className="button button-gold" href="/careers">
            Back to Careers
          </Link>
        )}
      </div>
    );
  }

  return (
    <form
      noValidate
      className="request-form storefront-career-form"
      onSubmit={submit}
      onChange={() => {
        if (!busy && !receipt.current) key.current = null;
      }}
    >
      {!onClose && (
        <h2 className="subheading">
          {jobTitle ? `Apply for ${jobTitle}` : "Apply for this role"}
        </h2>
      )}

      <fieldset className="storefront-career-group" disabled={busy || saved}>
        <legend>Contact Details</legend>
        <label>
          Full Name *
          <input
            name="name"
            autoComplete="name"
            placeholder="e.g. Tanvir Rahman"
            required
            maxLength={160}
            aria-invalid={Boolean(fieldErrors.name)}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
          />
          {fieldErrors.name && (
            <small role="alert" className="storefront-career-field-error">
              {fieldErrors.name}
            </small>
          )}
        </label>

        <div className="storefront-career-row">
          <label>
            Phone Number *
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="e.g. +880 1700-000000"
              required
              maxLength={40}
              aria-invalid={Boolean(fieldErrors.phone)}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: undefined }));
              }}
            />
            {fieldErrors.phone && (
              <small role="alert" className="storefront-career-field-error">
                {fieldErrors.phone}
              </small>
            )}
          </label>

          <label>
            Email *
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="e.g. name@example.com"
              spellCheck={false}
              required
              maxLength={254}
              aria-invalid={Boolean(fieldErrors.email)}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
            />
            {fieldErrors.email && (
              <small role="alert" className="storefront-career-field-error">
                {fieldErrors.email}
              </small>
            )}
          </label>
        </div>
      </fieldset>

      <fieldset className="storefront-career-group" disabled={busy || saved}>
        <legend>Application Details</legend>
        <label>
          Cover Note / Experience (optional)
          <textarea
            name="experience"
            maxLength={12000}
            rows={3}
            placeholder="Briefly share your relevant experience or availability…"
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
          />
        </label>
      </fieldset>

      <fieldset className="storefront-career-group" disabled={busy}>
        <legend>CV &amp; Consent</legend>
        <div className="storefront-career-dropzone">
          <label className="storefront-career-cv-field">
            <span>CV Upload (PDF only, max 2 MB) *</span>
            <input
              name="resume"
              type="file"
              required
              disabled={busy}
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
            />
          </label>
          <p className="content-note">
            {file
              ? `Selected: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`
              : "Required: PDF document (.pdf) up to 2 MB."}
          </p>
          {fieldErrors.resume && (
            <small role="alert" className="storefront-career-field-error">
              {fieldErrors.resume}
            </small>
          )}
        </div>

        <div>
          <label className="storefront-career-consent">
            <input
              name="consent"
              type="checkbox"
              checked={consent}
              disabled={busy || saved}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (fieldErrors.consent) setFieldErrors((prev) => ({ ...prev, consent: undefined }));
              }}
            />
            <span>I consent to AIA storing and reviewing my application and CV for recruitment.</span>
          </label>
          {fieldErrors.consent && (
            <small role="alert" className="storefront-career-field-error">
              {fieldErrors.consent}
            </small>
          )}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="storefront-career-error">
          {error}
        </p>
      )}

      <div className="storefront-career-form-footer">
        {onClose && (
          <button type="button" className="button button-ghost" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="button button-gold">
          {busy ? "Submitting…" : saved ? "Retry CV upload" : "Submit application"}
        </button>
      </div>
    </form>
  );
}

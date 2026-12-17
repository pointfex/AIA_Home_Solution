"use client";

import Link from "next/link";
import type { companyInput, contentInput } from "@/lib/business/validation";
import type { AccessProfile } from "@/lib/business/access";
import type { z } from "zod";
import { companySettings } from "@/lib/business/company-settings";
import { dictionaries } from "@/lib/i18n";
import { MediaAttachmentControl } from "./media-attachment";
import { Field } from "./ui";

const companyLabels = {
  name: "Company name",
  phone: "Phone number",
  email: "Contact email",
  whatsapp: "WhatsApp number",
};
const socialLabels = {
  facebookUrl: "Facebook URL",
  instagramUrl: "Instagram URL",
  youtubeUrl: "YouTube URL",
  linkedinUrl: "LinkedIn URL",
};
const leadershipLabels = { name: "Leader name", designation: "Designation / title", biography: "Biography" };

function formatCopyKey(key: string) {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, c => c.toUpperCase());
}

export function LiveContentFields({ value, company, actor, onChange }: {
  value: string;
  company: boolean;
  actor: AccessProfile;
  onChange: (value: string) => void;
}) {
  const raw = JSON.parse(value) as unknown;
  const emit = (data: unknown) => onChange(JSON.stringify(data, null, 2));
  const locale = "en";

  if (company) {
    const data = raw as z.infer<typeof companyInput>;
    if (!data?.address || !data.socialLinks || typeof data.logo !== "string") {
      return <p role="alert">The saved company profile cannot be edited because it has missing fields.</p>;
    }
    const defaultLogo = companySettings.logos.header.light.src;
    return <div className="a-form-grid">
      {(["name", "phone", "email", "whatsapp"] as const).map(key => (
        <Field key={key} label={companyLabels[key]}>
          <input name={`company-${key}`} value={data[key]} onChange={event => emit({ ...data, [key]: event.target.value })} />
        </Field>
      ))}
      <MediaAttachmentControl label="Company logo" src={data.logo} actor={actor} removable={data.logo !== defaultLogo}
        onChange={image => emit({ ...data, logo: image?.src ?? defaultLogo })} />
      {(["facebookUrl", "instagramUrl", "youtubeUrl", "linkedinUrl"] as const).map(key => (
        <Field key={key} label={socialLabels[key]}>
          <input name={`social-${key}`} type="url" value={data.socialLinks[key] || ""}
            onChange={event => emit({ ...data, socialLinks: { ...data.socialLinks, [key]: event.target.value || null } })} />
        </Field>
      ))}
      <Field label="Address · English">
        <textarea name="company-address-en" value={data.address.en}
          onChange={event => emit({ ...data, address: { ...data.address, en: event.target.value } })} />
      </Field>
    </div>;
  }

  const data = raw as z.infer<typeof contentInput>;
  if (!data?.title || !data.body?.en?.copy || !data.seo?.en) {
    return <p role="alert">The saved page cannot be edited because it has missing fields.</p>;
  }
  const body = data.body.en;
  const editBody = (patch: Partial<typeof body>) => emit({ ...data, body: { ...data.body, en: { ...body, ...patch } } });
  const editLeader = (patch: Partial<NonNullable<typeof body.leadership>>) => {
    editBody({ leadership: { name: "", designation: "", biography: "", ...body.leadership, ...patch } });
  };

  return <fieldset>
    <legend>English</legend>
    <Field label="Add a supported copy field">
      <select name="en-add-copy-field" value="" onChange={event => {
        const key = event.target.value;
        if (key) editBody({ copy: { ...body.copy, [key]: dictionaries.en[key as keyof typeof dictionaries.en] } });
      }}>
        <option value="">Choose field</option>
        {Object.entries(dictionaries[locale]).filter(([key, text]) =>
          !Object.hasOwn(body.copy, key) && (typeof text === "string" || Array.isArray(text))
        ).map(([key]) => <option key={key} value={key}>{formatCopyKey(key)}</option>)}
      </select>
    </Field>
    <Field label="Page title">
      <input name="en-page-title" value={data.title.en} onChange={event => emit({ ...data, title: { ...data.title, en: event.target.value } })} />
    </Field>
    {Object.entries(body.copy).map(([key, text]) => (
      <Field key={key} label={formatCopyKey(key)}>
        <textarea name={`en-copy-${key}`} rows={3} value={Array.isArray(text) ? text.join("\n") : text}
          onChange={event => editBody({ copy: { ...body.copy, [key]: Array.isArray(text) ? event.target.value.split("\n") : event.target.value } })} />
      </Field>
    ))}
    {data.slug === "home" && <p className="a-support">Edit homepage sections and the hero image in <Link href="/admin/homepage">Homepage Manager</Link>.</p>}
    {data.slug !== "home" && body.heroImage && (
      <MediaAttachmentControl label="Hero image" src={body.heroImage} actor={actor} onChange={image => editBody({ heroImage: image?.src })} />
    )}
    {data.slug === "about" && <>
      <h3>CEO / leadership information</h3>
      {(["name", "designation", "biography"] as const).map(key => (
        <Field key={key} label={leadershipLabels[key]}>
          <textarea name={`en-leadership-${key}`} rows={key === "biography" ? 4 : 1}
            value={body.leadership?.[key] || ""} onChange={event => editLeader({ [key]: event.target.value })} />
        </Field>
      ))}
      <MediaAttachmentControl label="Leadership portrait" src={body.leadership?.photo} actor={actor}
        onChange={image => editLeader({ photo: image?.src })} />
    </>}
    <Field label="SEO title">
      <input name="en-seo-title" maxLength={160} value={data.seo.en.title}
        onChange={event => emit({ ...data, seo: { ...data.seo, en: { ...data.seo.en, title: event.target.value } } })} />
    </Field>
    <Field label="SEO description">
      <textarea name="en-seo-description" value={data.seo.en.description}
        onChange={event => emit({ ...data, seo: { ...data.seo, en: { ...data.seo.en, description: event.target.value } } })} />
    </Field>
  </fieldset>;
}

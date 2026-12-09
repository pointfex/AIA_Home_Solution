"use client";

import Link from "next/link";
import { useState } from "react";
import type { z } from "zod";
import { InfoImage, InfoSections } from "@/components/site/info-document";
import { usePublished } from "@/components/site/published-provider";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { contentInput, infoLimits } from "@/lib/business/validation";
import { href, locales, type Locale } from "@/lib/i18n";
import { infoContactLabel, infoDocument, infoLabels, type InfoDocument } from "@/lib/info-content";
import { infoPageKeys, infoPath, type InfoPageKey } from "@/lib/info-routes";
import type { PublicSnapshot } from "@/lib/public-snapshot";
import { useConfirm } from "./confirm-dialog";
import { api, useRemote } from "./live-api";
import { MediaAttachmentControl } from "./media-attachment";
import { Button, Field } from "./ui";
import "@/components/site/info-page.css";

type EditorProps = { actor: AccessProfile; notify: (message: string) => void };
type ContentDraft = z.infer<typeof contentInput>;
type PageRow = { id: string; revision: number; status: string; draft: unknown };
type DocumentImage = InfoDocument["image"];
type DocumentSection = InfoDocument["sections"][number];

function initialDocument(pages: PublicSnapshot["pages"], page: InfoPageKey, locale: Locale, draft?: ContentDraft) {
  return infoDocument(pages, page, locale, draft && {
    title: draft.title[locale], body: draft.body[locale], seo: draft.seo[locale],
  });
}

function PageImageField({ actor, label, image, onChange, disabled, onUploadingChange }: {
  actor: AccessProfile;
  label: string;
  image: DocumentImage;
  onChange: (value: DocumentImage) => void;
  disabled: boolean;
  onUploadingChange: (uploading: boolean) => void;
}) {
  return <>
    <MediaAttachmentControl actor={actor} label={label} src={image?.src} disabled={disabled}
      onChange={value => onChange(value ? { src: value.src, alt: value.alt.en } : undefined)}
      onUploadingChange={onUploadingChange} />
    {image && <Field label="Image description for screen readers" wide>
      <input name="imageAlt" maxLength={infoLimits.alt} value={image.alt} onChange={event => onChange({ ...image, alt: event.target.value })} />
    </Field>}
  </>;
}

function InfoFields({ actor, page, locale, document, onChange, disabled, uploading, onUploadingChange }: {
  actor: AccessProfile;
  page: InfoPageKey;
  locale: Locale;
  document: InfoDocument;
  onChange: (patch: Partial<InfoDocument>) => void;
  disabled: boolean;
  uploading: boolean;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const { title, menuLabel, intro, seo, image, sections } = document;
  const sectionName = page === "our-team" ? "Team member" : page === "certificate" ? "Credential" : "Section";
  function changeSection(index: number, patch: Partial<DocumentSection>) {
    onChange({ sections: sections.map((item, position) => position === index ? { ...item, ...patch } : item) });
  }
  function moveSection(index: number, nextIndex: number) {
    const next = sections.slice();
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChange({ sections: next });
  }
  return <>
    <section className="a-panel a-panel-pad">
      <h2>Page details</h2>
      <fieldset className="a-form-grid" disabled={disabled}>
        <Field label="Page title">
          <input name="pageTitle" maxLength={infoLimits.title} value={title} onChange={event => onChange({ title: event.target.value })} />
        </Field>
        <Field label="Menu label">
          <input name="menuLabel" maxLength={infoLimits.menuLabel} value={menuLabel} onChange={event => onChange({ menuLabel: event.target.value })} />
        </Field>
        <Field label="Introduction" wide>
          <textarea name="intro" rows={3} maxLength={infoLimits.intro} value={intro} onChange={event => onChange({ intro: event.target.value })} />
        </Field>
        {page !== "info" && <Field label="Info landing page summary" wide>
          <textarea name="infoSummary" rows={2} maxLength={infoLimits.summary} value={document.summary ?? ""}
            onChange={event => onChange({ summary: event.target.value })} />
        </Field>}
        {page !== "info" && <Field label="Contact link label">
          <input name="contactLabel" maxLength={infoLimits.menuLabel} value={document.contactLabel ?? infoContactLabel[locale]}
            onChange={event => onChange({ contactLabel: event.target.value })} />
        </Field>}
        <PageImageField actor={actor} label="Page image" image={image} disabled={uploading}
          onChange={image => onChange({ image })} onUploadingChange={onUploadingChange} />
        <Field label="SEO title">
          <input name="seoTitle" maxLength={160} value={seo.title ?? ""} onChange={event => onChange({ seo: { ...seo, title: event.target.value } })} />
        </Field>
        <Field label="SEO description">
          <textarea name="seoDescription" rows={2} maxLength={320} value={seo.description ?? ""}
            onChange={event => onChange({ seo: { ...seo, description: event.target.value } })} />
        </Field>
      </fieldset>
    </section>
    {sections.map((section, index) => (
      <section key={index} className="a-panel a-panel-pad">
        <h2>{sectionName} {index + 1}</h2>
        <fieldset className="a-form-grid" disabled={disabled}>
          <Field label={page === "our-team" ? "Name" : "Heading"}>
            <input name={`sectionHeading-${index}`} maxLength={infoLimits.title} value={section.heading}
              onChange={event => changeSection(index, { heading: event.target.value })} />
          </Field>
          <Field label={page === "our-team" ? "Role" : page === "certificate" ? "Issuer or detail" : "Subtitle"}>
            <input name={`sectionDetail-${index}`} maxLength={infoLimits.title} value={section.detail ?? ""}
              onChange={event => changeSection(index, { detail: event.target.value })} />
          </Field>
          <Field label={page === "our-team" ? "Biography" : "Body text"} wide>
            <textarea name={`sectionText-${index}`} rows={5} maxLength={infoLimits.body} value={section.text}
              onChange={event => changeSection(index, { text: event.target.value })} />
          </Field>
          <Field label="Bulleted items, one per line" wide>
            <textarea name={`sectionList-${index}`} rows={2} maxLength={infoLimits.list} value={section.list ?? ""}
              onChange={event => changeSection(index, { list: event.target.value })} />
          </Field>
          <PageImageField actor={actor} label={page === "our-team" ? "Portrait" : page === "certificate" ? "Certificate image" : "Section image"}
            image={section.image} disabled={uploading} onChange={image => changeSection(index, { image })} onUploadingChange={onUploadingChange} />
          <div className="a-register-actions a-wide">
            <Button secondary disabled={uploading || index === 0} onClick={() => moveSection(index, index - 1)}>Move up</Button>
            <Button secondary disabled={uploading || index === sections.length - 1} onClick={() => moveSection(index, index + 1)}>Move down</Button>
            <Button secondary disabled={uploading} onClick={() => onChange({ sections: sections.filter((_, position) => position !== index) })}>
              Remove {sectionName.toLowerCase()}
            </Button>
          </div>
        </fieldset>
      </section>
    ))}
    <section className="a-panel a-panel-pad">
      <Button secondary disabled={disabled || uploading || sections.length >= infoLimits.sections}
        onClick={() => onChange({ sections: [...sections, { heading: "", text: "" }] })}>Add {sectionName.toLowerCase()}</Button>
    </section>
  </>;
}

function InfoPageForm({ actor, notify, page, row: initialRow, changePage, stored }: EditorProps & {
  page: InfoPageKey;
  row?: PageRow;
  changePage: (page: InfoPageKey) => void;
  stored?: ContentDraft;
}) {
  const confirm = useConfirm();
  const { pages } = usePublished();
  const [row, setRow] = useState(initialRow);
  const [locale, setLocale] = useState<Locale>("en");
  const [documents, setDocuments] = useState(() => ({
    en: initialDocument(pages, page, "en", stored),
    bn: initialDocument(pages, page, "bn", stored),
  }));
  const [legacyLeadership, setLegacyLeadership] = useState(() => ({
    en: stored?.body.en.leadership ?? pages.about?.en?.body.leadership,
    bn: stored?.body.bn.leadership ?? pages.about?.bn?.body.leadership,
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const document = documents[locale];
  const canEdit = hasAccess(actor, row ? "content.update" : "content.create");
  const canPublish = hasAccess(actor, "content.publish");

  function edit(patch: Partial<InfoDocument>) {
    setDocuments(current => ({ ...current, [locale]: { ...current[locale], ...patch } }));
    setDirty(true);
  }

  function save(publish: boolean) {
    const body = (language: Locale) => {
      const { menuLabel, intro, image, sections, summary, contactLabel } = documents[language];
      return {
        infoPage: { menuLabel, intro, image, sections, summary, contactLabel },
        ...(page === "about" && { leadership: legacyLeadership[language] }),
      };
    };
    const seo = (language: Locale) => ({
      title: documents[language].seo.title || "", description: documents[language].seo.description || "",
    });
    const result = contentInput.safeParse({
      id: row?.id, revision: row?.revision ?? 0, kind: "PAGE", slug: page,
      title: { en: documents.en.title, bn: documents.bn.title },
      body: { en: body("en"), bn: body("bn") }, seo: { en: seo("en"), bn: seo("bn") },
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      const language = issue.path[1];
      if (language === "en" || language === "bn") setLocale(language);
      const section = issue.path[4];
      const location = typeof section === "number" ? `Section ${section + 1}. ` : "";
      setError(location + issue.message);
      return;
    }

    async function write() {
      setBusy(true);
      setError("");
      try {
        const saved = await api<PageRow>("content", row ? "PUT" : "POST", result.data);
        setRow(saved);
        setDirty(false);
        if (publish) {
          const published = await api<PageRow>(`content/${saved.id}/publish`, "POST", { revision: saved.revision });
          setRow(published);
        }
        notify(publish ? "Info page published." : "Draft saved privately.");
      } catch (failure) {
        setError(formatAdminError(failure));
      } finally {
        setBusy(false);
      }
    }

    if (publish) confirm({
      title: "Publish this Info page?",
      message: "The English and Bengali changes will appear on the public website.",
      confirmLabel: "Publish",
      onConfirm: write,
    });
    else void write();
  }

  function unpublish() {
    if (!row) return;
    const { id, revision } = row;
    confirm({
      title: "Unpublish this Info page?",
      message: "The public page will show its default content. The saved draft will stay in this editor.",
      confirmLabel: "Unpublish",
      variant: "danger",
      async onConfirm() {
        setBusy(true);
        setError("");
        try {
          setRow(await api<PageRow>(`content/${id}/unpublish`, "POST", { revision }));
          notify("Custom content unpublished.");
        } catch (failure) {
          setError(formatAdminError(failure));
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return <>
    <section className="a-panel a-panel-pad">
      <div className="a-form-grid">
        <Field label="Info page">
          <select name="infoPage" value={page} disabled={busy || uploading} onChange={event => {
            const next = infoPageKeys.find(key => key === event.target.value);
            if (!next) return;
            if (!dirty) changePage(next);
            else confirm({
              title: "Discard unsaved changes?",
              message: "Save your draft before opening another Info page if you want to keep these changes.",
              confirmLabel: "Discard changes",
              onConfirm: () => changePage(next),
            });
          }}>
            {infoPageKeys.map(key => <option key={key} value={key}>{key === "info" ? "Info landing page" : infoLabels[key].en}</option>)}
          </select>
        </Field>
        <Field label="Editing language">
          <select name="infoLanguage" value={locale} disabled={busy || uploading}
            onChange={event => setLocale(event.target.value === "bn" ? "bn" : "en")}>
            {locales.map(language => <option key={language} value={language}>{language === "en" ? "English" : "Bengali"}</option>)}
          </select>
        </Field>
      </div>
      <p className="a-support">
        {row?.status === "PUBLISHED" ? "A published version is live." : row ? "Draft only. The public page shows default content." : "The public page shows default content."}
      </p>
      <Link className="a-button a-button-secondary" href={href(locale, infoPath(page))} target="_blank" rel="noopener">Open public page</Link>
    </section>
    <InfoFields key={locale} actor={actor} page={page} locale={locale} document={document} onChange={edit}
      disabled={!canEdit || busy} uploading={uploading} onUploadingChange={setUploading} />
    {page === "about" && legacyLeadership[locale] && <section className="a-panel a-panel-pad">
      <details>
        <summary>Legacy team profile</summary>
        <p className="a-support">This profile appears on Our Team until you publish that page. Edit its name, role, and biography in Our Team.</p>
        <MediaAttachmentControl actor={actor} label="Legacy team portrait" src={legacyLeadership[locale].photo}
          disabled={!canEdit || busy || uploading} onUploadingChange={setUploading}
          onChange={image => {
            const leader = legacyLeadership[locale];
            if (leader) {
              setLegacyLeadership(current => ({ ...current, [locale]: { ...leader, photo: image?.src } }));
              setDirty(true);
            }
          }} />
      </details>
    </section>}
    <section className="a-panel a-panel-pad">
      <details>
        <summary>Preview draft</summary>
        <div className="info-draft-preview" lang={locale} data-info-page={page}>
          <h2>{document.title}</h2>
          {document.intro && <p>{document.intro}</p>}
          {document.image && <InfoImage image={document.image} primary />}
          <InfoSections page={page} sections={document.sections} locale={locale} />
        </div>
      </details>
      {error && <p role="alert" className="a-validation">{error}</p>}
      <div className="a-register-actions">
        <Button secondary disabled={!canEdit || busy || uploading} onClick={() => save(false)}>Save draft</Button>
        <Button disabled={!canEdit || !canPublish || busy || uploading} onClick={() => save(true)}>Publish</Button>
        {row?.status === "PUBLISHED" && <Button secondary disabled={!canPublish || busy || uploading} onClick={unpublish}>Unpublish</Button>}
      </div>
    </section>
  </>;
}

function LoadInfoPage({ page, changePage, actor, notify }: EditorProps & {
  page: InfoPageKey;
  changePage: (page: InfoPageKey) => void;
}) {
  const remote = useRemote<PageRow[]>(`content?slug=${page}`);
  const row = remote.data?.[0];
  const stored = row ? contentInput.safeParse(row.draft) : undefined;
  if (remote.loading) return <section className="a-panel a-panel-pad" role="status">Loading Info page…</section>;
  if (remote.error || stored?.success === false) return <section className="a-panel a-panel-pad">
    <p role="alert">{remote.error || "The saved page could not be opened."}</p>
    <div className="a-register-actions">
      <Button secondary onClick={remote.reload}>Retry</Button>
      <Button secondary onClick={() => changePage(page === "info" ? "about" : "info")}>Open another Info page</Button>
    </div>
  </section>;
  return <InfoPageForm page={page} row={row} stored={stored?.data} changePage={changePage} actor={actor} notify={notify} />;
}

export function InfoEditor({ actor, notify }: EditorProps) {
  const [page, setPage] = useState<InfoPageKey>("about");
  return <div className="a-administration-stack">
    <LoadInfoPage key={page} page={page} changePage={setPage} actor={actor} notify={notify} />
  </div>;
}

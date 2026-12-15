"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import type { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { InfoImage, InfoSections } from "@/components/site/info-document";
import { usePublished } from "@/components/site/published-provider";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { contentInput, infoLimits } from "@/lib/business/validation";
import { href, type Locale } from "@/lib/i18n";
import { infoContactLabel, infoDocument, type InfoDocument } from "@/lib/info-content";
import { infoPath, type InfoPageKey } from "@/lib/info-routes";
import type { PublicSnapshot } from "@/lib/public-snapshot";
import { useConfirm } from "./confirm-dialog";
import { api, useRemote } from "./live-api";
import { MediaAttachmentControl } from "./media-attachment";
import { Button, Field, useDialogFocus } from "./ui";
import Image from "@/components/ui/image";
import "@/components/site/info-page.css";

type EditorProps = { actor: AccessProfile; notify: (message: string) => void };
type ContentDraft = z.infer<typeof contentInput>;
type PageRow = { id: string; slug?: string; revision: number; status: string; draft: unknown };
type DocumentImage = InfoDocument["image"];
type DocumentSection = InfoDocument["sections"][number];

const infoAdminLabels: Record<InfoPageKey, string> = {
  info: "Info Landing",
  about: "About Us",
  "our-team": "Our Team",
  certificate: "Certificate Page",
  terms: "Terms & Conditions",
  privacy: "Privacy Policy",
  "return-policy": "Return Policy",
};

function pageStatusBadge(status?: string) {
  if (status === "PUBLISHED") return { label: "Published", className: "a-status-label status-good" };
  if (status === "DRAFT") return { label: "Draft saved", className: "a-status-label status-warn" };
  return { label: "Default", className: "a-status-label status-muted" };
}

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
    <MediaAttachmentControl actor={actor} label={label} src={image?.src} disabled={disabled} instantPreview
      onChange={value => onChange(value ? { src: value.src, alt: value.alt.en } : undefined)}
      onUploadingChange={onUploadingChange} />
    {image && <Field label="Image description for screen readers" wide>
      <input name="imageAlt" maxLength={infoLimits.alt} value={image.alt} onChange={event => onChange({ ...image, alt: event.target.value })} />
    </Field>}
  </>;
}

function InfoFields({ actor, page, locale, document, status, onChange, disabled, uploading, onUploadingChange }: {
  actor: AccessProfile;
  page: InfoPageKey;
  locale: Locale;
  document: InfoDocument;
  status?: string;
  onChange: (patch: Partial<InfoDocument>) => void;
  disabled: boolean;
  uploading: boolean;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const { title, menuLabel, intro, seo, image, sections } = document;
  const [sectionModal, setSectionModal] = useState<{ index: number | null; draft: DocumentSection } | null>(null);
  const sectionTitleId = useId();
  const sectionDialog = useDialogFocus(Boolean(sectionModal));
  const sectionName = page === "our-team" ? "Team member" : page === "certificate" ? "Credential" : "Section";
  function moveSection(index: number, nextIndex: number) {
    const next = sections.slice();
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChange({ sections: next });
  }
  function saveSection() {
    if (!sectionModal) return;
    const next = sections.slice();
    if (sectionModal.index === null) next.push(sectionModal.draft);
    else next[sectionModal.index] = sectionModal.draft;
    onChange({ sections: next });
    setSectionModal(null);
  }
  function updateSectionDraft(patch: Partial<DocumentSection>) {
    setSectionModal(current => current ? { ...current, draft: { ...current.draft, ...patch } } : null);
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
    <section className="a-panel a-panel-pad a-info-sections-panel">
      <div className="a-info-sections-header">
        <div><h2>{page === "our-team" ? "Team Members" : page === "certificate" ? "Credentials" : "Page Sections"}</h2>
          <p className="a-support">Edit each {sectionName.toLowerCase()} in its own form and reorder the list here.</p></div>
        <Button secondary disabled={disabled || uploading || sections.length >= infoLimits.sections}
          onClick={() => setSectionModal({ index: null, draft: { heading: "", text: "" } })}>Add {sectionName}</Button>
      </div>
      {sections.length === 0 ? <p className="a-support a-info-empty-hint">No {sectionName.toLowerCase()} entries yet.</p> :
        <div className="a-info-section-list">
          {sections.map((section, index) => <article key={`${index}-${section.heading}`} className="a-info-section-row">
            <div className="a-info-section-media">
              {section.image?.src ? <Image src={section.image.src} alt="" width={56} height={56} unoptimized /> : <Icon name={page === "our-team" ? "user" : page === "certificate" ? "shield" : "file"} />}
            </div>
            <div className="a-info-section-main">
              <div className="a-info-section-title"><strong>{section.heading || `${sectionName} ${index + 1}`}</strong><span className={pageStatusBadge(status).className}>{pageStatusBadge(status).label}</span></div>
              {section.detail && <p className="a-work-meta">{section.detail}</p>}
              {section.text && <p className="a-work-desc">{section.text}</p>}
            </div>
            <div className="a-info-section-actions">
              <Button secondary disabled={disabled || uploading} onClick={() => setSectionModal({ index, draft: { ...section } })}>Edit</Button>
              <Button secondary disabled={disabled || uploading || index === 0} aria-label={`Move ${sectionName.toLowerCase()} ${index + 1} up`} onClick={() => moveSection(index, index - 1)}>↑</Button>
              <Button secondary disabled={disabled || uploading || index === sections.length - 1} aria-label={`Move ${sectionName.toLowerCase()} ${index + 1} down`} onClick={() => moveSection(index, index + 1)}>↓</Button>
              <Button secondary danger disabled={disabled || uploading} onClick={() => onChange({ sections: sections.filter((_, position) => position !== index) })}>Delete</Button>
            </div>
          </article>)}
        </div>}
    </section>
    {sectionModal && typeof document !== "undefined" && createPortal(<div className="a-modal-backdrop a-info-section-backdrop" onClick={event => { if (event.target === event.currentTarget && !uploading) setSectionModal(null); }}>
      <section {...sectionDialog} className="a-modal a-info-section-modal" role="dialog" aria-modal="true" aria-labelledby={sectionTitleId}
        onKeyDown={event => { sectionDialog.onKeyDown(event); if (event.key === "Escape" && !uploading) { event.stopPropagation(); setSectionModal(null); } }}>
        <header><h2 id={sectionTitleId}>{sectionModal.index === null ? `Add ${sectionName}` : `Edit ${sectionName}`}</h2>
          <button type="button" className="a-button a-button-secondary a-review-modal-close" aria-label="Close dialog" disabled={uploading} onClick={() => setSectionModal(null)}><Icon name="close" /></button></header>
        <div className="a-info-section-modal-body a-form-grid">
          <Field label={page === "our-team" ? "Name" : "Heading"}>
            <input name="infoSectionHeading" maxLength={infoLimits.title} value={sectionModal.draft.heading} onChange={event => updateSectionDraft({ heading: event.target.value })} />
          </Field>
          <Field label={page === "our-team" ? "Role" : page === "certificate" ? "Issuer or detail" : "Subtitle"}>
            <input name="infoSectionDetail" maxLength={infoLimits.title} value={sectionModal.draft.detail ?? ""} onChange={event => updateSectionDraft({ detail: event.target.value })} />
          </Field>
          <Field label={page === "our-team" ? "Biography" : "Body text"} wide>
            <textarea name="infoSectionText" rows={5} maxLength={infoLimits.body} value={sectionModal.draft.text} onChange={event => updateSectionDraft({ text: event.target.value })} />
          </Field>
          <Field label="Bulleted items, one per line" wide>
            <textarea name="infoSectionList" rows={2} maxLength={infoLimits.list} value={sectionModal.draft.list ?? ""} onChange={event => updateSectionDraft({ list: event.target.value })} />
          </Field>
          <PageImageField actor={actor} label={page === "our-team" ? "Portrait" : page === "certificate" ? "Certificate image" : "Section image"}
            image={sectionModal.draft.image} disabled={disabled || uploading} onChange={image => updateSectionDraft({ image })} onUploadingChange={onUploadingChange} />
        </div>
        <footer className="a-modal-footer"><Button secondary disabled={uploading} onClick={() => setSectionModal(null)}>Cancel</Button>
          <Button disabled={disabled || uploading} onClick={saveSection}>Save {sectionName}</Button></footer>
      </section>
    </div>, window.document.body)}
  </>;
}

function InfoPageForm({ actor, notify, page, row: initialRow, stored }: EditorProps & {
  page: InfoPageKey;
  row?: PageRow;
  stored?: ContentDraft;
}) {
  const confirm = useConfirm();
  const { pages } = usePublished();
  const [row, setRow] = useState(initialRow);
  const locale: Locale = "en";
  const [documents, setDocuments] = useState(() => ({
    en: initialDocument(pages, page, "en", stored),
  }));
  const [legacyLeadership, setLegacyLeadership] = useState(() => ({
    en: stored?.body.en.leadership ?? pages.about?.en?.body.leadership,
  }));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const document = documents[locale];
  const canEdit = hasAccess(actor, row ? "content.update" : "content.create");
  const canPublish = hasAccess(actor, "content.publish");
  const pageTitleId = useId();

  function edit(patch: Partial<InfoDocument>) {
    setDocuments(current => ({ ...current, [locale]: { ...current[locale], ...patch } }));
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
      title: { en: documents.en.title },
      body: { en: body("en") }, seo: { en: seo("en") },
    });
    if (!result.success) {
      const issue = result.error.issues[0];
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
      message: "The changes will appear on the public website.",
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

  const statusBadge = pageStatusBadge(row?.status);
  const pageTitle = infoAdminLabels[page];

  return <div className="a-administration-stack a-info-editor">
    <section className="a-panel a-panel-pad">
      <header className="a-info-page-heading">
        <div><div className="a-info-active-heading"><h2 id={pageTitleId}>{pageTitle}</h2><span className={statusBadge.className}>{statusBadge.label}</span></div>
          <p className="a-support">{row?.status === "PUBLISHED" ? "A published version is live on the website." : row ? "Draft saved privately. The public page still shows default content." : "Showing built-in default content until you publish custom changes."}</p></div>
        <Link className="a-button a-button-secondary" href={href(locale, infoPath(page))} target="_blank" rel="noopener">Open public page <Icon name="diagonal" /></Link>
      </header>
      <div className="a-info-page-body">
        <InfoFields key={locale} actor={actor} page={page} locale={locale} document={document} status={row?.status} onChange={edit}
          disabled={!canEdit || busy} uploading={uploading} onUploadingChange={setUploading} />
        {page === "about" && legacyLeadership[locale] && <section className="a-panel a-panel-pad">
          <details><summary>Legacy team profile</summary>
            <p className="a-support">This profile appears on Our Team until you publish that page. Edit its name, role, and biography in Our Team.</p>
            <MediaAttachmentControl actor={actor} label="Legacy team portrait" src={legacyLeadership[locale].photo}
              disabled={!canEdit || busy} instantPreview onUploadingChange={setUploading}
              onChange={image => {
                const leader = legacyLeadership[locale];
                if (leader) setLegacyLeadership(current => ({ ...current, [locale]: { ...leader, photo: image?.src } }));
              }} />
          </details>
        </section>}
        <section className="a-panel a-panel-pad">
          <details><summary>Preview draft</summary>
            <div className="info-draft-preview" lang={locale} data-info-page={page}>
              <h2>{document.title}</h2>{document.intro && <p>{document.intro}</p>}
              {document.image && <InfoImage image={document.image} primary />}<InfoSections page={page} sections={document.sections} />
            </div>
          </details>
        </section>
        {error && <p role="alert" className="a-validation">{error}</p>}
      </div>
    </section>
    <footer className="a-modal-footer a-review-modal-footer">
      <Button secondary disabled={!canEdit || busy || uploading} onClick={() => save(false)}>Save Draft</Button>
      <Button disabled={!canEdit || !canPublish || busy || uploading} onClick={() => save(true)}>Publish</Button>
      {row?.status === "PUBLISHED" && <Button secondary disabled={!canPublish || busy || uploading} onClick={unpublish}>Unpublish</Button>}
    </footer>
  </div>;
}

function LoadInfoPage({ page, actor, notify }: EditorProps & {
  page: InfoPageKey;
}) {
  const remote = useRemote<PageRow[]>(`content?slug=${page}`);
  const row = remote.data?.[0];
  const stored = row ? contentInput.safeParse(row.draft) : undefined;
  if (remote.loading) return <section className="a-panel a-panel-pad" role="status">Loading Info page…</section>;
  if (remote.error || stored?.success === false) return <section className="a-panel a-panel-pad">
    <p role="alert">{remote.error || "The saved page could not be opened."}</p>
    <div className="a-register-actions">
      <Button secondary onClick={remote.reload}>Retry</Button>
    </div>
  </section>;
  return <InfoPageForm page={page} row={row} stored={stored?.data} actor={actor} notify={notify}
  />;
}

export function InfoEditor({ actor, notify, page }: EditorProps & { page: InfoPageKey }) {
  return <LoadInfoPage key={page} page={page} actor={actor} notify={notify} />;
}

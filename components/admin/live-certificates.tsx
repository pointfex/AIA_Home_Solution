"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import type { z } from "zod";
import { contentInput } from "@/lib/business/validation";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { formatAdminError } from "@/lib/admin/format-error";
import { Icon } from "@/components/ui/icon";
import Image from "@/components/ui/image";
import { api, useRemote } from "./live-api";
import { useConfirm } from "./confirm-dialog";
import { Button, Empty, Field, useDialogFocus } from "./ui";
import { MediaAttachmentControl } from "./media-attachment";

type Draft = z.infer<typeof contentInput>;
type Row = {
  id: string;
  revision: number;
  sortOrder: number;
  status: string;
  slug: string;
  createdAt?: string;
  updatedAt?: string;
  draft: Draft;
};

type CertificateModalState = {
  id?: string;
  revision: number;
  slug: string;
  title: string;
  issuer: string;
  yearOrCode: string;
  description: string;
  image: string;
};

type CertificateFieldErrors = {
  title?: string;
  issuer?: string;
  yearOrCode?: string;
  description?: string;
};

type SortMode = "all" | "latest" | "oldest";
type StatusFilter = "all" | "published" | "draft";

const BENGALI_RANGE = /[\u0980-\u09ff]/u;

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 76);
}

function itemTimestamp(row: Pick<Row, "createdAt" | "updatedAt">) {
  const raw = row.createdAt || row.updatedAt;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function LiveCertificates({
  actor,
  notify,
}: {
  actor: AccessProfile;
  notify: (message: string) => void;
}) {
  const confirmAction = useConfirm();
  const pages = useRemote<Row[]>("content?kind=PAGE");

  const [modal, setModal] = useState<CertificateModalState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CertificateFieldErrors>({});
  const [modalError, setModalError] = useState("");
  const [busy, setBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const titleId = useId();
  const dialog = useDialogFocus(Boolean(modal));

  const canCreate = hasAccess(actor, "content.create");
  const canUpdate = hasAccess(actor, "content.update");
  const canPublish = hasAccess(actor, "content.publish");
  const canDelete = hasAccess(actor, "content.archive");

  const list = (pages.data ?? []).filter(
    (row) => row.status !== "ARCHIVED" && row.slug.startsWith("certificate-"),
  );
  const publishedCount = list.filter((row) => row.status === "PUBLISHED").length;

  const filteredList = list.filter((row) => {
    if (statusFilter === "published") return row.status === "PUBLISHED";
    if (statusFilter === "draft") return row.status !== "PUBLISHED";
    return true;
  });

  const visibleList =
    sortMode === "all"
      ? filteredList
      : [...filteredList].sort((a, b) => {
          const diff = itemTimestamp(a) - itemTimestamp(b);
          return sortMode === "latest" ? -diff : diff;
        });

  const isFiltering = sortMode !== "all" || statusFilter !== "all";

  function resetFilters() {
    setSortMode("all");
    setStatusFilter("all");
  }

  async function moveCertificate(index: number, delta: -1 | 1) {
    const next = list.slice();
    const target = index + delta;
    if (target < 0 || target >= next.length || isFiltering || busy || busyRowId) return;
    [next[index], next[target]] = [next[target], next[index]];
    const order = new Map(next.map((row, position) => [row.id, position]));
    const previous = pages.data;
    pages.setData(current => current?.map(row => order.has(row.id) ? { ...row, sortOrder: order.get(row.id)! } : row).sort((a, b) => {
      const ai = order.get(a.id), bi = order.get(b.id);
      if (ai !== undefined && bi !== undefined) return ai - bi;
      if (ai !== undefined) return -1;
      if (bi !== undefined) return 1;
      return 0;
    }) ?? null);
    setBusy(true);
    try {
      await api("content/reorder", "POST", { kind: "certificate", ids: next.map(row => row.id) });
      notify("Certificate order saved.");
    } catch (error) {
      pages.setData(previous);
      notify(formatAdminError(error));
    } finally {
      setBusy(false);
    }
  }

  function openModal(row?: Row) {
    setFieldErrors({});
    setModalError("");
    if (!row) {
      setModal({
        revision: 0,
        slug: "",
        title: "",
        issuer: "",
        yearOrCode: "",
        description: "",
        image: "",
      });
      return;
    }
    const cert = row.draft.body.en.certificate;
    setModal({
      id: row.id,
      revision: row.revision,
      slug: row.slug,
      title: row.draft.title.en || "",
      issuer: cert?.issuer || "",
      yearOrCode: cert?.yearOrCode || "",
      description: cert?.description ?? row.draft.seo?.en?.description ?? "",
      image: cert?.image ?? row.draft.body.en.heroImage ?? "",
    });
  }

  function closeModal() {
    if (busy || imageUploading) return;
    setModal(null);
    setFieldErrors({});
    setModalError("");
  }

  function nextCertificateSlug(title: string) {
    const base = slugify(title) || "credential";
    const candidate = `certificate-${base}`;
    if (!list.some((row) => row.slug === candidate)) return candidate;
    return `certificate-${base.slice(0, 68)}-${crypto.randomUUID().slice(0, 6)}`;
  }

  function validate(state: CertificateModalState): CertificateFieldErrors {
    const errors: CertificateFieldErrors = {};
    const title = state.title.trim();
    const issuer = state.issuer.trim();
    const yearOrCode = state.yearOrCode.trim();
    const description = state.description.trim();

    if (!title) {
      errors.title = "Certificate or accreditation title is required.";
    } else if (title.length > 180) {
      errors.title = "Title must be 180 characters or fewer.";
    } else if (BENGALI_RANGE.test(title)) {
      errors.title = "Enter the certificate title in English.";
    }

    if (!issuer) {
      errors.issuer = "Issuing organization or authority is required.";
    } else if (issuer.length > 160) {
      errors.issuer = "Issuer must be 160 characters or fewer.";
    } else if (BENGALI_RANGE.test(issuer)) {
      errors.issuer = "Enter the issuing organization in English.";
    }

    if (yearOrCode.length > 80) {
      errors.yearOrCode = "Year or reference code must be 80 characters or fewer.";
    } else if (BENGALI_RANGE.test(yearOrCode)) {
      errors.yearOrCode = "Enter year or reference code in English.";
    }

    if (description.length > 320) {
      errors.description = "Description must be 320 characters or fewer.";
    } else if (BENGALI_RANGE.test(description)) {
      errors.description = "Enter the description in English.";
    }

    return errors;
  }

  async function performSave(publish: boolean) {
    if (!modal || busy || imageUploading) return;
    const errors = validate(modal);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setModalError("");
      return;
    }

    setBusy(true);
    setFieldErrors({});
    setModalError("");
    try {
      const trimmedTitle = modal.title.trim();
      const trimmedIssuer = modal.issuer.trim();
      const trimmedYearOrCode = modal.yearOrCode.trim();
      const trimmedDescription = modal.description.trim();
      const trimmedImage = modal.image.trim();
      const slug = modal.id ? modal.slug : nextCertificateSlug(trimmedTitle);

      const body: Draft = {
        ...(modal.id ? { id: modal.id } : {}),
        revision: modal.revision,
        slug,
        kind: "PAGE",
        title: { en: trimmedTitle, bn: "" },
        body: {
          en: {
            copy: {},
            hiddenSections: [],
            ...(trimmedImage ? { heroImage: trimmedImage } : {}),
            certificate: {
              issuer: trimmedIssuer,
              ...(trimmedYearOrCode ? { yearOrCode: trimmedYearOrCode } : {}),
              ...(trimmedDescription ? { description: trimmedDescription } : {}),
              ...(trimmedImage ? { image: trimmedImage } : {}),
            },
          },
          bn: { copy: {}, hiddenSections: [] },
        },
        seo: {
          en: { title: trimmedTitle, description: trimmedDescription },
          bn: { title: "", description: "" },
        },
      };

      const saved = await api<Row>("content", modal.id ? "PUT" : "POST", body);
      if (publish) {
        await api(`content/${saved.id}/publish`, "POST", { revision: saved.revision });
      }
      setModal(null);
      pages.reload();
      notify(
        publish
          ? "Certificate published to the homepage."
          : modal.id
            ? "Certificate changes saved."
            : "Certificate draft saved.",
      );
    } catch (err) {
      const msg = formatAdminError(err);
      setModalError(msg);
      notify(msg);
    } finally {
      setBusy(false);
    }
  }

  function handleSave(publish: boolean) {
    if (!modal || busy || imageUploading) return;
    const errors = validate(modal);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setModalError("");
      return;
    }
    if (publish) {
      confirmAction({
        title: "Publish certificate?",
        message: `Publish "${modal.title.trim() || "this certificate"}" to the Certificates & Accreditations section on the homepage?`,
        confirmLabel: "Publish",
        onConfirm: () => performSave(true),
      });
      return;
    }
    void performSave(false);
  }

  function handleTogglePublish(row: Row) {
    const isPublished = row.status === "PUBLISHED";
    const title = row.draft.title.en || "this certificate";
    confirmAction({
      title: isPublished ? "Unpublish certificate?" : "Publish certificate?",
      message: isPublished
        ? `Unpublish "${title}"? It will be hidden from the homepage and kept as a draft.`
        : `Publish "${title}" to the homepage Certificates & Accreditations section?`,
      confirmLabel: isPublished ? "Unpublish" : "Publish",
      variant: isPublished ? "danger" : "primary",
      onConfirm: async () => {
        setBusyRowId(row.id);
        try {
          await api(`content/${row.id}/${isPublished ? "unpublish" : "publish"}`, "POST", {
            revision: row.revision,
          });
          pages.reload();
          notify(isPublished ? "Certificate unpublished." : "Certificate published to the homepage.");
        } catch (err) {
          notify(formatAdminError(err));
        } finally {
          setBusyRowId(null);
        }
      },
    });
  }

  function handleDelete(row: Row) {
    const title = row.draft.title.en || "this certificate";
    confirmAction({
      title: "Delete certificate?",
      message: `Delete "${title}"? It will be removed from Certificates and hidden from the homepage.`,
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: async () => {
        setBusyRowId(row.id);
        try {
          await api(`content/${row.id}/archive`, "POST", { revision: row.revision });
          pages.reload();
          notify("Certificate deleted.");
        } catch (err) {
          notify(formatAdminError(err));
        } finally {
          setBusyRowId(null);
        }
      },
    });
  }

  return (
    <>
      <section className="a-panel a-works-panel">
        <header className="a-panel-header a-reviews-header a-portfolio-panel-actions">
          <div className="a-register-actions">
            <Link className="a-button a-button-secondary" href="/admin/info/certificate">Page Intro &amp; SEO</Link>
          {canCreate && (
            <Button disabled={busy || Boolean(busyRowId)} onClick={() => openModal()}>
              <Icon name="plus" />
              New certificate
            </Button>
          )}
          </div>
        </header>

        {list.length > 0 && (
          <div className="a-reviews-summary" aria-label="Certificates summary">
            <div className="a-reviews-stat">
              <span>Total certificates</span>
              <strong>{list.length}</strong>
            </div>
            <div className="a-reviews-stat">
              <span>Published on homepage</span>
              <strong>{publishedCount}</strong>
            </div>
            <div className="a-reviews-stat">
              <span>Drafts</span>
              <strong>{list.length - publishedCount}</strong>
            </div>
          </div>
        )}

        {list.length > 0 && (
          <div className="a-reviews-toolbar" aria-label="Filter and sort certificates">
            <div className="a-reviews-sort-group" role="group" aria-label="Sort certificates by date">
              {([
                ["all", "All"],
                ["latest", "Latest"],
                ["oldest", "Oldest"],
              ] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`a-reviews-sort-btn ${sortMode === mode ? "is-active" : ""}`}
                  aria-pressed={sortMode === mode}
                  onClick={() => setSortMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="a-reviews-toolbar-right">
              {isFiltering && (
                <span className="a-reviews-result-count" role="status" aria-live="polite">
                  Showing {visibleList.length} of {list.length}
                </span>
              )}
              <label className="a-reviews-status-filter">
                <span className="a-sr">Filter by status</span>
                <select
                  name="certificateStatusFilter"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                >
                  <option value="all">All statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Drafts</option>
                </select>
              </label>
            </div>
          </div>
        )}

        <div className="a-panel-body a-reviews-body">
          {pages.error && (
            <div role="alert" className="a-reviews-alert">
              <p>{pages.error}</p>
              <Button secondary onClick={pages.reload}>Try again</Button>
            </div>
          )}

          {pages.loading && !pages.data && (
            <p role="status" className="a-support">Loading certificates…</p>
          )}

          {!pages.loading && !pages.error && list.length === 0 && (
            <Empty
              icon="shield"
              title="No certificates added yet"
              action={
                canCreate ? (
                  <Button onClick={() => openModal()}>
                    <Icon name="plus" />
                    New certificate
                  </Button>
                ) : undefined
              }
            >
              Add ISO certifications, partner authorizations, or compliance badges to display on the homepage.
            </Empty>
          )}

          {!pages.loading && !pages.error && list.length > 0 && visibleList.length === 0 && (
            <Empty
              icon="search"
              title="No matching certificates"
              action={<Button secondary onClick={resetFilters}>Show all certificates</Button>}
            >
              No certificates match the current filter.
            </Empty>
          )}

          {visibleList.length > 0 && (
            <div className="a-works-list a-portfolio-row-list">
              {visibleList.map((row) => {
                const cert = row.draft.body.en.certificate;
                const title = row.draft.title.en || "Untitled certificate";
                const issuer = cert?.issuer?.trim() || "";
                const yearOrCode = cert?.yearOrCode?.trim() || "";
                const description = (cert?.description ?? row.draft.seo?.en?.description ?? "").trim();
                const image = (cert?.image ?? row.draft.body.en.heroImage ?? "").trim();
                const isPublished = row.status === "PUBLISHED";
                const rowBusy = busyRowId === row.id;

                const rowIndex = visibleList.findIndex((item) => item.id === row.id);
                const canReorder = !isFiltering && canUpdate && !busy && !rowBusy && !busyRowId;
                return (
                  <article key={row.id} className={`a-work-card a-portfolio-row a-portfolio-row-certificate ${isPublished ? "is-published" : "is-draft"}`}>
                    <div className="a-work-card-media">
                      {image ? (
                        <Image
                          src={image}
                          alt=""
                          width={116}
                          height={84}
                          unoptimized
                          className="a-work-thumb"
                        />
                      ) : (
                        <span className="a-work-thumb-fallback is-brass" aria-hidden="true">
                          <Icon name="shield" />
                        </span>
                      )}
                    </div>

                    <div className="a-work-card-main">
                      <div className="a-work-card-head">
                        <div>
                          <div className="a-work-title-line">
                            <h3>{title}</h3>
                            <div className="a-work-badges">
                            <span className="a-status-label status-brass">Certificate</span>
                            <span className={`a-status-label ${isPublished ? "status-good" : "status-muted"}`}>
                              {isPublished ? "Published" : "Draft"}
                            </span>
                            </div>
                          </div>
                          {(issuer || yearOrCode) && <p className="a-work-meta">{[issuer && `Issued by ${issuer}`, yearOrCode].filter(Boolean).join(" · ")}</p>}
                          {description && <p className="a-work-desc">{description}</p>}
                        </div>
                      </div>
                    </div>
                    <div className="a-register-actions a-work-actions">
                          <Button
                            secondary
                            disabled={rowBusy || !canUpdate}
                            onClick={() => openModal(row)}
                          >
                            Edit
                          </Button>
                          <Button
                            secondary={isPublished}
                            disabled={rowBusy || !canPublish}
                            onClick={() => handleTogglePublish(row)}
                          >
                            {isPublished ? "Unpublish" : "Publish"}
                          </Button>
                          <Button secondary disabled={!canReorder || rowIndex === 0} aria-label={`Move ${title} up`} onClick={() => void moveCertificate(rowIndex, -1)}>↑</Button>
                          <Button secondary disabled={!canReorder || rowIndex === visibleList.length - 1} aria-label={`Move ${title} down`} onClick={() => void moveCertificate(rowIndex, 1)}>↓</Button>
                          <Button
                            secondary
                            danger
                            disabled={rowBusy || !canDelete}
                            onClick={() => handleDelete(row)}
                          >
                            Delete
                          </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {modal && (
        <div
          className="a-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy && !imageUploading) closeModal();
          }}
        >
          <section
            {...dialog}
            className="a-modal a-review-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={(event) => {
              dialog.onKeyDown(event);
              if (event.key === "Escape" && !busy && !imageUploading) {
                event.stopPropagation();
                closeModal();
              }
            }}
          >
            <header>
              <h2 id={titleId}>{modal.id ? "Edit certificate" : "New certificate"}</h2>
              <button
                type="button"
                className="a-button a-button-secondary a-review-modal-close"
                aria-label="Close dialog"
                disabled={busy || imageUploading}
                onClick={closeModal}
              >
                <Icon name="close" />
              </button>
            </header>

            <form
              noValidate
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                handleSave(false);
              }}
            >
              <div className="a-form-grid a-review-form-grid">
                <Field label="Certificate / Accreditation Title *" wide>
                  <input
                    name="certificateTitle"
                    required
                    maxLength={180}
                    placeholder="e.g. ISO 9001:2015 Quality Management"
                    aria-invalid={Boolean(fieldErrors.title)}
                    value={modal.title}
                    onChange={(event) => {
                      setModal((curr) => (curr ? { ...curr, title: event.target.value } : null));
                      if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: undefined }));
                    }}
                  />
                  {fieldErrors.title && (
                    <small role="alert" className="a-review-field-error">{fieldErrors.title}</small>
                  )}
                </Field>

                <Field label="Issuing Organization / Authority *">
                  <input
                    name="certificateIssuer"
                    required
                    maxLength={160}
                    placeholder="e.g. BSTI / Authorized Partner"
                    aria-invalid={Boolean(fieldErrors.issuer)}
                    value={modal.issuer}
                    onChange={(event) => {
                      setModal((curr) => (curr ? { ...curr, issuer: event.target.value } : null));
                      if (fieldErrors.issuer) setFieldErrors((prev) => ({ ...prev, issuer: undefined }));
                    }}
                  />
                  {fieldErrors.issuer && (
                    <small role="alert" className="a-review-field-error">{fieldErrors.issuer}</small>
                  )}
                </Field>

                <Field label="Year / Reference Code">
                  <input
                    name="certificateYearOrCode"
                    maxLength={80}
                    placeholder="e.g. 2026 · CERT-4491"
                    aria-invalid={Boolean(fieldErrors.yearOrCode)}
                    value={modal.yearOrCode}
                    onChange={(event) => {
                      setModal((curr) => (curr ? { ...curr, yearOrCode: event.target.value } : null));
                      if (fieldErrors.yearOrCode) setFieldErrors((prev) => ({ ...prev, yearOrCode: undefined }));
                    }}
                  />
                  {fieldErrors.yearOrCode && (
                    <small role="alert" className="a-review-field-error">{fieldErrors.yearOrCode}</small>
                  )}
                </Field>

                <Field label="Short Description / Scope" wide>
                  <textarea
                    name="certificateDescription"
                    rows={3}
                    maxLength={320}
                    placeholder="Briefly describe what this certification or accreditation covers…"
                    aria-invalid={Boolean(fieldErrors.description)}
                    value={modal.description}
                    onChange={(event) => {
                      setModal((curr) => (curr ? { ...curr, description: event.target.value } : null));
                      if (fieldErrors.description) setFieldErrors((prev) => ({ ...prev, description: undefined }));
                    }}
                  />
                  {fieldErrors.description && (
                    <small role="alert" className="a-review-field-error">{fieldErrors.description}</small>
                  )}
                </Field>

                <div className="a-wide">
                  <MediaAttachmentControl
                    key={modal.id ?? "new-certificate"}
                    label="Certificate Image / Badge (optional)"
                    src={modal.image}
                    actor={actor}
                    disabled={busy || imageUploading}
                    instantPreview
                    onUploadingChange={setImageUploading}
                    onChange={(image) =>
                      setModal((curr) => (curr ? { ...curr, image: image?.src ?? "" } : null))
                    }
                  />
                </div>
              </div>

              {modalError && (
                <p role="alert" className="a-validation a-review-modal-error">
                  {modalError}
                </p>
              )}

              <footer className="a-modal-footer a-review-modal-footer">
                <Button secondary disabled={busy || imageUploading} onClick={closeModal}>
                  Cancel
                </Button>
                <button
                  type="submit"
                  className="a-button a-button-secondary"
                  disabled={busy || imageUploading}
                >
                  {busy ? "Saving…" : "Save"}
                </button>
                {canPublish && (
                  <button
                    type="button"
                    className="a-button"
                    disabled={busy || imageUploading}
                    onClick={() => handleSave(true)}
                  >
                    {busy ? "Publishing…" : "Save & Publish"}
                  </button>
                )}
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}


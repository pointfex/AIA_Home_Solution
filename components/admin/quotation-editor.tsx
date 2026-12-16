"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import type { CompanySnapshot } from "@/lib/business/company-settings";
import { lineTotal, money, type QuoteLine } from "@/lib/business/finance";
import { renderQuotation, type QuotationDraft } from "@/lib/business/documents";
import {
  blurNormalizeDecimal,
  CatalogPicker,
  type CatalogPickerItem,
  QuoteTotalsBreakdown,
  safePreviewRender,
} from "./catalog-picker";
import { Button, Field, Empty, DocumentPreview, download } from "./ui";

export type QuotationCatalogItem = CatalogPickerItem;

export function QuotationEditor({
  quote: q,
  setQuote,
  company,
  stamp,
  fontCss,
  saved,
  save,
  notify,
  connected,
}: {
  quote: QuotationDraft;
  setQuote: (q: QuotationDraft) => void;
  company: CompanySnapshot;
  stamp?: string;
  locale: "en" | "bn";
  fontCss: string;
  saved: { name: string; data: QuotationDraft }[];
  save: () => void;
  notify: (s: string) => void;
  connected?: {
    canSave: boolean;
    busy: boolean;
    onNew: (draft: QuotationDraft) => void;
    status?: string;
    reference?: string;
    revision?: number;
    linkedLabel?: string;
    catalog?: QuotationCatalogItem[];
    sideTool?: ReactNode;
    officialPreview?: {
      html: string;
      label: string;
      onClose: () => void;
    } | null;
    defaultTerms?: {
      canSave: boolean;
      saving: boolean;
      hasSaved: boolean;
      matchesSaved: boolean;
      onSave: () => void;
      onReset: () => void;
    };
  };
}) {
  const [showCatalog, setShowCatalog] = useState(() => q.items.length === 0),
    [previewTab, setPreviewTab] = useState<"official" | "draft">("official");
  function change(key: keyof QuotationDraft, value: string) {
    setQuote({ ...q, [key]: value });
  }
  function line(id: string, key: keyof QuoteLine, value: string) {
    setQuote({
      ...q,
      items: q.items.map((l) => (l.id === id ? { ...l, [key]: value } : l)),
    });
  }
  function add(description = "", code = "", unit = "pcs", unitPrice = "0") {
    setQuote({
      ...q,
      items: [
        ...q.items,
        {
          id: crypto.randomUUID(),
          code,
          description,
          unit: unit || "pcs",
          quantity: "1",
          unitPrice: unitPrice || "0",
        },
      ],
    });
  }
  const catalogEntries: QuotationCatalogItem[] = connected?.catalog ?? [];
  const statusHeading = connected
    ? [
        connected.reference || "New Quotation",
        connected.revision ? `Rev ${connected.revision}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "New Quotation";
  const toolbarNote = connected
    ? connected.linkedLabel || "Client quotation with live A4 preview"
    : "Manual quotation · No customer request required";
  const { html, error, totals } = safePreviewRender(q, (safe) =>
    renderQuotation(safe, company, fontCss, { mode: "draft", stamp }),
  );
  return (
    <>
      <div className="a-editor-toolbar">
        <div className="a-status">
          <span />
          {statusHeading}{" "}
          <span className="a-toolbar-note">{toolbarNote}</span>
        </div>
        <div>
          <Button
            secondary
            onClick={() => {
              if(connected){connected.onNew(structuredClone(q));return;}
              setQuote(structuredClone(q));
              notify(
                "Draft duplicated into the editor. Save it as a separate tab-local draft when ready.",
              );
            }}
          >
            {connected ? "Duplicate as new" : "Duplicate"}
          </Button>
          <Button
            secondary
            onClick={() => {
              if (error) return notify(error);
              download(
                "aia-quotation-draft.json",
                JSON.stringify(
                  { kind: "UNAPPROVED_LOCAL_DRAFT", draft: q },
                  null,
                  2,
                ),
              );
            }}
          >
            Export draft
          </Button>
          <Button disabled={!!connected && (!connected.canSave || connected.busy)} onClick={save}>
            {connected ? connected.busy ? "Saving…" : "Save quotation" : "Save draft locally"}
          </Button>
        </div>
      </div>
      {saved.length > 0 && (
        <div className="a-saved-drafts">
          <strong>Tab-local drafts</strong>
          {saved.map((d, i) => (
            <button type="button" key={i} onClick={() => setQuote(structuredClone(d.data))}>
              {d.name} · #{i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="a-editor-grid">
        <div className="a-editor-fields">
          <section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">01 / THE CLIENT</p>
                <h2>Prepared for</h2>
              </div>
              <Icon name="user" />
            </header>
            <div className="a-form-grid">
              <Field label="Client / organization" wide>
                <input
                  name="quoteClient"
                  value={q.client}
                  onChange={(e) => change("client", e.target.value)}
                  placeholder="Enter a client or external company"
                  maxLength={200}
                />
              </Field>
              <Field label="Attention / contact person">
                <input
                  name="quoteAttention"
                  value={q.attention}
                  onChange={(e) => change("attention", e.target.value)}
                  maxLength={160}
                />
              </Field>
              <Field label="Client phone">
                <input
                  name="quotePhone"
                  type="tel"
                  value={q.phone || ""}
                  onChange={(e) => change("phone", e.target.value)}
                  placeholder="e.g. 01711-000000"
                  maxLength={40}
                />
              </Field>
              <Field label="Recipient email" wide>
                <input
                  name="quoteEmail"
                  type="email"
                  value={q.email}
                  onChange={(e) => change("email", e.target.value)}
                  maxLength={254}
                />
              </Field>
              <Field label="Client address" wide>
                <textarea
                  name="quoteAddress"
                  value={q.address}
                  onChange={(e) => change("address", e.target.value)}
                  rows={2}
                  maxLength={1000}
                />
              </Field>
              <Field label="Project / site" wide>
                <input
                  name="quoteProject"
                  value={q.project}
                  onChange={(e) => change("project", e.target.value)}
                  maxLength={500}
                />
              </Field>
              <Field label="Document date">
                <input
                  name="quoteDate"
                  type="date"
                  value={q.date}
                  onChange={(e) => change("date", e.target.value)}
                />
              </Field>
              <Field label="Valid until">
                <input
                  name="quoteValidUntil"
                  type="date"
                  min={q.date}
                  value={q.validUntil}
                  onChange={(e) => change("validUntil", e.target.value)}
                />
              </Field>
            </div>
            <p className="a-inline-note">
              External recipients do not need an account. Portal access requires
              a separate verified authorization.
            </p>
          </section>
          <section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">02 / THE SOLUTION</p>
                <h2>Products, services &amp; line items</h2>
                <p className="a-support">
                  Select products or services from your catalog with pictures &amp; specs, or add a custom line.
                </p>
              </div>
              <div className="a-solution-header-actions">
                <Button
                  secondary
                  onClick={() => setShowCatalog(!showCatalog)}
                >
                  <Icon name={showCatalog ? "minus" : "plus"} />
                  {showCatalog ? "Hide catalog" : `Select product (${catalogEntries.length})`}
                </Button>
              </div>
            </header>
            {showCatalog && (
              <CatalogPicker
                entries={catalogEntries}
                items={q.items}
                searchInputName="quoteCatalogSearch"
                targetLabel="quotation"
                notify={notify}
                onAdd={(entry) =>
                  add(
                    entry.description ? `${entry.name} — ${entry.description}` : entry.name,
                    entry.code,
                    entry.unit,
                    entry.unitPrice || "0",
                  )
                }
              />
            )}
            {!q.items.length && (
              <Empty icon="box" title="No line items added yet">
                Click &ldquo;Add to quote&rdquo; on any product above, or add a custom
                installation/delivery item below.
              </Empty>
            )}
            <div className="a-lines">
              {q.items.map((item, i) => {
                let rowTotal: string | null = null;
                try {
                  rowTotal = money(lineTotal(item));
                } catch {
                  rowTotal = null;
                }
                return (
                <div className="a-line" key={item.id}>
                  <header>
                    <span className="a-line-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <strong>Line item</strong>
                    <span className="a-line-total">
                      {rowTotal ? `BDT ${rowTotal}` : "—"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove item ${i + 1}`}
                      onClick={() =>
                        setQuote({
                          ...q,
                          items: q.items.filter((l) => l.id !== item.id),
                        })
                      }
                    >
                      <Icon name="close" />
                    </button>
                  </header>
                  <Field label={`Description · item ${i + 1}`} wide>
                    <textarea
                      name={`quote-item-${i}-description`}
                      value={item.description}
                      onChange={(e) =>
                        line(item.id, "description", e.target.value)
                      }
                      maxLength={4000}
                      rows={2}
                    />
                  </Field>
                  <div className="a-line-fields">
                    <Field label="Code">
                      <input
                        name={`quote-item-${i}-code`}
                        value={item.code}
                        onChange={(e) => line(item.id, "code", e.target.value)}
                        maxLength={80}
                      />
                    </Field>
                    <Field label="Unit">
                      <input
                        name={`quote-item-${i}-unit`}
                        value={item.unit}
                        onChange={(e) => line(item.id, "unit", e.target.value)}
                        maxLength={20}
                      />
                    </Field>
                    <Field label="Quantity">
                      <input
                        name={`quote-item-${i}-quantity`}
                        inputMode="decimal"
                        placeholder="1"
                        value={item.quantity}
                        onChange={(e) =>
                          line(item.id, "quantity", e.target.value)
                        }
                        onBlur={(e) =>
                          line(
                            item.id,
                            "quantity",
                            blurNormalizeDecimal(e.target.value, "1", 4),
                          )
                        }
                      />
                    </Field>
                    <Field label="Unit price · BDT">
                      <input
                        name={`quote-item-${i}-unitPrice`}
                        inputMode="decimal"
                        placeholder="0"
                        value={item.unitPrice}
                        onChange={(e) =>
                          line(item.id, "unitPrice", e.target.value)
                        }
                        onBlur={(e) =>
                          line(
                            item.id,
                            "unitPrice",
                            blurNormalizeDecimal(e.target.value, "0", 2),
                          )
                        }
                      />
                    </Field>
                  </div>
                </div>
                );
              })}
            </div>
            <div className="a-panel-bottom">
              <Button
                secondary
                onClick={() => setShowCatalog(true)}
              >
                <Icon name="search" /> Browse products &amp; services
              </Button>
              <Button
                secondary
                onClick={() => add()}
                disabled={q.items.length >= 200}
              >
                <Icon name="plus" /> Add custom line
              </Button>
            </div>
          </section>
          <section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">03 / THE DETAILS</p>
                <h2>Value &amp; terms</h2>
              </div>
              <span className="a-badge">BDT</span>
            </header>
            <div className="a-form-grid">
              <Field label={`Discount · fixed BDT${totals ? ` (max ${money(totals.subtotal)})` : ""}`}>
                <input
                  name="quoteDiscount"
                  inputMode="decimal"
                  placeholder="0"
                  value={q.discount}
                  onChange={(e) => change("discount", e.target.value)}
                  onBlur={(e) =>
                    change("discount", blurNormalizeDecimal(e.target.value, "0", 2))
                  }
                />
              </Field>
              <Field label="Tax percentage (%)">
                <input
                  name="quoteTaxPercent"
                  inputMode="decimal"
                  placeholder="0"
                  value={q.taxPercent}
                  onChange={(e) => change("taxPercent", e.target.value)}
                  onBlur={(e) =>
                    change("taxPercent", blurNormalizeDecimal(e.target.value, "0", 2))
                  }
                />
              </Field>
              <Field label="Service / delivery charges · BDT" wide>
                <input
                  name="quoteCharges"
                  inputMode="decimal"
                  placeholder="0"
                  value={q.charges}
                  onChange={(e) => change("charges", e.target.value)}
                  onBlur={(e) =>
                    change("charges", blurNormalizeDecimal(e.target.value, "0", 2))
                  }
                />
              </Field>
              <Field label="Terms & conditions" wide>
                <textarea
                  name="quoteTerms"
                  rows={3}
                  placeholder="Write standard terms & conditions for quotations, sales memos, and invoices…"
                  value={q.terms}
                  onChange={(e) => change("terms", e.target.value)}
                  maxLength={4000}
                />
              </Field>
              <Field label="Payment terms" wide>
                <textarea
                  name="quotePaymentTerms"
                  rows={2}
                  value={q.paymentTerms}
                  onChange={(e) => change("paymentTerms", e.target.value)}
                  maxLength={2000}
                />
              </Field>
              <Field label="Delivery & installation" wide>
                <textarea
                  name="quoteDeliveryTerms"
                  rows={2}
                  value={q.deliveryTerms}
                  onChange={(e) => change("deliveryTerms", e.target.value)}
                  maxLength={2000}
                />
              </Field>
              {connected?.defaultTerms && (
                <div className="a-default-terms-bar a-field-wide">
                  <p>
                    Saved default terms automatically pre-fill every new Quotation, Sales Memo, and Invoice for all users.
                  </p>
                  <div className="a-register-actions">
                    {connected.defaultTerms.canSave && (
                      <Button
                        disabled={connected.busy || connected.defaultTerms.saving}
                        onClick={connected.defaultTerms.onSave}
                      >
                        {connected.defaultTerms.saving ? "Saving defaults…" : "Save as default terms"}
                      </Button>
                    )}
                    {connected.defaultTerms.hasSaved && !connected.defaultTerms.matchesSaved && (
                      <Button
                        secondary
                        disabled={connected.busy || connected.defaultTerms.saving}
                        onClick={connected.defaultTerms.onReset}
                      >
                        Use saved defaults
                      </Button>
                    )}
                  </div>
                </div>
              )}
              <Field label="Notes" wide>
                <textarea
                  name="quoteNotes"
                  rows={2}
                  value={q.notes}
                  onChange={(e) => change("notes", e.target.value)}
                  maxLength={2000}
                />
              </Field>
            </div>
            <p className="a-inline-note">
              Half-up rounding per line. Tax applies after the fixed discount;
              additional charges are outside the tax base. Review tax policy
              before official use.
            </p>
            {totals && (
              <QuoteTotalsBreakdown
                itemCount={q.items.length}
                taxPercent={q.taxPercent}
                totals={totals}
              />
            )}
          </section>
          <div className="a-locked-actions">
            <Icon name="lock" />
            <p>
              {connected
                ? "Save your quotation draft before submitting for approval, issuing an official number, previewing PDF, or archiving."
                : "Approval, issue, revision history, official PDF download, and email dispatch require authenticated, durable records. No financial approval is created here."}
            </p>
          </div>
        </div>
        <div className="a-preview-column">
          {connected?.sideTool}
          {connected?.officialPreview && (
            <div className="a-preview-tabs">
              <div className="a-preview-tab-group" role="group" aria-label="Preview source">
                <button
                  type="button"
                  aria-pressed={previewTab === "official"}
                  className={`a-preview-tab ${previewTab === "official" ? "is-active" : ""}`}
                  onClick={() => setPreviewTab("official")}
                >
                  Official Issued PDF
                </button>
                <button
                  type="button"
                  aria-pressed={previewTab === "draft"}
                  className={`a-preview-tab ${previewTab === "draft" ? "is-active" : ""}`}
                  onClick={() => setPreviewTab("draft")}
                >
                  Live Editor Draft
                </button>
              </div>
              <Button secondary onClick={connected.officialPreview.onClose}>
                Close official view
              </Button>
            </div>
          )}
          {connected?.officialPreview && previewTab === "official" ? (
            <DocumentPreview
              html={connected.officialPreview.html}
              label={connected.officialPreview.label}
              presentation="issued"
            />
          ) : (
            <>
              {error && (
                <div className="a-validation-inline" role="alert">
                  {error}
                </div>
              )}
              {html ? (
                <DocumentPreview
                  html={html}
                  label="Quotation preview"
                  presentation={connected ? "draft" : "review"}
                />
              ) : (
                <div className="a-validation" role="alert">
                  {error || "Enter valid quotation details to render preview."}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

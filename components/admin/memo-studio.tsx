"use client";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import type { CompanySnapshot } from "@/lib/business/company-settings";
import { amount, calculateQuote, decimal, lineTotal, money } from "@/lib/business/finance";
import { formatStockUnits, parseStockUnits } from "@/lib/business/policy";
import { renderSalesDocument } from "@/lib/business/documents";
import {
  emptyMemo,
  paymentSummary,
  quotationToMemo,
  memoFieldErrors,
  validateMemo,
  type SalesDraft,
  type PaymentEntry,
} from "@/lib/business/sales";
import type { DemoDataset, DemoProduct } from "@/lib/business/workspace-data";
import { previewDate as demoToday } from "./preview-calendar";
import {
  blurNormalizeDecimal,
  CatalogPicker,
  catalogStockKey,
  type CatalogPickerItem,
  QuoteTotalsBreakdown,
  safePreviewRender,
} from "./catalog-picker";
import { Button, Field, Empty, DocumentPreview, download } from "./ui";

export function MemoStudio({
  draft,
  setDraft,
  company,
  stamp,
  fontCss,
  dataset,
  products,
  saved,
  setSaved,
  notify,
  connected,
}: {
  draft: SalesDraft;
  setDraft: (d: SalesDraft) => void;
  company: CompanySnapshot;
  stamp?: string;
  fontCss: string;
  dataset: DemoDataset;
  products: DemoProduct[];
  saved: SalesDraft[];
  setSaved: (d: SalesDraft[]) => void;
  notify: (s: string) => void;
  connected?: {
    canSave: boolean;
    busy: boolean;
    persisted: boolean;
    reference?: string;
    revision?: number;
    linkedLabel?: string;
    catalog?: CatalogPickerItem[];
    persistedQuantities?: Record<string, string>;
    sideTool?: ReactNode;
    payment?: {
      amount: string;
      methodId: string;
      fullPayment: boolean;
      methods: {id:string;code:string;label:string;active:boolean}[];
      methodsLoading: boolean;
      methodsError: string;
      change: (value:{amount:string;methodId:string;fullPayment:boolean}) => void;
    };
    save: () => void;
    onNew: (draft?: SalesDraft) => void;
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
  const [source, setSource] = useState(dataset.quotations.find(q => q.status !== "DRAFT")?.id || ""),
    [previewMode, setPreviewMode] = useState("draft"),
    [showCatalog, setShowCatalog] = useState(() => draft.items.length === 0);
  const [paymentAmount, setPaymentAmount] = useState(""),
    [method, setMethod] = useState<PaymentEntry["method"]>("CASH"),
    [error, setError] = useState(""),
    [paymentAttempted, setPaymentAttempted] = useState(false),
    [attemptedSave, setAttemptedSave] = useState(false);
  const fieldErrors = memoFieldErrors(draft);
  const fieldError = (key: string, immediate = false) =>
    attemptedSave || immediate ? fieldErrors[key] : undefined;
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const numericErrors = Object.keys(fieldErrors).some((key) =>
    /(?:quantity|unitPrice|discount|taxPercent|charges)$/.test(key),
  );
  const titles = {
    MEMO: "Sales memo",
    INVOICE: "Invoice",
    RECEIPT: "Payment receipt",
    CHALLAN: "Delivery challan",
  };
  const update = (key: keyof SalesDraft, value: string) =>
    setDraft({ ...draft, [key]: value });
  const catalogEntries: CatalogPickerItem[] = connected
    ? connected.catalog || []
    : products
        .filter((p) => p.status !== "ARCHIVED")
        .map((p) => ({
          id: p.id,
          code: p.sku || "",
          name: p.name,
          unit: p.unit || "pcs",
          unitPrice: p.price || "0",
          kind: "product" as const,
        }));
  const enforceStock = Boolean(connected && (draft.kind === "MEMO" || draft.kind === "INVOICE"));
  const catalogByStockKey = new Map(
    catalogEntries
      .filter((entry) => entry.kind === "product" && entry.code.trim() && parseStockUnits(entry.availableStock) !== null)
      .map((entry) => [catalogStockKey(entry.code, entry.unit), entry]),
  );
  const draftQtyByKey = new Map<string, bigint>();
  for (const item of draft.items) {
    if (!item.code.trim()) continue;
    const key = catalogStockKey(item.code, item.unit);
    draftQtyByKey.set(key, (draftQtyByKey.get(key) || BigInt(0)) + (parseStockUnits(item.quantity) ?? BigInt(0)));
  }
  const stockIssues = enforceStock
    ? Array.from(draftQtyByKey.entries()).flatMap(([key, qtyUnits]) => {
        const entry = catalogByStockKey.get(key);
        const baseUnits = entry ? parseStockUnits(entry.availableStock) : null;
        if (!entry || baseUnits === null) return [];
        const maxUnits = baseUnits + (parseStockUnits(connected?.persistedQuantities?.[key]) ?? BigInt(0));
        return qtyUnits > maxUnits
          ? [
              maxUnits <= BigInt(0)
                ? `"${entry.name}" is out of stock (0 ${entry.unit} available).`
                : `"${entry.name}" only has ${formatStockUnits(maxUnits)} ${entry.unit} in stock (requested ${formatStockUnits(qtyUnits)}).`,
            ]
          : [];
      })
    : [];
  const previewMethod=(connected?.payment?.methods.find(row=>row.id===connected.payment?.methodId)?.code||'BANK_TRANSFER') as PaymentEntry['method'];
  const { html, error: validation, totals: total } = safePreviewRender(draft, (safe) =>
    renderSalesDocument(
      connected?.payment?.methodId&&/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(connected.payment.amount)&&Number(connected.payment.amount)>0&&Number(connected.payment.amount)<=Number(calculateQuote(safe).total)
        ? {...safe,payments:[{id:'pending-payment',amount:connected.payment.fullPayment?calculateQuote(safe).total:connected.payment.amount,method:previewMethod,state:'POSTED',date:safe.date,reference:'Pending save',demo:false}]}
        : connected?.payment?.methodId&&connected.payment.fullPayment&&Number(calculateQuote(safe).total)>0
          ? {...safe,payments:[{id:'pending-payment',amount:calculateQuote(safe).total,method:previewMethod,state:'POSTED',date:safe.date,reference:'Pending save',demo:false}]}
          : safe,
      company,
      fontCss,
      previewMode === "draft"
        ? { mode: "draft", stamp }
        : { mode: "demo-issued", number: `DEMO-${safe.kind}-2026-PREVIEW`, stamp },
    ),
  );
  let summary: ReturnType<typeof paymentSummary> | null = null;
  if (total) {
    try {
      summary = paymentSummary(total.total, draft.payments);
    } catch {
      summary = null;
    }
  }
  const enteredPayment=connected?.payment?.fullPayment?total?.total||'':connected?.payment?.amount||'';
  const validEnteredPayment=total&&/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(enteredPayment)&&amount(enteredPayment)<=amount(total.total);
  const dueAfterPayment=validEnteredPayment&&total?decimal(amount(total.total)-amount(enteredPayment)):null;
  const enteredPaymentError=enteredPayment&&(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(enteredPayment)||Number(enteredPayment)<=0||total&&Number(enteredPayment)>Number(total.total))?'Enter a positive amount no greater than the order total.':undefined;
  const paymentAmountError = !paymentAmount.trim()
    ? "Enter a payment amount."
    : (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(paymentAmount) || Number(paymentAmount) <= 0)
    ? "Payment amount must be greater than zero, with at most 2 decimal places."
    : paymentAmount && summary && Number(paymentAmount) > Number(summary.balance)
      ? "Payment cannot exceed the remaining balance."
      : "";
  function addLine(description = "", code = "", unit = "pcs", unitPrice = "0") {
    setDraft({
      ...draft,
      items: [
        ...draft.items,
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
  function recordPayment() {
    setPaymentAttempted(true);
    if (paymentAmountError) { setError(paymentAmountError); return; }
    try {
      const payment: PaymentEntry = {
        id: `DEMO-PAY-${crypto.randomUUID()}`,
        amount: paymentAmount,
        method,
        state: "POSTED",
        date: draft.date || demoToday,
        reference: "DEMO · local payment entry",
        demo: true,
      };
      paymentSummary(calculateQuote(draft).total, [...draft.payments, payment]);
      setDraft({ ...draft, payments: [...draft.payments, payment] });
      setPaymentAmount("");
      setPaymentAttempted(false);
      setError("");
      notify(
        "Demonstration payment added locally. No money was collected or transferred.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function save() {
    setAttemptedSave(true);
    if (hasFieldErrors) {
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>(".a-editor-fields [aria-invalid='true'], .a-memo-items-error");
        first?.focus?.();
        first?.scrollIntoView({ block: "center" });
      });
      return;
    }
    setError("");
    if(connected){connected.save();return;}
    try {
      validateMemo(draft);
      setSaved([...saved, structuredClone(draft)]);
      notify(
        "Memo saved as a local demo draft. No sale, invoice issue, inventory movement or payment collection was created.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <div className="a-editor-toolbar">
        <div className="a-status">
          <span />
          {connected
            ? [
                connected.reference || `New ${titles[draft.kind]}`,
                connected.revision ? `Rev ${connected.revision}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "LOCAL DRAFT"}{" "}
          <span className="a-toolbar-note">
            {connected?.linkedLabel ||
              (draft.sourceQuotation
                ? `From ${draft.sourceQuotation}`
                : "Client document with live A4 preview")}
          </span>
        </div>
        <div>
          {connected?.payment&&!connected.persisted&&<Button secondary onClick={()=>document.getElementById('sales-payment')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'})}>
            <Icon name="wallet" /> Payment &amp; due{dueAfterPayment?` · BDT ${money(dueAfterPayment)}`:''}
          </Button>}
          <Button
            secondary
            onClick={() => {
              setAttemptedSave(false);
              if (connected) {
                connected.onNew();
                return;
              }
              if (draft.items.length || draft.client) setSaved([...saved, structuredClone(draft)]);
              setDraft(emptyMemo());
              setPreviewMode("draft");
              setError("");
              notify(
                "New custom memo opened. The previous populated draft is retained in the local draft list.",
              );
            }}
          >
            <Icon name="plus" />
            {connected ? "Reset form" : "New custom memo"}
          </Button>
          <Button disabled={!!connected && (!connected.canSave || connected.busy || stockIssues.length > 0)} onClick={save}>
            {connected ? connected.busy ? "Saving…" : `Save ${titles[draft.kind]}` : "Save local draft"}
          </Button>
        </div>
      </div>
      {attemptedSave && hasFieldErrors && (
        <div className="a-validation a-memo-validation-summary" role="alert">Fix the highlighted fields before saving.</div>
      )}
      {!connected&&<section className="a-conversion-bar">
        <div>
          <Icon name="swap" />
          <span>
            <strong>Start from an approved offer</strong>
            <small>
              Creates an independent editable memo. The quotation stays
              unchanged.
            </small>
          </span>
        </div>
        <select
          name="memoSourceQuotation"
          aria-label="Source quotation"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          {!source&&<option value="">No quotations available</option>}
          {dataset.quotations
            .filter((q) => q.status !== "DRAFT")
            .map((q) => (
              <option key={q.id} value={q.id}>
                {q.id} · {q.draft.client}
              </option>
            ))}
        </select>
        <Button
          secondary
          disabled={!source}
          onClick={() => {
            const q = dataset.quotations.find((q) => q.id === source);
            if (!q) return;
            setDraft(quotationToMemo(q));
            setError("");
            setAttemptedSave(false);
            setPreviewMode("draft");
            notify(
              "Quotation copied into a new memo draft. No sale or payment was recorded.",
            );
          }}
        >
          Create memo from quotation
        </Button>
      </section>}
      {saved.length > 0 && (
        <div className="a-saved-drafts">
          <strong>Local demo drafts</strong>
          {saved.map((d, i) => (
            <button
              key={i}
              onClick={() => {
                setDraft(structuredClone(d));
                setError("");
                setAttemptedSave(false);
              }}
            >
              {titles[d.kind]} · {d.client || "Untitled"} · {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="a-editor-grid">
        <div className="a-editor-fields">
          <section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">CUSTOMER & DOCUMENT</p>
                <h2>{titles[draft.kind]} details</h2>
              </div>
              <Icon name="receipt" />
            </header>
            <div className="a-form-grid">
              <Field label="Document type">
                <select
                  name="memoKind"
                  value={draft.kind}
                  disabled={!!connected?.persisted}
                  onChange={(e) => update("kind", e.target.value)}
                >
                  <option value="MEMO">Sales memo</option>
                  <option value="INVOICE">Invoice</option>
                  {!connected&&<><option value="RECEIPT">Payment receipt</option>
                  <option value="CHALLAN">Delivery challan</option></>}
                </select>
              </Field>
              <Field label="Document date" error={fieldError("date")}>
                <input
                  name="memoDate"
                  type="date"
                  aria-invalid={Boolean(fieldError("date"))}
                  value={draft.date}
                  onChange={(e) => update("date", e.target.value)}
                />
              </Field>
              {!connected&&<Field label="Choose demo customer" wide>
                <select
                  name="memoDemoCustomer"
                  defaultValue=""
                  onChange={(e) => {
                    const c = dataset.customers.find(
                      (c) => c.id === e.target.value,
                    );
                    if (c)
                      setDraft({
                        ...draft,
                        client: c.name,
                        email: c.email,
                        address: c.area + " · Demo area",
                      });
                  }}
                >
                  <option value="">
                    Or enter external client details below
                  </option>
                  {dataset.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>}
              <Field label="Client / company" wide error={fieldError("client")}>
                <input
                  name="memoClient"
                  aria-invalid={Boolean(fieldError("client"))}
                  value={draft.client}
                  maxLength={200}
                  onChange={(e) => update("client", e.target.value)}
                  placeholder="Customer or external company"
                />
              </Field>
              <Field label="Contact person" error={fieldError("attention")}>
                <input
                  name="memoAttention"
                  aria-invalid={Boolean(fieldError("attention"))}
                  maxLength={160}
                  value={draft.attention}
                  onChange={(e) => update("attention", e.target.value)}
                />
              </Field>
              <Field label="Bangladesh mobile number *" error={fieldError("phone", Boolean(draft.phone))}>
                <input
                  name="memoPhone"
                  aria-invalid={Boolean(fieldError("phone", Boolean(draft.phone)))}
                  type="tel"
                  placeholder="01712345678 or +8801712345678"
                  required
                  autoComplete="tel"
                  value={draft.phone || ""}
                  maxLength={40}
                  onChange={(e) => update("phone", e.target.value)}
                />
              </Field>
              <Field label="Client email" wide error={fieldError("email")}>
                <input
                  name="memoEmail"
                  type="email"
                  aria-invalid={Boolean(fieldError("email"))}
                  value={draft.email}
                  onChange={(e) => update("email", e.target.value)}
                />
              </Field>
              <Field label="Client / site address" wide error={fieldError("address")}>
                <textarea
                  name="memoAddress"
                  aria-invalid={Boolean(fieldError("address"))}
                  rows={2}
                  value={draft.address}
                  onChange={(e) => update("address", e.target.value)}
                />
              </Field>
              <Field label="Project / site" wide error={fieldError("project")}>
                <input
                  name="memoProject"
                  aria-invalid={Boolean(fieldError("project"))}
                  value={draft.project}
                  onChange={(e) => update("project", e.target.value)}
                />
              </Field>
            </div>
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
                <Button secondary onClick={() => setShowCatalog(!showCatalog)}>
                  <Icon name={showCatalog ? "minus" : "plus"} />
                  {showCatalog ? "Hide catalog" : `Select product (${catalogEntries.length})`}
                </Button>
              </div>
            </header>
            {showCatalog && (
              <CatalogPicker
                entries={catalogEntries}
                items={draft.items}
                searchInputName="memoCatalogSearch"
                targetLabel={titles[draft.kind].toLowerCase()}
                enforceStock={enforceStock}
                persistedQuantities={connected?.persistedQuantities}
                notify={notify}
                onAdd={(entry) =>
                  addLine(
                    entry.description ? `${entry.name} — ${entry.description}` : entry.name,
                    entry.code,
                    entry.unit,
                    entry.unitPrice || "0",
                  )
                }
              />
            )}
            {stockIssues.length > 0 && (
              <div className="a-validation" role="alert">
                {stockIssues.join(" ")}
              </div>
            )}
            {!draft.items.length && (
              <Empty icon="box" title="No line items added yet">
                Click &ldquo;Add to quote&rdquo; on any product above, or add a custom item below.
              </Empty>
            )}
            {fieldError("items") && <p className="a-memo-items-error" role="alert" tabIndex={-1}>{fieldError("items")}</p>}
            <div className="a-lines">
              {draft.items.map((item, i) => {
                let rowTotal: string | null = null;
                try {
                  rowTotal = money(lineTotal(item));
                } catch {
                  rowTotal = null;
                }
                const stockKey = item.code.trim() ? catalogStockKey(item.code, item.unit) : "";
                const matchedProduct = stockKey ? catalogByStockKey.get(stockKey) : undefined;
                const baseUnits = matchedProduct ? parseStockUnits(matchedProduct.availableStock) : null;
                const maxUnits =
                  enforceStock && baseUnits !== null
                    ? baseUnits + (parseStockUnits(connected?.persistedQuantities?.[stockKey]) ?? BigInt(0))
                    : null;
                const maxLabel = maxUnits !== null ? formatStockUnits(maxUnits) : null;
                const lineOverStock =
                  maxUnits !== null && (draftQtyByKey.get(stockKey) || BigInt(0)) > maxUnits;
                return (
                <div className="a-line" key={item.id}>
                  <header>
                    <span className="a-line-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <strong>{item.code || "Custom line"}</strong>
                    {maxUnits !== null && (
                      <span className={`a-status-label ${lineOverStock || maxUnits <= BigInt(0) ? "status-warn" : "status-good"}`}>
                        {maxUnits <= BigInt(0) ? "Out of stock" : `Max ${maxLabel} ${item.unit}`}
                      </span>
                    )}
                    <span className="a-line-total">
                      {rowTotal ? `BDT ${rowTotal}` : "—"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove memo item ${i + 1}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          items: draft.items.filter((l) => l.id !== item.id),
                        })
                      }
                    >
                      <Icon name="close" />
                    </button>
                  </header>
                  <Field label={`Memo item ${i + 1} description`} wide error={fieldError(`items.${item.id}.description`)}>
                    <textarea
                      name={`memo-item-${i}-description`}
                      aria-invalid={Boolean(fieldError(`items.${item.id}.description`))}
                      rows={2}
                      maxLength={4000}
                      value={item.description}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          items: draft.items.map((l) =>
                            l.id === item.id
                              ? { ...l, description: e.target.value }
                              : l,
                          ),
                        })
                      }
                    />
                  </Field>
                  <div className="a-line-fields">
                    <Field label={`Item ${i + 1} Quantity${maxLabel !== null ? ` (max ${maxLabel})` : ""}`} error={fieldError(`items.${item.id}.quantity`, true) || (lineOverStock ? "Quantity exceeds available stock." : undefined)}>
                      <input
                        name={`memo-item-${i}-quantity`}
                        aria-invalid={Boolean(fieldError(`items.${item.id}.quantity`, true)) || lineOverStock}
                        value={item.quantity}
                        inputMode="decimal"
                        placeholder="1"
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id ? { ...l, quantity: e.target.value } : l,
                            ),
                          })
                        }
                        onBlur={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id
                                ? { ...l, quantity: blurNormalizeDecimal(e.target.value, e.target.value, 4) }
                                : l,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={`Item ${i + 1} Unit`} error={fieldError(`items.${item.id}.unit`)}>
                      <input
                        name={`memo-item-${i}-unit`}
                        aria-invalid={Boolean(fieldError(`items.${item.id}.unit`))}
                        maxLength={20}
                        value={item.unit}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id ? { ...l, unit: e.target.value } : l,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={`Item ${i + 1} Unit price · BDT`} error={fieldError(`items.${item.id}.unitPrice`, true)}>
                      <input
                        name={`memo-item-${i}-unitPrice`}
                        aria-invalid={Boolean(fieldError(`items.${item.id}.unitPrice`, true))}
                        value={item.unitPrice}
                        inputMode="decimal"
                        placeholder="0"
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id ? { ...l, unitPrice: e.target.value } : l,
                            ),
                          })
                        }
                        onBlur={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id
                                ? { ...l, unitPrice: blurNormalizeDecimal(e.target.value, e.target.value, 2) }
                                : l,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={`Item ${i + 1} Code`} error={fieldError(`items.${item.id}.code`)}>
                      <input
                        name={`memo-item-${i}-code`}
                        aria-invalid={Boolean(fieldError(`items.${item.id}.code`))}
                        maxLength={100}
                        value={item.code}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((l) =>
                              l.id === item.id ? { ...l, code: e.target.value } : l,
                            ),
                          })
                        }
                      />
                    </Field>
                  </div>
                </div>
                );
              })}
            </div>
            <div className="a-panel-bottom">
              <Button secondary onClick={() => setShowCatalog(true)}>
                <Icon name="search" /> Browse products &amp; services
              </Button>
              <Button
                secondary
                disabled={draft.items.length >= 200}
                onClick={() => addLine()}
              >
                <Icon name="plus" /> Add custom line
              </Button>
            </div>
          </section>
          <section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">03 / THE DETAILS</p>
                <h2>Order totals</h2>
              </div>
              <span className="a-badge">BDT</span>
            </header>
            <div className="a-form-grid">
              <Field label={`Discount · fixed BDT${total ? ` (max ${money(total.subtotal)})` : ""}`} error={fieldError("discount", true)}>
                <input
                  name="memo-discount"
                  aria-invalid={Boolean(fieldError("discount", true))}
                  inputMode="decimal"
                  placeholder="0"
                  value={draft.discount}
                  onChange={(e) => update("discount", e.target.value)}
                  onBlur={(e) => update("discount", blurNormalizeDecimal(e.target.value, e.target.value, 2))}
                />
              </Field>
              <Field label="Tax percentage (%)" error={fieldError("taxPercent", true)}>
                <input
                  name="memo-taxPercent"
                  aria-invalid={Boolean(fieldError("taxPercent", true))}
                  inputMode="decimal"
                  placeholder="0"
                  value={draft.taxPercent}
                  onChange={(e) => update("taxPercent", e.target.value)}
                  onBlur={(e) => update("taxPercent", blurNormalizeDecimal(e.target.value, e.target.value, 2))}
                />
              </Field>
              <Field label="Service / delivery charges · BDT" error={fieldError("charges", true)}>
                <input
                  name="memo-charges"
                  aria-invalid={Boolean(fieldError("charges", true))}
                  inputMode="decimal"
                  placeholder="0"
                  value={draft.charges}
                  onChange={(e) => update("charges", e.target.value)}
                  onBlur={(e) => update("charges", blurNormalizeDecimal(e.target.value, e.target.value, 2))}
                />
              </Field>
              <Field label="Issuer / prepared by" error={fieldError("issuer")}>
                <input
                  name="memoIssuer"
                  aria-invalid={Boolean(fieldError("issuer"))}
                  maxLength={160}
                  value={draft.issuer}
                  onChange={(e) => update("issuer", e.target.value)}
                />
              </Field>
            </div>
            {total && <QuoteTotalsBreakdown itemCount={draft.items.length} taxPercent={draft.taxPercent} totals={total} />}
          </section>
          {connected?.payment&&!connected.persisted&&<section id="sales-payment" className="a-panel">
            <header className="a-panel-header"><div><h2>Payment received</h2><p className="a-support">Record the amount received now; the balance updates as you type.</p></div><Icon name="wallet" /></header>
            <div className="a-payment-cards">
              <span>Total<strong>BDT {total?money(total.total):'—'}</strong></span>
              <span>Paid now<strong>BDT {validEnteredPayment?money(enteredPayment):'—'}</strong></span>
              <span>Due<strong>BDT {dueAfterPayment?money(dueAfterPayment):'—'}</strong></span>
            </div>
            <div className="a-form-grid">
              <Field label="Amount received" error={enteredPaymentError}><input name="initialPaymentAmount" inputMode="decimal" aria-invalid={Boolean(enteredPaymentError)} value={connected.payment.fullPayment&&total?total.total:connected.payment.amount} disabled={connected.payment.fullPayment} onChange={event=>connected.payment!.change({...connected.payment!,amount:event.target.value,fullPayment:false})} /></Field>
              <Field label="Payment method" error={enteredPayment&&Number(enteredPayment)>0&&!connected.payment.methodId?'Select a method for this payment.':undefined}><select name="initialPaymentMethod" aria-invalid={Boolean(enteredPayment&&Number(enteredPayment)>0&&!connected.payment.methodId)} disabled={connected.payment.methodsLoading||Boolean(connected.payment.methodsError)} value={connected.payment.methodId} onChange={event=>connected.payment!.change({...connected.payment!,methodId:event.target.value})}><option value="">{connected.payment.methodsLoading?'Loading methods…':'Select method'}</option>{connected.payment.methods.filter(method=>method.active).map(method=><option key={method.id} value={method.id}>{method.label}</option>)}</select></Field>
              <label className="a-inline-note"><input name="initialFullPayment" type="checkbox" checked={connected.payment.fullPayment} onChange={event=>connected.payment!.change({...connected.payment!,fullPayment:event.target.checked})} /> Full payment</label>
            </div>
            {connected.payment.methodsError&&<p className="a-validation" role="alert">Payment methods could not load: {connected.payment.methodsError}</p>}
            {!connected.payment.methodsLoading&&!connected.payment.methodsError&&!connected.payment.methods.some(method=>method.active)&&<p className="a-validation" role="alert">No payment method is active. Ask an administrator to enable one.</p>}
            <p className="a-inline-note">Leave the amount empty for an unpaid order. Saving records a manual payment and updates the PDF.</p>
          </section>}
          <section className="a-panel">
            <header className="a-panel-header"><div><h2>Terms &amp; notes</h2><p className="a-support">Optional details printed on this document.</p></div></header>
            <div className="a-form-grid">
              <Field label="Terms & conditions" wide error={fieldError("terms")}>
                <textarea
                  name="memoTerms"
                  aria-invalid={Boolean(fieldError("terms"))}
                  rows={3}
                  maxLength={4000}
                  placeholder="Write standard terms & conditions for quotations, sales memos, and invoices…"
                  value={draft.terms}
                  onChange={(e) => update("terms", e.target.value)}
                />
              </Field>
              <Field label="Payment terms" wide error={fieldError("paymentTerms")}>
                <textarea
                  name="memoPaymentTerms"
                  aria-invalid={Boolean(fieldError("paymentTerms"))}
                  rows={2}
                  maxLength={2000}
                  value={draft.paymentTerms}
                  onChange={(e) => update("paymentTerms", e.target.value)}
                />
              </Field>
              <Field label="Delivery & installation" wide error={fieldError("deliveryTerms")}>
                <textarea
                  name="memoDeliveryTerms"
                  aria-invalid={Boolean(fieldError("deliveryTerms"))}
                  rows={2}
                  maxLength={2000}
                  value={draft.deliveryTerms}
                  onChange={(e) => update("deliveryTerms", e.target.value)}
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
              <Field label="Document notes" wide error={fieldError("notes")}>
                <textarea
                  name="memoNotes"
                  aria-invalid={Boolean(fieldError("notes"))}
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => update("notes", e.target.value)}
                />
              </Field>
            </div>
          </section>
          {!connected&&<section className="a-panel">
            <header className="a-panel-header">
              <div>
                <p className="a-overline">PAYMENT SIMULATION</p>
                <h2>Demo payment records</h2>
              </div>
              <Icon name="wallet" />
            </header>
            {summary && (
              <div className="a-payment-cards">
                <span>
                  Paid<strong>BDT {money(summary.paid)}</strong>
                </span>
                <span>
                  Balance<strong>BDT {money(summary.balance)}</strong>
                </span>
                <span>
                  Status<strong>{summary.status}</strong>
                </span>
              </div>
            )}
            <div className="a-form-grid">
              <Field label="Demo payment amount" error={paymentAttempted || paymentAmount ? paymentAmountError : undefined}>
                <input
                  name="memoDemoPaymentAmount"
                  aria-invalid={Boolean((paymentAttempted || paymentAmount) && paymentAmountError)}
                  inputMode="decimal"
                  value={paymentAmount}
                  onChange={(e) => { setPaymentAmount(e.target.value); setError(""); }}
                />
              </Field>
              <Field label="Demo payment method">
                <select
                  name="memoDemoPaymentMethod"
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as PaymentEntry["method"])
                  }
                >
                  <option value="CASH">Cash record</option>
                  <option value="BANK_TRANSFER">Bank transfer record</option>
                  <option value="MOBILE_FINANCE">Mobile finance record</option>
                </select>
              </Field>
            </div>
            <div className="a-panel-bottom">
              <Button secondary onClick={recordPayment}>
                Add demo payment record
              </Button>
            </div>
            {draft.payments.length > 0 && (
              <ul className="a-record-list">
                {draft.payments.map((p) => (
                  <li key={p.id}>
                    <span>
                      {p.method.replaceAll("_", " ")} · BDT {money(p.amount)} ·
                      DEMO
                    </span>
                    <button
                      className="a-text-button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          payments: draft.payments.filter(
                            (row) => row.id !== p.id,
                          ),
                        })
                      }
                    >
                      Remove local entry
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="a-inline-note">
              Simulation only. No payment collection, sale commitment, receipt
              issue, or stock movement occurs here.
            </p>
          </section>}
          {error && (
            <div className="a-validation" role="alert">
              {error}
            </div>
          )}
          <div className="a-panel-bottom">
            <Button
              secondary
              onClick={() =>
                download(
                  connected?"aia-memo-draft.json":"aia-demo-memo-draft.json",
                  JSON.stringify({ demo: !connected, draft }, null, 2),
                )
              }
            >
              Export local draft
            </Button>
            <Button
              secondary
              onClick={() => {
                if(connected){connected.onNew({...structuredClone(draft),sourceQuotation:null,payments:[],demo:false});return;}
                setSaved([...saved, structuredClone(draft)]);
                setDraft({
                  ...structuredClone(draft),
                  sourceQuotation: null,
                  payments: [],
                });
                notify(
                  "Independent duplicate opened with no payment entries. Original draft retained locally.",
                );
              }}
            >
              Duplicate
            </Button>
          </div>
        </div>
        <div className="a-preview-column">
          {connected?.sideTool}
          {!connected && (
            <div className="a-preview-controls">
              <label>
                Layout{" "}
                <select
                  name="memoPreviewMode"
                  value={previewMode}
                  onChange={(e) => setPreviewMode(e.target.value)}
                >
                  <option value="draft">Draft</option>
                  <option value="demo-issued">Issued layout · DEMO specimen</option>
                </select>
              </label>
            </div>
          )}
          {validation && (
            <div className="a-validation-inline" role="alert">
              {validation}
            </div>
          )}
          {!validation && numericErrors && html && (
            <div className="a-validation-inline" role="status">Preview uses temporary values until the highlighted numbers are corrected.</div>
          )}
          {html ? (
            <DocumentPreview
              presentation={connected ? "draft" : "review"}
              html={html}
              label={`${titles[draft.kind]} preview`}
            />
          ) : (
            <div className="a-validation" role="alert">
              {validation || "Enter valid document details to render preview."}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

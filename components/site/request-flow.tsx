"use client";
import { publicLinePrice } from "@/lib/business/public-pricing";
import type { PublicCatalogPrices, PublicCatalogProduct } from "@/lib/business/public-pricing";
import {usePublished} from "./published-provider";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useCart, validateCart, type CartLine } from "@/lib/cart";

import { dictionaries, href, type Locale } from "@/lib/i18n";
import { phoneHref, storefrontOffice } from "@/lib/storefront-content";
import {
  contactModes,
  requestCopy,
  requestPurposes,
  timeWindows,
} from "@/lib/request-copy";
import {
  dhakaToday,
  validPhone,
  validPreferredDate,
} from "@/lib/request-validation";
import {
  keepDraftForLanguage,
  consumeLanguageDraft,
  clearLanguageDraft,
  subscribeLanguageDraft,
  languageDraftRevision,
  type RequestDraft,
} from "@/lib/request-draft";
import { RequestDocument, type RequestDocumentData } from "./request-document";
import { RequestSuccessToast } from "./request-success-toast";
import { BrandedLoading } from "./branded-loading";

const subscribe = () => () => {};
export function RequestFlow({ locale }: { locale: Locale }) {
  const {services}=usePublished();
  const params = useSearchParams(),
    { items } = useCart();
  const pathname = usePathname();
  const query = params.toString();
  const [requestQuery, setRequestQuery] = useState(query);
  // Activity-cached forms still receive router context updates while hidden.
  // Only this locale's active request route may change the entry/form key;
  // another page's filters must not reset the customer's in-memory draft.
  const active = pathname === href(locale, "request");
  if (active && requestQuery !== query) setRequestQuery(query);
  const requestParams = new URLSearchParams(active ? query : requestQuery);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const languageRevision = useSyncExternalStore(
    subscribeLanguageDraft,
    () => languageDraftRevision(locale),
    () => 0,
  );
  if (!hydrated) return <BrandedLoading compact />;
  const entry = requestParams.get("entry") || "direct";
  const selectedService = services.find(
    (s) => s.slug === requestParams.get("service"),
  );
  const initialProducts =
    entry === "cart"
      ? items
      : entry === "product"
        ? validateCart([
            {
              id: requestParams.get("product"),
              quantity: Number(requestParams.get("quantity") || 1),
            },
          ])
        : [];
  const requested = requestParams.get("type") || "consultation";
  const purpose = Object.hasOwn(requestPurposes, requested)
    ? (requested as keyof typeof requestPurposes)
    : "consultation";
  const entryKey = requestParams.toString();
  return (
    <RequestForm
      key={locale + ":" + entryKey + ":" + languageRevision}
      locale={locale}
      entryKey={entryKey}
      fromCart={entry === "cart"}
      initialProducts={initialProducts}
      initialServices={
        entry === "service" && selectedService ? [selectedService.slug] : []
      }
      initialCustom={entry === "service" && requestParams.get("service") === "others"}
      initialPurpose={purpose}
    />
  );
}
function RequestForm({
  locale,
  entryKey,
  fromCart,
  initialProducts,
  initialServices,
  initialCustom,
  initialPurpose,
}: {
  locale: Locale;
  entryKey: string;
  fromCart: boolean;
  initialProducts: CartLine[];
  initialServices: string[];
  initialCustom: boolean;
  initialPurpose: keyof typeof requestPurposes;
}) {
  const site=usePublished();
  const {products,services,company,connected}=site;
  const office=storefrontOffice(site,locale);
  const officeTel=phoneHref(office.phone);
  const c = requestCopy(locale),
    d = dictionaries[locale];
  const [draftState, setDraft] = useState<RequestDraft>(
    () =>
      consumeLanguageDraft(entryKey, locale) || {
        lines: initialProducts,
        services: initialServices,
        purpose: initialPurpose,
        mode:
          initialPurpose === "office"
            ? "office"
            : initialPurpose === "assessment"
              ? "onsite"
              : initialPurpose === "inquiry"
                ? "contact"
                : "phone",
        date: "",
        time: "flexible",
        alternative: "",
        name: "",
        phone: "",
        email: "",
        address: "",
        notes: "",
        custom: initialCustom,
        customDescription: "",
        position: 0,
      },
  );
  const draft=useMemo(()=>({...draftState,lines:draftState.lines.filter(line=>products.some(p=>p.slug===line.id)),services:draftState.services.filter(id=>services.some(s=>s.slug===id))}),[draftState,products,services]);
  const hasUnavailable=draft.lines.some(line=>products.find(product=>product.slug===line.id)?.availabilityStatus==='out-of-stock');
  const [preferredCommunication,setPreferredCommunication]=useState("phone");
  const [error, setError] = useState(false),
    [downloaded, setDownloaded] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [documentData, setDocumentData] = useState<RequestDocumentData | null>(
    null,
  );
  const form = useRef<HTMLFormElement>(null);
  const [recordedReference, setRecordedReference] = useState("");
  const [successReference, setSuccessReference] = useState("");
  const dismissSuccess = useCallback(() => setSuccessReference(""), []);
  const [submissionNotice, setSubmissionNotice] = useState(false);
  const [result,setResult]=useState(""),[sending,setSending]=useState(false),[consent,setConsent]=useState(false);
  const submissionKey=useRef<string|null>(null);
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);
  useEffect(() => {
    clearLanguageDraft(latest.current);
    const preserve = (event: Event) => {
      const target = (event as CustomEvent<{ locale: Locale }>).detail?.locale;
      if (target === "en" || target === "bn")
        keepDraftForLanguage(entryKey, latest.current, target);
    };
    window.addEventListener("aia:request-language-switch", preserve);
    return () =>
      window.removeEventListener("aia:request-language-switch", preserve);
  }, [entryKey]);
  const needsCustom = draft.custom || draft.purpose === "other";
  const patch = (values: Partial<RequestDraft>) => {
    setDraft((previous) => ({ ...previous, ...values }));
    setError(false);
    setSubmissionNotice(false);
    submissionKey.current=null;setResult("");setRecordedReference("");
    setDownloaded(false);
    setDocumentData(null);
  };
  function validDetails() {
    return (
      !!draft.name.trim() &&
      validPhone(draft.phone) &&
      (!draft.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))
    );
  }
  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    if (!validate()||sending) return;
    if(!connected){setSubmissionNotice(true);return;}
    if(!consent){setResult('Please consent to AIA storing this request for follow-up.');return;}
    setSending(true);setResult('');setSuccessReference('');
    submissionKey.current ||= crypto.randomUUID();
    try {
      const response=await fetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        idempotencyKey:submissionKey.current,kind:draft.lines.length?'MULTI_PRODUCT_QUOTATION':draft.services.length?'SERVICE_BOOKING':draft.purpose==='inquiry'?'ENQUIRY':'CONSULTATION',
        name:draft.name,email:draft.email,phone:draft.phone,address:draft.address,
        requirements:[draft.notes,draft.customDescription,'Purpose: '+draft.purpose,'Meeting: '+draft.mode,'Time: '+draft.time,'Alternative: '+draft.alternative,'Services: '+draft.services.join(', ')].join('\n'),
        preferredCommunication,...(draft.date?{preferredDate:draft.date}:{}),items:draft.lines.map(l=>({slug:l.id,quantity:l.quantity})),serviceSlugs:draft.services,consent:true
      })});
      const data=await response.json();if(!response.ok)throw new Error(data.error==='PRODUCT_OUT_OF_STOCK'?'This product is now out of stock.':data.error==='INSUFFICIENT_STOCK'?'Requested quantity exceeds available stock. Reduce the quantity and retry.':data.error||'Submission failed. Please retry.');
      setRecordedReference(data.reference);
      setSuccessReference(data.reference);
      setResult('Request recorded: ' + data.reference + '. AIA will review it; this does not confirm an appointment.');
    }catch(error){setResult((error as Error).message);}finally{setSending(false);}
  }
  function validate() {
    if(draft.lines.some(line=>products.find(product=>product.slug===line.id)?.availabilityStatus==='out-of-stock')){
      setResult('Remove out-of-stock products before submitting or downloading this request.');return false;
    }
    if (!form.current?.reportValidity() || !finalValid()) {
      setError(true);
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return false;
    }
    setError(false);
    return true;
  }
  function finalValid() {
    return (
      validDetails() &&
      (draft.mode !== "onsite" || !!draft.address.trim()) &&
      (draft.mode === "contact" || validPreferredDate(draft.date)) &&
      (!needsCustom || draft.customDescription.trim().length >= 10)
    );
  }
  function rows() {
    return [
      { label: c.purpose, value: requestPurposes[draft.purpose][locale] },
      { label: c.mode, value: contactModes[draft.mode][locale] },
      ...(draft.mode !== "contact"
        ? [
            { label: c.date, value: draft.date },
            {
              label: c.time,
              value: timeWindows[draft.time][locale] + " · Asia/Dhaka",
            },
            { label: c.alternative, value: draft.alternative || c.notProvided },
          ]
        : []),
      { label: c.name, value: draft.name.trim() },
      { label: c.phone, value: draft.phone.trim() },
      { label: c.email, value: draft.email.trim() || c.notProvided },
      ...(draft.mode === "onsite"
        ? [{ label: c.address, value: draft.address.trim() }]
        : draft.mode === "office"
          ? [
              {
                label: c.office,
                value: storefrontOffice(site, locale).address || c.notProvided,
              },
            ]
          : []),
      ...(needsCustom
        ? [
            {
              label: c.customDescription,
              value: draft.customDescription.trim(),
            },
          ]
        : []),
      { label: c.notes, value: draft.notes.trim() || c.notProvided },
    ];
  }
  function documentSnapshot(publicProducts:PublicCatalogProduct[]=products): RequestDocumentData {
    return {
      locale,
      generatedAt: new Date().toISOString(),
      products: draft.lines.map((line) => ({
        name:
          products.find((p) => p.slug === line.id)!.name[locale] +
          (products.find((p) => p.slug === line.id)!.contentKind === "concept"
            ? " (" + d.illustration + ")"
            : ""),
        quantity: line.quantity,
        price: fromCart ? undefined : publicLinePrice(publicProducts.find(p=>p.slug===line.id)?.publicPrice,line.quantity),
      })),
      services: [
        ...draft.services.map(
          (id) => services.find((s) => s.slug === id)!.name[locale],
        ),
        ...(draft.custom ? [c.others] : []),
      ],
      rows: rows().filter(row => row.value && row.value !== c.notProvided),
      reference: recordedReference || undefined,
      purpose: draft.purpose,
      company: { name: company.name, address: office.address, phone: office.phone, email: office.email, logo: company.logos.header.light },
    };
  }
  async function printPdf() {
    if (printing || !validate()) return;
    setPrinting(true);
    setDocumentData(null);
    try {
      const response=await fetch(fromCart ? '/api/catalog?view=availability' : '/api/catalog',{cache:'no-store'});
      if(!response.ok)throw new Error('Catalog unavailable');
      const latest=await response.json() as PublicCatalogPrices;
      if(!Array.isArray(latest.products))throw new Error('Catalog unavailable');
      if(draft.lines.some(line=>!latest.products.some(product=>product.slug===line.id&&product.availabilityStatus!=='out-of-stock')))throw new Error('Product unavailable');
      setDocumentData(documentSnapshot(latest.products));
    } catch {
      setPrinting(false);
      setResult('Could not verify the latest catalog information. Please retry the PDF download.');
      return;
    }
    // Wait for the portal and letterhead image before opening the print dialog.
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await document.fonts.ready;
    await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>("#aia-print-root img")).map(image => image.decode().catch(() => {})));
    requestAnimationFrame(() => requestAnimationFrame(() => {try { window.print(); } finally {setPrinting(false);} }));
  }
  function downloadText() {
    if (!validate()) return;
    const snapshot = documentSnapshot();
    const body = [
      company.name,
      c.documentTitle,
      c.draft,
      c.generated + ": " + snapshot.generatedAt,
      c.selections,
      ...snapshot.products.map((item) => item.name + " × " + item.quantity),
      ...snapshot.services,
      ...snapshot.rows.map((row) => row.label + ": " + row.value),
      c.scheduleNote,
      c.localOnly,
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", body], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "aia-request-brief-" + locale + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
  }
  const customField = (
    <label>
      {c.customDescription} *
      <textarea
        name="customDescription"
        required
        minLength={10}
        maxLength={2000}
        rows={4}
        value={draft.customDescription}
        aria-invalid={
          (error && draft.customDescription.trim().length < 10) || undefined
        }
        onChange={(e) => patch({ customDescription: e.target.value })}
      />
      <small>
        {("Describe the requirement in at least 10 characters.")}
      </small>
    </label>
  );
  const areas = new Set([
    ...draft.lines.map(
      (line) => products.find((p) => p.slug === line.id)!.category,
    ),
    ...draft.services.flatMap(
      (id) => services.find((s) => s.slug === id)!.areas,
    ),
  ]);
  const optionalProducts = products.toSorted(
    (a, b) => Number(areas.has(b.category)) - Number(areas.has(a.category)),
  );
  const optionalServices = services.toSorted(
    (a, b) =>
      Number(b.areas.some((area) => areas.has(area))) -
      Number(a.areas.some((area) => areas.has(area))),
  );
  return (
    <div className="request-flow">
      {successReference && <RequestSuccessToast reference={successReference} quotation={draft.purpose==='quotation'} onDismiss={dismissSuccess} />}
      {(draft.lines.length!==draftState.lines.length||draft.services.length!==draftState.services.length)&&<p role="status">Unavailable products or services have been removed from this request.</p>}
      <p className="notice" id="request-boundary" hidden={connected}>
        {c.localOnly}
      </p>
      <form ref={form} onSubmit={submitRequest} onInvalid={() => setError(true)} aria-busy={sending}
        aria-describedby={error ? "request-validation" : undefined} className="request-form single-page-request">
        <fieldset className="request-group"><legend>{c.details}</legend><div className="request-field-grid">

            <label>
              {c.name} *
              <input
                name="name"
                autoComplete="name"
                required
                maxLength={120}
                value={draft.name}
                aria-invalid={(error && !draft.name.trim()) || undefined}
                onChange={(e) => patch({ name: e.target.value })}
              />
              {error && !draft.name.trim() && (
                <small className="storefront-career-field-error" role="alert">Please enter your full name.</small>
              )}
            </label>
            <label>
              {c.phone} *
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={30}
                value={draft.phone}
                aria-invalid={(error && !validPhone(draft.phone)) || undefined}
                onChange={(e) => patch({ phone: e.target.value })}
              />
              {error && !validPhone(draft.phone) && (
                <small className="storefront-career-field-error" role="alert">Enter a valid phone number (at least 7 digits).</small>
              )}
            </label>
            <label>
              {c.email}
              <input
                name="email"
                type="email"
                spellCheck={false}
                required={connected&&preferredCommunication==='email'}
                autoComplete="email"
                maxLength={254}
                value={draft.email}
                aria-invalid={(error && !!draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) || undefined}
                onChange={(e) => patch({ email: e.target.value })}
              />
              {error && !!draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email) && (
                <small className="storefront-career-field-error" role="alert">Enter a valid email address.</small>
              )}
            </label>
            <label>
              {c.notes}
              <textarea
                name="notes"
                rows={4}
                maxLength={3000}
                value={draft.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </label>

        </div></fieldset>
        <fieldset className="request-group"><legend>{c.preferences}</legend><div className="request-field-grid">

            <label>
              {c.purpose}
              <select
                className="branded-select"
                name="purpose"
                value={draft.purpose}
                onChange={(e) =>
                  patch({ purpose: e.target.value as RequestDraft["purpose"] })
                }
              >
                {Object.entries(requestPurposes).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label[locale]}
                  </option>
                ))}
              </select>
            </label>
            {needsCustom && customField}
            <label>
              {c.mode}
              <select
                className="branded-select"
                name="mode"
                value={draft.mode}
                onChange={(e) =>
                  patch({ mode: e.target.value as RequestDraft["mode"] })
                }
              >
                {Object.entries(contactModes).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label[locale]}
                  </option>
                ))}
              </select>
            </label>
            {connected && (
              <label>
                {("Preferred follow-up method")}
                <select
                  className="branded-select"
                  name="preferredCommunication"
                  value={preferredCommunication}
                  onChange={(e) => {
                    setPreferredCommunication(e.target.value);
                    submissionKey.current = null;
                  }}
                >
                  <option value="phone">{("Phone")}</option>
                  <option value="email">{("Email")}</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </label>
            )}
            {draft.mode === "office" && (
              <p>{office.address}</p>
            )}
            {draft.mode === "onsite" && (
              <label>
                {c.address} *
                <textarea
                  name="address"
                  autoComplete="street-address"
                  required
                  aria-invalid={(error && !draft.address.trim()) || undefined}
                  maxLength={600}
                  value={draft.address}
                  onChange={(e) => patch({ address: e.target.value })}
                />
                {error && !draft.address.trim() && (
                  <small className="storefront-career-field-error" role="alert">Site address is required for on-site visits.</small>
                )}
              </label>
            )}

        </div></fieldset>
        <fieldset className="request-group"><legend>{c.selections}</legend>

            {!draft.lines.length && !draft.services.length && !draft.custom && (
              <p className="selection-empty">{c.noItems}</p>
            )}
            {!!draft.lines.length && (
              <ul className="request-selected">
                {draft.lines.map((line) => {
                  const updateLineQty = (nextQty: number) =>
                    patch({
                      lines: validateCart(
                        draft.lines.map((item) =>
                          item.id === line.id
                            ? { ...item, quantity: Math.max(1, Math.min(99, Math.trunc(nextQty) || 1)) }
                            : item,
                        ),
                      ),
                    });
                  return (
                  <li key={line.id}>
                    <span className="request-selected-title">
                      {products.find((p) => p.slug === line.id)!.name[locale]}
                    </span>
                    <div className="request-selected-controls">
                      <div className="qty-stepper" role="group" aria-label={c.quantity}>
                        <button
                          type="button"
                          className="qty-step-btn"
                          aria-label={("Decrease quantity")}
                          disabled={line.quantity <= 1}
                          onClick={() => updateLineQty(line.quantity - 1)}
                        >
                          <Icon name="minus" />
                        </button>
                        <input
                          name={"quantity-" + line.id}
                          aria-label={c.quantity}
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="99"
                          required
                          value={line.quantity}
                          onChange={(e) => updateLineQty(Number(e.target.value))}
                        />
                        <button
                          type="button"
                          className="qty-step-btn"
                          aria-label={("Increase quantity")}
                          disabled={line.quantity >= 99}
                          onClick={() => updateLineQty(line.quantity + 1)}
                        >
                          <Icon name="plus" />
                        </button>
                      </div>
                      <button
                        type="button"
                        className="text-link request-remove-btn"
                        onClick={() =>
                          patch({
                            lines: draft.lines.filter(
                              (item) => item.id !== line.id,
                            ),
                          })
                        }
                      >
                        {c.remove}
                      </button>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}
            <details className="selection-disclosure">
              <summary>{c.optionalProducts}</summary>
              <div className="selection-options">
                {optionalProducts.map((product) => (
                  <label key={product.slug}>
                    <input
                      name="optionalProducts"
                      disabled={product.availabilityStatus==='out-of-stock'}
                      type="checkbox"
                      checked={draft.lines.some(
                        (line) => line.id === product.slug,
                      )}
                      onChange={(e) =>
                        patch({
                          lines: e.target.checked
                            ? [
                                ...draft.lines,
                                { id: product.slug, quantity: 1 },
                              ]
                            : draft.lines.filter(
                                (line) => line.id !== product.slug,
                              ),
                        })
                      }
                    />
                    <span>
                      {product.name[locale]}{product.availabilityStatus==='out-of-stock'?' · '+'Out of stock':''}
                      <small>
                        {product.contentKind === "concept"
                          ? d.illustration
                          : ""}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </details>
            <fieldset className="selection-options">
              <legend>{c.optionalServices}</legend>
              {optionalServices.map((service) => (
                <label key={service.slug}>
                  <input
                    name="optionalServices"
                    type="checkbox"
                    checked={draft.services.includes(service.slug)}
                    onChange={(e) =>
                      patch({
                        services: e.target.checked
                          ? [...draft.services, service.slug]
                          : draft.services.filter((id) => id !== service.slug),
                      })
                    }
                  />
                  <span>{service.name[locale]}</span>
                </label>
              ))}
              <label>
                <input
                  name="customService"
                  type="checkbox"
                  checked={draft.custom}
                  onChange={(e) => patch({ custom: e.target.checked })}
                />
                <span>{c.others}</span>
              </label>
            </fieldset>

        </fieldset>
        <fieldset className="request-group"><legend>{c.schedule}</legend>
          {draft.mode === "contact" ? <p>{c.noSchedule}</p> : <>
            <p>{c.scheduleNote}</p>
            <div className="request-field-grid">
              <label>{c.date} *<input name="date" type="date" required min={dhakaToday()} value={draft.date}
                aria-invalid={(error && !validPreferredDate(draft.date)) || undefined} onChange={(e) => patch({date: e.target.value})} /></label>
              <label>{c.time}<select className="branded-select" name="time" value={draft.time} onChange={(e) => patch({time: e.target.value as RequestDraft["time"]})}>
                {Object.entries(timeWindows).map(([id,label]) => <option key={id} value={id}>{label[locale]}</option>)}
              </select></label>
              <label>{c.alternative}<input name="alternative" maxLength={300} value={draft.alternative} onChange={(e) => patch({alternative: e.target.value})} /></label>
            </div>
          </>}
        </fieldset>
        {connected && (
          <label className="request-consent-box">
            <input name="consent" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{("I consent to AIA storing my contact details and request for follow-up.")}</span>
          </label>
        )}
        {hasUnavailable&&<p role="alert" className="request-result-notice">Remove out-of-stock products to continue.</p>}
        {result && <p role="status" className="request-result-notice">{result}</p>}
        <div className="request-download-actions">
          <p id="pdf-instructions" className="request-actions-note">{c.pdfNote}</p>
          <div className="request-actions-row">
            <button
              type="submit"
              disabled={sending||hasUnavailable}
              className="button button-gold"
              aria-describedby="request-boundary"
            >
              {sending ? "Sending request…" : "Submit request"}
            </button>
            <button
              type="button"
              className="button button-outline"
              onClick={printPdf}
              disabled={printing||hasUnavailable}
              aria-describedby="pdf-instructions"
            >
              {printing ? 'Preparing PDF…' : c.printPdf}
            </button>
            <button
              type="button"
              className="text-link"
              onClick={downloadText}
            >
              {c.download}
            </button>
          </div>
          <div className="request-actions-meta">
            {downloaded && <p role="status">{c.downloaded}</p>}
            <p>
              {officeTel ? (
                <a className="text-link" href={officeTel}>
                  {office.phone}
                </a>
              ) : null}
              {officeTel && office.email ? " · " : null}
              {office.email ? (
                <a className="text-link" href={"mailto:" + office.email}>
                  {office.email}
                </a>
              ) : null}
            </p>
            <Link className="text-link" href={href(locale, "info/privacy")}>
              {c.privacy}
            </Link>
          </div>
        </div>
        {submissionNotice && <p role="alert" className="notice" data-submission-unavailable>
          {("Online submission is not connected yet. Your request has not been sent. Save the PDF and contact AIA directly.")}
        </p>}
        {error && <p id="request-validation" role="alert" className="form-error">{c.validation}</p>}
      </form>
      {documentData && <RequestDocument data={documentData} />}
    </div>
  );
}

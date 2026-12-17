"use client";
import { publicLinePrice } from "@/lib/business/public-pricing";
import type { PublicCatalogProduct } from "@/lib/business/public-pricing";
import { fetchPublicCatalog } from "@/lib/public-catalog-client";
import { formatPublicPrice, maxOrderQuantity } from "@/lib/business/policy";
import { flattenCategories } from "@/lib/category-tree";
import { usePublished } from "./published-provider";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "@/components/ui/image";
import { Icon } from "@/components/ui/icon";
import { clearCart, useCart, validateCart, type CartLine } from "@/lib/cart";
import { authClient } from "@/lib/auth-client";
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
import { SolutionArt } from "./solution-art";

const subscribe = () => () => {};

const communicationLabels: Record<string, string> = {
  phone: "Phone",
  email: "Email",
  whatsapp: "WhatsApp",
};

export function RequestFlow({ locale }: { locale: Locale }) {
  const { services } = usePublished();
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
  const [formRevision, setFormRevision] = useState(0);
  const [wasActive, setWasActive] = useState(active);
  const [submitted, setSubmitted] = useState(false);
  const cartSignature = items.map((item) => `${item.id}:${item.quantity}`).join(",");
  const [activeCartSignature, setActiveCartSignature] = useState(cartSignature);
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

  if (wasActive !== active) {
    setWasActive(active);
    if ((!active && submitted) || (active && (submitted || (entry === "cart" && activeCartSignature !== cartSignature)))) {
      setSubmitted(false);
      setFormRevision((revision) => revision + 1);
    }
    setActiveCartSignature(cartSignature);
  } else if (active && activeCartSignature !== cartSignature) {
    setActiveCartSignature(cartSignature);
  }

  return (
    <RequestForm
      key={`${locale}:${entryKey}:${languageRevision}:${formRevision}`}
      locale={locale}
      entry={entry}
      entryKey={entryKey}
      cartItems={items}
      initialProducts={initialProducts}
      initialServices={
        entry === "service" && selectedService ? [selectedService.slug] : []
      }
      initialCustom={entry === "service" && requestParams.get("service") === "others"}
      initialPurpose={purpose}
      onSubmitted={() => setSubmitted(true)}
      onReset={() => {
        setSubmitted(false);
        setFormRevision((revision) => revision + 1);
      }}
    />
  );
}

function RequestForm({
  locale,
  entry,
  entryKey,
  cartItems,
  initialProducts,
  initialServices,
  initialCustom,
  initialPurpose,
  onSubmitted,
  onReset,
}: {
  locale: Locale;
  entry: string;
  entryKey: string;
  cartItems: CartLine[];
  initialProducts: CartLine[];
  initialServices: string[];
  initialCustom: boolean;
  initialPurpose: keyof typeof requestPurposes;
  onSubmitted: () => void;
  onReset: () => void;
}) {
  const router = useRouter();
  const site = usePublished();
  const { products, categories, services, company, connected } = site;
  const { data: sessionData } = authClient.useSession();
  const sessionUserId = sessionData?.user?.id || "";
  const office = storefrontOffice(site, locale);
  const officeTel = phoneHref(office.phone);
  const c = requestCopy(locale),
    d = dictionaries[locale];
  const uid = useId();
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
  const draft = useMemo(
    () => ({
      ...draftState,
      lines: draftState.lines.filter((line) =>
        products.some((p) => p.slug === line.id),
      ),
      services: draftState.services.filter((id) =>
        services.some((s) => s.slug === id),
      ),
    }),
    [draftState, products, services],
  );
  const categoryNames = useMemo(
    () => new Map(flattenCategories(categories).map((cat) => [cat.id, cat.name[locale]])),
    [categories, locale],
  );
  const hasUnavailable = draft.lines.some((line) => {
    const product = products.find((p) => p.slug === line.id);
    return (
      !product ||
      product.availabilityStatus === "out-of-stock" ||
      maxOrderQuantity(product.availabilityStatus, product.availableStock) <= 0
    );
  });
  const hasExcessStock = draft.lines.some((line) => {
    const product = products.find((p) => p.slug === line.id);
    if (!product) return false;
    const maxQty = maxOrderQuantity(product.availabilityStatus, product.availableStock);
    return maxQty > 0 && line.quantity > maxQty;
  });
  const [preferredCommunication, setPreferredCommunication] = useState("phone");
  const [error, setError] = useState(false),
    [downloaded, setDownloaded] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [documentData, setDocumentData] = useState<RequestDocumentData | null>(
    null,
  );
  const form = useRef<HTMLFormElement>(null);
  const [recordedReference, setRecordedReference] = useState("");
  const [successReference, setSuccessReference] = useState("");
  const [submissionNotice, setSubmissionNotice] = useState(false);
  const [result, setResult] = useState(""),
    [sending, setSending] = useState(false),
    [consent, setConsent] = useState(false);
  const submissionKey = useRef<string | null>(null);
  const latest = useRef(draft);
  const redirectTarget =
    entry === "service"
      ? href(locale, "services")
      : entry === "cart" || entry === "product" || draft.lines.length > 0
        ? href(locale, "products")
        : href(locale);
  const dismissSuccess = useCallback(() => {
    setSuccessReference("");
    clearLanguageDraft(latest.current);
    onReset();
    router.replace(redirectTarget);
  }, [onReset, redirectTarget, router]);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);
  useEffect(() => {
    if (!connected || !sessionUserId) return;
    const controller = new AbortController();
    fetch("/api/requests", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as {
          profile?: { name?: string; email?: string; phone?: string; address?: string } | null;
        };
        return data.profile ?? null;
      })
      .then((profile) => {
        if (!profile) return;
        setDraft((previous) => ({
          ...previous,
          name: previous.name.trim() ? previous.name : profile.name || previous.name,
          phone: previous.phone.trim() ? previous.phone : profile.phone || previous.phone,
          email: previous.email.trim() ? previous.email : profile.email || previous.email,
          address: previous.address.trim() ? previous.address : profile.address || previous.address,
        }));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [connected, sessionUserId]);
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
  const emailRequired = connected && preferredCommunication === "email";
  const emailFormatBad =
    !!draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim());
  const emailInvalid = (emailRequired && !draft.email.trim()) || emailFormatBad;
  const dateInvalid = draft.mode !== "contact" && !validPreferredDate(draft.date);

  const patch = (values: Partial<RequestDraft>) => {
    setDraft((previous) => ({ ...previous, ...values }));
    setError(false);
    setSubmissionNotice(false);
    submissionKey.current = null;
    setResult("");
    setRecordedReference("");
    setDownloaded(false);
    setDocumentData(null);
  };

  function validDetails() {
    return !!draft.name.trim() && validPhone(draft.phone) && !emailInvalid;
  }

  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    if (!validate() || sending) return;
    if (!connected) {
      setSubmissionNotice(true);
      return;
    }
    if (!consent) {
      setResult("Please consent to AIA storing this request for follow-up.");
      return;
    }
    setSending(true);
    setResult("");
    setSuccessReference("");
    submissionKey.current ||= crypto.randomUUID();
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: submissionKey.current,
          kind: draft.lines.length
            ? "MULTI_PRODUCT_QUOTATION"
            : draft.services.length
              ? "SERVICE_BOOKING"
              : draft.purpose === "inquiry"
                ? "ENQUIRY"
                : "CONSULTATION",
          name: draft.name,
          email: draft.email,
          phone: draft.phone,
          address: draft.address,
          requirements: [
            draft.notes,
            draft.customDescription,
            "Purpose: " + draft.purpose,
            "Meeting: " + draft.mode,
            "Time: " + draft.time,
            "Alternative: " + draft.alternative,
            "Services: " + draft.services.join(", "),
          ].join("\n"),
          preferredCommunication,
          ...(draft.date ? { preferredDate: draft.date } : {}),
          items: draft.lines.map((l) => ({ slug: l.id, quantity: l.quantity })),
          serviceSlugs: draft.services,
          consent: true,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error === "PRODUCT_OUT_OF_STOCK"
            ? "This product is now out of stock."
            : data.error === "INSUFFICIENT_STOCK"
              ? "Requested quantity exceeds available stock. Reduce the quantity and retry."
              : data.error || "Submission failed. Please retry.",
        );
      onSubmitted();
      setRecordedReference(data.reference);
      setSuccessReference(data.reference);
      if (
        entry === "cart" ||
        (cartItems.length > 0 &&
          draft.lines.length > 0 &&
          cartItems.every((cartLine) => draft.lines.some((line) => line.id === cartLine.id)))
      ) {
        clearCart();
      }
      setResult(
        "Request recorded: " +
          data.reference +
          ". AIA will review it; this does not confirm an appointment.",
      );
    } catch (err) {
      setResult((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  function validate() {
    if (hasUnavailable) {
      setResult(
        "Remove out-of-stock products before submitting or downloading this request.",
      );
      return false;
    }
    if (hasExcessStock) {
      setResult(
        "Reduce quantities that exceed available stock before submitting or downloading this request.",
      );
      return false;
    }
    if (!form.current?.reportValidity() || !finalValid()) {
      setError(true);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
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

  function documentSnapshot(
    publicProducts: PublicCatalogProduct[] = products,
  ): RequestDocumentData {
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
        price: publicLinePrice(
          publicProducts.find((p) => p.slug === line.id)?.publicPrice,
          line.quantity,
        ),
      })),
      services: [
        ...draft.services.map(
          (id) => services.find((s) => s.slug === id)!.name[locale],
        ),
        ...(draft.custom ? [c.others] : []),
      ],
      rows: rows().filter((row) => row.value && row.value !== c.notProvided),
      reference: recordedReference || successReference || undefined,
      purpose: draft.purpose,
      company: {
        name: company.name,
        address: office.address,
        phone: office.phone,
        email: office.email,
        logo: company.logos.header.light,
      },
    };
  }

  async function printPdf() {
    if (printing || (!recordedReference && !validate())) return;
    setPrinting(true);
    setDocumentData(null);
    try {
      const latestCatalog = await fetchPublicCatalog({ force: true });
      if (!Array.isArray(latestCatalog.products))
        throw new Error("Catalog unavailable");
      if (
        !recordedReference &&
        draft.lines.some((line) => {
          const match = latestCatalog.products.find(
            (product) => product.slug === line.id,
          );
          if (!match) return true;
          const maxQty = maxOrderQuantity(match.availabilityStatus, match.availableStock);
          return maxQty < line.quantity;
        })
      )
        throw new Error("STOCK_UNAVAILABLE");
      setDocumentData(documentSnapshot(latestCatalog.products));
    } catch (err) {
      if (recordedReference) {
        setDocumentData(documentSnapshot(products));
      } else {
        setPrinting(false);
        setResult(
          err instanceof Error && err.message === "STOCK_UNAVAILABLE"
            ? "One or more selected products are out of stock or exceed available quantity. Update your selection and retry."
            : "Could not verify the latest public prices. Please retry the PDF download.",
        );
        return;
      }
    }
    // Wait for the portal and letterhead image before opening the print dialog.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    await document.fonts.ready;
    await Promise.all(
      Array.from(
        document.querySelectorAll<HTMLImageElement>("#aia-print-root img"),
      ).map((image) => image.decode().catch(() => {})),
    );
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        try {
          window.print();
        } finally {
          setPrinting(false);
        }
      }),
    );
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

  const selectedProductRows = draft.lines.map((line) => ({
    line,
    product: products.find((p) => p.slug === line.id)!,
  }));
  const selectedServiceNames = [
    ...draft.services.map(
      (id) => services.find((s) => s.slug === id)!.name[locale],
    ),
    ...(draft.custom ? [c.others] : []),
  ];
  const totalUnits = draft.lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="request-flow">
      {successReference && (
        <RequestSuccessToast
          reference={successReference}
          quotation={draft.purpose === "quotation"}
          printing={printing}
          onPrintPdf={printPdf}
          onDismiss={dismissSuccess}
        />
      )}
      {(draft.lines.length !== draftState.lines.length ||
        draft.services.length !== draftState.services.length) && (
        <p role="status" className="request-result-notice" data-tone="info">
          Unavailable products or services have been removed from this request.
        </p>
      )}
      <p className="notice" id="request-boundary" hidden={connected}>
        {c.localOnly}
      </p>

      <div className="request-layout">
        <form
          ref={form}
          onSubmit={submitRequest}
          onInvalid={() => setError(true)}
          aria-busy={sending}
          aria-describedby={error ? "request-validation" : undefined}
          className="request-form single-page-request"
        >
          <fieldset className="request-group">
            <legend>
              <span className="request-step-badge" aria-hidden="true">1</span>
              <span>{c.selections}</span>
            </legend>

            {!selectedProductRows.length && !draft.services.length && !draft.custom && (
              <p className="selection-empty">{c.noItems}</p>
            )}

            {!!selectedProductRows.length && (
              <ul className="request-selected">
                {selectedProductRows.map(({ line, product }) => {
                  const availability = product.availabilityStatus || "in-stock";
                  const maxQty = maxOrderQuantity(product.availabilityStatus, product.availableStock);
                  const overStock = maxQty > 0 && line.quantity > maxQty;
                  const categoryLabel = categoryNames.get(product.category);
                  const productUrl = `${href(locale, "products")}?product=${encodeURIComponent(line.id)}`;
                  const linePrice = publicLinePrice(product.publicPrice, line.quantity);
                  const updateLineQty = (nextQty: number) =>
                    patch({
                      lines: validateCart(
                        draft.lines.map((item) =>
                          item.id === line.id
                            ? {
                                ...item,
                                quantity: Math.max(
                                  1,
                                  Math.min(Math.max(1, maxQty), Math.trunc(nextQty) || 1),
                                ),
                              }
                            : item,
                        ),
                      ),
                    });
                  return (
                    <li key={line.id} className="request-selected-item">
                      <Link
                        href={productUrl}
                        className="request-selected-thumb"
                        aria-label={product.name[locale]}
                      >
                        {product.images[0] ? (
                          <Image
                            src={product.images[0].src}
                            alt={product.images[0].alt[locale] || product.name[locale]}
                            fill
                            sizes="64px"
                          />
                        ) : (
                          <SolutionArt shape={product.illustration} />
                        )}
                      </Link>

                      <div className="request-selected-body">
                        <div className="request-selected-meta">
                          {product.brand && (
                            <span className="card-brand">{product.brand}</span>
                          )}
                          {categoryLabel && (
                            <span className="request-selected-category">
                              {categoryLabel}
                            </span>
                          )}
                          <span
                            className="availability-badge"
                            data-status={availability}
                          >
                            {availability === "out-of-stock"
                              ? "Out of stock"
                              : availability === "pre-order"
                                ? "Pre Order"
                                : typeof product.availableStock === "number"
                                  ? `In Stock (${product.availableStock})`
                                  : "In Stock"}
                          </span>
                        </div>
                        <Link
                          href={productUrl}
                          className="request-selected-title"
                        >
                          {product.name[locale]}
                        </Link>
                        {overStock && (
                          <p className="request-selected-price" role="alert">
                            Only {maxQty} available in stock. Reduce quantity to continue.
                          </p>
                        )}
                        {product.publicPrice && (
                          <p className="request-selected-price">
                            {formatPublicPrice(
                              product.publicPrice.amount,
                              product.publicPrice.currency,
                            )}{" "}
                            each
                            {linePrice && line.quantity > 1
                              ? ` · Line total: ${formatPublicPrice(linePrice.lineTotal, product.publicPrice.currency)}`
                              : ""}
                          </p>
                        )}
                      </div>

                      <div className="request-selected-controls">
                        <div
                          className="qty-stepper"
                          role="group"
                          aria-label={c.quantity}
                        >
                          <button
                            type="button"
                            className="qty-step-btn"
                            aria-label="Decrease quantity"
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
                            max={maxQty || 1}
                            disabled={maxQty <= 0}
                            required
                            value={line.quantity}
                            onChange={(e) =>
                              updateLineQty(Number(e.target.value))
                            }
                          />
                          <button
                            type="button"
                            className="qty-step-btn"
                            aria-label="Increase quantity"
                            disabled={maxQty <= 0 || line.quantity >= maxQty}
                            onClick={() => updateLineQty(line.quantity + 1)}
                          >
                            <Icon name="plus" />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="request-remove-btn"
                          onClick={() =>
                            patch({
                              lines: draft.lines.filter(
                                (item) => item.id !== line.id,
                              ),
                            })
                          }
                        >
                          <Icon name="close" aria-hidden="true" />
                          <span>{c.remove}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <details className="selection-disclosure">
              <summary>
                <span>{c.optionalProducts}</span>
                <span className="selection-disclosure-count">
                  {optionalProducts.length} available
                </span>
              </summary>
              <div className="selection-options selection-options-scroll">
                {optionalProducts.map((product) => {
                  const optUnavailable =
                    product.availabilityStatus === "out-of-stock" ||
                    maxOrderQuantity(product.availabilityStatus, product.availableStock) <= 0;
                  return (
                  <label key={product.slug} className="selection-option-tile">
                    <input
                      name="optionalProducts"
                      disabled={optUnavailable}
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
                      {product.name[locale]}
                      {optUnavailable
                        ? " · Out of stock"
                        : ""}
                      {product.contentKind === "concept" && (
                        <small>{d.illustration}</small>
                      )}
                    </span>
                  </label>
                  );
                })}
              </div>
            </details>

            <fieldset className="selection-options request-services-fieldset">
              <legend>{c.optionalServices}</legend>
              <div className="selection-options-grid">
                {optionalServices.map((service) => (
                  <label key={service.slug} className="selection-option-tile">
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
                <label className="selection-option-tile">
                  <input
                    name="customService"
                    type="checkbox"
                    checked={draft.custom}
                    onChange={(e) => patch({ custom: e.target.checked })}
                  />
                  <span>{c.others}</span>
                </label>
              </div>
            </fieldset>
          </fieldset>

          <fieldset className="request-group">
            <legend>
              <span className="request-step-badge" aria-hidden="true">2</span>
              <span>{c.details}</span>
            </legend>
            <div className="request-field-grid">
              <label>
                <span>
                  {c.name} <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  name="name"
                  autoComplete="name"
                  enterKeyHint="next"
                  placeholder="Your full name"
                  required
                  maxLength={120}
                  value={draft.name}
                  aria-invalid={(error && !draft.name.trim()) || undefined}
                  aria-describedby={
                    error && !draft.name.trim() ? `${uid}-name-err` : undefined
                  }
                  onChange={(e) => patch({ name: e.target.value })}
                />
                {error && !draft.name.trim() && (
                  <small
                    id={`${uid}-name-err`}
                    className="storefront-career-field-error"
                    role="alert"
                  >
                    Please enter your full name.
                  </small>
                )}
              </label>

              <label>
                <span>
                  {c.phone} <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  placeholder="+880 1XXX-XXXXXX"
                  required
                  maxLength={30}
                  value={draft.phone}
                  aria-invalid={(error && !validPhone(draft.phone)) || undefined}
                  aria-describedby={
                    error && !validPhone(draft.phone)
                      ? `${uid}-phone-err`
                      : undefined
                  }
                  onChange={(e) => patch({ phone: e.target.value })}
                />
                {error && !validPhone(draft.phone) && (
                  <small
                    id={`${uid}-phone-err`}
                    className="storefront-career-field-error"
                    role="alert"
                  >
                    Enter a valid phone number (at least 7 digits).
                  </small>
                )}
              </label>

              <label className={!connected ? "request-field-full" : undefined}>
                <span>
                  {emailRequired ? (
                    <>
                      Email <span className="field-req" aria-hidden="true">*</span>
                    </>
                  ) : (
                    c.email
                  )}
                </span>
                <input
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="name@example.com"
                  required={emailRequired}
                  maxLength={254}
                  value={draft.email}
                  aria-invalid={(error && emailInvalid) || undefined}
                  aria-describedby={
                    error && emailInvalid ? `${uid}-email-err` : undefined
                  }
                  onChange={(e) => patch({ email: e.target.value })}
                />
                {error && emailInvalid && (
                  <small
                    id={`${uid}-email-err`}
                    className="storefront-career-field-error"
                    role="alert"
                  >
                    {emailRequired && !draft.email.trim()
                      ? "Email is required when Email is your follow-up method."
                      : "Enter a valid email address."}
                  </small>
                )}
              </label>

              {connected && (
                <label>
                  <span>Preferred follow-up method</span>
                  <select
                    className="branded-select"
                    name="preferredCommunication"
                    value={preferredCommunication}
                    onChange={(e) => {
                      setPreferredCommunication(e.target.value);
                      setError(false);
                      setResult("");
                      submissionKey.current = null;
                    }}
                  >
                    <option value="phone">Phone</option>
                    <option value="email">Email</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </label>
              )}

              <label className="request-field-full">
                <span>{c.notes}</span>
                <textarea
                  name="notes"
                  rows={3}
                  maxLength={3000}
                  placeholder="Share space details, installation needs, or questions for our team..."
                  value={draft.notes}
                  onChange={(e) => patch({ notes: e.target.value })}
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="request-group">
            <legend>
              <span className="request-step-badge" aria-hidden="true">3</span>
              <span>Contact, visit &amp; schedule</span>
            </legend>

            <div className="request-field-grid">
              <label>
                <span>{c.purpose}</span>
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

              <label>
                <span>{c.mode}</span>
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

              {needsCustom && (
                <label className="request-field-full">
                  <span>
                    {c.customDescription}{" "}
                    <span className="field-req" aria-hidden="true">*</span>
                  </span>
                  <textarea
                    name="customDescription"
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={3}
                    placeholder="Briefly describe your custom product, lighting, or security requirement..."
                    value={draft.customDescription}
                    aria-invalid={
                      (error && draft.customDescription.trim().length < 10) ||
                      undefined
                    }
                    aria-describedby={`${uid}-custom-hint`}
                    onChange={(e) =>
                      patch({ customDescription: e.target.value })
                    }
                  />
                  <small
                    id={`${uid}-custom-hint`}
                    className={
                      error && draft.customDescription.trim().length < 10
                        ? "storefront-career-field-error"
                        : "request-field-hint"
                    }
                    role={
                      error && draft.customDescription.trim().length < 10
                        ? "alert"
                        : undefined
                    }
                  >
                    Describe the requirement in at least 10 characters.
                  </small>
                </label>
              )}

              {draft.mode === "office" && office.address && (
                <div className="request-office-callout request-field-full">
                  <Icon name="pin" aria-hidden="true" />
                  <div>
                    <strong>{c.office}</strong>
                    <p>{office.address}</p>
                  </div>
                </div>
              )}

              {draft.mode === "onsite" && (
                <label className="request-field-full">
                  <span>
                    {c.address}{" "}
                    <span className="field-req" aria-hidden="true">*</span>
                  </span>
                  <textarea
                    name="address"
                    autoComplete="street-address"
                    rows={3}
                    placeholder="House / road, area, and city for the site visit"
                    required
                    aria-invalid={(error && !draft.address.trim()) || undefined}
                    aria-describedby={
                      error && !draft.address.trim()
                        ? `${uid}-addr-err`
                        : undefined
                    }
                    maxLength={600}
                    value={draft.address}
                    onChange={(e) => patch({ address: e.target.value })}
                  />
                  {error && !draft.address.trim() && (
                    <small
                      id={`${uid}-addr-err`}
                      className="storefront-career-field-error"
                      role="alert"
                    >
                      Site address is required for on-site visits.
                    </small>
                  )}
                </label>
              )}

              <div className="request-schedule-block request-field-full">
                {draft.mode === "contact" ? (
                  <p className="request-schedule-note">
                    <Icon name="clock" aria-hidden="true" />
                    <span>{c.noSchedule}</span>
                  </p>
                ) : (
                  <>
                    <p className="request-schedule-note">
                      <Icon name="clock" aria-hidden="true" />
                      <span>{c.scheduleNote}</span>
                    </p>
                    <div className="request-field-grid">
                      <label>
                        <span>
                          {c.date}{" "}
                          <span className="field-req" aria-hidden="true">*</span>
                        </span>
                        <input
                          name="date"
                          type="date"
                          required
                          min={dhakaToday()}
                          value={draft.date}
                          aria-invalid={(error && dateInvalid) || undefined}
                          aria-describedby={
                            error && dateInvalid ? `${uid}-date-err` : undefined
                          }
                          onChange={(e) => patch({ date: e.target.value })}
                        />
                        {error && dateInvalid && (
                          <small
                            id={`${uid}-date-err`}
                            className="storefront-career-field-error"
                            role="alert"
                          >
                            Please choose today or a future date.
                          </small>
                        )}
                      </label>

                      <label>
                        <span>{c.time}</span>
                        <select
                          className="branded-select"
                          name="time"
                          value={draft.time}
                          onChange={(e) =>
                            patch({
                              time: e.target.value as RequestDraft["time"],
                            })
                          }
                        >
                          {Object.entries(timeWindows).map(([id, label]) => (
                            <option key={id} value={id}>
                              {label[locale]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="request-field-full">
                        <span>{c.alternative}</span>
                        <input
                          name="alternative"
                          maxLength={300}
                          placeholder="e.g. Weekdays after 4 PM or Saturday morning"
                          value={draft.alternative}
                          onChange={(e) =>
                            patch({ alternative: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>
            </div>
          </fieldset>

          <div className="request-submit-card">
            {connected && (
              <label className="request-consent-box">
                <input
                  name="consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked && result.includes("consent")) {
                      setResult("");
                    }
                  }}
                />
                <span>
                  I consent to AIA storing my contact details and request for
                  follow-up.
                </span>
              </label>
            )}

            {(hasUnavailable || hasExcessStock) && (
              <p
                role="alert"
                className="request-result-notice"
                data-tone="error"
              >
                {hasUnavailable
                  ? "Remove out-of-stock products to continue."
                  : "Reduce quantities that exceed available stock to continue."}
              </p>
            )}
            {result && (
              <p
                role={recordedReference ? "status" : "alert"}
                className="request-result-notice"
                data-tone={recordedReference ? "success" : "error"}
              >
                {result}
              </p>
            )}
            {submissionNotice && (
              <p role="alert" className="notice" data-submission-unavailable>
                Online submission is not connected yet. Your request has not
                been sent. Save the PDF and contact AIA directly.
              </p>
            )}
            {error && (
              <p id="request-validation" role="alert" className="form-error">
                {c.validation}
              </p>
            )}

            <div className="request-download-actions">
              <div className="request-actions-row">
                <button
                  type="submit"
                  disabled={sending || hasUnavailable || hasExcessStock || Boolean(recordedReference)}
                  className="button button-gold"
                  aria-describedby={connected ? undefined : "request-boundary"}
                >
                  {sending ? "Sending request…" : recordedReference ? "Request submitted" : "Submit request"}
                </button>
                {(Boolean(recordedReference) || !connected) && (
                  <>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={printPdf}
                      disabled={printing || hasUnavailable || hasExcessStock}
                      aria-describedby="pdf-instructions"
                    >
                      {printing ? "Preparing PDF…" : c.printPdf}
                    </button>
                    <button
                      type="button"
                      className="text-link request-brief-link"
                      onClick={downloadText}
                    >
                      {c.download}
                    </button>
                  </>
                )}
              </div>
              {(Boolean(recordedReference) || !connected) && (
                <p id="pdf-instructions" className="request-actions-note">
                  {c.pdfNote}
                </p>
              )}
              {downloaded && (
                <p role="status" className="request-actions-note">
                  {c.downloaded}
                </p>
              )}
            </div>
          </div>
        </form>

        <aside
          className="request-summary-card"
          aria-label="Request summary and direct support"
        >
          <div className="request-summary-head">
            <h2>Request summary</h2>
            <span className="request-summary-pill">
              {requestPurposes[draft.purpose][locale]}
            </span>
          </div>

          <div className="request-summary-section">
            <h3>Selected items</h3>
            {selectedProductRows.length > 0 ? (
              <ul className="request-summary-items">
                {selectedProductRows.map(({ line, product }) => {
                  const linePrice = publicLinePrice(
                    product.publicPrice,
                    line.quantity,
                  );
                  return (
                    <li key={line.id}>
                      <div>
                        <strong>{product.name[locale]}</strong>
                        {linePrice && product.publicPrice ? (
                          <small>
                            {formatPublicPrice(
                              linePrice.lineTotal,
                              product.publicPrice.currency,
                            )}
                          </small>
                        ) : (
                          <small>Price confirmed on quotation</small>
                        )}
                      </div>
                      <span className="request-summary-qty">
                        × {line.quantity}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="request-summary-empty">
                No products selected yet. Add products on the left or submit a
                general consultation.
              </p>
            )}

            {selectedServiceNames.length > 0 && (
              <div className="request-summary-services">
                <span className="request-summary-sublabel">Services</span>
                <ul>
                  {selectedServiceNames.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <dl className="request-summary-rows">
            {selectedProductRows.length > 0 && (
              <div>
                <dt>Total units</dt>
                <dd>{totalUnits}</dd>
              </div>
            )}
            <div>
              <dt>Meeting</dt>
              <dd>{contactModes[draft.mode][locale]}</dd>
            </div>
            {connected && (
              <div>
                <dt>Follow-up</dt>
                <dd>
                  {communicationLabels[preferredCommunication] ||
                    preferredCommunication}
                </dd>
              </div>
            )}
            <div>
              <dt>Schedule</dt>
              <dd>
                {draft.mode === "contact"
                  ? "No appointment"
                  : draft.date
                    ? `${draft.date} · ${timeWindows[draft.time][locale].split(" · ")[0]}`
                    : "Choose a date"}
              </dd>
            </div>
          </dl>

          <div className="request-help-box">
            <h3>Direct support</h3>
            <ul className="request-help-links">
              {officeTel && (
                <li>
                  <Icon name="phone" aria-hidden="true" />
                  <a className="text-link" href={officeTel}>
                    {office.phone}
                  </a>
                </li>
              )}
              {office.email && (
                <li>
                  <Icon name="mail" aria-hidden="true" />
                  <a className="text-link" href={"mailto:" + office.email}>
                    {office.email}
                  </a>
                </li>
              )}
              {office.address && (
                <li>
                  <Icon name="pin" aria-hidden="true" />
                  <span>{office.address}</span>
                </li>
              )}
            </ul>
            <Link
              className="text-link request-privacy-link"
              href={href(locale, "info/privacy")}
            >
              {c.privacy}
            </Link>
          </div>
        </aside>
      </div>

      {documentData && <RequestDocument data={documentData} />}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {activityPage} from '@/lib/business/customer-activity';
import {parseRequestRequirements} from '@/lib/business/request-inbox';
import {parseContactRequirements} from '@/lib/business/contact-inquiry';
import {requestPurposes,contactModes,timeWindows} from '@/lib/request-copy';
import Link from "next/link";
import {BrandedLoading} from '@/components/site/branded-loading';
import { Icon } from "@/components/ui/icon";
import { money } from "@/lib/business/finance";

export type CustomerOrderItem = {
  id: string;
  code: string | null;
  description: string;
  unit: string;
  quantity: string;
  deliveredQuantity: string;
  unitPrice: string;
  lineTotal: string;
};

export type CustomerOrderHistory = {
  id: string;
  reference: string;
  state: string;
  fulfilmentStatus: string;
  saleDate: string;
  currency: string;
  total: string;
  items: CustomerOrderItem[];
};

export type CustomerRequestHistory = {
  id: string;
  reference: string;
  kind: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  preferredAt: string | null;
  requirements: string;
  items: { id: string; name: string; quantity: string | number }[];
};

export type CustomerQuotationSummary = {
  id: string;
  grantedAt?: string;
  canAccept: boolean;
  quotationVersion: {
    id: string;
    status: string;
    documentDate?: string;
    total: string;
    validUntil: string | null;
    quotation: { number: string | null };
  };
};

type HistoryPayload = {
  orders: CustomerOrderHistory[];
  requests: CustomerRequestHistory[];
};

type ActivityTab = "all" | "orders" | "requests" | "quotations";

type UnifiedEntry =
  | { kind: "order"; sortTs: number; reference: string; order: CustomerOrderHistory }
  | { kind: "request"; sortTs: number; reference: string; req: CustomerRequestHistory }
  | { kind: "quotation"; sortTs: number; reference: string; grant: CustomerQuotationSummary };

const requestKindLabels: Record<string, string> = {
  CONSULTATION: "Consultation",
  PRODUCT_QUOTATION: "Quotation request",
  MULTI_PRODUCT_QUOTATION: "Quotation request",
  ENQUIRY: "Contact inquiry",
  BOOKING: "Service booking",
  SERVICE_BOOKING: "Service booking",
  INSTALLATION: "Installation",
  SITE_VISIT: "Site visit",
  OFFICE_VISIT: "Office visit",
  VISIT: "Site visit",
};

const requestStatusLabels: Record<string, string> = {
  PENDING_REVIEW: "Pending review",
  IN_REVIEW: "In review",
  AWAITING_CUSTOMER: "Awaiting your response",
  QUOTED: "Quotation prepared",
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  CLOSED: "Closed",
};

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(new Date(ts));
}

function statusTone(raw: string): "ACCEPTED" | "WARN" | "MUTED" | "INFO" {
  const upper = raw.toUpperCase();
  if (upper === "DELIVERED" || upper === "COMPLETED" || upper === "ACCEPTED") return "ACCEPTED";
  if (
    upper === "PENDING_REVIEW" ||
    upper === "AWAITING DELIVERY" ||
    upper === "PARTIALLY DELIVERED"
  ) {
    return "WARN";
  }
  if (upper === "VOIDED" || upper === "CANCELLED" || upper === "CLOSED" || upper === "ARCHIVED") {
    return "MUTED";
  }
  return "INFO";
}

function toTimestamp(iso?: string | null): number {
  if (!iso) return 0;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : 0;
}

export function CustomerHistory({
  quotations: providedQuotations,
  reloadKey = 0,
  requestHref = "/request",
  browseHref = "/",
  dashboardHref = "/account",
  openingQuotationId = null,
  acceptingQuotation = false,
  onOpenQuotation,
  onAcceptQuotation,
  onSummaryChange,
  compactHeading = false,
}: {
  quotations?: CustomerQuotationSummary[] | null;
  reloadKey?: number;
  requestHref?: string;
  browseHref?: string;
  dashboardHref?: string;
  openingQuotationId?: string | null;
  acceptingQuotation?: boolean;
  onOpenQuotation?: (versionId: string, trigger: HTMLButtonElement) => void;
  onAcceptQuotation?: (versionId: string) => void;
  onSummaryChange?: (summary: {
    orders: number;
    requests: number;
    deliveredOrders: number;
    loaded: boolean;
  }) => void;
  compactHeading?: boolean;
}) {
  const [tab, setTab] = useState<ActivityTab>("all");
  const [search, setSearch] = useState("");
  const [page,setPage]=useState(1);
  const recovered=useRef(false);
  const listHeading=useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState<HistoryPayload | null>(null);
  const [fetchedQuotes, setFetchedQuotes] = useState<CustomerQuotationSummary[] | null>(null);
  const [error, setError] = useState("");
  const [localReload, setLocalReload] = useState(0);
  const needsQuotesFetch = providedQuotations === undefined;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        if(!recovered.current){
          const recovery=await fetch('/api/portal/history',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
          if(!recovery.ok)throw Error('Could not restore previous activity. Please try again.');
          recovered.current=true;
        }
        const [historyRes, quotesRes] = await Promise.all([
          fetch("/api/portal/history", { cache: "no-store", signal: controller.signal }),
          needsQuotesFetch
            ? fetch("/api/portal", { cache: "no-store", signal: controller.signal })
            : Promise.resolve(null),
        ]);
        const historyData = await historyRes.json().catch(() => ({}));
        if (!historyRes.ok) {
          if(active&&(historyRes.status===401||historyRes.status===403)){setHistory(null);setFetchedQuotes(null);onSummaryChange?.({orders:0,requests:0,deliveredOrders:0,loaded:false});}
          throw Error(
            historyRes.status === 401
              ? "Your session expired. Sign in again to view your activity."
              : "Could not load your orders and requests. Please try again.",
          );
        }
        let quotesData: CustomerQuotationSummary[] | null = null;
        if (quotesRes) {
          const parsed = await quotesRes.json().catch(() => null);
          if (quotesRes.ok && Array.isArray(parsed)) {
            quotesData = parsed as CustomerQuotationSummary[];
          }
        }
        if (active) {
          const next = historyData as HistoryPayload;
          setHistory(next);
          if (needsQuotesFetch) setFetchedQuotes(quotesData ?? []);
          setError("");
          onSummaryChange?.({
            orders: next.orders.length,
            requests: next.requests.length,
            deliveredOrders: next.orders.filter((o) => o.fulfilmentStatus === "Delivered").length,
            loaded: true,
          });
        }
      } catch (e) {
        if (active && (e as Error).name !== "AbortError") {
          setError(
            e instanceof TypeError
              ? "Could not connect. Check your connection and try again."
              : (e as Error).message,
          );
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [needsQuotesFetch, reloadKey, localReload, onSummaryChange]);

  const orders = useMemo(() => history?.orders ?? [], [history]);
  const requests = useMemo(() => history?.requests ?? [], [history]);
  const quotations = useMemo(
    () => (needsQuotesFetch ? fetchedQuotes ?? [] : providedQuotations ?? []),
    [needsQuotesFetch, fetchedQuotes, providedQuotations],
  );
  const loaded = history !== null && (needsQuotesFetch ? fetchedQuotes !== null : providedQuotations !== null);

  const normalizedQuery = search.trim().toLowerCase();

  const entries = useMemo<UnifiedEntry[]>(() => {
    const list: UnifiedEntry[] = [];
    if (tab === "all" || tab === "orders") {
      for (const order of orders) {
        list.push({
          kind: "order",
          sortTs: toTimestamp(order.saleDate),
          reference: order.reference,
          order,
        });
      }
    }
    if (tab === "all" || tab === "requests") {
      for (const req of requests) {
        list.push({
          kind: "request",
          sortTs: toTimestamp(req.updatedAt || req.createdAt),
          reference: req.reference,
          req,
        });
      }
    }
    if (tab === "all" || tab === "quotations") {
      for (const grant of quotations) {
        list.push({
          kind: "quotation",
          sortTs: toTimestamp(grant.grantedAt || grant.quotationVersion.documentDate),
          reference: grant.quotationVersion.quotation.number || "Quotation",
          grant,
        });
      }
    }
    list.sort((a, b) => b.sortTs - a.sortTs||a.reference.localeCompare(b.reference));
    if (!normalizedQuery) return list;
    return list.filter((entry) => {
      if (entry.reference.toLowerCase().includes(normalizedQuery)) return true;
      if (entry.kind === "order") {
        return (
          entry.order.fulfilmentStatus.toLowerCase().includes(normalizedQuery) ||
          entry.order.items.some(
            (i) =>
              i.description.toLowerCase().includes(normalizedQuery) ||
              (i.code && i.code.toLowerCase().includes(normalizedQuery)),
          )
        );
      }
      if (entry.kind === "request") {
        return (
          entry.req.requirements.toLowerCase().includes(normalizedQuery) ||
          (requestKindLabels[entry.req.kind] || entry.req.kind).toLowerCase().includes(normalizedQuery) ||
          (requestStatusLabels[entry.req.status] || entry.req.status).toLowerCase().includes(normalizedQuery)
        );
      }
      return entry.grant.quotationVersion.status.toLowerCase().includes(normalizedQuery);
    });
  }, [tab, orders, requests, quotations, normalizedQuery]);

  const pagination=activityPage(entries,page);
  function changePage(next:number){setPage(next);listHeading.current?.scrollIntoView({behavior:'smooth',block:'start'});listHeading.current?.focus({preventScroll:true});}
  const totalAll = orders.length + requests.length + quotations.length;

  return (
    <section className="customer-panel" aria-labelledby="customer-activity-heading">
      <div className="customer-panel-head" ref={listHeading} tabIndex={-1}>
        <div>
          <p className="customer-overline">ACTIVITY &amp; TRACKING</p>
          <h2 id="customer-activity-heading">
            {compactHeading ? "Previous activity & history" : "Your orders, requests & quotations"}
          </h2>
        </div>
      </div>

      <div className="customer-toolbar">
        <label className="customer-search-field">
          <Icon name="search" />
          <input
            name="customerHistorySearch"
            type="search"
            inputMode="search"
            aria-label="Search by reference ID or status"
            placeholder="Search by reference ID (REQ-, SALE-, QTN-)…"
            maxLength={120}
            value={search}
            onChange={(e) => {setSearch(e.target.value);setPage(1);}}
          />
        </label>
        <div className="customer-history-tabs" role="group" aria-label="Filter account history">
          <button type="button" aria-pressed={tab === "all"} onClick={() => {setTab("all");setPage(1);}}>
            All ({loaded ? totalAll : "—"})
          </button>
          <button type="button" aria-pressed={tab === "orders"} onClick={() => {setTab("orders");setPage(1);}}>
            Orders ({history ? orders.length : "—"})
          </button>
          <button type="button" aria-pressed={tab === "requests"} onClick={() => {setTab("requests");setPage(1);}}>
            Requests &amp; consultations ({history ? requests.length : "—"})
          </button>
          <button
            type="button"
            aria-pressed={tab === "quotations"}
            onClick={() => {setTab("quotations");setPage(1);}}
          >
            Quotations ({loaded ? quotations.length : "—"})
          </button>
        </div>
      </div>

      {error && (
        <div className="customer-empty-card">
          <p role="alert" className="notice security-alert">
            {error}
          </p>
          <div className="security-actions">
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                setError("");
                setLocalReload((v) => v + 1);
              }}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {!loaded && !error && <BrandedLoading compact/>}

      {loaded && entries.length === 0 && (
        <div className="customer-empty-card">
          <h3>
            {normalizedQuery
              ? `No records match "${search.trim()}"`
              : tab === "orders"
                ? "No recorded orders yet"
                : tab === "requests"
                  ? "No requests or consultations yet"
                  : tab === "quotations"
                    ? "No shared quotations yet"
                    : "No activity recorded yet"}
          </h3>
          <p className="security-note">
            {normalizedQuery
              ? "Try a different reference ID or switch back to All."
              : "Any quotation request, consultation, shared quotation, or confirmed order under your account will appear here with its reference ID and live status."}
          </p>
          <div className="security-actions">
            {normalizedQuery ? (
              <button
                type="button"
                className="button button-outline"
                onClick={() => {
                  setSearch("");
                  setTab("all");
                }}
              >
                Clear search
              </button>
            ) : (
              <>
                <Link className="button button-gold" href={requestHref}>
                  Request a Quotation
                </Link>
                <Link className="button button-outline" href={browseHref}>
                  Browse Catalog
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {loaded && entries.length > 0 && (
        <div className="customer-history-list" role="region" aria-label="Account records">
          {pagination.rows.map((entry) => {
            if (entry.kind === "order") {
              const { order } = entry;
              const orderedQty = order.items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
              const deliveredQty = order.items.reduce((sum, i) => sum + Number(i.deliveredQuantity || 0), 0);
              return (
                <article className="customer-history-card" key={`order-${order.id}`}>
                  <div className="customer-history-row">
                    <div className="customer-history-identity">
                      <div className="customer-history-kicker">
                        <span className="customer-type-pill" data-kind="order">Order</span>
                        <code className="customer-ref-id">{order.reference}</code>
                      </div>
                      <p className="security-note">
                        Ordered {formatShortDate(order.saleDate)} · {order.items.length}{" "}
                        {order.items.length === 1 ? "line" : "lines"} · {deliveredQty} / {orderedQty} delivered
                      </p>
                    </div>
                    <div className="customer-history-meta">
                      <span className="customer-status" data-status={statusTone(order.fulfilmentStatus)}>
                        {order.fulfilmentStatus}
                      </span>
                      <strong className="customer-history-amount tabular-nums">
                        {order.currency} {money(order.total)}
                      </strong>
                    </div>
                  </div>
                  {order.items.length > 0 && (
                    <details className="customer-history-details">
                      <summary>View details · {order.items.length} items</summary>
                      <ul>
                        {order.items.map((item) => (
                          <li key={item.id}>
                            <div>
                              <strong>{item.description}</strong>
                              {item.code && <span className="security-note"> · {item.code}</span>}
                            </div>
                            <span className="tabular-nums">
                              {item.quantity} {item.unit} ({item.deliveredQuantity} delivered) ·{" "}
                              {order.currency} {money(item.lineTotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              );
            }

            if (entry.kind === "request") {
              const { req } = entry;
              const parsed=req.kind==='ENQUIRY'?parseContactRequirements(req.requirements):parseRequestRequirements(req.requirements);
              const preferences='preferences' in parsed?parsed.preferences:[];
              const preferenceLabels:Record<string,{en:string}>={...requestPurposes,...contactModes,...timeWindows};
              const statusLabel = requestStatusLabels[req.status] || req.status.replaceAll("_", " ").toLowerCase();
              const updatedText =
                req.updatedAt && req.updatedAt !== req.createdAt
                  ? ` · Status updated ${formatShortDate(req.updatedAt)}`
                  : "";
              return (
                <article className="customer-history-card" key={`req-${req.id}`}>
                  <div className="customer-history-row">
                    <div className="customer-history-identity">
                      <div className="customer-history-kicker">
                        <span className="customer-type-pill" data-kind="request">
                          {requestKindLabels[req.kind] || req.kind.replaceAll("_", " ").toLowerCase()}
                        </span>
                        <code className="customer-ref-id">{req.reference}</code>
                      </div>
                      <p className="security-note">
                        Submitted {formatShortDate(req.createdAt)}
                        {req.preferredAt ? ` · Preferred ${formatShortDate(req.preferredAt)}` : ""}
                        {updatedText}
                      </p>
                    </div>
                    <span className="customer-status" data-status={statusTone(req.status)}>
                      {statusLabel}
                    </span>
                  </div>
                  <p className="customer-activity-summary">{req.items.length?`${req.items[0].name}${req.items.length>1?` + ${req.items.length-1} more`:''}`:'Message or service enquiry'}</p>
                  <details className="customer-history-details">
                    <summary>View details</summary>
                    <div className="customer-request-details">
                      <dl className="customer-request-facts"><div><dt>Submitted</dt><dd>{formatShortDate(req.createdAt)}</dd></div><div><dt>Preferred date</dt><dd>{formatShortDate(req.preferredAt)}</dd></div>{preferences.map(pref=><div key={pref.label}><dt>{pref.label}</dt><dd>{preferenceLabels[pref.value]?.en||pref.value}</dd></div>)}</dl>
                      {req.items.length>0&&<div className="customer-items-table"><table><caption>Requested products &amp; services</caption><thead><tr><th scope="col">Item</th><th scope="col">Quantity</th></tr></thead><tbody>{req.items.map(item=><tr key={item.id}><td>{item.name}</td><td>{item.quantity}</td></tr>)}</tbody></table></div>}
                      {'topic' in parsed&&parsed.topic&&<p><strong>Topic:</strong> {parsed.topic}</p>}
                      {parsed.message&&<div><h3>Customer requirements</h3><p className="customer-history-note">{parsed.message}</p></div>}
                    </div>
                  </details>
                </article>
              );
            }

            const { grant } = entry;
            const version = grant.quotationVersion;
            const rawStatus = version.status.replaceAll("_", " ").toLowerCase();
            const statusText = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
            return (
              <article className="customer-history-card" key={`quote-${grant.id}`}>
                <div className="customer-history-row">
                  <div className="customer-history-identity">
                    <div className="customer-history-kicker">
                      <span className="customer-type-pill" data-kind="quotation">Shared quotation</span>
                      <code className="customer-ref-id">{version.quotation.number || "Quotation"}</code>
                    </div>
                    <p className="security-note">
                      {version.validUntil ? `Valid until ${formatShortDate(version.validUntil)}` : "Issued quotation"}
                      {grant.canAccept ? " · Ready for your review & acceptance" : ""}
                    </p>
                  </div>
                  <div className="customer-history-meta">
                    <span className="customer-status" data-status={statusTone(version.status)}>
                      {statusText}
                    </span>
                    <strong className="customer-history-amount tabular-nums">
                      BDT {money(version.total)}
                    </strong>
                  </div>
                </div>
                <div className="customer-history-actions">
                  {onOpenQuotation ? (
                    <>
                      <button
                        type="button"
                        className="button button-outline"
                        disabled={openingQuotationId !== null}
                        onClick={(event) => onOpenQuotation(version.id, event.currentTarget)}
                      >
                        {openingQuotationId === version.id ? "Opening…" : "View quotation"}
                      </button>
                      {grant.canAccept && onAcceptQuotation && (
                        <button
                          type="button"
                          className="button button-gold"
                          disabled={acceptingQuotation}
                          onClick={() => onAcceptQuotation(version.id)}
                        >
                          Accept quotation
                        </button>
                      )}
                    </>
                  ) : (
                    <Link className="button button-outline" href={dashboardHref}>
                      View on dashboard
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {loaded&&entries.length>0&&<nav className="customer-activity-pagination" aria-label="Activity pages"><span>Showing {pagination.start+1}–{Math.min(pagination.start+10,pagination.total)} of {pagination.total}</span><div><button type="button" className="button button-outline" disabled={pagination.page===1} onClick={()=>changePage(pagination.page-1)}>Previous</button><span aria-live="polite">Page {pagination.page} of {pagination.pages}</span><button type="button" className="button button-outline" disabled={pagination.page===pagination.pages} onClick={()=>changePage(pagination.page+1)}>Next</button></div></nav>}

    </section>
  );
}

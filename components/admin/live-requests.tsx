"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { parseRequestRequirements, REQUEST_STATUSES, type RequestSortMode, type RequestStatusFilter } from "@/lib/business/request-inbox";
import { contactModes, requestPurposes, timeWindows } from "@/lib/request-copy";
import { Icon } from "@/components/ui/icon";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { parseContactRequirements } from "@/lib/business/contact-inquiry";
import { officeMapLinks, phoneHref } from "@/lib/storefront-content";
import { whatsappUrl } from "@/lib/whatsapp";
import { api, useRemote } from "./live-api";
import { Button, Field } from "./ui";

type Visit = {
  latitude: string | null;
  longitude: string | null;
  locationConsentAt: string | null;
  id: string;
  kind: "SITE_VISIT" | "OFFICE_VISIT";
  status: string;
  scheduledAt: string | null;
  address: string | null;
};

export type RequestRow = {
  id: string;
  reference: string;
  kind: string;
  status: string;
  requirements: string;
  createdAt: string;
  updatedAt: string;
  customerId: string | null;
  guest: { name: string; email: string | null; phone: string | null } | null;
  contactSnapshot: { name?: string; phone?: string; email?: string; address?: string; preferredCommunication?: string };
  preferredAt: string | null;
  items: { id: string; quantity: string; descriptionSnapshot: { name?: { en: string } } }[];
  notes: { id: string; body: string; createdAt: string }[];
  history: { id: string; status: string; createdAt: string }[];
  visits: Visit[];
};

const kindLabels: Record<string, string> = {
  ENQUIRY: "Contact message",
  PRODUCT_QUOTATION: "Product quotation",
  MULTI_PRODUCT_QUOTATION: "Quotation request",
  CONSULTATION: "Consultation",
  SERVICE_BOOKING: "Service booking",
  SITE_VISIT: "Site visit",
  OFFICE_VISIT: "Office visit",
  INSTALLATION: "Installation",
};

const statusLabels: Record<string, string> = {
  PENDING_REVIEW: "Pending review",
  IN_REVIEW: "In review",
  AWAITING_CUSTOMER: "Awaiting customer",
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const inboxFilters: readonly { id: string; label: string }[] = [
  { id: "", label: "All" },
  { id: "ENQUIRY", label: "Contact Messages" },
  { id: "QUOTATION", label: "Quotations" },
  { id: "CONSULTATION", label: "Consultations" },
];

const statusFilterOptions: readonly { id: RequestStatusFilter; label: string }[] = [
  { id: "", label: "All statuses" },
  { id: "ACTIVE", label: "Active (open)" },
  ...REQUEST_STATUSES.map((id) => ({ id, label: statusLabels[id] || id })),
];

const requestSortOptions: readonly { id: RequestSortMode; label: string }[] = [
  { id: "status", label: "Status priority (recent first)" },
  { id: "recent", label: "Newest received first" },
  { id: "updated", label: "Recently updated" },
  { id: "oldest", label: "Oldest first" },
];

function statusClass(status: string) {
  if (status === "COMPLETED" || status === "SCHEDULED") return "a-status-label status-good";
  if (status === "CANCELLED") return "a-status-label status-muted";
  return "a-status-label status-warn";
}

function readableEmail(email: string | null | undefined) {
  return email && email !== "[protected identity]" ? email : null;
}

export function LiveRequests({
  actor,
  notify,
  section,
}: {
  actor: AccessProfile;
  notify: (s: string) => void;
  section: string;
}) {
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationConsent, setLocationConsent] = useState(false);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<RequestStatusFilter>("");
  const [sort, setSort] = useState<RequestSortMode>("status");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const nextQ = params.get("q") || "";
      const nextKind = params.get("kind") || "";
      const nextStatus = params.get("status") || "";
      const nextSort = params.get("sort") || "status";
      setQ(nextQ);
      setKindFilter(inboxFilters.some((item) => item.id === nextKind) ? nextKind : "");
      setStatusFilter(
        statusFilterOptions.find((item) => item.id === nextStatus)?.id ?? "",
      );
      setSort(
        requestSortOptions.find((item) => item.id === nextSort)?.id ?? "status",
      );
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);
  const [note, setNote] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [when, setWhen] = useState("");
  const [address, setAddress] = useState("");
  const [visitId, setVisitId] = useState("");
  const [visitStatus, setVisitStatus] = useState("PROPOSED");
  const [visitKind, setVisitKind] = useState("SITE_VISIT");
  const [busy, setBusy] = useState(false);

  const lockedFilter =
    section === "consultations"
      ? "CONSULTATION"
      : section === "bookings"
        ? "BOOKING"
        : section === "site-visits"
          ? "VISIT"
          : null;
  const filter = lockedFilter ?? kindFilter;
  const invalidRange = Boolean(from && to && from > to);
  const filters = `q=${encodeURIComponent(q)}&kind=${encodeURIComponent(filter)}&status=${encodeURIComponent(statusFilter)}&sort=${encodeURIComponent(sort)}&from=${from}&to=${to}`;
  const records = useRemote<RequestRow[]>(invalidRange ? null : `requests?page=${page}&${filters}`);
  const summary = useRemote<{total:number;today:number;week:number;pending:number}>(invalidRange ? null : `requests?summary=true&${filters}`);
  const customers = useRemote<{ id: string; name: string }[]>(
    hasAccess(actor, "customers.view") ? "customers" : null,
  );

  async function save(row: RequestRow, body: object, action = "") {
    if (busy) return;
    setBusy(true);
    try {
      await api(`requests/${row.id}${action ? "/" + action : ""}`, "PATCH", {
        expectedUpdatedAt: row.updatedAt,
        ...body,
      });
      records.reload();
      summary.reload();
      setNote("");
      notify("Request saved with audit history.");
    } catch (e) {
      notify(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  const canUpdate = hasAccess(actor, "requests.update");
  const heading =
    section === "bookings"
      ? "Service bookings"
      : section === "site-visits"
        ? "Site and office visits"
        : section === "consultations"
          ? "Consultations"
          : "Messages & Customer requests";

  return (
    <section className="a-panel a-panel-pad">
      <div className="a-inbox-head">
        <div>
          <h2>{heading}</h2>

        </div>
        {!lockedFilter && (
          <div className="a-tabs" role="group" aria-label="Filter inbox by message type">
            {inboxFilters.map((item) => (
              <button
                key={item.id || "all"}
                type="button"
                aria-pressed={kindFilter === item.id}
                onClick={() => {
                  setKindFilter(item.id);
                  setPage(1);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="a-inbox-summary" aria-label="Request activity summary">
        {[["Matching requests",summary.data?.total],["Received today",summary.data?.today],["Last 7 days",summary.data?.week],["Awaiting review",summary.data?.pending]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value??"—"}</strong></div>)}
      </div>

      <div className="a-inbox-search a-inbox-filter-grid">
        <Field label="Search reference, customer name, or phone">
          <input
            name="requestSearch"
            maxLength={120}
            placeholder="e.g. REQ-2026 or 017..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
        <Field label="Status">
          <select
            name="requestStatusFilter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as RequestStatusFilter);
              setPage(1);
            }}
          >
            {statusFilterOptions.map((item) => (
              <option key={item.id || "all-statuses"} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sort order">
          <select
            name="requestSort"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as RequestSortMode);
              setPage(1);
            }}
          >
            {requestSortOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Received from"><input name="requestFrom" type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setPage(1);}} /></Field>
        <Field label="Received through"><input name="requestTo" type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(1);}} /></Field>
        {(from||to||statusFilter||sort!=="status"||q)&&<div className="a-inbox-filter-actions"><Button secondary onClick={()=>{setFrom("");setTo("");setStatusFilter("");setSort("status");setQ("");setPage(1);}}>Reset filters</Button></div>}
      </div>

      {records.error && <p role="alert">{records.error}</p>}
      {invalidRange && <p role="alert" className="a-validation">Choose an end date on or after the start date.</p>}
      {summary.error && <p role="alert">{summary.error}</p>}
      {records.loading && <p role="status">Loading messages and requests…</p>}

      <div className="a-inbox-list">
        {records.data?.map((row) => {
          const parsed =
            row.kind === "ENQUIRY" ? parseContactRequirements(row.requirements) : parseRequestRequirements(row.requirements);
          const email = readableEmail(row.contactSnapshot.email || row.guest?.email);
          const customerName=row.contactSnapshot.name || row.guest?.name || "Customer";
          const phone=row.contactSnapshot.phone || row.guest?.phone;
          const tel = phone ? phoneHref(phone) : null;
          const wa = phone
            ? whatsappUrl(
                phone,
                `Hello ${customerName}, following up on ${row.reference} from AIA Home Solutions BD.`,
              )
            : null;
          const expanded = selected === row.id;

          return (
            <article key={row.id} className="a-inbox-card" data-kind={row.kind}>
              <header className="a-inbox-card-header">
                <div className="a-inbox-card-title">
                  <span className="a-request-avatar" aria-hidden="true">{customerName.slice(0,1).toUpperCase()}</span>
                  <div><h3>{customerName}</h3><p className="a-request-reference">{row.reference} · {kindLabels[row.kind] || row.kind}</p></div>
                </div>
                <div className="a-request-received"><span className={statusClass(row.status)}>{statusLabels[row.status] || row.status}</span><time className="a-activity-meta">{new Date(row.createdAt).toLocaleString("en-GB", {timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"})}</time></div>
              </header>

              <div className="a-inbox-sender">
                {tel && (
                  <a href={tel} className="a-inbox-contact-chip">
                    <Icon name="phone" />
                    <span>{phone}</span>
                  </a>
                )}
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="a-inbox-contact-chip">
                    <Icon name="whatsapp" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {email && (
                  <a href={`mailto:${email}`} className="a-inbox-contact-chip">
                    <Icon name="mail" />
                    <span>{email}</span>
                  </a>
                )}
                {row.contactSnapshot.preferredCommunication && (
                  <span className="a-activity-meta">
                    Reply: {row.contactSnapshot.preferredCommunication}
                  </span>
                )}
              </div>

              {(row.contactSnapshot.address || row.preferredAt) && (
                <p className="a-support">
                  {[
                    row.contactSnapshot.address,
                    row.preferredAt ? `Preferred date: ${row.preferredAt.slice(0, 10)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              <div className="a-request-content">
              <section className="a-request-selection" aria-label="Requested items">
              {row.items.length > 0 ? (
                <div className="a-table-wrap"><table className="a-table a-request-items"><thead><tr><th>Requested product / service</th><th>Qty</th></tr></thead><tbody>
                  {row.items.map((item) => (
                    <tr key={item.id}><td>{item.descriptionSnapshot.name?.en || "Selected item"}</td><td>{item.quantity}</td></tr>
                  ))}
                </tbody></table></div>
              ) : <p className="a-support">No products selected</p>}

              </section>
              {"preferences" in parsed && parsed.preferences.length>0 && <dl className="a-request-preferences">{parsed.preferences.map(pref=>{
                const labels:Record<string,{en:string}>={...requestPurposes,...contactModes,...timeWindows};
                return <div key={pref.label}><dt>{pref.label}</dt><dd>{labels[pref.value]?.en||pref.value}</dd></div>;
              })}</dl>}
              </div>
              {(parsed.message || ("topic" in parsed && parsed.topic)) && <div className="a-inbox-body">
                {"topic" in parsed && parsed.topic && <p className="a-inbox-topic">{parsed.topic}</p>}
                {parsed.message && <><h4>Customer requirements</h4><p>{parsed.message}</p></>}
              </div>}

              <div className="a-inbox-controls">
                {canUpdate && (
                  <Field label="Status">
                    <select
                      name={`request-status-${row.id}`}
                      value={row.status}
                      disabled={busy}
                      onChange={(e) => void save(row, { status: e.target.value })}
                    >
                      {["PENDING_REVIEW", "IN_REVIEW", "AWAITING_CUSTOMER", "SCHEDULED", "COMPLETED", "CANCELLED"].map(
                        (s) => (
                          <option key={s} value={s}>
                            {statusLabels[s] || s}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>
                )}
                <div className="a-register-actions">
                  {hasAccess(actor,'quotations.create')&&<Link className="a-button a-button-secondary" href={`/admin/sales-documents?kind=quotation&request=${encodeURIComponent(row.id)}`}>Add to quotation</Link>}
                  {hasAccess(actor,'documents.create')&&<Link className="a-button a-button-secondary" href={`/admin/sales-documents?kind=memo&request=${encodeURIComponent(row.id)}`}>Add to sales memo</Link>}
                  <Button
                    secondary
                    onClick={() => {
                      setSelected(expanded ? "" : row.id);
                      setNote("");
                      setCustomerId(row.customerId || "");
                      setVisitId("");
                      setWhen("");
                      setLatitude("");
                      setLongitude("");
                      setLocationConsent(false);
                      setAddress(row.contactSnapshot.address || "");
                      setVisitStatus("PROPOSED");
                      setVisitKind("SITE_VISIT");
                    }}
                  >
                    {expanded
                      ? "Hide details"
                      : canUpdate
                        ? "History & follow-up"
                        : "View history & notes"}
                  </Button>
                </div>
              </div>

              {expanded && (
                <div className="a-inbox-details">
                  <h4>Status history</h4>
                  {row.history.map((event) => (
                    <p key={event.id}>
                      {statusLabels[event.status] || event.status} · {new Date(event.createdAt).toLocaleString()}
                    </p>
                  ))}

                  <h4>Internal notes</h4>
                  {row.notes.length === 0 && <p className="a-support">No internal notes yet.</p>}
                  {row.notes.map((n) => (
                    <p key={n.id}>
                      {n.body} · <span className="a-activity-meta">{new Date(n.createdAt).toLocaleString()}</span>
                    </p>
                  ))}

                  {canUpdate && (
                    <>
                      <Field label="Add internal follow-up note">
                        <textarea
                          name="requestNote"
                          maxLength={4000}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                        />
                      </Field>
                      <div className="a-register-actions">
                        <Button disabled={busy || !note.trim()} onClick={() => void save(row, { note }, "note")}>
                          Save note
                        </Button>
                      </div>
                      {customers.data && (
                        <>
                          <Field label="Linked customer">
                            <select
                              name="requestCustomerId"
                              value={customerId}
                              onChange={(e) => setCustomerId(e.target.value)}
                            >
                              <option value="">Unlinked guest</option>
                              {customers.data.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <div className="a-register-actions">
                            <Button disabled={busy} onClick={() => void save(row, { customerId: customerId || null })}>
                              Save customer link
                            </Button>
                          </div>

                        </>
                      )}
                    </>
                  )}

                  <h4>Visits</h4>
                  {row.visits.length === 0 && <p className="a-support">No visits scheduled.</p>}
                  {row.visits.map((v) => (
                    <p key={v.id}>
                      {v.kind} · {v.status} ·{" "}
                      {v.scheduledAt ? new Date(v.scheduledAt).toLocaleString() : "Unscheduled"} · {v.address}{" "}
                      {(v.address || (v.latitude !== null && v.longitude !== null && v.locationConsentAt)) && (
                        <a
                          href={
                            officeMapLinks({
                              address: v.address || "",
                              phone: "",
                              whatsapp: "",
                              email: "",
                              coordinates:
                                v.latitude !== null && v.longitude !== null && v.locationConsentAt
                                  ? { latitude: Number(v.latitude), longitude: Number(v.longitude) }
                                  : null,
                            }).directions
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open address in Maps
                        </a>
                      )}{" "}
                      {canUpdate && (
                        <Button
                          secondary
                          onClick={() => {
                            setVisitId(v.id);
                            setLatitude(v.latitude || "");
                            setLongitude(v.longitude || "");
                            setLocationConsent(!!v.locationConsentAt);
                            setWhen(
                              v.scheduledAt
                                ? new Date(
                                    new Date(v.scheduledAt).getTime() - new Date().getTimezoneOffset() * 60000,
                                  )
                                    .toISOString()
                                    .slice(0, 16)
                                : "",
                            );
                            setAddress(v.address || "");
                            setVisitKind(v.kind);
                            setVisitStatus(v.status);
                          }}
                        >
                          Edit visit
                        </Button>
                      )}
                    </p>
                  ))}

                  {canUpdate && (
                    <>
                      <div className="a-form-grid">
                        <Field label="Visit kind">
                          <select
                            name="visitKind"
                            value={visitKind}
                            onChange={(e) => setVisitKind(e.target.value)}
                          >
                            <option value="SITE_VISIT">Site visit</option>
                            <option value="OFFICE_VISIT">Office visit</option>
                          </select>
                        </Field>
                        <Field label="Visit date and time">
                          <input
                            name="visitWhen"
                            type="datetime-local"
                            value={when}
                            onChange={(e) => setWhen(e.target.value)}
                          />
                        </Field>
                        <Field label="Visit status">
                          <select
                            name="visitStatus"
                            value={visitStatus}
                            onChange={(e) => setVisitStatus(e.target.value)}
                          >
                            {["PROPOSED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Latitude (optional)">
                          <input
                            name="visitLatitude"
                            inputMode="decimal"
                            value={latitude}
                            onChange={(e) => setLatitude(e.target.value)}
                          />
                        </Field>
                        <Field label="Longitude (optional)">
                          <input
                            name="visitLongitude"
                            inputMode="decimal"
                            value={longitude}
                            onChange={(e) => setLongitude(e.target.value)}
                          />
                        </Field>
                        <label className="a-wide">
                          <input
                            name="visitLocationConsent"
                            type="checkbox"
                            checked={locationConsent}
                            onChange={(e) => setLocationConsent(e.target.checked)}
                          />
                          Customer consent to storing this location is documented
                        </label>
                        <Field wide label="Visit address">
                          <textarea
                            name="visitAddress"
                            maxLength={2000}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                          />
                        </Field>
                      </div>
                      <div className="a-register-actions">
                        <Button
                          disabled={
                            busy ||
                            !when ||
                            ((latitude !== "" || longitude !== "") &&
                              (!latitude ||
                                !longitude ||
                                !locationConsent ||
                                !Number.isFinite(Number(latitude)) ||
                                !Number.isFinite(Number(longitude)) ||
                                Math.abs(Number(latitude)) > 90 ||
                                Math.abs(Number(longitude)) > 180))
                          }
                          onClick={() =>
                            void save(
                              row,
                              {
                                visit: {
                                  ...(visitId ? { id: visitId } : {}),
                                  kind: visitKind,
                                  status: visitStatus,
                                  scheduledAt: new Date(when).toISOString(),
                                  address,
                                  latitude: latitude !== "" ? Number(latitude) : null,
                                  longitude: longitude !== "" ? Number(longitude) : null,
                                  locationConsent,
                                },
                              },
                              "visit",
                            )
                          }
                        >
                          Save visit
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {!records.loading && !records.data?.length && (
        <p className="a-support">No matching messages or requests recorded.</p>
      )}
      <div className="a-register-actions">
        <Button secondary disabled={page === 1 || records.loading} onClick={() => setPage(page - 1)}>
          Previous
        </Button>
        <span className="a-activity-meta">Page {page}</span>
        <Button secondary disabled={records.data?.length !== 20 || records.loading} onClick={() => setPage(page + 1)}>
          Next
        </Button>
      </div>
    </section>
  );
}

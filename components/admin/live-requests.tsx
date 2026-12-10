"use client";
import { useEffect, useState } from "react";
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
  contactSnapshot: { address?: string; preferredCommunication?: string };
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
  { id: "BOOKING", label: "Bookings" },
  { id: "VISIT", label: "Visits" },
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
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const nextQ = params.get("q") || "";
      const nextKind = params.get("kind") || "";
      setQ(nextQ);
      setKindFilter(inboxFilters.some((item) => item.id === nextKind) ? nextKind : "");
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
  const records = useRemote<RequestRow[]>(
    `requests?page=${page}&q=${encodeURIComponent(q)}&kind=${encodeURIComponent(filter)}`,
  );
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
          <p className="a-support">
            {canUpdate
              ? "Contact Us inquiries, consultation requests, and bookings appear here for review and follow-up."
              : "Read-only inbox view of Contact Us inquiries and customer requests assigned to your workspace."}
          </p>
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

      <div className="a-inbox-search">
        <Field label="Search reference, customer name, or phone">
          <input
            name="requestSearch"
            placeholder="e.g. REQ-2026 or 017..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
      </div>

      {records.error && <p role="alert">{records.error}</p>}
      {records.loading && <p role="status">Loading messages and requests…</p>}

      <div className="a-inbox-list">
        {records.data?.map((row) => {
          const parsed =
            row.kind === "ENQUIRY" ? parseContactRequirements(row.requirements) : { message: row.requirements };
          const email = readableEmail(row.guest?.email);
          const tel = row.guest?.phone ? phoneHref(row.guest.phone) : null;
          const wa = row.guest?.phone
            ? whatsappUrl(
                row.guest.phone,
                `Hello ${row.guest.name || ""}, following up on ${row.reference} from AIA Home Solutions BD.`,
              )
            : null;
          const expanded = selected === row.id;

          return (
            <article key={row.id} className="a-inbox-card" data-kind={row.kind}>
              <header className="a-inbox-card-header">
                <div className="a-inbox-card-title">
                  <h3>{row.reference}</h3>
                  <span className="a-inbox-kind-pill">{kindLabels[row.kind] || row.kind}</span>
                  <span className={statusClass(row.status)}>{statusLabels[row.status] || row.status}</span>
                </div>
                <span className="a-activity-meta">{new Date(row.createdAt).toLocaleString()}</span>
              </header>

              <div className="a-inbox-sender">
                <strong>{row.guest?.name || "Customer"}</strong>
                {tel && (
                  <a href={tel} className="a-inbox-contact-chip">
                    <Icon name="phone" />
                    <span>{row.guest?.phone}</span>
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
                    Preferred reply: {row.contactSnapshot.preferredCommunication}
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

              {row.items.length > 0 && (
                <ul className="a-inbox-items">
                  {row.items.map((item) => (
                    <li key={item.id}>
                      {item.descriptionSnapshot.name?.en || "Selected item"} × {item.quantity}
                    </li>
                  ))}
                </ul>
              )}

              <div className="a-inbox-body">
                {parsed.topic && <p className="a-inbox-topic">{parsed.topic}</p>}
                <p style={{ whiteSpace: "pre-wrap" }}>{parsed.message || row.requirements}</p>
              </div>

              <div className="a-inbox-controls">
                {canUpdate && (
                  <Field label={`Status for ${row.reference}`}>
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
                          <p className="a-support">
                            Linking a record does not grant portal access or verify ownership.
                          </p>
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

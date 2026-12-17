"use client";
import { useEffect, useId, useState, type FormEvent } from "react";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { money } from "@/lib/business/finance";
import { formatAdminError } from "@/lib/admin/format-error";
import { api, useRemote } from "./live-api";
import { customerContactSchema } from "@/lib/business/validation";
import { Button, Field, useDialogFocus } from "./ui";

type Customer = {
  email?: string | null;
  phone?: string | null;
  id: string;
  name: string;
  updatedAt: string;
};
type Profile = Customer & {
  addresses: { id: string; label: string; address: string }[];
  requests:
    | { id: string; reference: string; status: string; contactSnapshot: unknown }[]
    | null;
  quotations:
    | {
        id: string;
        number: string | null;
        versions: { status: string; total: string | number }[];
      }[]
    | null;
  sales: { id: string; reference: string; total: string | number }[] | null;
  documents: { id: string; reference: string | null; kind: string }[] | null;
  activity: {
    id: string;
    action: string;
    metadata: { note?: string; dueAt?: string | null };
    createdAt: string;
  }[];
};

const ACTIVITY_LABELS: Record<string, string> = {
  "customer.followup": "Follow-up",
  "customer.create": "Profile created",
  "customer.update": "Profile updated",
  "customer.archive": "Archived",
};

function formatDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function safeMoney(value?: string | number | null) {
  if (value === undefined || value === null || value === "") return "0.00";
  try {
    return money(String(value));
  } catch {
    return String(value);
  }
}

export function LiveCustomers({
  actor,
  notify,
}: {
  actor: AccessProfile;
  notify: (s: string) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const editorTitle = useId();
  const profileTitle = useId();
  const dialog = useDialogFocus(createOpen);
  const profileDialog = useDialogFocus(profileOpen);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [addressId, setAddressId] = useState("");
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors,setFieldErrors]=useState<Record<string,string>>({});
  const [followupError, setFollowupError] = useState("");
  const [busy, setBusy] = useState(false);

  const records = useRemote<Customer[]>(
    `customers?page=${page}&q=${encodeURIComponent(q)}`,
  );
  const profile = useRemote<Profile>(
    selected ? `customers/${selected.id}` : null,
  );

  async function openEditorFrom(source: Customer, addr?: { id: string; label: string; address: string } | null) {
    if(busy)return;
    setBusy(true);
    try{
      const fresh=await api<Profile>(`customers/${source.id}`);
      const selectedAddress=addr===undefined?fresh.addresses[0]:addr;
      setFormError("");setFieldErrors({});setSelected(fresh);
      setName(fresh.name);setEmail(fresh.email||"");setPhone(fresh.phone||"");
      setAddressId(selectedAddress?.id||"");setLabel(selectedAddress?.label||"");setAddress(selectedAddress?.address||"");
      setProfileOpen(false);setCreateOpen(true);
    }catch(error){notify(formatAdminError(error));}finally{setBusy(false);}
  }

  async function save(action = "") {
    if (busy) return;
    if(!action){
      const parsed=customerContactSchema.safeParse({name,email,phone});
      const errors:Record<string,string>={};
      if(!parsed.success)for(const issue of parsed.error.issues)errors[String(issue.path[0])]=issue.message;
      if((addressId||label.trim())&&!address.trim())errors.address="Enter the address.";
      setFieldErrors(errors);
      if(Object.keys(errors).length){const control={name:'customerName',email:'customerEmail',phone:'customerPhone',address:'customerAddress'}[Object.keys(errors)[0]];dialog.ref.current?.querySelector<HTMLElement>(`[name="${control}"]`)?.focus();return;}
    }
    let dueIso: string | undefined;
    if (action === "followup") {
      if (!note.trim()) {
        setFollowupError("Please enter a follow-up note before saving.");
        return;
      }
      if (due) {
        const parsed = new Date(due);
        if (Number.isNaN(parsed.getTime())) {
          setFollowupError("Please enter a valid follow-up date and time.");
          return;
        }
        dueIso = parsed.toISOString();
      }
    }
    setBusy(true);
    setFormError("");
    setFollowupError("");
    try {
      const expectedUpdatedAt =
        action === "followup" && profile.data?.id === selected?.id
          ? profile.data?.updatedAt || selected?.updatedAt
          : selected?.updatedAt;
      const customer = await api<Customer>(
        action
          ? `customers/${selected!.id}/${action}`
          : selected
            ? `customers/${selected.id}`
            : "customers",
        selected ? "PATCH" : "POST",
        {
          ...(selected ? { id: selected.id, expectedUpdatedAt } : {}),
          ...(action === "followup"
            ? { note: note.trim(), ...(dueIso ? { dueAt: dueIso } : {}) }
            : {
                  name,
                  email,
                  phone,
                  ...(address.trim()
                    ? {
                        address: {
                          ...(addressId ? { id: addressId } : {}),
                          label: label.trim() || "Primary",
                          address,
                        },
                      }
                    : {}),
                }),
        },
      );
      records.reload();
      if (!action && createOpen) setCreateOpen(false);
      setSelected(customer);
        setName(customer.name);
        setEmail(customer.email || "");
        setPhone(customer.phone || "");
      profile.reload();
      setLabel("");
      setAddress("");
      setAddressId("");
      if (action === "followup") {
        setNote("");
        setDue("");
      }
      notify(
        action === "followup"
            ? "Follow-up saved."
            : "Customer details saved.",
      );
    } catch (e) {
      const msg = formatAdminError(e);
      if (action === "followup") setFollowupError(msg);
      else if (!action) setFormError(msg);
      else notify(msg);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!createOpen && !profileOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setCreateOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", close);
    const node = createOpen ? dialog.ref.current : profileDialog.ref.current;
    if (!busy && node && !node.contains(document.activeElement)) {
      (
        node.querySelector<HTMLInputElement>('[name="customerName"]') ||
        node.querySelector<HTMLButtonElement>("button")
      )?.focus();
    }
    return () => window.removeEventListener("keydown", close);
  }, [createOpen, profileOpen, busy, dialog.ref, profileDialog.ref]);

  return (
    <>
      <section className="a-panel a-panel-pad">
        <h2>Customers</h2>
        <Field label="Search customers">
          <input
            name="customerSearch"
            maxLength={120}
            placeholder="Search by name, phone, or email…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </Field>
        {records.error && <p role="alert">{records.error}</p>}
        {records.loading && <p role="status">Loading customers…</p>}
        {records.data && records.data.length > 0 && (
          <ul className="a-record-list a-activity-list">
            {records.data.map((row) => (
              <li key={row.id}>
                <div className="a-customer-row-identity">
                  <strong>{row.name}</strong>
                  {row.phone && (
                    <span className="a-customer-row-phone">{row.phone}</span>
                  )}
                </div>
                <div className="a-register-actions">
                  <Button
                    secondary
                    onClick={() => {
                      setFormError("");
                      setFollowupError("");
                      setNote("");
                      setDue("");
                      setSelected(row);
                      setName(row.name);
                      setEmail(row.email || "");
                      setPhone(row.phone || "");
                      setLabel("");
                      setAddress("");
                      setAddressId("");
                      setCreateOpen(false);
                      setProfileOpen(true);
                    }}
                  >
                    Open profile
                  </Button>
                  {hasAccess(actor, "customers.update") && (
                    <Button secondary onClick={() => openEditorFrom(row)}>
                      Edit profile
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!records.loading && !records.data?.length && (
          <p className="a-support">No customers found.</p>
        )}
        <div className="a-register-actions">
          <Button
            secondary
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            secondary
            disabled={records.data?.length !== 20}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
          {hasAccess(actor, "customers.create") && (
            <Button
              secondary
              disabled={busy}
              onClick={() => {
                setFormError("");setFieldErrors({});
                setSelected(null);
                setName("");
                setEmail("");
                setPhone("");
                setLabel("");
                setAddress("");
                setAddressId("");
                setProfileOpen(false);
                setCreateOpen(true);
              }}
            >
              New customer
            </Button>
          )}
        </div>
      </section>

      {createOpen &&
        (hasAccess(actor, "customers.create") ||
          hasAccess(actor, "customers.update")) && (
          <div
            className="a-modal-backdrop"
            onClick={(event) => {
              if (event.target === event.currentTarget && !busy)
                setCreateOpen(false);
            }}
          >
            <section
              {...dialog}
              className="a-modal a-customer-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={editorTitle}
            >
              <header>
                <h2 id={editorTitle}>
                  {selected ? "Edit customer" : "Add customer"}
                </h2>
                <Button
                  secondary
                  disabled={busy}
                  onClick={() => setCreateOpen(false)}
                >
                  Close
                </Button>
              </header>
              <form
                noValidate
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <div className="a-form-grid">
                  <Field label="Customer Name *" error={fieldErrors.name}>
                    <input
                      name="customerName"
                      aria-invalid={!!fieldErrors.name}
                      required
                      maxLength={200}
                      placeholder="e.g. Mahmudul Hasan"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>
                  <Field label="Email Address" error={fieldErrors.email}>
                    <input
                      name="customerEmail"
                      aria-invalid={!!fieldErrors.email}
                      maxLength={254}
                      type="email"
                      placeholder="e.g. name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </Field>
                  <Field label="Phone Number *" error={fieldErrors.phone}>
                    <input
                      name="customerPhone"
                      aria-invalid={!!fieldErrors.phone}
                      required
                      type="tel"
                      maxLength={40}
                      placeholder="e.g. +8801XXXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </Field>
                  <Field label="Address Label">
                    <input
                      name="customerAddressLabel"
                      maxLength={80}
                      placeholder="e.g. Home, Office, Site"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                    />
                  </Field>
                  <Field wide label="Address" error={fieldErrors.address}>
                    <textarea
                      name="customerAddress"
                      aria-invalid={!!fieldErrors.address}
                      maxLength={2000}
                      placeholder="Full street address or site location…"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </Field>
                </div>
                {formError && (
                  <p role="alert" className="a-validation">
                    {formError}
                  </p>
                )}
                <div className="a-modal-footer">
                  <Button
                    secondary
                    disabled={busy}
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <button
                    type="submit"
                    className="a-button"
                    disabled={
                      busy ||
                      !hasAccess(
                        actor,
                        `customers.${selected ? "update" : "create"}`,
                      )
                    }
                  >
                    {busy ? "Saving…" : "Save Customer"}
                  </button>

                </div>
              </form>
            </section>
          </div>
        )}

      {selected && profileOpen && (
        <div
          className="a-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy)
              setProfileOpen(false);
          }}
        >
          <section
            {...profileDialog}
            className="a-modal a-customer-profile"
            role="dialog"
            aria-modal="true"
            aria-labelledby={profileTitle}
          >
            <header>
              <div>
                <h2 id={profileTitle}>Customer profile</h2>
                <p className="a-support">{profile.data?.name || selected.name}</p>
              </div>
              <div className="a-register-actions">
                {hasAccess(actor, "customers.update") && (
                  <Button
                    secondary
                    onClick={() => openEditorFrom(profile.data || selected)}
                  >
                    Edit profile
                  </Button>
                )}
                <Button
                  secondary
                  disabled={busy}
                  onClick={() => setProfileOpen(false)}
                >
                  Close
                </Button>
              </div>
            </header>
            <div className="a-modal-body a-customer-profile-body">
              {profile.loading && <p role="status">Loading customer profile…</p>}
              {profile.error && <p role="alert">{profile.error}</p>}
              {profile.data && (
                <>
                  <dl className="a-customer-contact">
                    <div>
                      <dt>Email</dt>
                      <dd>{profile.data.email || "—"}</dd>
                    </div>
                    <div>
                      <dt>Phone</dt>
                      <dd>{profile.data.phone || "—"}</dd>
                    </div>
                  </dl>

                  <section className="a-customer-section">
                    <div className="a-customer-section-head">
                      <h3>Addresses</h3>
                      {hasAccess(actor, "customers.update") && (
                        <Button
                          secondary
                          onClick={() => openEditorFrom(profile.data!,null)}
                        >
                          Add address
                        </Button>
                      )}
                    </div>
                    {profile.data.addresses.length ? (
                      <ul className="a-customer-address-list">
                        {profile.data.addresses.map((a) => (
                          <li key={a.id}>
                            <div>
                              <strong>{a.label}</strong>
                              <span>{a.address}</span>
                            </div>
                            {hasAccess(actor, "customers.update") && (
                              <Button
                                secondary
                                onClick={() => openEditorFrom(profile.data!, a)}
                              >
                                Edit address
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="a-support">No addresses saved yet.</p>
                    )}
                  </section>

                  <div className="a-customer-records-grid">
                    <section className="a-customer-record-card">
                      <div className="a-customer-section-head">
                        <h3>Requests &amp; Bookings</h3>
                        {profile.data.requests !== null && (
                          <span className="a-badge">
                            {profile.data.requests.length}
                          </span>
                        )}
                      </div>
                      {profile.data.requests === null ? (
                        <p className="a-support">Request access not assigned.</p>
                      ) : profile.data.requests.length ? (
                        <ul>
                          {profile.data.requests.map((r) => (
                            <li key={r.id}>
                              <strong>{r.reference}</strong>
                              <span>{r.status.replaceAll("_", " ")}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="a-support">None yet.</p>
                      )}
                    </section>

                    <section className="a-customer-record-card">
                      <div className="a-customer-section-head">
                        <h3>Quotations</h3>
                        {profile.data.quotations !== null && (
                          <span className="a-badge">
                            {profile.data.quotations.length}
                          </span>
                        )}
                      </div>
                      {profile.data.quotations === null ? (
                        <p className="a-support">Quotation access not assigned.</p>
                      ) : profile.data.quotations.length ? (
                        <ul>
                          {profile.data.quotations.map((r) => (
                            <li key={r.id}>
                              <strong>{r.number || "Draft"}</strong>
                              <span>
                                {r.versions[0]?.status || "DRAFT"} · BDT{" "}
                                {safeMoney(r.versions[0]?.total)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="a-support">None yet.</p>
                      )}
                    </section>

                    <section className="a-customer-record-card">
                      <div className="a-customer-section-head">
                        <h3>Sales</h3>
                        {profile.data.sales !== null && (
                          <span className="a-badge">
                            {profile.data.sales.length}
                          </span>
                        )}
                      </div>
                      {profile.data.sales === null ? (
                        <p className="a-support">Sales access not assigned.</p>
                      ) : profile.data.sales.length ? (
                        <ul>
                          {profile.data.sales.map((r) => (
                            <li key={r.id}>
                              <strong>{r.reference}</strong>
                              <span>BDT {safeMoney(r.total)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="a-support">None yet.</p>
                      )}
                    </section>

                    <section className="a-customer-record-card">
                      <div className="a-customer-section-head">
                        <h3>Documents</h3>
                        {profile.data.documents !== null && (
                          <span className="a-badge">
                            {profile.data.documents.length}
                          </span>
                        )}
                      </div>
                      {profile.data.documents === null ? (
                        <p className="a-support">Document access not assigned.</p>
                      ) : profile.data.documents.length ? (
                        <ul>
                          {profile.data.documents.map((r) => (
                            <li key={r.id}>
                              <strong>{r.reference || "Draft"}</strong>
                              <span>{r.kind}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="a-support">None yet.</p>
                      )}
                    </section>
                  </div>

                  {hasAccess(actor, "customers.update") && (
                    <form
                      className="a-customer-followup-form"
                      noValidate
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        void save("followup");
                      }}
                    >
                      <h3>Add follow-up</h3>
                      <div className="a-form-grid">
                        <Field wide label="Follow-up Note *">
                          <textarea
                            name="customerFollowupNote"
                            rows={3}
                            maxLength={4000}
                            placeholder="Add a call or visit follow-up note…"
                            value={note}
                            onChange={(e) => {
                              setNote(e.target.value);
                              if (followupError) setFollowupError("");
                            }}
                          />
                        </Field>
                        <Field wide label="Follow-up Date (optional)">
                          <input
                            name="customerFollowupDue"
                            type="datetime-local"
                            value={due}
                            onChange={(e) => {
                              setDue(e.target.value);
                              if (followupError) setFollowupError("");
                            }}
                          />
                        </Field>
                      </div>
                      {followupError && (
                        <p role="alert" className="a-validation">
                          {followupError}
                        </p>
                      )}
                      <div className="a-register-actions">
                        <button
                          type="submit"
                          className="a-button"
                          disabled={busy}
                        >
                          {busy ? "Saving follow-up…" : "Save Follow-up"}
                        </button>
                      </div>
                    </form>
                  )}

                  <section className="a-customer-section">
                    <div className="a-customer-section-head">
                      <h3>Follow-up History</h3>
                      <span className="a-badge">
                        {profile.data.activity.length}
                      </span>
                    </div>
                    {profile.data.activity.length ? (
                      <ul className="a-customer-history-list">
                        {profile.data.activity.map((a) => (
                          <li key={a.id}>
                            <div className="a-customer-history-meta">
                              <span
                                className={`a-status-label ${a.action === "customer.followup" ? "status-brass" : "status-muted"}`}
                              >
                                {ACTIVITY_LABELS[a.action] || a.action}
                              </span>
                              <time dateTime={a.createdAt}>
                                {formatDateTime(a.createdAt)}
                              </time>
                              {a.metadata.dueAt && (
                                <span className="a-status-label status-warn">
                                  Due {formatDateTime(a.metadata.dueAt)}
                                </span>
                              )}
                            </div>
                            {a.metadata.note && (
                              <p className="a-customer-history-note">
                                {a.metadata.note}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="a-support">No follow-up history yet.</p>
                    )}
                  </section>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

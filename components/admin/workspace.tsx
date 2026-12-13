"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { BrandArtwork } from "@/components/site/brand-artwork";
import { company } from "@/lib/public-content";
import { currentCompanySnapshot } from "@/lib/business/company-settings";
import { calculateQuote } from "@/lib/business/finance";
import { emptyQuotation, type QuotationDraft } from "@/lib/business/documents";
import type { DemoDataset, DemoProduct } from "@/lib/business/workspace-data";
import {
  emptyMemo,
  quotationToMemo,
  type SalesDraft,
} from "@/lib/business/sales";
import type { DemoRole } from "@/lib/business/role-matrix";
import { moduleGroups, workspaceModules } from "@/lib/business/modules";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { Button, getFontCss } from "./ui";
import { LocalDraftProvider } from "./local-drafts";
import { Dashboard, type LiveDashboardData } from "./dashboard";
import { DemoRegister, PlannedModule } from "./module-pages";
import {type AccessProfile} from '@/lib/business/access';
import {canAccessAdminProfile} from '@/lib/business/admin-profile';
import {canOpenModule,canonicalModule,connectedModules} from '@/lib/business/workspace-access';
import {AdministrationConfirmationProvider} from "./administration-confirmation";
import {ConfirmDialog, ConfirmDialogProvider} from "./confirm-dialog";
import {notifyUrlTabChange} from "./administration-controls";
import {AdministrationAvatar} from "./administration-avatar";
import type {AccountAvatar} from "@/lib/business/administration";
import {authClient} from '@/lib/auth-client';
import { AdminToast, type AdminToastItem } from "./admin-toast";

const PanelLoading = () => <section className="a-panel a-panel-pad" role="status">Loading workspace module…</section>;
const QuotationEditor = dynamic(() => import("./quotation-editor").then((m) => m.QuotationEditor), { loading: PanelLoading });
const DocumentStudio = dynamic(() => import("./document-studio").then((m) => m.DocumentStudio), { loading: PanelLoading });
const EmailCenter = dynamic(() => import("./email-center").then((m) => m.EmailCenter), { loading: PanelLoading });
const Settings = dynamic(() => import("./settings").then((m) => m.Settings), { loading: PanelLoading });
const ProductManager = dynamic(() => import("./product-manager").then((m) => m.ProductManager), { loading: PanelLoading });
const RolesManager = dynamic(() => import("./roles-manager").then((m) => m.RolesManager), { loading: PanelLoading });
const MemoStudio = dynamic(() => import("./memo-studio").then((m) => m.MemoStudio), { loading: PanelLoading });
const ConnectedContent = dynamic(() => import("./connected-workspace").then((m) => m.ConnectedContent), { loading: PanelLoading });

export function Workspace({
  locale,
  initialSection,
  actor,
  avatar,
  initialDashboard,
  stamp,
}: {
  locale: "en";
  initialSection: string;
  actor?: AccessProfile;
  avatar?: AccountAvatar;
  initialDashboard?: LiveDashboardData;
  stamp?: string;
}) {
  const [section, setSection] = useState(initialSection),
    [prevInitial, setPrevInitial] = useState(initialSection),
    [collapsed, setCollapsed] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false);
  const [dashboardSeed, setDashboardSeed] = useState(initialDashboard);
  if (prevInitial !== initialSection) {
    setPrevInitial(initialSection);
    setSection(initialSection);
    setDashboardSeed(initialDashboard);
  } else if (section !== "dashboard" && dashboardSeed) {
    setDashboardSeed(undefined);
  }
  const [search, setSearch] = useState(""),
    [notice, setToast] = useState<AdminToastItem | null>(null),
    [compactTables, setCompactTables] = useState(false),
    [accountOpen, setAccountOpen] = useState(false),
    [pendingModule, setPendingModule] = useState<string | null>(null),
    [signOutConfirm, setSignOutConfirm] = useState(false),
    [signingOut, setSigningOut] = useState(false);
  function setNotice(message: string) {
    setToast((prev) => (message ? { id: (prev?.id || 0) + 1, message } : null));
  }
  const [expanded, setExpanded] = useState<string[]>(() => {
    const initialGroup = moduleGroups.find((g) =>
      g.modules.some((m) => m.id === initialSection),
    )?.id;
    return Array.from(
      new Set([
        "overview",
        "sales-billing",
        "catalog",
        "reports-admin",
        ...(initialGroup ? [initialGroup] : []),
      ]),
    );
  });
  const [settings, setSettings] = useState(() =>
      currentCompanySnapshot(),
    ),
    [fontCss, setFontCss] = useState("");
  const [dataset] = useState<DemoDataset>(() => ({
    sales: [], products: [], requests: [], quotations: [],
    customers: [], services: [], commercialDocuments: [],
  }));
  const [products, setProducts] = useState<DemoProduct[]>([]);
  const [roles, setRoles] = useState<DemoRole[]>([]),
    [quote, setQuote] = useState<QuotationDraft>(emptyQuotation);
  const [saved, setSaved] = useState<{ name: string; data: QuotationDraft }[]>(
      [],
    ),
    [quoteSource, setQuoteSource] = useState("");
  const [memo, setMemo] = useState<SalesDraft>(() => emptyMemo()),
    [savedMemos, setSavedMemos] = useState<SalesDraft[]>([]);
  const sidebar = useRef<HTMLElement>(null),
    navigationTrigger = useRef<HTMLButtonElement>(null),
    accountTrigger = useRef<HTMLButtonElement>(null),
    accountArea = useRef<HTMLDivElement>(null);
  const active =
      workspaceModules.find((m) => m.id === section) || workspaceModules[0],
    group = moduleGroups.find((g) => g.modules.some((m) => m.id === section))!;
  const administration = ["users", "audit-logs", "settings"].includes(section);
  const staffView = actor?.kind === "STAFF";
  function moduleLabel(module: typeof active) {
    if (staffView && module.id === "email") return "Messages";
    if (staffView && module.id === "requests") return "Requests";
    if (staffView && module.id === "orders") return "Orders";
    return module.label;
  }
  function matchesNavigation(module: typeof active) {
    return (!module.sidebarHidden || staffView) &&
      (!actor || canOpenModule(actor, module.id)) &&
      moduleLabel(module).toLowerCase().includes(search.toLowerCase());
  }
  function navigate(id: string) {
    if(actor&&!canOpenModule(actor,id))return;
    if (id !== section && document.querySelector("[data-unsaved-commercial]")) {
      setPendingModule(id);
      return;
    }
    switchModule(id);
  }
  function switchModule(id: string) {
    setSection(id);
    setMobileOpen(false);
    setSearch("");
    setNotice("");
    setAccountOpen(false);
    history.pushState({ module: id }, "", `/${actor?'admin':'admin-preview'}/${id}`);
    notifyUrlTabChange();
    window.scrollTo(0, 0);
    if (mobileOpen)
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(".a-content h1")
          ?.focus({ preventScroll: true }),
      );
  }
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);
  useEffect(() => {
    sidebar.current
      ?.closest(".a-workspace")
      ?.setAttribute("data-workspace-ready", "true");
    const pop = () => {
      const id =
        location.pathname.split("/").filter(Boolean).at(-1) || "dashboard";
      if (workspaceModules.some((m) => m.id === canonicalModule(id))&&(!actor||canOpenModule(actor,canonicalModule(id)))) setSection(canonicalModule(id));
      else setSection(actor?.kind === "STAFF" ? "requests" : "dashboard");
    };
    function keys(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (
        event.key === "/" &&
        !target.closest("input,textarea,select,[contenteditable]")
      ) {
        const input =
          document.querySelector<HTMLInputElement>(".a-search input");
        if (input?.offsetParent) {
          event.preventDefault();
          input.focus();
        }
      }
      if (event.key === "Escape") {
        if (accountOpen) {
          setAccountOpen(false);
          accountTrigger.current?.focus();
        }
        if (mobileOpen) {
          setMobileOpen(false);
          navigationTrigger.current?.focus();
        }
      }
      if (mobileOpen && event.key === "Tab") {
        const controls = Array.from(
          sidebar.current?.querySelectorAll<HTMLElement>("a,button,input") ||
            [],
        ).filter((el) => el.offsetParent);
        const first = controls[0],
          last = controls.at(-1);
        if (
          !sidebar.current?.contains(document.activeElement) ||
          (!event.shiftKey && document.activeElement === last)
        ) {
          event.preventDefault();
          first?.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
      }
    }
    document.addEventListener("keydown", keys);
    window.addEventListener("popstate", pop);
    return () => {
      document.removeEventListener("keydown", keys);
      window.removeEventListener("popstate", pop);
    };
  }, [mobileOpen, accountOpen, actor]);
  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !accountArea.current?.contains(target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [accountOpen]);
  useEffect(() => {
    let mounted = true;
    void document.fonts.ready.then(() => {
      if (mounted) setFontCss(getFontCss());
    });
    return () => {
      mounted = false;
    };
  }, []);
  function openQuote(id: string) {
    const q = dataset.quotations.find((q) => q.id === id);
    if (!q) return;
    setQuote(structuredClone(q.draft));
    setQuoteSource(q.id);
    navigate("quotations");
  }
  function convert(id: string) {
    try {
      const q = dataset.quotations.find((q) => q.id === id);
      if (!q) throw Error("Select an eligible demo quotation.");
      setMemo(quotationToMemo(q));
      navigate("memo-studio");
      setNotice(
        "Approved demonstration quotation copied to a new memo draft. No sale, payment or inventory event was created.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  function openSale(id: string, kind: "MEMO" | "INVOICE" | "RECEIPT") {
    const sale = dataset.sales.find((s) => s.id === id);
    if (!sale) return;
    setMemo({ ...emptyMemo(kind), client: sale.customer, date: sale.date, items: structuredClone(sale.items), discount: sale.discount, taxPercent: sale.taxPercent, charges: sale.charges, payments: structuredClone(sale.payments) });
    navigate("memo-studio");
  }
  function saveQuote() {
    try {
      calculateQuote(quote);
      if (
        !quote.client.trim() ||
        !quote.items.length ||
        quote.items.some((i) => !i.description.trim())
      )
        throw Error("Enter a client and at least one described item.");
      setSaved([
        ...saved,
        { name: quote.client, data: structuredClone(quote) },
      ]);
      setNotice(
        "Quotation draft saved locally in this tab. No approval or issue was recorded.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  const administrationDescriptions:Record<string,string>={
    users:"Find accounts and manage team access.",
    "audit-logs":"See who made changes and when.",
    settings:"Manage your company profile and review workspace security.",
  };
  const description =
    actor&&administration ? administrationDescriptions[section]
      : actor ? (section==='dashboard'?'Sales, customer demand, collections, and the work ahead.':connectedModules.includes(section)?'Manage your business records. Draft website changes stay private until published.':'This section is currently unavailable for direct updates.') : active.state === "Planned"
      ? `Implementation scheduled for Phase ${active.phase}.`
      : section === "dashboard"
        ? "Sales, customer demand, collections, and the work ahead."
        : section === "memo-studio"
          ? "Create an independent sales memo, invoice, receipt or delivery draft."
          : section === "products"
            ? "Manage a private demonstration catalog without changing the public website."
            : section === "quotations"
              ? "Prepare a considered offer with precise pricing and a clean A4 document."
              : section === "roles" ||
                  section === "permissions" ||
                  section === "root-admin"
                ? "Review responsibilities and permissions before connecting real staff accounts."
                : "Review and prepare work in the isolated development sandbox.";
  const rolePage = [
    "root-admin",
    "users",
    "roles",
    "permissions",
    "staff",
  ].includes(section);
  const registerPage = [
    "customers",
    "requests",
    "quotation-register",
    "sales-memos",
    "invoices",
    "payments",
    "orders",
    "bookings",
    "site-visits",
    "operations",
    "categories",
    "services",
  ].includes(section);
  return (
    <LocalDraftProvider>
      <div
        className={`a-workspace ${actor&&administration ? "a-administration" : ""} ${collapsed ? "a-collapsed" : ""} ${mobileOpen ? "a-mobile-open" : ""}`}
        data-density={compactTables ? "compact" : undefined}
      >
        <AdministrationConfirmationProvider actor={actor} locale={locale}>
        <ConfirmDialogProvider>
        {mobileOpen && (
          <button
            className="a-backdrop"
            aria-label="Close navigation"
            onClick={() => {
              setMobileOpen(false);
              navigationTrigger.current?.focus({ preventScroll: true });
            }}
          />
        )}
        <aside
          ref={sidebar}
          className="a-sidebar"
          aria-label="Business navigation"
        >
          <div className="a-sidebar-header">
            <Link
              className="a-brand"
              href={`/`}
              aria-label="AIA public website"
            >
              <BrandArtwork
                variants={company.logos.header}
                appearance="dark"
                eager
              />
              <span>
                HOME SOLUTIONS<small>BUSINESS WORKSPACE</small>
              </span>
            </Link>
            <button
              className="a-collapse"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              onClick={() => {
                setCollapsed(!collapsed);
                setMobileOpen(false);
              }}
            >
              <Icon name="menu" />
            </button>
            <button
              className="a-drawer-close"
              aria-label="Close navigation"
              onClick={() => {
                setMobileOpen(false);
                navigationTrigger.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          </div>
          <label className="a-mobile-search">
            <Icon name="search" />
            <input
              name="mobileModuleSearch"
              aria-label="Search workspace modules"
              placeholder="Find a module…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="a-sidebar-scroll">
            <nav>
              {moduleGroups.map((g) => {
                const matches = g.modules.filter(matchesNavigation);
                if (!matches.length) return null;
                const open = !!search || expanded.includes(g.id);
                return (
                  <section className="a-nav-section" data-administration-nav={actor&&g.id==="reports-admin"||undefined} key={g.id}>
                    <button
                      className="a-nav-group"
                      aria-expanded={open && !collapsed}
                      title={g.label}
                      onClick={() => {
                        if (collapsed) {
                          setCollapsed(false);
                          setExpanded((current) => current.includes(g.id) ? current : [...current, g.id]);
                          return;
                        }
                        setExpanded(open ? expanded.filter((id) => id !== g.id) : [...expanded, g.id]);
                      }}
                    >
                      <Icon name={g.icon} />
                      <span>{g.label}</span>
                      <Icon
                        name="chevron"
                        className={open ? "a-chevron-open" : ""}
                      />
                    </button>
                    {open && !collapsed && (
                      <div className="a-nav-items">
                        {matches.map((m) => {
                          if(actor&&["users","audit-logs","settings"].includes(m.id))return (
                            <Link key={m.id} href={`/admin/${m.id}`}
                              className={section===m.id?"a-nav-active":undefined} aria-current={section===m.id?"page":undefined}
                              onClick={(event)=>{
                                if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
                                event.preventDefault();
                                navigate(m.id);
                              }}>
                              <Icon name={m.icon}/><span>{m.label}</span>
                            </Link>
                          );
                          const moduleState = actor
                            ? connectedModules.includes(m.id)
                              ? "Connected"
                              : "Unavailable"
                            : m.state;
                          return (
                          <button
                            key={m.id}
                            className={section === m.id ? "a-nav-active" : ""}
                            aria-current={section === m.id ? "page" : undefined}
                            title={`${moduleLabel(m)} · ${moduleState}`}
                            onClick={() => navigate(m.id)}
                          >
                            <Icon name={m.icon} />
                            <span>{moduleLabel(m)}</span>
                            {(actor?!connectedModules.includes(m.id):m.state === "Planned") && (
                              <small
                                className="a-nav-plan"
                                aria-label={actor?'Unavailable':'Planned'}
                              >
                                {actor?'—':'P'}
                              </small>
                            )}
                          </button>
                        );})}
                      </div>
                    )}
                  </section>
                );
              })}
            </nav>
            {search &&
              !workspaceModules.some(matchesNavigation) && (
                <p className="a-nav-no-results">
                  No modules match this search.
                </p>
              )}
          </div>
          <div className="a-sidebar-bottom">
            {!(actor&&administration)&&<>
              <span className="a-chip">{actor?'AUTHENTICATED':'DEVELOPMENT'}</span>
              <p>{actor?'Permission-controlled workspace':'Local workspace tools'}</p>
            </>}
            <Link href={`/`}>
              <Icon name="diagonal" />
              <span>Public website</span>
            </Link>
          </div>
        </aside>
        <div className="a-main">
          <header className="a-topbar">
            <button
              ref={navigationTrigger}
              className="a-mobile-toggle"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => {
                setCollapsed(false);
                setMobileOpen(!mobileOpen);
                if (!mobileOpen)
                  requestAnimationFrame(() =>
                    sidebar.current?.querySelector("a")?.focus(),
                  );
              }}
            >
              <Icon name="menu" />
            </button>
            <div className="a-breadcrumb">
              <span>{group?.label || "Workspace"}</span>
              <Icon name="chevron" />
              <strong>{moduleLabel(active)}</strong>
            </div>
            <label className="a-search">
              <Icon name="search" />
              <input
                name="moduleSearch"
                aria-label="Search workspace modules"
                placeholder="Find a module…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (e.target.value) setCollapsed(false);
                }}
              />
              <kbd>/</kbd>
            </label>
            <div className="a-top-actions" ref={accountArea}>
              <button type="button" className="a-density-toggle" aria-label="Compact tables"
                aria-pressed={compactTables} title="Compact tables" onClick={() => setCompactTables(!compactTables)}>
                <Icon name="layers" />
              </button>
              <ThemeToggle />
              {(!actor || canOpenModule(actor, "notifications")) && <button
                aria-label="Notifications"
                onClick={() => navigate("notifications")}
              >
                <Icon name="bell" />
              </button>}
              <button
                ref={accountTrigger}
                className="a-avatar"
                aria-label="Account information"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen(!accountOpen)}
              >
                {avatar?<AdministrationAvatar person={avatar}/>:"A"}
              </button>
              {accountOpen && (
                <div className="a-popover" role="group" aria-label="Account information">
                  {actor?<>{avatar&&<div className="a-account-identity"><AdministrationAvatar person={avatar}/><strong>{avatar.displayName}</strong></div>}<strong>{actor.root?(administration?'Super Admin':'Root Admin'):actor.roles.join(' · ')}</strong><p>Signed in securely. Your access is based on your assigned role.</p>{canAccessAdminProfile(actor)&&<Link href={`/admin/settings?tab=account`} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();setSection('settings');setAccountOpen(false);history.pushState({module:'settings'},'',`/admin/settings?tab=account`);notifyUrlTabChange();window.scrollTo(0,0);}}>Profile &amp; Security <Icon name="user"/></Link>}<Link href={`/security`}>Account security <Icon name="shield"/></Link><Button secondary onClick={()=>{setAccountOpen(false);setSignOutConfirm(true);}}>Sign out</Button></>:<><strong>Development reviewer</strong>
                  <p>
                    No authenticated staff session is active. Permission changes
                    are local simulations.
                  </p>
                  <Link href={`/login`}>
                    Unified login <Icon name="arrow" />
                  </Link></>}
                </div>
              )}
            </div>
          </header>
          <div className="a-local-banner">
            <Icon name="shield" />
            <strong>{actor?'LIVE BUSINESS WORKSPACE':'DEMO SANDBOX'}</strong>
            <span>
              {actor?'Secure Role-Based Access · Draft changes stay private until published':'Local drafts reset on reload'}
            </span>
          </div>
          <main id="main-content" className="a-content" lang={actor&&administration?"en":undefined}>
            <div className="a-page-heading">
              <div>
                <div className="a-heading-context">
                  <p className="a-overline">AIA BUSINESS PLATFORM</p>
                  {!(actor&&administration)&&<span
                    className={`a-state-tag ${(actor?!connectedModules.includes(section):active.state === "Planned") ? "state-planned" : ""}`}
                  >
                    {actor?(connectedModules.includes(section)?'Connected':'Unavailable'):active.state}
                  </span>}
                </div>
                <h1 tabIndex={-1}>
                  {section === "dashboard"
                    ? "Executive overview"
                    : moduleLabel(active)}
                </h1>
                {!['requests','consultations','bookings','site-visits','inventory','products'].includes(section)&&<p>{description}</p>}
              </div>
              {section === "dashboard" && (
                <div className="a-heading-actions">
                  {(!actor||canOpenModule(actor,'products'))&&<Button secondary onClick={() => navigate("products")}>
                    <Icon name="box" />
                    Products
                  </Button>}
                  <Button disabled={!!actor&&!canOpenModule(actor,'memo-studio')} onClick={() => navigate("memo-studio")}>
                    <Icon name="plus" />
                    Create memo
                  </Button>
                </div>
              )}
            </div>
            <AdminToast toast={notice} onDismiss={() => setNotice("")} />
            {actor ? <ConnectedContent locale={locale} actor={actor} section={section} notify={setNotice} initialDashboard={dashboardSeed}/> : active.state === "Planned" ? (
              <PlannedModule module={active} />
            ) : (
              <>
                {[
                  "dashboard",
                  "sales-analytics",
                  "product-performance",
                ].includes(section) && (
                  <Dashboard
                    navigate={navigate}
                    dataset={dataset}
                    products={products}
                  />
                )}
                {["products", "inventory", "private-pricing"].includes(
                  section,
                ) && (
                  <ProductManager
                    products={products}
                    setProducts={setProducts}
                    mode={section}
                    notify={setNotice}
                  />
                )}
                {rolePage && (
                  <RolesManager
                    roles={roles}
                    setRoles={setRoles}
                    notify={setNotice}
                  />
                )}
                {registerPage && (
                  <DemoRegister
                    section={section}
                    dataset={dataset}
                    products={products}
                    openQuote={openQuote}
                    convert={convert}
                    openSale={openSale}
                  />
                )}
                {section === "memo-studio" && (
                  <MemoStudio
                    stamp={stamp}
                    draft={memo}
                    setDraft={setMemo}
                    company={settings}
                    fontCss={fontCss}
                    dataset={dataset}
                    products={products}
                    saved={savedMemos}
                    setSaved={setSavedMemos}
                    notify={setNotice}
                  />
                )}
                {section === "quotations" && (
                  <>
                    <div className="a-quotation-sources">
                      <label>
                        Review a demo quotation{" "}
                        <select
                          value={quoteSource}
                          onChange={(e) => {
                            const q = dataset.quotations.find(
                              (q) => q.id === e.target.value,
                            );
                            if (q) {
                              setQuote(structuredClone(q.draft));
                              setQuoteSource(q.id);
                            }
                          }}
                        >
                          <option value="">
                            Manual / external client draft
                          </option>
                          {dataset.quotations.map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.id} · {q.status} · DEMO
                            </option>
                          ))}
                        </select>
                      </label>
                      {quoteSource && (
                        <Button
                          secondary
                          onClick={() => {
                            const q = dataset.quotations.find(
                              (q) => q.id === quoteSource,
                            );
                            if (
                              !q ||
                              JSON.stringify(quote) !== JSON.stringify(q.draft)
                            )
                              return setNotice(
                                "Local quotation edits have no approval. Reload an approved demo source before conversion.",
                              );
                            convert(quoteSource);
                          }}
                        >
                          <Icon name="swap" />
                          Create memo from source
                        </Button>
                      )}
                    </div>
                    <QuotationEditor
                      stamp={stamp}
                      quote={quote}
                      setQuote={setQuote}
                      company={settings}
                      locale={locale}
                      fontCss={fontCss}
                      saved={saved}
                      save={saveQuote}
                      notify={setNotice}
                    />
                  </>
                )}
                {section === "documents" && (
                  <DocumentStudio
                    company={settings}
                    fontCss={fontCss}
                    notify={setNotice}
                  />
                )}
                {section === "email" && (
                  <EmailCenter company={settings} notify={setNotice} />
                )}
                {section === "settings" && (
                  <Settings
                    settings={settings}
                    apply={(next) => {
                      setSettings(next);
                      setNotice(
                        "Company details applied to new previews in this tab. Historical issued documents and the public website are unchanged.",
                      );
                    }}
                  />
                )}
              </>
            )}
          </main>
          <footer className="a-workspace-footer">
            <span>AIA Home Solutions BD · Business workspace</span>
            <span>{actor?(administration?'Administration':'Connected CMS · Restricted operations'):'Phase A.1 · Local review'}</span>
          </footer>
        </div>
        <ConfirmDialog
          open={pendingModule !== null}
          title="Leave this document?"
          message="Your unsaved editor changes will be lost."
          confirmLabel="Leave without saving"
          cancelLabel="Keep editing"
          variant="danger"
          onCancel={() => setPendingModule(null)}
          onConfirm={() => {
            if (pendingModule) switchModule(pendingModule);
            setPendingModule(null);
          }}
        />
        <ConfirmDialog
          open={signOutConfirm}
          title="Sign out of Business Workspace?"
          message="Are you sure you want to sign out of the Business Workspace?"
          confirmLabel="Sign out"
          variant="danger"
          busy={signingOut}
          onCancel={() => {
            if (!signingOut) setSignOutConfirm(false);
          }}
          onConfirm={() => {
            setSigningOut(true);
            void authClient
              .signOut()
              .then((result) => {
                if (result.error) {
                  setNotice("Sign out failed. Please try again.");
                  setSigningOut(false);
                  setSignOutConfirm(false);
                } else {
                  location.replace(
                    new URL(`/login`, location.origin).href,
                  );
                }
              })
              .catch(() => {
                setNotice("Sign out failed. Please try again.");
                setSigningOut(false);
                setSignOutConfirm(false);
              });
          }}
        />
        </ConfirmDialogProvider>
        </AdministrationConfirmationProvider>
      </div>
    </LocalDraftProvider>
  );
}

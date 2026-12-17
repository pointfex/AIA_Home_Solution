"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
import { workspaceModules } from "@/lib/business/modules";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { Button, getFontCss } from "./ui";
import { LocalDraftProvider } from "./local-drafts";
import { Dashboard, type LiveDashboardData } from "./dashboard";
import { DemoRegister, PlannedModule } from "./module-pages";
import { CommercialTabs } from "./commercial-tabs";
import {type AccessProfile} from '@/lib/business/access';
import {canAccessAdminProfile} from '@/lib/business/admin-profile';
import {canOpenModule,canonicalModule,connectedModules} from '@/lib/business/workspace-access';
import {reportModules,type BusinessReportOverview} from '@/lib/business/reporting';
import {AdministrationConfirmationProvider} from "./administration-confirmation";
import {ConfirmDialog, ConfirmDialogProvider} from "./confirm-dialog";
import {notifyUrlTabChange} from "./administration-controls";
import {AdministrationAvatar} from "./administration-avatar";
import type {AccountAvatar} from "@/lib/business/administration";
import {authClient} from '@/lib/auth-client';
import {clearAdminApiCache} from '@/lib/admin/api-cache';
import { AdminToast, type AdminToastItem } from "./admin-toast";
import type { InfoPageKey } from "@/lib/info-routes";

const infoRoutePages = [
  { page: "info", slug: "overview", label: "Info Landing", icon: "globe" },
  { page: "about", slug: "about", label: "About Us", icon: "architecture" },
  { page: "our-team", slug: "our-team", label: "Our Team", icon: "users" },
  { page: "certificate", slug: "certificate", label: "Certificate Page", icon: "clipboard" },
  { page: "terms", slug: "terms", label: "Terms & Conditions", icon: "file" },
  { page: "privacy", slug: "privacy", label: "Privacy Policy", icon: "lock" },
  { page: "return-policy", slug: "returns", label: "Return Policy", icon: "swap" },
] as const satisfies readonly { page: InfoPageKey; slug: string; label: string; icon: Parameters<typeof Icon>[0]["name"] }[];
const infoSidebarPages = infoRoutePages.filter((item) => item.page !== "certificate");

function infoPageFromRoute(slug?: string): InfoPageKey | undefined {
  return infoRoutePages.find((item) => item.slug === slug)?.page;
}

const PanelLoading = () => <section className="a-panel a-panel-pad" role="status">Loading workspace module…</section>;
const QuotationEditor = dynamic(() => import("./quotation-editor").then((m) => m.QuotationEditor), { loading: PanelLoading });
const DocumentStudio = dynamic(() => import("./document-studio").then((m) => m.DocumentStudio), { loading: PanelLoading });
const Settings = dynamic(() => import("./settings").then((m) => m.Settings), { loading: PanelLoading });
const ProductManager = dynamic(() => import("./product-manager").then((m) => m.ProductManager), { loading: PanelLoading });
const RolesManager = dynamic(() => import("./roles-manager").then((m) => m.RolesManager), { loading: PanelLoading });
const MemoStudio = dynamic(() => import("./memo-studio").then((m) => m.MemoStudio), { loading: PanelLoading });
const ConnectedContent = dynamic(() => import("./connected-workspace").then((m) => m.ConnectedContent), { loading: PanelLoading });
const sidebarGroupDefinitions = [
  { id: "overview", label: "Overview", icon: "dashboard", modules: ["dashboard", "profile", "notifications", "activities"], subgroups: [] },
  { id: "sales-finance", label: "Sales & Finance", icon: "wallet", modules: ["customers", "requests", "sales-documents", "quotation-register", "sales-memos", "invoices", "returns", "consultations", "bookings", "site-visits", "orders", "payments", "quotations", "memo-studio", "documents"], subgroups: [
    { label: "Customers & Leads", modules: ["customers", "requests", "consultations"] },
    { label: "Billing & Accounts", modules: ["sales-documents", "quotation-register", "sales-memos", "invoices", "returns", "bookings", "site-visits", "orders", "payments", "quotations", "memo-studio", "documents"] },
  ] },
  { id: "products-services", label: "Products & Services", icon: "box", modules: ["products", "categories", "inventory", "services", "collections", "private-pricing", "service-categories", "product-service-mapping"], subgroups: [] },
  { id: "website", label: "Website", icon: "globe", modules: ["homepage", "footer", "projects", "clients", "partners", "reviews", "certificates", "info", "contact", "navigation", "translations"], subgroups: [
    { label: "Layout", modules: ["homepage", "footer", "navigation"] },
    { label: "Portfolio & Proof", modules: ["projects", "clients", "partners", "reviews", "certificates"] },
    { label: "Company Pages", modules: ["info", "contact", "translations"] },
  ] },
  { id: "careers-group", label: "Careers", icon: "user", modules: ["careers", "applications"], subgroups: [] },
  { id: "administration", label: "Administration", icon: "shield", modules: ["exports", "users", "audit-logs", "settings", "sales-analytics", "quotation-analytics", "customer-analytics", "product-performance", "service-performance", "staff-activity", "financial-reports", "operations"], subgroups: [
    { label: "Insights & Comms", modules: ["exports", "sales-analytics", "quotation-analytics", "customer-analytics", "product-performance", "service-performance", "financial-reports"] },
    { label: "Access & Settings", modules: ["users", "audit-logs", "settings", "staff-activity", "operations"] },
  ] },
] as const;
const sidebarModuleIds = sidebarGroupDefinitions.flatMap((group) => group.modules);
const sidebarModuleIdSet = new Set<string>(sidebarModuleIds);
const sidebarInfoPageIds = infoSidebarPages.map((item) => item.page);
const sidebarInfoPageIdSet = new Set<InfoPageKey>(sidebarInfoPageIds);
const invalidSidebarInfoPages = sidebarInfoPageIds.length !== 6 || sidebarInfoPageIdSet.size !== 6 ||
  infoRoutePages.length !== 7 || sidebarInfoPageIdSet.has("certificate") ||
  new Set(infoRoutePages.map((item) => item.slug)).size !== 7 || !sidebarGroupDefinitions.some((group) =>
    group.id === "website" && group.subgroups.some((subgroup) => subgroup.label === "Company Pages" && subgroup.modules.includes("info")));
const invalidSidebarSubgroups = sidebarGroupDefinitions.some((group) => {
  if (group.subgroups.length === 0) return false;
  const subgroupIds = group.subgroups.flatMap((subgroup) => subgroup.modules);
  const subgroupIdSet = new Set<string>(subgroupIds);
  return subgroupIds.length !== group.modules.length || subgroupIdSet.size !== group.modules.length || group.modules.some((id) => !subgroupIdSet.has(id));
});
if (sidebarModuleIds.length !== workspaceModules.length || sidebarModuleIdSet.size !== workspaceModules.length || workspaceModules.some((module) => !sidebarModuleIdSet.has(module.id)) || invalidSidebarSubgroups || invalidSidebarInfoPages) {
  throw new Error("Admin sidebar groups must include every workspace module exactly once.");
}
const sidebarGroups = sidebarGroupDefinitions.map((group) => ({
  ...group,
  modules: group.modules.map((id) => workspaceModules.find((module) => module.id === id)!),
}));

function SidebarModuleIcon({ moduleId, icon }: { moduleId: string; icon: Parameters<typeof Icon>[0]["name"] }) {
  const custom: Record<string, ReactNode> = {
    projects: <><path d="M3 7h7l2 2h9v11H3z"/><path d="M3 7V4h7l2 2"/><path d="M7 12h4m-4 3h8"/></>,
    clients: <><path d="M3 21V7l9-4 9 4v14M2 21h20"/><path d="M8 10h2m4 0h2m-8 4h2m4 0h2m-5 7v-4h2v4"/><path d="m17 6 1.2 1.2L20 5.5"/></>,
    "info-about": <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
    "info-terms": <><path d="M5 3h14v18H5z"/><path d="M8 7h8m-8 4h8m-8 4h5"/></>,
    "info-our-team": <><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-5a5 5 0 0 1 5 5"/></>,
    footer: <><path d="M3 4h18v16H3z"/><path d="M3 14h18m-10 0v6m4-6v6"/></>,
    translations: <><path d="M3 5h12M9 3v2m5 0c-.7 4.4-4 8-8 10m0-6c1.4 2.6 4.2 4.6 7 5.5M14 19l3.5-9 3.5 9m-5.8-3h4.6"/></>,
    partners: <><path d="m7 12 3-3 4 1 3-2 3 3-5 5-3 1-3-2-3-3 2-2Z"/><path d="m9 11 3 2 3-1M4 10l3-3 3 1m7 0 2-2 2 2m-14 6-2 2 3 3 2-2m7-1 2 2 3-3-2-2"/></>,
    requests: <><path d="M4 5h16v12H9l-5 4V5Z"/><path d="M8 9h8m-8 4h5"/></>,
    "quotation-register": <><path d="M5 3h14v18H5z"/><path d="M8 8h3m2 0h3M8 13h8m-8 4h8"/><path d="M9 8h.01"/></>,
    inventory: <><path d="m3 7 9-4 9 4-9 4-9-4Z"/><path d="m3 12 9 4 9-4m-18 5 9 4 9-4"/></>,
    reviews: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>,
    info: <><path d="M5 2h9l5 5v15H5z"/><path d="M14 2v5h5M8 12h8m-8 4h8"/></>,
    careers: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11-1v3h4v-3"/></>,
    applications: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3.5h6M8 10h8m-8 4h5m1 3 1.5 1.5L19 15"/></>,
  };
  const shape = custom[moduleId];
  return shape ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg> : <Icon name={icon}/>;
}

export function Workspace({
  locale,
  initialSection,
  initialInfoPage,
  actor,
  avatar,
  initialDashboard,
  initialReports,
  stamp,
}: {
  locale: "en";
  initialSection: string;
  initialInfoPage?: InfoPageKey;
  actor?: AccessProfile;
  avatar?: AccountAvatar;
  initialDashboard?: LiveDashboardData;
  initialReports?: BusinessReportOverview;
  stamp?: string;
}) {
  const pathname = usePathname();
  const pathSegments = pathname.split("/").filter(Boolean);
  const routeModule = pathSegments.at(-2) === "info" ? "info" : canonicalModule(pathSegments.at(-1) || initialSection);
  // Sidebar history updates and repeated Next Link visits must select the same module.
  const routeSection = workspaceModules.some((module) => module.id === routeModule) && (!actor || canOpenModule(actor, routeModule)) ? routeModule : initialSection;
  const [section, setSection] = useState(routeSection),
    [prevInitial, setPrevInitial] = useState(routeSection),
    [collapsed, setCollapsed] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false);
  const [infoPage, setInfoPage] = useState<InfoPageKey>(initialInfoPage ?? "info");
  const [liveAvatar, setLiveAvatar] = useState<AccountAvatar | undefined>(avatar);
  const [dashboardSeed, setDashboardSeed] = useState(initialDashboard);
  if (prevInitial !== routeSection) {
    setPrevInitial(routeSection);
    setSection(routeSection);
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
  const sidebarSection = prevInitial !== routeSection ? routeSection : section;
  const activeSidebarGroup = sidebarGroups.find((g) => g.modules.some((m) => m.id === sidebarSection));
  const [expanded, setExpanded] = useState<string[]>(() => {
    const initialGroup = sidebarGroups.find((g) => g.modules.some((m) => m.id === routeSection))?.id;
    return Array.from(new Set(["overview", ...(initialGroup ? [initialGroup] : [])]));
  });
  if (prevInitial !== routeSection && activeSidebarGroup && !expanded.includes(activeSidebarGroup.id)) {
    setExpanded((current) => [...current, activeSidebarGroup.id]);
  }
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
    group = sidebarGroups.find((g) => g.modules.some((m) => m.id === section))!;
  const administration = ["users", "audit-logs", "settings"].includes(section);
  const staffView = actor?.kind === "STAFF";
  function moduleLabel(module: typeof active) {
    if (module.id === "info") return infoRoutePages.find((item) => item.page === infoPage)?.label ?? "Info Landing";
    if (staffView && module.id === "requests") return "Requests";
    if (staffView && module.id === "orders") return "Orders";
    return module.label;
  }
  function sidebarModuleLabel(module: typeof active) {
    if (module.id === "info") return infoSidebarPages[0].label;
    if (module.id === "categories") return "Categories";
    if (module.id === "applications") return "Applications";
    return moduleLabel(module);
  }
  function sidebarModuleIcon(module: typeof active) {
    const icons: Partial<Record<typeof active.id, typeof active.icon>> = {
      customers: "users",
      requests: "mail",
      "quotation-register": "file",
      "sales-memos": "receipt",
      invoices: "wallet",
      returns: "swap",
      products: "box",
      categories: "folder",
      inventory: "camera",
      services: "controls",
      homepage: "layers",
      footer: "down",
      projects: "folder",
      clients: "architecture",
      partners: "layers",
      reviews: "spark",
      certificates: "shield",
      info: "globe",
      contact: "phone",
      careers: "calendar",
      applications: "user",
      exports: "chart",
      users: "lock",
      "audit-logs": "activity",
      settings: "settings",
    };
    return icons[module.id] ?? module.icon;
  }
  function matchesNavigation(module: typeof active) {
    return (!module.sidebarHidden || staffView) &&
      (!actor || canOpenModule(actor, module.id)) &&
      sidebarModuleLabel(module).toLowerCase().includes(search.toLowerCase());
  }
  function renderNavigationModule(module: typeof active) {
    if (module.id === "info") {
      return renderInfoPageNavigation(infoSidebarPages[0]);
    }
    if (actor && ["users", "audit-logs", "settings"].includes(module.id)) return (
      <Link key={module.id} href={`/admin/${module.id}`}
        className={section === module.id ? "a-nav-active" : undefined} aria-current={section === module.id ? "page" : undefined}
        title={collapsed ? sidebarModuleLabel(module) : undefined} aria-label={sidebarModuleLabel(module)}
        onClick={(event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          navigate(module.id);
        }}>
        <SidebarModuleIcon moduleId={module.id} icon={sidebarModuleIcon(module)} /><span>{sidebarModuleLabel(module)}</span>
      </Link>
    );
    const moduleState = actor
      ? connectedModules.includes(module.id) ? "Connected" : "Unavailable"
      : module.state;
    return (
      <button key={module.id}
        className={section === module.id ? "a-nav-active" : ""}
        aria-current={section === module.id ? "page" : undefined}
        aria-label={`${sidebarModuleLabel(module)} · ${moduleState}`}
        title={collapsed ? `${sidebarModuleLabel(module)} · ${moduleState}` : undefined}
        onClick={() => navigate(module.id)}>
        <SidebarModuleIcon moduleId={module.id} icon={sidebarModuleIcon(module)} />
        <span>{sidebarModuleLabel(module)}</span>
        {(actor ? !connectedModules.includes(module.id) : module.state === "Planned") && (
          <small className="a-nav-plan" aria-label={actor ? "Unavailable" : "Planned"}>{actor ? "—" : "P"}</small>
        )}
      </button>
    );
  }
  function renderInfoPageNavigation(page: (typeof infoSidebarPages)[number]) {
    const selected = section === "info" && infoPage === page.page;
    const label = page.label;
    return <Link key={page.page} href={`/${actor ? "admin" : "admin-preview"}/info/${page.slug}`}
      className={selected ? "a-nav-active" : undefined}
      aria-current={selected ? "page" : undefined}
      aria-label={label}
      title={collapsed ? label : undefined}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigateInfoPage(page.page);
      }}>
      <SidebarModuleIcon moduleId={`info-${page.page}`} icon={page.icon} /><span>{label}</span>
    </Link>;
  }
  function navigateInfoPage(page: InfoPageKey) {
    if (actor && !canOpenModule(actor, "info")) return;
    if (section !== "info" && document.querySelector("[data-unsaved-commercial]")) {
      setPendingModule("info");
      return;
    }
    setSection("info");
    setInfoPage(page);
    setExpanded((current) => current.includes("website") ? current : [...current, "website"]);
    setMobileOpen(false);
    setSearch("");
    setNotice("");
    setAccountOpen(false);
    const route = infoRoutePages.find((item) => item.page === page) ?? infoRoutePages[0];
    history.pushState({ module: "info", infoPage: page }, "", `/${actor ? "admin" : "admin-preview"}/info/${route.slug}`);
    notifyUrlTabChange();
    window.scrollTo(0, 0);
    if (mobileOpen) requestAnimationFrame(() => document.querySelector<HTMLElement>(".a-content h1")?.focus({ preventScroll: true }));
  }
  function navigate(id: string) {
    if (id === "info") {
      navigateInfoPage(infoPage);
      return;
    }
    if(actor&&!canOpenModule(actor,id))return;
    if (id !== section && document.querySelector("[data-unsaved-commercial]")) {
      setPendingModule(id);
      return;
    }
    switchModule(id);
  }
  function switchModule(id: string) {
    const kind = id === "quotation-register" || actor && id === "quotations" ? "quotation" : id === "sales-memos" || actor && id === "memo-studio" ? "memo" : id === "invoices" ? "invoice" : "";
    const target = kind ? "sales-documents" : id;
    setSection(target);
    const activeGroup = sidebarGroups.find((g) => g.modules.some((module) => module.id === target));
    if (activeGroup) setExpanded((current) => current.includes(activeGroup.id) ? current : [...current, activeGroup.id]);
    setMobileOpen(false);
    setSearch("");
    setNotice("");
    setAccountOpen(false);
    history.pushState({ module: target }, "", `/${actor?'admin':'admin-preview'}/${target}${kind ? `?kind=${kind}` : ""}`);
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
      const pathSegments = location.pathname.split("/").filter(Boolean);
      const leaf = pathSegments.at(-1) || "dashboard";
      const infoRouteIndex = pathSegments.lastIndexOf("info");
      const nextInfoPage = infoRouteIndex === pathSegments.length - 2 ? infoPageFromRoute(leaf) : undefined;
      const id = nextInfoPage ? "info" : canonicalModule(leaf);
      const nextSection = workspaceModules.some((m) => m.id === id)&&(!actor||canOpenModule(actor,id))
        ? id
        : actor?.kind === "STAFF" ? "requests" : "dashboard";
      setSection(nextSection);
      if (nextInfoPage && nextSection === "info") setInfoPage(nextInfoPage);
      const activeGroup = sidebarGroups.find((g) => g.modules.some((module) => module.id === nextSection));
      if (activeGroup) setExpanded((current) => current.includes(activeGroup.id) ? current : [...current, activeGroup.id]);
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
      if (signOutConfirm) return;
      const target = event.target as Node | null;
      if (target && !accountArea.current?.contains(target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [accountOpen, signOutConfirm]);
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
      : section==='exports'||Object.hasOwn(reportModules,section) ? 'Committed, non-demo business records in BDT, grouped by explicit UTC date boundaries.'
      : actor ? (section==='dashboard'?'Sales, customer demand, collections, and the work ahead.':section==='sales-documents'?'Prepare quotations, sales memos, and invoices in one place.':section==='orders'?'Track recorded customer orders, totals, and delivery progress.':section==='profile'?'Update your profile photo and display name.':connectedModules.includes(section)?'Manage your business records. Draft website changes stay private until published.':'This section is currently unavailable for direct updates.') : active.state === "Planned"
      ? `Implementation scheduled for Phase ${active.phase}.`
      : section === "dashboard"
        ? "Sales, customer demand, collections, and the work ahead."
        : section === "sales-documents"
          ? "Review quotations, sales memos, and invoices in one place. This preview uses local demonstration data."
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
              {sidebarGroups.map((g) => {
                const matches = g.modules.filter(matchesNavigation);
                const infoMatches = g.id === "website" && (!actor || canOpenModule(actor, "info"))
                  ? infoSidebarPages.filter((item) => !search || item.label.toLowerCase().includes(search.toLowerCase()))
                  : [];
                if (!matches.length && !infoMatches.length) return null;
                const open = !!search || expanded.includes(g.id);
                return (
                  <section className="a-nav-section" key={g.id}>
                    {!collapsed && <button
                      className="a-nav-group"
                      aria-expanded={open}
                      title={g.label}
                      onClick={() => setExpanded(open ? expanded.filter((id) => id !== g.id) : [...expanded, g.id])}
                    >
                      <Icon name={g.icon} />
                      <span>{g.label}</span>
                      <Icon name="chevron" className={open ? "a-chevron-open" : ""} />
                    </button>}
                    {((open && !collapsed) || collapsed) && (
                      <div className={`a-nav-items${collapsed ? " a-nav-icons-only" : ""}`}>
                        {g.subgroups.length ? g.subgroups.map((subgroup) => {
                          const subgroupModules = matches.filter((module) => (subgroup.modules as readonly string[]).includes(module.id));
                          const subgroupInfoPages = subgroup.label === "Company Pages" ? infoMatches : [];
                          if (!subgroupModules.length && !subgroupInfoPages.length) return null;
                          return <div className="a-nav-subgroup" key={subgroup.label}>
                            <p className="a-nav-subgroup-label">{subgroup.label}</p>
                            {subgroup.label === "Company Pages"
                              ? <>{subgroupInfoPages.map(renderInfoPageNavigation)}{subgroupModules.filter((module) => module.id !== "info").map(renderNavigationModule)}</>
                              : subgroupModules.map(renderNavigationModule)}
                          </div>;
                        }) : matches.map(renderNavigationModule)}
                      </div>
                    )}
                  </section>
                );
              })}
            </nav>
            {search &&
              !workspaceModules.some(matchesNavigation) && !infoSidebarPages.some((item) => item.label.toLowerCase().includes(search.toLowerCase())) && (
                <p className="a-nav-no-results">
                  No modules match this search.
                </p>
              )}
          </div>
          <div className="a-sidebar-bottom">
            {!actor&&<>
              <span className="a-chip">DEVELOPMENT</span>
              <p>Local workspace tools</p>
            </>}
            <Link href={`/`} title="Public website" aria-label="Public website">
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
                {liveAvatar?<AdministrationAvatar person={liveAvatar}/>:"A"}
              </button>
              {accountOpen && (
                <div className="a-popover" role="group" aria-label="Account information">
                  {actor ? <>
                    <div className="a-popover-identity">
                      <div className="a-account-identity">
                        {liveAvatar && <AdministrationAvatar person={liveAvatar} />}
                        <div><strong>{liveAvatar?.displayName || "Workspace account"}</strong><span>{company.name}</span></div>
                      </div>
                      <span className="a-popover-role">{actor.root ? administration ? "Super Admin" : "Root Admin" : actor.roles.join(" · ")}</span>
                    </div>
                    <p>Signed in securely. Your access is based on your assigned role.</p>
                    {canAccessAdminProfile(actor) ? <Link className="a-popover-link" href={`/admin/settings?tab=account`} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();setSection('settings');setExpanded(current=>current.includes('administration')?current:[...current,'administration']);setAccountOpen(false);history.pushState({module:'settings'},'',`/admin/settings?tab=account`);notifyUrlTabChange();window.scrollTo(0,0);}}><Icon name="user"/><span>Profile &amp; Security</span></Link> : <Link className="a-popover-link" href={`/admin/profile`} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate('profile');}}><Icon name="user"/><span>My Profile</span></Link>}
                    {canAccessAdminProfile(actor) && <Link className="a-popover-link" href={`/security`}><Icon name="shield"/><span>Account security</span></Link>}
                    <div className="a-popover-signout"><Button secondary onClick={()=>setSignOutConfirm(true)}><Icon name="diagonal"/><span>Sign out</span></Button></div>
                  </> : <><strong>Development reviewer</strong>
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
                {section!=='exports'&&!['requests','consultations','bookings','site-visits','inventory','products'].includes(section)&&<p>{description}</p>}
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
            {actor ? <ConnectedContent locale={locale} actor={actor} section={section} notify={setNotice} initialDashboard={dashboardSeed} initialReports={initialReports} infoPage={infoPage} onAvatarChange={setLiveAvatar}/> : active.state === "Planned" ? (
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
                {registerPage && !["quotation-register", "sales-memos", "invoices"].includes(section) && (
                  <DemoRegister
                    section={section}
                    dataset={dataset}
                    products={products}
                    openQuote={openQuote}
                    convert={convert}
                    openSale={openSale}
                  />
                )}
                {(["sales-documents", "quotation-register", "sales-memos", "invoices"].includes(section)) && <CommercialTabs initialSection={section}>
                  {tab => <DemoRegister section={tab} dataset={dataset} products={products} openQuote={openQuote} convert={convert} openSale={openSale} />}
                </CommercialTabs>}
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
          title="Sign out of your account?"
          message="Are you sure you want to sign out? You will need to sign in again to access your workspace."
          confirmLabel="Sign Out"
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
                  clearAdminApiCache();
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

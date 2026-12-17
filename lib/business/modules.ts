import type { IconName } from "../../components/ui/icon";

export type ModuleState = "Local tool" | "Demo view" | "Planned";
export type WorkspaceModule = {
  id: string;
  label: string;
  icon: IconName;
  state: ModuleState;
  phase: "A.1" | "B" | "C" | "D";
  sidebarHidden?: boolean;
};
type Group = {
  id: string;
  label: string;
  icon: IconName;
  modules: WorkspaceModule[];
};
const m = (
  id: string,
  label: string,
  icon: IconName,
  state: ModuleState = "Planned",
  phase: WorkspaceModule["phase"] = "D",
  sidebarHidden = false,
): WorkspaceModule => ({
  id,
  label,
  icon,
  state,
  phase,
  ...(sidebarHidden ? { sidebarHidden: true } : {}),
});
export const moduleGroups: Group[] = [
  {
    id: "overview",
    label: "Overview",
    icon: "dashboard",
    modules: [
      m("dashboard", "Dashboard", "dashboard", "Demo view", "A.1"),
      m("tasks", "Tasks", "clipboard"),
      m("notifications", "Notifications", "bell", "Planned", "D", true),
      m("activities", "Activities", "activity", "Planned", "D", true),
    ],
  },
  {
    id: "sales-billing",
    label: "Sales & Billing",
    icon: "wallet",
    modules: [
      m("customers", "Customers (CRM)", "users", "Demo view", "A.1"),
      m("requests", "Messages & Requests", "clipboard", "Demo view", "A.1"),
      m("sales-documents", "Sales Documents", "file", "Demo view", "A.1"),
      m("quotation-register", "Quotations", "file", "Demo view", "A.1", true),
      m("sales-memos", "Sales Memos", "receipt", "Demo view", "A.1", true),
      m("invoices", "Invoices & Payments", "file", "Demo view", "A.1", true),
      m("returns", "Returns & Credits", "swap"),
      m("consultations", "Consultations", "calendar", "Planned", "D", true),
      m("bookings", "Service Bookings", "calendar", "Demo view", "A.1", true),
      m("site-visits", "Site Visits", "pin", "Demo view", "A.1", true),
      m("orders", "Orders & Sales", "box", "Demo view", "A.1", true),
      m("payments", "Payments & Receipts", "wallet", "Demo view", "A.1", true),
      m("quotations", "Quotation Studio", "file", "Local tool", "A.1", true),
      m("memo-studio", "Memo & Invoice Studio", "receipt", "Local tool", "A.1", true),
      m("documents", "Document Studio", "file", "Local tool", "A.1", true),
    ],
  },
  {
    id: "catalog",
    label: "Catalog & Services",
    icon: "box",
    modules: [
      m("products", "Products", "box", "Local tool", "A.1"),
      m("categories", "Product Categories", "folder", "Demo view", "A.1"),
      m("inventory", "Inventory", "box", "Local tool", "A.1"),
      m("services", "Services", "controls", "Demo view", "A.1"),
      m("collections", "Collections", "layers", "Planned", "D", true),
      m("private-pricing", "Private Pricing", "wallet", "Local tool", "A.1", true),
      m("service-categories", "Service Categories", "folder", "Planned", "D", true),
      m("product-service-mapping", "Product–Service Links", "swap", "Planned", "D", true),
    ],
  },
  {
    id: "content",
    label: "Website & CMS",
    icon: "globe",
    modules: [
      m("homepage", "Homepage", "globe"),
      m("projects", "Projects", "architecture"),
      m("clients", "Clients", "users"),
      m("partners", "Partners", "layers"),
      m("info", "Info Pages", "file"),
      m("contact", "Contact Info", "file"),
      m("reviews", "Customer Reviews", "clipboard"),
      m("certificates", "Certificates", "shield"),
      m("footer", "Footer", "file"),
      m("navigation", "Navigation", "menu", "Planned", "D", true),
      m("translations", "Website Content", "globe", "Planned", "D", true),
    ],
  },
  {
    id: "careers-group",
    label: "Careers",
    icon: "clipboard",
    modules: [
      m("careers", "Job Postings", "users"),
      m("applications", "Job Applications", "users"),
    ],
  },
  {
    id: "reports-admin",
    label: "Reports & Admin",
    icon: "shield",
    modules: [
      m("exports", "Reports & Analytics", "chart", "Demo view", "A.1"),
      m("email", "Email Center", "mail", "Local tool", "A.1"),
      m("users", "Users & Team", "users", "Demo view", "A.1"),
      m("audit-logs", "Activity Log", "activity", "Planned", "B"),
      m("settings", "Business Settings", "settings", "Local tool", "A.1"),
      m("sales-analytics", "Sales Analytics", "chart", "Demo view", "A.1", true),
      m("quotation-analytics", "Quotation Analytics", "chart", "Planned", "D", true),
      m("customer-analytics", "Customer Analytics", "users", "Planned", "D", true),
      m(
        "product-performance",
        "Product Performance",
        "chart",
        "Demo view",
        "A.1",
        true,
      ),
      m("service-performance", "Service Performance", "chart", "Planned", "D", true),
      m("staff-activity", "Staff Activity", "activity", "Planned", "D", true),
      m("financial-reports", "Financial Reports", "wallet", "Planned", "D", true),
      m("operations", "Visits & Locations", "pin", "Planned", "D", true),
      m("templates", "Templates", "folder", "Planned", "D", true),
      m("dispatch", "Dispatch History", "mail", "Planned", "D", true),
    ],
  },
];
export const workspaceModules = moduleGroups.flatMap((g) => g.modules);

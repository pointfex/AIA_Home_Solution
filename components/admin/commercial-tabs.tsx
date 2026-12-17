"use client";

import { useSearchParams } from "next/navigation";
import { type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { canOpenModule } from "@/lib/business/workspace-access";
import type { AccessProfile } from "@/lib/business/access";
import { useConfirm } from "./confirm-dialog";

const tabs = [
  { id: "quotation-register", kind: "quotation", label: "Quotations", hint: "Prepare and review offers", icon: "file" },
  { id: "sales-memos", kind: "memo", label: "Sales Memos", hint: "Prepare sales documents", icon: "receipt" },
  { id: "invoices", kind: "invoice", label: "Invoices & Payments", hint: "Review billing documents", icon: "wallet" },
] as const;
export type CommercialTab = (typeof tabs)[number]["id"];

export function CommercialTabs({ actor, initialSection, children }: {
  actor?: AccessProfile;
  initialSection: string;
  children: (section: CommercialTab) => ReactNode;
}) {
  const searchParams = useSearchParams();
  const confirm = useConfirm();
  const available = tabs.filter(tab => !actor || canOpenModule(actor, tab.id));
  const requested = tabs.find(tab => tab.kind === searchParams.get("kind")) || tabs.find(tab => tab.id === initialSection);
  const active = available.find(tab => tab.id === requested?.id) || available[0];
  if (!active) return <section className="a-panel a-panel-pad"><h2>Access unavailable</h2><p>You do not have access to sales documents.</p></section>;

  function select(section: CommercialTab) {
    if (section === active.id) return;
    const change = () => {
      const url = new URL(window.location.href);
      url.pathname = `/${actor ? "admin" : "admin-preview"}/sales-documents`;
      url.searchParams.set("kind", tabs.find(tab => tab.id === section)!.kind);
      url.searchParams.delete("tab");
      url.searchParams.delete("request");
      window.history.pushState({ module: "sales-documents" }, "", url);
      window.dispatchEvent(new PopStateEvent("popstate"));
      window.scrollTo(0, 0);
    };
    if (document.querySelector("[data-unsaved-commercial]")) {
      confirm({
        title: "Discard unsaved changes?",
        message: "Switching document tabs will discard changes in the current editor.",
        confirmLabel: "Switch tab",
        cancelLabel: "Keep editing",
        onConfirm: change,
      });
    } else change();
  }

  return <div className="a-commercial-hub">
    <div className="a-commercial-hub-head">
      <div><h2>Sales documents</h2><p>Prepare documents and review saved versions in one place.</p></div>
      <span>Sales workspace</span>
    </div>
    <div className="a-commercial-tabs" role="tablist" aria-label="Sales documents">
      {available.map(tab => <button
        key={tab.id}
        type="button"
        className="a-commercial-tab"
        id={`commercial-tab-${tab.kind}`}
        role="tab"
        aria-selected={active.id === tab.id}
        aria-controls="commercial-tab-panel"
        tabIndex={active.id === tab.id ? 0 : -1}
        onClick={() => select(tab.id)}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const index = available.findIndex(item => item.id === active.id);
          const next = event.key === "Home" ? available[0] : event.key === "End" ? available.at(-1)! : available[(index + (event.key === "ArrowRight" ? 1 : -1) + available.length) % available.length];
          const hasUnsavedChanges = Boolean(document.querySelector("[data-unsaved-commercial]"));
          select(next.id);
          if (!hasUnsavedChanges) document.getElementById(`commercial-tab-${next.kind}`)?.focus();
        }}
      ><span className="a-commercial-tab-icon"><Icon name={tab.icon} /></span><span className="a-commercial-tab-copy"><strong>{tab.label}</strong><small>{tab.hint}</small></span></button>)}
    </div>
    <div id="commercial-tab-panel" role="tabpanel" aria-labelledby={`commercial-tab-${active.kind}`} tabIndex={0}>
      {children(active.id)}
    </div>
  </div>;
}

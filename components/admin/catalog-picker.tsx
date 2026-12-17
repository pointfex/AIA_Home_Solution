"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { amount, calculateQuote, decimal, money, type QuoteInput, type QuoteLine } from "@/lib/business/finance";
import { formatStockUnits, parseStockUnits } from "@/lib/business/policy";
import { Button } from "./ui";

export type CatalogPickerItem = {
  id: string;
  code: string;
  name: string;
  unit: string;
  unitPrice?: string;
  kind: "product" | "service";
  image?: string;
  description?: string;
  category?: string;
  brand?: string;
  availabilityStatus?: string;
  availableStock?: string;
};

export function catalogStockKey(code: string, unit: string): string {
  return `${code.trim()}::${unit}`;
}

/** Normalize intermediate typing values so clearing or entering trailing decimals never breaks preview math. */
export function cleanTypingDecimal(raw: string, fallback: string, allowZero = true): string {
  const s = raw.trim();
  if (!s || s === ".") return fallback;
  const normalized = s.startsWith(".") ? `0${s}` : s.endsWith(".") ? s.slice(0, -1) : s;
  if (!/^\d{1,12}(?:\.\d{1,4})?$/.test(normalized)) return fallback;
  if (!allowZero && Number(normalized) <= 0) return fallback;
  return normalized;
}

export function blurNormalizeDecimal(raw: string, fallback: string, maxDecimals = 2): string {
  const s = raw.trim();
  if (!s || s === ".") return fallback;
  const normalized = s.startsWith(".") ? `0${s}` : s.endsWith(".") ? s.slice(0, -1) : s;
  const regex = new RegExp(`^\\d{1,12}(?:\\.\\d{1,${maxDecimals}})?$`);
  return regex.test(normalized) ? normalized : raw;
}

/** Build a typing-safe copy and fallback draft so live A4 previews remain visible while editing discount/tax/charges. */
export function safePreviewRender<T extends QuoteInput & { date: string; validUntil: string }>(
  draft: T,
  render: (safe: T) => string,
): { html: string; error: string; totals: ReturnType<typeof calculateQuote> | null } {
  const typingDraft: T = {
    ...draft,
    discount: cleanTypingDecimal(draft.discount, "0"),
    taxPercent: cleanTypingDecimal(draft.taxPercent, "0"),
    charges: cleanTypingDecimal(draft.charges, "0"),
    items: draft.items.map((item) => ({
      ...item,
      quantity: cleanTypingDecimal(item.quantity, "1", false),
      unitPrice: cleanTypingDecimal(item.unitPrice, "0"),
    })),
  };
  try {
    const totals = calculateQuote(typingDraft);
    return { html: render(typingDraft), error: "", totals };
  } catch (e) {
    const error = (e as Error).message;
    try {
      const baseTotals = calculateQuote({
        items: typingDraft.items,
        discount: "0",
        taxPercent: "0",
        charges: "0",
      });
      const fallbackDraft: T = {
        ...typingDraft,
        validUntil:
          typingDraft.date && typingDraft.validUntil && typingDraft.validUntil < typingDraft.date
            ? typingDraft.date
            : typingDraft.validUntil,
        discount:
          amount(typingDraft.discount) > amount(baseTotals.subtotal)
            ? baseTotals.subtotal
            : typingDraft.discount,
        taxPercent: Number(typingDraft.taxPercent) > 100 ? "100" : typingDraft.taxPercent,
      };
      return { html: render(fallbackDraft), error, totals: calculateQuote(fallbackDraft) };
    } catch {
      return { html: "", error, totals: null };
    }
  }
}

export function CatalogPicker({
  entries,
  items,
  searchInputName,
  targetLabel,
  enforceStock = false,
  persistedQuantities,
  onAdd,
  notify,
}: {
  entries: CatalogPickerItem[];
  items: QuoteLine[];
  searchInputName: string;
  targetLabel: string;
  enforceStock?: boolean;
  persistedQuantities?: Record<string, string>;
  onAdd: (entry: CatalogPickerItem) => void;
  notify: (s: string) => void;
}) {
  const [catalog, setCatalog] = useState("");
  const [catalogKind, setCatalogKind] = useState<"all" | "product" | "service">("all");
  const catalogQuery = catalog.trim().toLowerCase();
  const filteredCatalog = entries.filter((entry) => {
    if (catalogKind !== "all" && entry.kind !== catalogKind) return false;
    if (!catalogQuery) return true;
    return (
      entry.name.toLowerCase().includes(catalogQuery) ||
      entry.code.toLowerCase().includes(catalogQuery) ||
      (entry.category || "").toLowerCase().includes(catalogQuery) ||
      (entry.brand || "").toLowerCase().includes(catalogQuery)
    );
  });

  return (
    <div className="a-catalog-picker">
      <div className="a-catalog-toolbar">
        <label className="a-search-field">
          <Icon name="search" />
          <input
            name={searchInputName}
            aria-label="Search catalog items"
            placeholder="Search product name, SKU, brand, or category…"
            value={catalog}
            onChange={(e) => setCatalog(e.target.value)}
          />
        </label>
        <div className="a-tabs" role="group" aria-label="Catalog item type">
          <button type="button" aria-pressed={catalogKind === "all"} onClick={() => setCatalogKind("all")}>
            All ({entries.length})
          </button>
          <button type="button" aria-pressed={catalogKind === "product"} onClick={() => setCatalogKind("product")}>
            Products
          </button>
          <button type="button" aria-pressed={catalogKind === "service"} onClick={() => setCatalogKind("service")}>
            Services
          </button>
        </div>
      </div>
      <div className="a-catalog-list">
        {filteredCatalog.length === 0 ? (
          <p className="a-support">No matching catalog items found. Use Add custom line below.</p>
        ) : (
          filteredCatalog.map((entry) => {
            const key = catalogStockKey(entry.code, entry.unit);
            const matchingLines = items.filter(
              (item) => (entry.code && item.code.trim() === entry.code.trim() && item.unit === entry.unit) || item.description === entry.name,
            );
            const addedCount = matchingLines.length;
            const draftUnits = items
              .filter((item) => entry.code && item.code.trim() === entry.code.trim() && item.unit === entry.unit)
              .reduce((sum, item) => sum + (parseStockUnits(item.quantity) ?? BigInt(0)), BigInt(0));
            const baseUnits = entry.kind === "product" ? parseStockUnits(entry.availableStock) : null;
            const persistedUnits = parseStockUnits(persistedQuantities?.[key]) ?? BigInt(0);
            const trackedUnits = baseUnits !== null ? baseUnits + persistedUnits : null;
            const remainingUnits = trackedUnits !== null ? trackedUnits - draftUnits : null;
            const stockBlocked = Boolean(enforceStock && trackedUnits !== null && (remainingUnits ?? BigInt(0)) <= BigInt(0));
            const isPreOrder = entry.availabilityStatus === "pre-order";
            return (
              <div className="a-catalog-card" key={`${entry.kind}-${entry.id}`}>
                <div className="a-catalog-thumb">
                  {entry.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={entry.image} alt={entry.name} />
                  ) : (
                    <Icon name={entry.kind === "service" ? "controls" : "box"} />
                  )}
                </div>
                <div className="a-catalog-info">
                  <div className="a-catalog-title-row">
                    <strong>{entry.name}</strong>
                    <span className={`a-status-label ${entry.kind === "product" ? "status-brass" : "status-muted"}`}>
                      {entry.kind === "product" ? "Product" : "Service"}
                    </span>
                    {isPreOrder && (
                      <span className="a-status-label status-warn">Pre Order</span>
                    )}
                    {trackedUnits !== null ? (
                      <span className={`a-status-label ${trackedUnits <= BigInt(0) ? "status-muted" : "status-good"}`}>
                        {trackedUnits <= BigInt(0)
                          ? isPreOrder
                            ? `0 ${entry.unit} on hand`
                            : "Out of stock"
                          : `${formatStockUnits(trackedUnits)} ${entry.unit} in stock`}
                      </span>
                    ) : !isPreOrder && entry.availabilityStatus === "in-stock" ? (
                      <span className="a-status-label status-good">In Stock</span>
                    ) : !isPreOrder && entry.availabilityStatus === "out-of-stock" ? (
                      <span className="a-status-label status-muted">Out of stock</span>
                    ) : null}
                  </div>
                  <span className="a-catalog-meta">
                    {[entry.category, entry.brand, entry.code ? `Code: ${entry.code}` : "", `Unit: ${entry.unit}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {entry.description && <p className="a-catalog-desc">{entry.description}</p>}
                </div>
                <div className="a-catalog-actions">
                  <span className="a-catalog-price">
                    {entry.unitPrice ? `BDT ${money(entry.unitPrice)} / ${entry.unit}` : "Custom price"}
                  </span>
                  <Button
                    disabled={stockBlocked}
                    onClick={() => {
                      if (stockBlocked) return;
                      onAdd(entry);
                      notify(`Added "${entry.name}" to ${targetLabel}.`);
                    }}
                  >
                    {!stockBlocked && <Icon name="plus" />}
                    {stockBlocked
                      ? trackedUnits === BigInt(0)
                        ? isPreOrder
                          ? "No stock on hand"
                          : "Out of stock"
                        : "Max stock added"
                      : addedCount > 0
                        ? `Add again (×${addedCount})`
                        : targetLabel === "quotation"
                          ? "Add to quote"
                          : `Add to ${targetLabel}`}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function QuoteTotalsBreakdown({
  itemCount,
  taxPercent,
  totals,
}: {
  itemCount: number;
  taxPercent: string;
  totals: ReturnType<typeof calculateQuote>;
}) {
  const taxableBase = decimal(amount(totals.subtotal) - amount(totals.discount));
  return (
    <div className="a-total-breakdown">
      <div className="a-total-row">
        <span>
          Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})
        </span>
        <strong>BDT {money(totals.subtotal)}</strong>
      </div>
      {totals.discount !== "0.00" && (
        <div className="a-total-row">
          <span>Discount</span>
          <strong>- BDT {money(totals.discount)}</strong>
        </div>
      )}
      {totals.tax !== "0.00" && (
        <div className="a-total-row">
          <span>
            Tax ({cleanTypingDecimal(taxPercent, "0")}% on BDT {money(taxableBase)})
          </span>
          <strong>BDT {money(totals.tax)}</strong>
        </div>
      )}
      {totals.charges !== "0.00" && (
        <div className="a-total-row">
          <span>Service / delivery charges</span>
          <strong>BDT {money(totals.charges)}</strong>
        </div>
      )}
      <div className="a-total-grand">
        <span>Grand total</span>
        <strong>BDT {money(totals.total)}</strong>
      </div>
    </div>
  );
}

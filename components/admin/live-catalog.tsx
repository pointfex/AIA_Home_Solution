"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import type { productInput, categoryInput, productPublicSchema } from "@/lib/business/validation";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { resolvePublicPriceVisibility } from "@/lib/business/policy";
import { formatAdminError, validateSlugField } from "@/lib/admin/format-error";
import { Button, Field, useDialogFocus } from "./ui";
import { useConfirm } from "./confirm-dialog";
import { api, useRemote } from "./live-api";
import { LiveImageFields } from "./live-image-fields";

type PublicProduct = z.infer<typeof productPublicSchema>;
type ProductDraft = z.infer<typeof productInput>;
type IllustrationKind = PublicProduct["illustration"];
type CollectionKind = NonNullable<PublicProduct["collections"]>[number];

export type CategoryRow = {
  id: string;
  slug: string;
  parentId: string | null;
  status: string;
  sortOrder: number;
  revision: number;
  translations: { locale: string; name: string; description: string }[];
};

type ProductRow = {
  id: string;
  slug: string;
  sku: string;
  unit: string;
  categoryId: string;
  status: string;
  revision: number;
  sortOrder: number;
  draft: PublicProduct | null;
  inventory: { quantity: string; reorderPoint: string } | null;
  privatePrice?: { unitPrice: string } | null;
};

type ProductsPayload = {
  rows: ProductRow[];
  total: number;
  page: number;
  pageSize: number;
  showPublicPrice?: boolean;
};

const ILLUSTRATIONS: readonly IllustrationKind[] = [
  "linear",
  "halo",
  "lock",
  "switch",
  "sensor",
  "camera",
  "speaker",
  "outdoor",
  "network",
];
const COLLECTIONS: readonly CollectionKind[] = ["featured", "new-arrivals", "new-designs", "hikvision"];

/** URL-safe slug from a name; non-Latin names give "" so the admin types one. */
function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const STATUS_LABELS: Record<string, string> = { DRAFT: "Draft", PUBLISHED: "Published", ARCHIVED: "Archived" };

function categoryName(category?: CategoryRow) {
  return category?.translations.find((t) => t.locale === "en")?.name || category?.slug || "";
}

function orderedTwoLayerCategories(rows?: CategoryRow[] | null) {
  const list = rows || [];
  const byOrder = (a: CategoryRow, b: CategoryRow) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug);
  const parents = list.filter((c) => !c.parentId).sort(byOrder);
  const orphans = list.filter((c) => c.parentId && !parents.some((p) => p.id === c.parentId)).sort(byOrder);
  return [
    ...parents.flatMap((parent) => [
      { row: parent, layer: 1 as const, parentName: "" },
      ...list
        .filter((child) => child.parentId === parent.id)
        .sort(byOrder)
        .map((child) => ({ row: child, layer: 2 as const, parentName: categoryName(parent) })),
    ]),
    ...orphans.map((row) => ({ row, layer: 2 as const, parentName: "" })),
  ];
}

export function LiveCatalog({
  actor,
  notify,
  section = "products",
}: {
  actor: AccessProfile;
  notify: (s: string) => void;
  section?: string;
}) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [collectionFilter, setCollectionFilter] = useState<"" | CollectionKind>("");
  const [editing, setEditing] = useState<ProductDraft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const records = useRemote<ProductsPayload>(
    `products?page=${page}&q=${encodeURIComponent(query)}&status=${statusFilter}&category=${encodeURIComponent(categoryFilter)}`,
  );
  const categories = useRemote<CategoryRow[]>("categories");
  const dialog = useDialogFocus(!!editing);
  const confirmAction = useConfirm();

  const canPrice = hasAccess(actor, editing?.id ? "pricing.update" : "pricing.create");
  const canTogglePublicPrice = hasAccess(actor, "products.publish") && hasAccess(actor, "pricing.update");
  const showPublicPrice = records.data?.showPublicPrice === true;
  const twoLayerCategories = orderedTwoLayerCategories(categories.data);
  const activeCategories = twoLayerCategories.filter(({ row }) => row.status !== "ARCHIVED");

  function open(row?: ProductRow) {
    setError("");
    const category = categories.data?.find((c) => c.id === row?.categoryId) || activeCategories[0]?.row || categories.data?.[0];
    const draft = row?.draft;
    setEditing({
      ...(row ? { id: row.id } : {}),
      revision: row?.revision || 0,
      sku: row?.sku || "",
      categoryId: category?.id || "",
      unit: row?.unit || "pcs",
      sortOrder: row?.sortOrder || 0,
      ...(row?.privatePrice ? { unitPrice: row.privatePrice.unitPrice } : {}),
      editorial: {
        slug: draft?.slug || row?.slug || "",
        category: category?.slug || draft?.category || "",
        name: draft?.name || { en: "", bn: "" },
        description: draft?.description || { en: "", bn: "" },
        illustration: draft?.illustration || "linear",
        images: draft?.images || [],
        specifications: draft?.specifications || [],
        status: draft?.status || "draft",
        contentKind: draft?.contentKind || "verified-product",
        brand: draft?.brand,
        cameraType: draft?.cameraType,
        manufacturerUrl: draft?.manufacturerUrl,
        collections: draft?.collections || [],
        availabilityStatus: draft?.availabilityStatus || "in-stock",
        priceVisibility: draft?.priceVisibility || "inherit",
      },
    });
  }

  async function toggleGlobalPrice() {
    if (busy || !canTogglePublicPrice || !records.data) return;
    setBusy(true);
    try {
      const next = !showPublicPrice;
      await api("products/price-visibility", "POST", {
        showPublicPrice: next,
        expected: showPublicPrice,
      });
      records.reload();
      notify(next ? "Public prices are now ON (visible on product catalog)." : "Public prices are now OFF (hidden on public website).");
    } catch (e) {
      notify(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent, publishNow = false) {
    event.preventDefault();
    if (!editing || busy) return;
    if (!editing.editorial.name.en.trim()) return setError("Product Name is required.");
    const slugError = validateSlugField(editing.editorial.slug, "smart-curtain-motor");
    if (slugError) return setError(slugError);
    if (!editing.sku.trim()) return setError("Product Code (SKU) is required.");
    if (!editing.categoryId) return setError("Please select a category.");
    setBusy(true);
    setError("");
    try {
      const payload: ProductDraft = {
        ...editing,
        ...(!canPrice ? { unitPrice: undefined } : {}),
        editorial: {
          ...editing.editorial,
          brand: editing.editorial.brand?.trim() || undefined,
          cameraType: editing.editorial.cameraType?.trim() || undefined,
          manufacturerUrl: editing.editorial.manufacturerUrl?.trim() || undefined,
          specifications: editing.editorial.specifications
            .map((spec) => ({
              label: { en: spec.label.en.trim(), bn: spec.label.bn.trim() },
              value: { en: spec.value.en.trim(), bn: spec.value.bn.trim() },
            }))
            .filter((spec) => spec.label.en || spec.value.en),
        },
      };
      const saved = await api<{ id: string; revision: number }>("products", editing.id ? "PUT" : "POST", payload);
      if (publishNow && hasAccess(actor, "products.publish")) {
        await api(`products/${saved.id}/publish`, "POST", { revision: saved.revision });
      }
      setEditing(null);
      records.reload();
      notify(
        publishNow
          ? "Product saved and published to the live website."
          : "Product draft saved. Publish it when ready for the public website.",
      );
    } catch (e) {
      setError(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmState(row: ProductRow, action: "publish" | "unpublish" | "archive") {
    const name = row.draft?.name.en || row.slug;
    const config = {
      publish: { title: "Publish product?", message: `Are you sure you want to publish "${name}"? It will become visible on the public website.`, confirmLabel: "Publish", variant: "primary" as const, done: "Product published. The public catalog cache was invalidated." },
      unpublish: { title: "Unpublish product?", message: `Are you sure you want to unpublish "${name}"? It will be hidden from the public website.`, confirmLabel: "Unpublish", variant: "danger" as const, done: "Product unpublished." },
      archive: { title: "Archive product?", message: `Are you sure you want to archive "${name}"? It will be removed from active listings.`, confirmLabel: "Archive", variant: "danger" as const, done: "Product archived." },
    }[action];
    confirmAction({
      title: config.title,
      message: config.message,
      confirmLabel: config.confirmLabel,
      variant: config.variant,
      onConfirm: async () => {
        setBusy(true);
        try {
          await api(`products/${row.id}/${action}`, "POST", { revision: row.revision });
          records.reload();
          notify(config.done);
        } catch (e) {
          notify(formatAdminError(e));
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function updateSpec(index: number, field: "label" | "value", text: string) {
    setEditing((current) => {
      if (!current) return null;
      const specs = current.editorial.specifications.map((item, idx) =>
        idx === index ? { ...item, [field]: { ...item[field], en: text } } : item,
      );
      return { ...current, editorial: { ...current.editorial, specifications: specs } };
    });
  }

  const visibleRows = (records.data?.rows || []).filter((row) =>
    !collectionFilter ? true : Boolean(row.draft?.collections?.includes(collectionFilter)),
  );
  const sectionHeaderLabel =
    section === "collections"
      ? `Collections & badges · ${records.data?.total || 0} products`
      : section === "private-pricing"
        ? `Private & public pricing · ${records.data?.total || 0} products`
        : `PostgreSQL catalog · ${records.data?.total || 0} products`;

  return (
    <>
      <div className="a-section-tools">
        <span>{sectionHeaderLabel}</span>
        <div className="a-register-actions">
          <button
            type="button"
            className="a-button"
            data-secondary={!showPublicPrice || undefined}
            aria-pressed={showPublicPrice}
            disabled={!canTogglePublicPrice || busy || records.loading || !records.data}
            onClick={() => void toggleGlobalPrice()}
          >
            {showPublicPrice ? "View Price: ON (Click to Hide)" : "View Price: OFF (Click to Show)"}
          </button>
          <Button disabled={!hasAccess(actor, "products.create") || !categories.data?.length || busy} onClick={() => open()}>
            Add product
          </Button>
        </div>
      </div>
      {!categories.loading && !categories.data?.length && (
        <p className="a-notice">Create a category before adding products.</p>
      )}
      <section className="a-panel">
        <div className="a-filters">
          <select
            name="productStatusFilter"
            aria-label="Product publication filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Active products</option>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <select
            name="productCategoryFilter"
            aria-label="Product category filter"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {twoLayerCategories.map(({ row, layer, parentName }) => (
              <option key={row.id} value={row.id}>
                {layer === 2 && parentName ? `${parentName} → ${categoryName(row)}` : categoryName(row)}
              </option>
            ))}
          </select>
          <select
            name="productCollectionFilter"
            aria-label="Product collection filter"
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value as "" | CollectionKind)}
          >
            <option value="">All collections</option>
            {COLLECTIONS.map((col) => (
              <option key={col} value={col}>
                Collection: {col}
              </option>
            ))}
          </select>
          <input
            name="productSearchQuery"
            aria-label="Search products"
            placeholder="Search by product name or code (SKU)…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {records.error && (
          <p role="alert" className="a-validation">
            {records.error}
          </p>
        )}
        <div className="a-table-wrap" tabIndex={0} role="region" aria-label="Products register">
          <table className="a-table a-table-responsive">
            <thead>
              <tr>
                <th>Product / SKU</th>
                <th>Availability</th>
                <th>Publication</th>
                <th>Stock</th>
                {hasAccess(actor, "pricing.view") && <th>Private / Public BDT</th>}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const availability = row.draft?.availabilityStatus === "pre-order" ? "Pre Order" : "In Stock";
                const visibilityMode = row.draft?.priceVisibility || "inherit";
                const publicShown = resolvePublicPriceVisibility(showPublicPrice, visibilityMode);
                const categoryMeta = twoLayerCategories.find((item) => item.row.id === row.categoryId);
                const cols = row.draft?.collections || [];
                return (
                  <tr key={row.id}>
                    <td data-label="Product / SKU">
                      <strong>{row.draft?.name.en || row.slug}</strong>
                      <small>
                        {row.sku}
                        {categoryMeta
                          ? ` · ${categoryMeta.layer === 2 && categoryMeta.parentName ? `${categoryMeta.parentName} → ` : ""}${categoryName(categoryMeta.row)}`
                          : ""}
                        {cols.length ? ` · [${cols.join(", ")}]` : ""}
                      </small>
                    </td>
                    <td data-label="Availability">{availability}</td>
                    <td data-label="Publication">
                      {STATUS_LABELS[row.status] || row.status}
                      {row.status === "PUBLISHED" && row.draft?.contentKind === "verified-product" && (
                        <>
                          {" · "}
                          <a href={`/en/products?product=${encodeURIComponent(row.slug)}`} target="_blank" rel="noopener noreferrer">
                            Live ↗
                          </a>
                        </>
                      )}
                    </td>
                    <td data-label="Stock">{hasAccess(actor, "inventory.view") ? row.inventory?.quantity || "0" : "Restricted"}</td>
                    {hasAccess(actor, "pricing.view") && (
                      <td data-label="Private / Public BDT" className="a-money">
                        <span>{row.privatePrice?.unitPrice || "Unset"}</span>
                        <small>{row.privatePrice?.unitPrice ? (publicShown ? "Public: ON" : "Public: OFF") : "No price set"}</small>
                      </td>
                    )}
                    <td data-label="Actions">
                      <div className="a-register-actions">
                        {hasAccess(actor, "products.update") && (
                          <Button secondary disabled={busy || row.status === "ARCHIVED"} onClick={() => open(row)}>
                            Edit
                          </Button>
                        )}
                        {hasAccess(actor, "products.publish") && (
                          <>
                            <Button secondary disabled={busy || row.status === "ARCHIVED"} onClick={() => confirmState(row, "publish")}>
                              {row.status === "PUBLISHED" ? "Publish changes" : "Publish draft"}
                            </Button>
                            {row.status === "PUBLISHED" && (
                              <Button secondary disabled={busy} onClick={() => confirmState(row, "unpublish")}>
                                Unpublish
                              </Button>
                            )}
                          </>
                        )}
                        {hasAccess(actor, "products.archive") && (
                          <Button secondary disabled={busy || row.status === "ARCHIVED"} onClick={() => confirmState(row, "archive")}>
                            Archive
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!records.loading && !visibleRows.length && (
          <p className="a-table-empty">
            {collectionFilter
              ? `No products in the "${collectionFilter}" collection on this page.`
              : "No business products yet. Add a product draft to begin."}
          </p>
        )}
        <footer className="a-pagination">
          <span>Page {page} · 20 per page</span>
          <div>
            <Button secondary disabled={page === 1 || records.loading} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button
              secondary
              disabled={!records.data || page * 20 >= records.data.total || records.loading}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </footer>
      </section>
      {editing && (
        <div className="a-modal-backdrop">
          <section
            {...dialog}
            onKeyDown={(e) => {
              dialog.onKeyDown(e);
              if (e.key === "Escape" && !busy) setEditing(null);
            }}
            className="a-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="live-product-title"
          >
            <header>
              <h2 id="live-product-title">{editing.id ? "Edit product draft" : "Add product"}</h2>
              <Button secondary disabled={busy} onClick={() => setEditing(null)}>
                Close
              </Button>
            </header>
            <form noValidate onSubmit={save}>
              <div className="a-form-grid">
                <div className="a-wide">
                  <Field label="Product Name *">
                    <input
                      name="product-name-en"
                      required
                      maxLength={160}
                      value={editing.editorial.name.en}
                      onChange={(e) => {
                        const old = editing.editorial.slug;
                        const follows = !editing.id && (old === "" || old === slugify(editing.editorial.name.en));
                        setEditing({
                          ...editing,
                          editorial: {
                            ...editing.editorial,
                            name: { ...editing.editorial.name, en: e.target.value },
                            ...(follows ? { slug: slugify(e.target.value) } : {}),
                          },
                        });
                      }}
                    />
                  </Field>
                  <Field label="Description">
                    <textarea
                      name="product-description-en"
                      rows={3}
                      value={editing.editorial.description.en}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          editorial: {
                            ...editing.editorial,
                            description: { ...editing.editorial.description, en: e.target.value },
                          },
                        })
                      }
                    />
                  </Field>
                </div>
                <Field label="Web Page Link * · lowercase letters, numbers, hyphens">
                  <input
                    name="productSlug"
                    required
                    value={editing.editorial.slug}
                    onChange={(e) =>
                      setEditing({ ...editing, editorial: { ...editing.editorial, slug: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Product Code (SKU) *">
                  <input
                    name="productSku"
                    required
                    maxLength={80}
                    value={editing.sku}
                    onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                  />
                </Field>
                <Field label="2-Layer Category">
                  <select
                    name="productCategoryId"
                    required
                    value={editing.categoryId}
                    onChange={(e) => {
                      const cat = categories.data?.find((c) => c.id === e.target.value);
                      if (!cat) return;
                      setEditing({
                        ...editing,
                        categoryId: cat.id,
                        editorial: { ...editing.editorial, category: cat.slug },
                      });
                    }}
                  >
                    {activeCategories.map(({ row, layer, parentName }) => (
                      <option key={row.id} value={row.id}>
                        {layer === 2 && parentName ? `${parentName} → ${categoryName(row)}` : categoryName(row)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Unit">
                  <input
                    name="productUnit"
                    required
                    value={editing.unit}
                    onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                  />
                </Field>
                <Field label="Public availability status">
                  <select
                    name="productAvailabilityStatus"
                    value={editing.editorial.availabilityStatus || "in-stock"}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: {
                          ...editing.editorial,
                          availabilityStatus: e.target.value as "in-stock" | "pre-order",
                        },
                      })
                    }
                  >
                    <option value="in-stock">In Stock</option>
                    <option value="pre-order">Pre Order</option>
                  </select>
                </Field>
                <Field label="Public price visibility">
                  <select
                    name="productPriceVisibility"
                    value={editing.editorial.priceVisibility || "inherit"}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: {
                          ...editing.editorial,
                          priceVisibility: e.target.value as "inherit" | "show" | "hide",
                        },
                      })
                    }
                  >
                    <option value="inherit">Inherit global ({showPublicPrice ? "ON" : "OFF"})</option>
                    <option value="show">Always show on public catalog</option>
                    <option value="hide">Always hide on public catalog</option>
                  </select>
                </Field>
                {canPrice && (
                  <Field label="Unit price · BDT">
                    <input
                      name="productUnitPrice"
                      inputMode="decimal"
                      value={editing.unitPrice || ""}
                      onChange={(e) => setEditing({ ...editing, unitPrice: e.target.value || undefined })}
                    />
                  </Field>
                )}
                <Field label="Brand (optional)">
                  <input
                    name="productBrand"
                    maxLength={120}
                    value={editing.editorial.brand || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: { ...editing.editorial, brand: e.target.value || undefined },
                      })
                    }
                  />
                </Field>
                <Field label="Camera type (optional)">
                  <input
                    name="productCameraType"
                    maxLength={120}
                    placeholder="Bullet, Dome, Turret, PTZ…"
                    value={editing.editorial.cameraType || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: { ...editing.editorial, cameraType: e.target.value || undefined },
                      })
                    }
                  />
                </Field>
                <Field label="Manufacturer URL (https://, optional)">
                  <input
                    name="productManufacturerUrl"
                    type="url"
                    placeholder="https://..."
                    value={editing.editorial.manufacturerUrl || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: { ...editing.editorial, manufacturerUrl: e.target.value || undefined },
                      })
                    }
                  />
                </Field>
                <Field label="Content kind">
                  <select
                    name="productContentKind"
                    value={editing.editorial.contentKind}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: {
                          ...editing.editorial,
                          contentKind: e.target.value as "verified-product" | "concept",
                        },
                      })
                    }
                  >
                    <option value="verified-product">Verified product (shown on public site)</option>
                    <option value="concept">Concept illustration</option>
                  </select>
                </Field>
                <Field label="Fallback illustration">
                  <select
                    name="productIllustration"
                    value={editing.editorial.illustration}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        editorial: { ...editing.editorial, illustration: e.target.value as IllustrationKind },
                      })
                    }
                  >
                    {ILLUSTRATIONS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kind}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Display order">
                  <input
                    name="productSortOrder"
                    type="number"
                    min="0"
                    value={editing.sortOrder}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditing({ ...editing, sortOrder: Number.isFinite(val) ? Math.max(0, Math.trunc(val)) : 0 });
                    }}
                  />
                </Field>
                <Field label="Collections">
                  <div className="a-inline-checks">
                    {COLLECTIONS.map((collection) => (
                      <label key={collection}>
                        <input
                          name={`collection-${collection}`}
                          type="checkbox"
                          checked={editing.editorial.collections?.includes(collection) || false}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              editorial: {
                                ...editing.editorial,
                                collections: e.target.checked
                                  ? [...(editing.editorial.collections || []), collection]
                                  : (editing.editorial.collections || []).filter((v) => v !== collection),
                              },
                            })
                          }
                        />
                        {collection}
                      </label>
                    ))}
                  </div>
                </Field>
                <fieldset className="a-wide a-spec-editor">
                  <legend>Technical specifications (shown in Quick View)</legend>
                  {editing.editorial.specifications.map((spec, idx) => (
                    <div key={idx} className="a-spec-row">
                      <Field label={`Label ${idx + 1}`}>
                        <input
                          name={`spec-${idx}-label`}
                          maxLength={120}
                          placeholder="e.g. Wattage"
                          value={spec.label.en}
                          onChange={(e) => updateSpec(idx, "label", e.target.value)}
                        />
                      </Field>
                      <Field label={`Value ${idx + 1}`}>
                        <input
                          name={`spec-${idx}-value`}
                          maxLength={300}
                          placeholder="e.g. 12W Warm White 3000K"
                          value={spec.value.en}
                          onChange={(e) => updateSpec(idx, "value", e.target.value)}
                        />
                      </Field>
                      <Button
                        secondary
                        onClick={() =>
                          setEditing({
                            ...editing,
                            editorial: {
                              ...editing.editorial,
                              specifications: editing.editorial.specifications.filter((_, i) => i !== idx),
                            },
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  <Button
                    secondary
                    disabled={editing.editorial.specifications.length >= 50}
                    onClick={() =>
                      setEditing({
                        ...editing,
                        editorial: {
                          ...editing.editorial,
                          specifications: [
                            ...editing.editorial.specifications,
                            { label: { en: "", bn: "" }, value: { en: "", bn: "" } },
                          ],
                        },
                      })
                    }
                  >
                    Add specification row
                  </Button>
                </fieldset>
                <LiveImageFields
                  key={editing.id ?? "new-product"}
                  images={editing.editorial.images}
                  actor={actor}
                  onChange={(images) =>
                    setEditing((current) =>
                      current ? { ...current, editorial: { ...current.editorial, images } } : null,
                    )
                  }
                />
                <details className="a-wide">
                  <summary>Bengali translations (bn) — optional</summary>
                  <div className="a-form-grid">
                    <Field label="Product Name (bn)">
                      <input
                        name="product-name-bn"
                        maxLength={160}
                        value={editing.editorial.name.bn}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            editorial: {
                              ...editing.editorial,
                              name: { ...editing.editorial.name, bn: e.target.value },
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Description (bn)">
                      <textarea
                        name="product-description-bn"
                        rows={2}
                        value={editing.editorial.description.bn}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            editorial: {
                              ...editing.editorial,
                              description: { ...editing.editorial.description, bn: e.target.value },
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                </details>
              </div>
              {error && (
                <p role="alert" className="a-validation">
                  {error}
                </p>
              )}
              <footer className="a-modal-footer">
                <button disabled={busy} type="submit" className="a-button" data-secondary={hasAccess(actor, "products.publish") || undefined}>
                  {busy ? "Saving…" : "Save Draft"}
                </button>
                {hasAccess(actor, "products.publish") && (
                  <button
                    disabled={busy}
                    type="button"
                    className="a-button"
                    onClick={(e) => void save(e as unknown as FormEvent, true)}
                  >
                    {busy ? "Publishing…" : "Save & Publish"}
                  </button>
                )}
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function LiveCategories({ actor, notify }: { actor: AccessProfile; notify: (s: string) => void }) {
  const records = useRemote<CategoryRow[]>("categories");
  const [editing, setEditing] = useState<z.infer<typeof categoryInput> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmAction = useConfirm();
  const formPanel = useRef<HTMLElement>(null);
  const formKey = editing ? (editing.id ?? "new") : null;
  // The form renders below the long category table: bring it into view and focus the name.
  useEffect(() => {
    if (!formKey) return;
    formPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    formPanel.current?.querySelector<HTMLInputElement>('input[name="category-name-en"]')?.focus({ preventScroll: true });
  }, [formKey]);

  const ordered = orderedTwoLayerCategories(records.data);
  const hasChildren = Boolean(
    editing?.id && records.data?.some((c) => c.parentId === editing.id && c.status !== "ARCHIVED"),
  );
  const eligibleParents = (records.data || []).filter(
    (c) => !c.parentId && c.id !== editing?.id && c.status !== "ARCHIVED",
  );

  function open(row?: CategoryRow) {
    const text = (key: "name" | "description", lang: string) =>
      row?.translations.find((t) => t.locale === lang)?.[key] || "";
    setError("");
    setEditing({
      ...(row ? { id: row.id } : {}),
      slug: row?.slug || "",
      name: { en: text("name", "en"), bn: text("name", "bn") },
      description: { en: text("description", "en"), bn: text("description", "bn") },
      parentId: row?.parentId || null,
      revision: row?.revision || 0,
      publish: row?.status === "PUBLISHED",
      sortOrder: row?.sortOrder || 0,
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing || busy) return;
    if (!editing.name.en.trim()) return setError("Category Name is required.");
    const slugError = validateSlugField(editing.slug, "smart-lighting");
    if (slugError) return setError(slugError);
    setBusy(true);
    setError("");
    try {
      await api("categories", editing?.id ? "PUT" : "POST", editing);
      setEditing(null);
      records.reload();
      notify("Category saved successfully. Published categories now appear in the public catalog.");
    } catch (e) {
      setError(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCategoryPublish(row: CategoryRow) {
    if (busy || row.status === "ARCHIVED" || !hasAccess(actor, "categories.publish")) return;
    const text = (key: "name" | "description", lang: string) =>
      row.translations.find((t) => t.locale === lang)?.[key] || "";
    const nextPublish = row.status !== "PUBLISHED";
    setBusy(true);
    try {
      await api("categories", "PUT", {
        id: row.id,
        slug: row.slug,
        name: { en: text("name", "en") || row.slug, bn: text("name", "bn") },
        description: { en: text("description", "en"), bn: text("description", "bn") },
        parentId: row.parentId,
        revision: row.revision,
        publish: nextPublish,
        sortOrder: row.sortOrder,
      });
      records.reload();
      notify(nextPublish ? "Category published." : "Category unpublished (hidden from public site).");
    } catch (e) {
      notify(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="a-section-tools">
        <span>2-Layer Categories (Parent → Sub-Category only)</span>
        <Button disabled={!hasAccess(actor, "categories.create")} onClick={() => open()}>
          Add category
        </Button>
      </div>
      {records.error && <p className="a-validation">{records.error}</p>}
      <section className="a-panel">
        <div className="a-table-wrap" tabIndex={0} role="region" aria-label="Categories register">
          <table className="a-table a-table-responsive">
            <thead>
              <tr>
                <th>Category</th>
                <th>Layer / Parent</th>
                <th>Order</th>
                <th>State</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map(({ row, layer, parentName }) => (
                <tr key={row.id}>
                  <td data-label="Category">
                    <strong>
                      {layer === 2 ? "↳ " : ""}
                      {categoryName(row)}
                    </strong>
                    <small>{row.slug}</small>
                  </td>
                  <td data-label="Layer / Parent">
                    {layer === 1 ? "Layer 1 (Parent)" : `Layer 2 · ${parentName || "Sub-Category"}`}
                  </td>
                  <td data-label="Order">{row.sortOrder}</td>
                  <td data-label="State">{STATUS_LABELS[row.status] || row.status}</td>
                  <td data-label="Action">
                    <div className="a-register-actions">
                      <Button
                        secondary
                        disabled={row.status === "ARCHIVED" || !hasAccess(actor, "categories.update") || busy}
                        onClick={() => open(row)}
                      >
                        Edit
                      </Button>
                      {row.status !== "ARCHIVED" && hasAccess(actor, "categories.publish") && (
                        <Button
                          secondary
                          disabled={busy}
                          onClick={() => void toggleCategoryPublish(row)}
                        >
                          {row.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                        </Button>
                      )}
                      {row.status !== "ARCHIVED" && hasAccess(actor, "categories.archive") && (
                        <Button
                          secondary
                          disabled={busy}
                          onClick={() =>
                            confirmAction({
                              title: "Archive category?",
                              message: `Are you sure you want to archive "${categoryName(row)}"? Only empty categories can be archived.`,
                              confirmLabel: "Archive",
                              variant: "danger",
                              onConfirm: async () => {
                                setBusy(true);
                                try {
                                  await api(`categories/${row.id}/archive`, "POST", { revision: row.revision });
                                  records.reload();
                                  notify("Category archived.");
                                } catch (e) {
                                  notify(formatAdminError(e));
                                } finally {
                                  setBusy(false);
                                }
                              },
                            })
                          }
                        >
                          Archive
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!records.loading && !records.data?.length && (
          <p className="a-table-empty">No categories have been created.</p>
        )}
      </section>
      {editing && (
        <section className="a-panel a-gap-top" ref={formPanel}>
          <header className="a-panel-header">
            <h2>{editing.id ? "Edit 2-layer category" : "Add 2-layer category"}</h2>
          </header>
          <form noValidate onSubmit={save}>
            <div className="a-form-grid">
              <div className="a-wide">
                <Field label="Category Name *">
                  <input
                    name="category-name-en"
                    required
                    value={editing.name.en}
                    onChange={(e) => {
                      const follows = !editing.id && (editing.slug === "" || editing.slug === slugify(editing.name.en));
                      setEditing({
                        ...editing,
                        name: { ...editing.name, en: e.target.value },
                        ...(follows ? { slug: slugify(e.target.value) } : {}),
                      });
                    }}
                  />
                </Field>
                <Field label="Description">
                  <textarea
                    name="category-description-en"
                    value={editing.description.en}
                    onChange={(e) =>
                      setEditing({ ...editing, description: { ...editing.description, en: e.target.value } })
                    }
                  />
                </Field>
              </div>
              <Field label="Web Page Link * · lowercase letters, numbers, hyphens">
                <input
                  name="categorySlug"
                  required
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                />
              </Field>
              <Field label="Parent category (Layer 1 only)">
                <select
                  name="categoryParentId"
                  disabled={hasChildren}
                  value={editing.parentId || ""}
                  onChange={(e) => setEditing({ ...editing, parentId: e.target.value || null })}
                >
                  <option value="">Top level (Layer 1 Parent)</option>
                  {eligibleParents.map((c) => (
                    <option key={c.id} value={c.id}>
                      {categoryName(c)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Publication">
                <select
                  name="categoryPublish"
                  disabled={!hasAccess(actor, "categories.publish")}
                  value={String(editing.publish)}
                  onChange={(e) => setEditing({ ...editing, publish: e.target.value === "true" })}
                >
                  <option value="false">Draft / hidden</option>
                  <option value="true">Published</option>
                </select>
              </Field>
              <Field label="Display order">
                <input
                  name="categorySortOrder"
                  type="number"
                  min="0"
                  value={editing.sortOrder}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setEditing({ ...editing, sortOrder: Number.isFinite(val) ? Math.max(0, Math.trunc(val)) : 0 });
                  }}
                />
              </Field>
              <details className="a-wide">
                <summary>Bengali translations (bn) — optional</summary>
                <div className="a-form-grid">
                  <Field label="Category Name (bn)">
                    <input
                      name="category-name-bn"
                      value={editing.name.bn}
                      onChange={(e) =>
                        setEditing({ ...editing, name: { ...editing.name, bn: e.target.value } })
                      }
                    />
                  </Field>
                  <Field label="Description (bn)">
                    <textarea
                      name="category-description-bn"
                      rows={2}
                      value={editing.description.bn}
                      onChange={(e) =>
                        setEditing({ ...editing, description: { ...editing.description, bn: e.target.value } })
                      }
                    />
                  </Field>
                </div>
              </details>
            </div>
            {hasChildren && (
              <p className="a-support">
                This Layer 1 category has sub-categories, so it must stay at top level (maximum 2 layers enforced).
              </p>
            )}
            {error && (
              <p role="alert" className="a-validation">
                {error}
              </p>
            )}
            <footer className="a-panel-bottom">
              <button className="a-button" type="submit" disabled={busy}>
                Save category
              </button>
              <Button secondary onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </footer>
          </form>
        </section>
      )}
    </>
  );
}

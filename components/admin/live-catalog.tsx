"use client";
import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { productInput, type categoryInput, type productPublicSchema } from "@/lib/business/validation";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { resolvePublicPriceVisibility } from "@/lib/business/policy";
import { formatAdminError, validateSlugField } from "@/lib/admin/format-error";
import { Icon } from "../ui/icon";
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
  _count?: { products: number; services: number; children: number };
};

type ProductRow = {
  id: string;
  slug: string;
  sku: string;
  unit: string;
  categoryId: string;
  category?: { status?: string; parent?: { id: string; status: string } | null };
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
}: {
  actor: AccessProfile;
  notify: (s: string) => void;
  section?: string;
}) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editing, setEditing] = useState<ProductDraft | null>(null);
  const [error, setError] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const records = useRemote<ProductsPayload>(
    `products?page=${page}&q=${encodeURIComponent(query)}&category=${encodeURIComponent(categoryFilter)}`,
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
    setImageUploading(false);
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
      notify(next ? "Default public prices are now ON. Product overrides still apply." : "Default public prices are now OFF. Product overrides still apply.");
    } catch (e) {
      notify(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent, publishNow = false) {
    event.preventDefault();
    if (!editing || busy || imageUploading) return;
    const fail=(message:string)=>{setError(message);notify(message);};
    const missing:string[]=[];
    if(!editing.editorial.name.en.trim())missing.push('Product Name is required.');
    const slugError=validateSlugField(editing.editorial.slug,'smart-curtain-motor');
    if(slugError)missing.push(slugError);
    if(!editing.sku.trim())missing.push('Product Code (SKU) is required.');
    if(!editing.categoryId)missing.push('Please select a category.');
    if(missing.length)return fail('Please complete the product details:\n'+missing.join('\n'));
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
      const validated=productInput.safeParse(payload);
      if(!validated.success){
        const labels:Record<string,string>={sku:"Product Code (SKU)",categoryId:"Category","editorial.name":"Product name","editorial.description":"Description","editorial.slug":"Web page link","unit":"Unit","unitPrice":"Unit price","editorial.manufacturerUrl":"Manufacturer URL","editorial.specifications":"Specifications","editorial.images":"Images"};
        fail("Please check product details:\n"+validated.error.issues.map(issue=>{const path=issue.path.join('.');const label=Object.entries(labels).find(([prefix])=>path===prefix||path.startsWith(prefix+'.'))?.[1]||path;return `${label}: ${issue.message}`;}).join('\n'));return;
      }
      const saved = await api<{ id: string; revision: number }>("products", editing.id ? "PUT" : "POST", payload);
      setEditing(current=>current?{...current,id:saved.id,revision:saved.revision}:null);
      records.reload();
      if (publishNow && hasAccess(actor, "products.publish")) {
        try {await api(`products/${saved.id}/publish`, "POST", { revision: saved.revision });}
        catch(error){throw new Error('Product draft saved, but publishing failed. '+formatAdminError(error));}
      }
      setEditing(null);
      records.reload();
      notify(
        publishNow
          ? "Product saved and published to the live website."
          : "Product draft saved. Publish it when ready for the public website.",
      );
    } catch (e) {
      const message=formatAdminError(e);setError(message);notify(message);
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

  const visibleRows = records.data?.rows || [];
  return (
    <>
      {!categories.loading && !categories.data?.length && (
        <p className="a-notice">Create a category before adding products.</p>
      )}
      <section className="a-panel">
        <div className="a-filters a-product-filters">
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
          <input
            name="productSearchQuery"
            maxLength={120}
            aria-label="Search products"
            placeholder="Search by product name or code (SKU)…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <details className="a-catalog-actions" onClick={event=>{if((event.target as Element).closest('button')){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}} onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}}>
            <summary>Actions <Icon name="chevron"/></summary>
            <div className="a-catalog-actions-menu">
              <Button disabled={!hasAccess(actor,"products.create")||!categories.data?.length||busy} onClick={()=>open()}>New product</Button>
              <button type="button" className="a-button a-button-secondary" aria-pressed={showPublicPrice} disabled={!canTogglePublicPrice||busy||records.loading||!records.data} onClick={()=>void toggleGlobalPrice()}>{showPublicPrice?'Hide default prices':'Show default prices'}</button>
            </div>
          </details>
        </div>
        {records.error && (
          <p role="alert" className="a-validation">
            {records.error}
          </p>
        )}
        <div className="a-table-wrap" tabIndex={0} role="region" aria-label="Products register">
          <table className="a-table a-table-responsive a-product-register">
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
                const availability = row.draft?.availabilityStatus === "out-of-stock" || (hasAccess(actor,"inventory.view") && Number(row.inventory?.quantity||0)<1) ? "Out of stock" : row.draft?.availabilityStatus === "pre-order" ? "Pre Order" : "In Stock";
                const visibilityMode = row.draft?.priceVisibility || "inherit";
                const publicShown = resolvePublicPriceVisibility(showPublicPrice, visibilityMode);
                const categoryMeta = twoLayerCategories.find((item) => item.row.id === row.categoryId);
                const categoryHidden =
                  row.category?.status !== "PUBLISHED" ||
                  (row.category?.parent ? row.category.parent.status !== "PUBLISHED" : false);
                const qtyNum = Number(row.inventory?.quantity || 0);
                const reorderNum = Number(row.inventory?.reorderPoint || 0);
                const stockLabel =
                  qtyNum <= 0
                    ? "0 on hand"
                    : qtyNum <= reorderNum
                      ? `${row.inventory?.quantity} · Low`
                      : `${row.inventory?.quantity} ${row.unit}`;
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
                    <td data-label="Availability">
                      <span className={`a-status-label ${availability === "Out of stock" ? "status-muted" : availability === "Pre Order" ? "status-warn" : "status-good"}`}>
                        {availability}
                      </span>
                    </td>
                    <td data-label="Publication">
                      <span className={`a-status-label ${row.status === "PUBLISHED" ? "status-good" : "status-muted"}`}>
                        {STATUS_LABELS[row.status] || row.status}
                      </span>
                      {row.status === "PUBLISHED" && categoryHidden && (
                        <small className="a-cat-warning-text">Hidden on site (category is Draft)</small>
                      )}
                      {row.status === "PUBLISHED" && !categoryHidden && row.draft?.contentKind === "verified-product" && (
                        <>
                          {" · "}
                          <a href={`/en/products?product=${encodeURIComponent(row.slug)}`} target="_blank" rel="noopener noreferrer">
                            Live ↗
                          </a>
                        </>
                      )}
                    </td>
                    <td data-label="Stock">
                      {hasAccess(actor, "inventory.view") ? (
                        <span className={`a-status-label ${qtyNum <= 0 ? "status-muted" : qtyNum <= reorderNum ? "status-warn" : "status-good"}`}>
                          {stockLabel}
                        </span>
                      ) : (
                        "Restricted"
                      )}
                    </td>
                    {hasAccess(actor, "pricing.view") && (
                      <td data-label="Private / Public BDT" className="a-money">
                        <span>{row.privatePrice?.unitPrice || "Unset"}</span>
                        <small>{row.privatePrice?.unitPrice ? (publicShown ? "Public: ON" : "Public: OFF") : "No price set"}</small>
                        {canTogglePublicPrice && <select name={`price-visibility-${row.id}`} aria-label={`Price visibility for ${row.draft?.name.en||row.slug}`} value={visibilityMode} disabled={busy||row.status==='ARCHIVED'} onChange={async e=>{
                          setBusy(true);try{await api(`products/${row.id}/price-visibility`,'POST',{revision:row.revision,visibility:e.target.value});records.reload();notify('Public price visibility updated.');}catch(error){notify(formatAdminError(error));}finally{setBusy(false);}
                        }}><option value="inherit">Default ({showPublicPrice?'ON':'OFF'})</option><option value="show">Show price</option><option value="hide">Hide price</option></select>}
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
                          <Button secondary danger disabled={busy || row.status === "ARCHIVED"} onClick={() => confirmState(row, "archive")}>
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
            No products match the current search or category.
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
                      maxLength={3000}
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
                    maxLength={101}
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
                    maxLength={20}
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
                          availabilityStatus: e.target.value as "in-stock" | "pre-order" | "out-of-stock",
                        },
                      })
                    }
                  >
                    <option value="out-of-stock">Out of stock</option>
                    <option value="in-stock">In Stock</option>
                    <option value="pre-order">Pre Order</option>
                  </select>
                </Field>
                <Field label="Public price visibility">
                  <select
                    name="productPriceVisibility"
                    disabled={!hasAccess(actor,"pricing.update")}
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
                      maxLength={15}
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
                    maxLength={2048}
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
                    max={100000}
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
                  onUploadingChange={setImageUploading}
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
                        name="product-description-bn" maxLength={3000}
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
              {imageUploading && <p role="status" className="a-support">Wait for the image upload to finish before saving.</p>}
              {error && (
                <p role="alert" className="a-validation">
                  {error}
                </p>
              )}
              <footer className="a-modal-footer">
                <button disabled={busy||imageUploading} type="submit" className="a-button" data-secondary={hasAccess(actor, "products.publish") || undefined}>
                  {busy ? "Saving…" : "Save Draft"}
                </button>
                {hasAccess(actor, "products.publish") && (
                  <button
                    disabled={busy||imageUploading}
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

function categoryTranslation(row: CategoryRow | undefined, key: "name" | "description", locale: string) {
  return row?.translations.find((t) => t.locale === locale)?.[key]?.trim() || "";
}

export function LiveCategories({ actor, notify }: { actor: AccessProfile; notify: (s: string) => void }) {
  const records = useRemote<CategoryRow[]>("categories");
  const [editing, setEditing] = useState<z.infer<typeof categoryInput> | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "PUBLISHED" | "DRAFT" | "ATTENTION" | "ARCHIVED">("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmAction = useConfirm();
  const dialog = useDialogFocus(!!editing);

  const rawAll = records.data || [];
  const archivedList = rawAll.filter((c) => c.status === "ARCHIVED");
  const all = statusFilter === "ARCHIVED" ? archivedList : rawAll.filter((c) => c.status !== "ARCHIVED");
  const byOrder = (a: CategoryRow, b: CategoryRow) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug);
  const parents = all.filter((c) => !c.parentId).sort(byOrder);
  const parentMap = new Map(parents.map((p) => [p.id, p]));
  const childrenByParent = new Map<string, CategoryRow[]>();
  const orphans: CategoryRow[] = [];

  for (const row of all) {
    if (!row.parentId) continue;
    if (parentMap.has(row.parentId)) {
      const list = childrenByParent.get(row.parentId) || [];
      list.push(row);
      childrenByParent.set(row.parentId, list);
    } else {
      orphans.push(row);
    }
  }
  for (const list of childrenByParent.values()) list.sort(byOrder);
  orphans.sort(byOrder);

  const activeRows = rawAll.filter((c) => c.status !== "ARCHIVED");
  const totalParents = activeRows.filter((c) => !c.parentId).length;
  const totalChildren = activeRows.filter((c) => Boolean(c.parentId)).length;
  const publishedCount = activeRows.filter((c) => c.status === "PUBLISHED").length;
  const hiddenPublishedChildren = activeRows.filter(
    (c) => c.parentId && c.status === "PUBLISHED" && parentMap.get(c.parentId)?.status !== "PUBLISHED",
  ).length;

  const normalizedQuery = search.trim().toLowerCase();
  const matchesQuery = (row: CategoryRow) => {
    if (!normalizedQuery) return true;
    const en = categoryTranslation(row, "name", "en").toLowerCase();
    const bn = categoryTranslation(row, "name", "bn").toLowerCase();
    const desc = categoryTranslation(row, "description", "en").toLowerCase();
    return en.includes(normalizedQuery) || bn.includes(normalizedQuery) || desc.includes(normalizedQuery) || row.slug.toLowerCase().includes(normalizedQuery);
  };
  const matchesStatus = (row: CategoryRow, parent?: CategoryRow) => {
    if (!statusFilter) return true;
    if (statusFilter === "ATTENTION") {
      return Boolean(parent && row.status === "PUBLISHED" && parent.status !== "PUBLISHED");
    }
    return row.status === statusFilter;
  };

  const visibleParents = parents.flatMap((parent) => {
    const kids = childrenByParent.get(parent.id) || [];
    const matchingKids = kids.filter((child) => matchesQuery(child) && matchesStatus(child, parent));
    const parentMatches = matchesQuery(parent) && matchesStatus(parent);
    if (!parentMatches && matchingKids.length === 0) return [];
    const shownKids = normalizedQuery || statusFilter === "ATTENTION" ? matchingKids : kids.filter((child) => matchesStatus(child, parent));
    return [{ parent, kids: normalizedQuery || statusFilter ? shownKids : kids, allKids: kids }];
  });

  const hasChildren = Boolean(editing?.id && rawAll.some((c) => c.parentId === editing.id && c.status !== "ARCHIVED"));
  const eligibleParents = activeRows.filter((c) => !c.parentId && c.id !== editing?.id);

  function open(row?: CategoryRow, presetParentId?: string | null) {
    const nextSortOrder =
      presetParentId && !row
        ? (childrenByParent.get(presetParentId)?.length || 0)
        : !row
          ? parents.length
          : row.sortOrder || 0;
    setError("");
    setEditing({
      ...(row ? { id: row.id } : {}),
      slug: row?.slug || "",
      name: { en: categoryTranslation(row, "name", "en"), bn: categoryTranslation(row, "name", "bn") },
      description: { en: categoryTranslation(row, "description", "en"), bn: categoryTranslation(row, "description", "bn") },
      parentId: row ? row.parentId || null : presetParentId || null,
      revision: row?.revision || 0,
      publish: row ? row.status === "PUBLISHED" : true,
      sortOrder: nextSortOrder,
    });
  }

  async function save(event?: FormEvent, overridePublish?: boolean) {
    event?.preventDefault();
    if (!editing || busy) return;
    if (!editing.name.en.trim()) return setError("Category Name (English) is required.");
    const slugError = validateSlugField(editing.slug, editing.parentId ? "smart-downlights" : "smart-lighting");
    if (slugError) return setError(slugError);
    const payload = overridePublish === undefined ? editing : { ...editing, publish: overridePublish };
    setBusy(true);
    setError("");
    try {
      await api("categories", payload.id ? "PUT" : "POST", payload);
      setEditing(null);
      records.reload();
      notify(
        payload.publish
          ? "Category saved and published. Live storefront menus and filters are now updated."
          : "Category saved as Draft (hidden from public storefront).",
      );
    } catch (e) {
      setError(formatAdminError(e));
    } finally {
      setBusy(false);
    }
  }

  function requestTogglePublish(row: CategoryRow) {
    if (busy || row.status === "ARCHIVED" || !hasAccess(actor, "categories.publish")) return;
    const nextPublish = row.status !== "PUBLISHED";
    const childList = childrenByParent.get(row.id) || [];
    const pubChildren = childList.filter((c) => c.status === "PUBLISHED").length;
    const prodCount = row._count?.products || 0;
    const execute = async () => {
      setBusy(true);
      try {
        await api("categories", "PUT", {
          id: row.id,
          slug: row.slug,
          name: { en: categoryTranslation(row, "name", "en") || row.slug, bn: categoryTranslation(row, "name", "bn") },
          description: { en: categoryTranslation(row, "description", "en"), bn: categoryTranslation(row, "description", "bn") },
          parentId: row.parentId,
          revision: row.revision,
          publish: nextPublish,
          sortOrder: row.sortOrder,
        });
        records.reload();
        notify(
          nextPublish
            ? "Category published to the live website."
            : "Category unpublished and hidden from the public website.",
        );
      } catch (e) {
        notify(formatAdminError(e));
      } finally {
        setBusy(false);
      }
    };
    if (!nextPublish && (pubChildren > 0 || prodCount > 0)) {
      confirmAction({
        title: "Unpublish category?",
        message: `Unpublishing "${categoryName(row)}" will hide it${pubChildren ? `, ${pubChildren} published sub-category(ies),` : ""}${prodCount ? ` and ${prodCount} product(s)` : ""} from the public storefront until published again.`,
        confirmLabel: "Unpublish",
        variant: "danger",
        onConfirm: execute,
      });
      return;
    }
    void execute();
  }

  function requestArchive(row: CategoryRow) {
    const childCount = row._count?.children || 0;
    const productCount = row._count?.products || 0;
    const serviceCount = row._count?.services || 0;
    if (childCount || productCount || serviceCount) {
      notify(
        `Cannot archive "${categoryName(row)}" while it has ${[
          childCount ? `${childCount} sub-category(ies)` : "",
          productCount ? `${productCount} product(s)` : "",
          serviceCount ? `${serviceCount} service(s)` : "",
        ]
          .filter(Boolean)
          .join(", ")}. Move or archive them first.`,
      );
      return;
    }
    confirmAction({
      title: "Archive category?",
      message: `Are you sure you want to archive "${categoryName(row)}"? It will be removed from active categories.`,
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
    });
  }

  function renderSubRow(row: CategoryRow, parent?: CategoryRow) {
    const bnName = categoryTranslation(row, "name", "bn");
    const descEn = categoryTranslation(row, "description", "en");
    const prodCount = row._count?.products || 0;
    const svcCount = row._count?.services || 0;
    const hiddenByParent = Boolean(parent && row.status === "PUBLISHED" && parent.status !== "PUBLISHED");
    const isEmpty = prodCount === 0 && svcCount === 0;
    return (
      <li key={row.id} className="a-cat-child">
        <div className="a-cat-child-main">
          <div className="a-cat-badges">
            <span className="a-cat-tier a-cat-tier-l2">L2 Sub</span>
            <span className="a-cat-order">#{row.sortOrder}</span>
            <span
              className={`a-status-label ${
                hiddenByParent ? "status-warn" : row.status === "PUBLISHED" ? "status-good" : "status-muted"
              }`}
            >
              {hiddenByParent ? "Hidden · Parent Draft" : STATUS_LABELS[row.status] || row.status}
            </span>
          </div>
          <div className="a-cat-titles">
            <strong>{categoryName(row)}</strong>
            {bnName && bnName !== categoryName(row) && <span className="a-cat-bn">{bnName}</span>}
          </div>
          <p className="a-cat-meta">
            <code>/{row.slug}</code>
            <span>{prodCount} {prodCount === 1 ? "product" : "products"}</span>
            {svcCount > 0 && <span>{svcCount} {svcCount === 1 ? "service" : "services"}</span>}
          </p>
          {descEn && <p className="a-cat-desc">{descEn}</p>}
        </div>
        <div className="a-cat-actions">
          <Button
            secondary
            disabled={row.status === "ARCHIVED" || !hasAccess(actor, "categories.update") || busy}
            onClick={() => open(row)}
          >
            Edit
          </Button>
          {row.status !== "ARCHIVED" && hasAccess(actor, "categories.publish") && (
            <Button secondary disabled={busy} onClick={() => requestTogglePublish(row)}>
              {row.status === "PUBLISHED" ? "Unpublish" : "Publish"}
            </Button>
          )}
          {row.status !== "ARCHIVED" && hasAccess(actor, "categories.archive") && (
            <button
              type="button"
              className={`a-button a-button-secondary ${isEmpty ? "a-button-danger-outline" : ""}`.trim()}
              disabled={busy}
              onClick={() => requestArchive(row)}
            >
              Archive
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <>
      <div className="a-cat-summary" aria-label="Category hierarchy overview">
        <div className="a-cat-stat">
          <span>Parent categories (L1)</span>
          <strong>{totalParents}</strong>
        </div>
        <div className="a-cat-stat">
          <span>Sub-categories (L2)</span>
          <strong>{totalChildren}</strong>
        </div>
        <div className="a-cat-stat">
          <span>Published / Active</span>
          <strong>{publishedCount} / {activeRows.length}</strong>
        </div>
        {hiddenPublishedChildren > 0 && (
          <button
            type="button"
            className="a-cat-stat a-cat-stat-warn"
            onClick={() => setStatusFilter((cur) => (cur === "ATTENTION" ? "" : "ATTENTION"))}
          >
            <span>Hidden (Parent Draft)</span>
            <strong>{hiddenPublishedChildren}</strong>
          </button>
        )}
      </div>

      <section className="a-panel">
        <div className="a-cat-toolbar">
          <label className="a-search-field">
            <Icon name="search" />
            <input
              name="categorySearch"
              type="search"
              placeholder="Search category or slug…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            name="categoryStatusFilter"
            aria-label="Filter categories by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | "PUBLISHED" | "DRAFT" | "ATTENTION" | "ARCHIVED")}
          >
            <option value="">Active states</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft / hidden</option>
            {hiddenPublishedChildren > 0 && <option value="ATTENTION">Hidden sub-categories ({hiddenPublishedChildren})</option>}
            {archivedList.length > 0 && <option value="ARCHIVED">Archived ({archivedList.length})</option>}
          </select>
          <div className="a-cat-toolbar-actions">
            <Button
              secondary
              disabled={parents.length === 0}
              onClick={() => {
                const anyExpanded = parents.some((p) => !collapsed[p.id]);
                setCollapsed(Object.fromEntries(parents.map((p) => [p.id, anyExpanded])));
              }}
            >
              {parents.some((p) => !collapsed[p.id]) ? "Collapse all" : "Expand all"}
            </Button>
            <Button disabled={!hasAccess(actor, "categories.create") || busy} onClick={() => open(undefined, null)}>
              + Add parent category
            </Button>
          </div>
        </div>

        {records.error && <p role="alert" className="a-validation a-cat-feedback">{records.error}</p>}
        {records.loading && !all.length && <p className="a-inline-note a-cat-feedback" role="status">Loading categories…</p>}

        <div className="a-cat-tree">
          {visibleParents.map(({ parent, kids, allKids }) => {
            const isExpanded = Boolean(normalizedQuery || statusFilter) || !collapsed[parent.id];
            const bnName = categoryTranslation(parent, "name", "bn");
            const descEn = categoryTranslation(parent, "description", "en");
            const directProducts = parent._count?.products || 0;
            const branchProducts = directProducts + allKids.reduce((sum, c) => sum + (c._count?.products || 0), 0);
            const branchServices = (parent._count?.services || 0) + allKids.reduce((sum, c) => sum + (c._count?.services || 0), 0);
            const isEmpty = allKids.length === 0 && directProducts === 0 && (parent._count?.services || 0) === 0;
            return (
              <article key={parent.id} className={`a-cat-group ${parent.status === "DRAFT" ? "a-cat-group-draft" : ""}`}>
                <header className="a-cat-parent-row">
                  <button
                    type="button"
                    className="a-cat-collapse-btn"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Collapse" : "Expand"} ${categoryName(parent)} sub-categories`}
                    onClick={() => setCollapsed((prev) => ({ ...prev, [parent.id]: !prev[parent.id] }))}
                  >
                    <Icon name="chevron" />
                  </button>
                  <div className="a-cat-parent-main">
                    <div className="a-cat-badges">
                      <span className="a-cat-tier a-cat-tier-l1">L1 Parent</span>
                      <span className="a-cat-order">#{parent.sortOrder}</span>
                      <span className={`a-status-label ${parent.status === "PUBLISHED" ? "status-good" : "status-muted"}`}>
                        {STATUS_LABELS[parent.status] || parent.status}
                      </span>
                      <span className="a-cat-chip">{allKids.length} {allKids.length === 1 ? "sub-category" : "sub-categories"}</span>
                      <span className="a-cat-chip">{branchProducts} {branchProducts === 1 ? "product" : "products"}</span>
                      {branchServices > 0 && <span className="a-cat-chip">{branchServices} {branchServices === 1 ? "service" : "services"}</span>}
                    </div>
                    <div className="a-cat-titles">
                      <h3>{categoryName(parent)}</h3>
                      {bnName && bnName !== categoryName(parent) && <span className="a-cat-bn">{bnName}</span>}
                    </div>
                    <p className="a-cat-meta">
                      <code>/{parent.slug}</code>
                      {parent.status === "PUBLISHED" && (
                        <a href={`/en/products?category=${encodeURIComponent(parent.slug)}`} target="_blank" rel="noopener noreferrer">
                          View on site ↗
                        </a>
                      )}
                    </p>
                    {descEn && <p className="a-cat-desc">{descEn}</p>}
                  </div>
                  <div className="a-cat-actions">
                    <Button
                      secondary
                      disabled={!hasAccess(actor, "categories.create") || parent.status === "ARCHIVED" || busy}
                      onClick={() => open(undefined, parent.id)}
                    >
                      + Add sub
                    </Button>
                    <Button
                      secondary
                      disabled={parent.status === "ARCHIVED" || !hasAccess(actor, "categories.update") || busy}
                      onClick={() => open(parent)}
                    >
                      Edit
                    </Button>
                    {parent.status !== "ARCHIVED" && hasAccess(actor, "categories.publish") && (
                      <Button secondary disabled={busy} onClick={() => requestTogglePublish(parent)}>
                        {parent.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                      </Button>
                    )}
                    {parent.status !== "ARCHIVED" && hasAccess(actor, "categories.archive") && (
                      <button
                        type="button"
                        className={`a-button a-button-secondary ${isEmpty ? "a-button-danger-outline" : ""}`.trim()}
                        disabled={busy}
                        onClick={() => requestArchive(parent)}
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </header>

                {isExpanded && (
                  <div className="a-cat-children-wrap">
                    {kids.length > 0 ? (
                      <ul className="a-cat-children">{kids.map((child) => renderSubRow(child, parent))}</ul>
                    ) : (
                      <div className="a-cat-children-empty">
                        <span>No sub-categories under {categoryName(parent)} yet.</span>
                        {hasAccess(actor, "categories.create") && (
                          <button type="button" className="a-text-button" onClick={() => open(undefined, parent.id)}>
                            + Add first sub-category
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {orphans.length > 0 && (statusFilter === "" || statusFilter === "ARCHIVED") && (
            <article className="a-cat-group">
              <header className="a-cat-parent-row">
                <div className="a-cat-parent-main">
                  <div className="a-cat-badges">
                    <span className="a-cat-tier a-cat-tier-l2">{statusFilter === "ARCHIVED" ? "Archived Sub-categories" : "Orphaned Sub-categories"}</span>
                  </div>
                  <h3>{statusFilter === "ARCHIVED" ? "Archived Layer 2 Sub-categories" : "Archived / Missing Parent"}</h3>
                </div>
              </header>
              <div className="a-cat-children-wrap">
                <ul className="a-cat-children">{orphans.filter((row) => matchesQuery(row)).map((row) => renderSubRow(row))}</ul>
              </div>
            </article>
          )}
        </div>

        {!records.loading && visibleParents.length === 0 && (
          <p className="a-table-empty">
            {search || statusFilter ? "No categories match the current search or filter." : "No categories have been created."}
          </p>
        )}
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
            aria-labelledby="live-category-modal-title"
          >
            <header>
              <h2 id="live-category-modal-title">
                {editing.id
                  ? editing.parentId
                    ? "Edit sub-category (Layer 2)"
                    : "Edit parent category (Layer 1)"
                  : editing.parentId
                    ? "Add sub-category (Layer 2)"
                    : "Add parent category (Layer 1)"}
              </h2>
              <Button secondary disabled={busy} onClick={() => setEditing(null)}>
                Close
              </Button>
            </header>
            <form noValidate onSubmit={(e) => void save(e)}>
              <div className="a-form-grid">
                <div className="a-wide">
                  <Field label="Category Name (English) *">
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
                  <Field label="Description (English)">
                    <textarea
                      name="category-description-en"
                      rows={2}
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
                <Field label="Hierarchy / Parent category">
                  <select
                    name="categoryParentId"
                    disabled={hasChildren}
                    value={editing.parentId || ""}
                    onChange={(e) => setEditing({ ...editing, parentId: e.target.value || null })}
                  >
                    <option value="">Layer 1 — Top-Level Parent</option>
                    {eligibleParents.map((c) => (
                      <option key={c.id} value={c.id}>
                        Sub-category of: {categoryName(c)} {c.status === "DRAFT" ? "(Draft)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Publication state">
                  <select
                    name="categoryPublish"
                    disabled={!hasAccess(actor, "categories.publish")}
                    value={String(editing.publish)}
                    onChange={(e) => setEditing({ ...editing, publish: e.target.value === "true" })}
                  >
                    <option value="false">Draft / hidden</option>
                    <option value="true">Published (live on website)</option>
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
                  <summary>Bengali translations (bn) — optional (defaults to English on site if blank)</summary>
                  <div className="a-form-grid">
                    <Field label="Category Name (bn)">
                      <input
                        name="category-name-bn"
                        value={editing.name.bn}
                        onChange={(e) => setEditing({ ...editing, name: { ...editing.name, bn: e.target.value } })}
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
                  This Layer 1 category has active sub-categories, so it must remain a Top-Level Parent (maximum 2 layers enforced).
                </p>
              )}
              {error && (
                <p role="alert" className="a-validation">
                  {error}
                </p>
              )}
              <footer className="a-panel-bottom">
                <button className="a-button" type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save category"}
                </button>
                {hasAccess(actor, "categories.publish") && !editing.publish && (
                  <Button secondary disabled={busy} onClick={() => void save(undefined, true)}>
                    Save &amp; publish
                  </Button>
                )}
                <Button secondary disabled={busy} onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

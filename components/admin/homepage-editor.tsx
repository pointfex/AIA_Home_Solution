"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { BrandArtwork } from "@/components/site/brand-artwork";
import { Hero } from "@/components/site/hero";
import { usePublished } from "@/components/site/published-provider";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { englishContent } from "@/lib/business/english-content";
import { hasLegacyTranslations } from "@/lib/business/legacy-translations";
import { contentInput, imagePath, officeLocationSchema } from "@/lib/business/validation";
import { href, type Locale } from "@/lib/i18n";
import { homepageCollections, homepagePresentation, officeMapLinks, parseGoogleMapsCoordinates, phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { useConfirm } from "./confirm-dialog";
import { api, useRemote } from "./live-api";
import { Button, Field } from "./ui";
import { MediaAttachmentControl } from "./media-attachment";

type ContentDraft = z.infer<typeof contentInput>;
type Page = "home" | "contact";
type PageRow = {
  id: string;
  revision: number;
  status: string;
  draft: unknown;
  translations: { locale: string; title: string; body: unknown; seo: unknown }[];
};
type EditorProps = { actor: AccessProfile; locale: Locale; notify: (message: string) => void };
type PageBody = ContentDraft["body"]["en"];
type HomepageFields = NonNullable<PageBody["homepage"]>;
type HeroOverlay = NonNullable<HomepageFields["videoOverlay"]>;

function pageDraft(page: Page, row?: PageRow): ContentDraft {
  const stored = contentInput.safeParse(englishContent(row?.draft));
  if (stored.success) return { ...stored.data, id: row?.id, revision: row?.revision ?? 0 };
  if (row?.draft != null) throw stored.error;

  const en = row?.translations?.find(translation => translation.locale === "en");
  const initial = {
    id: row?.id,
    revision: row?.revision ?? 0,
    slug: page,
    kind: "PAGE" as const,
    title: { en: en?.title ?? (page === "home" ? "Home" : "Contact") },
    body: { en: en?.body ?? {} },
    seo: {
      en: { title: "", description: "", ...(en?.seo as object) },
    },
  };
  return contentInput.parse(initial);
}

function usePageEditor(page: Page, actor: AccessProfile, notify: EditorProps["notify"]) {
  const remote = useRemote<PageRow[]>(`content?slug=${page}`);
  const confirm = useConfirm();
  const router = useRouter();
  const [edited, setEdited] = useState<ContentDraft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const row = remote.data?.[0];

  let draft: ContentDraft;
  try {
    draft = edited ?? pageDraft(page, row);
  } catch {
    return { remote, error: "The saved page contains invalid data and could not be opened.", draft: null };
  }

  const legacyBlocked = !!row && hasLegacyTranslations(row.draft);
  const canEdit = !legacyBlocked && hasAccess(actor, draft.id ? "content.update" : "content.create");
  const canPublish = !legacyBlocked && hasAccess(actor, "content.publish");
  function amend(body: PageBody) {
    setEdited({ ...draft, body: { ...draft.body, en: body } });
  }
  function save(
    publish: boolean,
    body: PageBody = draft.body.en,
    options?: { onSaved?: () => void },
  ) {
    if (busy || remote.loading || !canEdit || (publish && !canPublish)) return;
    const parsed = contentInput.safeParse({ ...draft, body: { ...draft.body, en: body } });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const data = parsed.data;
    setError("");
    async function write() {
      setBusy(true);
      try {
        const saved = await api<PageRow>("content", data.id ? "PUT" : "POST", data);
        const savedDraft = { ...data, id: saved.id, revision: saved.revision };
        setEdited(savedDraft);
        if (publish) {
          const published = await api<PageRow>(`content/${saved.id}/publish`, "POST", { revision: saved.revision });
          setEdited({ ...savedDraft, revision: published.revision });
          router.refresh();
        }
        options?.onSaved?.();
        notify(publish ? "Changes published to the website." : "Draft saved privately.");
      } catch (failure) {
        setError(formatAdminError(failure));
      } finally {
        setBusy(false);
      }
    }
    if (publish) {
      confirm({
        title: page === "home" ? "Publish homepage changes?" : "Publish contact details?",
        message: "These changes will appear on the public website.",
        confirmLabel: "Publish",
        onConfirm: write,
      });
    } else {
      void write();
    }
  }

  return {
    draft,
    amend,
    save,
    reload: () => {
      setEdited(undefined);
      remote.reload();
    },
    canEdit,
    canPublish,
    legacyBlocked,
    busy,
    error,
    setError,
    remote,
  };
}

function PageLoadStatus({ error, retry }: { error: string; retry: () => void }) {
  return <section className="a-panel a-panel-pad">
    {error ? <>
      <p role="alert">{error}</p>
      <div className="a-register-actions"><Button secondary onClick={retry}>Retry</Button></div>
    </> : <p role="status">Loading page settings…</p>}
  </section>;
}

function PageActions({ busy, canEdit, canPublish, error, save }: {
  busy: boolean; canEdit: boolean; canPublish: boolean; error: string; save: (publish: boolean) => void;
}) {
  return <section className="a-panel a-panel-pad">
    {error && <p role="alert">{error}</p>}
    <div className="a-register-actions">
      <Button secondary disabled={!canEdit || busy} onClick={() => save(false)}>Save draft</Button>
      <Button disabled={!canEdit || !canPublish || busy} onClick={() => save(true)}>
        {busy ? "Saving…" : "Publish"}
      </Button>
    </div>
  </section>;
}

function HeroOverlayFields({ media, value, edit }: {
  media: "Photo" | "Video"; value: HeroOverlay; edit: (change: Partial<HeroOverlay>) => void;
}) {
  const prefix = media.toLowerCase();
  return <>
    <Field wide label={`${media} headline`}>
      <input name={`${prefix}Headline`} maxLength={180} value={value.headline ?? ""}
        onChange={event => edit({ headline: event.target.value })} />
    </Field>
    <Field wide label={`${media} subtitle`}>
      <textarea name={`${prefix}Subtitle`} maxLength={1000} rows={2} value={value.subtitle ?? ""}
        onChange={event => edit({ subtitle: event.target.value })} />
    </Field>
    {([["primaryCta", "primary"], ["secondaryCta", "secondary"]] as const).map(([key, label]) => {
      const cta = value[key] ?? { label: "", href: "" };
      function update(change: Partial<typeof cta>) {
        const next = { ...cta, ...change };
        edit({ [key]: next.label.trim() || next.href.trim() ? next : null });
      }
      return <div key={key} className="a-wide grid gap-4 sm:grid-cols-2">
        <Field label={`${media} ${label} button label`}>
          <input name={`${prefix}${key}Label`} maxLength={80} value={cta.label}
            onChange={event => update({ label: event.target.value })} />
        </Field>
        <Field label={`${media} ${label} button link`}>
          <input name={`${prefix}${key}Link`} maxLength={2048} value={cta.href} placeholder="/products"
            onChange={event => update({ href: event.target.value })} />
        </Field>
      </div>;
    })}
  </>;
}

export function HomepageEditor({ actor, locale, notify }: EditorProps) {
  const site = usePublished();
  const editor = usePageEditor("home", actor, notify);
  const [previewOpen, setPreviewOpen] = useState(false);
  if (!editor.draft || editor.remote.loading || editor.remote.error) {
    return <PageLoadStatus error={editor.remote.error || editor.error} retry={editor.remote.reload} />;
  }

  const body = editor.draft.body.en;
  const fields = body.homepage;
  const visual = homepagePresentation(site, body);
  const office = storefrontOffice(site, "en");
  const { featured, products, domains, services, projects, partners, reviews } = homepageCollections(site);
  const edit = (change: Partial<HomepageFields>) => editor.amend({ ...body, homepage: { ...fields, ...change } });
  const videoUrl = fields?.heroYoutubeUrl === undefined && visual.videoId
    ? `https://www.youtube.com/watch?v=${visual.videoId}`
    : fields?.heroYoutubeUrl ?? "";
  const photo = {
    ...visual.photo,
    primaryCta: fields?.primaryCta === undefined ? visual.photo.primaryCta : fields.primaryCta,
    secondaryCta: fields?.secondaryCta === undefined ? visual.photo.secondaryCta : fields.secondaryCta,
  };
  const videoOverlay = fields?.videoOverlay ?? visual.video;
  const destination = (module: string) => href(locale, `admin/${module}`);

  return <div className="a-administration-stack">
    <section className="a-panel a-panel-pad a-cms-panel">
      <div className="a-cms-panel-head">
        <h2>Homepage banner</h2>
        <p className="a-support">The photo and video fill the first screen. Leave the headline or subtitle blank to hide it. To show a button, enter both a label and a site path or HTTPS link. Clear both fields to hide it.</p>
      </div>
      {editor.legacyBlocked && <p role="alert" className="a-validation">This saved page contains older translations. Editing and image uploads are blocked until the approved data migration preserves them.</p>}
      <fieldset className="a-form-grid" disabled={!editor.canEdit || editor.busy}>
        <legend>Photo banner</legend>
        <MediaAttachmentControl label="Banner photo" src={body.heroImage} actor={actor}
          onChange={image => editor.amend({ ...body, heroImage: image?.src })} />
        <HeroOverlayFields media="Photo" value={photo}
          edit={change => edit({ ...(videoUrl ? { videoOverlay } : {}), ...change })} />
      </fieldset>
      <fieldset className="a-form-grid mt-6 border-t border-(--ui-border) pt-4" disabled={!editor.canEdit || editor.busy}>
        <legend>Video banner</legend>
        <Field wide label="YouTube video URL">
          <input name="heroYoutubeUrl" type="text" inputMode="url" maxLength={2048} value={videoUrl} placeholder="https://youtu.be/…"
            onChange={event => edit({
              heroYoutubeUrl: event.target.value || null,
              videoOverlay: fields?.videoOverlay ?? (videoUrl ? videoOverlay : {}),
            })} />
          <small>The photo banner is shown while the video loads, when it is stopped, or when it cannot play.</small>
        </Field>
        <HeroOverlayFields media="Video" value={videoOverlay}
          edit={change => edit({ videoOverlay: { ...videoOverlay, ...change } })} />
      </fieldset>
    </section>

    <section className="a-panel a-panel-pad">
      <h2>Brand identity &amp; logo</h2>
      <div className="a-form-grid">
        {(["light", "dark"] as const).map(appearance => (
          <figure key={appearance} className={`rounded-(--sf-radius-card) border border-(--ui-border) p-4 ${appearance === "light" ? "bg-(--sf-page) text-(--sf-ink)" : "bg-(--sf-dark) text-(--sf-white)"}`}>
            <figcaption>{appearance === "light" ? "Light logo" : "Dark logo"}</figcaption>
            <div className="mt-3 w-32 max-w-full">
              <BrandArtwork variants={site.company.logos.header} appearance={appearance} />
            </div>
          </figure>
        ))}
      </div>
      <div className="a-register-actions">
        <Link className="a-button a-button-secondary whitespace-normal!" href={destination("footer")}>Edit logo in Footer &amp; Company Profile <Icon name="arrow" /></Link>
        <Link className="a-button a-button-secondary whitespace-normal!" href={destination("settings")}>Company Settings <Icon name="arrow" /></Link>
      </div>
    </section>

    <section className="a-panel a-panel-pad">
      <h2>Location &amp; footer</h2>
      <fieldset className="a-form-grid" disabled={!editor.canEdit || editor.busy}>
        <Field wide label="Footer tagline">
          <textarea name="footerTagline" maxLength={500} value={visual.footerTagline} onChange={event => edit({ footerTagline: event.target.value })} />
        </Field>
        <Field label="Copyright">
          <input name="footerCopyright" maxLength={200} value={visual.footerCopyright} onChange={event => edit({ footerCopyright: event.target.value })} />
        </Field>
        <Field label="Office summary">
          <input name="footerAddressSummary" maxLength={240} value={visual.footerAddressSummary} onChange={event => edit({ footerAddressSummary: event.target.value })} />
        </Field>
      </fieldset>
      <p className="a-support mt-4">Published address: {office.address}</p>
      <div className="a-register-actions">
        <Link className="a-button whitespace-normal!" href={destination("contact")}>Edit Location, Map &amp; Contact Details <Icon name="arrow" /></Link>
      </div>
    </section>

    <section className="a-panel a-panel-pad">
      <h2>Live homepage sections</h2>
      <div className="a-form-grid">
        {[
          { name: "Featured products & categories", summary: `${featured.length} featured · ${products.length} published products · ${domains.length} catalog categories`, module: "products", label: "Products" },
          { name: "Services", summary: `${services.length} published`, module: "services", label: "Services" },
          { name: "Projects & clients", summary: `${projects.length} published projects · ${partners.length} client and partner profiles`, module: "projects", label: "Projects" },
          { name: "Certificates & accreditations", summary: `${Object.keys(site.pages).filter(s => s.startsWith("certificate-")).length} published certificates`, module: "certificates", label: "Certificates" },
          { name: "Customer reviews", summary: `${reviews.length} published reviews`, module: "reviews", label: "Reviews" },
        ].map(section => (
          <article key={section.module} className="a-panel a-panel-pad">
            <h3>{section.name}</h3>
            <p className="a-support">{section.summary}</p>
            <Link className="a-text-button" href={destination(section.module)}>Manage in {section.label} <Icon name="arrow" /></Link>
          </article>
        ))}
      </div>
    </section>

    <details className="a-panel a-panel-pad" onToggle={event => setPreviewOpen(event.currentTarget.open)}>
      <summary>Preview homepage draft</summary>
      {previewOpen && <div className="mt-4">
        <div className="storefront-home">
          <Hero preview={{ ...visual, image: imagePath.safeParse(visual.image).success ? visual.image : homepagePresentation(site).image }} />
        </div>
        <section className="storefront-footer p-5">
          <h3 className="text-(--sf-white)!">Footer preview</h3>
          <p>{visual.footerTagline}</p>
          {visual.footerAddressSummary && <p>{visual.footerAddressSummary}</p>}
          <p>{office.address}</p>
          <p>{visual.footerCopyright}</p>
        </section>
      </div>}
    </details>

    <PageActions {...editor} />
  </div>;
}

export function ContactInfoEditor({ actor, notify }: EditorProps) {
  const site = usePublished();
  const editor = usePageEditor("contact", actor, notify);
  const [coordinateEdits, setCoordinateEdits] = useState<{ latitude: string; longitude: string }>();
  const [mapsLink, setMapsLink] = useState("");
  const [mapsLinkNote, setMapsLinkNote] = useState("");
  if (!editor.draft || editor.remote.loading || editor.remote.error) {
    return <PageLoadStatus error={editor.remote.error || editor.error} retry={editor.reload ?? editor.remote.reload} />;
  }

  const body = editor.draft.body.en;
  const office = body.officeLocation ?? storefrontOffice(site, "en");
  const { save: savePage, setError } = editor;
  const coordinates = coordinateEdits ?? {
    latitude: office.coordinates?.latitude.toString() ?? "",
    longitude: office.coordinates?.longitude.toString() ?? "",
  };
  const latNum = Number(coordinates.latitude);
  const lngNum = Number(coordinates.longitude);
  const parsedCoords =
    coordinates.latitude.trim() &&
    coordinates.longitude.trim() &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    Math.abs(latNum) <= 90 &&
    Math.abs(lngNum) <= 180
      ? { latitude: latNum, longitude: lngNum }
      : null;
  const mapPreview = officeMapLinks({ ...office, coordinates: parsedCoords });
  const tel = phoneHref(office.phone);

  function applyMapsLink() {
    const extracted = parseGoogleMapsCoordinates(mapsLink);
    if (!extracted) {
      setMapsLinkNote("Could not find @lat,lng coordinates in that Google Maps URL. Enter latitude & longitude manually or use a full Google Maps URL.");
      return;
    }
    setCoordinateEdits({
      latitude: extracted.latitude.toString(),
      longitude: extracted.longitude.toString(),
    });
    setMapsLinkNote(`Extracted coordinates: ${extracted.latitude}, ${extracted.longitude}`);
  }

  function save(publish: boolean) {
    const latitude = coordinates.latitude.trim(), longitude = coordinates.longitude.trim();
    if (Boolean(latitude) !== Boolean(longitude)) {
      setError("Enter both map coordinates, or leave both blank to use the address.");
      return;
    }
    const parsed = officeLocationSchema.safeParse({
      ...office, coordinates: latitude ? { latitude: Number(latitude), longitude: Number(longitude) } : null,
    });
    if (!parsed.success) {
      setError(`Check ${parsed.error.issues[0].path.join(" ")}. ${parsed.error.issues[0].message}`);
      return;
    }
    savePage(publish, { ...body, officeLocation: parsed.data }, {
      onSaved: () => {
        setCoordinateEdits(undefined);
        setMapsLinkNote("");
      },
    });
  }
  return <div className="a-administration-stack">
    <section className="a-panel a-panel-pad">
      <h2>Location, map &amp; contact details</h2>
      <p className="a-support">Publishing updates the /contact page, footer, and floating WhatsApp button.</p>
      {editor.legacyBlocked && <p role="alert" className="a-validation">This saved page contains older translations. Editing and image uploads are blocked until the approved data migration preserves them.</p>}
      <fieldset className="a-form-grid" disabled={!editor.canEdit || editor.busy}>
        <Field wide label="Office address">
          <textarea name="officeAddress" maxLength={300} value={office.address}
            onChange={event => editor.amend({ ...body, officeLocation: { ...office, address: event.target.value } })} />
        </Field>
        {([["phone", "Phone", "tel"], ["whatsapp", "WhatsApp (international format, e.g. +8801...)", "tel"], ["email", "Email", "email"]] as const).map(([key, label, type]) => (
          <Field key={key} label={label}>
            <input name={key} type={type} maxLength={key === "email" ? 254 : 40} value={office[key]}
              onChange={event => editor.amend({ ...body, officeLocation: { ...office, [key]: event.target.value } })} />
          </Field>
        ))}
        <Field wide label="Extract coordinates from a Google Maps link (optional)">
          <div className="a-contact-maps-import">
            <input
              name="googleMapsUrl"
              type="url"
              placeholder="Paste a Google Maps URL containing @lat,lng or ?q=lat,lng"
              value={mapsLink}
              onChange={event => {
                setMapsLink(event.target.value);
                if (mapsLinkNote) setMapsLinkNote("");
              }}
            />
            <Button secondary disabled={!mapsLink.trim()} onClick={applyMapsLink}>Use link coordinates</Button>
          </div>
          {mapsLinkNote && <p className="a-support">{mapsLinkNote}</p>}
        </Field>
        {(["latitude", "longitude"] as const).map(key => (
          <Field key={key} label={key === "latitude" ? "Map latitude" : "Map longitude"}>
            <input name={key} type="number" step="any" value={coordinates[key]}
              onChange={event => setCoordinateEdits({ ...coordinates, [key]: event.target.value })} />
          </Field>
        ))}
        <MediaAttachmentControl label="Office / showroom photo (optional)" src={body.heroImage} actor={actor}
          onChange={image => editor.amend({ ...body, heroImage: image?.src })} />
      </fieldset>
      {mapPreview.hasLocation && (
        <div className="a-contact-preview-box">
          <div className="a-contact-preview-meta">
            <div>
              <strong>Public contact &amp; map preview</strong>
              <p>{office.address}</p>
              <p>
                {tel && <a href={tel}>{office.phone}</a>}
                {tel && (office.whatsapp || office.email) ? " · " : ""}
                {office.whatsapp ? `WhatsApp: ${office.whatsapp}` : ""}
                {office.whatsapp && office.email ? " · " : ""}
                {office.email && <a href={`mailto:${office.email}`}>{office.email}</a>}
              </p>
            </div>
            <Link className="a-button a-button-secondary" href={mapPreview.directions} target="_blank" rel="noopener noreferrer">
              Open in Google Maps <Icon name="diagonal" />
            </Link>
          </div>
          <iframe
            className="a-contact-preview-map"
            src={mapPreview.embed}
            title="Google Maps — office location preview"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}
    </section>
    <PageActions {...editor} save={save} />
  </div>;
}

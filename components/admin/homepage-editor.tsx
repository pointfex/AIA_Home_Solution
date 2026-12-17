"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { BrandArtwork } from "@/components/site/brand-artwork";
import { Hero } from "@/components/site/hero";
import { usePublished } from "@/components/site/published-provider";
import { AdminApiError, formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { englishContent } from "@/lib/business/english-content";
import { contentInput, homepageSectionIds, imagePath, officeLocationSchema, type HomepageSectionId } from "@/lib/business/validation";
import { applyHomepageSegment, homepageSegmentSchema, publicHomepageSegment, readHomepageSegment, readBannerSlides, resolvedHomepageSectionOrder, type HomepageEditorData, type HomepageSegmentData, type HomepageSegmentId, type HomepageSegmentVersion } from "@/lib/business/homepage-segments";
import { href, type Locale } from "@/lib/i18n";
import { flattenCategories } from "@/lib/category-tree";
import { homepageCollections, homepageFutureTheme, homepagePresentation, officeMapLinks, parseGoogleMapsCoordinates, phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { useConfirm } from "./confirm-dialog";
import { api, useRemote } from "./live-api";
import { Button, Field } from "./ui";
import { MediaAttachmentControl } from "./media-attachment";
import Image from "@/components/ui/image";
import { useDialogFocus } from "./ui";
import { HomepageBannerFields } from "./homepage-banner-fields";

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
type HomepageSpace = NonNullable<HomepageFields["spaces"]>[number];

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

  const canEdit = hasAccess(actor, draft.id ? "content.update" : "content.create");
  const canPublish = hasAccess(actor, "content.publish");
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

export function HomepageEditor(props: EditorProps) {
  const remote = useRemote<HomepageEditorData>("homepage-segments");
  if (!remote.data || remote.loading || remote.error) {
    return <PageLoadStatus error={remote.error} retry={remote.reload} />;
  }
  return <HomepageForm {...props} initial={remote.data} />;
}

function HomepageForm({ actor, locale, notify, initial }: EditorProps & { initial: HomepageEditorData }) {
  const site = usePublished();
  const confirm = useConfirm();
  const [saved, setSaved] = useState(initial);
  const [body, setBody] = useState(initial.draft);
  const [pending, setPending] = useState<{ id: HomepageSegmentId; action: "save" | "publish" | "reload" }>();
  const saving = useRef(false);
  const [errors, setErrors] = useState<Partial<Record<HomepageSegmentId, { message: string; conflict?: boolean }>>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [spaceDraft, setSpaceDraft] = useState<HomepageSpace | null>(null);
  const [spaceError, setSpaceError] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const spaceTitleId = useId();
  const spaceDialog = useDialogFocus(Boolean(spaceDraft));
  const canEdit = hasAccess(actor, "content.update");
  const canPublish = hasAccess(actor, "content.publish");
  const busy = Boolean(pending);
  const fields = body.homepage;
  const visual = homepagePresentation(site, body);
  const office = storefrontOffice(site, "en");
  const { domains, services, projects, partners, reviews } = homepageCollections(site);
  const edit = (change: Partial<HomepageFields>) => setBody(current => ({ ...current, homepage: { ...current.homepage, ...change } }));
  function acceptSegment(id: HomepageSegmentId, version: HomepageSegmentVersion) {
    setBody(current => applyHomepageSegment(current, id, version.draft));
    setSaved(current => ({
      draft: applyHomepageSegment(current.draft, id, version.draft),
      published: version.published ? applyHomepageSegment(current.published, id, version.published) : current.published,
      revisions: { ...current.revisions, [id]: version.revision },
    }));
    setErrors(current => ({ ...current, [id]: undefined }));
  }
  function segmentActions(id: HomepageSegmentId, label: string) {
    const data = readHomepageSegment(body, id);
    const unsaved = JSON.stringify(data) !== JSON.stringify(readHomepageSegment(saved.draft, id));
    const publicData = publicHomepageSegment(id, data);
    const unpublished = JSON.stringify(publicData) !== JSON.stringify(publicHomepageSegment(id, readHomepageSegment(saved.published, id)));
    const error = errors[id];
    const invalidBanner = (id === "future" || id.startsWith("banner-")) && !homepageSegmentSchema(id).safeParse(data).success;
    const disabled = !canEdit || busy || imageUploading || error?.conflict || invalidBanner;
    async function reloadDraft() {
      if (saving.current) return;
      saving.current = true;
      setPending({ id, action: "reload" });
      try {
        acceptSegment(id, await api<HomepageSegmentVersion>(`homepage-segments?segment=${id}`));
      } catch (failure) {
        setErrors(current => ({ ...current, [id]: { message: formatAdminError(failure), conflict: true } }));
      } finally {
        saving.current = false;
        setPending(undefined);
      }
    }
    function save(publish: boolean) {
      async function write() {
        if (saving.current) return;
        saving.current = true;
        setPending({ id, action: publish ? "publish" : "save" });
        try {
          const result = await api<{ revision: number; data: HomepageSegmentData }>("homepage-segments", "POST", {
            id, revision: saved.revisions[id] ?? 0, publish, data,
          });
          acceptSegment(id, { revision: result.revision, draft: result.data, published: publish ? publicHomepageSegment(id, result.data) : null });
          notify(publish ? `${label} published.` : `${label} draft saved.`);
        } catch (failure) {
          const conflict = failure instanceof AdminApiError && failure.code === "STALE_REVISION";
          const message = conflict ? "This segment was changed elsewhere. Reloading its draft will replace your unsaved edits here." : formatAdminError(failure);
          setErrors(current => ({ ...current, [id]: { message, conflict } }));
        } finally {
          saving.current = false;
          setPending(undefined);
        }
      }
      if (publish) confirm({ title: `Publish ${label}?`, message: "Only this segment will be updated on the public website.", confirmLabel: "Publish", onConfirm: write });
      else void write();
    }
    return <div className="a-home-segment-actions">
      {error && <p role="alert">{error.message}</p>}
      <div className="a-register-actions" role="group" aria-label={`${label} actions`}>
        <Button secondary disabled={disabled || !unsaved} onClick={() => save(false)}>
          {pending?.id === id && pending.action === "save" ? "Saving…" : "Save to Draft"}
        </Button>
        <Button disabled={disabled || !canPublish || !unpublished} onClick={() => save(true)}>
          {pending?.id === id && pending.action === "publish" ? "Publishing…" : "Publish"}
        </Button>
        {error?.conflict && <Button secondary disabled={busy || imageUploading} onClick={reloadDraft}>
          {pending?.id === id && pending.action === "reload" ? "Reloading…" : "Reload this draft"}
        </Button>}
        <span className="a-support" role="status">{unsaved ? "Unsaved changes" : unpublished ? "Draft saved" : "Matches website"}</span>
      </div>
    </div>;
  }
  const videoUrl = fields?.heroYoutubeUrl === undefined && visual.videoId
    ? `https://www.youtube.com/watch?v=${visual.videoId}`
    : fields?.heroYoutubeUrl ?? "";
  const destination = (module: string) => href(locale, `admin/${module}`);
  const sectionOrder = resolvedHomepageSectionOrder(fields);
  const banners = fields?.banners ?? [];
  const futureContent = homepageFutureTheme(site, body);
  const sectionRows = [
    {id:"spaces",label:"Shop by space",manage:"categories",count:saved.published.homepage?.spaces?.filter(item=>item.published&&item.visible).length??site.categories.length,heading:"Shop by space"},
    {id:"catalogs",label:"Top catalogs",manage:"categories",count:domains.length,heading:"Top catalogs"},
    {id:"services",label:"Services",manage:"services",count:services.length,heading:"Services"},
    {id:"future",label:"Banner carousel",manage:"info",count:readBannerSlides(homepageFutureTheme(site, saved.published)).filter(slide=>slide.image).length,heading:"Banner carousel"},
    {id:"warranty",label:"Warranty & support",manage:"info",count:3,heading:"Warranty & support"},
    {id:"certificates",label:"Certificates & accreditations",manage:"certificates",count:Object.keys(site.pages).filter(s=>s.startsWith("certificate-")).length,heading:"Certificates & accreditations"},
    {id:"projects",label:"Our Works",manage:"projects",count:projects.length,heading:"Our Works"},
    {id:"partners",label:"Partners",manage:"projects",count:partners.length,heading:"Our Partners"},
    {id:"reviews",label:"Customer reviews",manage:"reviews",count:reviews.length,heading:"Customer reviews"},
  ] as const;
  const sectionConfig = fields?.sections ?? {};
  const warrantyCards: NonNullable<HomepageFields["warrantyCards"]> = fields?.warrantyCards ?? [
    { icon: "clipboard", title: "Written coverage", description: "Ask for the warranty period, coverage, and any exclusions for your proposed products." },
    { icon: "controls", title: "Installation details", description: "Confirm who will install your equipment and which installation terms apply before work starts." },
    { icon: "shield", title: "After-sales support", description: "Keep your invoice and warranty documents so our team can identify your product and review your request." },
  ];
  function editWarrantyCard(index: number, change: Partial<typeof warrantyCards[number]>) {
    edit({ warrantyCards: warrantyCards.map((card, i) => i === index ? { ...card, ...change } : card) });
  }

  function moveSection(id: HomepageSectionId, offset: -1|1) {
    const order=[...sectionOrder]; const index=order.indexOf(id); const target=index+offset;
    if(index<0||target<0||target>=order.length)return;
    [order[index],order[target]]=[order[target],order[index]];
    edit({sectionOrder:order});
  }
  function bannerPosition(id: HomepageSectionId, label: string) {
    const index = sectionOrder.indexOf(id);
    return <div className="a-register-actions mt-4" role="group" aria-label={`Move ${label}`}>
      <span className="a-support">Position {index + 1}</span>
      <button type="button" className="a-button a-button-secondary" aria-label={`Move ${label} up`} disabled={index <= 0 || busy || imageUploading} onClick={() => moveSection(id, -1)}><Icon name="down" style={{ transform: "rotate(180deg)" }} /></button>
      <button type="button" className="a-button a-button-secondary" aria-label={`Move ${label} down`} disabled={index === sectionOrder.length - 1 || busy || imageUploading} onClick={() => moveSection(id, 1)}><Icon name="down" /></button>
      <span className="a-support">Publish Section order below to update positions.</span>
    </div>;
  }
  function addBanner() {
    const id = `banner-${crypto.randomUUID()}` as const;
    const content = { heading: "", body: "", slides: [], visible: true };
    const order = [...sectionOrder];
    const position = Math.max(order.indexOf("future"), ...banners.map(banner => order.indexOf(banner.id)));
    order.splice(position + 1, 0, id);
    edit({ banners: [...banners, { id, content }], sectionOrder: order });
  }
  function updateSpace(change: Partial<HomepageSpace>) {
    if(!spaceDraft)return;
    setSpaceError("");
    setSpaceDraft({...spaceDraft,...change});
  }
  function saveSpace() {
    if (imageUploading) return;
    if(!spaceDraft)return;
    if(!spaceDraft.title.trim()){setSpaceError("Enter a title for this space.");return;}
    if(!spaceDraft.categoryId&&!spaceDraft.href){setSpaceError("Choose a category or enter a destination link.");return;}
    const list=[...(fields?.spaces??[])]; const index=list.findIndex(item=>item.id===spaceDraft.id);
    if(index<0)list.push({...spaceDraft,sortOrder:list.length}); else list[index]=spaceDraft;
    edit({spaces:list}); setSpaceDraft(null);
  }

  return <div className="a-administration-stack">
    <section className="a-panel a-panel-pad a-cms-panel">
      <div className="a-cms-panel-head">
        <h2>Hero</h2>
        <p className="a-support">Configure the homepage headline, call-to-action buttons, and hero media.</p>
      </div>
      <fieldset className="a-form-grid" disabled={!canEdit || busy || imageUploading}>
        <Field wide label="Hero eyebrow">
          <input name="heroEyebrow" maxLength={80} value={fields?.eyebrow??visual.eyebrow} onChange={event=>edit({eyebrow:event.target.value})}/>
        </Field>
        <Field wide label="Hero headline">
          <input name="heroHeadline" maxLength={180} value={visual.headline} onChange={event => edit({ headline: event.target.value })} />
        </Field>
        <Field wide label="Hero subtitle">
          <textarea name="heroSubtitle" maxLength={1000} rows={3} value={visual.subtitle} onChange={event => edit({ subtitle: event.target.value })} />
        </Field>
        {([["primaryCta", "Primary"], ["secondaryCta", "Secondary"]] as const).map(([key, label]) => (
          <div key={key} className="a-wide grid gap-4 sm:grid-cols-2">
            <Field label={`${label} CTA label`}>
              <input name={`${key}Label`} maxLength={80} value={visual[key].label}
                onChange={event => edit({ [key]: { ...visual[key], label: event.target.value } })} />
            </Field>
            <Field label={`${label} CTA link`}>
              <input name={`${key}Link`} maxLength={2048} value={visual[key].href} placeholder="/products"
                onChange={event => edit({ [key]: { ...visual[key], href: event.target.value } })} />
            </Field>
          </div>
        ))}
        <Field wide label="Hero YouTube video URL">
          <input name="heroYoutubeUrl" type="text" inputMode="url" maxLength={2048} value={videoUrl} placeholder="https://youtu.be/…"
            onChange={event => edit({ heroYoutubeUrl: event.target.value || null })} />
          <small>Leave blank to use the fallback image. Site paths or HTTPS URLs can be used for the buttons above.</small>
        </Field>
        <MediaAttachmentControl label="Fallback hero image" src={body.heroImage} actor={actor} disabled={!canEdit || busy || imageUploading}
          onChange={image => setBody(current => ({ ...current, heroImage: image?.src }))} instantPreview
          onUploadingChange={setImageUploading} />
      </fieldset>
      {segmentActions("hero", "Hero")}
    </section>

    <section className="a-panel a-panel-pad">
      <div className="a-cms-panel-head"><h2>Homepage Manager</h2><p className="a-support">Control published homepage sections, their order, copy, display limits, and source records.</p></div>
      <fieldset className="a-administration-stack border-0 p-0" disabled={!canEdit||busy||imageUploading}>
        {sectionRows.map(row=>{
          const id=row.id as typeof homepageSectionIds[number];
          const segment = readHomepageSegment(body, id);
          const setting=sectionConfig[id]??{};
          const visible = segment.setting?.visible !== false;
          return <details className="a-panel a-panel-pad" key={id}>
            <summary><strong>{row.label}</strong><span className="a-support ml-2">{row.count} live</span></summary>
            <div className="a-form-grid mt-4">
              <div className="a-field"><span>Visibility</span><button type="button" className="a-home-visibility" aria-label={`${row.label} visibility`} aria-pressed={visible} onClick={() => setBody(current => applyHomepageSegment(current, id, { ...segment, setting: { ...setting, visible: !visible } }))}><Icon name={visible?"eye":"eyeOff"}/><span>{visible?"Shown":"Hidden"}</span><small>Click to {visible?"hide":"show"}</small></button></div>
              {id!=="future"&&<><Field label="Heading"><input name={`homepage-${id}-heading`} maxLength={120} value={setting.heading??row.heading} onChange={event=>edit({sections:{...sectionConfig,[id]:{...setting,heading:event.target.value}}})}/></Field>
              <Field label="Display limit"><input name={`homepage-${id}-limit`} type="number" min={1} max={20} value={setting.limit??(id==="projects"?6:8)} onChange={event=>edit({sections:{...sectionConfig,[id]:{...setting,limit:Math.max(1,Math.min(20,Number(event.target.value)||1))}}})}/></Field>
              <Field wide label="Subtitle"><textarea name={`homepage-${id}-subtitle`} maxLength={500} rows={2} value={setting.subtitle??""} onChange={event=>edit({sections:{...sectionConfig,[id]:{...setting,subtitle:event.target.value}}})}/></Field></>}
              {id!=="future"&&id!=="warranty"&&<><Field label="CTA label"><input name={`homepage-${id}-cta-label`} maxLength={80} value={setting.ctaLabel??""} onChange={event=>edit({sections:{...sectionConfig,[id]:{...setting,ctaLabel:event.target.value}}})}/></Field><Field label="CTA link"><input name={`homepage-${id}-cta-href`} maxLength={2048} placeholder="/products" value={setting.ctaHref??""} onChange={event=>edit({sections:{...sectionConfig,[id]:{...setting,ctaHref:event.target.value||undefined}}})}/></Field></>}
              {id!=="future"&&<div className="a-wide"><Link className="a-button a-button-secondary" href={destination(row.manage)}>Manage {row.label} <Icon name="arrow"/></Link></div>}
            </div>
            {id==="spaces"&&<div className="mt-5 a-administration-stack">
              <div className="a-info-sections-header"><div><h3>Shop by space cards</h3><p className="a-support">Reorder destinations and edit each card in a focused dialog.</p></div><Button disabled={!canEdit||busy} onClick={()=>{setSpaceError("");setSpaceDraft({id:"space-"+Date.now().toString(36),title:"",description:"",visible:true,published:false,sortOrder:fields?.spaces?.length??0});}}><Icon name="plus"/>Add Space</Button></div>
              {[...(fields?.spaces??[])].sort((a,b)=>a.sortOrder-b.sortOrder).map((space,index)=><article key={space.id} className="a-info-section-row a-home-space-row">
                <div className="a-info-section-media">{space.image?<Image src={space.image} alt="" width={56} height={56} unoptimized/>:<Icon name="folder"/>}</div>
                <div className="a-info-section-main"><div className="a-info-section-title"><strong>{space.title||"Untitled space"}</strong><span className={space.published?"a-status-label status-good":"a-status-label status-muted"}>{space.published?"Published":"Draft"}</span><span className={space.visible?"a-status-label status-good":"a-status-label status-muted"}>{space.visible?"Shown":"Hidden"}</span></div><p className="a-work-meta">{space.categoryId?site.categories.find(category=>category.id===space.categoryId)?.name.en||"Category filter":space.href||"No destination selected"}</p></div>
                <div className="a-info-section-actions"><Button secondary disabled={index===0||!canEdit} aria-label={`Move ${space.title||"space"} up`} onClick={()=>{const list=[...(fields?.spaces??[])].sort((a,b)=>a.sortOrder-b.sortOrder);[list[index-1],list[index]]=[list[index],list[index-1]];edit({spaces:list.map((item,sortOrder)=>({...item,sortOrder}))})}}>↑</Button><Button secondary disabled={index===(fields?.spaces?.length??0)-1||!canEdit} aria-label={`Move ${space.title||"space"} down`} onClick={()=>{const list=[...(fields?.spaces??[])].sort((a,b)=>a.sortOrder-b.sortOrder);[list[index+1],list[index]]=[list[index],list[index+1]];edit({spaces:list.map((item,sortOrder)=>({...item,sortOrder}))})}}>↓</Button><Button secondary disabled={!canEdit} onClick={()=>{setSpaceError("");setSpaceDraft(space);}}>Edit</Button><Button secondary danger disabled={!canEdit} onClick={()=>edit({spaces:(fields?.spaces??[]).filter(item=>item.id!==space.id).sort((a,b)=>a.sortOrder-b.sortOrder).map((item,sortOrder)=>({...item,sortOrder}))})}>Delete</Button></div>
              </article>)}
            </div>}
            {id === "future" && <>
              {bannerPosition("future", "Banner carousel")}
              <HomepageBannerFields id="future" value={futureContent} actor={actor} disabled={!canEdit || busy || imageUploading}
                onChange={futureTheme => edit({ futureTheme })} onUploadingChange={setImageUploading} />
            </>}
            {id === "warranty" && <div className="a-form-grid mt-4">{warrantyCards.map((card, index) => (
              <article className="a-panel a-panel-pad" key={index}>
                <Field label={`Card ${index + 1} title`}><input name={`warranty-${index}-title`} maxLength={120} value={card.title} onChange={event => editWarrantyCard(index, { title: event.target.value })} /></Field>
                <Field label="Description"><textarea name={`warranty-${index}-description`} maxLength={500} value={card.description} onChange={event => editWarrantyCard(index, { description: event.target.value })} /></Field>
                <Field label="Icon"><select name={`warranty-${index}-icon`} value={card.icon} onChange={event => editWarrantyCard(index, { icon: event.target.value as typeof card.icon })}><option value="clipboard">Clipboard</option><option value="controls">Controls</option><option value="shield">Shield</option></select></Field>
              </article>
            ))}</div>}
            {segmentActions(id, row.label)}
          </details>;
        })}
        <div className="a-info-sections-header">
          <div><h3>Additional carousels</h3><p className="a-support">Use Add banner inside a carousel for more images. Create another carousel only when it needs a separate position on the homepage.</p></div>
          <Button disabled={!canEdit || busy || imageUploading || banners.length >= 20} onClick={addBanner}><Icon name="plus" />Add carousel</Button>
        </div>
        {banners.map(({ id, content }, index) => {
          const label = `Banner carousel ${index + 2}`;
          return <details key={id} open className="a-panel a-panel-pad" data-home-banner={id}>
            <summary><strong>{label}</strong></summary>
            <label className="a-review-consent-label min-h-11 content-center mt-4"><input type="checkbox" name={`${id}-visible`} checked={content.visible}
              onChange={event => setBody(current => applyHomepageSegment(current, id, { banner: { ...content, visible: event.target.checked } }))} /><span>Show this carousel on the website</span></label>
            {bannerPosition(id, label)}
            <HomepageBannerFields id={id} value={content} actor={actor} disabled={!canEdit || busy || imageUploading}
              onUploadingChange={setImageUploading}
              onChange={value => setBody(current => applyHomepageSegment(current, id, { banner: { ...content, ...value } }))} />
            {segmentActions(id, label)}
          </details>;
        })}
        <details className="a-panel a-panel-pad">
          <summary><strong>Section order</strong></summary>
          <ol className="a-home-section-order">
            {sectionOrder.map((id, index) => {
              const label = sectionRows.find(row => row.id === id)?.label || `Banner carousel ${banners.findIndex(banner => banner.id === id) + 2}`;
              return <li key={id}>
                <span>{index + 1}. {label}</span>
                <div className="a-register-actions" role="group" aria-label={`Move ${label}`}>
                  <Button secondary disabled={index === 0} onClick={() => moveSection(id, -1)}>Move up</Button>
                  <Button secondary disabled={index === sectionOrder.length - 1} onClick={() => moveSection(id, 1)}>Move down</Button>
                </div>
              </li>;
            })}
          </ol>
          {segmentActions("order", "Section order")}
        </details>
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
      <fieldset className="a-form-grid" disabled={!canEdit || busy}>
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
      {segmentActions("footer", "Location & footer")}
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

    {spaceDraft&&typeof document!=="undefined"&&createPortal(<div className="a-modal-backdrop" onClick={event=>{if(event.target===event.currentTarget&&!imageUploading)setSpaceDraft(null);}}>
      <section {...spaceDialog} className="a-modal a-info-section-modal" role="dialog" aria-modal="true" aria-labelledby={spaceTitleId} onKeyDown={event=>{spaceDialog.onKeyDown(event);if(event.key==="Escape"&&!imageUploading){event.stopPropagation();setSpaceDraft(null);}}}>
        <header><h2 id={spaceTitleId}>{spaceDraft.title?"Edit space":"Add space"}</h2><button type="button" className="a-button a-button-secondary a-review-modal-close" aria-label="Close dialog" disabled={imageUploading} onClick={()=>setSpaceDraft(null)}><Icon name="close"/></button></header>
        <div className="a-info-section-modal-body a-form-grid">
          <Field label="Title"><input name="spaceTitle" maxLength={100} value={spaceDraft.title} onChange={event=>updateSpace({title:event.target.value})}/></Field>
          <Field label="Category filter"><select name="spaceCategory" value={spaceDraft.categoryId??""} onChange={event=>updateSpace({categoryId:event.target.value||undefined})}><option value="">Use destination link</option>{flattenCategories(site.categories).map(category=><option key={category.id} value={category.id}>{category.name.en}</option>)}</select></Field>
          <Field wide label="Description"><textarea name="spaceDescription" maxLength={500} value={spaceDraft.description} onChange={event=>updateSpace({description:event.target.value})}/></Field>
          <Field wide label="Destination link (optional if category selected)"><input name="spaceHref" maxLength={2048} placeholder="/products" value={spaceDraft.href??""} onChange={event=>updateSpace({href:event.target.value||undefined})}/></Field>
          <MediaAttachmentControl label="Space image" src={spaceDraft.image} actor={actor} onChange={image=>updateSpace({image:image?.src})} instantPreview onUploadingChange={setImageUploading}/>
          <Field label="Visibility"><select name="spaceVisible" value={String(spaceDraft.visible)} onChange={event=>updateSpace({visible:event.target.value==="true"})}><option value="true">Shown</option><option value="false">Hidden</option></select></Field>
          <Field label="Publication"><select name="spacePublished" value={String(spaceDraft.published)} onChange={event=>updateSpace({published:event.target.value==="true"})}><option value="false">Draft</option><option value="true">Published</option></select></Field>
        </div>
        {spaceError && <p className="a-panel-pad" role="alert">{spaceError}</p>}
        <footer className="a-modal-footer"><Button secondary disabled={imageUploading} onClick={()=>setSpaceDraft(null)}>Cancel</Button><Button disabled={!canEdit||busy||imageUploading} onClick={saveSpace}>Apply to Shop by space</Button></footer>
      </section>
    </div>,document.body)}
  </div>;
}

export function ContactInfoEditor({ actor, notify }: EditorProps) {
  const site = usePublished();
  const editor = usePageEditor("contact", actor, notify);
  const [coordinateEdits, setCoordinateEdits] = useState<{ latitude: string; longitude: string }>();
  const [mapsLink, setMapsLink] = useState("");
  const [mapsLinkNote, setMapsLinkNote] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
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
          onChange={image => editor.amend({ ...body, heroImage: image?.src })} instantPreview
          onUploadingChange={setImageUploading} />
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
    <PageActions {...editor} busy={editor.busy || imageUploading} save={save} />
  </div>;
}

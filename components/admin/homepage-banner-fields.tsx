"use client";

import type { z } from "zod";
import type { AccessProfile } from "@/lib/business/access";
import type { homepageSectionsSchema } from "@/lib/business/validation";
import { readBannerSlides } from "@/lib/business/homepage-segments";
import { Icon } from "@/components/ui/icon";
import { Field, Button } from "./ui";
import { MediaAttachmentControl } from "./media-attachment";
import { HomeBanner } from "@/components/site/home-banner";

type Content = NonNullable<z.infer<typeof homepageSectionsSchema>["futureTheme"]>;

export function HomepageBannerFields({ id, value, actor, disabled, onChange, onUploadingChange }: {
  id: string;
  value: Content;
  actor: AccessProfile;
  disabled: boolean;
  onChange: (value: Content) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const slides = readBannerSlides(value);
  function update(next: typeof slides) {
    onChange({ ...value, heading: "", body: "", cta: undefined, image: null, imageAlt: "", slides: next });
  }
  function move(index: number, offset: -1 | 1) {
    const next = [...slides], target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  }
  return <div className="a-administration-stack mt-4">
    <div className="a-info-sections-header">
      <p className="a-support">Up to 20 full-width images. Use the large leaderboard ratio, 970 × 90 px, to avoid cropping. Swipe, drag or use arrows to browse.</p>
      <Button secondary disabled={disabled || slides.length >= 20} onClick={() => update([...slides, { id: `slide-${crypto.randomUUID()}`, image: null, alt: "" }])}><Icon name="plus" />Add banner</Button>
    </div>
    {!slides.length && <p className="a-support">No images added. Add a banner to start your carousel.</p>}
    <div className="a-home-banner-slides">{slides.map((slide, index) => <fieldset key={slide.id} className="a-form-grid" disabled={disabled} data-banner-slide={slide.id}>
      <legend>Banner {index + 1}</legend>
      <MediaAttachmentControl label={`Banner ${index + 1} image`} src={slide.image ?? undefined} actor={actor} disabled={disabled} instantPreview
        onUploadingChange={onUploadingChange}
        onChange={image => update(slides.map(item => item.id === slide.id ? { ...item, image: image?.src ?? null, alt: image?.alt.en ?? "" } : item))} />
      {slide.image && <Field wide label="Image description (accessibility only)">
        <input name={`${id}-${slide.id}-alt`} maxLength={500} value={slide.alt} onChange={event => update(slides.map(item => item.id === slide.id ? { ...item, alt: event.target.value } : item))} />
      </Field>}
      <div className="a-wide a-register-actions">
        <button type="button" className="a-button a-button-secondary" aria-label={`Move banner ${index + 1} up`} disabled={disabled || index === 0} onClick={() => move(index, -1)}><Icon name="down" style={{ transform: "rotate(180deg)" }} /></button>
        <button type="button" className="a-button a-button-secondary" aria-label={`Move banner ${index + 1} down`} disabled={disabled || index === slides.length - 1} onClick={() => move(index, 1)}><Icon name="down" /></button>
        <Button secondary danger disabled={disabled} onClick={() => update(slides.filter(item => item.id !== slide.id))}>Delete banner</Button>
      </div>
    </fieldset>)}</div>
    {slides.some(slide => slide.image) && <details>
      <summary>Preview banner carousel</summary>
      <div className="public-storefront mt-4"><HomeBanner id={`preview-${id}`} content={value} /></div>
    </details>}
    <p className="a-support">Save to Draft keeps changes private. Publish updates this carousel; empty upload slots are skipped.</p>
  </div>;
}

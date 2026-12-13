"use client";

import { useState } from "react";
import type { AccessProfile } from "@/lib/business/access";
import { MediaAttachmentControl, type MediaAttachment } from "./media-attachment";
import { Button, Field } from "./ui";

export type EditorialImage = MediaAttachment & { kind: "concept" | "verified" };

export function LiveImageFields({ images, onChange, actor, limit = 12, galleryOnly = false, onUploadingChange }: {
  images: EditorialImage[];
  onChange: (images: EditorialImage[]) => void;
  actor: AccessProfile;
  limit?: number;
  galleryOnly?: boolean;
  onUploadingChange?: (uploading:boolean)=>void;
}) {
  const [uploading, setUploading] = useState<number | null>(null);
  const busy = uploading !== null;

  function replace(index: number, image: MediaAttachment | null) {
    if (!image) {
      onChange(images.filter((_, slot) => slot !== index));
      return;
    }
    onChange(images.map((previous, slot) => slot === index
      ? { ...image, alt: { en: previous.alt.en || image.alt.en, bn: previous.alt.bn || image.alt.bn }, kind: "verified" }
      : previous));
  }

  function move(index: number, offset: number) {
    const next = [...images];
    [next[index + offset], next[index]] = [next[index], next[index + offset]];
    onChange(next);
  }

  return (
    <fieldset className="a-wide">
      <legend>{galleryOnly ? "Gallery images" : "Images · first image is the cover"}</legend>
      {images.map((image, index) => (
        <div key={`${image.src}-${index}`} className="a-form-grid">
          <MediaAttachmentControl
            label={!galleryOnly && index === 0 ? "Cover image" : `Gallery image ${galleryOnly ? index + 1 : index}`}
            src={image.src}
            actor={actor}
            disabled={busy && uploading !== index}
            onUploadingChange={active => {setUploading(active ? index : null);onUploadingChange?.(active);}}
            onChange={attachment => replace(index, attachment)}
          />
          <Field label="Image description">
            <input
              name={`image-${index}-alt-en`}
              maxLength={500}
              value={image.alt.en}
              onChange={event => onChange(images.map((item, slot) => slot === index
                ? { ...item, alt: { ...item.alt, en: event.target.value } }
                : item))}
            />
          </Field>
          <div className="a-register-actions">
            <Button secondary disabled={busy || index === 0} onClick={() => move(index, -1)}>Move up</Button>
            <Button secondary disabled={busy || index === images.length - 1} onClick={() => move(index, 1)}>Move down</Button>
          </div>
        </div>
      ))}
      {images.length < limit && (
        <MediaAttachmentControl
          label={images.length || galleryOnly ? "Add gallery image" : "Add cover image"}
          actor={actor}
          disabled={busy && uploading !== images.length}
          onUploadingChange={active => {setUploading(active ? images.length : null);onUploadingChange?.(active);}}
          onChange={image => { if (image) onChange([...images, { ...image, kind: "verified" }]); }}
        />
      )}
      <p className="a-support">Removing an attachment keeps the file in the Media Library.</p>
    </fieldset>
  );
}

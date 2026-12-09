"use client";

import { useState } from "react";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { MediaAttachmentControl } from "./media-attachment";
import { Field } from "./ui";

export function LiveMedia({ actor, notify, reload }: { actor: AccessProfile; notify: (message: string) => void; reload: () => void }) {
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PRIVATE");
  const [description, setDescription] = useState("");
  const [src, setSrc] = useState<string>();

  return <section className="a-panel a-panel-pad">
    <h2>Upload an image</h2>
    <p className="a-support">JPEG, PNG, or WebP up to 3 MB. Uploads are re-encoded without metadata.</p>
    <div className="a-form-grid">
      <Field label="English description">
        <input name="altEn" maxLength={500} value={description} placeholder="Defaults to the file name" onChange={event => setDescription(event.target.value)} />
      </Field>
      <Field label="Visibility">
        <select name="visibility" value={visibility} onChange={event => setVisibility(event.target.value === "PUBLIC" ? "PUBLIC" : "PRIVATE")}>
          <option value="PRIVATE">Private workspace</option>
          {hasAccess(actor, "media.publish") && <option value="PUBLIC">Public website</option>}
        </select>
      </Field>
      <MediaAttachmentControl label="Image upload" src={src} actor={actor} visibility={visibility} description={description}
        uploadOnly onChange={image => {
          setSrc(image?.src);
          if (image) {
            setDescription("");
            notify("Image saved to the Media Library.");
            reload();
          }
        }} />
    </div>
    {src && <a className="a-text-button" href={src} target="_blank" rel="noopener noreferrer">Open uploaded image</a>}
  </section>;
}

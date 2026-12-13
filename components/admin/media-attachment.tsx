"use client";

import Image from "@/components/ui/image";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { imagePath } from "@/lib/business/validation";
import { useRemote } from "./live-api";
import { Button } from "./ui";

export type MediaAttachment = { src: string; alt: { en: string; bn: string } };
type LibraryImage = { id: string; alt: MediaAttachment["alt"] | null };
type LibraryPage = { items: LibraryImage[]; hasNext: boolean };
type AttachmentProps = {
  label: string;
  src?: string;
  actor?: AccessProfile;
  onChange: (image: MediaAttachment | null) => void;
  disabled?: boolean;
  removable?: boolean;
  visibility?: "PUBLIC" | "PRIVATE";
  uploadOnly?: boolean;
  localPreview?: boolean;
  description?: string;
  onUploadingChange?: (uploading: boolean) => void;
};
const imageMimeTypes = ["image/jpeg", "image/png", "image/webp"];
const mib = 1024 * 1024;
const uploadErrors: Record<string, string> = {
  UPLOAD_TOO_LARGE: "Choose a JPEG, PNG, or WebP image no larger than 3 MB.",
  SAFE_JPEG_PNG_OR_WEBP_REQUIRED: "This file could not be read as a supported image.",
  STORAGE_UPLOAD_UNAVAILABLE: "Image storage is unavailable. Try again.",
  UPLOAD_LIMIT_REACHED: "The upload limit was reached. Try again later.",
};

function Thumbnail({ src }: { src: string }) {
  return <Image src={src} alt="" width={120} height={80} unoptimized className="a-media-thumbnail" />;
}

function MediaLibraryPicker({ onSelect, onClose }: {
  onSelect: (image: MediaAttachment) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [page, setPage] = useState(1);
  const library = useRemote<LibraryPage>(`media?images=public&page=${page}`);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="a-modal a-media-picker"
      aria-labelledby={title}
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      <header>
        <h2 id={title}>Choose from Media Library</h2>
        <Button secondary onClick={onClose}>Close</Button>
      </header>
      <div className="a-panel-pad">
        {library.loading && <p role="status">Loading images…</p>}
        {library.error && <>
          <p role="alert">{library.error}</p>
          <Button secondary onClick={library.reload}>Retry</Button>
        </>}
        {!library.loading && !library.error && library.data && (
          library.data.items.length ? (
            <ul className="a-media-library-grid">
              {library.data.items.map(asset => {
                const image = { src: `/api/media/${asset.id}`, alt: { en: asset.alt?.en || "", bn: asset.alt?.bn || "" } };
                return <li key={asset.id}>
                  <button type="button" className="a-button a-button-secondary a-media-option" onClick={() => onSelect(image)}>
                    <Thumbnail src={image.src} />
                    <span>{image.alt.en || "Uploaded image"}</span>
                  </button>
                </li>;
              })}
            </ul>
          ) : <p>No public images on this page.</p>
        )}
      </div>
      <footer className="a-modal-footer">
        <Button secondary disabled={page === 1 || library.loading} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page}</span>
        <Button secondary disabled={library.loading || !library.data?.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
      </footer>
    </dialog>
  );
}

export function MediaAttachmentControl({
  label, src, actor, onChange, disabled = false, removable = true, visibility = "PUBLIC",
  uploadOnly = false, localPreview = false, description, onUploadingChange,
}: AttachmentProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelUpload = useRef<() => void>(null);
  const callbacks = useRef({ onChange, onUploadingChange });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [progress, setProgress] = useState<number | "starting" | null>(null);
  const [error, setError] = useState("");
  const canUpload = localPreview || (hasAccess(actor ?? null, "media.create") &&
    (visibility === "PRIVATE" || hasAccess(actor ?? null, "media.publish")));
  const canBrowse = !localPreview && !uploadOnly && hasAccess(actor ?? null, "media.view");
  const preview = src && (imagePath.safeParse(src).success ||
    (localPreview && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))) ? src : null;

  useLayoutEffect(() => {
    callbacks.current = { onChange, onUploadingChange };
  }, [onChange, onUploadingChange]);

  useEffect(() => () => { cancelUpload.current?.(); }, []);

  function finish(image: MediaAttachment | null, failure = "") {
    cancelUpload.current = null;
    setProgress(null);
    setError(failure);
    callbacks.current.onUploadingChange?.(false);
    if (image) callbacks.current.onChange(image);
  }

  function upload(file: File) {
    if (cancelUpload.current || disabled || !canUpload) return;
    const limit = localPreview ? 2 : 3;
    if (!imageMimeTypes.includes(file.type) || file.size < 1 || file.size > limit * mib) {
      setError(`Choose a JPEG, PNG, or WebP image no larger than ${limit} MB.`);
      return;
    }

    const alt = { en: (description?.trim() || file.name.replace(/\.[^.]+$/, "") || "Uploaded image").slice(0, 500), bn: "" };
    setError("");
    setProgress("starting");
    callbacks.current.onUploadingChange?.(true);
    if (localPreview) {
      const reader = new FileReader();
      cancelUpload.current = () => reader.abort();
      reader.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
      reader.onerror = () => finish(null, "The image could not be opened.");
      reader.onload = () => finish({ src: String(reader.result), alt });
      reader.readAsDataURL(file);
      return;
    }

    const form = new FormData();
    form.set("file", file);
    form.set("altEn", alt.en);
    form.set("visibility", visibility);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/media");
    request.responseType = "json";
    request.timeout = 60_000;
    cancelUpload.current = () => request.abort();
    request.upload.onprogress = event => {
      if (event.lengthComputable) setProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    };
    request.onerror = request.ontimeout = () => finish(null, "Upload failed. Try again.");
    request.onload = () => {
      const result = request.response as { url?: string; error?: string } | null;
      const parsed = imagePath.safeParse(result?.url);
      if (request.status >= 200 && request.status < 300 && parsed.success && parsed.data.startsWith("/api/media/")) {
        finish({ src: parsed.data, alt });
      } else {
        const code = result?.error;
        finish(null, (code && uploadErrors[code]) || formatAdminError({ status: request.status, error: code }));
      }
    };
    request.send(form);
  }

  const busy = progress !== null;
  return (
    <fieldset className="a-media-attachment a-wide" disabled={disabled}>
      <legend>{label}</legend>
      {preview && <Thumbnail src={preview} />}
      {src && !preview && <p className="a-support">Replace this image with an attachment from the library or an upload.</p>}
      {canUpload && <input
        ref={fileInput}
        name="imageFile"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={`Upload ${label}`}
        hidden
        disabled={busy}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) upload(file);
        }}
      />}
      <div className="a-register-actions">
        {canUpload && <Button secondary disabled={busy} onClick={() => fileInput.current?.click()}>{src ? "Replace by upload" : "Upload image"}</Button>}
        {canBrowse && <Button secondary disabled={busy} onClick={() => setPickerOpen(true)}>Choose from Media Library</Button>}
        {src && removable && <Button secondary disabled={busy} onClick={() => { setError(""); onChange(null); }}>Remove</Button>}
      </div>
      {localPreview && <p className="a-support">Demo images stay in this browser.</p>}
      {busy && <div role="status">
        <progress aria-label={`Uploading ${label}`} max={100} value={typeof progress === "number" ? progress : undefined} />
        <span>{progress === 100 && !localPreview ? " Processing image…" : " Uploading image…"}</span>
      </div>}
      {error && <p role="alert" className="a-validation">{error}</p>}
      {pickerOpen && <MediaLibraryPicker
        onClose={() => setPickerOpen(false)}
        onSelect={image => { setError(""); onChange(image); setPickerOpen(false); }}
      />}
    </fieldset>
  );
}

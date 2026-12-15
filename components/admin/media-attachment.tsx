"use client";

import Image from "@/components/ui/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatAdminError } from "@/lib/admin/format-error";
import { hasAccess, type AccessProfile } from "@/lib/business/access";
import { imagePath } from "@/lib/business/validation";
import { Button } from "./ui";

export type MediaAttachment = { src: string; alt: { en: string; bn: string } };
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
  instantPreview?: boolean;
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

export function MediaAttachmentControl({
  label, src, actor, onChange, disabled = false, removable = true, visibility = "PUBLIC",
  localPreview = false, instantPreview = false, description, onUploadingChange,
}: AttachmentProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelUpload = useRef<() => void>(null);
  const previewObjectUrl = useRef<string | null>(null);
  const callbacks = useRef({ onChange, onUploadingChange });
  const [progress, setProgress] = useState<number | "starting" | null>(null);
  const [error, setError] = useState("");
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const canUpload = localPreview || (hasAccess(actor ?? null, "media.create") &&
    (visibility === "PRIVATE" || hasAccess(actor ?? null, "media.publish")));
  const savedPreview = src && (imagePath.safeParse(src).success ||
    (localPreview && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))) ? src : null;
  const preview = (instantPreview && uploadPreview) || savedPreview;

  useLayoutEffect(() => {
    callbacks.current = { onChange, onUploadingChange };
  }, [onChange, onUploadingChange]);

  useEffect(() => () => {
    cancelUpload.current?.();
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
  }, []);

  function finish(image: MediaAttachment | null, failure = "") {
    cancelUpload.current = null;
    setProgress(null);
    setError(failure);
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
    previewObjectUrl.current = null;
    setUploadPreview(null);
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
    if (instantPreview) {
      try {
        const previewUrl = URL.createObjectURL(file);
        previewObjectUrl.current = previewUrl;
        setUploadPreview(previewUrl);
      } catch {
        setUploadPreview(null);
      }
    }
    setProgress("starting");
    callbacks.current.onUploadingChange?.(true);
    if (localPreview) {
      const reader = new FileReader();
      const timeout = window.setTimeout(() => {
        try { reader.abort(); } finally { finish(null, "Image preview timed out. Try another file."); }
      }, 15_000);
      cancelUpload.current = () => { window.clearTimeout(timeout); reader.abort(); };
      reader.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
      reader.onerror = () => { window.clearTimeout(timeout); finish(null, "The image could not be opened."); };
      reader.onload = () => { window.clearTimeout(timeout); finish({ src: String(reader.result), alt }); };
      try { reader.readAsDataURL(file); } catch { window.clearTimeout(timeout); finish(null, "The image could not be opened."); }
      return;
    }

    const form = new FormData();
    form.set("file", file);
    form.set("altEn", alt.en);
    form.set("visibility", visibility);
    const request = new XMLHttpRequest();
    try {
      request.open("POST", "/api/media");
      request.responseType = "json";
      request.timeout = 60_000;
    } catch {
      finish(null, "Upload failed. Try again.");
      return;
    }
    cancelUpload.current = () => request.abort();
    request.upload.onprogress = event => {
      if (event.lengthComputable) setProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    };
    request.onerror = request.ontimeout = () => finish(null, "Upload failed. Try again.");
    request.onload = () => {
      try {
        const result = request.response as { url?: string; error?: string } | null;
        const parsed = imagePath.safeParse(result?.url);
        if (request.status >= 200 && request.status < 300 && parsed.success && parsed.data.startsWith("/api/media/")) {
          finish({ src: parsed.data, alt });
        } else {
          const code = result?.error;
          finish(null, (code && uploadErrors[code]) || formatAdminError({ status: request.status, error: code }));
        }
      } catch {
        finish(null, "The upload response could not be read. Try again.");
      }
    };
    try { request.send(form); } catch { finish(null, "Upload failed. Try again."); }
  }

  const busy = progress !== null;
  return (
    <fieldset className="a-media-attachment a-wide" disabled={disabled}>
      <legend>{label}</legend>
      {preview && <Thumbnail src={preview} />}
      {src && !preview && <p className="a-support">Replace this image with an upload.</p>}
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
        {canUpload && <Button secondary disabled={busy} onClick={() => fileInput.current?.click()}>{src ? "Replace image" : "Upload image"}</Button>}
        {src && removable && <Button secondary disabled={busy} onClick={() => { setError(""); onChange(null); }}>Remove</Button>}
      </div>
      {localPreview && <p className="a-support">Demo images stay in this browser.</p>}
      {busy && <div role="status">
        <progress aria-label={`Uploading ${label}`} max={100} value={typeof progress === "number" ? progress : undefined} />
        <span>{progress === 100 && !localPreview ? (instantPreview ? " Saving image…" : " Processing image…") : " Uploading image…"}</span>
      </div>}
      {error && <p role="alert" className="a-validation">{error}</p>}
    </fieldset>
  );
}

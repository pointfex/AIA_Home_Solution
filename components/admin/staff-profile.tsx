"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { AccessProfile, RoleKind } from "@/lib/business/access";
import { adminProfileUpdateInput } from "@/lib/business/admin-profile";
import type { AccountAvatar } from "@/lib/business/administration";
import { Icon } from "@/components/ui/icon";
import { AdministrationAvatar } from "./administration-avatar";
import { AdministrationError, RoleBadge } from "./administration-controls";
import { useRemote } from "./live-api";
import { Field } from "./ui";

type WorkspaceProfileSnapshot = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  image: string | null;
  role: "SUPER_ADMIN" | "ADMIN" | "STAFF";
  hasPassword: boolean;
};

const photoErrors: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session expired. Sign in again to continue.",
  PERMISSION_DENIED: "You do not have permission to update this profile photo.",
  UPLOAD_TOO_LARGE: "Photo is too large. Choose an image under 3 MB.",
  SAFE_JPEG_PNG_OR_WEBP_REQUIRED: "Upload a valid JPG, PNG, or WebP image.",
  UPLOAD_LIMIT_REACHED: "Too many uploads. Please wait a few minutes and try again.",
  STORAGE_UPLOAD_UNAVAILABLE: "Photo storage is currently unavailable. Please retry later.",
  PHONE_IMMUTABLE: "Phone number cannot be changed from this page.",
  TRY_AGAIN_LATER: "Too many attempts. Wait 15 minutes before trying again.",
};

function readError(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const rec = data as { error?: unknown; message?: unknown };
    if (typeof rec.error === "string" && photoErrors[rec.error]) return photoErrors[rec.error];
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message;
  }
  return fallback;
}

export function ProfilePhotoControl({
  displayName,
  image,
  onUploaded,
  notify,
}: {
  displayName: string;
  image: string | null;
  onUploaded: (nextImage: string | null) => void;
  notify: (message: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setError("");
    setStatus("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Upload a valid JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Photo is too large. Choose an image under 3 MB.");
      return;
    }

    const body = new FormData();
    body.set("file", file);
    setBusy(true);
    try {
      const response = await fetch("/api/admin/profile-photo", { method: "POST", body });
      const json = (await response.json().catch(() => null)) as { image?: string | null } | null;
      if (!response.ok || !json || typeof json.image !== "string") {
        setError(readError(json, "Could not upload profile photo."));
        return;
      }
      onUploaded(json.image);
      setStatus("Profile photo updated.");
      notify("Profile photo updated.");
    } catch {
      setError("Network error while uploading your photo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    if (busy || !image) return;
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/profile-photo", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setError(readError(json, "Could not remove profile photo."));
        return;
      }
      onUploaded(null);
      setStatus("Profile photo removed.");
      notify("Profile photo removed.");
    } catch {
      setError("Network error while removing your photo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="a-profile-photo-card">
      <div className="a-profile-photo-main">
        <div className="a-profile-avatar-lg">
          <AdministrationAvatar person={{ displayName, image }} />
        </div>
        <div className="a-profile-photo-copy">
          <strong>{displayName}</strong>
          <span>JPG, PNG, or WebP up to 3 MB. Stored privately for your workspace account.</span>
        </div>
      </div>
      <div className="a-profile-photo-actions">
        <input
          ref={fileRef}
          name="profilePhoto"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="a-sr"
          disabled={busy}
          onChange={(e) => void onFileChange(e)}
        />
        <button
          type="button"
          className="a-button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="plus" /> {busy ? "Uploading…" : image ? "Change photo" : "Upload photo"}
        </button>
        {image && (
          <button
            type="button"
            className="a-button a-button-secondary"
            disabled={busy}
            onClick={() => void removePhoto()}
          >
            Remove photo
          </button>
        )}
      </div>
      {error && (
        <p className="a-profile-alert" role="alert">
          {error}
        </p>
      )}
      {status && (
        <p className="a-profile-success" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

export function StaffProfile({
  actor,
  notify,
  onAvatarChange,
}: {
  actor: AccessProfile;
  notify: (message: string) => void;
  onAvatarChange?: (avatar: AccountAvatar) => void;
}) {
  const profile = useRemote<WorkspaceProfileSnapshot>("staff-profile");
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (!actor.active || actor.customerOnly) return null;

  const data = profile.data;
  const displayName = nameDraft ?? data?.displayName ?? "";

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !data) return;
    setError("");
    setSuccess("");

    const payload = { displayName };
    const parsed = adminProfileUpdateInput.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your profile details.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/staff-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await response.json().catch(() => null)) as WorkspaceProfileSnapshot | null;
      if (!response.ok || !json) {
        setError(readError(json, "Could not save profile details."));
        return;
      }
      setNameDraft(null);
      profile.reload();
      onAvatarChange?.({ displayName: json.displayName, image: json.image });
      setSuccess("Your profile has been updated.");
      notify("Profile updated.");
    } catch {
      setError("Network error while saving your profile. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="a-administration-stack">
      <section className="a-panel a-panel-pad">
        <div className="a-administration-toolbar">
          <div>
            <h2>My Profile</h2>
            <p className="a-support">Upload your profile photo and keep your display name up to date.</p>
          </div>
          {data && <RoleBadge role={data.role as RoleKind} />}
        </div>

        {profile.error ? (
          <AdministrationError retry={profile.reload}>
            Your profile details could not be loaded.
          </AdministrationError>
        ) : profile.loading || !data ? (
          <p role="status">Loading profile details…</p>
        ) : (
          <>
            <ProfilePhotoControl
              displayName={data.displayName}
              image={data.image}
              notify={notify}
              onUploaded={(nextImage) => {
                profile.reload();
                onAvatarChange?.({ displayName: data.displayName, image: nextImage });
              }}
            />

            <form onSubmit={submitProfile} noValidate>
              <fieldset className="a-form-grid" disabled={busy}>
                <Field label="Display name">
                  <input
                    name="staffDisplayName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setNameDraft(event.target.value)}
                  />
                </Field>
                <Field label="Phone number (read-only)">
                  <input
                    name="staffPhoneReadOnly"
                    type="tel"
                    value={data.phone ?? ""}
                    readOnly
                    disabled
                    aria-readonly="true"
                  />
                </Field>
                <Field label="Email address (read-only)">
                  <input
                    name="staffEmailReadOnly"
                    type="email"
                    value={data.email ?? ""}
                    readOnly
                    disabled
                    aria-readonly="true"
                  />
                </Field>
              </fieldset>
              {error && (
                <p className="a-profile-alert" role="alert">
                  {error}
                </p>
              )}
              {success && (
                <p className="a-profile-success" role="status">
                  {success}
                </p>
              )}
              <div className="a-register-actions">
                <button type="submit" className="a-button" disabled={busy}>
                  {busy ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

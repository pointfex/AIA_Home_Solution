"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import type { AccessProfile } from "@/lib/business/access";
import {
  adminPasswordChangeInput,
  adminProfileUpdateInput,
  canAccessAdminProfile,
  TOTP_CODE_PATTERN,
  type AdminProfileSnapshot,
} from "@/lib/business/admin-profile";
import { evaluatePasswordStrength } from "@/lib/business/auth-identity.mjs";
import { Icon } from "@/components/ui/icon";
import { AdministrationError, RoleBadge } from "./administration-controls";
import { ProfilePhotoControl } from "./staff-profile";
import { useRemote } from "./live-api";
import { clearAdminApiCache } from "@/lib/admin/api-cache";
import { Field } from "./ui";
import type { AccountAvatar } from "@/lib/business/administration";

const errorMessages: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session expired. Sign in again to continue.",
  PERMISSION_DENIED: "This section is restricted to Administrator accounts.",
  ADMIN_MFA_SETUP_REQUIRED: "Set up your authenticator app before making security changes.",
  ADMIN_MFA_CODE_REQUIRED: "Enter the six-digit code from your authenticator app.",
  ADMIN_MFA_CODE_INVALID: "That authenticator code did not match or has expired. Try the current code.",
  ADMIN_MFA_CODE_USED: "That code was already used. Wait for the next six-digit code and try again.",
  ADMIN_MFA_UNAVAILABLE: "Authenticator verification is unavailable right now.",
  INVALID_PASSWORD: "Your current password did not match.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Password sign-in is not configured on this account.",
  CREDENTIAL_CHANGED_RETRY: "Your credentials changed in another session. Please try again.",
  PHONE_IMMUTABLE: "Phone number cannot be changed from this page.",
  EXISTING_FACTOR_REQUIRED: "An active authenticator is required before rotating MFA.",
  RECENT_PASSWORD_AND_MFA_REQUIRED: "Enter your current six-digit authenticator code to start rotation.",
  ROTATION_EXPIRED: "Authenticator rotation expired after 10 minutes. Start again with a fresh code.",
  ROTATION_SESSION_CHANGED: "Your session changed during rotation. Start again with a fresh code.",
  VERIFICATION_FAILED: "The code from your new authenticator did not match. Check your device clock and retry.",
  TRY_AGAIN_LATER: "Too many attempts. Wait 15 minutes before trying again.",
};

function readApiError(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const rec = data as { error?: unknown; message?: unknown };
    if (typeof rec.error === "string" && errorMessages[rec.error]) {
      return errorMessages[rec.error];
    }
    if (typeof rec.message === "string" && rec.message.trim()) {
      return rec.message;
    }
  }
  return fallback;
}

function TotpQrSvg({ uri }: { uri: string }) {
  const qr = useMemo(() => {
    try {
      const matrix = QRCode.create(uri, { errorCorrectionLevel: "M" });
      const { size, data } = matrix.modules;
      const parts: string[] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (data[y * size + x]) {
            parts.push(`M${x + 2},${y + 2}h1v1h-1z`);
          }
        }
      }
      return { viewBox: `0 0 ${size + 4} ${size + 4}`, path: parts.join("") };
    } catch {
      return null;
    }
  }, [uri]);

  if (!qr) return null;
  return (
    <svg
      className="a-profile-qr"
      viewBox={qr.viewBox}
      width={176}
      height={176}
      role="img"
      aria-label="New authenticator setup QR code"
      shapeRendering="crispEdges"
    >
      <rect width="100%" height="100%" fill="var(--sf-qr-paper)" />
      <path d={qr.path} fill="var(--sf-qr-ink)" />
    </svg>
  );
}

export function AdminProfileSecurity({
  actor,
  notify,
  onAvatarChange,
}: {
  actor: AccessProfile;
  notify: (message: string) => void;
  locale?: "en" | "bn";
  onAvatarChange?: (avatar: AccountAvatar) => void;
}) {
  const profile = useRemote<AdminProfileSnapshot>("profile");

  // Profile form state
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMfaCode, setPasswordMfaCode] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  // Rotate MFA state
  const [currentMfaCode, setCurrentMfaCode] = useState("");
  const [newMfaCode, setNewMfaCode] = useState("");
  const [stagedRotation, setStagedRotation] = useState<{
    totpURI: string;
    manualKey: string;
    backupCodes: string[];
  } | null>(null);
  const [savedCodes, setSavedCodes] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState("");
  const [mfaSuccess, setMfaSuccess] = useState("");

  if (!canAccessAdminProfile(actor)) return null;

  const data = profile.data;
  const displayName = nameDraft ?? data?.displayName ?? "";
  const strength = evaluatePasswordStrength(newPassword);

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileBusy) return;
    setProfileError("");
    setProfileSuccess("");

    const payload = { displayName };
    const parsed = adminProfileUpdateInput.safeParse(payload);
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? "Check your profile details.");
      return;
    }

    setProfileBusy(true);
    clearAdminApiCache();
    try {
      const response = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setProfileError(readApiError(json, "Could not save profile details."));
        return;
      }
      if (json && typeof json === "object" && typeof (json as { displayName?: unknown }).displayName === "string") {
        profile.setData(json as AdminProfileSnapshot);
      } else {
        profile.reload();
      }
      setNameDraft(null);
      if (json && typeof json === "object" && typeof (json as { displayName?: unknown }).displayName === "string") {
        onAvatarChange?.({
          displayName: (json as { displayName: string }).displayName,
          image: typeof (json as { image?: unknown }).image === "string" ? (json as { image: string }).image : null,
        });
      }
      setProfileSuccess("Your administrator profile has been updated.");
      notify("Administrator profile updated.");
    } catch {
      setProfileError("Network error while saving your profile. Please try again.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordError("");
    setPasswordSuccess("");

    const trimmedCode = passwordMfaCode.trim();
    const parsed = adminPasswordChangeInput.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
      mfaCode: trimmedCode,
    });
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? "Check your password details.");
      return;
    }

    setPasswordBusy(true);
    clearAdminApiCache();
    try {
      const response = await fetch("/api/admin/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          mfaCode: trimmedCode,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setPasswordMfaCode("");
        setPasswordError(readApiError(json, "Could not update your password."));
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMfaCode("");
      setPasswordSuccess("Password updated. All other active sessions were signed out.");
      notify("Password updated and other sessions signed out.");
    } catch {
      setPasswordError("Network error while updating password. Please try again.");
    } finally {
      setPasswordBusy(false);
    }
  }

  async function beginMfaRotation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mfaBusy) return;
    setMfaError("");
    setMfaSuccess("");

    const code = currentMfaCode.trim();
    if (!TOTP_CODE_PATTERN.test(code)) {
      setMfaError("Enter the current six-digit code from your authenticator app.");
      return;
    }

    setMfaBusy(true);
    clearAdminApiCache();
    try {
      const response = await fetch("/api/security/rotate-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "begin", confirm: true, currentCode: code }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setCurrentMfaCode("");
        setMfaError(readApiError(json, "Could not start authenticator rotation."));
        return;
      }
      setCurrentMfaCode("");
      setNewMfaCode("");
      setSavedCodes(false);
      setCopiedKey(false);
      setCopiedCodes(false);
      setStagedRotation({
        totpURI: String(json.totpURI ?? ""),
        manualKey: String(json.manualKey ?? ""),
        backupCodes: Array.isArray(json.backupCodes) ? json.backupCodes : [],
      });
      setMfaSuccess(
        "Scan the new QR code (or copy the setup key), save your new recovery codes, and verify with a code from the new authenticator within 10 minutes. Your existing authenticator stays active until confirmed.",
      );
    } catch {
      setMfaError("Network error while preparing authenticator rotation.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function finishMfaRotation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mfaBusy || !stagedRotation) return;
    setMfaError("");
    setMfaSuccess("");

    const code = newMfaCode.trim();
    if (!TOTP_CODE_PATTERN.test(code)) {
      setMfaError("Enter the six-digit code from your new authenticator app.");
      return;
    }
    if (!savedCodes) {
      setMfaError("Confirm that you have saved your new recovery codes before activating.");
      return;
    }

    setMfaBusy(true);
    clearAdminApiCache();
    try {
      const response = await fetch("/api/security/rotate-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "finish", code, savedRecoveryCodes: true }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setNewMfaCode("");
        setMfaError(readApiError(json, "Could not confirm the new authenticator."));
        return;
      }
      setStagedRotation(null);
      setNewMfaCode("");
      notify("Authenticator rotated. Redirecting to sign in…");
      location.replace(new URL(`/login`, location.origin).href);
    } catch {
      setMfaError("Network error while confirming new authenticator.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function cancelMfaRotation() {
    if (mfaBusy) return;
    setMfaBusy(true);
    clearAdminApiCache();
    setMfaError("");
    try {
      await fetch("/api/security/rotate-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "cancel" }),
      });
    } catch {
      // Even if the cancel call fails transiently, local state resets and stored TOTP was never overwritten.
    } finally {
      setStagedRotation(null);
      setNewMfaCode("");
      setSavedCodes(false);
      setMfaBusy(false);
      setMfaSuccess("Rotation cancelled. Your existing authenticator remains active.");
    }
  }

  async function copyText(text: string, target: "key" | "codes") {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "key") {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2500);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 2500);
      }
    } catch {
      // Ignore clipboard denials gracefully.
    }
  }

  if (profile.loading || !data) {
    return (
      <section className="a-panel a-panel-pad" role="status" aria-busy={profile.loading}>
        {profile.error ? (
          <AdministrationError retry={profile.reload}>
            Your administrator profile could not be loaded.
          </AdministrationError>
        ) : (
          <p>Loading account settings…</p>
        )}
      </section>
    );
  }

  return (
    <div className="a-administration-stack">
      {/* 1. Profile Details */}
      <section className="a-panel a-panel-pad">
        <div className="a-administration-toolbar">
          <div>
            <h2>Admin Profile</h2>
            <p className="a-support">Update your administrator display name.</p>
          </div>
          {data && <RoleBadge role={data.role} />}
        </div>

        {profile.error ? (
          <AdministrationError retry={profile.reload}>
            Your administrator profile could not be loaded.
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
              <fieldset className="a-form-grid" disabled={profileBusy}>
                <Field label="Display name">
                  <input
                    name="displayName"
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
                    name="phoneReadOnly"
                    type="tel"
                    value={data.phone ?? ""}
                    readOnly
                    disabled
                    aria-readonly="true"
                  />
                </Field>
                <Field label="Email address (read-only)">
                  <input
                    name="emailReadOnly"
                    type="email"
                    value={data.email ?? ""}
                    readOnly
                    disabled
                    aria-readonly="true"
                  />
                </Field>
              </fieldset>
              {profileError && (
                <p className="a-profile-alert" role="alert">
                  {profileError}
                </p>
              )}
              {profileSuccess && (
                <p className="a-profile-success" role="status">
                  {profileSuccess}
                </p>
              )}
              <div className="a-register-actions">
                <button type="submit" className="a-button" disabled={profileBusy}>
                  {profileBusy ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </>
        )}
      </section>

      {/* 2. Change Password (MFA-verified) */}
      <section className="a-panel a-panel-pad">
        <h2>Change Password</h2>
        <p className="a-support">
          Changing an administrator password requires your current password and a fresh 6-digit
          authenticator code. All other active sessions will be signed out.
        </p>

        {data && !data.mfaEnrolled ? (
          <div className="a-profile-alert" role="alert">
            <p>Set up your authenticator app before changing your password.</p>
            <Link className="a-button" href={`/security/mfa-setup`}>
              Set up authenticator
            </Link>
          </div>
        ) : data && !data.hasPassword ? (
          <p className="a-support">
            Password sign-in is not configured on this account. Use your connected sign-in provider.
          </p>
        ) : (
          <form onSubmit={submitPassword} noValidate autoComplete="off">
            <fieldset className="a-form-grid" disabled={passwordBusy || !data}>
              <Field label="Current password">
                <input
                  name="currentPassword"
                  type={showPasswords ? "text" : "password"}
                  required
                  autoComplete="off"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </Field>
              <Field label="New password">
                <input
                  name="newPassword"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </Field>
              <Field label="Confirm new password">
                <input
                  name="confirmPassword"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </Field>
              <Field label="Current 6-digit MFA code">
                <input
                  name="passwordMfaCode"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={passwordMfaCode}
                  onChange={(event) =>
                    setPasswordMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
              </Field>
            </fieldset>

            {newPassword && (
              <div className="a-profile-strength" aria-live="polite">
                <span>
                  Strength: <strong>{strength.label}</strong>
                </span>
                <small>
                  Use 8–72 characters with uppercase, lowercase, a number, and a special character.
                </small>
              </div>
            )}

            <label className="a-profile-check">
              <input
                name="showPasswords"
                type="checkbox"
                checked={showPasswords}
                onChange={(event) => setShowPasswords(event.target.checked)}
              />
              <span>Show passwords</span>
            </label>

            {passwordError && (
              <p className="a-profile-alert" role="alert">
                {passwordError}
              </p>
            )}
            {passwordSuccess && (
              <p className="a-profile-success" role="status">
                {passwordSuccess}
              </p>
            )}
            <div className="a-register-actions">
              <button type="submit" className="a-button" disabled={passwordBusy || !data}>
                {passwordBusy ? "Updating password…" : "Update password"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 3. Rotate MFA / Authenticator */}
      <section className="a-panel a-panel-pad">
        <h2>Authenticator App (MFA)</h2>
        <p className="a-support">
          Replace your authenticator app safely. Your current authenticator remains active until you
          confirm a code from the new app.
        </p>

        {data && !data.mfaEnrolled ? (
          <div className="a-profile-alert" role="alert">
            <p>No authenticator is currently enrolled on your account.</p>
            <Link className="a-button" href={`/security/mfa-setup`}>
              Enroll authenticator
            </Link>
          </div>
        ) : !stagedRotation ? (
          <form onSubmit={beginMfaRotation} noValidate>
            <fieldset className="a-form-grid" disabled={mfaBusy || !data}>
              <Field label="Current 6-digit MFA code">
                <input
                  name="currentMfaCode"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={currentMfaCode}
                  onChange={(event) =>
                    setCurrentMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
              </Field>
            </fieldset>
            {mfaError && (
              <p className="a-profile-alert" role="alert">
                {mfaError}
              </p>
            )}
            {mfaSuccess && (
              <p className="a-profile-success" role="status">
                {mfaSuccess}
              </p>
            )}
            <div className="a-register-actions">
              <button type="submit" className="a-button" disabled={mfaBusy || !data}>
                {mfaBusy ? "Verifying…" : "Verify & generate new QR code"}
              </button>
            </div>
          </form>
        ) : (
          <div className="a-administration-stack">
            <div className="a-profile-qr-grid">
              <TotpQrSvg uri={stagedRotation.totpURI} />
              <div className="a-profile-qr-details">
                <strong>Step 2: Scan QR code or enter setup key</strong>
                <p className="a-support">
                  Add this account to your new authenticator app, then store the new recovery codes
                  in a safe place.
                </p>
                <div className="a-profile-key-row">
                  <code>{stagedRotation.manualKey}</code>
                  <button
                    type="button"
                    className="a-button a-button-secondary"
                    onClick={() => void copyText(stagedRotation.manualKey, "key")}
                  >
                    <Icon name={copiedKey ? "check" : "clipboard"} /> {copiedKey ? "Copied" : "Copy key"}
                  </button>
                </div>
                {stagedRotation.backupCodes.length > 0 && (
                  <div className="a-profile-codes-wrap">
                    <div className="a-administration-toolbar">
                      <strong>New recovery codes</strong>
                      <button
                        type="button"
                        className="a-button a-button-secondary"
                        onClick={() => void copyText(stagedRotation.backupCodes.join("\n"), "codes")}
                      >
                        <Icon name={copiedCodes ? "check" : "clipboard"} /> {copiedCodes ? "Copied" : "Copy codes"}
                      </button>
                    </div>
                    <ul className="a-profile-codes">
                      {stagedRotation.backupCodes.map((codeItem) => (
                        <li key={codeItem}>
                          <code>{codeItem}</code>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <form onSubmit={finishMfaRotation} noValidate>
              <fieldset className="a-form-grid" disabled={mfaBusy}>
                <Field label="New 6-digit MFA code">
                  <input
                    name="newMfaCode"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    autoComplete="one-time-code"
                    placeholder="123456"
                    value={newMfaCode}
                    onChange={(event) =>
                      setNewMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                </Field>
              </fieldset>
              <label className="a-profile-check">
                <input
                  name="savedRecoveryCodes"
                  type="checkbox"
                  checked={savedCodes}
                  onChange={(event) => setSavedCodes(event.target.checked)}
                />
                <span>I have saved the new recovery codes privately.</span>
              </label>
              {mfaError && (
                <p className="a-profile-alert" role="alert">
                  {mfaError}
                </p>
              )}
              {mfaSuccess && (
                <p className="a-profile-success" role="status">
                  {mfaSuccess}
                </p>
              )}
              <div className="a-register-actions">
                <button type="submit" className="a-button" disabled={mfaBusy}>
                  {mfaBusy ? "Activating…" : "Confirm & activate new authenticator"}
                </button>
                <button
                  type="button"
                  className="a-button a-button-secondary"
                  disabled={mfaBusy}
                  onClick={() => void cancelMfaRotation()}
                >
                  Cancel rotation
                </button>
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}

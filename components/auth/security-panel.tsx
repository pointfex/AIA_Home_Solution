"use client";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import type { Locale } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";
import { clearAdminApiCache } from "@/lib/admin/api-cache";

const errorMessages: Record<string, string> = {
  INVALID_PASSWORD:
    "Current password did not match. Enter the password you used to sign in.",
  CREDENTIAL_ACCOUNT_NOT_FOUND:
    "Password sign-in is not configured on this account.",
  ADMIN_MFA_SETUP_REQUIRED:
    "Set up your authenticator app before changing your password or making administration changes.",
  ADMIN_MFA_CODE_REQUIRED:
    "Enter the six-digit code from your authenticator app.",
  ADMIN_MFA_CODE_INVALID:
    "That code did not match or has expired. Enter the current six-digit code from your authenticator app.",
  ADMIN_MFA_CODE_USED:
    "That code was already used to confirm an action. Wait for the next six-digit code and try again.",
  ADMIN_MFA_UNAVAILABLE:
    "Your authenticator could not be verified. Check your account security settings and try again.",
  TOTP_ALREADY_ENABLED:
    "An authenticator is already active on this account. Prepare a replacement authenticator to rotate it.",
  TOTP_NOT_ENABLED:
    "No authenticator has been set up yet. Set up your authenticator first.",
  INVALID_CODE:
    "That code did not match. Check your authenticator app clock and try again.",
  INVALID_BACKUP_CODE:
    "That recovery code is invalid or has already been used.",
  INVALID_TWO_FACTOR_COOKIE:
    "Your verification session expired. Please sign in again.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE:
    "Too many failed attempts. Wait a few minutes before trying again.",
  ACCOUNT_TEMPORARILY_LOCKED:
    "Too many failed attempts. Wait 15 minutes before trying again.",
  RECENT_PASSWORD_AND_MFA_REQUIRED:
    "Confirm your identity with a fresh authenticator code first before rotating your authenticator.",
  VERIFIED_MFA_SESSION_REQUIRED:
    "Confirm your current authenticator code first before rotating your authenticator.",
  EXISTING_FACTOR_REQUIRED:
    "Set up and verify an authenticator before rotating it.",
  ROTATION_EXPIRED:
    "Authenticator rotation expired after 10 minutes. Prepare a replacement authenticator again.",
  ROTATION_SESSION_CHANGED:
    "Your session changed during rotation. Prepare a replacement authenticator again.",
  TRY_AGAIN_LATER:
    "Too many attempts. Wait 15 minutes before trying again.",
  AUTHENTICATION_REQUIRED:
    "Your session expired. Sign in again to continue.",
  AUTHENTICATION_NOT_CONFIGURED:
    "Authentication is not configured in this environment.",
  AUTHENTICATOR_REQUIRED:
    "An authenticator app is required for administrator actions.",
  INVALID_INPUT:
    "Check your password details (new passwords must be at least 12 characters) and try again.",
};

function extractErrorCode(data: unknown): string {
  if (data && typeof data === "object") {
    const record = data as { code?: unknown; error?: unknown };
    if (typeof record.code === "string") return record.code;
    if (typeof record.error === "string") return record.error;
  }
  return "";
}

function formatAuthError(data: unknown): string {
  const code = extractErrorCode(data);
  if (code && errorMessages[code]) return errorMessages[code];
  return "Verification failed. Check your credentials or try again later.";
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
      className="security-qr"
      viewBox={qr.viewBox}
      width={184}
      height={184}
      role="img"
      aria-label="Authenticator setup QR code"
      shapeRendering="crispEdges"
    >
      <rect width="100%" height="100%" fill="var(--sf-qr-paper)" />
      <path d={qr.path} fill="var(--sf-qr-ink)" />
    </svg>
  );
}

export function SecurityPanel({
  signedIn,
  enrolled = false,
  mfaRequired = false,
  customerOnly = false,
  enabled,
  hasPassword,
  step,
}: {
  locale: Locale;
  signedIn: boolean;
  enrolled?: boolean;
  mfaRequired?: boolean;
  customerOnly?: boolean;
  enabled: boolean;
  hasPassword: boolean;
  step?: "setup" | "verify";
}) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMfaCode, setPasswordMfaCode] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [reauthCode, setReauthCode] = useState("");
  const [code, setCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [uri, setUri] = useState("");
  const [backup, setBackup] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [savedCodes, setSavedCodes] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const router = useRouter();
  const setupHref = `/security/mfa-setup`;

  function showStatus(text: string, error = false) {
    setMessage(text);
    setIsError(error);
  }

  async function call(path: string, body: unknown) {
    clearAdminApiCache();
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      if (extractErrorCode(data) === "ADMIN_MFA_SETUP_REQUIRED") {
        router.push(setupHref);
      }
      throw new Error(formatAuthError(data));
    }
    return data;
  }

  async function enroll(e?: FormEvent) {
    e?.preventDefault();
    if (enrolled || (hasPassword && !password) || busy) return;
    setBusy(true);
    showStatus("");
    try {
      const data = await call("/api/auth/two-factor/enable", {
        ...(hasPassword ? { password } : {}),
        method: "totp",
      });
      setUri(data.totpURI);
      setBackup(data.backupCodes || []);
      setPassword("");
      setSavedCodes(false);
      showStatus(
        "Scan the QR code (or copy the setup key) into your authenticator app, save your recovery codes privately, then enter the six-digit code below to finish enrollment.",
      );
    } catch (err) {
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (busy || !currentPassword || !newPassword) return;
    setBusy(true);
    showStatus("");
    try {
      await call("/api/auth/change-password", {
        currentPassword,
        newPassword,
        ...(mfaRequired ? { mfaCode: passwordMfaCode.trim() } : {}),
      });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMfaCode("");
      showStatus("Your password has been updated and other active sessions were signed out.");
    } catch (err) {
      setPasswordMfaCode("");
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function rotate() {
    if (busy) return;
    setBusy(true);
    showStatus("");
    try {
      const data = await call("/api/security/rotate-mfa", {
        phase: "begin",
        confirm: true,
      });
      setUri(data.totpURI);
      setBackup(data.backupCodes || []);
      setRotating(true);
      setConfirmRotate(false);
      setCode("");
      setSavedCodes(false);
      showStatus(
        "Add the replacement to your authenticator and save the NEW recovery codes privately. Verify its new code within ten minutes. Your existing factor remains active until verification succeeds.",
      );
    } catch (err) {
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    showStatus("");
    try {
      if (rotating) {
        await call("/api/security/rotate-mfa", {
          phase: "finish",
          code: code.trim(),
          savedRecoveryCodes: savedCodes,
        });
        setCode("");
        setUri("");
        setBackup([]);
        setPassword("");
        location.replace(new URL(`/login`, location.origin).href);
        return;
      }
      await call(useRecoveryCode ? "/api/auth/two-factor/verify-backup-code" : "/api/auth/two-factor/verify-totp", {
        code: code.trim(),
        trustDevice: false,
      });
      setCode("");
      setUri("");
      setBackup([]);
      location.replace(`/${customerOnly ? "account" : "admin/dashboard"}`);
    } catch (err) {
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function reauth() {
    if ((hasPassword && !password) || !reauthCode || busy) return;
    setBusy(true);
    showStatus("");
    try {
      await call("/api/security/reauth", {
        ...(hasPassword ? { password } : {}),
        code: reauthCode.trim(),
      });
      setPassword("");
      setReauthCode("");
      showStatus(
        "Identity and fresh authenticator code verified. Authenticator rotation is permitted for five minutes.",
      );
    } catch (err) {
      setReauthCode("");
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      await call("/api/auth/sign-out", {});
      clearAdminApiCache();
      location.replace(`/login`);
    } catch (err) {
      showStatus((err as Error).message, true);
      setBusy(false);
    }
  }

  async function copyText(text: string, target: "secret" | "codes") {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "secret") {
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 2000);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 2000);
      }
    } catch {}
  }

  const secret = useMemo(() => {
    if (!uri) return "";
    try {
      return new URL(uri).searchParams.get("secret") || "";
    } catch {
      return "";
    }
  }, [uri]);

  const passwordSection = signedIn && !step && hasPassword && (
    <section className="security-card">
      <h2>Change password</h2>
      {mfaRequired && !enrolled && (
        <p className="security-note">
          Administrator password changes require a 6-digit authenticator code.{" "}
          <Link className="text-link" href={setupHref}>
            Set up your authenticator first
          </Link>
          .
        </p>
      )}
      <form onSubmit={changePassword}>
        <fieldset disabled={busy}>
          <label className="field">
            <span>Current password</span>
            <span className="password-field">
              <input
                name="currentPassword"
                type={showCurrentPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                maxLength={128}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                aria-pressed={showCurrentPassword}
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
              >
                <Icon name={showCurrentPassword ? "eyeOff" : "eye"} />
              </button>
            </span>
          </label>
          <label className="field">
            <span>New password (at least 12 characters)</span>
            <span className="password-field">
              <input
                name="newPassword"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                aria-pressed={showNewPassword}
                onClick={() => setShowNewPassword(!showNewPassword)}
              >
                <Icon name={showNewPassword ? "eyeOff" : "eye"} />
              </button>
            </span>
          </label>
          {mfaRequired && (
            <label className="field">
              <span>Authenticator code</span>
              <input
                name="mfaCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                spellCheck={false}
                placeholder="6-digit code"
                pattern="[0-9]{6}"
                maxLength={6}
                required={enrolled}
                value={passwordMfaCode}
                onChange={(e) => setPasswordMfaCode(e.target.value)}
              />
            </label>
          )}
          <div className="security-actions">
            <button
              type="submit"
              disabled={busy || !currentPassword || !newPassword}
              className="button button-gold"
            >
              {busy ? "Updating password…" : "Update password"}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );

  const setupSection = signedIn && !uri && (step === "setup" || (!step && mfaRequired)) && (
    <section className="security-card">
      <h2>
        {!enrolled
          ? "Create an authenticator key"
          : "Authenticator status & rotation"}
      </h2>
      {!enrolled ? (
        <p className="security-note">
          {hasPassword
            ? "Two-step verification is required before making Administration or security changes. Enter your password to generate your authenticator key and recovery codes."
            : "Two-step verification is required before making Administration or security changes. Generate your authenticator key and recovery codes."}
        </p>
      ) : (
        <p className="security-note">
          Your authenticator is active. A fresh 6-digit code is required each time you change roles, account status, passwords, or business settings.
        </p>
      )}
      <form
        onSubmit={(e) => {
          if (enrolled) {
            e.preventDefault();
            void reauth();
            return;
          }
          void enroll(e);
        }}
      >
        {hasPassword && (
          <label className="field">
            <span>Current password</span>
            <span className="password-field">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              >
                <Icon name={showPassword ? "eyeOff" : "eye"} />
              </button>
            </span>
          </label>
        )}
        {enrolled && (
          <label className="field">
            <span>Current authenticator code</span>
            <input
              name="reauthCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              spellCheck={false}
              placeholder="6-digit code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={reauthCode}
              onChange={(e) => setReauthCode(e.target.value)}
            />
          </label>
        )}
        <div className="security-actions">
          {!enrolled && (
            <button
              type="submit"
              disabled={busy || (hasPassword && !password)}
              className="button button-gold"
            >
              {busy ? "Generating setup…" : "Set up authenticator"}
            </button>
          )}
          {enrolled && (
            <>
              <button
                type="button"
                disabled={busy || (hasPassword && !password) || !reauthCode}
                className="button button-outline"
                onClick={() => void reauth()}
              >
                Confirm identity for authenticator rotation
              </button>
              {!confirmRotate ? (
                <button
                  type="button"
                  disabled={busy || rotating}
                  className="button button-outline"
                  onClick={() => setConfirmRotate(true)}
                >
                  Prepare replacement authenticator
                </button>
              ) : (
                <div className="security-actions">
                  <button
                    type="button"
                    disabled={busy || rotating}
                    className="button button-gold"
                    onClick={() => void rotate()}
                  >
                    Confirm replacement preparation
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="button button-outline"
                    onClick={() => setConfirmRotate(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </form>
    </section>
  );

  const secretSection = uri && (
    <section
      className="security-card security-setup-card"
      aria-label="Private authenticator setup"
    >
      <h2>Private authenticator setup</h2>
      <div className="security-qr-wrap">
        <TotpQrSvg uri={uri} />
        <div className="security-secret-col">
          <p className="security-note">
            Scan this QR code with Google Authenticator, Microsoft
            Authenticator, Authy, or 1Password — or copy the setup key below.
          </p>
          <div className="security-secret-row">
            <code className="security-secret" translate="no">{secret}</code>
            <button
              type="button"
              className="button button-outline"
              onClick={() => void copyText(secret, "secret")}
            >
              {copiedSecret ? "Copied key" : "Copy setup key"}
            </button>
          </div>
        </div>
      </div>
      <h3>Single-use recovery codes</h3>
      <p className="security-note">
        Save these in a private password manager. They will disappear when
        verification finishes.
      </p>
      <ul className="security-codes">
        {backup.map((c) => (
          <li key={c}>
            <code translate="no">{c}</code>
          </li>
        ))}
      </ul>
      <div className="security-actions">
        <button
          type="button"
          className="button button-outline"
          onClick={() => void copyText(backup.join("\n"), "codes")}
        >
          {copiedCodes ? "Copied codes" : "Copy recovery codes"}
        </button>
      </div>
      {rotating && (
        <label className="security-check">
          <input
            name="savedRecoveryCodes"
            type="checkbox"
            checked={savedCodes}
            onChange={(e) => setSavedCodes(e.target.checked)}
          />
          <span>
            I saved the new recovery codes in my private password manager.
          </span>
        </label>
      )}
    </section>
  );

  const verifySection = (
    <section className="security-card">
      <h2>{rotating ? "Verify replacement authenticator" : step === "verify" ? "Verify this session" : "Verify your new authenticator"}</h2>
      <form onSubmit={verify}>
        <fieldset disabled={busy}>
          <label className="field">
            <span>{useRecoveryCode ? "Recovery code" : "Authenticator code"}</span>
            <input
              name="code"
              required
              autoComplete="one-time-code"
              spellCheck={false}
              inputMode={useRecoveryCode ? "text" : "numeric"}
              placeholder={useRecoveryCode ? undefined : "6-digit code"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={useRecoveryCode ? 64 : 6}
              minLength={useRecoveryCode ? 8 : 6}
              pattern={useRecoveryCode ? undefined : "[0-9]{6}"}
            />
          </label>
          <div className="security-actions">
            <button
              type="submit"
              disabled={busy || (rotating && !savedCodes)}
              className="button button-gold"
            >
              {busy
                ? "Verifying…"
                : rotating
                  ? "Verify replacement and revoke sessions"
                  : step === "verify" ? "Continue to workspace" : "Complete authenticator setup"}
            </button>
            {step === "verify" && (
              <button type="button" className="button button-outline" onClick={() => {
                setCode("");
                setUseRecoveryCode(!useRecoveryCode);
              }}>
                {useRecoveryCode ? "Use an authenticator code" : "Use a recovery code"}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );

  const showSetupFirst = step === "setup";

  return (
    <main id="main-content" className="section-space security-panel account-auth" lang="en">
      <div className="shell narrow">
        <h1>{step === "setup" ? "Set up your authenticator" : "Account security"}</h1>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={isError ? "notice security-alert" : "notice"}
          >
            {message}
          </p>
        )}

        {!enabled && mfaRequired ? (
          <p role="alert" className="notice security-alert">
            Authenticator verification is unavailable in this environment.
          </p>
        ) : step === "verify" ? verifySection : showSetupFirst ? (
          <>
            {setupSection}
            {secretSection}
            {uri && verifySection}
          </>
        ) : (
          <>
            {passwordSection}
            {!mfaRequired && <p className="notice">Two-step authenticator verification is not required for your role.</p>}
            {setupSection}
            {secretSection}
            {uri && verifySection}
          </>
        )}

        <div className="security-links">
          {step !== "verify" && <Link className="text-link" href={`/${customerOnly ? "account" : "admin"}`}>
            {customerOnly ? "Return to account" : "Return to workspace"}
          </Link>}
          {signedIn
            ? <button className="text-link" type="button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
            : <Link className="text-link" href={`/login`}>Sign in</Link>}
        </div>
      </div>
    </main>
  );
}

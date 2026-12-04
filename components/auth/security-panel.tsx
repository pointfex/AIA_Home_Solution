"use client";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import type { Locale } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";
import { dictionaries } from "@/lib/i18n";

const errorMessages: Record<string, string> = {
  INVALID_PASSWORD:
    "Current password did not match. Enter the password you used to sign in.",
  TOTP_ALREADY_ENABLED:
    "An authenticator is already active on this account. Enter your six-digit code to verify, or prepare a replacement authenticator.",
  TOTP_NOT_ENABLED:
    "No authenticator has been set up yet. Enter your current password and click Set up authenticator first.",
  INVALID_CODE:
    "That code did not match. Check your authenticator app clock and try again.",
  INVALID_BACKUP_CODE:
    "That recovery code is invalid or has already been used.",
  INVALID_TWO_FACTOR_COOKIE:
    "Your sign-in verification session expired. Please sign in again.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE:
    "Too many failed attempts. Please sign in again to start a new verification.",
  ACCOUNT_TEMPORARILY_LOCKED:
    "Too many failed attempts. Wait 15 minutes before trying again or use a recovery code.",
  RECENT_PASSWORD_AND_MFA_REQUIRED:
    "Confirm your current password and authenticator code first before rotating your authenticator.",
  VERIFIED_MFA_SESSION_REQUIRED:
    "Verify your current authenticator code above before rotating your authenticator.",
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
    "An authenticator app is required for privileged access.",
};

function formatAuthError(data: unknown): string {
  if (data && typeof data === "object") {
    const record = data as { code?: unknown; error?: unknown };
    const code =
      typeof record.code === "string"
        ? record.code
        : typeof record.error === "string"
          ? record.error
          : "";
    if (code && errorMessages[code]) return errorMessages[code];
  }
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
      <rect width="100%" height="100%" fill="#ffffff" />
      <path d={qr.path} fill="#141814" />
    </svg>
  );
}

export function SecurityPanel({
  locale,
  signedIn,
  enrolled = false,
  enabled,
}: {
  locale: Locale;
  signedIn: boolean;
  enrolled?: boolean;
  enabled: boolean;
}) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [uri, setUri] = useState("");
  const [backup, setBackup] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [savedCodes, setSavedCodes] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const d = dictionaries[locale];

  function showStatus(text: string, error = false) {
    setMessage(text);
    setIsError(error);
  }

  async function call(path: string, body: unknown) {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new Error(formatAuthError(data));
    return data;
  }

  async function enroll(e?: FormEvent) {
    e?.preventDefault();
    if (enrolled || !password || busy) return;
    setBusy(true);
    showStatus("");
    try {
      const data = await call("/api/auth/two-factor/enable", {
        password,
        method: "totp",
      });
      setUri(data.totpURI);
      setBackup(data.backupCodes || []);
      setPassword("");
      setRecovery(false);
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
      setRecovery(false);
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
        location.replace(new URL(`/${locale}/login`, location.origin).href);
        return;
      }
      await call(
        `/api/auth/two-factor/${recovery ? "verify-backup-code" : "verify-totp"}`,
        { code: code.trim(), trustDevice: false },
      );
      setCode("");
      setUri("");
      setBackup([]);
      const identity = await fetch("/api/admin/me", { cache: "no-store" }).then(
        (r) => (r.ok ? r.json() : null),
      );
      location.replace(
        new URL(
          `/${locale}/${identity?.customerOnly ? "account" : "admin"}`,
          location.origin,
        ).href,
      );
    } catch (err) {
      showStatus((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function reauth() {
    if (!password || !code || recovery || busy) return;
    setBusy(true);
    showStatus("");
    try {
      await call("/api/security/reauth", { password, code: code.trim() });
      setPassword("");
      setCode("");
      showStatus(
        "Password and MFA verified. Sensitive account changes are permitted for five minutes.",
      );
    } catch (err) {
      showStatus((err as Error).message, true);
    } finally {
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

  const setupSection = signedIn && (
    <section className="security-card">
      <h2>
        {!enrolled
          ? "Step 1 · Set up authenticator"
          : "Sensitive verification & authenticator rotation"}
      </h2>
      {!enrolled && (
        <p className="security-note">
          Enter your account password to generate your private authenticator QR
          code and single-use recovery codes.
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
              aria-label={showPassword ? d.hidePassword : d.showPassword}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
            >
              <Icon name={showPassword ? "eyeOff" : "eye"} />
            </button>
          </span>
        </label>
        <div className="security-actions">
          {!enrolled && (
            <button
              type="submit"
              disabled={busy || !password}
              className="button button-gold"
            >
              {busy ? "Generating setup…" : "Set up authenticator"}
            </button>
          )}
          {enrolled && (
            <>
              <button
                type="button"
                disabled={busy || !password || !code || recovery}
                className="button button-outline"
                onClick={() => void reauth()}
              >
                Confirm password and MFA for sensitive changes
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
      {enrolled && (
        <p className="security-note">
          To rotate an existing authenticator, enter your 6-digit authenticator
          code in the card above and your current password here, then confirm
          for sensitive changes before preparing a replacement. Replacement
          secrets stay private on this device until verification succeeds.
        </p>
      )}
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
      <h2>
        {signedIn && !enrolled
          ? "Step 2 · Verify authenticator code"
          : recovery
            ? "Verify recovery code"
            : "Verify authenticator code"}
      </h2>
      <form onSubmit={verify}>
        <fieldset disabled={busy}>
          <label className="field">
            <span>{recovery ? "Recovery code" : "Authenticator code"}</span>
            <input
              name="code"
              required
              autoComplete={recovery ? "off" : "one-time-code"}
              spellCheck={false}
              inputMode={recovery ? "text" : "numeric"}
              placeholder={recovery ? "Enter recovery code" : "6-digit code"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={100}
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
                  : "Verify and open workspace"}
            </button>
            {!(signedIn && !enrolled) && !rotating && (
              <button
                disabled={busy}
                type="button"
                className="text-link"
                onClick={() => {
                  setRecovery(!recovery);
                  setCode("");
                }}
              >
                {recovery ? "Use authenticator" : "Use a recovery code"}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );

  const showSetupFirst = signedIn && !enrolled;

  return (
    <main id="main-content" className="section-space security-panel">
      <div className="shell narrow">
        <p className="section-label">AIA · Account security</p>
        <h1>Account security</h1>
        <p className="security-lead">
          Privileged access requires an authenticator code or a single-use
          recovery code. Passwords alone cannot unlock Root Admin access.
        </p>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={isError ? "notice security-alert" : "notice"}
          >
            {message}
          </p>
        )}

        {!enabled ? (
          <p role="alert" className="notice security-alert">
            MFA activation is pending its approved local schema setup. Root
            Admin access is blocked.
          </p>
        ) : showSetupFirst ? (
          <>
            {setupSection}
            {secretSection}
            {verifySection}
          </>
        ) : (
          <>
            {verifySection}
            {secretSection}
            {setupSection}
          </>
        )}

        <div className="security-links">
          <Link className="text-link" href={`/${locale}/admin`}>
            Return to workspace
          </Link>
          <Link className="text-link" href={`/${locale}/login`}>
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}

"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";

const storageKey = "aia-onboarding-token";

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      return (
        new URLSearchParams(url.hash.slice(1)).get("token") ||
        url.searchParams.get("token") ||
        ""
      );
    }
  } catch {}
  return trimmed.replace(/^#?token=/, "");
}

export function OnboardingPanel({ locale }: { locale: Locale }) {
  const [token, setToken] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const hashToken = new URLSearchParams(location.hash.slice(1)).get("token");
      const searchToken = new URLSearchParams(location.search).get("token");
      let storedToken = "";
      try {
        storedToken = sessionStorage.getItem(storageKey) || "";
      } catch {}
      const captured = hashToken || searchToken || storedToken;
      if (captured) {
        setToken(captured);
        try {
          sessionStorage.setItem(storageKey, captured);
        } catch {}
        if (location.hash || location.search) {
          history.replaceState(null, "", location.pathname);
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const activeToken = token || extractToken(manualToken);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!activeToken) {
      setMessage(
        "Paste your invitation link or token to activate your account.",
      );
      return;
    }
    if (name.trim().length < 2) {
      setMessage(
        "Enter your name (at least 2 characters).",
      );
      return;
    }
    if (password.length < 16) {
      setMessage(
        "Password must be at least 16 characters.",
      );
      return;
    }
    if (password !== confirmation) {
      setMessage(
        "Passwords must match.",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: activeToken, name, password, ...(phone ? {phone} : {}) }),
      });
      const result = await response.json();
      if (result.error === "PHONE_REQUIRED") {
        setMessage("Enter the phone number you will use to sign in.");
        return;
      }
      if (!response.ok) throw Error(result.error);
      setToken("");
      setManualToken("");
      setPassword("");
      setConfirmation("");
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      setDone(true);
    } catch {
      setMessage(
        "This link could not be used. It may have expired or already been consumed. Request a new link from your administrator.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="section-space security-panel account-auth" lang="en">
      <div className="shell narrow">
        <h1>Set up your account</h1>
        {message && (
          <p role="alert" className="notice security-alert">
            {message}
          </p>
        )}
        {done ? (
          <p role="status" className="notice">
            Your account is ready. Sign in using the password you chose.
          </p>
        ) : (
          <section className="security-card">
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                {!token && (
                  <label className="field">
                    <span>Invitation link or token</span>
                    <input
                      name="token"
                      required
                      spellCheck={false}
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="Paste your link or token"
                      autoComplete="off"
                    />
                  </label>
                )}
                <label className="field">
                  <span>Full name</span>
                  <input
                    name="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    autoComplete="name"
                  />
                </label>
                <label className="field">
                  <span>Phone number (if your invitation did not include one)</span>
                  <input name="phone" type="tel" autoComplete="tel" value={phone}
                    onChange={(event) => setPhone(event.target.value)} maxLength={40}/>
                </label>
                <label className="field">
                  <span>New password (at least 16 characters)</span>
                  <span className="password-field">
                    <input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={16}
                      maxLength={128}
                      autoComplete="new-password"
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
                <label className="field">
                  <span>Confirm password</span>
                  <span className="password-field">
                    <input
                      name="confirmPassword"
                      type={showConfirmation ? "text" : "password"}
                      required
                      minLength={16}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={
                        showConfirmation ? "Hide password" : "Show password"
                      }
                      aria-pressed={showConfirmation}
                      onClick={() => setShowConfirmation(!showConfirmation)}
                    >
                      <Icon name={showConfirmation ? "eyeOff" : "eye"} />
                    </button>
                  </span>
                </label>
                <div className="security-actions">
                  <button className="button button-gold" type="submit">
                    {busy
                      ? "Saving…"
                      : "Activate account"}
                  </button>
                </div>
              </fieldset>
            </form>
          </section>
        )}
        <div className="security-links">
          <Link className="text-link" href={`/${locale}/login`}>
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}

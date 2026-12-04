"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";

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
  const [confirmation, setConfirmation] = useState("");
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
        locale === "bn"
          ? "আপনার আমন্ত্রণ লিংক বা টোকেন দিন।"
          : "Paste your invitation link or token to activate your account.",
      );
      return;
    }
    if (password.length < 16) {
      setMessage(
        locale === "bn"
          ? "পাসওয়ার্ড কমপক্ষে ১৬ অক্ষরের হতে হবে।"
          : "Password must be at least 16 characters.",
      );
      return;
    }
    if (password !== confirmation) {
      setMessage(
        locale === "bn" ? "পাসওয়ার্ড দুটি মিলছে না।" : "Passwords must match.",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: activeToken, name, password }),
      });
      const result = await response.json();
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
        locale === "bn"
          ? "লিংক ব্যবহার করা যায়নি। নতুন লিংকের জন্য প্রশাসকের সঙ্গে যোগাযোগ করুন।"
          : "This link could not be used. It may have expired or already been consumed. Request a new link from your administrator.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="section-space">
      <div className="shell narrow">
        <p className="section-label">AIA · Account onboarding</p>
        <h1>
          {locale === "bn" ? "অ্যাকাউন্ট প্রস্তুত করুন" : "Set up your account"}
        </h1>
        {done ? (
          <p role="status">
            {locale === "bn"
              ? "অ্যাকাউন্ট প্রস্তুত। এখন লগইন করুন।"
              : "Your account is ready. Sign in using the password you chose."}
          </p>
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {!token && (
                <label className="field">
                  {locale === "bn"
                    ? "আমন্ত্রণ লিংক বা টোকেন"
                    : "Invitation link or token"}
                  <input
                    required
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="Paste http://.../onboarding#token=... or token"
                    autoComplete="off"
                  />
                </label>
              )}
              <label className="field">
                {locale === "bn" ? "নাম" : "Name"}
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  autoComplete="name"
                />
              </label>
              <label className="field">
                {locale === "bn"
                  ? "নতুন পাসওয়ার্ড (কমপক্ষে ১৬ অক্ষর)"
                  : "New password · at least 16 characters"}
                <input
                  type="password"
                  required
                  minLength={16}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="field">
                {locale === "bn" ? "পাসওয়ার্ড আবার লিখুন" : "Confirm password"}
                <input
                  type="password"
                  required
                  minLength={16}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </label>
              <button className="button button-gold" type="submit">
                {busy ? "Saving…" : "Activate account"}
              </button>
            </fieldset>
          </form>
        )}
        {message && (
          <p role="alert" className="notice">
            {message}
          </p>
        )}
        <Link href={`/${locale}/login`}>
          {locale === "bn" ? "লগইন" : "Sign in"}
        </Link>
      </div>
    </main>
  );
}

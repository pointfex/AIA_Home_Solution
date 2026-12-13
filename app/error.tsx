"use client";
import Link from "next/link";
import { dictionaries, href } from "@/lib/i18n";
export default function ErrorPage({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const locale = "en", d = dictionaries.en;
  return (
    <main id="main-content" className="state-page shell">
      <h1>{d.errorTitle}</h1>
      <p>{d.errorCopy}</p>
      <div className="form-actions">
        <button type="button" className="button button-gold" onClick={retry}>
          {d.retry}
        </button>
        <Link className="button button-outline" href={href(locale)}>
          {d.backHome}
        </Link>
      </div>
    </main>
  );
}

"use client";
import Link from "next/link";
import { dictionaries, href } from "@/lib/i18n";
export default function NotFound() {
  const locale = "en", d = dictionaries.en;
  return (
      <main id="main-content" className="state-page shell">
        <p>404</p>
        <h1>{d.notFoundTitle}</h1>
        <p>{d.notFoundCopy}</p>
        <Link className="button button-gold" href={href(locale)}>
          {d.backHome}
        </Link>
      </main>
  );
}

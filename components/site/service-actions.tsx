"use client";
import Link from "next/link";
import { href, type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { ContactActions } from "./direct-contact";
import { usePublished } from "./published-provider";

export function ServiceActions({
  locale,
  id,
  compact = false,
}: {
  locale: Locale;
  id: string;
  compact?: boolean;
}) {
  const { services } = usePublished();
  const service = services.find((s) => s.slug === id);
  const requestHref = `${href(locale, "request")}?${new URLSearchParams({
    entry: "service",
    service: id,
    type: "service",
  })}`;
  return (
    <div className="service-actions">
      <Link className="button button-gold" href={requestHref}>
        {requestCopy(locale).book}
      </Link>
      <ContactActions
        locale={locale}
        compact={compact}
        message={
          service
            ? `Hello AIA Home Solutions BD, I would like assistance with ${service.name[locale]}.`
            : "Hello AIA Home Solutions BD, I would like to discuss a service requirement."
        }
      />
    </div>
  );
}

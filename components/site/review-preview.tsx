"use client";
import { type Locale } from "@/lib/i18n";
import { usePublished, useSiteCopy } from "./published-provider";

export function ReviewPreview({ locale }: { locale: Locale }) {
  const { reviews } = usePublished();
  const d = useSiteCopy(locale);
  if (!reviews.length) return null;
  return (
    <section className="section-space reviews-section" aria-labelledby="reviews-title">
      <div className="shell">
        <h2 id="reviews-title">{d.reviewsTitle}</h2>
        <div className="review-grid">
          {reviews.map((review) => (
            <figure key={review.id}>
              <blockquote><p>{review.quote[locale] || review.quote.en}</p></blockquote>
              <figcaption>
                <strong>{review.name}</strong>
                {review.companyName && <span>{review.companyName}</span>}
                <span aria-label={`${d.rating}: ${review.rating}/5`}>
                  <span aria-hidden="true">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

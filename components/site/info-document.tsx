import Image from "@/components/ui/image";
import { Icon } from "@/components/ui/icon";
import type { InfoContent } from "@/lib/business/validation";
import type { InfoPageKey } from "@/lib/info-routes";

export function InfoImage({ image, primary = false }: {
  image: NonNullable<InfoContent["image"]>;
  primary?: boolean;
}) {
  return <div className="info-image">
    <Image src={image.src} alt={image.alt} fill loading={primary ? "eager" : undefined} sizes={primary
      ? "(max-width: 767px) 100vw, 640px"
      : "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 400px"} />
  </div>;
}

export function InfoSections({ page, sections }: {
  page: InfoPageKey;
  sections: InfoContent["sections"];
}) {
  if (!sections.length) return null;
  return <div className="info-sections" data-layout={page === "our-team" || page === "certificate" ? "grid" : "reading"}>
    {sections.map(({ heading, detail, text, list, image }, index) => (
      <section key={index} id={`info-section-${index + 1}`} className="info-section">
        {heading && <h2>{heading}</h2>}
        {detail && <p className="info-section-detail">{detail}</p>}
        {image && (page === "certificate" ? (
          <a href={image.src} className="info-certificate-link"
            aria-label={(`View certificate: ${heading || image.alt}`)}>
            <InfoImage image={image} />
            <span className="info-certificate-action"><Icon name="diagonal" /></span>
          </a>
        ) : <InfoImage image={image} />)}
        {text && <div className="info-section-text">
          {text.split(/\r?\n(?:[^\S\n]*\r?\n)+/).map((paragraph, position) => (
            paragraph.trim() && <p key={position}>{paragraph}</p>
          ))}
        </div>}
        {list && <ul>{list.split(/\r?\n/).map((item, position) => item.trim() && <li key={position}>{item.trim()}</li>)}</ul>}
      </section>
    ))}
  </div>;
}

import Image from "@/components/ui/image";
import { approvedOrganizations } from "@/lib/trust-content";

export function TrustPreview() {
  const organizations = approvedOrganizations.filter(
    (item) => item.status === "published" && item.approved &&
      item.permissionGranted && item.logo.kind === "verified",
  );

  if (!organizations.length) return null;

  return (
    <section className="storefront-section storefront-partners" aria-labelledby="storefront-partners-title">
      <div className="storefront-wrap">
        <h2 id="storefront-partners-title">Clients &amp; partners</h2>
        <ul>
          {organizations.map((item) => (
            <li key={item.id}>
              <Image src={item.logo.src} alt="" width={160} height={80} />
              <span>{item.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

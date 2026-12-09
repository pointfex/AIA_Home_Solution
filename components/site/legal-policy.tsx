import Link from "next/link";
import { href, isLocale } from "@/lib/i18n";
import { publishedSite } from "@/lib/server/published";
import { notFound } from "next/navigation";
import "./legal-policy.css";

const company = "AI Home Solution BD Limited";
const policies = {
  terms: {
    title: "Terms & Conditions",
    intro: `How to use the ${company} website, request a quotation, and review the terms of a proposed order.`,
    sections: [
      ["Using the website", "The website provides information about our products and services and lets you send inquiries and quotation requests. Use accurate contact and project information so our team can respond."],
      ["Quotations and orders", "Submitting a shortlist or requesting a quotation does not place an order. Review the product specifications, quantities, availability, price, and validity period in the written quotation before accepting it. Ask us to confirm any changes in writing."],
      ["Delivery and installation", "Check the accepted quotation or order documents for delivery arrangements, installation scope, site requirements, and payment terms. If your brief or site conditions change, contact us so we can review the proposed work with you."],
      ["Warranty, returns, and your rights", "Refer to your order documents for product-specific warranty and service information. The Return Policy explains how to raise a delivery or product issue. These terms do not limit rights available under applicable law."],
    ],
  },
  "return-policy": {
    title: "Return Policy",
    intro: `How to report a product issue and request a return for an order supplied by ${company}.`,
    sections: [
      ["Report the issue", "Contact our team promptly if an item arrives damaged, appears defective, or differs from your order. Include your invoice or order reference, the affected item and quantity, and a brief description. Photos of the item, label, and packaging can help us identify the issue."],
      ["Keep the item available for review", "Retain the invoice, accessories, and packaging where available. If a product appears damaged or unsafe, stop using it. Contact us before returning or removing installed equipment so we can discuss a safe handover or inspection."],
      ["Returns, replacements, and refunds", "We review the issue against the written order or warranty terms and applicable law. Once the details are confirmed, we’ll explain the available remedy and any collection, replacement, or refund arrangements in writing. For a change-of-mind request, contact us to check the terms for your order before sending anything back."],
      ["Your consumer rights", "This process does not limit any rights or remedies available under applicable law."],
    ],
  },
} as const;

export async function LegalPolicy({ policy, params }: {
  policy: keyof typeof policies;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  const { pages } = await publishedSite();
  const published = pages[policy]?.en;
  const fallback = policies[policy];
  const copy = published?.body.copy.aboutCopy;
  const customBody = typeof copy === "string" ? copy.trim() : "";

  return (
    <main id="main-content" className="legal-policy" lang="en" data-page-path={href(lang, policy)}>
      <div className="legal-policy-wrap">
        <header>
          <p>{company}</p>
          <h1>{published?.title.trim() || fallback.title}</h1>
          <p>{published?.seo.description?.trim() || fallback.intro}</p>
        </header>
        <article aria-label={fallback.title}>
          {customBody ? customBody.split(/\n\s*\n|\n(?=## )/).map((block, index) => {
            if (!block.startsWith("## ")) return <p key={index}>{block}</p>;
            const [heading, ...lines] = block.slice(3).split("\n");
            return (
              <section key={index}>
                <h2>{heading.trim()}</h2>
                {lines.length > 0 && <p>{lines.join("\n")}</p>}
              </section>
            );
          }) : fallback.sections.map(([heading, paragraph]) => (
            <section key={heading}><h2>{heading}</h2><p>{paragraph}</p></section>
          ))}
        </article>
        <nav aria-label="Related information">
          <Link href={policy === "terms" ? "/en/return-policy" : "/en/terms"}>
            {policy === "terms" ? "Return Policy" : "Terms & Conditions"}
          </Link>
          <Link href="/en/privacy">Privacy Policy</Link>
          <Link href="/en/contact">Contact Us</Link>
        </nav>
      </div>
    </main>
  );
}

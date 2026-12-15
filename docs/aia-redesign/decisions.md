# Redesign decisions

- Extend the existing CSS and component system in place. The semantic Warm Ivory colors drive the storefront, shared controls, account and workspace. Keep Cormorant Garamond Italic and Manrope through the incumbent bundled font setup. Preserve the independently embedded PDF fonts and print CSS.
- Use the older 1774px composite for proportion and material cues, and implement both written header corrections. The homepage uses the existing repository concept image when no CMS poster has been published. The composite remains a reference, with no baked-in UI in the application.
- Treat every published CMS override as authoritative. Default copy can follow the approved wording without updating stored editorial records.
- Keep the current session, catalog, CMS, request, commercial and document routes and state ownership. Add no dependencies or schema changes. The only catalog contract extension is an opt-in availability-only representation for the price-free cart and its request.
- Preserve server-rendered pricing for authorized public catalog and related-product pages through a route-scoped provider. The common route payload, cart inventory refresh, and cart-derived PDFs use price-free data. Existing single-item/direct request documents retain their separately verified public-price behavior.
- Keep secondary Services and Our Works sections after the ordered homepage sections. Reuse published primary product images for catalog tiles with real imagery and retain previously available category links and child links.
- Keep the strict two-level hierarchy. Desktop shows the parent list beside the active parent’s direct links. Mobile preserves native disclosures and moves the existing theme control into the menu.
- Keep production and staging provisioning outside the local redesign. The QA sandbox initializes empty databases from the Prisma model and uses synthetic accounts, no provider credentials, and local storage only.

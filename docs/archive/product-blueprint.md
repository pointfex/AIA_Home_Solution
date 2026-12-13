# AIA Home Solutions BD product blueprint

This describes the current frontend and its application boundaries. See the [design system](../../design.md) for component standards and the [English-only migration](english-only-migration.md) for the language and route contract. Historical delivery reports document earlier product phases.

## Public routes

| Route | Purpose |
| --- | --- |
| `/` | Company overview, catalog entry points, services, and published editorial content |
| `/products` | Published catalog, search, two-level categories, collections, and product Quick View |
| `/products/[slug]` | Redirects a published product to Quick View on the catalog |
| `/services`, `/services/[slug]` | Service search, scope, related products, and booking |
| `/our-works`, `/projects`, `/projects/[slug]` | Published client and project information |
| `/careers`, `/careers/[slug]` | Published vacancies and applications when enabled |
| `/careers/preview` | Non-indexed career preview |
| `/contact` | Office details, directions, direct contact options, and contact form |
| `/info`, `/info/[slug]` | About, team, certificates, terms, privacy, and return policy |
| `/cart`, `/request` | Product selection and a shared quotation, service, or consultation request flow |
| `/login`, `/onboarding`, `/security` | Account access, setup, and security |
| `/account` | Customer dashboard and issued quotations shared with the account |
| `/admin` | Permission-filtered business workspace and CMS |

Navigation and copy use English and unprefixed URLs. Legacy `/en` and `/bn` URLs redirect to their unprefixed equivalents and retain query parameters. Chapter links on long Information pages retain their anchors. The sticky header provides desktop disclosures and a native mobile drawer. The footer contains the office map and catalog strip. The homepage frames its existing image or video beside the hero copy and provides manually controlled strips for its published collections.

## Catalog and published content

- Categories have two levels. Catalog URLs may carry a search term, category, collection, or product slug. Quick View retains the current catalog context.
- Keep prices hidden by default. The existing Admin publication controls govern whether a public price appears. Show availability by status and keep exact inventory counts private.
- Images and specifications describe the actual product or service. Use supplied media and label concept content. Show reviews, clients, credentials, projects, and vacancies only when their records qualify for publication. See the [owner media checklist](media-requirements.md).
- Use the shared image component for catalog and editorial media. The app serves CMS images through its publication-aware media route. See the [media storage guide](cloudflare-r2.md).

## Cart and requests

The browser cart holds up to 100 distinct product IDs and quantities up to 99 per product. Repeated additions merge within the limits. It stores IDs and quantities in browser storage and resolves names, availability, and images from published data.

Direct requests start without a selection. Product and service links preselect the referenced item. A cart request copies its selection into the form. Customer details remain in the form's memory. URLs carry only selection and entry parameters.

The form requires a name and phone, with email required for the email contact preference. The form shows additional address and date inputs for visit modes. Dates follow Asia/Dhaka. Time windows express a preference. In connected environments, a successful submission returns a request reference for follow-up. Print / Save PDF and text download are also local options. If the environment cannot submit online, the form explains how to send the saved request through direct contact.

## Account and workspace

- Customers use one sign-in and registration screen. Phone is the primary identifier. Sign-in also accepts email. Google OAuth appears where configured and uses the existing phone-binding flow.
- The customer portal displays issued quotations explicitly shared with the signed-in account. It exposes status, total, document preview, and printing or saving as PDF.
- Staff start in Requests and see Orders, Requests, and Messages where the existing workspace allows access. Admin and Super Admin see modules granted by the shared permission policy. The application continues to require authenticator-code checks for protected administrator actions.
- The customer dashboard and workspace use the same ivory, spruce, and copper theme. Desktop workspace registers offer an optional compact row layout.
- The CMS sections manage products, categories, services, homepage, Information pages, office and footer settings, people and editorial content, and careers through existing permissions.
- The quotation and memo editors share catalog selection, line fields, and a white A4 preview. The Studio keeps save actions within reach on desktop and warns before replacing unsaved connected drafts. Quotations show the grand total in their printed totals block. Sales memos retain paid and balance amounts. Blank clauses and preparer labels are omitted. The preview fits to the column and offers actual size. Printing uses the existing A4 page numbering.
- The local Admin preview runs in development and uses isolated sample records. Live permission checks, issued documents, and real CMS saves require the connected application.

## Frontend verification

Exercise the storefront, account screens, workspace, and document Studio in both themes at 360, 390, 768, 1024, 1280, 1440, and 1920 CSS pixels. Check horizontal page overflow separately from intentional table or document scrolling. Verify keyboard focus, browser history, responsive navigation, validation feedback, and loading, empty, success, and error states. Use an isolated environment for authenticated writes and issued-document checks.

# Redesign audit

## Authority and input inventory

The user requested a complete sequential redesign, existing-code audit, preserved functionality/data/security, regression testing and an evidence-based handoff. The Downloads master prompt supplies the engineering phases and evidence requirements. The Downloads redesign specification supplies the palette, composition, coverage and test IDs. The eight-page approved product PDF supplies business scope and Attachments A–D. The running application supplies the compatibility baseline, including features outside the PDF.

| Expected reference | Supplier or equivalent | Audit |
| --- | --- | --- |
| `requirements-v2.pdf` | Downloads `Pointfex_Team_Oxygen_AI_Home_Solution_BD_Limited_Specification-v2.pdf` and `-v2-1.pdf` | Identical SHA-256 `3091287d124f5c1ee1a6d7aaa9033073bb8258dc91820eeb84ec01bd992c1853`. Rendered and inspected all eight pages. Pages 6–7 show distinct forest-and-gold commercial sheets. Page 8 shows a separate dark catalog strip and a light work area with a dark admin rail. |
| `approved-hero.png` | Downloads `Modern Living with Smart Control.png` | Inspected 1774×887 earlier composite. It still includes the tagline, login pill and illustrative count and pagination. The written corrections govern. Corrected screenshot and standalone matching poster not found. |
| `aia-logo-ivory.webp` | `public/branding/aia-logo-ivory.0b6a18137e83.webp` | Inspected the repository lockup. The manifest also provides an official black variant for light surfaces. |
| `aia-apple-icon.png` | `public/branding/aia-apple-icon.8ef78ee2ae8e.png` | Inspected the repository’s 180px app icon and verified its metadata configuration. |
| `references/` | Repository and supplied Downloads paths | No project directory with that name was found. The discovered equivalents remain presentation references outside the runtime. |

## Baseline and isolation

The original checkout was clean on `fix/info-image-uploads` at `fc005b6`. The redesign branch starts at that exact revision and includes the existing Info image fix. Testing uses a source-only snapshot, Node 26.3.0 with pnpm 12.16.1, loopback Next.js and Chromium, and a dedicated PostgreSQL 16 container with two empty disposable databases initialized from the checked-in Prisma model. This tests the current schema without replaying migrations. Existing local settings, storage, database and customer records are outside the test environment. Outbound email is disabled. See the ledger for command results.

The implementation uses Next.js 16.5.1 App Router, React 19, Tailwind 4 and CSS, Prisma 6/PostgreSQL, Better Auth with server-only guards, strict Zod inputs, local/private S3-compatible storage, and Chromium-generated PDFs. The reviewed route handlers preserve the existing `public-cms` tag invalidation, private response headers, and isolated request/CMS caches. Vercel tracing and Docker standalone support are existing deployment paths.

## Routes and feature ownership

| Entry points | Contract and state | Source and authority |
| --- | --- | --- |
| `/` | Ordered hero, catalogs, spaces, warranty, future theme, certificates, partners, reviews; additional storefront links; footer/map and icon strip | `HomeContent`, `Hero`, `Footer`, `homepagePresentation`; published snapshot and configured media/contacts |
| `/products`, `/products/:slug` | `q`, `category`, `collection`, `availability`, `brand`, `type`, `page`, `product`; published slug redirects to query quick view; filter/paging browser history, preview, add and quote actions | `Catalog`, `CategoryFilter`, `ProductCard`, `ProductActions`; sanitized published snapshot, then client filter and pagination |
| `/services`, `/services/:slug` | `category` and `q`; published detail, service booking, custom consultations | `ServiceCatalog`, `PublicPage`, `ServiceActions`; published service/content |
| `/our-works`, `/projects`, `/projects/:slug`, `/works` | `view=clients\|projects` with anchors; client and project views; legacy /works redirects to projects | `PublicPage` and published portfolio |
| `/career`, `/careers`, `/careers/:slug`, `/careers/preview` | Alias and preview redirect to careers; published detail, open/closed status, secure upload then submit | `PublicPage`, `CareerApplication`, published jobs and careers API |
| `/contact` | Office contact, maps, WhatsApp and idempotent inquiry | `ContactInquiryForm`, `ContactDetails`, published office data and requests API |
| `/info`, `/info/{about,our-team,certificate,terms,privacy,return-policy}` | Directory and published pages with HTML section anchors. Top-level aliases and old language prefixes redirect | `InfoPage`, `InfoDocument`, `infoPath`, `proxy.ts`; editorial entry/translation history |
| `/cart`, `/request` | Local device cart, quantities and removal; `entry`, `type`, `product`, `quantity`, `service`; quote, consultation, booking and configured paths | `CartPage`, `RequestFlow`, `lib/cart.ts`, `/api/requests`; price-free client cart and real PostgreSQL idempotency |
| `/login`, `/onboarding`, `/security`, `/security/mfa-setup`, `/security/mfa-verify` | Combined sign-in/registration, phone/email/password and optional Google; invitation `token`, auth redirect state, MFA recovery and step-up | Auth panels, Better Auth and server guards |
| `/account` | Auth-only workspace, shared issued quotations, preview, session and logout | `CustomerAccount`, `/api/portal`; authenticated user-ID grant lookup and verified recipient email at grant creation |
| `/admin`, `/admin/:section`, `/admin-preview/:section` | Server-authorized workspace and preview, navigation aliases, contextual editor queries including `tab`; guest/customer/staff routing handled server-side | `Workspace`, `ConnectedContent`, individual live modules and studios; scoped APIs below |
| `/en/*`, `/bn/*`, unknown paths and metadata routes | 308 prefix normalization preserves queries, editorial legacy aliases, 404 UI; per-route canonical and private-route robots headers. No versioned sitemap/robots routes were found | `proxy.ts`, public metadata, `next.config.ts`, error/loading/not-found components |

### Workspace route registry

All IDs below are under `/admin/` and derive from `lib/business/modules.ts`. Each module is gated by `workspace-access.ts` and the corresponding server data scopes. Hidden navigation entries are retained as deep links.

- Overview: dashboard, tasks, notifications, activities.
- Commercial: customers, requests, quotation-register, sales-memos, invoices, returns, consultations, bookings, site-visits, orders, payments, quotations, memo-studio, documents.
- Catalog: products, categories, inventory, services, collections, private-pricing, service-categories, product-service-mapping.
- CMS: homepage, projects, info, contact, reviews, certificates, footer, navigation, translations.
- Careers: careers, applications.
- Reports and administration: exports, email, users, audit-logs, settings, sales-analytics, quotation-analytics, customer-analytics, product-performance, service-performance, staff-activity, financial-reports, operations, templates, dispatch.
- Compatibility aliases: home → homepage; about → info; root-admin, staff, staff-management, access → users; roles/permissions → users with roles tab; company-settings/company → settings; system-settings → settings with security tab.

### Server contracts

| Route | Data and protection |
| --- | --- |
| `GET /api/catalog` | Public DTO with slug, sanitized availability and allowed optional public price only; noncached response. Public HTML/serialized props use the same publishing layer. |
| `POST /api/requests` | Public strict inquiry input, mandatory phone for quotation, bounded origin and rate checks, idempotency key, persisted request/items/status history and private JSON confirmation. Authenticated association checks server identity. |
| `POST /api/careers/resume`, `POST /api/careers` | Rate-limited origin-checked upload and application submission, candidate document validates size/content/type; private retrieval via scoped Admin CV handler. |
| `GET /api/media`, `GET /api/media/:id` | Public and authorized private media visibility checks, signed/managed storage paths, private/no-store cache policy. |
| `/api/auth/*`, `POST /api/onboarding`, `POST /api/security/{reauth,rotate-mfa}` | Allowlisted session, sign-in, registration, bind-phone, provider, logout, password and MFA endpoints; invitation scope and Root/step-up protections. Responses strip sensitive token/identity fields. |
| `GET /api/portal[?version=ID&lang=en]` | Owner-filtered issued quotation lists/HTML preview, strict duplicate/unknown query validation, 401/403/404 distinctions, private no-store. |
| `/api/admin/*` dispatcher | Me/dashboard/notifications, products/categories/services/projects/content/company, roles/users/staff/invitations, requests/customers/quotations/documents/sales/payments/payment-methods/inventory/media/reports/audit/system-status/document-settings. Lists and actions preserve their existing `page`, `q`, `status`, category, object IDs and revision contracts; mutations validate origin, scope and drafts. |
| `/api/admin/{editorial/:resource,workflows/*,media/upload,archive/:resource/:version,applications/:id/cv,profile,profile/password}` | Specialized strict editorial payloads, operational state transitions, scoped uploads/downloads, versioned PDFs and self-service profile/security. Existing signed CV/media and immutable issue/archive boundaries remain independent of web styling. |
| `POST /api/email/webhook`, `POST /api/internal/email-worker` | Existing provider authentication, delivery tracking and queued sending; not part of the presentation change. |

## Requirement status and scope gaps at baseline

- Source implemented, then checked against the running baseline as recorded in the ledger: English shell, icon-only account, product search/quick view and cart, guest quotation, careers/contact, CMS draft/publish flow, price controls, public stock allowlist, optional Google, scoped staff workspace, document renderer and archive contracts.
- **Portal scope gap.** The PDF calls for orders and requests tied to phone/identity. The actual portal specifically lists explicit verified-email grants for issued quotations. General orders and historical guest quotes are missing. A phone match alone would violate isolation. Keep the existing safe grant path and record the gap.
- **Catalog content gap.** Some legacy Lighting entries can represent category group headings, with the types in descriptions. Current unpublished/production category coverage was intentionally not inferred from fixtures or the static taxonomy. Existing slugs and direct children must remain valid.
- **Content gaps.** Existing CMS can configure YouTube/poster, homepage and company/footer. The footer icon strip is derived from published categories. Independently published color/placement controls are absent. Production category/partner/review/certification completeness requires Admin review.
- **Print reference.** Preserve the renderer, numbering, totals and snapshots. Compare Attachment A/B and actual print samples. Differences in current approved print structure require a separate authorization to change the template.
- **Deployment and providers.** Real Google OAuth, configured production YouTube video, cloud R2, external mail and deployed configuration require a provisioned and authorized staging environment. Synthetic fixture and local filesystem coverage cannot establish live integration status.

### Reproduced discrepancies

- With View Price on, the baseline cart rendered the enabled catalog price and a line total and serialized that price into the cart response. The spec explicitly requires a price-free shortlist.
- The baseline homepage rendered spaces before catalogs and the future theme before warranty. The approved relative order is catalogs, spaces, warranty, future theme.
- The optional WBS source-grep test expects a three-megabyte upload limit. The baseline server enforces two megabytes and quarantines valid PDFs. The redesign preserves the working limit; direct upload and authorization checks cover the actual behavior.
- PostgreSQL generated from the Prisma model lacks the release migrations’ numbering function and supplemental database constraints. Commercial issuance with a newly allocated number must be verified against a fully initialized staging database. The scratch fixture covers authenticated existing-number issuance, grant ownership and the local renderer only where supported by the test ledger.

### Specialized workflows and preserved endpoints

- The Admin workflow dispatcher accepts `tasks`, `applications`, `returns`, `templates`, and `email`. It reuses the relevant role and scope, handles paging, query and state filters, and redacts private identities. Tasks support assignees, individual records and history. Applications support individual records, workflow updates and the separate CV handler. Returns preserve create, approve, post, cancel, credit note and refund. Email preserves template management, compose, review, dispatch and cancel. Staff can read only the permitted email history in this dispatcher.
- The main Admin dispatcher preserves strict draft revisions, category publishing/archive, pricing toggle, inventory changes, request changes, quote approve/issue/share/revoke, commercial document issue/export and independent commercial actions. Sales, payments and operational records require their existing scopes and data validations. The redesign changes none of those handlers.

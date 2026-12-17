# Dev Branch Change Tracker

Living engineering log for the `dev` branch of **AIA Home Solutions BD**. Read this before starting work on `dev` and add a short entry (newest first) for every meaningful change or commit.

> Historical Phase B release-preparation checkpoints through `7a17bcb` are archived in [phase-b-status.md](phase-b-status.md).

## Update Protocol

When modifying code, config, or workflows on `dev`, prepend an entry under **Change Log** with:
- Date, commit hash (or `uncommitted`), and short title
- Summary of what changed and why
- Exact touched files and any behavioral invariants introduced
- Verification actually run (and any environment caveats)

## Environment & Verification Baseline

- **Branch baseline**: `dev` integrated `staging/vercel-preview` (`a66693f`), diverging from `main` (`eb705bf`).
- **Core stack**: Next.js `16.5.0` (Turbopack, `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts`), React `19.3.0`, TypeScript `5`, Tailwind CSS `v4`, Prisma `6.19.0`, Better Auth `1.7.18` (`twoFactor` plugin), Zod `4.3.6`.
- **CI checks** (`.github/workflows/verify.yml` on Node `24`, `pnpm@12.16.1`):
  - `pnpm db:generate`
  - `pnpm test`
  - `pnpm lint`
  - `pnpm exec tsc --noEmit`
  - `pnpm build` (`prisma generate && next build && node scripts/package-pdf-assets.mjs`)
- **Local host caveat**: System `/usr/bin/node` on this Linux host is `v22.22.1` (without TypeScript strip-types), so `scripts/db-restore-test.test.mjs` runs locally while the 6 `.ts`-importing test files in `pnpm test` require Node `24.x`. Next.js `16.5.0` stores `next dev` output under `.next/dev` separately from production `next build` artifacts in `.next`.

---

## Change Log

### 2026-12-18 — Storefront homepage cleanup, Quotation Cart, & post-submit request flow (uncommitted on `dev`)

- Removed the redundant "Featured products" sub-section and its unused `HomeListing` helper from the homepage Top catalogs section in `components/site/home-content.tsx`, and removed the unused `featured` projection from `homepageCollections` in `lib/storefront-content.ts`. Catalog filtering by the `featured` collection tag on `/products` and in Admin catalog management remains untouched.
- Removed the "Warranty & support" homepage section (`assurances`, section JSX, and unused `.storefront-warranty`/`.storefront-assurances`/`.storefront-assurance-icon` styles), removed its Homepage Manager controls in `components/admin/homepage-editor.tsx`, excluded `"warranty"` from `resolvedHomepageSectionOrder` in `lib/business/homepage-segments.ts`, and updated the banner alignment selector in `scripts/verify-homepage-banners.mjs`. Kept `"warranty"` and `warrantyCards` in `lib/business/validation.ts` for strict-schema compatibility with existing CMS rows, and left `/info/return-policy` and `/info/warranty` untouched.
- Merged the cart summary's "Email your shortlist" and "Contact for Consultation" buttons into a single **Quotation Request** button (`/request?entry=cart&type=quotation`) in `components/site/cart-page.tsx`, and updated "Consultation cart" copy across `lib/request-copy.ts`, `components/site/cart-toast.tsx`, and `components/site/cart-page.tsx` to **Quotation Cart** (ignoring legacy `"Consultation cart"` CMS title defaults if previously saved).
- Updated `components/site/request-flow.tsx`, `components/site/request-success-toast.tsx`, and `components/site/storefront.css`: cleared the cart upon successful submission when entering from the cart or submitting all cart items, added a **Copy code** button with clipboard fallback for the `REQ-...` reference number, added a **Download / Save PDF** button in the confirmation modal (with fallback to the already-submitted snapshot so post-submit PDF printing never fails stock re-checks), and redirected on **Done & Continue** (`router.replace` to `/products`, `/services`, or `/` depending on entry). Also reset `RequestForm` across Next.js `<Activity>` navigations whenever a request was already submitted or cart contents changed while away, and hid the inline **Print / Save as PDF** / **Download request brief** actions until after the request is submitted (or when offline).
- Fixed Customer Dashboard (`/account`) background/theme bleed on client-side navigation from storefront pages (`app/design-tokens.css`): defined `--ui-bg: var(--ui-canvas)` on `html`, set `.customer-portal` background/color to `var(--ui-canvas)` / `var(--ui-ink)`, and scoped `body:has(.storefront-footer)` and `body:has(.storefront-header) .site-quick-theme` to visible `.public-storefront:not([style*="display: none"])` and `:not(:has(.customer-portal, .a-workspace, .account-auth, .brand-loading-page))` so hidden Next.js `<Activity>` storefront layouts and loading fallbacks never paint non-storefront routes dark.
- Added status filtering (`All statuses`, `Active (open)`, `Pending review`, `In review`, `Awaiting customer`, `Scheduled`, `Completed`, `Cancelled`) and status-priority sorting (`Status priority (recent first)` as default: `status ASC, createdAt DESC` so newest pending/active items stay on top and completed/cancelled items sort below, plus `Newest received first`, `Recently updated`, `Oldest first`) across both Admin and Staff Messages & Requests (`lib/business/request-inbox.ts`, `app/api/admin/[[...path]]/route.ts`, `components/admin/live-requests.tsx`, `app/admin.css`, `scripts/contact-us.test.mjs`).
- Hardened server-side Better Auth session lookups (`readSession` in `lib/server/security.ts`, shared with `lib/server/inquiries.ts`, `lib/server/sensitive-session.ts`, `lib/server/administration-step-up.ts`, and `app/api/security/rotate-mfa/route.ts`) to pass `disableRefresh: true` and return `null` on `FAILED_TO_GET_SESSION` `APIError` (unless `PrismaClientInitializationError`), preventing `Runtime APIError: Failed to get session` crashes during RSC renders and concurrent session expiry/refresh.
- Auto-filled logged-in user details (`name`, `phone`, `email`, and saved `address`) on `/request` (`components/site/request-flow.tsx`) via a private `GET /api/requests` profile lookup (`app/api/requests/route.ts`, reusing `readCustomerProfile` without overwriting fields the user has already edited or exposing synthetic `@internal` emails).
- Touched: `app/design-tokens.css`, `app/admin.css`, `app/api/admin/[[...path]]/route.ts`, `app/api/requests/route.ts`, `app/api/security/rotate-mfa/route.ts`, `components/site/home-content.tsx`, `components/site/storefront.css`, `components/admin/homepage-editor.tsx`, `components/admin/live-requests.tsx`, `components/site/cart-page.tsx`, `components/site/cart-toast.tsx`, `components/site/request-flow.tsx`, `components/site/request-success-toast.tsx`, `lib/storefront-content.ts`, `lib/business/homepage-segments.ts`, `lib/business/request-inbox.ts`, `lib/request-copy.ts`, `lib/server/security.ts`, `lib/server/inquiries.ts`, `lib/server/sensitive-session.ts`, `lib/server/administration-step-up.ts`, `scripts/contact-us.test.mjs`, `scripts/verify-homepage-banners.mjs`, `docs/archive/dev-changelog.md`.
- Verification: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (`137/137` + `3/3` object-storage tests passed on Node `26.3.0`), and `pnpm build` (49/49 static pages + PDF asset packaging) passed.

### 2026-12-16 — CMS ordering, storefront, and admin layout audit (uncommitted on `dev`)

- Updated the README, architecture notes, and design system to describe the current teal palette, CMS modules, stable media paths, responsive grids, and `ContentEntry.sortOrder` deployment migration. Refreshed the English-only baseline proposal and its migration-count assertion after the new migration entered the active chain.
- Reviewed CMS reorder authorization and validation, public/Admin query ordering, modal upload guards, media URL validation, portfolio row CSS, storefront category framing, and Products menu containment. Existing routes and handlers retain authentication, RBAC, origin checks, and strict payload validation.
- Touched: `README.md`, `design.md`, `docs/architecture.md`, `docs/archive/dev-changelog.md`, `prisma/proposals/english-only-baseline.sql`, `scripts/english-baseline.test.mjs`.
- Verification: ESLint, `tsc --noEmit`, Prisma schema validation, `git diff --check`, the refreshed baseline test, organization-profile tests, and object-storage tests passed. The full suite still fails in `phase-b.test.mjs` under local Node v22; the test runner only reports a child-process failure. Prisma migration status could not reach the configured database. `npm run build` generated Prisma Client but stalled without further Next.js output and was stopped; browser rendering was not verified.

### 2026-12-15 — CMS media, form, and modal polish (uncommitted on `dev`)

- Reduced project editing to one cover image and moved Info Pages, team members, and repeatable content to compact rows with focused edit dialogs. Standardized portfolio, review, certificate, and info list rows and modal scrolling/pinned actions.
- Kept the existing media upload API and durable `/api/media/{id}` attachment flow. Added upload-in-progress guards to relevant CMS forms so saves or dismissals cannot interrupt the upload before its stable URL is bound; replacement/removal continues to update the form reference without deleting shared historical media.
- Touched: `app/admin.css`, `components/admin/homepage-editor.tsx`, `components/admin/info-editor.tsx`, `components/admin/live-catalog.tsx`, `components/admin/live-certificates.tsx`, `components/admin/live-editorial.tsx`, `components/admin/live-projects.tsx`, `components/admin/live-services.tsx`, `docs/archive/dev-changelog.md`.
- Verification: targeted ESLint, `tsc --noEmit`, and `git diff --check` passed. R2 persistence was verified by code-path inspection only; no live upload or browser CRUD was performed.

### 2026-12-15 — Separate Admin portfolio modules (uncommitted on `dev`)

- Split Projects, Clients, and Partners into distinct route-aware Admin modules with their existing `projects.*` and `content.*` permission scopes. Clients and Partners remain stored as CMS pages; no records or database schema were changed.
- Added tailored Client sector/location and Partner role/website fields, route-specific list metrics and create actions, horizontal responsive cards, instant image-upload previews with clear finalizing/error states, and a confirmation step that replaces the form and restores it on cancel or failure.
- Touched: `lib/business/modules.ts`, `lib/business/workspace-access.ts`, `lib/business/validation.ts`, `components/admin/workspace.tsx`, `components/admin/connected-workspace.tsx`, `components/admin/live-projects.tsx`, `components/admin/media-attachment.tsx`, `components/admin/confirm-dialog.tsx`, `app/admin.css`, `docs/archive/dev-changelog.md`.
- Verification: ESLint, `tsc --noEmit`, focused organization-profile tests (3/3), and `git diff --check` passed. Live browser review was blocked because the browser access host was unavailable; local Next dev could not bind because port 3000 was already occupied. No CMS records were written during verification.

### 2026-12-15 — Separate client and partner profiles (uncommitted on `dev`)

- Added a strict CMS profile discriminator with optional local photo, relationship details, subtitle, role, and HTTPS website fields. Existing `partner-*` page records continue to resolve as Clients until edited; no records or Prisma enum values are migrated.
- Reused the existing `content` CMS API, revision checks, publish/unpublish, archive, and `content.*` permission checks. The Admin Projects manager now has separate Client and Partner creation/editing, counts, filters, type/status badges, optional media upload/removal, and initials fallbacks. Public homepage and `/our-works` show only explicitly typed Partners in partner surfaces and separate Clients from Partners.
- Touched: `lib/business/organization-profiles.ts`, `lib/business/validation.ts`, `lib/storefront-content.ts`, `components/admin/live-projects.tsx`, `components/admin/workspace.tsx`, `components/site/home-content.tsx`, `components/site/header.tsx`, `components/site/public-page.tsx`, `app/admin.css`, `components/site/storefront.css`, `scripts/organization-profiles.test.mjs`, `docs/archive/dev-changelog.md`.
- Verification: ESLint, `tsc --noEmit`, `git diff --check`, and focused profile validation/legacy-classification tests passed. `scripts/phase-b.test.mjs` had 27 passing subtests and one environment failure (`spawnSync /usr/bin/node-22 EPERM`). No Prisma schema changed. Authenticated CRUD click-through was not available in this browser environment.

### 2026-12-15 — Unified homepage CMS controls and root overscroll polish (uncommitted on `dev`)

- Extended the existing homepage content JSON with bounded section visibility, ordering, copy, CTA and display limits; added managed Shop by Space cards, editable future-theme content, and three warranty cards inside the Homepage draft/publish workflow.
- Public sections now apply the CMS order and visibility, hide empty catalog/service/project/certificate/partner/review sections, display published space cards, and render optional review photos. Category image/icon metadata uses the existing category translation JSON field, with no database migration.
- Removed the public header top rule, disabled vertical root overscroll, and aligned the page background with the footer surface.
- Touched: `app/design-tokens.css`, `components/site/storefront.css`, `components/site/home-content.tsx`, `components/admin/homepage-editor.tsx`, `components/admin/live-catalog.tsx`, `components/admin/live-editorial.tsx`, `lib/business/validation.ts`, `lib/business/editorial.ts`, `lib/server/catalog.ts`, `lib/server/editorial.ts`, `lib/server/published.ts`, `lib/public-content.ts`, `lib/public-snapshot.ts`, `lib/catalog-taxonomy.ts`, `lib/storefront-content.ts`, `docs/archive/dev-changelog.md`.
- Verification: Repository TypeScript, ESLint, and `git diff --check` passed. The browser host was unavailable for visual review. Diff guard and audit could not create session files under read-only `~/.local/state/fes`.

### 2026-12-15 — Warm architectural public storefront redesign (uncommitted on `dev`)

- Scoped the cream, espresso, and bronze storefront tokens to the public route wrapper; Admin and unified auth stylesheets and components are untouched.
- Reworked the homepage hero into a full-width image treatment with a left cream fade and editorial italic heading. Replaced static “Shop by space” cards with a selectable, responsive scope showcase using the existing published category data and destinations.
- Touched: `app/(public)/layout.tsx`, `components/site/home-content.tsx`, `components/site/storefront.css`, `docs/archive/dev-changelog.md`.
- Verification: ESLint and `tsc --noEmit` passed via local binaries. The test suite passed 9/10 suites; `phase-b` requires Node 26 TypeScript support and failed under Node 22. Prisma client generation passed; `next build` did not progress after starting and was interrupted. `git diff --check` and seven light/dark text contrast pairings passed. Diff guard/audit could not create session files under read-only `~/.local/state/fes`; browser review was blocked because the browser host was unavailable and local server binding returned `EPERM`.

### 2026-12-13 — Ivory, spruce, and copper redesign (uncommitted on `main`)

- Consolidated web colors in `app/design-tokens.css`, adopted Manrope for UI text, and added warm light and dark surfaces across the storefront, customer workspace, and role-aware Admin shell.
- Rebuilt the homepage hero as a split composition with framed media. Reworked the space, catalog, warranty, partner, certificate, and review layouts around published content and manual carousel controls.
- Restyled account entry, customer quote metrics and statuses, shared forms, Admin module headings, and registers. Added a desktop compact table option and a preloader timeout for pages waiting on JavaScript.
- Recolored the existing standalone quotation and memo templates using inline paper tokens. Pricing calculations, stored document data, auth, and permissions are unchanged.
- Recorded the isolated before-and-after Chromium review in `/tmp/aia-brand-review`. The review uses fixture-only customer and Staff accounts and read-only CMS responses rather than the production database.
- The review covered 95 route and fixture states across seven widths in both themes. The 380 comparison captures cover 390px and 1440px. Both seven-page A4 fixtures retained their totals and page numbering.

### 2026-12-13 — Frontend accessibility and document presentation (uncommitted on `main`)

- Updated storefront navigation, catalog touch targets and cart feedback, policy paragraph layout, request submission feedback, and mobile sign-in controls.
- Updated the customer quotation dashboard, workspace navigation and dialog focus, and the Quotation and Sales Memo Studio. Connected Studio editors warn before discarding unsaved changes. The A4 preview offers fit-to-width and actual size.
- Quotation output displays the grand total. Sales memos retain the paid amount and balance due, and both document types omit blank clauses and preparer labels. Financial calculations and access policies are unchanged.
- Updated the README, design system, and product blueprint for the English routes, component patterns, and connected workflows.
- Verification includes the Node 24 production build, 560 Chromium layout checks in light and dark modes, keyboard and form interaction checks, and two seven-page A4 fixtures with page numbering. Authenticated live writes, production storage, and comparison against the original specification attachments were outside the verification environment.

### 2026-12-13 — Cloudflare Browser Run PDF renderer (`feat/cloudflare-r2-media`)

- Added a separate account-owned token restricted to `Browser Run Write` and stored it with the CDP endpoint in ignored, owner-only `.env.local`. The app sends it in the WebSocket authorization header and rejects configurations that could disclose it to a different host. No token value enters Git or client code.
- Updated `lib/server/pdf-archive.ts`, `scripts/release-preflight.mjs`, Admin system status, `.env.example`, `README.md`, the R2 guide, and the release checklist to require the token with Cloudflare's CDP endpoint.
- Verification: live authenticated Browser Run rendered an A4 PDF with a bundled Hind Siliguri font; `pdffonts` confirmed embedding and `pdftotext` recovered Bengali text. Node 24 lint, TypeScript, 76 tests, and the production build with PDF asset packaging passed. Full application archival still requires an issued document in an isolated target and separately verified Preview settings.

### 2026-12-13 — Environment template and verified Supabase TLS (`feat/cloudflare-r2-media`)

- Renamed the blank template to `.env.example` and updated setup commands, documentation links and ignore rules. The template is tracked in Git and excluded from Docker and Vercel uploads.
- Removed identical settings from the two private local files. Prisma and Compose read database settings from `.env`. Next.js reads app auth and R2 configuration from `.env.local`. Both files are ignored and owner-only. The existing Supabase Singapore pooler URLs now require strict TLS using the provider CA in ignored `.secrets/`.
- Confirmed the R2 bucket is in APAC with managed public access disabled and no custom domains. Cloudflare's Singapore guidance maps to APAC, and S3 requests use the signing region `auto`. The Preview checklist records the local R2 token's delete permission, and the R2 guide documents the existing WSS renderer requirement for PDF generation with S3.
- Read-only Prisma checks passed for the transaction and session poolers. The configured database had no media asset rows to migrate. The real R2 write probe and all 14 isolated live checks passed again.

### 2026-12-13 — Private Cloudflare R2 setup and image delivery hardening (`feat/cloudflare-r2-media`, `5adad8e`)

- **Setup**: Followed Cloudflare's agent setup: installed 25 global skills and registered/OAuth-authenticated the Cloudflare MCP server. Created the private Standard/APAC `aia-home-solution-private` bucket and a bucket-scoped account-owned object read/write credential. Verified disabled managed-domain access and no custom domains. Saved application settings only in ignored `.env.local` (mode `0600`); tightened the existing `.env` file to `0600`. The existing public `aia-home-solution` bucket was left unchanged. No production database writes, migration, deployment, or push.
- **Changes**:
  - `lib/server/object-storage.ts`: Added the `server-only` boundary, bucket/endpoint validation, a shared SDK configuration, a deadline through response streaming, a download size limit, and private/no-store object metadata; preserved UUID/conditional-write semantics and existing private database markers.
  - `lib/server/image-upload.ts`: Return `400 INVALID_MULTIPART` for malformed bodies, reject duplicate fields before strict input validation, and reuse the existing upload rate-limit helper.
  - `components/ui/image.tsx`, `components/site/{brand-artwork,cart-page,cart-toast,hero,home-content,info-document,media-gallery,product-card,public-page,request-document,review-preview,service-catalog,trust-preview}.tsx`, `components/admin/{media-attachment,product-manager}.tsx`, `components/auth/login-panel.tsx`: Route images through a shared component that bypasses optimization for `/api/media/` while preserving bundled-asset optimization and existing explicit `unoptimized` behavior.
  - `next.config.ts`: Limit optimization to bundled asset paths and explicitly set the restrictive media CSP/private caching policy after the site-wide headers. Live HTTP checks caught and verified the header precedence conflict.
  - `scripts/{object-storage.test,storage-check}.mjs`, `package.json`, `.env.example`, `docs/cloudflare-r2.md`: Added storage regression tests and a secret-safe connection/probe command, documented actual R2 token scope, local setup, hosting boundary, rotation, cache behavior, and recovery caveats.
- **Verification**: Node `24.24.0`: all 76 unit tests passed; `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build` passed, including PDF font/asset packaging. The review build used the disconnected mode, and connected behavior was verified separately. Real R2 probe verified read-back hash, private cache metadata, and conditional overwrite rejection; the application key received `403` for the other bucket. A disposable local PostgreSQL database plus synthetic Admin/Staff accounts exercised 14 live API/browser check groups: anonymous/Staff/cross-origin denial, multipart/MIME/signature/body-size validation, upload throttling, private/public downloads, public-only library filtering, real browser login/upload, media picker attachment and Save & Publish, English/Bengali product/card/gallery rendering, desktop/mobile light/dark media UI, clean console/hydration, optimizer rejection, and immediate archived-image denial. Secret-value scan found no matches in changed source/documentation or generated browser assets. Tiny R2 test objects were retained; no business database content was changed.

### 2026-12-11 — 2-Layer Categories & Sub-categories Hierarchy UI, Inventory/Stock UX & Admin↔Storefront Cache Sync (`feat/catalog-admin-cms-pdf`)

- **Summary**: Audited end-to-end Parent/Child Category, Stock/Inventory, and Storefront sync (`publishedSite`), fixed backend/taxonomy/filter/fallback bugs, and redesigned Admin Categories & Storefront sub-category navigation without AI slop.
- **Changes**:
  - `lib/catalog-taxonomy.ts`, `lib/server/published.ts`, `lib/server/catalog.ts`, `app/api/admin/[[...path]]/route.ts`: Preserved Admin `sortOrder` for both Layer 1 and Layer 2 domains in `publishedCatalogDomains(categories, locale)`, added Bengali->English translation fallback in `publishedSite()` so `/bn` never renders blank category buttons, guarded public `Service` queries when a parent category is Draft, updated `listProducts` category filter to include sub-categories when filtering by a Parent category, returned `_count` metrics on `GET /api/admin/categories`, excluded archived products and added name/category/availability fields + name search on `GET /api/admin/inventory`, added `409 SLUG_EXISTS` conflict checks in `saveCategory`, and included `inventory` in `revalidateTag("public-cms", { expire: 0 })`.
  - `lib/admin/format-error.ts`: Mapped category hierarchy and stock error codes (`CATEGORY_MAX_TWO_LAYERS`, `CATEGORY_HAS_CHILDREN`, `PUBLISH_PARENT_CATEGORY_FIRST`, `PUBLISH_CATEGORY_FIRST`, `ARCHIVE_OR_MOVE_CATEGORY_CONTENT_FIRST`, `INSUFFICIENT_STOCK`, `INVENTORY_NOT_FOUND`, etc.).
  - `components/admin/live-catalog.tsx`, `components/admin/live-operations.tsx`, `app/admin.css`: Replaced the flat 52-row category table in `LiveCategories` with summary cards, instant search/state filters (`Attention needed` for published sub-categories under a Draft parent + `Archived` toggle so active counts exclude archived records), collapsible Layer 1 Parent → Layer 2 Sub-category architectural tree cards, `+ Add sub` quick trigger, confirmation on unpublishing populated parents, and accessible Add/Edit modal dialog; fixed `1024px` table column/action clipping (`Products` register fit + stacked card threshold `<=900px`), sticky modal headers/footers (`Edit product draft`), `status-muted` Draft pill contrast, `0 pcs` badge casing, and boxed `Movements` stock history in `LiveOperations` (`Inventory`).
  - `components/site/category-filter.tsx`, `components/site/catalog.tsx`, `components/site/home-content.tsx`, `lib/storefront-content.ts`, `app/design-tokens.css`, `components/site/storefront.css`: Fixed `CategoryOption` branch auto-expansion on external URL navigation, showed category counts (`0` muted), added category breadcrumb + published description + interactive sub-category chip strip in `Catalog`, and localized Homepage `Top catalogs` domain/subcategory counts.
  - `scripts/phase-b.test.mjs`: Added unit test verifying Admin `sortOrder` preservation and bilingual fallback in `publishedCatalogDomains`.
- **Verification**:
  - `pnpm lint`, `pnpm exec tsc --noEmit`, `NODE_OPTIONS="--experimental-strip-types" pnpm test` (`73/73` pass), `pnpm db:restore:check` (`7/7` pass), and `pnpm build` passed; live headless Chromium verification (`1440x900` light/dark & `375x812` mobile) verified Admin Category/Sub-category creation, Parent filtering in Products, Inventory stock adjustment & reorder threshold, live Homepage/Storefront sync, `/bn` fallback, Draft-parent visibility guard, zero console/page/5xx errors, and zero overflow.

### 2026-12-10 — Company-logo architectural preloader (`feat/brand-preloader`)

- **Summary**: Added a full-viewport branded preloader displaying the official AIA Home Solutions BD light/dark logo and animated brass edge-light sweep on initial page loads.
- **Changes**:
  - `components/site/brand-preloader.tsx`: Created `BrandPreloader` using `brandingDefaults.loading` (`BrandArtwork`) + `.brand-edge-light` brass mask + hairline brass sweep track; exits once `minMs` (`680ms`, `220ms` reduced motion) and `window.load` settle (capped at `2400ms`), unmounts cleanly, and never re-flashes during client-side navigation.
  - `components/site/brand-artwork.tsx`: Enabled `loading="eager"` and `fetchPriority="high"` whenever `eager` is passed, including under `appearance="theme"`.
  - `app/[lang]/layout.tsx`, `app/branding.css`: Mounted `<BrandPreloader />` at the top of `<body>` and added `.aia-preloader*` light/dark/reduced-motion/print (`display: none`) styles.
- **Verification**:
  - Live headless Chromium BEFORE vs AFTER checks (`1440x900` light/dark & `375x812` mobile) verified official logo load (`naturalWidth: 640`), clean exit (`detached`), zero client-navigation re-flash, zero console/page errors, and zero horizontal overflow; static/build gates verified independently on `feat/brand-preloader`.

### 2026-12-10 — Soft-delete (`archive`) for Quotations & Sales Memos + short phone-prefix search fix (`feat/catalog-admin-cms-pdf`)

- **Summary**: Added confirmed Delete actions for both Quotations and Sales Memos (`archivedAt` soft-delete preserving financial/audit integrity) and fixed short phone-prefix searches (`017`, `018`, etc.) across both tables and linkers.
- **Changes**:
  - `lib/server/commercial.ts`, `app/api/admin/[[...path]]/route.ts`, `lib/admin/format-error.ts`: Added `archiveQuotation` and `archiveCommercialDocument` (`POST /api/admin/{quotations,documents}/<id>/archive` guarded by `quotations.archive`/`documents.archive` + `RECORDED_DOCUMENT_IMMUTABLE` protection), filtered `GET` listings with `archivedAt: null`, guarded edits against archived records, and mapped new error codes.
  - `lib/server/phone-search.ts`: Extended the fallback text branch of `quotationSearchWhere` and `documentSearchWhere` with `clientSnapshot->>'phone'` / `recipientSnapshot->>'phone'` `ILIKE` and `Customer.phone` / `GuestIdentity.phone` `contains` so even 2–3 digit phone prefixes like `017`/`018` match immediately alongside normalized digit search.
  - `components/admin/live-commercial.tsx`, `app/admin.css`: Added confirmed `Delete` action buttons to table rows and opened document action panels (blocking deletion on committed commercial sale records), triggering `AdminToast` and refreshing lists.
- **Verification**:
  - `pnpm lint` (0 errors, 6 pre-existing warnings), `pnpm exec tsc --noEmit` (0 errors), `NODE_OPTIONS="--experimental-strip-types" pnpm test` (`66/66` pass), `pnpm db:restore:check` (`7/7` pass), `pnpm build` (`52/52` routes + PDF assets), and live Playwright checks testing `'017'`/`'018'`/`'01712345678'`/`'01819776655'`/`'123456'` searches + confirmed deletion on both `/en/admin/quotation-register` and `/en/admin/sales-memos`.

### 2026-12-10 — uncommitted — Global floating `AdminToast` popup (`CartToast` top-layer pattern) (`feat/catalog-admin-cms-pdf`)

- **Summary**: Replaced the flat inline top `.a-notice` banner in `Workspace` with a top-layer (`popover="manual"`) floating toast popup modeled after `CartToast`, so saving or performing actions anywhere in the Admin Workspace pops a crisp floating card with animated badge, status heading, close control, and hover-pausable progress bar.
- **Changes**:
  - `components/admin/admin-toast.tsx`, `app/admin.css`: Added `AdminToast` with `popover="manual"`, `Done` / `Saved successfully` (emerald check badge) vs `Action needed` (danger close badge) classification, Escape key dismissal, and `CartToast` keyframes/layout reuse.
  - `components/admin/workspace.tsx`: Wired monotonic toast IDs (`AdminToastItem`) into `Workspace` `setNotice` so repeated identical notifications re-trigger animations cleanly.
- **Verification**:
  - `pnpm lint` (0 errors, 6 pre-existing warnings), `pnpm exec tsc --noEmit` (0 errors), `NODE_OPTIONS="--experimental-strip-types" pnpm test` (`66/66` pass), `pnpm db:restore:check` (`7/7` pass), `pnpm build` (`52/52` routes + PDF packaging verified), and live Playwright verification on `/en/admin/sales-memos` and `/en/admin/quotation-register`.

### 2026-12-10 — uncommitted — Sales Memos parity (`Prepare Sales Memo` / `Sales Memos & Documentation`, visual catalog picker, phone search, Close PDF, save popup & reset) (`feat/catalog-admin-cms-pdf`)

- **Summary**: Applied the exact same UX, search, visual catalog picker, stability, popup/auto-reset, and clutter removal improvements to `/en/admin/sales-memos` (and commercial document modes in `LiveCommercial` + `MemoStudio`), plus searchable quotation lookup by phone number inside `OPTIONAL LINKING`.
- **Changes**:
  - `components/admin/catalog-picker.tsx`: Extracted shared `<CatalogPicker>`, `<QuoteTotalsBreakdown>`, `safePreviewRender`, `cleanTypingDecimal`, and `blurNormalizeDecimal` helpers reused by both `QuotationEditor` and `MemoStudio`.
  - `components/admin/memo-studio.tsx`: Added `Client phone` (`memoPhone`), shared `<CatalogPicker>` for products/services with thumbnails & specs, `type="button"` line controls, per-line BDT totals, `blurNormalizeDecimal` math stability (`safePreviewRender` keeps side A4 preview visible during typing), `sideTool` slot, and clean header without `DRAFT` badge clutter.
  - `components/admin/live-commercial.tsx`: Unified 2-switch workspace (`Prepare <Type>` vs `<Types> & Documentation`) for Sales Memos / Invoices / Documents as well as Quotations — including save confirmation popup (`Done — Sales Memo Saved`) + automatic form reset, `Close PDF` controls, phone/client/reference search, searchable quotation lookup by phone number inside `OPTIONAL LINKING` with one-click `Add` (plus optional CRM-customer linker, zero empty-state clutter), and zero `Status` / `Draft` / `Pending Approval` clutter.
  - `lib/server/commercial.ts`, `lib/server/phone-search.ts`, `app/api/admin/[[...path]]/route.ts`: Persisted `phone` inside `DocumentVersion.recipientSnapshot`, added `documentSearchWhere(q)` to query `DocumentVersion.recipientSnapshot` (`phone` normalized digits, `client`, `email`) + `Customer.{name,email,phone}` + `reference`, and wired `q` into `GET /api/admin/documents`.
- **Verification**:
  - `pnpm lint` (0 errors, 6 pre-existing warnings in `.claude`/`The_A_Stack`), `pnpm exec tsc --noEmit` (0 errors), `NODE_OPTIONS="--experimental-strip-types" pnpm test` (`66/66` pass), `pnpm db:restore:check` (`7/7` pass), `pnpm build` (`52/52` routes + PDF assets verified), and live Chromium Playwright tests on both `/en/admin/sales-memos` and `/en/admin/quotation-register` (`1440x900` & `375x812`, `0` console/page/API errors).

### 2026-12-10 — uncommitted — Quotation save popup/auto-reset, Close PDF, phone search, status/linking cleanup (`feat/catalog-admin-cms-pdf`)

- **Summary**: Streamlined `/en/admin/quotation-register` for fast quotation creation and phone/client lookup without `draft`/`pending`/status clutter or empty linking helper copy.
- **Changes**:
  - `lib/business/documents.ts`, `lib/business/validation.ts`, `lib/server/commercial.ts`, `components/admin/quotation-editor.tsx`: Added optional `phone` field to `QuotationDraft`, `quotationSchema`, `clientSnapshot`, PDF `Prepared for` block, and `01 / THE CLIENT` form (`quotePhone`). Removed `DRAFT` status noise from editor toolbar.
  - `lib/server/phone-search.ts`: Updated `quotationSearchWhere(q)` to also query `QuotationVersion.clientSnapshot` (`phone` normalized via `regexp_replace`, plus `client`, `attention`, `email`), fixing phone and name search for all manual and linked quotations without schema changes.
  - `components/admin/ui.tsx`: Added optional `onClose` callback to `DocumentPreview` to render a `Close PDF` action button beside `Print / Save PDF`.
  - `components/admin/live-commercial.tsx`, `app/admin.css`:
    - Saving a quotation in `Prepare Quotation` now opens the `Done — Quotation Saved` modal (`Create New Quotation` / `View PDF in Documentation`) and immediately resets the form to a blank draft.
    - Removed status dropdown (`quotationStatusFilter`), `Status` table column, and `Draft / Pending Approval / Approved / Issued / Sent` stepper/pills from quotation views in `Quotations & Documentation`, toggling row actions between `Open` / `Close PDF` and providing explicit `Close PDF` controls.
    - Removed empty-state and portal-access helper text from `OPTIONAL LINKING` and hid the linker card when no requests/CRM customers exist; populated client `phone` when linking CRM customers or requests.
  - `scripts/phase-a.test.mjs`: Added unit test verifying `phone` validation in `quotationSchema` and `renderQuotation` output.
- **Verification**:
  - `pnpm lint` (0 errors, 6 pre-existing warnings in `.claude`/`The_A_Stack`), `pnpm exec tsc --noEmit` (0 errors), `NODE_OPTIONS="--experimental-strip-types" pnpm test` (`66/66` pass), `pnpm db:restore:check` (`7/7` pass), `pnpm build` (52/52 routes + PDF packaging verified), and live headless Chromium Playwright verification (`1440x900` & `375x812`, `0` console/page/API errors).

### 2026-12-10 — uncommitted — Two-switch Quotation workspace (`Prepare Quotation` vs `Quotations & Documentation`), catalog picker, validation & mobile polish (`feat/catalog-admin-cms-pdf`)

- **Summary**: Split `/en/admin/quotation-register` (`LiveCommercial`) into two dedicated switchable sections (`Prepare Quotation` and `Quotations & Documentation`) and fixed `QuotationEditor`, `formatAdminError`, and `app/admin.css` across desktop and `375px` mobile (light & dark themes).
- **Changes**:
  - `components/admin/live-commercial.tsx`: Added top 2-mode switcher (`.a-mode-switcher`):
    - **Prepare Quotation**: Clean client builder (`Prepared for` + live side A4 preview + compact `OPTIONAL LINKING` card placed in the right side column above the PDF preview), pre-filling `Customer` organization/attention/email (`CustomerOption`), safe clearing/unlinking, loading live products (`products?page=1`) and services (`services?page=1`) into `QuotationEditor`, pre-save validation, and fallback line item when linking a `CustomerRequest` with 0 items.
    - **Quotations & Documentation**: Serial-numbered register (`#`, Reference, Client/Contact, Total BDT, Valid until, Status, Open) with search + status filter + pagination; clicking `Open` immediately renders/loads the PDF alongside a separate `Quotation Lifecycle` / `Record delivery` / `Customer portal access` / `Edit in Prepare Quotation` section (`.a-doc-split`).
  - `components/admin/quotation-editor.tsx`: Upgraded `02 / THE SOLUTION` with an intuitive Visual Catalog Browser (product thumbnail/icon fallback, category, brand, SKU, availability pill, description, BDT unit price, `All`/`Products`/`Services` filter, search, and `Add to quote` / `Add again (×N)` buttons, open by default on empty drafts); fixed the side PDF disappearing when clearing or typing invalid numbers in Discount/Tax/Charges/Quantity/Unit price by rendering a preview-safe draft with an inline warning banner above `<DocumentPreview>`, normalizing numeric inputs `onBlur`, displaying `max <subtotal>` on Discount, and explicitly displaying the taxable base (`Tax (X% on BDT <subtotal - discount>)`); wired `type="button"` and `reference · revision · status` toolbar state.
  - `lib/admin/format-error.ts`: Added user-friendly mappings for quotation/commercial/portal/archive error codes.
  - `app/admin.css`: Added `.a-mode-switcher`, `.a-doc-split`, `.a-doc-controls`, `.a-lifecycle-*`, `.a-line-total`, `.a-total-breakdown`, `.a-catalog-price`, `.a-row-active`, light/dark status pills, `.a-search-field` inline flex fix, mobile `.a-status-label` badge fix, and moved `.a-form-grid { grid-template-columns: 1fr; }` to `@media (max-width: 639px)`.

### 2026-12-09 — Top-Layer Cart Toast/Fly Popups & Admin Product/Page CMS Alignment (`feat/catalog-admin-cms-pdf`)

- **Summary**: Promoted `CartToast` and the flying add-to-cart orb (`flyToCart`) onto the HTML Top Layer (`popover="manual"` + `showPopover()`) so add-to-cart popups always render cleanly above open `ProductQuickView` `<dialog>` modals without UA `inset: auto` overlap; completed Admin Panel product workflows across `Products`, `Collections`, `Private Pricing`, `Categories`, and `Website Content` CMS.
- **Changes**:
  - `components/site/cart-toast.tsx`, `lib/cart-fly.ts`, `app/design-tokens.css`, `components/site/product-actions.tsx`: Added `popover="manual"` Top Layer promotion for `.cart-toast-region` and `.cart-fly-orb`, restored `<span className="cart-add-label">` for `aiaLabelIn` button animation, and removed empty-popover visibility override.
  - `components/admin/connected-workspace.tsx`, `components/admin/live-catalog.tsx`: Added `products`, `cart`, and `request` pages to `PageEditors` (`Website Content` / `SEO` / `Translations`) with editable copy defaults (`productsPerPage`, `catalogIntro`, `searchPlaceholder`, `cartNote`); passed `section` context (`products`, `collections`, `private-pricing`) to `LiveCatalog`; added collection filter, collection badges, live `/en/products?product=...` preview links, one-click `Save & Publish` in Product Edit modal, optional Bengali (`bn`) translation fields on products/categories, and one-click `Publish`/`Unpublish` action on `LiveCategories` rows.

### 2026-12-10 — Contact Us segment (`feat/contact-us`)

- **Storefront `/contact`** (`components/site/{contact-inquiry-form,contact-details,public-page,floating-tools,footer,request-flow}.tsx`, `components/ui/icon.tsx`, `app/business.css`, `lib/storefront-content.ts`, `lib/business/contact-inquiry.ts`): Added a live bilingual direct inquiry form (`POST /api/requests`, `kind: "ENQUIRY"`) with field validation, reply-channel pills (`phone`, `whatsapp`, `email`), honeypot protection, consent guard, idempotent submit handling, and reference confirmation. Upgraded clickable Phone (`tel:`), WhatsApp (`wa.me`), and Email (`mailto:`) cards, embedded Google Maps iframe (`iframe.contact-map-frame`), and directions link, while syncing `FloatingTools` and `RequestFlow` with `storefrontOffice`.
- **Admin Inbox & Contact Editor** (`components/admin/{live-requests,homepage-editor}.tsx`, `app/api/admin/[[...path]]/route.ts`, `lib/business/modules.ts`, `app/administration.css`): Renamed the inbox module to `Messages & Requests`, added `ENQUIRY` (`Contact Messages`) and `QUOTATION` filters on `GET /api/admin/requests` (readable by both Admin and Staff), added parsed topic/message cards with clickable `tel:` / `WhatsApp` / `mailto:` reply chips, and added a Google Maps URL coordinate extractor plus live embedded map preview in `Website & CMS → Contact Info`.
- **Verification**: ESLint, `tsc --noEmit`, 71/71 unit tests (including `scripts/contact-us.test.mjs`), and `pnpm build` (with PDF packaging) passed. Live Chromium verification covered `/en/contact` (desktop & `390px` mobile, zero overflow/errors), empty validation, live `ENQUIRY` submission (`201` returning `REQ-2026-B155647F304D`), `/en/admin/requests` `Contact Messages` filtering and status update (`200`), and `/en/admin/contact` Google Maps link coordinate extraction and live iframe preview.

### 2026-12-10 — Admin-managed Info pages (`feat/admin-managed-info-pages`)

- **Storefront** (`app/[lang]/(public)`, `proxy.ts`, `components/site/info-*`, `header.tsx`): The Info dropdown and landing page link to About Us, Our Team, Certificate, Terms & Conditions, Privacy Policy, and Return Policy in English and Bengali. Standalone legacy URLs return permanent redirects, including the original footer's policy links. Published labels feed the header and related-page links.
- **Responsive Info design** (`components/site/{header,floating-tools,info-*}`, `storefront.css`): Company and policy links appear in two desktop columns and stack on mobile. Policy pages provide section navigation and a reading column. Portrait and certificate displays use separate image treatments. The floating contact control avoids Info links and policy copy.
- **Footer catalog strip** (`components/site/footer.tsx`): The original category icons also render from the built-in catalog when business mode is disabled. Business mode continues to use published categories.
- **CMS** (`components/admin/info-editor.tsx`, `lib/info-*`, `lib/business/validation.ts`, `lib/server/{published,security}.ts`): Website & CMS → Info Pages manages bilingual page copy, navigation labels, directory summaries, section order, portraits and credential images, and SEO. Existing permissions, revision checks, audit events, media validation, and publication caching apply. Unpublishing restores the built-in public copy and retains the saved draft. The existing CMS stores all changes without a schema migration.
- **Verification**: Node 24 lint, TypeScript, 68 tests, and the production build with PDF font packaging passed. Chromium against a disposable PostgreSQL database covered Admin draft and publication, Staff access denial, image upload, and production cache invalidation. The final design sweep covered all seven Info routes at 320, 390, 768, 1024, and 1440px in English light and Bengali dark, including keyboard dismissal and policy jump links. New team profiles and certificates require approved company content.

### 2026-12-10 — Customer portal, homepage CMS, and storefront media

- **Customer account** (`app/[lang]/account`, `components/auth/customer-account.tsx`): Empty and populated accounts share the portal navigation, identity summary, quotation counters, and sign-out control. The empty state links to quotation requests and the catalog. Sign-out uses the shared confirmation dialog. Existing account routing and quotation access grants still apply.
- **Storefront** (`components/site/{footer,hero,home-content,storefront.css}`, `lib/business/youtube.ts`): Footer category links show icons with accessible names and tooltips. The hero uses a full-bleed, muted, looping YouTube privacy-enhanced embed behind a dark scrim. The configured image stays visible during startup and returns after playback failure or when playback is stopped.
- **Homepage CMS** (`components/admin/homepage-editor.tsx`, `lib/server/{cms,published}.ts`): The visual section editor manages hero and footer settings within the existing Save Draft, Preview, and Publish workflow. Published counts and direct links point to Products, Services, Projects, Reviews, Contact Info, and Company Settings.
- **Admin images** (`components/admin/media-attachment.tsx`, `app/api/media/route.ts`, `lib/server/{image-upload,media-validation}.ts`): Image fields use file uploads or Media Library attachments with previews, replacement, and removal. Saves accept managed image references and reject arbitrary external image URLs. The Hero YouTube field still accepts supported YouTube links.
- **Authentication and workspace** (`lib/server/auth.ts`, `app/[lang]/admin`, `lib/server/dashboard.ts`): Google sign-in requests the account chooser. A themed workspace skeleton and retry boundary cover loading and failures. The server preloads initial dashboard metrics using concurrent, field-limited queries.
- **Release audit**: Browser-facing upload and account mutations use origin checks and strict input validation. The environment template is now `environment.example`, and local `.env*` and onboarding artifacts are excluded from Git. The hero video setting uses existing CMS storage and requires no Prisma migration.
- **Verification**: Prisma generation, TypeScript, lint, 67 suite tests, five Admin Profile & Security tests, the read-only database check, seven restore safety tests, and the production build passed. The dependency audit reported no known vulnerabilities. A disposable PostgreSQL instance verified checks for all four roles, quotation issuance and recipient access, sign-out confirmation, sanitized local media upload, Media Library selection, and draft and published homepage behavior. The storefront navigation suite passed at 320, 375, 1024, and 1440 pixels with simulated YouTube playback. The Google authorization URL included the account chooser prompt. Live Google exchange, live YouTube playback, and R2 uploads were outside this verification.

### 2026-12-09 — Accept generated PDF font URL variants (uncommitted)

- **Summary**: CI reproduced a generated font URL that the PDF asset packager did not recognize. Packaging and PDF rendering now use compatible font-face and URL parsing for quoted/whitespace variants, file-backed WOFF2 URLs with arbitrary path prefixes and URL suffixes, and embedded base64 WOFF2 data URLs with optional MIME parameters; file-backed fonts must exist in `.next/static/media`.
- **Changes**: `scripts/package-pdf-assets.mjs`, `lib/server/pdf-archive.ts`.
- **Verification**: CI diagnostics show 65/65 tests, lint, TypeScript, and `next build` passed before the packaging assertion failed. Local `pnpm build` could not reach Google Fonts in this environment, so post-repair production-build verification remains for hosted CI.

### 2026-12-09 — Admin Profile & Security self-service, MFA setup UI fixes & deployment hygiene (uncommitted)

- **Summary**:
  1. Added an Admin-only **Profile & Security** self-service section (`SUPER_ADMIN` and `ADMIN` only; `STAFF` and `CUSTOMER` rejected with HTTP 403 and hidden in UI) inside Business Settings (`/[lang]/admin/settings?tab=account`) and the Admin account menu: `displayName` editing (`phone` and `email` strictly read-only/immutable; `PATCH /api/admin/profile` rejects `phone` with `403 PHONE_IMMUTABLE`), MFA-verified password change (revoking other active sessions), and MFA-verified TOTP rotation (QR + manual key + recovery codes, new-code confirmation, non-destructive cancel).
  2. Fixed `/[lang]/security/mfa-setup` to hide the Step 1 password card once the QR/setup payload is generated and updated recovery-code / setup-key grids to wrap cleanly (`1fr` on mobile, `2` columns at `>=640px`, `overflow-wrap: anywhere; word-break: break-all`).
  3. Hardened deployment hygiene: extended `private, no-store` + `noindex, nofollow, noarchive` headers in `next.config.ts` to `/[lang]/security/:path*`, synchronized `.claude/` across `.gitignore`/`.dockerignore`/`.vercelignore`, documented fail-closed `POSTGRES_PASSWORD` syntax in `docker-compose.yml`, completed the zero-secret `.env.example` template and `README.md` Vercel/Supabase checklist, and purged deactivated diagnostic test row `mfa-diag-temp@example.invalid` in a single transaction with `audit_append_only` verified active (`tgenabled = "O"`).
- **Changes**: `lib/business/access.ts`, `lib/business/admin-profile.ts`, `lib/business/administration-activity.ts`, `app/api/admin/profile/route.ts`, `app/api/admin/profile/password/route.ts`, `app/api/security/rotate-mfa/route.ts`, `components/admin/admin-profile-security.tsx`, `components/admin/administration-settings.tsx`, `components/admin/workspace.tsx`, `components/auth/security-panel.tsx`, `app/business.css`, `app/administration.css`, `next.config.ts`, `docker-compose.yml`, `.gitignore`, `.dockerignore`, `.vercelignore`, `.env.example`, `README.md`, `scripts/admin-profile-security.test.mjs`.
- **Verified**: `tsc --noEmit`, `eslint`, 73/73 unit tests (`scripts/*.test.mjs`), `pnpm audit --prod` & `--audit-level low` (0 vulnerabilities), and production `next build` + PDF packaging. Live browser / DB click-through of Admin Profile & Security not run yet (requires active Super Admin MFA session).

### 2026-12-09 — Merge `dev` (PR #9 admin streamlining) into `feat/catalog-admin-cms-pdf`

- **Summary**: Resolved conflicts with PR #9. `components/admin/live-catalog.tsx` was rewritten on both sides: kept the v2 product section (2-layer categories, price visibility, availability, specs) and ported PR #9's behaviour into it: confirmation dialogs for publish/unpublish/archive (`useConfirm`), `validateSlugField`/`formatAdminError` messages, `noValidate` forms (the HTML slug `pattern` is gone, so the earlier regex bug is moot), status labels and business-friendly field labels. `components/admin/live-commercial.tsx` takes PR #9's markup plus the quotation phone search box and "Customer / phone" column. Changelog entries from both sides kept.
- **Verified**: tsc, eslint (0 errors), 64 tests; in the browser the merged Products page loads data and the Unpublish confirmation dialog appears. `pnpm build` not re-run after the merge.

### 2026-12-09 — Admin Products and Categories bug fixes (`feat/catalog-admin-cms-pdf`)

- **Summary**: Walked the admin Products and Categories screens against a local database (create, edit, publish, price toggle, public catalog check) and fixed what broke or confused.
- **Fixes** (`components/admin/live-catalog.tsx`): (1) the slug `pattern` was an invalid regex under the browser's `v` flag (`[a-z0-9-]` → `[a-z0-9\-]`), which logged a console error and disabled slug validation on both forms; (2) URL slug now auto-fills from the name for new products and categories until the admin edits it; (3) "Add category" opens its form below the 60-row table, so the click looked dead: it now scrolls to the form and focuses the name; (4) sub-category "↳" no longer sits on its own line (rows were doubly tall); (5) the button on already-published products reads "Publish changes" instead of "Publish draft".
- **Verified**: tsc and eslint clean; in the browser: product create/edit/publish, price toggle (public catalog shows "BDT 1,500"), category create with auto slug, console free of the pattern error. Not changed: the register tables still scroll sideways on narrow screens.
- **Local data**: a test product "Test Linear Pendant 1200" (published) and a draft category "Garden & Patio Lights" exist only in the local test database.

### 2026-12-09 — Admin phone search for requests and quotations (`feat/catalog-admin-cms-pdf`)

- **Summary**: Guests already submit quotation requests without login (`/api/requests` needs only same-origin; name + phone required, email optional; stored as `GuestIdentity`). Admin could not find them by phone. The Customer requests search and the new Quotations register search now match phone numbers in any typed format (`+880 1711-000000`, `01711000000`, `1711`) for guests and registered customers, plus name, reference/quotation number and email. The Quotations register also shows a "Customer / phone" column.
- **Changes**: `lib/business/phone.ts` (pure normaliser), `lib/server/phone-search.ts` (digits-only parameterised SQL over `GuestIdentity`/`Customer`, builds the Prisma filters), admin route `requests` and `quotations` GET, `components/admin/live-commercial.tsx`, test in `scripts/phase-a.test.mjs`. No schema change.
- **Verified**: tsc, eslint, tests; request page confirmed open to guests. Not run against the database or clicked through in the admin (needs login/MFA); the raw SQL is unexecuted. Not re-run: `pnpm build`.

### 2026-12-09 — Admin-controlled quotation presentation (`feat/catalog-admin-cms-pdf`)

- **Summary**: Closed the hard-coded gaps in the quotation PDF. Administration → Document defaults now also holds: company website, default "Prepared by" desk, quotation tag (default "Official Estimate") and the note under the totals. Issued quotations previously omitted "Prepared by" because no issuer was passed; it now falls back to the admin default.
- **Changes**: `lib/server/document-settings.ts` (new optional fields with defaults; stored inside the existing `quotationTerms` JSON, **no schema migration**), `lib/server/commercial.ts` (copies them into the immutable company snapshot), `lib/business/company-settings.ts` (optional `quote` on `CompanySnapshot`; older snapshots still render), `lib/business/documents.ts`, `components/admin/live-document-settings.tsx`, test in `scripts/phase-a.test.mjs`.
- **Verified**: tsc, eslint, 56 tests, `pnpm build`. Admin screen itself not clicked through (needs login + MFA step-up). Settings apply to newly issued quotations only; already-issued ones keep their snapshot.

### 2026-12-09 — Quotation PDF fits one A4 page (`feat/catalog-admin-cms-pdf`)

- **Summary**: Exported the quotation through Playwright Chromium with the app's print settings (A4, backgrounds, print media) and compared to Specification v2 page 6. Layout matched; Terms and footer spilled to a second page, so spacing in the quotation-scoped styles was tightened (row/header padding, logo height, section gaps). A 4-line quotation with two terms columns now fits one page.
- **Changes**: `lib/business/documents.ts` (`.quote-doc` CSS only). Sample export kept at `.claude/quotation-sample.pdf` (untracked).
- **Not covered**: exported from sample HTML, not through the admin UI; quotations with many lines paginate normally.

### 2026-12-09 — WhatsApp/Email buttons redesigned (`feat/catalog-admin-cms-pdf`)

- **Summary**: The stacked solid green/black bars were heavy. Now one compact row: WhatsApp (filled green, official logo glyph) and Email (outlined, fills on hover), 44px tall. `Icon` `whatsapp` is now the recognisable filled logo everywhere it is used.
- **Changes**: `app/design-tokens.css`, `components/ui/icon.tsx`. Seen in browser on `/en/products` (light, desktop); dark theme, Bengali and mobile not yet viewed.

### 2026-12-09 — Add-to-cart confirmation popup (`feat/catalog-admin-cms-pdf`)

- **Summary**: Replaced the inline "Added to your consultation cart / View cart →" text under the buttons with a global popup card (top-right; bottom sheet on mobile): product thumbnail, name and quantity, green check badge, **View cart** and **Continue browsing** buttons, close button, Escape to dismiss, and a countdown bar that pauses on hover/focus and dismisses at the end. It appears after the fly-to-cart orb lands; reduced-motion shows it immediately without animation. Bengali copy included.
- **Changes**: new `components/site/cart-toast.tsx` (mounted in `FloatingTools`), `announceCartAdded` event in `lib/cart-fly.ts`, `components/site/product-actions.tsx` (inline feedback removed; button now also renders the sweep label and spark burst), `app/design-tokens.css`.
- **Verified**: tsc/eslint clean; popup seen in the browser on `/en/products` (light theme, desktop). Dark theme, Bengali and mobile not yet viewed.

### 2026-12-09 — Local dev fix: Prisma debian engine; card link spacing (`feat/catalog-admin-cms-pdf`)

- **Summary**: Local DB-backed pages failed because the generated Prisma client only had the `rhel-openssl-3.0.x` engine while the preview runtime needs `debian-openssl-3.0.x`. Fixed locally with `PRISMA_CLI_BINARY_TARGETS=rhel-openssl-3.0.x,debian-openssl-3.0.x pnpm exec prisma generate` (no schema change). Note: plain `pnpm build`/`prisma generate` regenerates the native engine only; re-run with that variable for this preview. Also spaced "Manufacturer reference" from "Quick View" on product cards.
- **Verified**: `/en/products` Add to Cart animation + WhatsApp/Email buttons and `/en/cart` (no price) in the browser; `pnpm build` passes.

### 2026-12-09 — Hide prices throughout the customer quotation flow (`feat/catalog-admin-cms-pdf`)

- **Summary**: The quotation cart (`/en/cart`) no longer renders `publicPrice` even when the admin public-price toggle is on; every line shows "Pricing provided via official quotation". `/en/request` already had no price rendering. Catalog cards and Quick View still follow the admin toggle.
- **Changes**: `components/site/cart-page.tsx` (removed `formatPublicPrice` branch and import).

### 2026-12-09 — Quotation PDF rebuilt to the Specification v2 Attachment A reference (`feat/catalog-admin-cms-pdf`)

- **Summary**: `renderQuotation` now follows the quotation reference on page 6 of the Team Oxygen specification PDF: two-tone green/brass top bar, large logo with company block and website, brass rule, "Commercial proposal / Quotation" title with an "OFFICIAL ESTIMATE" tag (issued) or DRAFT/DEMO, "Prepared for" block beside Quotation no. / Issue date / Valid until / Prepared by, a "Project / Site" bar, dark-green item table with zebra rows and "Amount (BDT)", faint diagonal logo watermark, "Amount in words" with the Sales Memo note beside the totals, and two-column bulleted Terms & Conditions / Payment Terms.
- **Changes**: `lib/business/documents.ts` (quotation-scoped `.quote-doc` styles via a `quote` flag on `frame`, new `amountInWords`, bulleted terms, `summaryBlock`); `scripts/phase-a.test.mjs` (amount-in-words test). Memo, receipt, challan, letter and credit-note layouts are unchanged apart from the shared "Amount (BDT)" column heading and widths.
- **Notes**: website line is derived from the company email domain (snapshot has no website field); amount in words is English-only and uses thousands grouping to match `money()`; Bengali quotations show the note without words. Verified in the browser from rendered HTML only; the Chromium PDF export was not run locally.

### 2026-12-09 — Add to Cart fly-to-cart animation + prominent WhatsApp/Email buttons (`feat/catalog-admin-cms-pdf`)

- **Summary**: Upgraded Antigravity's basic "Added to Cart" state. Click now sweeps the button green, draws the check, bursts sparks, flies the product thumbnail in an arc to the header cart (which bumps and rings), and respects `prefers-reduced-motion`. Email/WhatsApp became solid 48px buttons (WhatsApp green, Email obsidian + brass icon) under an "Ask us directly" divider.
- **Changes**: new `lib/cart-fly.ts` (`flyToCart`, WAAPI, no deps); `components/site/product-actions.tsx`, `components/site/header.tsx` (`data-cart-target`), `app/design-tokens.css`.
- **Verification**: tsc + eslint clean. Visuals checked in a static harness only (DB unreachable locally); NOT VISUALLY VERIFIED on the real catalog, dark theme, or Bengali.

### 2026-12-09 — Remote Supabase pooler taxonomy timeout fix & verified product upload (`feat/catalog-admin-cms-pdf`)

- **Summary**: Added `{ maxWait: 10000, timeout: 30000 }` to the interactive transaction in `prisma/seed-catalog-taxonomy.ts` so remote Supabase pooler connections do not hit Prisma's default 5s P2028 timeout when seeding all 52 two-layer categories. With owner approval, deployed the 2 pending migrations (`20261209000000_phone_auth_protected_root`, `20261209010000_administration_step_up`), seeded the 2-layer categories, and uploaded all 10 verified Dahua & Hikvision cameras (`contentKind: "verified-product"`, no fabricated prices).
- **Changes**:
  - `prisma/seed-catalog-taxonomy.ts`: Raised CLI `$transaction` timeout to `30000ms` (`maxWait: 10000`).
  - `components/site/product-card.tsx`, `components/site/catalog.tsx`: Guarded `ProductQuickView` unmount/Activity `node.close()` cleanup and `Catalog.update()` `replaceState` so navigating via `Request Quotation` inside Quick View preserves `?product=<slug>` on `/en/request`.
  - `app/design-tokens.css`, `components/ui/icon.tsx`, `components/site/{category-filter,catalog,product-actions,public-page,request-flow,cart-page}.tsx`: Aligned Catalog, Cart, and Request pages strictly to `design.md` (`--sf-*` / `--ui-*`, Cormorant + Geist, `8px`/`14px` radii, 44px targets), switched product model names on cards/Quick View/detail/Cart to upright `Geist` (`--sf-sans` `600`), added tactile `Added to Cart` animation + `View cart` link + prominent `Email AIA` & `WhatsApp` icon action pills, fixed WCAG contrast on `.card-brand`/`.filter-reset-link`, redesigned Category sidebar tree, modernized Search & Filter toolbar, added URL-synced pagination (default 6/page, Admin-customizable), rebuilt `/en/cart`, and fixed `/en/request` `<legend>` overflow, ungrouped follow-up/consent alignment, and Tab order.

### 2026-12-09 — Product catalog, 2-layer categories, public price toggle, and admin customization (`feat/catalog-admin-cms-pdf`)

- **Summary**: Implemented the v2 Product Section across public catalog, Quick View, Quotation handoff, and Admin Product/Category CMS without any Prisma schema migration.
- **Changes**:
  - `lib/business/policy.ts`, `lib/business/validation.ts`, `lib/public-content.ts`, `lib/public-snapshot.ts`: Added `availabilityStatus` (`in-stock` / `pre-order`), `priceVisibility` (`inherit` / `show` / `hide`), `resolvePublicPriceVisibility`, `formatPublicPrice`, `readShowPublicPrice`, `categoryHierarchyError`, and `priceVisibilitySettingsInput` (`.strict()`, required `expected` boolean).
  - `lib/catalog-taxonomy.ts`: Updated `publishedCatalogDomains` to render canonical and admin-created 2-layer categories dynamically (excluding `"spaces"` and removing the legacy `audio-digital` grouping).
  - `lib/server/catalog.ts`, `lib/server/published.ts`, `app/api/admin/[[...path]]/route.ts`: Enforced strict 2-layer category limits (`CATEGORY_MAX_TWO_LAYERS`, `CATEGORY_HAS_CHILDREN`, `PUBLISH_PARENT_CATEGORY_FIRST`), added `POST /api/admin/products/price-visibility` (`products.publish` + `pricing.update`, optimistic `expected` check, `product.price_visibility.update` audit, `public-cms` cache invalidation), and serialized `publicPrice` in `publishedSite()` strictly when `resolvePublicPriceVisibility` evaluates to true (omitting `publicPrice` when OFF and never exposing `Inventory.quantity`).
  - `components/site/{catalog,product-card,product-actions,home-content}.tsx`, `app/business.css`: Added `In Stock` / `Pre Order` badges and URL-synced `availability` filter, conditional price rendering (hidden by default when OFF), direct `Request Quotation` handoff (`/en/request?entry=product&type=quotation...`), and dynamic category icon fallback.
  - `components/admin/live-catalog.tsx`, `app/admin.css`: Added global `View Price: ON/OFF` switch, per-product `availabilityStatus`, `priceVisibility`, brand, camera type, manufacturer URL, content kind, illustration, collections, and dynamic technical specifications editor, plus strict 2-layer category ordering and parent guard.
  - `scripts/phase-b.test.mjs`: Added unit coverage for `resolvePublicPriceVisibility`, `readShowPublicPrice`, `formatPublicPrice`, `categoryHierarchyError`, `priceVisibilitySettingsInput`, `productPublicSchema`, and `publishedCatalogDomains`.
- **Verification**: `pnpm lint` (0 errors), `pnpm exec tsc --noEmit` (0 errors), 61/61 Node `--experimental-strip-types` unit tests, `pnpm build` (52 static/partial routes + PDF packaging), `scripts/verify-header-navigation.mjs` (`320`, `375`, `1024`, `1440`), and headless Chrome checks on `/en/products`, `/en/cart`, `/en/request`, and `/en/admin-preview/products` (`1440x900` & `375x812`, light & dark) passed. Live DB multi-role API verification remains unrun locally because `.env.local` / PostgreSQL is not configured in this workspace.

### 2026-12-09 — Admin workspace streamlining, Overview lead actions, business copy & confirmations

- **Sidebar streamlining**: Reorganized `lib/business/modules.ts` and `components/admin/workspace.tsx` into 6 non-duplicate groups (Overview, Sales & Billing, Catalog & Services, Website & CMS, Careers, Reports & Admin) while preserving every existing route path, API endpoint, and RBAC permission via `sidebarHidden: true`.
- **Overview Dashboard upgrades**: Added permission-aware Quick Actions (**New Quotation**, **Update Quotations**, **Create Sales Memo**) and a live **Quotation Requests** widget in `components/admin/dashboard.tsx` and `components/admin/connected-workspace.tsx`, with query-based deep linking (`?q=` and `?request=`) into `components/admin/live-requests.tsx` and `components/admin/live-commercial.tsx`.
- **Business-friendly copy, errors & confirmations**: Added `lib/admin/format-error.ts` (`formatAdminError`, `AdminApiError`, `validateSlugField`) wired into `components/admin/live-api.ts` and `components/admin/administration-confirmation.tsx`, plus a reusable accessible modal (`components/admin/confirm-dialog.tsx`) styled with `design.md` tokens in `app/admin.css` for sign-out, user role/status changes, publish/unpublish/archive, and commercial/return/email actions.
- **Static build guard**: Guarded `services/<slug>` and `projects/<slug>` resolution in `app/[lang]/(public)/[[...slug]]/page.tsx` and `components/site/public-page.tsx` so production builds succeed cleanly against an empty local PostgreSQL catalog.
- **Verification**: `npx tsc --noEmit`, `npm run lint`, all 7 unit test suites (57/57), and `npm run build` (52/52 static pages + PDF asset packaging) passed.

### 2026-12-09 — Core access and English storefront release pass

- The English storefront uses one sticky header and footer across public routes. Search has one icon trigger on desktop and mobile, retains URL filters, and dismisses on Escape or navigation. Legacy Bengali page URLs redirect to English.
- Phone-first sign-in, protected Super Admin, four role tiers, and fresh TOTP on protected Administration and administrator password changes are covered by two December migrations. The portable Argon2id fallback preserves stored password hashes.
- The category-only seed creates missing records without inserting catalog items. Legal routes, dark mode, and the shared design tokens are documented in the README and design guide.
- Dependency maintenance updates Prisma and Zod, locks patched transitive versions, and declares the portable Argon2id implementation directly.
- Verification includes a headless route-transition check at 320, 375, 1024, and 1440 pixels, a disposable PostgreSQL migration and seed check, and a Node 22 HTTP smoke test for all four roles, Super Admin protection, TOTP rollback and replay rejection, and administrator password changes.

### 2026-12-09 — Compact English design guide and local reference exclusions

- **Changes**: Simplified `design.md` into shared color tokens, typography and component tables, retaining all 30 colors and removing source/extraction commentary. Added `/colours.pdf` to `.gitignore` and `.dockerignore`; `.vercelignore` already excludes it. Application behavior is unchanged.
- **Verification**: Lint, TypeScript, all 49 Node 24 tests, Markdown table/token checks, palette preservation and Git ignore checks passed. No application source or build settings changed.

### 2026-12-08 — uncommitted — Review admin workspace polish before commit

- **Summary**: Reviewed the uncommitted admin workspace UI changes documented below, including responsive tables, form controls, navigation, connected modules, and their callers. Corrected account-panel keyboard dismissal so Escape restores focus to its trigger; the nonmodal panel now uses group semantics.
- **Changes**: `components/admin/workspace.tsx` (account trigger ref, Escape focus restoration, panel semantics); `docs/dev-changelog.md` (this review entry). The remaining 2026-12-06 changes are described in the entry below.
- **Verification**: `pnpm lint`, `pnpm exec tsc --noEmit`, all 49 Node 24 unit tests, `git diff --check`, and `pnpm build` passed. Local Chrome checked the development admin preview at 375px: account Escape restores focus, mobile search and close work, the dashboard table has no unlabeled cells, and the page has no horizontal overflow or runtime errors. Authenticated connected-module workflows were not exercised during this review.

### 2026-12-06 — Admin workspace UI, responsive table, accessibility, and polish fixes

- **Summary**: Fixed layout, spacing, responsive table, chart axis, form accessibility, label, and mobile drawer issues across `/[lang]/admin/` using `modern-web-guidance`, `impeccable`, `impeccable-design-polish`, and `web-design-guidelines`.
- **Changes**:
  - `app/admin.css`: Added `.a-live-content` vertical flex rhythm (`22px` desktop / `18px` mobile), `.a-panel-pad`, `.a-panel-body`, `.a-panel[role="status"|"alert"]`, `.a-activity-list`, `.a-table-responsive` stacked mobile card rules (`<= 639px`) + `.a-table-wrap` horizontal scroll shadows, mobile drawer `.a-drawer-close` & `.a-mobile-search`, `.a-main` mobile `100dvh` height so the footer pins cleanly, stacked mobile `.a-workspace-footer`, outside-aligned `.a-popover` flex spacing, legible disabled `.a-text-button` contrast, and browser surface polish (`::selection`, `accent-color`, `tabular-nums`, `text-wrap`, `overscroll-behavior`).
  - `components/admin/workspace.tsx`: Added outside-click dismissal for `.a-popover`, mobile drawer `X` close button and mobile module search input, `.a-panel-pad` on `PanelLoading`, and accurate `Connected` / `Unavailable` sidebar module `title` state for authenticated sessions.
  - `components/admin/{connected-workspace,dashboard,live-revenue}.tsx`: Added `.a-panel-pad` and semantic `.a-activity-list` formatting for audit/activity/system rows, button group `.a-register-actions` gaps, integer-step Y-axis tick scaling in `LiveRevenue` (eliminating duplicate `"1"` ticks when values are `0`), and responsive table semantics in `Dashboard`.
  - `components/admin/{live-content-fields,live-document-settings,live-commercial,live-catalog,live-customers,live-requests,live-operations,live-email-management,live-notifications,live-services,live-projects,live-editorial,live-careers,live-applications,live-tasks,live-returns,live-reports,live-access-fields,live-image-fields,live-delivery,live-media,quotation-editor,memo-studio}.tsx`: Added `name` attributes across all admin form fields (`0` DevTools `id`/`name` warnings), replaced raw camelCase schema keys with human-readable labels, balanced Company Settings 2-column grid pairing, wrapped action groups in `.a-register-actions`, and added `data-label` + `.a-table-responsive` on data tables.
- **Verification**: `pnpm lint` (0 errors), `pnpm exec tsc --noEmit` (0 errors), `pnpm db:restore:check` (7/7 pass), `impeccable detect --json --changed` (0 findings), `pnpm build` verified, and live Chrome verification across `/en/admin/*` at `1440x900` & `375x812` in light and dark themes passed.

### 2026-12-05 — History rewrite and RLS migration applied

- **History rewrite**: `.onboarding/` and `.media/` were purged from all branches with `git-filter-repo` and force-pushed (`dev`, `main`, `staging/vercel-preview`). All commit hashes changed; the hardening pass is now `e527275` (formerly `fdf6398`), phases 1–8 are `a4fc741`, `020d54a`, `1019184`, `3ea18c2`. Existing clones must re-clone or hard-reset. `frontend/public-contact-update` was not pushed.
- **Database**: `20261205000000_rls_and_revoke_hardening` applied with `prisma migrate deploy`; `prisma migrate status` reports up to date.
- **Open operator item**: Rotate any credentials/onboarding links that were in the purged files; GitHub may still cache old objects.

### 2026-12-05 — Security, database, bundle, and test hardening pass

- **Summary**: Completed all remaining code-level security hardening, additive RLS/REVOKE migration, admin bundle splitting, API abort handling, and unit test coverage across server, auth, Prisma, and frontend admin modules.
- **Key changes**:
  - **Shared IP, rate-limit & transaction hardening**: Added `trustedClientIp` (validating rightmost IP via `node:net` `isIP`) and `enforceRateLimit` in `lib/server/security.ts`; wired them into `lib/server/inquiries.ts` (also moved staff recipient query outside `serializable`), `lib/server/career-applications.ts`, `app/api/security/reauth/route.ts`, `app/api/onboarding/route.ts`, and `app/api/admin/archive/[resource]/[version]/route.ts` (re-checking `generatedDocument` inside the final `serializable` tx).
  - **Auth, MFA, privacy & validation**: Checked `disabledAt` in `app/api/security/reauth/route.ts` and `lib/server/sensitive-session.ts`; handled `MFA_REQUIRED` redirect to `/${lang}/security` in `app/[lang]/account/page.tsx`; added `containsPrivateIdentity` HTML-entity decoding in `lib/server/identity-privacy.ts` for `lib/server/portal.ts` and PDF archival; added `page.setDefaultTimeout(15000)` in `lib/server/pdf-archive.ts`; validated `whsec_` length and non-empty provider IDs in `lib/business/email-provider.ts`; enforced `>= 8` digits on `inquiryInput.phone` in `lib/business/validation.ts`; excluded archived assets (`archivedAt: null`) in `lib/server/media-validation.ts`; added `time = Date.now()` parameter to `verifyAuthenticator` in `lib/business/totp.ts`.
  - **Headers, ignore rules & additive DB migration**: Emitted `Strict-Transport-Security` for all non-preview `NODE_ENV=production` builds in `next.config.ts`; added recursive local-artifact exclusions in `.dockerignore` and `.vercelignore`; added `prisma/migrations/20261205000000_rls_and_revoke_hardening/migration.sql` (enables RLS on `DatabaseHealthCheck` and revokes `PUBLIC`/`anon`/`authenticated` privileges on internal/workflow tables and `aia_next_number`).
  - **Frontend & tests**: Added `AbortController` cancellation in `components/admin/live-api.ts`; lazy-loaded heavy admin modules via `next/dynamic` in `components/admin/workspace.tsx` and `components/admin/connected-workspace.tsx`; added `processEmailJob` and `reconcileDelivery` unit tests in `scripts/completion.test.mjs`.
- **Verification**: `pnpm lint` (0 errors), `pnpm exec tsc --noEmit` (0 errors), `pnpm db:restore:check` (7/7 pass), all 7 `scripts/*.test.mjs` suites via Node TS loader (49/49 pass), `prisma validate` (valid), `pnpm build` (70 routes + PDF asset packaging verified). Remaining operator actions outside repo: applying the additive migration to the live database and cleaning historical `.onboarding`/`.media` blobs from remote Git history.

### 2026-12-05 — Browser QA Quick View dialog close fix
- **Summary**: Fixed `ProductQuickView` modal staying open on `Escape` when `window.history.replaceState` updated `?product=` without immediately re-rendering `Catalog`.
- **Changes**:
  - `components/site/catalog.tsx`: Added `quickViewSlug` state synced with `params.get("product")` / `popstate` and updated synchronously in `update("product", ...)` and `Clear`.
- **Verification**: Playwright headless Google Chrome QA across 18 routes × 5 viewports (`375px`, `390px`, `768px`, `1366px`, `1440px`) passed with 0 overflows, 0 broken images, 0 console/page/network errors; `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm db:restore:check` (7/7), and `pnpm build` (70 routes + PDF packaging) passed.

### 2026-12-05 — Phase 7 & 8 code quality audit, review fixes, and lean cleanup
- **Summary**: Completed `ponytail-audit` and `ponytail-review` across backend, frontend, and test suites; fixed correctness, reliability, N+1, idempotency, error-mapping, and dead-code issues.
- **Changes**:
  - `app/[lang]/layout.tsx`: Imported `../public-updates.css` so `.update-announcement`, `.public-contact-notice`, and `.catalog-collection-intro` styles are active.
  - `components/admin/live-operations.tsx`, `components/admin/live-commercial.tsx`, `components/admin/live-email-management.tsx`: Persisted idempotency keys across retries for payment recording, sale commit, and email composition; passed `locale={locale}` to `MemoStudio` instead of `"en"`; replaced literal `?` separators; fixed `.json().catch(() => ({}))` handling.
  - `components/admin/live-api.ts`, `components/auth/customer-account.tsx`, `components/admin/live-customers.tsx`, `components/site/career-application.tsx`: Added safe `.json().catch(() => ({}))` parsing, replaced literal `?` labels, and replaced missing `.button-primary` with `.button-gold`.
  - `lib/server/credit-notes.ts`, `lib/server/commercial.ts`, `lib/server/pdf-archive.ts`, `lib/server/identity-privacy.ts`, `lib/server/published.ts`, `lib/business/sales.ts`: Checked `rootOnly` before allocating `CN` sequence numbers; filtered `recordPayment` allocations to `POSTED` payments; wrapped `calculateQuote` errors as `422` and validated `validUntil` in `saveCommercialDraft`; cleared `fontCache` on rejection; threw `HttpError(422)` in `assertPublicIdentitySafe`; used `.safeParse()` for public pages/company settings; replaced float accumulation in `aggregateSales` with scaled `BigInt`.
  - `app/api/admin/[[...path]]/route.ts`, `app/api/admin/media/upload/route.ts`, `app/api/admin/archive/[resource]/[version]/route.ts`: Replaced N+1 `saleAdjustments` query in `GET /api/admin/sales` with a single batched `saleReturn.findMany`; mapped `ZodError` to `422` and Prisma `P2002` to `409`.
  - `scripts/phase-b.test.mjs`: Added `verifyAuthenticator` RFC 6238 window and invalid-code tests.
  - Removed 5 unreferenced dead components (`components/site/{home-sections,product-showcase,inquiry-contact}.tsx`, `components/admin/directories.tsx`, `components/ui/section-heading.tsx`).
- **Verification**: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm db:restore:check` (7/7), and `pnpm build` (70 routes + PDF packaging) passed.

### 2026-12-05 — Phase 6 security audit fixes & hardening
- **Summary**: Completed full `security-audit` across 14 coverage units (`~/security-audit-skill/aia-home-solution-bd/run-1/`) and fixed all 5 confirmed findings plus safe code-level hardening.
- **Changes**:
  - `app/api/admin/[[...path]]/route.ts`, `lib/server/commercial.ts`, `lib/server/relationships.ts`: Bound `document-settings` to `company.update`, `requests` mutations to `requests.update`, and `payments` non-receipt writes to `POST` without `id` + `payments.create`, plus defense-in-depth `hasAccess` checks inside `recordPayment` and `requestAction`.
  - `lib/server/cms.ts`, `lib/server/editorial.ts`: Removed the `kind_slug` update fallback in `saveContent` when `input.id` is omitted (`409 CONTENT_SLUG_EXISTS`), and resolved existing `REVIEW` entries by `kind_slug` in `editorialAction` before checking `content.update` vs `content.create`.
  - `app/api/auth/[...all]/route.ts`: Enforced `revokeOtherSessions: true` on `POST /api/auth/change-password`.
  - `lib/server/config.ts`: Enforced `PRODUCTION_SECURITY_NOT_VERIFIED` (HTTPS, `AIA_MFA_ENABLED`, `AIA_PRODUCTION_AUTH_VERIFIED`, `AIA_TRUSTED_IP_HEADER`) for all non-preview, non-local-loopback production runtimes (including Docker/standalone `NODE_ENV=production`).
  - `lib/server/pdf-archive.ts`, `next.config.ts`, `.vercelignore`: Closed `context?.close()` before `browser?.close()` in `pdfBytes`, emitted `Strict-Transport-Security` for standalone Docker production builds (`BUILD_STANDALONE=1`), and allowed `scripts/package-pdf-assets.mjs` in `.vercelignore`.
- **Verification**: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm db:restore:check` (7/7), `pnpm build` (70 routes + PDF packaging), and `config.ts` production-gate checks passed.

### 2026-12-05 — UI/UX, accessibility, localization, and modern web refinements (Phases 1–5)
- **Summary**: Completed Phases 1–5 (`web-design-guidelines`, `ui-design`, `impeccable-design-polish`, `impeccable`, `modern-web-guidance`) across public storefront, auth/onboarding/security/account portals, and admin workspace.
- **Changes**:
  - `app/[lang]/account/page.tsx`, `app/[lang]/security/page.tsx`, `components/auth/customer-account.tsx`: Added semantic `<main id="main-content">` Suspense fallbacks, `.security-panel`/`.security-card`/`.security-alert` styling, and bilingual (`en`/`bn`) customer portal copy.
  - `app/globals.css`, `app/business.css`, `app/public-updates.css`, `app/refinements.css`: Added `text-wrap: balance`/`pretty`, `text-underline-offset`, `overscroll-behavior: contain` on mobile drawer, `accent-color`, `:user-invalid` validation styling, monospace/tabular-nums formatting, light/dark alert/placeholder contrast fixes, and announcement wrapping.
  - `components/auth/login-panel.tsx`, `components/auth/onboarding-panel.tsx`, `components/auth/security-panel.tsx`: Added password visibility toggles with `aria-pressed`, `spellCheck={false}`, `translate="no"` on TOTP secrets/recovery codes, localized onboarding labels/placeholders, and rotation guidance.
  - `components/site/{brand-artwork,career-application,cart-page,catalog,footer,header,product-actions,product-card,project-brief,request-flow}.tsx`: Restored corrupted Bengali copy in career application, stripped BOM in footer, synced catalog search query cleanly, used `usePublished()` for cart count/details, added `closedby="any"` + rect outside-click fallback on dialogs, added `name`/`inputMode="numeric"`/`spellCheck={false}` attributes, and used `toSorted()`.
  - `components/admin/{connected-workspace,dashboard,live-returns,workspace}.tsx` & `eslint.config.mjs`: Restored Bengali label in `live-returns.tsx`, fixed live dashboard punctuation, added `name` attributes on filter/search controls, and ignored `.agents/**` and `supabase/**` in ESLint.
- **Verification**: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm db:restore:check` (7/7), and `pnpm build` (70 routes + PDF packaging) passed.

### 2026-12-05 — Project `AGENTS.md` and `dev` change tracker
- **Summary**: Expanded `AGENTS.md` with project architecture, Next.js 16.5 / Better Auth / Prisma invariants, commands, security guardrails, and pre-commit checklist while preserving Next.js managed blocks; added `docs/dev-changelog.md` as the living change log for `dev`.
- **Changes**:
  - `AGENTS.md`: Added verified repository layout, command reference, `cacheComponents: true` (`await connection()` + `<Suspense>`), `proxy.ts`, Root MFA / `sensitiveSession` rules, UI/hydration/bilingual conventions, and secret/DB safety rules above the preserved Next.js managed blocks (`rules: true`, `upgrade: true`).
  - `docs/dev-changelog.md`: Created living `dev` changelog capturing recent commits (`a66693f` through `3a97c1b`), environment caveats, and non-blocking open notes.
- **Verification**: Verified Next.js `generate-agent-files.js` checks (`hasCurrentAgentRules: true`, `hasCurrentAgentUpgrade: true`).

### 2026-12-05 — `3a97c1b` — Auth hydration, onboarding UI, and MFA form edge-case fixes
- **Summary**: Fixed pre-commit review and browser-audit findings across layout hydration, onboarding UX/validation, and MFA security workflows.
- **Changes**:
  - `app/[lang]/layout.tsx`: Added `suppressHydrationWarning` to `<body>` (matching `<html>`) to prevent React hydration errors when browser extensions inject body attributes on form routes.
  - `components/auth/onboarding-panel.tsx`: Applied `.security-panel`, `.security-card`, `.security-actions`, `.security-links`, `.notice`, and `<span>` field labels for consistent styling (`56px` `h1`, framed card, clean button/link spacing); added `name` attributes (`token`, `name`, `password`, `confirmPassword`); added client-side `name.trim().length < 2` check with localized alerts.
  - `components/auth/security-panel.tsx`: Routed Enter-submit on `setupSection` to `reauth()` when `enrolled` is `true` and guarded `enroll()` so already-enrolled accounts cannot hit `/api/auth/two-factor/enable`; hid `"Use a recovery code"` during initial enrollment (`signedIn && !enrolled`) and `rotating` because Better Auth's `verify-backup-code` does not mark `twoFactor.verified` or `user.twoFactorEnabled`; updated verification card `<h2>` to `"Verify recovery code"` in recovery mode; added `name` attributes (`password`, `savedRecoveryCodes`, `code`); mapped `/api/security/rotate-mfa` and `/api/security/reauth` error codes (`VERIFIED_MFA_SESSION_REQUIRED`, `EXISTING_FACTOR_REQUIRED`, `ROTATION_EXPIRED`, `ROTATION_SESSION_CHANGED`, `TRY_AGAIN_LATER`, `AUTHENTICATION_REQUIRED`, `AUTHENTICATION_NOT_CONFIGURED`, `AUTHENTICATOR_REQUIRED`).
- **Verification**: `eslint .`, `tsc --noEmit`, `scripts/db-restore-test.test.mjs` (7/7), `pnpm build` (70 routes + PDF asset trace verification), and live browser re-check on `/en/onboarding`, `/bn/onboarding`, and `/en/security` passed with zero console/hydration/form-attribute issues.

### 2026-12-05 — `1c554af` — Ignore local Supabase CLI and agent skill artifacts
- **Summary**: Prevented local tooling metadata from entering Git or Docker build contexts.
- **Changes**:
  - `.gitignore`: Added `skills-lock.json` alongside `supabase/` and `.agents/`.
  - `.dockerignore`: Added `.git.zip`, `supabase/`, `.agents/`, and `skills-lock.json` so `COPY . .` in `Dockerfile` excludes local Supabase CLI state (`supabase/.temp/*`), archives, and skill files.

### 2026-12-05 — `774205b` — MFA setup UX, QR rendering, error reporting, and audit status
- **Summary**: Overhauled Root/staff MFA enrollment, rotation, and verification UX plus auth failure auditing.
- **Changes**:
  - `package.json` / `pnpm-lock.yaml`: Added `qrcode` (`^1.5.4`) and `@types/qrcode` (`^1.5.6`).
  - `components/auth/security-panel.tsx`: Added inline SVG QR code rendering (`TotpQrSvg`), copy-to-clipboard for secret/recovery codes, password visibility toggle, enrollment vs enrolled reordering (`showSetupFirst`), rotation confirmation state, and Better Auth error code mapping.
  - `app/business.css`: Added `.security-*` panel, card, QR, secret, recovery-code grid, and alert styles.
  - `lib/server/auth.ts`: Updated `after` middleware hook to detect `Error` returns and `body.code` when recording `metadata.failed` in `AuditLog`.

### 2026-12-05 — `ff70a49` — Unlock onboarding flow, dynamic login check, MFA guidance, and product schema
- **Summary**: Enabled dynamic runtime checks and manual token entry for onboarding and expanded product validation.
- **Changes**:
  - `app/[lang]/login/page.tsx`: Wrapped `ResolvedLogin` with `await connection()` and `<Suspense>` so `businessEnabled()` and `BETTER_AUTH_*` env checks run dynamically per request under `cacheComponents: true`.
  - `app/[lang]/security/page.tsx` & `components/auth/security-panel.tsx`: Passed `enrolled` state from `session.user.twoFactorEnabled`.
  - `components/auth/onboarding-panel.tsx`: Added manual invitation link/token input (`extractToken`), `sessionStorage` handoff, and bilingual guidance.
  - `lib/business/validation.ts`: Added optional `brand`, `cameraType`, `manufacturerUrl` (`https://`), and `"hikvision"` collection on `productPublicSchema`.

### 2026-12-05 — `279081f` — Cleanup of historical review artifacts
- **Summary**: Removed historical screenshots/JSON/PDF review dumps (`docs/branding-review-2026-11-08`, `docs/phase-a-review`, `docs/phase-a1-review`, `docs/release-review-2026-11-08`, `docs/ui-review-2026-11-08`, `.onboarding/`, `.media/`).
- **Note**: `docs/phase-b-review/` remains tracked intentionally (referenced by `docs/phase-b-status.md`).

### 2026-12-05 — `584c199` & `6631ae7` — Next.js 16.5.0 upgrade, theme persistence, and `ProductConcept` extensions
- **Summary**: Integrated Next.js `16.5.0` (`experimental.agentUpgrade: "security"`), preserved `data-theme` across `[lang]` navigations in `components/site/floating-tools.tsx` via `useLayoutEffect`, extended `ProductConcept` in `lib/public-content.ts`, and ignored `.git.zip`.

### 2026-12-05 — `a66693f` — Staging integration merge
- **Summary**: Merged `staging/vercel-preview` (`abea501`) admin, CMS, Prisma, Better Auth, S3/PDF archival, and workflow capabilities into `dev`.

---

## Known Open Notes (Non-Blocking)

- Public homepage `.service-preview` cream band contrast in dark mode and mixed English editorial section headings on `/bn` match `main` (`eb705bf`) and were intentionally left untouched.

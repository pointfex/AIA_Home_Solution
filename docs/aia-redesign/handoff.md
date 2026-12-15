# Warm Ivory redesign handoff

**Release decision — NOT RELEASE READY.** The local implementation is on `feat/warm-ivory-redesign` from `fc005b6`. The corrected hero and matching standalone poster remain unavailable. New commercial numbering and live provider verification require authorized, fully provisioned staging. The approved customer dashboard scope exceeds the existing verified-email quotation grant implementation.

## Delivery by phase

| Phase | Delivery |
| --- | --- |
| 0 | Audited the checkout, routes, APIs, permissions, data boundaries, deployment configuration and incumbent design. Inspected the eight approved PDF pages, the earlier hero mockup and the original repository brand assets. Captured a production-build baseline. |
| 1 | Added repeatable Chromium and HTTP characterization using disposable PostgreSQL fixtures. Reproduced baseline cart price exposure and the incorrect homepage order. |
| 2 | Mapped the specified warm ivory, espresso, bronze and state tokens into existing CSS. Kept the installed font stack, responsive controls and optional dark theme. |
| 3 | Reworked the sticky header and hero layout, retained the full logo, made both CTAs visible and preserved video and search. The configured WhatsApp link opens directly. The fallback contact control remains available when WhatsApp has no destination. |
| 4 | Reordered the homepage CMS sections, connected relevant published images to category tiles, and kept existing Services and Our Works content after the required sequence. The footer keeps its configured contact and location and separate icon strip. |
| 5 | Applied the public design across the catalog and quick view, service and project details, careers, contact, Information pages, cart, and request flow. Price stays on authorized catalog views and is omitted from cart markup, responses and cart-derived PDFs. |
| 6 | Restyled sign-in, registration and customer pages. Retained the existing session and explicit quotation grant ownership model. |
| 7 | Restyled the operational sidebar, module headers, tables, forms and both commercial studios. The print renderer, money calculation, and document data model are independent of the web design. |
| 8 | Compared the local production builds and browser screenshots, exercised guest and authenticated workflows, and recorded evidence and outstanding gates in the test ledger. |

## Protected contracts

| Area | Evidence and remaining boundary |
| --- | --- |
| Routes and state | The catch-all routes and compatibility aliases remain registered. Browser checks exercise catalog deep links, query/history behavior, cart changes, route roles and Admin module navigation. |
| Auth and roles | Customer phone and email sign-in, no-email registration, logout, negative account isolation and live TOTP role guards use real local handlers. Live Google credentials were unavailable. |
| Catalog and customer records | Public price and stock boundaries, private Admin pricing, price-free cart, owned issued quotations, and guest request submission are checked in PostgreSQL with synthetic records. The portal has no customer order and phone-history module. |
| CMS and media | Homepage publishing invalidates the public cache. An Admin uploaded a sanitized Info image and published it publicly. Careers accepted and quarantined a synthetic CV and denied unauthorized downloads. The full production editorial inventory and every mutation in each module were not exercised. |
| Quotation and memo | Existing generator produced one-page and nine-page samples. An authorized quotation archive succeeded for a synthetic pre-numbered fixture. A clean Prisma-model-only database cannot allocate new quote numbers because it lacks the SQL migration function. |
| Deployment | Production builds and local runtime worked with the existing Vercel/Docker configuration. The release gates cover provider configuration, migrations, and production workflows. |

## Changed areas

- `app/design-tokens.css`, `app/{admin,branding,business,globals,public-updates,refinements}.css`, `app/login/auth.css`, `components/site/storefront.css`, and `design.md` define the shared appearance.
- `components/site/{header,hero,home-content,footer,floating-tools,solution-art,product-card,cart-page,request-flow,published-frame,published-provider}.tsx`, the public route entry, `lib/{storefront-content,request-copy}.ts`, and `app/api/catalog/route.ts` implement presentation and cart price boundaries.
- `scripts/verify-redesign.mjs` exercises the actual application. `scripts/verify-header-navigation.mjs` covers the updated media region and existing navigation interactions.
- No files moved and no runtime dependencies were introduced.

See [audit.md](audit.md), [decisions.md](decisions.md), and [test-ledger.md](test-ledger.md). The ledger identifies the local screenshots, rendered PDFs and logs.

## Reversible rollback

The redesign is tracked on `feat/warm-ivory-redesign`. With a clean worktree, switch to the original branch to review its UI.

```sh
git switch fix/info-image-uploads
```

The original checkout should report `fc005b6` unless its branch has advanced. Switch back to `feat/warm-ivory-redesign` to resume work on the redesign.

## Homepage follow-up

The homepage uses an ImageGen daylight interior based on the supplied composition, with a bronze pendant, a walnut dining table, and open space for the headline. The WebP measures 1774 × 887 pixels and is about 100 KB. It fills the desktop hero and crops around the pendant on mobile. A published CMS poster takes precedence and keeps a split layout. Shop by Space pairs a feature image with a compact directory and uses published category IDs where available. Future Theme has a decorative fallback from the existing concept library.

The production build, lint, TypeScript, and all 92 automated tests passed. Local Chromium verified the homepage from 320px to 1774px without horizontal overflow, checked dark mode, and followed the space filter and quotation links. Publishing and clearing a poster in the disposable CMS verified both image states. The navigation and video suite passed at five widths using a simulated YouTube player.

## Homepage implementation guide pass

Pages 4–9 and 53 of the Full Website UI/UX Implementation Guide informed this homepage pass. The mobile hero places the poster above the live copy and actions. Top Catalogs uses uniform media frames with one to four columns and keeps the direct subcategory disclosures. Shop by Space uses linked photo tiles with CMS imagery when supplied. Existing concepts illustrate selected fallback spaces, and line icons cover entries without imagery. Warranty and Our Future share the main content edges. Credentials and partner profiles wrap, while reviews show one complete quote at a time and keep keyboard-operable controls.

Lint, TypeScript, the production build, and all 92 tests passed. Local Chromium verified eight widths from 320px to 1774px with zero horizontal overflow, both hero destinations, the direct child and space filters, and review controls. Eight text/background pairs measured 5.43:1 or higher in each theme. The disposable CMS verified poster replacement and restoration, populated warranty, vision, credentials, partners and reviews, and space order and unpublishing. The connected header suite passed at five widths with a simulated YouTube player. The fixture data stays in the isolated QA database.

## Full-screen banners and navbar

The photo and video now fill the first viewport below the navbar. The navbar shares typography, spacing, and 44px utility targets across storefront pages. **Admin → Homepage** stores separate optional text and CTA fields for each medium in the existing CMS record. A CTA needs both a label and a destination. The video overlay appears when playback starts. The photo and its own overlay return when playback stops or fails. The built-in daylight photo retains its default copy and links until an editor clears them or replaces the photo.

The production build, lint, TypeScript, and all 92 automated tests passed. In Chromium, an authenticated Admin uploaded a photo, previewed both media types, verified draft privacy, and published media-only and configured banners. Browser checks covered 320px through 1774px, real CTA navigation, reduced motion, and an embedded YouTube sample that played successfully. A different video returned an embedding restriction and restored the photo.

## Shop by Space carousel

The carousel places the active room at the center with layered previews to either side. Users can move between rooms with the controls, keyboard, or a swipe. The active card opens its existing catalog destination. Published names, descriptions, images, order, and category links use the existing CMS source. Built-in concepts illustrate default spaces.

The built-in ImageGen tool produced three concept photographs for the space carousel. The prompts requested photorealistic editorial architecture in warm neutrals, with centered subjects for tight crops and no people, writing, logos, or graphics. [Image assets](../../public/images/spaces/)

- `bedroom.webp` shows a contemporary bedroom with ivory linen, a low walnut headboard, reading lights, and morning sun through a sheer curtain.
- `entry.webp` shows a full-height walnut door with a discreet keypad lock, travertine plaster, and a slim wall sconce in warm daylight.
- `outdoor.webp` shows a limestone and wood facade at early dusk with concealed architectural lights and low lights along the garden path.

Chromium verified seven viewport widths from 320px to 1600px, including dark mode, keyboard navigation, touch swipe, and a real filtered link against published content in isolated PostgreSQL. The production build, lint, TypeScript, and all 92 automated tests passed.

## Navbar refinements

The storefront navbar uses consistent spacing, control sizes, and current-section indicators. Product subcategories expand in place on desktop and mobile. Search, account, and section dropdowns share one open state. On mobile, the drawer focuses its close button on entry and shows a labeled theme control.

Local Chromium verified seven widths from 320px to 1774px, published category and Info links, search submission, quotation cart navigation, keyboard dismissal, and real sign-in and sign-out against isolated PostgreSQL. The production build, lint, TypeScript, and all 92 automated tests passed.

## Site-wide UI polish

Impeccable and Ponytail guided the shared page and workspace pass. Public pages have more consistent title spacing, descriptions, dividers, navigation controls, and empty states. Services introduce the page before the navigation choices and use contained image-and-text cards. Mobile fields use 16px text, and the narrow service filter grid stays within the viewport. Contact links, customer summaries, account forms, and Information pages use the shared spacing and surface tokens.

Admin modules share clearer panel headings, field labels, table typography, wrapping actions, modal footers, and empty-state spacing. Motion uses the existing easing. The Job Postings view now reconstructs its editing view from published translations when an older record has no draft. Information images show an accessible unavailable state when loading fails.

The final production build, lint, TypeScript, and all 92 automated tests passed. The browser ledger covers 196 route-and-width combinations across 75 paths, including all registered workspace module URLs and their existing redirects or permission states. A further 23 checks cover published detail routes, dark public pages, and Staff views. Customer and Admin sessions use real local authentication. After the Careers fix, the ledger contains zero horizontal-overflow findings, browser page errors, or workspace error screens. Targeted checks verify career filtering and editor dismissal, unavailable images, login modes, contact validation, catalog previews, and the navbar.

The evidence uses synthetic records in the isolated QA database. External map and media providers are blocked in the sweep, and all possible transactional mutations were not exercised. Production deployment and provider validation remain separate gates. [Verification commands and evidence index](test-ledger.md)

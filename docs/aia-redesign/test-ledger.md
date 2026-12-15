# Redesign test ledger

Baseline `fc005b6` versus the working tree on `feat/warm-ivory-redesign`. Use the handoff release decision for the combined gate. A local pass records the specific operation exercised. Provider and data coverage are listed separately when a gate has multiple parts.

## Commands and environment

Production-build source snapshots omitted the original checkout’s ignored settings and data. Node 26.3.0, pnpm 12.16.1, PostgreSQL 16 in a dedicated loopback container, and Google Chrome for Testing 156.0.8078.4. Postgres scratch targets were initialized from the checked-in Prisma model. Outbound email and third-party browser traffic were disabled. The browser fixture simulates YouTube player callbacks and requests only. Local archival and file uploads use private filesystem storage in the scratch checkout.

| Check | Baseline | Redesign | Evidence file |
| --- | --- | --- | --- |
| `pnpm lint` | PASS | PASS | `base-lint.log`, `final-lint.log` |
| `pnpm exec tsc --noEmit` | PASS | PASS | `base-typecheck.log`, `final-typecheck.log` |
| `pnpm test` | PASS, 92 tests | PASS, 92 tests | `base-test.log`, `final-test.log` |
| `pnpm build` | PASS | PASS | `base-build.log`, `final-build.log`. Both builds packaged 14 font faces and 20 PDF assets. |
| `node --test scripts/admin-profile-security.test.mjs scripts/wbs-services-works-career.test.mjs` | BASELINE FAIL, 7 passed and 1 failed | Same failure | `base-extra-unit.log`, `final-extra-unit.log`. Historical WBS assertion expects 3 MiB, actual validated rule is 2 MiB. |
| `pnpm start --hostname 127.0.0.1 --port PORT` plus `node scripts/verify-redesign.mjs` | Browser and handler baseline | Final browser and handler matrix | `base-browser-recheck2.log`, `release-browser.log`, `baseline-recheck2/`, `release/` |
| `node scripts/verify-header-navigation.mjs` with connected/video gates enabled | Prior script expected an outdated full-width media DOM | Final navigation follow-up | `release-header.log` |
| `git -c core.whitespace=cr-at-eol diff --check` | Clean initial checkout | PASS | Source diff. Schema, server business logic, dependencies, lockfile, Next config, Docker and Vercel config have no differences. |

Fixture harness inputs are `AIA_REDESIGN_TEST_ONLY=true`, an isolated loopback `DATABASE_URL` for the synthetic `redesign` database user, the matching `AIA_TEST_BASE`, `AIA_TEST_CHROME` and a writable `AIA_TEST_EVIDENCE` under a `/tmp/aia-redesign.*` directory. The harness requires a fresh scratch database per complete run. Local issuer tests set Next’s documented repository setting `AIA_PDF_EXECUTABLE` to installed Chromium.

## Acceptance matrix

| ID | Baseline | Redesign | Evidence and remaining boundary |
| --- | --- | --- | --- |
| NAV-01 | PASS for listed public and Admin modules | PASS for public routes and Admin workspace policy | `public-browser.json`, `admin-browser.json`. The component inventory records the development-only preview and legacy routes. Full onboarding and provider callback workflows remain BLOCKED. |
| NAV-02 | PASS for existing dropdowns and responsive menu | PASS for keyboard/mobile disclosures, actual links, logo, account icon and catalog search | Browser log and hero screenshots. Desktop and mobile account utility remains icon-only. |
| NAV-03 | PASS, nested data already limited to children | PASS for eight synthetic parent categories and published direct child | Browser keyboard and URL checks. Existing production coverage of every listed subcategory remains BLOCKED. |
| HOME-01 | PASS with mocked player | PASS with mocked autoplay, mute, inline playback, reduced motion and failure recovery | Browser log and reduced-motion captures. Real production video playback remains BLOCKED. |
| HOME-02 | BASELINE FAIL for section order | PASS for order, draft/publish cache refresh, catalog strip and empty reviews | Browser/comparison logs. A populated production homepage CMS check and separate icon-strip editing remain BLOCKED. |
| CAT-01 | Catalog and slug routes rendered | PASS for filters, quick view, Escape, selection URL, product deep link, cart addition and history | Browser log. Large-catalog paging was not exercised with enough products to cross a page boundary. |
| CAT-02 | PASS with default hidden pricing | PASS with hidden pricing and positive storefront pricing after Admin enable | Browser log, server HTML and API assertions. Authorized product pages retain server-rendered prices. |
| CAT-03 | PASS for configured local stock status | PASS for configured `in-stock` while warehouse quantity stays private | Browser log. Full production inventory not accessed. |
| CART-01 | BASELINE FAIL with prices serialized and displayed when enabled | PASS for price-free markup and inventory response, persisted quantities and removal | Browser log and `cart-populated.png`. |
| QUOTE-01 | PASS for isolated handler, idempotency, phone validation and ownership | PASS for handler and guest UI with selections from hero and cart | Browser log and synthetic DB row assertions. No external message was sent. |
| PUB-01 | PASS for available public route smoke | PASS for real local service filtering, published Info and policy routes, and Works route smoke | Public browser captures and Info upload/publish test. Populated production assets and client/project CRUD are BLOCKED. |
| PUB-02 | PASS for public synthetic job and validated CV | PASS for multipart rejection, valid PDF quarantine, upload ownership and denied Staff/anonymous access | Browser/HTTP log and isolated persisted application check. External screening/provider is BLOCKED. |
| PUB-03 | PASS for real input validation and inquiry persistence | PASS for API success/error and rendered real contact links | Browser/HTTP log and contact screenshots. Live external contact delivery was outside local execution. |
| AUTH-01 | PASS for configured basic credentials | PASS for email and phone sign-in, phone-required/no-email registration, logout, and sessions | Browser/HTTP log. Live Google OAuth is BLOCKED. |
| AUTH-02 | Anonymous/recipient code path and stable preview baseline | PASS for unauthorized denial and two customers tested against the real issued-quotation preview route | Browser/HTTP log. The current portal has no general order-history feature. |
| ROLE-01 | PASS for guest, Staff and Customer scope negatives | PASS for live TOTP, Super Admin self-protection, Admin peer and Super Admin protection, and Staff session revocation | Browser/HTTP log and existing domain tests. |
| CMS-01 | PASS for Info media and publish path | PASS for real homepage and Info publish, media permissions and cache invalidation | Browser log. A complete mutation suite for every CMS module remains BLOCKED. |
| DOC-01 | PASS for the real print renderer and one-/nine-page fixtures | PASS for totals and paid/balance display, and private archive of an issued synthetic pre-numbered quotation. **BLOCKED** for new number allocation. | `pdf-results.json`, `issued-quotation-archive.pdf`, four sample PDFs. The scratch database lacks `aia_next_number(text,text)`. |
| DOC-02 | PASS for inspected one-/nine-page rendered samples | PASS for tested empty clauses, preparation label omission, logo watermark, page numbers and timestamp. Full production print-template acceptance remains BLOCKED. | Sample PDF comparison and contact sheets. |
| UI-01 | Earlier composite and source baseline inspected | BLOCKED for corrected hero/standalone asset sign-off | Final responsive screenshots preserve live controls and both written logo/account corrections. The existing architectural concept image is the interim poster. |
| UI-02 | PASS for public follow-up geometry | Responsive production-build scans at 320, 360, 390, 768, 1024, 1280, 1440, 1774 and 1920 CSS px. | `release/public-browser.json`, representative mobile Admin views. See lab evidence for the 200% layout-equivalent check. |
| A11Y-01 | Keyboard baseline | PASS for exercised keyboard, dialog return, selected control contrast, and reduced motion. Full WCAG conformance remains unverified. | Keyboard browser log, contrast calculations, and visual review. |
| PERF-01 | Equivalent loopback production build | See comparative lab evidence. Field LCP, CLS and INP remain BLOCKED. | Three runs per route and variant with fresh Chromium contexts, fixed viewport, and third parties blocked. |
| SEO-01 | PASS for canonical, legacy query redirect and noindex | PASS for the same contracts and price checks | Browser/HTTP log. No dedicated sitemap or robots route exists in the checkout. |
| DATA-01 | Initial tree clean | PASS for scope, source diff and isolated-data safeguards | No migrations, dependency churn, compatibility path removals or production writes. Added an opt-in availability-only catalog response without changing default clients. |
| BUILD-01 | PASS | PASS for normal checks and local production runtime. Production deployment remains outside authorization. | Build, lint, TypeScript, test and production server logs. |

## Evidence index and verification notes

Paths in this index are relative to the local evidence directory. Browser artifacts are synthetic and kept outside the tracked source tree.

- Baseline and redesign screenshots use `baseline-recheck2/` and `release/`. Hero captures include 1440px, 1774px, 1920px and mobile. The final route sweep measured 72 public viewport states and opened all 52 registered Admin modules with the synthetic Admin role. It returned 20 passing scenarios, zero failing scenarios and one explicit block for allocating a new commercial number.
- The actual authorized archive is `release/issued-quotation-archive.pdf`. `pdf-review/comparison.log` confirms identical extracted text and identical raster output for the four baseline/final renderer fixtures, totaling 20 pages. The one-page and nine-page fixtures were visually inspected.
- `token-contrast.log` records light token pairs. Main ink against ivory is 14.20:1, accent text on the header is 5.84:1, control borders on the raised surface are 4.00:1, and the light WhatsApp icon against its green button is 4.09:1.
- Connected smoke tests used real CMS publish to refresh the deliberately disconnected build’s pre-rendered content before checking warm runtime behavior. Shipping a production environment with its intended data/provider configuration still requires staging verification. Repeated production-server route sweeps printed a pre-existing Node response-listener warning in both variants.
- The browser suite ran before the final CSS-only follow-ups to the video scrim and catalog’s initial height. The targeted navigation and lab runs use the final build.

The final connected header smoke passed at 320, 390, 768, 1024 and 1440 CSS px. It exercised the muted video fixture, media coverage and playback controls, search and Escape focus, cart navigation, Information menus, policy links, the icon-only account route, and the protected layout of an unknown route.

The comparative lab used a 1440×900 viewport and measured three fresh contexts per route. The six pages tested with a 720px CSS viewport at device scale 2 reflowed without page-level overflow. This models the available layout width of 200% zoom on a 1440px viewport.

| Page | Median lab LCP, baseline → redesign | Median lab CLS, baseline → redesign | Median encoded image bytes, baseline → redesign |
| --- | --- | --- | --- |
| Homepage | 248ms → 208ms | 0 → 0 | 90,738 → 116,822 |
| Products | 400ms → 348ms | 0.126 → 0 | 74,210 → 74,210 |
| Contact | 168ms → 164ms | 0 → 0 | 47,312 → 47,312 |

The catalog previously displaced the footer when the content resolved. A reserved viewport-height catalog area eliminated that shift in this fixture. The larger homepage image serves the full-height hero. Median encoded JavaScript grew by 208 bytes across the sampled routes. These are local laboratory observations with synthetic data and third parties blocked. No deployed performance or field INP measurement was made. See `performance-and-zoom-final.json`, `qa-lab-redesign.mjs`, and `release-header.log`.

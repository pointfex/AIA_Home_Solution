# Sales workspace decisions and handoff

Date: 2026-12-17 (Asia/Dhaka)

## User requirements

- Use one Sales navigation destination with three tabs: Quotations, Sales Memos, and Invoices & Payments.
- Keep the existing `origin/main` document behavior. Do not introduce submit-for-approval, approve, issue, or commit-sale steps as part of grouping the screens.
- Validate actual form inputs and identify the fields that need correction.
- Review `fix-issues` and carry only changes consistent with these requirements into a new branch.
- Keep decisions and verification in this file so a later agent can continue.
- Follow-up clarification: **phone is required**, for quotations, sales memos and invoices, on both client and server. The earlier optional-phone interpretation is superseded.
- Latest clarification: validate **Bangladesh mobile numbers only**. Generic international-phone acceptance is superseded.

## Branch provenance

- New working branch: `fix/sales-tabs-validation`.
- Base: freshly fetched `origin/main`, `bc5242a9c4bf93cbbd35516241ab5cbc3126a74a`.
- Source branch reviewed: `fix-issues`, tip `46ef00823e3312ebb8297584d2e26f5b863ce1dc`.
- The source branch and `main` are preserved. This is a selective port, not a merge of the entire source branch.

| Source commit | Decision |
| --- | --- |
| `69d9367` — memo field validation | Keep field errors and invalid-save protection. |
| `0e6d951` — commercial grouping and workflow additions | Keep grouping, compatible links and document-kind filtering; omit added workflow buttons and extra sale/payment controls. |
| `cdaac02` — commercial workspace and validation | Keep relevant field validation, accessible error descriptions and tab styling; omit the broad editor restyle. |
| `c08ec18` — required Bangladesh mobile numbers | Keep required Bangladesh mobile validation using the existing identity normalizer; new saves use canonical `+880` format. |
| `aaaac74` — removal of added workflow actions | Use its navigation/tabs wiring and keep the extra workflow actions absent. |
| `46ef008` — removal of commercial tabs | Do not carry the removal: it contradicts the requested grouping. Keep relevant final validation fixes; omit the unrelated global modal overflow change. |

## Navigation and permissions

`/admin/sales-documents?kind=quotation`, `?kind=memo`, and `?kind=invoice` select the three tabs. Only **Sales Documents** is visible in the sidebar. Existing screens are reused inside the tabs; their Prepare/Register or Documentation controls remain available.

Legacy quotation and memo routes, including the studio aliases, redirect to the matching tab after the original permission check. `request` links and the documentation selection survive redirects. Request-inbox and dashboard links target the combined workspace directly. Development preview also offers the three tabs, without changing its development-only access gate.

The hub requires `quotations.view` or `documents.view`; individual tabs keep their original permissions. Existing Staff restrictions, disabled/customer checks, MFA, origin checks, mutation permissions and audit controls are unchanged. Grouping must never grant extra access.

Tab selection supports arrow keys, Home/End and browser history. Clicking another tab while editing uses the existing discard-changes confirmation. This is protection against losing edits, not business approval.

## Form validation

`commercialDraftSchema` in `lib/business/validation.ts` is the strict shared contract for **new saves**. `saveQuotation` and `saveCommercialDraft` parse it before database work. `commercialFieldErrors` maps the same schema's errors onto the editors, including item IDs. Existing exact-decimal finance functions still enforce calculated totals on both client and server.

Checks cover:

- Client name and required Bangladesh mobile number: domestic `013`–`019` prefixes with exactly 11 digits, or equivalent `+880`, `880` and `00880` formats. Spaces, hyphens, dots and parentheses follow the existing normalizer; letters, embedded plus signs, wrong lengths, foreign country codes and unsupported prefixes are rejected. The server stores valid new saves as `+8801XXXXXXXXX`. This validates format, not active service or ownership.
- Optional email, valid calendar date and quotation expiry on/after document date.
- At least one and at most 200 lines; bounded description/code/unit; nonblank unit.
- Positive quantity up to 99,999,999 with at most four decimal places.
- Nonnegative prices/charges/discounts with at most two decimal places; discount not above subtotal; tax at most 100%; supported line/document amount bounds.
- Existing length limits for client, contact, address, project, terms, payment/delivery terms, notes and issuer.

Errors appear beside the relevant control, with `aria-invalid` and a linked `aria-describedby`. A failed save focuses the first invalid control (or the no-items message), preserves the draft and sends no save request. Clearing a numeric field leaves it invalid rather than silently replacing it with 0 or 1 on blur. Live previews may use temporary values while typing; the editor explains this and save validates the original input.

Opening or resetting a connected document resets editor validation state. Successful saves retain the existing confirmation and empty new form.

Manual payment and payment-method forms also retain the selected field-validation improvements. Payment allocation, idempotency, sale requirements, evidence requirements and overpayment rejection retain their main-branch contracts.

## Historical records and approval boundary

`quotationSchema`, historical snapshots, finance calculations and database schema/migrations remain unchanged. Existing records with missing/legacy phone values remain readable; editing and saving them requires a valid Bangladesh mobile number.

There are already approval/issuance APIs, statuses, source-quotation eligibility and financial immutability rules in `origin/main`. They are preserved for compatibility. This task does **not** add an approval gate to preparing, saving or viewing these three document types, and it does not delete historical workflow data or relax existing financial/authentication protections. Do not restore the extra workflow UI from `0e6d951` on the assumption that “validation” means “approval.”

Document lists now request `kind=MEMO` or `kind=INVOICE` so the two tabs do not display the same mixed list. The API rejects unsupported kinds and retains unfiltered listing when no kind is supplied.

## Files to start with

| Concern | Files |
| --- | --- |
| Hub and sidebar | `components/admin/commercial-tabs.tsx`, `components/admin/workspace.tsx`, `lib/business/modules.ts` |
| Access and legacy routes | `lib/business/workspace-access.ts`, `app/admin/[[...section]]/page.tsx` |
| Connected routing and caller links | `components/admin/connected-workspace.tsx`, `components/admin/live-requests.tsx` |
| Editors, reset and save behavior | `components/admin/live-commercial.tsx`, `components/admin/quotation-editor.tsx`, `components/admin/memo-studio.tsx` |
| Validation and save contracts | `lib/business/phone.ts`, `lib/business/validation.ts`, `lib/business/sales.ts`, `lib/server/commercial.ts` |
| Field accessibility and styles | `components/admin/ui.tsx`, `app/admin.css` |
| Payment forms | `components/admin/live-operations.tsx` |
| Kind filtering | `app/api/admin/[[...path]]/route.ts` |
| Regression checks | `scripts/phase-a1.test.mjs`, `scripts/phase-b.test.mjs`, `scripts/verify-sales-documents.mjs` |

## Verification

The Bangladesh-only follow-up adds prefix/length/country-code regression coverage and checks rejection in all three browser editors. The browser helper waits for validation focus to settle before entering the next test value, avoiding a test-input race between animation frames.

- Node 26.3.0: `pnpm test` passed all **98 tests** (95 domain/schema/restore tests and 3 storage tests).
- Final `pnpm lint` passed with no warnings, and standalone `pnpm exec tsc --noEmit` passed.
- Production build passed with business mode disabled, including all 43 generated pages and PDF packaging (14 font faces, 21 assets).
- Chromium component integration passed **11 check groups**: hub/sidebar, keyboard and Back navigation, invalid-save prevention and accessible errors, discard/keep editing, each of the three document saves/resets, failed-save preservation/retry, document-kind queries, manual payment validation, and responsive rendering.
- Responsive coverage: three document types at 360, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels in light and dark themes (**42 combinations**). Screenshots were visually inspected at mobile dark and desktop light widths.
- Browser run: 4 synthetic document saves, one intentionally rejected/retried save and one synthetic payment save; no page exceptions, unexpected console errors or HTTP 5xx responses. Every business API call was intercepted.
- Live browser checks confirmed that the hub and three legacy document routes send signed-out visitors to `/login`.
- Live anonymous `GET /api/admin/documents?kind=MEMO` and `GET /api/admin/quotations` returned 401.
- The Bangladesh-only follow-up detector check passed with no findings in the two changed editor components. The initial mechanical design detector reported three warnings and one advisory in unchanged pre-existing CSS. Their declarations were checked against `origin/main`; no unrelated design changes were made to silence them.
- `git diff --check` passed. No qualifying Next.js feedback candidate was found during the reporting review.

Reproduce with the pinned Node 26 environment:

```sh
pnpm test
pnpm lint
pnpm exec tsc --noEmit
AIA_BUSINESS_ENABLED=false pnpm build
# In a separate terminal, use the existing development server or run pnpm dev.
AIA_TEST_BASE=http://localhost:3000 node scripts/verify-sales-documents.mjs
```

The browser script uses installed Playwright and Chromium (`AIA_TEST_CHROME` can select another executable). It temporarily mounts the real Workspace components under a unique development-only fixture route and removes that route in `finally`. All `/api/admin/**` requests are intercepted with synthetic responses; no browser test request is forwarded to a business API. Local screenshots and results go to ignored `.tmp/sales-validation-review/`. Do not run a production build concurrently with this browser script, or commit a temporary fixture route after an interrupted process.

Browser component integration is not authenticated database-persistence proof. An authenticated workflow against an explicitly approved isolated database remains a separate verification step. No migration, production data write, deployment or remote push is part of this change.


## Updated report execution (new user request)

The user subsequently supplied `AIA_Home_Solutions_BD_Bug_Report_Updated.pdf` and explicitly requires one entire issue to be reproduced, fixed, browser-tested, revalidated, reviewed, committed and pushed before starting the next. This supersedes the earlier no-push scope for the ongoing bug-report work. Continue on the current feature branch, never push `main` implicitly.

Issue **1 — Dashboard never updates** is complete and pushed as `e2efc66`. Issue 2 is complete and pushed as `0e64692`. Issue 3 is complete and pushed as `a934757`. Issue 4 is complete and pushed as `a8767d7`. Issue 5 is complete and pushed as `cd5c6df`. Issue 6 is complete and pushed as `a645196`. Issue 7 is complete and pushed as `5855aac`. Issue 8 is complete and pushed as `08fe505`. The active issue is **9 — Staff Messages access**; see [docs/bugfix/09-staff-messages.md](docs/bugfix/09-staff-messages.md). Audit decisions: see [docs/bugfix/08-audit-contrast.md](docs/bugfix/08-audit-contrast.md). Email Center decisions: see [docs/bugfix/07-email-center.md](docs/bugfix/07-email-center.md). Popup decisions: see [docs/bugfix/06-popup-layout.md](docs/bugfix/06-popup-layout.md). Customer editor decisions: see [docs/bugfix/05-customer-editor.md](docs/bugfix/05-customer-editor.md). Tasks decisions: see [docs/bugfix/04-tasks.md](docs/bugfix/04-tasks.md). Reports decisions: see [docs/bugfix/03-reports.md](docs/bugfix/03-reports.md). The numbered queue and exact isolated-test approval plan are in [docs/bugfix/verification-plan.md](docs/bugfix/verification-plan.md); reproduction, findings and progress are in [docs/bugfix/01-dashboard.md](docs/bugfix/01-dashboard.md). Issue 2 decisions, reproduction, verification and review are in [docs/bugfix/02-request-completion.md](docs/bugfix/02-request-completion.md). It completes visit/consultation work after all visits resolve with at least one completed, or product work after full delivery; drafts/payments alone do not complete requests. No new approval stage or schema migration is needed. The user approved the named isolated local target on 17 December 2026. Its existing migrations and synthetic tests have run successfully; no remote business data was mutated.

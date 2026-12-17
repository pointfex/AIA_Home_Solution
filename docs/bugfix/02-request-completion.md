# Issue 2 — Request status follows completed work

Status: complete; pushed `0e6469234e01324881a69116857a5391a5a15d93`, exact remote SHA verified. Do not start issue 3 until this issue's checks, review, commit and exact remote-SHA verification finish.

Review baseline: `e2efc66` (issue 1 was pushed and verified before this issue started).

## Requirement and interpretation

The supplied report, page 3, asks for completed work to close its request automatically and update Dashboard. Its examples of sale posting/quotation conversion are suggestions for defining the completion event, not proof those events finish real work. Existing user instructions forbid adding business approval stages.

Completion events implemented:

- A SITE_VISIT, OFFICE_VISIT or CONSULTATION request completes when the last outstanding visit is resolved, at least one visit was completed, and all visits are COMPLETED or CANCELLED. A cancelled visit alone does not complete work.
- A linked sale's request completes when all sold item quantities have actually been delivered. Partial deliveries and payments are insufficient.
- A completed site assessment for a product request does not mean its product order was fulfilled.
- Saved/issued quotations, draft memos/invoices and payment receipts are not proof of fulfilled work. Internal Tasks have no request linkage and will be removed under the separately reported issue 4; no new task workflow was invented here.

Cancelled/archived/previously completed requests are not overwritten. An explicit request status submitted in the same visit operation takes precedence over automatic completion; resaving an already resolved visit does not undo that choice. No historical remote data is backfilled from uncertain work history.

## Reproduction

`node scripts/verify-request-completion.mjs` on the issue-1 production build signed into the approved isolated target, opened Requests, edited a confirmed visit, selected COMPLETED and saved. The visit persisted, but its parent request stayed SCHEDULED. The assertion failed before application changes. Local evidence: `.tmp/bug-report-review/bug-02-before.log` and the failure screenshot.

## Changes

- `completeRequestAfterWork` updates an active parent request and creates an audited COMPLETED status event inside the same transaction as the work. Its conditional update prevents duplicate events and protects closed/cancelled records.
- Visit saving evaluates the remaining visits, then uses this helper only for visit/consultation requests and only without an explicit operator status.
- Delivery recording uses exact Prisma Decimal quantities to detect complete fulfillment. It resolves the originating request from saved document metadata, the source quotation, or the existing legacy draft-save audit metadata.
- New commercial draft bodies retain their validated request ID as separate metadata. Edits preserve this link even when the client omits it, and cannot reassign a document to another request. The strict quotation draft shape, issued snapshots and schema remain unchanged.
- All existing route permissions, origin checks, strict input schemas, optimistic concurrency, delivery quantity/stock constraints, transaction rollback and idempotency remain in place. No migrations or approval stages were added.

## Verification and review

- Real Chromium against the approved isolated database passed all **5 check groups**, with no API interception or page exceptions: browser visit completion; remaining/cancelled visits and explicit overrides; invalid/partial/full/idempotent deliveries; legacy/source-quotation links; Dashboard and mobile persistence.
- Desktop and 390px screenshots were inspected. Completed status and its history render correctly; the pre-existing long-page sidebar placement is tracked separately under issue 6.
- Node 26: all **98 unit tests** passed. ESLint, standalone TypeScript and `git diff --check` passed.
- Production build passed with business mode disabled: 43 pages, PDF packaging of 14 font faces and 21 assets. The dedicated runtime was then restarted against the approved local database for the live checks.
- Local evidence: `.tmp/bug-report-review/bug-02-{live,lint,types,unit,build}.log` and `.tmp/bug-report-review/bug-02/live-results.json` plus screenshots.

What this change does: completed visit work or full delivery closes the linked active request in the same transaction, with one audited status event. Drafts, payments and unresolved work leave it open.

Review traced both callers through the central origin/RBAC/strict-validation dispatcher, transaction retry helper, document snapshots and status-history consumers. Two findings were fixed before the final run: resaving resolved work must preserve an explicit override; editing a legacy document must retain its originating request. Negative and repeated-event cases now cover both. No remaining blocking finding. Verdict: Ship.

No remote business data, historical backfill, database schema, or approval stages changed. Sale fixtures are explicitly synthetic ledger setup; this issue does not claim to repair the order-entry interface tracked under issue 10.

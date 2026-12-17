# Issue 3 — Reports and analytics

Status: complete; pushed `a9347575df7b61df07a2015d200331bf6de1ec4b`, exact remote SHA verified. Baseline: `0e64692`, pushed and remote-verified before starting.

The report's page 4 asks for sales/payments by date range, outstanding balances, request and quotation funnels by type/status, customer activity, and CSV or PDF exports. Existing product/service/customer/quotation/inventory/staff reports were traced through UI, API, permission policy and SQL. They were present, but date ranges and several requested reports were missing. Real-browser baseline `/admin/exports` had no date inputs; `reports?kind=sales&from=...&to=...` returned 404 (local evidence `bug-03-before.log`).

## Decisions

- Extend existing reports and CSV export, without adding another reporting framework, dependency or approval workflow. Dashboard links directly to Reports and exports. Sales/financial analytics aliases now open their actual reports.
- Inclusive UTC calendar ranges match the incumbent financial reports. Both dates must be valid and ordered; maximum 3660 days. Presets remain available. Inventory remains a current snapshot.
- Gross committed non-demo sales and posted allocated receipts use their own event dates. Drafts are excluded. Outstanding balances are the current position of sales dated in the range: total minus posted credits minus receipts plus refunds. They are explicitly described as current balances, not historical as-of balances.
- Request funnel includes every current status, including completed/cancelled, grouped by type. Quotation funnel counts the latest revision once, grouped by originating request type (or UNLINKED) and status. Customer activity counts linked requests, quotes and sales independently, preventing join multiplication; customer ID distinguishes duplicate names.
- Every report requires reports.view and all underlying source scopes. Staff activity remains Root-only. Existing private/no-store headers, identity redaction and formula-safe CSV quoting remain.
- Screen pages contain 100 rows with stable sorting. CSV contains all matching rows up to 10,000; exceeding that returns a clear error, never a silently truncated export. Narrow the date range for larger exports.
- Existing data is retained. No migrations, remote writes, new approval stages, or deployments.

## Verification

All 6 live check groups passed: persisted sales/payments and final UTC millisecond; credits/refunds and balances; request/quotation/customer activity; pagination and complete CSV beyond 100 rows; browser date selection/download/validation and four theme/width combinations; invalid ranges and anonymous/Root-only denial. No intercepted API, page exception, unexpected console error or HTTP 5xx. Desktop light and mobile dark screenshots were inspected. Evidence is in ignored `.tmp/bug-report-review/bug-03/` and `bug-03-*.log`.

Node 26: all **100 tests** passed, plus ESLint, standalone TypeScript, production build (43 pages; PDF assets 14 faces/21 files), diff check and UI detector. Test setup initially violated immutable-sale/relationship guards; fixtures were corrected, with no guard changes. The Snap Chromium download directory was moved to ignored workspace storage. The real auth rate limit was retained; subsequent checks reuse a genuine local session.

What this change does: extends the existing permission-checked SQL reports with the requested business views, selected dates and complete bounded CSV exports. Review traced API authorization/redaction, every report caller, UTC boundaries, exact database arithmetic, joins, revision selection, stable pagination and CSV formula protection. No blocking finding remains. Verdict: Ship.

`scripts/verify-reports-live.mjs` is restricted to the approved local QA target and exercises real APIs and browser downloads without interception. It creates only synthetic fixtures and preserves database guards. Unit coverage validates calendar boundaries, invalid dates and source permissions.

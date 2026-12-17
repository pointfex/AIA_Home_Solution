# Issue 1 — Dashboard never updates

Status: complete. Commit `e2efc66280a4adfc1efccdded85bdb70ca1f94d1` was pushed to `origin/fix/sales-tabs-validation`; `git ls-remote` matched that exact SHA before issue 2 started. All six authenticated live groups, five component groups and code review passed.

## Scope and source

The supplied 16 December 2026 PDF, pages 1–3, says Dashboard cards, chart and collection status stay at zero and requests do not refresh after records change. Its caching/filter suggestions are hypotheses; they are not proof of a Vercel cache fault.

Direct user instructions require one issue to be fully fixed, tested in a browser, reviewed, committed and pushed before proceeding to another. Earlier instructions forbid adding business approval stages or treating draft documents as recorded sales.

Review baseline: `7897ed9` on `fix/sales-tabs-validation`.

## Confirmed findings

1. A server-seeded Dashboard never refetched while the page remained open. The shared remote hook deliberately skips fetching when its seed matches the path. Dashboard had no focus refresh, polling or refresh button. A browser reproduction changed synthetic backing responses from 1,000.00 to 1,800.00 BDT; the old code still displayed 1,000.00 and made zero dashboard API reads after focus.
2. The card described requests as active while the query counted all non-archived statuses, including completed and cancelled records.
3. The pending preview filtered only after fetching the most recent 20 records. Enough recently closed records could hide older active requests. The badge also counted only the eight rendered preview rows instead of the active total.
4. Read-only inspection of the configured remote data found memo/invoice drafts and quotations but no Sale or PaymentRecord rows. Zero recorded revenue is correct for those records. Converting draft documents into revenue would inflate the figures and is not this fix. The independently reported order-recording flow remains issue 10; this issue verifies that genuinely persisted sales and payments reach Dashboard correctly.

## Implementation

- Refresh Dashboard and its request preview on window focus, return to a visible tab, every 30 seconds while visible, and explicit Refresh dashboard.
- Retry refreshes both datasets. Changing the chart period remains supported.
- Count active requests by excluding COMPLETED and CANCELLED, retaining existing archive/verification-record filters.
- Request `active=true` so filtering happens in PostgreSQL before pagination. Other request-list callers retain their existing behavior.
- Show the active total in the preview badge while keeping the eight-row display limit.
- Preserve exact-decimal totals, posted-payment rules, draft/demo exclusion, financial immutability and existing permissions. No approval stages, migrations or financial backfills were added.

## Verification so far

- Failing browser reproduction saved locally in `.tmp/bug-report-review/bug-01-before.log` before application edits.
- `node scripts/verify-dashboard-refresh.mjs`: five real-component browser groups pass: focus-driven totals/chart/collection/request changes; explicit refresh and selected period; automatic refresh; failure/retry of both datasets; desktop/tablet/mobile in both themes. These use intercepted synthetic responses and are not database-persistence proof.
- 98 existing tests pass. Standalone TypeScript and lint pass; the production build and PDF asset packaging passed. Final staging checks remain required before commit.
- Changed UI detector: no findings. Screenshot evidence is local and ignored.
- User approval was received on 17 December 2026. Created only `aia-bugfix-qa` / `aia_bugfix_qa`, migrated its empty schema and created a synthetic Admin. Existing containers, source environment files and the remote database were unchanged. The new target and private credentials remain ignored and retained for inspection.
- `node scripts/verify-dashboard-live.mjs` passed six groups using real browser credential login and real PostgreSQL/API responses, with no interception: draft exclusion/committed sale totals and chart; active/closed request filtering; partial/full/idempotent payments and collection status; overpayment rejection; manual completion/count/list/reload; 7/30/90-day periods, light/dark desktop/mobile, private no-store responses and anonymous API denial. No page exceptions, unexpected console errors or 5xx responses occurred.
- The live test fixture initially omitted the existing optimistic-concurrency timestamp for manual completion. The API correctly returned 409; the fixture now supplies `expectedUpdatedAt`. No application guard was weakened.
- Test sales were created as explicit isolated ledger fixtures; this verifies Dashboard reading them, not the separate order-entry UI reported in issue 10.

## Next steps and review boundary

The explicit target approval was used to provision the new test container. For a fresh approved target, provision with `node scripts/bugfix-qa.mjs provision-approved-target`, start the built app with `node scripts/bugfix-qa.mjs run-app`, then run `node scripts/verify-dashboard-live.mjs`. Do not point this script at a remote or existing business database.

Complete the correctness/security/spec review against `7897ed9`, resolve findings, confirm all required checks, commit only issue 1 and its evidence/infrastructure, push this feature branch and verify its exact remote SHA. Record the result before proceeding to issue 2.

## Code review checkpoint (before live-database gate)

- Traced server-rendered seeding through `app/admin/[[...section]]/page.tsx`, Workspace seed lifetime, `ConnectedDashboard`, `useRemote`, `/api/admin/dashboard`, and the aggregate queries.
- Confirmed the request predicate is applied before pagination, the normal historical list remains unchanged, and dashboard/request routes retain session, role and private no-store response guards.
- Checked refresh listener/timer cleanup, hidden-tab suppression, cancellation of stale fetches, period selection, reload and retry of both datasets. The component regression demonstrated the old seed remaining stale before the fix and passed five check groups afterward.
- Inspected desktop light and mobile dark screenshots. No page exceptions or unexpected console errors occurred in the passing component run; UI detector found no new issues.
- Production build, PDF packaging, all 98 tests, standalone TypeScript and lint passed. Test-target and real-database verification helpers pass syntax checks; provisioning and all six live helper groups have since passed on the explicitly approved target.
- No outstanding application correctness/security/spec finding in the reviewed issue-1 diff. Verdict after persisted-data/browser verification: Ship issue 1. Final staging and exact remote-ref verification remain publication checks.
- No qualifying Next.js feedback candidate was found in this pass; the timing adjustments were test-harness fixes, not framework defects.

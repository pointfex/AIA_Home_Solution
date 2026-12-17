# Issue 12 — Customer quotation dashboard

Scope: item 12 from the supplied updated report, pages 9–10. The report's caching and linkage suggestions are hypotheses; its unrelated cleanup requests are outside this task.

## Findings and changes

The original dashboard fetched once, had no acceptance action, and could display an empty list indefinitely while a customer kept it open. Admin had no working issue/share controls in the current document workspace. Sharing required a verified email even for an explicitly linked phone account. The list also capped totals at 100 grants and counted separate shared revisions as separate quotations.

- Add explicit Issue quotation and Share quotation actions using the existing permissions, origin checks, confirmation, strict validation, numbering and audit paths. Saving alone does not expose a draft. Sharing remains an explicit access grant.
- An explicitly linked active customer account without verified email can receive a grant when its normalized phone matches the issued contact snapshot. Email-only matching still requires email verification; conflicting linked-recipient email is rejected. Staff, mixed business roles and disabled users cannot receive customer grants.
- Return the latest authorized shared revision per quotation, exclude archived/revoked documents, and count the full authorized metadata list. A new unshared revision stays private; an older shared offer cannot be accepted once replaced.
- Refresh while visible every 30 seconds, on focus/visibility return, after acceptance and through a manual refresh button. Failed refreshes identify the stale display and retain the last list; expired sessions clear displayed quotations/previews.
- Accept only an active grant for the current issued, non-archived and unexpired offer. Acceptance is transactional, audited and idempotent. Counts reload after acceptance, and action errors survive the subsequent background refresh.

## Database change and approval

The first real direct-issuance test returned 503. PostgreSQL's `aia_check_quote_issue` still required a matching ApprovalRecord, despite the partial application change allowing direct issue.

`20261217000000_direct_quotation_issue` replaces only that trigger function, removing the separate approval-record requirement. Stored-line subtotal/tax checks, issued-content/line immutability, current-version pointer constraints, numbering and append-only history stay enforced. No approval row is fabricated, no record is removed, and the legacy approval endpoints/history remain compatible. The offline English baseline proposal and its migration-count assertion are synchronized with this new migration.

On 17 December 2026, after a Bengali explanation, the user approved applying this migration **only** to the existing isolated QA database (`aia_bugfix_qa`, loopback port 55439). The runner verified its container label and asserted this was the only pending migration before applying it. No production migration or deployment was approved or performed. A later release must apply this migration to its target with explicit approval before exposing direct issuance.

## Verification

`scripts/verify-customer-quotations.mjs` exercises real Admin/customer browsers, API handlers and PostgreSQL on the approved isolated target, without intercepted business responses. It covers issue/share without ApprovalRecords, privacy before sharing, preview/acceptance, ownership/origin/strict-input denial, idempotency, shared revision replacement, revoke/archive, actual 30-second refresh, reload, both themes/mobile, phone-linked accounts, recipient mismatches, expiration, offline retry and session expiration. Transactional negative checks verify the preserved financial and immutable-content triggers.

Final verification results are recorded with issue 13 in `13-customer-profile.md`. Local test artifacts stay in ignored `.tmp/bug-report-review/bug-12/`. The production site and its existing quotations have not been changed or backfilled.

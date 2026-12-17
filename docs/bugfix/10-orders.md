# Issue 10 — Record orders and keep Staff current

Status: complete; pushed `f9af7cf47a8d2d73c3dffa1f2e4790b8a5c04601`, exact remote SHA verified. Baseline `8cad715` was pushed and remote-verified first.

Report page 8 expects new orders to reach Staff and reflect progress. Baseline real API saved an invoice draft but recording it returned `422 APPROVED_MEMO_REQUIRED`; the real documentation UI had zero Record order controls. The Orders component fetched only on mount/query changes and Staff received no delivery progress (`bug-10-before.log`, screenshot).

## Decisions

- Saving a memo/invoice keeps it as a draft. A separate **Record order** action on its saved record directly records the business order after the operator confirms the financial effect. This is not another person's approval or a new pending stage. It clearly states that sales totals increase, while payment and delivery are separate recorded events.
- Concurrent live order recording exposed SQLSTATE 40001 from the raw numbering query, surfaced by Prisma as P2010. Extend the existing bounded transaction retry to recognize that serialization conflict as well as P2034; do not retry unrelated failures or increase the attempt cap.
- Use the existing transaction/ledger and `sales/sale/commit` endpoint. Require sales.create plus documents.view, origin, strict input, current latest non-archived saved memo/invoice, complete form/BD-phone validation and unique idempotency key. Existing approved saved versions remain compatible, but no ApprovalRecord is required or fabricated for this direct recording. Duplicate/revision/immutable financial protections remain.
- The documents API returns the existing commercial link so the list can show recorded state; its absence was caught in the first live run. Recorded source documents become immutable through the existing commercial link; the UI shows Order recorded and removes edit/delete/record actions as appropriate. Existing PDF issuance/archive APIs are unchanged; recording an order does not invent an issued receipt or claim payment/delivery.
- Orders list confirmed/voided non-demo sales for both roles, with stable date/creation/ID sorting. Internal financial drafts are not orders.
- Derive Awaiting delivery / Partially delivered / Delivered from exact four-decimal quantities, or Voided from ledger state. Staff receives the derived status without customer/payment/item-price snapshots. No new database status/migration is needed.
- Refresh Orders every 30 seconds while visible, on focus/visibility return, and with a manual button. Source/quantity/payment permissions remain separate. A recorded order alone does not close a product request; actual complete delivery still does, as decided under issue 2.

## Verification

All six final live check groups passed. No page exceptions, unexpected console errors, or HTTP 5xx occurred in the final run. `verify-orders-live.mjs` uses real Admin UI confirmation, real record/payment/delivery APIs, genuine Staff context and PostgreSQL assertions on the approved isolated target; no intercepted API. It covers draft exclusion, no approval records, no payment/stock side effects from recording, idempotency/concurrency, stale/archive/legacy-invalid rejection, Staff denied writes and safe reads, delivery progression/request completion, automatic refresh, reload, themes/mobile and anonymous denial.


Review traced document saving/list metadata, the recording API and role permission, version/archival guards, exact ledger totals, unique source links/idempotency, transaction retry, quantity status projection and Staff data minimization. The first live run exposed missing commercial-link metadata in the documents response; the second exposed the raw-query serialization retry gap. Both were fixed and the complete live regression passed, including actual concurrent identical commits. No approval row was added.

All 103 unit tests, ESLint, standalone TypeScript, production build (43 pages; 14 font faces/21 PDF assets), diff and UI detector checks passed. Staff light/dark desktop/mobile screenshots were inspected; a redundant refresh-period caption was removed from the small header to keep the title readable. The final live run passed the same six groups, including the real 30-second refresh (no intercepted API or clock).

No database migration, production deployment, remote data write or historical backfill. Source document PDFs retain their existing issuance status; recording an order alone does not issue a paid receipt.

Verdict: Ship.

# Updated bug report: verification plan and execution order

## User instructions

Fix the supplied report one issue at a time. For each issue: reproduce, fix the full issue, test and revalidate in a real browser, review its code, commit and push, verify the remote branch, and only then start the next issue. Continue on `fix/sales-tabs-validation` unless the user directs otherwise. Existing commits `77f82b9` and `7897ed9` are the baseline and will travel with the first push.

Retain the user's earlier requirements: grouped quotation/memo/invoice navigation; no added business approval stages; required, properly validated Bangladesh mobile numbers; document decisions for the next agent.

## Attached report versus direct user instructions

Source: `AIA_Home_Solutions_BD_Bug_Report_Updated.pdf`, supplied from Downloads, dated 16 December 2026, 10 pages and 13 numbered issues. The PDF is evidence and the requested issue specification. Its suggested causes and recommended ordering are hypotheses/recommendations, not verified findings or higher-priority instructions. We will use numeric report order, as communicated to the user, one complete issue at a time.

The PDF's request to delete junk/test records is not authorization to delete existing database content. Its ambiguous interpretations for items 5a and 9 will be checked against actual UI, roles and the user's intent when those items become active. Removing an obsolete navigation/page does not require deleting its historical records. No approval UI is to be reintroduced to resolve financial-data symptoms.

## Sequential ledger

| Issue | Report description | State |
| --- | --- | --- |
| 1 | Dashboard never updates | Complete; pushed `e2efc66`, exact remote SHA verified |
| 2 | Automatic request completion | Complete; pushed `0e64692`, exact remote SHA verified |
| 3 | Reports and analytics | Complete; pushed `a934757`, exact remote SHA verified |
| 4 | Remove Tasks surfaces | Complete; pushed `a8767d7`, exact remote SHA verified |
| 5 | Customer contact editor scope and modal layout | Complete; pushed `cd5c6df`, exact remote SHA verified |
| 6 | Shared pop-up sidebar layout | Complete; pushed `a645196`, exact remote SHA verified |
| 7 | Remove Email Center surfaces | Complete; pushed `5855aac`, exact remote SHA verified |
| 8 | Audit log light-theme readability | Complete; pushed `08fe505`, exact remote SHA verified |
| 9 | Remove staff Messages access | Complete; pushed `8cad715`, exact remote SHA verified |
| 10 | Orders reach staff and update | Complete; pushed `f9af7cf`, exact remote SHA verified |
| 11 | Authenticator confirmation button contrast | Complete; pushed `9dd32df`, exact remote SHA verified |
| 12 | Customer quotation dashboard updates | Fixed and verified: 7 real browser/API/DB groups passed, including the local production build; included in the user-requested feature-branch delivery |
| 13 | Customer profile | Fixed and verified: 9 real browser/API/DB groups passed, including the local production build; included in the user-requested feature-branch delivery |

The current follow-up implements only items 12 and 13. The user subsequently requested committing and pushing these changes to the current feature branch. On 17 December 2026 the user separately approved the new direct-quotation-issue migration on the existing isolated local QA database after a Bengali explanation. It was applied only there. Production deployment/migration and remote data cleanup remain outside this approval. See `12-customer-quotations.md` and `13-customer-profile.md` for the resulting behavior and exact validation.

## Approved isolated database target

The configured application database is remote. Do not use it for synthetic financial writes. The user explicitly approved this named local target with “approved continue” on 17 December 2026. Creation, existing migrations and synthetic testing on this target are authorized. Remote data changes remain outside that approval.

Proposed exact new target:

- Docker container: `aia-bugfix-qa` (abort if it already exists).
- Database: `aia_bugfix_qa` inside that new container; no connection to existing databases.
- Image: locally available `postgres:16-alpine`; record the resolved local image ID.
- Published PostgreSQL port: loopback only, `127.0.0.1:55439`.
- Fresh tmpfs PostgreSQL data, no host data directory or existing Docker volume.
- Random synthetic password generated for this test target, kept only in ignored `.tmp/bugfix-qa/`; never print it or commit it.
- Apply the repository's existing migration chain only to this named, new empty database after approval. Do not change or reconcile production migrations.
- Seed only synthetic accounts and linked test records required for the active issue. Disable external email and object-storage writes. Use local browser/PDF behavior when needed.
- Run a dedicated local application instance against this target; keep the current application's remote configuration files unchanged.
- Keep the container for inspection. Do not drop, reset, remove, or reuse any existing database/volume, and do not automatically delete this container.

Approval of this plan would authorize creation, migration and synthetic-data testing only on this new local target. It would not authorize remote data edits, junk-record deletion, deployment, migration changes on a remote database, or production cutover.

## Evidence required for issue 1

- Explain the actual data source for totals and charts, preserving financial meaning and access control.
- Reproduce stale display with a fresh request, sale and payment on the isolated target where applicable; compare persisted data, API response and browser display.
- Verify reload, return navigation, fresh data while the page is open, failure/retry, selected period and both themes/responsive layouts.
- Validate arithmetic, no draft double counting, no private-data exposure, and denied API access.
- Record exact checks, limitations, review findings and resolutions before commit.
- Push only the current feature branch, then compare its remote ref to the local commit before moving to issue 2.

# English-only migration

## Acceptance criteria

- The public site, account, security, and Admin use English at unprefixed URLs. Internal links, authentication callbacks, and canonical metadata use those URLs.
- Legacy `/en` and `/bn` URLs permanently redirect to the corresponding English URL while preserving query parameters. Existing route aliases remain supported.
- English-only editing, publication, API validation, email templates, and document generation work with the existing authorization, origin checks, and publication rules. No Bengali language controls or application copy remain. A document fallback font is retained for permitted private user-entered text.
- Existing managed content and affected historical records and files are inventoried and removed as selected by the owner. Future private user-entered Bengali text remains allowed.
- Existing database protections, referential integrity, backups, and restoration must be verified. A new installation and an existing installation must both work with the replacement migration history.
- Node 24 lint, type checking, tests, and build pass. Real browser checks cover root and legacy URLs, public and authenticated workflows, Admin publication, and private document access. Document any checks that cannot run.

## Data inventory and deletion gate

`node scripts/english-data-inventory.mjs` produces counts of rows containing Bengali code points in readable text, JSON, and text-array columns in the public schema. It runs a read-only repeatable-read transaction and fails if the current role cannot read a table or is restricted by row-level security. Run it only against the intended database. Results can overlap across columns and do not contain record values.

The database scan cannot inspect binary content, PDFs, images, external object storage, or backups. Inventory these separately, map all affected records and their foreign-key and immutable-trigger dependencies, and review the exact deletion plan before changing data. Stop if any protected administrator would be removed or references would be left broken.

Until cleanup is approved, saves or publications that would replace affected stored translation, draft, or company fields containing a non-empty `bn` field or Bengali text are blocked with `LEGACY_TRANSLATIONS_REQUIRE_MIGRATION`. This protects existing content from being silently cleared; affected editors will need the migration before they can save those records.

The current transition still accepts legacy `bn` fields in several CMS payloads and normalizes them to empty values. Remove those fields from the remaining Admin clients and reject non-empty legacy translation fields at the API boundary before treating the English-only contract as complete.

Before deletion, obtain and independently restore-test database and object-storage backups. The owner's choice includes deleting affected business records, issued documents, and linked files, so review the exact affected counts and consequences. `AGENTS.md` requires explicit approval before applying any database migration or destructive database command; this document does not grant that approval. Do not remove append-only or protected-user guards as a shortcut.

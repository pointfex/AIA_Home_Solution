# English-only migration

## Acceptance criteria

- The public site, account, security, and Admin use English at unprefixed URLs. Internal links, authentication callbacks, and canonical metadata use those URLs.
- Legacy `/en` and `/bn` URLs permanently redirect to the corresponding English URL while preserving query parameters. Existing route aliases remain supported.
- English-only editing, publication, API validation, email templates, and document generation work with the existing authorization, origin checks, and publication rules. No Bengali language controls or application copy remain. A document fallback font is retained for permitted private user-entered text.
- Existing managed content and affected historical records and files are inventoried and removed as selected by the owner. Future private user-entered Bengali text remains allowed.
- Existing database protections, referential integrity, backups, and restoration must be verified. A new installation and an existing installation must both work with the replacement migration history.
- Node 24 lint, type checking, tests, and build pass. Real browser checks cover root and legacy URLs, public and authenticated workflows, Admin publication, and private document access. Document any checks that cannot run.

`AIA_TEST_BASE=http://localhost:3000 node scripts/verify-english-routing.mjs` checks representative legacy redirects against a running local server without database writes. It does not replace authenticated browser checks. `scripts/phase-b-portal-test.mjs` has been updated for English-only routes but has not been run against the migrated application; its database-writing workflow requires the separately approved isolated-database setup and clean English-only fixture data.

## Data inventory and deletion gate

`node scripts/english-data-inventory.mjs` produces counts of rows containing Bengali code points in readable text, JSON, and text-array columns in the public schema. It also separately counts exact `bn` values in scanned columns named `locale`; unsupported types such as enums are not included. The full inventory has not yet been exercised against the target database. It runs a read-only repeatable-read transaction and fails if the current role cannot read a table or is restricted by row-level security. Run it only against the intended database. Results can overlap across columns and do not contain record values.

The separate JSON-key count identifies rows containing a `bn` key at any depth, including keys with empty or null values. It is a candidate count, not a count of records to delete. The recursive path follows PostgreSQL's [JSON path semantics](https://www.postgresql.org/docs/current/functions-json.html) and was checked using read-only literal queries in an in-memory PostgreSQL engine. A `json` value that PostgreSQL cannot cast to `jsonb` makes the scan fail closed.

This scan is not a complete inventory of Bengali records: locale values stored under other column names, unsupported types, and content outside the public schema are not covered by the separate locale and JSON-key counts. Before approving a deletion plan, inspect legacy translation keys and other locale-coded records, and reconcile those results with the character scan and dependency and file inventories. A zero count is not evidence that cleanup is complete.

The database scan cannot inspect binary content, PDFs, images, external object storage, or backups. Inventory these separately, map all affected records and their foreign-key and immutable-trigger dependencies, and review the exact deletion plan before changing data. Stop if any protected administrator would be removed or references would be left broken.

Until cleanup is approved, saves or publications that would replace affected stored translation, draft, or company fields containing a non-empty `bn` field or Bengali text are blocked with `LEGACY_TRANSLATIONS_REQUIRE_MIGRATION`. This protects existing content from being silently cleared; affected editors will need the migration before they can save those records.

Admin CMS requests omit legacy `bn` fields, and the public-content write endpoints reject non-empty legacy translations. Existing stored drafts remain protected by the migration guard. Other legacy storage shapes still need the separately reviewed data migration.

## Baseline proposal

`prisma/proposals/english-only-baseline.sql` is an inactive proposal assembled from the current 11 migration files in order. It retains their SQL and transaction boundaries and changes only the credit-note locale constraint for new installations. `scripts/english-baseline.test.mjs` checks that relationship and fails if the active chain changes. The retained transaction boundaries can leave partial state if execution fails; atomicity and recovery are unverified. SQL parsing alone cannot prove that the proposal runs or preserves triggers, permissions, row security, and data behavior.

Before replacing the active history, obtain approval to test migrations in disposable databases. Verify a fresh installation, compare its schema and security objects with the current chain, and verify a restored copy of an existing installation. Design and review the existing database's Prisma history reconciliation separately; do not apply the baseline to an existing database. Keep the current migration chain until both paths and rollback are verified.

### Proposed existing-database reconciliation

Prisma 6 documents [squashing production migrations](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/squashing-migrations): the replacement is marked applied for existing databases, while their old `_prisma_migrations` rows remain. Its generated schema diff does not retain custom SQL, so this project's triggers, RLS, revokes, and functions require separate comparison. The following is a rehearsal plan, not an approved release procedure:

1. Freeze application writes and migration changes. Record the exact target identity, applied migration names and checksums, failed or pending migrations, and a verified database and object backup. Stop on any mismatch with the committed chain.
2. After separate approval for isolated migration testing, build two disposable installations: one with the existing chain and one with the proposed baseline as `000000000000_english_baseline`. Compare schema, indexes, constraints, functions, triggers, policies, RLS flags, grants, sequence state, and application behavior using representative application and migration roles. The English-only credit-note constraint is the one expected schema difference. Run Prisma status and deploy checks on both paths and test interruption and recovery; the proposal is not assumed atomic.
3. Restore a verified backup into a third disposable installation. Inventory affected data and its dependencies. The baseline's English-only credit-note constraint differs from an existing installation until the separately approved cleanup and constraint change are complete. Do not mark the baseline applied while the actual database differs from it.
4. In a separate checkout containing the reviewed baseline, use Prisma's `migrate resolve --applied` only on the disposable restored copy after its schema and constraints match. Preserve the old migration records; do not delete or edit `_prisma_migrations` rows. Run the installed Prisma 6 `migrate status` and `migrate deploy` against that copy, verify their actual output and exit codes, and compare the database state and application workflows again. Stop if history divergence or any unexplained difference remains.
5. Update and verify tooling that expects historical names before removing the old files, including `scripts/activate-local-phase-b.mjs`, `scripts/activate-local-mfa.mjs`, `scripts/phase-b-sql-test.mjs`, `scripts/db-check.mjs`, and `scripts/verify-local-release.mjs`. Preserve the currently working chain until replacements pass against both installation paths.
6. Record exact commands, target checks, evidence, recovery steps, and the observed Prisma behavior from the rehearsal. Review those results before asking for any production change. A release requires distinct approval for the actual target, cleanup, constraint change, and history reconciliation; never run the baseline's table-creation SQL on an existing database.

Before deletion, obtain and independently restore-test database and object-storage backups. The owner's choice includes deleting affected business records, issued documents, and linked files, so review the exact affected counts and consequences. `AGENTS.md` requires explicit approval before applying any database migration or destructive database command; this document does not grant that approval. Do not remove append-only or protected-user guards as a shortcut.

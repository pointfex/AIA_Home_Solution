# AIA Home Solutions BD

English-language public catalog and authenticated business management platform for **AIA Home Solutions BD**.

- **Public site**: product/service/project catalog, editorial content, customer requests, careers, light/dark themes.
- **Business workspace** (`/[lang]/admin`): RBAC-protected products, inventory, quotations, sales memos, payments, returns, customers, reports, audit logs, media, and PDF document archival.
- **Security**: phone-first sign-in, optional Google OAuth, server-enforced role tiers, and TOTP confirmation on protected Administration writes and administrator password changes.

## Tech Stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, `cacheComponents`, `proxy.ts`), React 19.3, TypeScript 5 |
| Styling | Tailwind CSS v4 + custom CSS layers in `app/*.css` |
| Data & auth | PostgreSQL, Prisma 6.19.3, Better Auth 1.7 (`twoFactor`), Zod 4 |
| Media & documents | S3-compatible storage (Cloudflare R2), `sharp`, `qrcode`, `playwright-core` (A4 PDFs) |
| Email | Resend (queue + webhook + worker) |
| Tooling | pnpm 12.16.1, Node 22.18+ or 24.7+, ESLint 9 |

## Prerequisites

- Node.js **22.18+** in the 22.x series or **24.7+** in the 24.x series. CI uses Node 24. Password verification uses the native Argon2id implementation when available and the portable implementation otherwise.
- pnpm **12.16.1** (via Corepack: `corepack enable`)
- Docker (for the local PostgreSQL service)

## Getting Started

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local    # fill in the local database and auth values
docker compose --env-file .env.local up -d postgres   # local PostgreSQL on 127.0.0.1
pnpm db:generate
node --env-file=.env.local node_modules/prisma/build/index.js migrate deploy
node --env-file=.env.local prisma/seed-catalog-taxonomy.ts
pnpm dev
```

Open <http://localhost:3000>. The proxy redirects to `/en` and redirects legacy `/bn` URLs to their English equivalents. The seed adds missing official categories and preserves existing category records. Run migrations and the seed only against the intended database.

> Don't run `docker compose up` against an existing development database unless you intend to recreate the service, and never remove the `aia-home-solution-bd-postgres-data` volume without a backup.

## Environment Variables

Copy [.env.example](.env.example); never commit `.env`, `.env.local`, or other secrets.

| Group | Variables |
| --- | --- |
| Database | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL`, `DIRECT_URL` |
| Auth / business | `AIA_BUSINESS_ENABLED`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AIA_MFA_ENABLED`, `AIA_PRODUCTION_AUTH_VERIFIED`, `AIA_TRUSTED_IP_HEADER` |
| Root bootstrap (CLI-only) | `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PHONE` (used only by `scripts/provision-root.mjs`) |
| Storage | `AIA_STORAGE_DRIVER`, `AIA_STORAGE_PRIVATE_VERIFIED`, `AIA_S3_BUCKET`, `AIA_S3_ENDPOINT`, `AIA_S3_REGION`, `AIA_S3_PATH_STYLE`, `AIA_S3_ACCESS_KEY_ID`, `AIA_S3_SECRET_ACCESS_KEY` |
| PDF | `AIA_PDF_BROWSER_WS`, `AIA_PDF_EXECUTABLE` |
| Email | `AIA_EMAIL_PROVIDER`, `AIA_EMAIL_SENDING_ENABLED`, `AIA_EMAIL_PROVIDER_VERIFIED`, `AIA_EMAIL_FROM`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `AIA_EMAIL_WORKER_SECRET` |

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Dev server (cache in `.next/dev`) |
| `pnpm build` / `pnpm start` | Production build (Prisma generate, Next build, PDF asset packaging) / serve |
| `pnpm lint` | ESLint |
| `pnpm exec tsc --noEmit` | Type check |
| `pnpm test` | All 7 `node --test` suites |
| `pnpm db:generate` / `db:migrate` / `db:deploy` / `db:studio` | Prisma client, dev migration, deploy migrations, Studio |
| `pnpm db:check` | Non-destructive DB connectivity check |
| `pnpm db:backup` | `pg_dump` into ignored `backups/` |
| `pnpm db:restore:test <dump>` | Restore into an isolated throwaway container (needs approval) |
| `pnpm db:restore:check` | Mock-only restore safety tests (Node 22+ OK) |
| `pnpm demo:plan` | Print demo-seed fixture counts (no DB connection) |

## Project Structure

```
proxy.ts            English canonical routing and legacy redirects
app/[lang]/         Localized pages: public, login, onboarding, security, account, admin
app/api/            auth proxy, admin dispatcher, security, onboarding, portal, requests, careers, media, email
components/         site/, auth/, admin/, ui/
lib/business/       Pure domain logic (finance, documents, access, policy, TOTP, reports)
lib/server/         server-only auth, RBAC, MFA, CMS, catalog, storage, email queue
prisma/             schema.prisma and migrations
scripts/            Tests, DB tools, verification scripts
docs/               Architecture, deployment, database, status and changelog
```

## Access and step-up verification

- Better Auth resolves a phone number or email to a credential account and accepts Google OAuth when configured. Users who sign in with Google complete phone binding before entering the workspace or customer portal.
- The server checks the live session and role for protected requests. The four tiers are `SUPER_ADMIN`, `ADMIN`, `STAFF`, and `CUSTOMER`. The database protects the provisioned Super Admin record. Staff are limited to assigned operational views, and customers use the quotation portal.
- Administrator sign-in does not prompt for TOTP. `SUPER_ADMIN` and `ADMIN` enroll an authenticator and supply a fresh code when saving protected Administration changes, including account management, company settings, and document defaults, or when changing their own passwords. The code is consumed in the same database transaction as the write. Customer password changes require the current password.
- **Admin Profile & Security** (`/[lang]/admin/settings?tab=account` and the Admin account menu) is strictly restricted to `SUPER_ADMIN` and `ADMIN` roles (`STAFF` and `CUSTOMER` receive HTTP `403` and do not see the UI entry point). Eligible administrators can update their `displayName` (`phone` and `email` are read-only and immutable; `PATCH /api/admin/profile` rejects `phone` modifications with `403 PHONE_IMMUTABLE`), change their password with their current password plus a fresh 6-digit MFA code (revoking other active sessions), and rotate their TOTP authenticator with their current 6-digit MFA code (generating a new QR code, setup key, and recovery codes, and committing only after verifying a code from the new app so cancelling mid-rotation never locks out the account).
- Initial authenticator enrollment (`/[lang]/security/mfa-setup`) hides the password step once the QR code, setup key, and recovery codes are generated, and renders recovery codes in a responsive wrap-safe grid across mobile and desktop themes.
- The public storefront reads published catalog data, verified reviews, and approved editorial records. Empty views remain empty when no published records match.

## Verification

```bash
pnpm db:generate
pnpm tsc --noEmit
pnpm lint
pnpm test
pnpm build
pnpm audit --audit-level low
```

The pull-request workflow uses an unreachable placeholder database and disables the business feature for the production build. Use a disposable PostgreSQL database for authenticated integration checks. With a local server running, `node scripts/verify-header-navigation.mjs` checks the header and footer at 320, 375, 1024, and 1440 pixels. Set `AIA_TEST_BASE` for a different loopback URL or `AIA_TEST_CHROME` for an installed Chrome executable.

## Engineering Notes

- Pages reading `headers()`, `cookies()`, or runtime env flags must call `await connection()` inside a `<Suspense>`-wrapped child (see `app/[lang]/login/page.tsx`).
- Mutating API handlers must call `requireOrigin(request)` and validate with Zod `.strict()` schemas.
- Keep `suppressHydrationWarning` on `<html>` and `<body>` in `app/[lang]/layout.tsx`.
- Next.js 16 differs from older versions; consult `node_modules/next/dist/docs/` before using its APIs.
- Before committing: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build` for source or config changes. On the `dev` branch, update [docs/dev-changelog.md](docs/dev-changelog.md).

## Documentation

- [Dev changelog](docs/dev-changelog.md) · [Phase B status](docs/phase-b-status.md) · [Release checklist](docs/phase-b-release-checklist.md)
- [Database & backups](docs/database.md) · [Data store plan](docs/data-store-logic.md)
- [Docker / Dokploy deployment](docs/deployment.md) · [Vercel preview preparation](docs/vercel-preview-preparation.md)
- [Final release readiness](docs/final-release-readiness.md) · [Product blueprint](docs/product-blueprint.md)
- History: [Phase A](docs/phase-a-report.md), [Phase A.1](docs/phase-a1-report.md)

## Deployment

Docker (standalone output via `BUILD_STANDALONE=1`) and Vercel (native Next.js output) are supported; see the deployment docs above. Automatic Git deployments are disabled in [vercel.json](vercel.json) until a reviewed release workflow is approved. Don't apply production migrations or destructive DB commands without explicit approval.

### Vercel + Supabase Checklist
1. **Runtime & Package Manager**: Pin Node `24.x` and set `ENABLE_EXPERIMENTAL_COREPACK=1` in Vercel project settings so `pnpm@12.16.1` runs `prisma generate && next build && node scripts/package-pdf-assets.mjs`. Leave `BUILD_STANDALONE` unset on Vercel (Prisma automatically targets `rhel-openssl-3.0.x` on Vercel and `debian-openssl-3.0.x` in Docker; set `PRISMA_CLI_BINARY_TARGETS` only if sharing a local build across mismatched Linux OpenSSL distros).
2. **Supabase URLs**: Set `DATABASE_URL` to the Supabase **Transaction pooler** (`:6543/postgres?pgbouncer=true`) and `DIRECT_URL` to the **Session pooler** (`:5432/postgres`), URL-encoding reserved password characters (such as `@` → `%40`).
3. **Auth & MFA**: Set `BETTER_AUTH_URL` to the canonical `https://` production origin (non-HTTPS URLs outside loopback fail closed), a random 32+ byte `BETTER_AUTH_SECRET`, `AIA_BUSINESS_ENABLED=true`, and `AIA_MFA_ENABLED=true`.
4. **Migrations & Super Admin Bootstrap**: From a trusted operator shell against the target database, run `prisma migrate deploy` (uses `DIRECT_URL`), then run `node --env-file=.env.local scripts/provision-root.mjs` once with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PHONE` set, complete onboarding + TOTP MFA enrollment, and delete the local `.onboarding/` directory immediately.

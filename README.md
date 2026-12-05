# AIA Home Solutions BD

Bilingual (`en` / `bn`) public catalog and authenticated business management platform for **AIA Home Solutions BD**.

- **Public site**: product/service/project catalog, editorial content, customer requests, careers, light/dark themes.
- **Business workspace** (`/[lang]/admin`): RBAC-protected products, inventory, quotations, sales memos, payments, returns, customers, reports, audit logs, media, and PDF document archival.
- **Security**: Better Auth with TOTP two-factor (mandatory for Root/`SUPER_ADMIN`), recent-reauth for sensitive actions, strict Zod validation, origin checks on all mutations.

## Tech Stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, `cacheComponents`, `proxy.ts`), React 19.3, TypeScript 5 |
| Styling | Tailwind CSS v4 + custom CSS layers in `app/*.css` |
| Data & auth | PostgreSQL, Prisma 6.19, Better Auth 1.7 (`twoFactor`), Zod 4 |
| Media & documents | S3-compatible storage (Cloudflare R2), `sharp`, `qrcode`, `playwright-core` (A4 PDFs) |
| Email | Resend (queue + webhook + worker) |
| Tooling | pnpm 12.16.1, Node 24.x, ESLint 9 |

## Prerequisites

- Node.js **24.x** (required for the tests that import `.ts` directly)
- pnpm **12.16.1** (via Corepack: `corepack enable`)
- Docker (for the local PostgreSQL service)

## Getting Started

```bash
pnpm install
cp .env.example .env          # then fill in values (see below)
docker compose --env-file .env up -d postgres   # local PostgreSQL on 127.0.0.1
pnpm db:generate
pnpm db:deploy                # apply existing migrations
pnpm dev
```

Open <http://localhost:3000>. The proxy redirects to `/en` or `/bn`.

> Don't run `docker compose up` against an existing development database unless you intend to recreate the service, and never remove the `aia-home-solution-bd-postgres-data` volume without a backup.

## Environment Variables

Copy [.env.example](.env.example); never commit `.env`, `.env.local`, or other secrets.

| Group | Variables |
| --- | --- |
| Database | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL`, `DIRECT_URL` |
| Auth / business | `AIA_BUSINESS_ENABLED`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `AIA_MFA_ENABLED`, `AIA_PRODUCTION_AUTH_VERIFIED`, `AIA_TRUSTED_IP_HEADER` |
| Storage | `AIA_STORAGE_DRIVER`, `AIA_STORAGE_PRIVATE_VERIFIED` |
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
proxy.ts            Locale routing (/en, /bn)
app/[lang]/         Localized pages: public, login, onboarding, security, account, admin
app/api/            auth proxy, admin dispatcher, security, onboarding, portal, requests, careers, media, email
components/         site/, auth/, admin/, ui/
lib/business/       Pure domain logic (finance, documents, access, policy, TOTP, reports)
lib/server/         server-only auth, RBAC, MFA, CMS, catalog, storage, email queue
prisma/             schema.prisma and migrations
scripts/            Tests, DB tools, verification scripts
docs/               Architecture, deployment, database, status and changelog
```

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

Docker (standalone output) and Vercel are supported; see the deployment docs above. Automatic Git deployments are disabled until a reviewed release workflow is approved. Don't apply production migrations or destructive DB commands without explicit approval.

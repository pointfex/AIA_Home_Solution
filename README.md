<div align="center">

# AIA Home Solutions BD

**Version 2.0 · English-Language Public Catalog & RBAC-Protected Business Operations Platform**

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6.19.3-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![pnpm](https://img.shields.io/badge/pnpm-12.16.1-F69220?style=for-the-badge&logo=pnpm&logoColor=white)](https://pnpm.io/)

[Overview](#overview) · [Tech Stack](#tech-stack) · [Quick Start](#quick-start) · [Environment Variables](#environment-variables) · [Project Structure](#project-structure) · [Security & Access](#security--access-control) · [Scripts](#scripts--workflows) · [Deployment](#deployment) · [Documentation](#documentation)

</div>

---

## Overview

**AIA Home Solutions BD** is an English-language public catalog and authenticated business management platform built on Next.js 16.5 and PostgreSQL.

- **Public Storefront (`/`)**: Published product, service, and project catalogs; editorial content; verified customer reviews; customer quotation requests; careers; and adaptive light/dark themes.
- **Business Workspace (`/admin`)**: Role-based management of products, inventory, quotations, sales memos, payments, returns, customers, operational/financial reports, audit logs, media library, and A4 PDF document archival.
- **Customer Portal (`/account`)**: Quotation summary, status, detail and A4 preview for issued quotations shared with the signed-in customer.
- **Security Architecture**: Phone-first sign-in, optional Google OAuth, strict four-tier RBAC (`SUPER_ADMIN`, `ADMIN`, `STAFF`, `CUSTOMER`), and single-use TOTP step-up confirmation on protected Administration writes and administrator password changes.

---

## Tech Stack

| Area | Technology |
| :--- | :--- |
| **Framework** | Next.js 16.5 (App Router, Turbopack, `cacheComponents`, `proxy.ts`), React 19.3, TypeScript 6 |
| **Styling** | Tailwind CSS v4 + custom CSS layers in `app/*.css` |
| **Data & Auth** | PostgreSQL, Prisma 6.19.3, Better Auth 1.7 (`twoFactor`), Zod 4 |
| **Media & Documents** | S3-compatible storage (Cloudflare R2), `sharp`, `qrcode`, `playwright-core` (A4 PDFs) |
| **Email** | Resend (queue + webhook + worker) |
| **Tooling** | pnpm 12.16.1, Node 26 LTS, ESLint 9 |

---

## Homepage and media

The split homepage hero frames its published image or video beside the headline and actions. The public storefront uses Deep Architectural Teal (`#146C75`), Obsidian-Teal (`#0F1E22`), and Crisp White (`#F9FAFB`), with theme-aware surfaces in light and dark mode. [Design system](design.md)

Open **Admin → Homepage** to edit the hero copy, calls to action, YouTube video, fallback image, footer copy, section visibility/order, and Shop by Space cards. Use **Preview homepage draft** to review changes privately and **Publish** to update the storefront. Website CMS modules include separate Projects, Clients, Partners, Customer Reviews, and Certificates editors, plus dedicated Company Pages at `/admin/info/overview`, `/admin/info/about`, `/admin/info/our-team`, `/admin/info/certificate`, `/admin/info/terms`, `/admin/info/privacy`, and `/admin/info/returns`. Repeatable records use compact horizontal rows and popup editors; supported collections persist display order through `ContentEntry.sortOrder`.

Attach images by uploading a JPEG, PNG or WebP up to 3 MB, or by choosing a ready public image from the Media Library. Uploads use `POST /api/media`; CMS records retain stable `/api/media/{id}` URLs, and public reads are permission-checked and limited to approved ready images. Removing an attachment leaves its file in the library. Existing approved internal paths remain supported, and the homepage YouTube setting is saved in CMS JSON without a schema migration.

## Sales documents

Open **Admin → Sales & Finance → Sales Documents** for the Quotations, Sales Memos, and Invoices & Payments tabs. Existing links still open the matching tab. Forms identify invalid fields before saving; a valid Bangladesh mobile number is required and is stored in `+880` format. The grouping adds no approval steps. See [decisions and verification](decision.md) for the selected `fix-issues` changes, validation rules, compatibility boundary and browser-check instructions.

## Prerequisites

- **Node.js**: `26.15.0` (Node 26 LTS, pinned in `.nvmrc`). Password verification uses the native Argon2id implementation when available and the portable implementation otherwise.
- **pnpm**: `12.16.1` using a separately installed Corepack or pnpm.
- **Docker**: Required for running the local PostgreSQL service.

---

## Quick Start

```bash
# 1. Install dependencies
pnpm install --frozen-lockfile

# 2. Configure local environment variables
cp .env.example .env          # fill in local database and auth values

# 3. Start local PostgreSQL on 127.0.0.1
docker compose up -d postgres

# 4. Generate Prisma client, deploy migrations, and seed official categories
pnpm db:generate
pnpm db:deploy # includes ContentEntry.sortOrder for persistent CMS ordering
node --env-file=.env prisma/seed-catalog-taxonomy.ts

# 5. Start the development server
pnpm dev
```

Open **[http://localhost:3000](http://localhost:3000)**. `proxy.ts` permanently redirects legacy `/en` and `/bn` URLs to their unprefixed English equivalents. Migration `20261216120000_content_entry_sort_order` adds `ContentEntry.sortOrder` with a zero default, preserving existing records; `pnpm db:deploy` applies it through Prisma Migrate. The taxonomy seed inserts missing official categories while preserving existing category records. Run migrations and seeds only against the intended database.

> [!CAUTION]
> Don't run `docker compose up` against an existing development database unless you intend to recreate the service, and never remove the `aia-home-solution-bd-postgres-data` volume without a backup.

---

## Environment Variables

For a new checkout, copy [`.env.example`](.env.example) to `.env`. Keep `DATABASE_URL`, `DIRECT_URL` and any Compose settings in `.env` for Prisma and Docker. Next.js can read auth and storage settings from `.env.local`. Define each setting once and keep both files private. See [Cloudflare R2 setup](docs/archive/cloudflare-r2.md) for bucket placement and storage checks.

| Group | Variables |
| :--- | :--- |
| **Database** | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL`, `DIRECT_URL` |
| **Auth / Business** | `AIA_BUSINESS_ENABLED`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AIA_MFA_ENABLED`, `AIA_PRODUCTION_AUTH_VERIFIED`, `AIA_TRUSTED_IP_HEADER` |
| **Root Bootstrap (CLI-only)** | `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PHONE` *(used only by `scripts/provision-root.mjs`)* |
| **Storage** | `AIA_STORAGE_DRIVER`, `AIA_STORAGE_PRIVATE_VERIFIED`, `AIA_S3_BUCKET`, `AIA_S3_ENDPOINT`, `AIA_S3_REGION`, `AIA_S3_PATH_STYLE`, `AIA_S3_ACCESS_KEY_ID`, `AIA_S3_SECRET_ACCESS_KEY` |
| **PDF** | `AIA_PDF_BROWSER_WS`, `AIA_PDF_BROWSER_TOKEN`, `AIA_PDF_EXECUTABLE` |
| **Email** | `AIA_EMAIL_PROVIDER`, `AIA_EMAIL_SENDING_ENABLED`, `AIA_EMAIL_PROVIDER_VERIFIED`, `AIA_EMAIL_FROM`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `AIA_EMAIL_WORKER_SECRET` |

---

## Project Structure

```text
├── proxy.ts            # English canonical routing and legacy redirects
├── app/
│   ├── (public)/      # English storefront routes
│   ├── admin/         # Authenticated workspace routes
│   ├── account/       # Customer portal
│   └── api/            # Auth proxy, admin dispatcher, security, onboarding, portal, requests, careers, media, email
├── components/         # site/, auth/, admin/, ui/
├── lib/
│   ├── business/       # Pure domain logic (finance, documents, access, policy, TOTP, reports)
│   └── server/         # Server-only auth, RBAC, MFA, CMS, catalog, storage, email queue
├── prisma/             # schema.prisma and migrations
├── scripts/            # Tests, DB tools, verification scripts
└── docs/               # Architecture, product specification, and historical archive
```

---

## Security & Access Control

- **Authentication & Phone Binding**: Better Auth resolves a phone number or email to a credential account and accepts Google OAuth when configured. Google sign-in sends `prompt=select_account`. Users who sign in with Google complete phone binding before entering the workspace or customer portal.
- **Role-Based Access Control (RBAC)**: The server validates the live session and role tier (`SUPER_ADMIN`, `ADMIN`, `STAFF`, `CUSTOMER`) on every protected request. The database protects the provisioned `SUPER_ADMIN` record, `STAFF` accounts are restricted to assigned operational views, and `CUSTOMER` accounts use the quotation portal.
- **Transactional TOTP Step-Up Verification**: Super Admin sessions require a verified authenticator. Protected Administration changes and administrator password changes require a fresh 6-digit code. Each code is consumed atomically in the same database transaction as the write. Customer password changes require their current password.
- **Admin Profile & Security (`/admin/settings?tab=account`)**:
  - Strictly restricted to `SUPER_ADMIN` and `ADMIN` roles (`STAFF` and `CUSTOMER` receive HTTP `403` and do not see the UI entry point).
  - Eligible administrators can update `displayName` while `phone` and `email` remain read-only and immutable (`PATCH /api/admin/profile` rejects `phone` modifications with `403 PHONE_IMMUTABLE`).
  - Password changes require the current password plus a fresh 6-digit MFA code and revoke other active sessions.
  - Authenticator rotation requires a current 6-digit MFA code, generates a new QR code, setup key, and recovery codes, and commits only after verifying a code from the new app so cancelling mid-rotation never locks out the account.
- **Initial MFA Enrollment (`/security/mfa-setup`)**: Hides the password step once the QR code, setup key, and recovery codes are generated, rendering recovery codes in a responsive wrap-safe grid across mobile and desktop themes.
- **Public Storefront Integrity**: Reads published catalog data, verified reviews, and approved editorial records, keeping views cleanly empty when no published records match.

---

## Scripts & Workflows

| Command | Purpose |
| :--- | :--- |
| `pnpm dev` | Start dev server (cache in `.next/dev`) |
| `pnpm build` | Run Prisma generate, Next production build, and PDF asset packaging |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Run ESLint 9 |
| `pnpm exec tsc --noEmit` | Run TypeScript type check |
| `pnpm test` | Run the repository test suites |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:migrate` | Create and apply development migration |
| `pnpm db:deploy` | Apply pending migrations to target database |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm db:check` | Run non-destructive DB connectivity check |
| `pnpm db:backup` | Export `pg_dump` backup into ignored `backups/` |
| `pnpm db:restore:test <dump>` | Restore dump into an isolated throwaway container (needs approval) |
| `pnpm db:restore:check` | Run mock-only restore safety tests (Node 22+ OK) |
| `pnpm demo:plan` | Print demo-seed fixture counts (no DB connection) |

---

## Verification & Engineering Standards

Run the full verification suite before committing source or config changes:

```bash
pnpm db:generate
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
pnpm audit --audit-level low
```

- **CI & Layout Verification**: The pull-request workflow uses an unreachable placeholder database and disables the business feature for the production build. Use a disposable PostgreSQL database for authenticated integration checks. With a local server running, `node scripts/verify-header-navigation.mjs` checks the header, footer and hero at `320px`, `375px`, `1024px`, and `1440px` (set `AIA_TEST_BASE` for a different loopback URL or `AIA_TEST_CHROME` for an installed Chrome executable). Set `AIA_TEST_REQUIRE_HERO_VIDEO=true` to require a published video fixture and exercise the background player with its network responses mocked.
- **Engineering Notes**:
  - Pages reading `headers()`, `cookies()`, or runtime env flags must call `await connection()` inside a `<Suspense>`-wrapped child (see `app/login/page.tsx`).
  - Mutating API handlers must call `requireOrigin(request)` and validate payloads with Zod `.strict()` schemas.
  - Keep `suppressHydrationWarning` on `<html>` and `<body>` in `app/layout.tsx`.
  - Next.js 16 differs from older versions; consult `node_modules/next/dist/docs/` before using its APIs.
  - On the `dev` branch, update [`docs/dev-changelog.md`](docs/archive/dev-changelog.md).

---

## Deployment

Docker (standalone output via `BUILD_STANDALONE=1`) and Vercel (native Next.js output) are supported; see the deployment docs below. Automatic Git deployments are disabled in [`vercel.json`](vercel.json) until a reviewed release workflow is approved. Do not apply production migrations or destructive DB commands without explicit approval.

### Vercel + Supabase Checklist

1. **Runtime & Package Manager**: Select Node `26.x` and set `ENABLE_EXPERIMENTAL_COREPACK=1` in Vercel project settings so `pnpm@12.16.1` runs `prisma generate && next build && node scripts/package-pdf-assets.mjs`. Leave `BUILD_STANDALONE` unset on Vercel (Prisma automatically targets `rhel-openssl-3.0.x` on Vercel and `debian-openssl-3.0.x` in Docker; set `PRISMA_CLI_BINARY_TARGETS` only if sharing a local build across mismatched Linux OpenSSL distros).
2. **Supabase URLs**: Set `DATABASE_URL` to the Supabase **Transaction pooler** (`:6543/postgres?pgbouncer=true`) and `DIRECT_URL` to the **Session pooler** (`:5432/postgres`), URL-encoding reserved password characters (such as `@` → `%40`).
3. **Auth & MFA**: Set `BETTER_AUTH_URL` to the canonical `https://` production origin (non-HTTPS URLs outside loopback fail closed), provide a random 32+ byte `BETTER_AUTH_SECRET`, and set `AIA_BUSINESS_ENABLED=true` and `AIA_MFA_ENABLED=true`.
4. **Migrations & Super Admin Bootstrap**: From a trusted operator shell targeting the target database, run `prisma migrate deploy` (uses `DIRECT_URL`), then run `node --env-file=.env.local scripts/provision-root.mjs` once with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PHONE` set, complete onboarding + TOTP MFA enrollment, and delete the local `.onboarding/` directory immediately.

---

### VPS or Docker

Build the repository Dockerfile and run the final `runner` stage. Inject runtime variables through the VPS orchestrator or a private env file. Put the container behind an HTTPS reverse proxy on port 3000. Keep PostgreSQL private and back it up independently. Configure a private R2 bucket and a supported remote Chromium endpoint for archived PDFs. See the [Docker and VPS deployment guide](docs/archive/deployment.md).

## Documentation

- [Design system](design.md)
- [Architecture](docs/architecture.md)
- [Version 2.0 product specification](docs/product-spec-v2.md)
- [Changelog](CHANGELOG.md)
- [Security policy](SECURITY.md)
- [Historical documentation](docs/archive/README.md)

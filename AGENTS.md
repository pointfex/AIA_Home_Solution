# Agent Instructions — AIA Home Solutions BD

## 1. Session Start & Change Tracking

- Before starting work on `dev`, read [docs/dev-changelog.md](docs/dev-changelog.md) to get current branch context, recent invariants, and verification caveats.
- Update [docs/dev-changelog.md](docs/dev-changelog.md) whenever you make or commit meaningful changes on `dev`.
- Historical Phase B release status is documented in [docs/phase-b-status.md](docs/phase-b-status.md).

## 2. Project Overview & Stack

Bilingual (`en` / `bn`) public catalog and authenticated business management platform for **AIA Home Solutions BD**.

- **Framework**: Next.js `16.5.0` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts`), React `19.3.0`, TypeScript `5`
- **Styling**: Tailwind CSS `v4` (`@tailwindcss/turbopack`) + custom CSS layers (`app/globals.css`, `app/refinements.css`, `app/business.css`, `app/branding.css`, `app/admin.css`, `app/public-updates.css`)
- **Database & Auth**: Prisma `6.19.0` (PostgreSQL), Better Auth `1.7.18` (`twoFactor` plugin with TOTP & encrypted backup codes), Zod `4.3.6`
- **Media & Documents**: `@aws-sdk/client-s3`, `sharp`, `qrcode`, `playwright-core` (A4 PDF archival + font trace packaging)
- **Package Manager & Runtime**: `pnpm@12.16.1`, Node `24.x` (see `package.json` `engines` and `.github/workflows/verify.yml`)

## 3. Repository Structure

- `proxy.ts`: Next.js 16 request proxy handling `/en` / `/bn` locale routing (skips `/api`, `_next`, `/images`, static files). Note: Next.js 16 uses `proxy.ts`, not `middleware.ts`.
- `app/[lang]/`: Localized App Router pages (`(public)`, `[[...slug]]`, `login`, `onboarding`, `security`, `account`, `admin`, `admin-preview`, `layout.tsx`, `error.tsx`, `not-found.tsx`).
- `app/api/`:
  - `auth/[...all]/route.ts`: Allowlisted Better Auth proxy stripping session tokens/emails from responses and blocking forbidden 2FA options (`trustDevice`, `method: "otp"`).
  - `admin/[[...path]]/route.ts`: Central RBAC/CRUD/workflow dispatcher (`me`, `dashboard`, `notifications`, `products`, `categories`, `services`, `projects`, `content`, `company`, `roles`, `users`, `staff`, `invitations`, `requests`, `customers`, `quotations`, `documents`, `sales`, `payments`, `payment-methods`, `inventory`, `media`, `reports`, `audit`, `system-status`).
  - `admin/{archive,editorial,media,workflows}/`: Specialized archive, editorial, upload, and workflow routes.
  - `security/{reauth,rotate-mfa}/route.ts`: Recent password+MFA elevation (`aia-sensitive`) and two-phase MFA secret rotation.
  - `onboarding/route.ts`, `portal/`, `requests/`, `careers/`, `media/[id]/`, `email/webhook/`, `internal/email-worker/`.
- `components/`:
  - `site/`: Public storefront, editorial sections, theme initialization/toggle (`floating-tools.tsx`), bilingual copy/providers.
  - `auth/`: `login-panel.tsx`, `onboarding-panel.tsx`, `security-panel.tsx`, `customer-account.tsx`.
  - `admin/`: Workspace shell, `connected-workspace.tsx`, live modules (`live-*.tsx`), `memo-studio.tsx`, `quotation-editor.tsx`.
  - `ui/`: Shared icon/UI primitives.
- `lib/`:
  - `business/`: Pure domain logic (finance, documents, access, policy, validation, TOTP, reporting, returns, email contracts) — imported directly as `.ts` by `scripts/*.test.mjs`.
  - `server/`: `server-only` auth (`auth.ts`), RBAC (`security.ts`), MFA (`mfa-policy.ts`, `sensitive-session.ts`), onboarding, CMS, catalog, commercial, reports, storage, and email queue.
  - `prisma.ts`, `auth-client.ts`, `i18n.ts`, `public-content.ts`, `theme.ts`.
- `prisma/`: `schema.prisma`, `migrations/`, `proposals/`.
- `scripts/`: Unit tests (`*.test.mjs`), schema/browser verification scripts, DB backup/restore tools, `package-pdf-assets.mjs`.
- `docs/`: Architecture, deployment, database, storage plans, and `dev-changelog.md`.

## 4. Common Commands & Environment Notes

```bash
pnpm dev                     # Start local Next.js dev server (writes dev cache to .next/dev)
pnpm build                   # prisma generate && next build && node scripts/package-pdf-assets.mjs
pnpm lint                    # Run ESLint across repository
pnpm exec tsc --noEmit       # Standalone TypeScript check
pnpm test                    # Run all 7 node --test suites (requires Node 24 for direct .ts imports)
pnpm db:generate             # Regenerate Prisma Client
pnpm db:check                # Verify DB connectivity (non-destructive)
pnpm db:backup               # Create local pg_dump backup in backups/
pnpm db:restore:check        # Mock-only DB restore safety tests (works on Node 22+)
```

- **Local shell caveat**: If `pnpm` is missing from a non-interactive `PATH`, check Corepack's cache (`~/.cache/node/corepack/pnpm/12.16.1/pnpm`) or `./node_modules/.bin/{eslint,tsc,next,prisma}`. If `/usr/bin/node` is `<24` without TypeScript strip-types, `scripts/*.test.mjs` files that import `../lib/business/*.ts` directly require Node `24.x` (matching CI in `.github/workflows/verify.yml`); do not rewrite `.test.mjs` imports just to accommodate Node 22.

## 5. Critical Engineering Invariants

1. **Next.js 16.5 `cacheComponents: true` & Dynamic Data**
   - Server Components or pages reading `headers()`, `cookies()`, or runtime `process.env` flags (e.g. `businessEnabled()`, `BETTER_AUTH_*`, `AIA_MFA_ENABLED`) must call `await connection()` (`next/server`) inside a child component wrapped in `<Suspense>` (see `app/[lang]/login/page.tsx` and `app/[lang]/security/page.tsx`).
   - Always check `node_modules/next/dist/docs/` before relying on Next.js APIs that may have breaking changes.

2. **Authentication, Root MFA & RBAC**
   - `principal()` and `authorize()` in `lib/server/security.ts` enforce session lookup with `disableCookieCache: true`, `disabledAt` check, and `mfaProof()` for `SUPER_ADMIN` (`AIA_MFA_ENABLED === "true"` plus `aia-mfa:<sessionId>` verification row).
   - Initial TOTP enrollment must complete through `/api/auth/two-factor/verify-totp` (Better Auth's `verify-backup-code` does not set `twoFactor.verified` or `user.twoFactorEnabled`).
   - Sensitive Root/account operations (user/role mutations, backup code generation, MFA rotation) require `sensitiveSession()` (`aia-sensitive:<sessionId>` via `/api/security/reauth`).
   - All mutating API handlers must call `requireOrigin(request)` and validate input strictly with Zod `.strict()` schemas.

3. **UI, Hydration, Theme & Bilingual Conventions**
   - Keep `suppressHydrationWarning` on both `<html>` and `<body>` in `app/[lang]/layout.tsx` so browser extensions mutating DOM attributes before hydration do not throw React hydration mismatches.
   - Public pages support both `en` and `bn` locales (`lib/i18n.ts`) and light/dark themes (`FloatingTools` re-applies `data-theme` in `useLayoutEffect`).
   - Add `name` attributes to all form inputs. Reuse `.security-panel`, `.security-card`, `.security-actions`, `.security-links`, `.notice`, and `.security-alert` (`app/business.css`) for auth and onboarding surfaces; remember Tailwind v4 Preflight resets `h1` font size unless explicitly styled.

4. **Secrets, Ignored Artifacts & Database Safety**
   - **Never** read out, commit, stage, or copy into Docker images: `.env`, `.env.local`, `cf-r2-cred.txt`, `supabase/`, `.agents/`, `skills-lock.json`, `.onboarding/`, `.media/`, `backups/`, or `.git.zip`. Keep `.gitignore`, `.dockerignore`, and `.vercelignore` synchronized when adding local tooling artifacts.
   - **Never** run destructive DB commands (`prisma migrate reset`, dropping volumes/tables) or apply migrations/production pushes without explicit user approval.

5. **Pre-Commit Checklist**
   - Run `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (on Node 24; at minimum `pnpm db:restore:check` if only Node 22 is available), and `pnpm build` when source/build config changes.
   - For UI/auth/routing changes, verify rendered pages, console/hydration logs, and network responses in a live browser (`next dev` runs cleanly in `.next/dev`).
   - Check `git status` before committing and ensure the Next.js managed blocks below remain untouched.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

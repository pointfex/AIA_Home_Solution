# Version 2.0 architecture

## Application boundaries

The `app/` directory contains Next.js App Router pages and route handlers. `proxy.ts` normalizes legacy locale routes. Public pages read published records through `lib/server/` and pass public fields to storefront components. Authenticated pages resolve a database-backed session and use role-specific workspaces. `components/site/`, `components/auth/`, and `components/admin/` own those surfaces. `lib/business/` contains shared calculation, validation, rendering, and policy code.

PostgreSQL is the system of record. Prisma repositories and transactions enforce document versioning, issuance, inventory adjustments, payments, and audit writes. Browse `prisma/schema.prisma` and `prisma/migrations/` for the active schema. Use `DIRECT_URL` for migrations when the application's connection is pooled.

## Identity and authorization

Better Auth manages credential and Google OAuth sessions. `lib/server/security.ts` resolves the principal and checks permissions for protected routes. Super Admin access requires session-bound MFA proof. Sensitive operations require fresh verification. Customer quotation grants bind access to a user and a specific issued version. Staff navigation and APIs are restricted by server-side role policies.

## Documents and storage

Commercial workflows persist versioned drafts. Issuance records a numbered snapshot. Preview reads the authorized snapshot and the archival route renders it as A4 through Chromium. The renderer embeds approved local assets before printing. The archive stores generated PDFs as private media and reuses an existing archive for the same content and renderer version. Cloudflare R2 is the hosted storage option. Local storage is available for development.

The email subsystem queues work in PostgreSQL and handles delivery through a protected worker and verified provider webhooks. See the [deployment checklist](../README.md#deployment) for runtime configuration and the [security audit](archive/security-audit.md) for reviewed safeguards.

# Cloudflare R2 media storage

The application uses the existing S3 adapter with a private R2 bucket. Images, PDF archives, and resumes remain private in storage. `/api/media/<id>` checks the database status and permissions before reading and verifying the object hash; only explicitly public, ready, unarchived images are anonymously readable. Public image paths remain stable across CMS, product, gallery, branding, cart, and document use.

## Configured local integration

- Bucket: `aia-home-solution-private`, Standard storage in APAC. Cloudflare documents `apac` as the placement hint for Singapore-area workloads and offers no city-specific R2 setting. The S3 signing region stays `auto`. [R2 data location](https://developers.cloudflare.com/r2/reference/data-location/) · [Singapore-region mapping](https://developers.cloudflare.com/r2/reference/partners/snowflake-regions/) · [S3 signing region](https://developers.cloudflare.com/r2/api/s3/api/)
- Public `r2.dev` access is disabled and no custom domains are attached (verified through the Cloudflare API on 2026-12-13).
- An account-owned application token is restricted to object read/write in this bucket. It has no account or bucket administration permissions. R2's standard Object Read & Write permission also permits object deletion; it cannot be described as a put/get-only policy.
- `AIA_STORAGE_DRIVER=s3`, `AIA_STORAGE_PRIVATE_VERIFIED=true`, and `AIA_S3_*` are stored in the ignored, owner-readable `.env.local`. All values remain server-side. `.env.example` documents the names without secrets.
- The existing `aia-home-solution` bucket has public access enabled and was left unchanged. Do not use it for private documents or resumes.

The local environment is configured. For hosting, use dedicated credentials and storage per environment and follow the [Preview release checklist](phase-b-release-checklist.md). The local R2 token permits object deletion, which requires a reviewed exception to the current Preview policy. Never upload a local environment file or copy it into an image. The configured Supabase database uses its Singapore pooler. Prisma reads its TLS-verified connections from `.env`. A read-only check found no existing media records to copy. The local Chromium option applies only with loopback storage.

## PDF rendering with Browser Run

The ignored `.env.local` now contains a [Cloudflare Browser Run CDP endpoint](https://developers.cloudflare.com/browser-run/cdp/playwright/) and a **separate** account-owned token with only `Browser Run Write` permission for this Cloudflare account. The app supplies that token in the WebSocket `Authorization` header. It refuses to send the token to any endpoint except the exact Cloudflare Browser Run CDP path; credentials must never appear in the URL. This is server-only configuration. Cloudflare Browser Run can render from this app without a local browser binary.

For Preview/Production, create separate scoped Browser Run tokens, set `AIA_PDF_BROWSER_WS` and `AIA_PDF_BROWSER_TOKEN` in private hosting environment settings, and verify actual archival on each target. Do not copy the local token into Vercel or Git. A direct live CDP probe generated a valid A4 PDF with a bundled Hind Siliguri font and recoverable Bengali text; this verifies the remote browser service and token, but not the complete application archive route or the future hosted runtime. The route still needs an issued document, authorized user, private R2 write/read, and a target with a 60-second function budget.

## Image handling and caching

Uploads require a same-origin multipart request and `media.create`; public uploads also require `media.publish`. The server bounds the request body, rejects duplicate and unexpected fields, verifies actual JPEG/PNG/WebP signatures, caps decoded pixels and dimensions, rejects animated images, and re-encodes to WebP without metadata. Uploads are limited per authenticated user. UUID object names and conditional writes prevent replacement of an existing object. The S3 adapter and probe share client configuration. The adapter bounds connection time, applies a 20-second request deadline through response streaming, and rejects downloads over 10 MiB. The storage adapter is marked `server-only`.

The shared `components/ui/image.tsx` preserves the normal Next.js image behavior for bundled assets, while serving `/api/media/` images directly. The optimizer only accepts bundled `/images/`, `/branding/`, and `/_next/static/media/` paths. This avoids persistent optimizer copies bypassing later archival or visibility checks. Media and object responses use `private, no-store`; the media route sets `nosniff` and a restrictive CSP. Previously cached optimizer responses from older deployments may need purging at the hosting/CDN layer during rollout.

No bucket CORS or public domain is needed: browsers upload and download through the application's same-origin APIs. Keep public access disabled, including when adding domains later. The verification flag records an operator check; it does not continuously monitor Cloudflare bucket settings.

## Verification

Use the pinned Node 24 runtime and pnpm version:

```sh
pnpm storage:check
pnpm storage:check --write-probe
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

`storage:check` checks configuration and bucket access without writing by default. `--write-probe` retains a tiny randomly named WebP, checks a read-back hash and private cache metadata, then verifies that overwriting its key is rejected. It does not print credentials or change bucket policy. These checks cannot establish bucket privacy; inspect the managed-domain and custom-domain settings separately in Cloudflare.

The branch also has local adapter regression tests. End-to-end verification uses a newly created disposable local PostgreSQL instance and synthetic accounts, with real R2 objects; it does not write to the business database. Test images and the storage probe are intentionally retained as small unreferenced objects rather than granting a cleanup process broad deletion rights. Review retention and references before future object cleanup: R2 uploads and database commits are separate operations, so failed database writes can leave unreferenced objects.

To rotate credentials, create a replacement bucket-scoped application token, privately replace `AIA_S3_ACCESS_KEY_ID` and `AIA_S3_SECRET_ACCESS_KEY`, restart the app, and verify reads and writes before revoking the old token in Cloudflare. Preserve the bucket and existing objects. The adapter's legacy `aia-private-v1` database marker refers to the configured private bucket, so changing buckets requires an explicit object migration rather than simply changing the environment variable.

The Cloudflare skills are installed globally and the Cloudflare MCP server is registered and OAuth-authenticated. Restart the agent to load that server's tools normally. The optional `cf` CLI was not installed.

Sources: [Cloudflare agent setup](https://developers.cloudflare.com/agent-setup/prompt.md), [R2 authentication and bucket-scoped tokens](https://developers.cloudflare.com/r2/api/tokens/), and [public bucket access](https://developers.cloudflare.com/r2/buckets/public-buckets/).

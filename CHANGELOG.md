# Changelog

## Version 2.0 (`2.0.0`)

- Redesigned the storefront, account, administration workspace, and commercial document studios with shared light and dark design tokens.
- Consolidated public routes and content in English. Legacy locale-prefixed URLs redirect to their canonical English paths.
- Added Super Admin session MFA enforcement, stricter API validation and request limits, upload quarantine and download checks, startup configuration validation, and tighter browser security headers.
- Updated Node to 26 LTS and upgraded Next.js, React, Better Auth, TypeScript, and related tooling. See the release branch history for package-level changes.
- Removed unused assets and runtime dummy data, standardized repository configuration, and archived historical documentation.
- Added server-generated Asia/Dhaka timestamps to quotation and sales document previews and PDF footers.

Confirm that previously exposed onboarding links and related credentials were revoked. See the [historical changelog](docs/archive/dev-changelog.md) and [security audit](docs/archive/security-audit.md).

# Issue 8 — Audit role badges in light mode

Status: complete; pushed `08fe5052f31c03431a439cd79ecbd5043f3b0bb4`, exact remote SHA verified. Baseline `5855aac` was pushed and remote-verified first.

Report page 7 identifies unreadable dark blocks beneath names in Performed By. The real Root-only Audit Logs page reproduced this: SUPER_ADMIN badge text/background had **1.002:1** contrast in light mode (`bug-08-before.log` and `bug-08/before-light-1440.png`). The generic `.a-workspace .a-account-identity span` rule overrode the badge's own foreground.

The one-line CSS fix excludes `.a-administration-badge` and `.a-account-avatar` from generic identity helper-text styling. Each role badge/avatar retains its existing theme-aware text/background pair. Screenshot review also caught the same override making avatar initials white on a light background in dark mode; that case is included in the measured regression. No new color overrides or duplicated role styles are needed.

For authenticated verification, the approved local QA runtime now enables MFA. `scripts/bugfix-qa-root.mjs` creates only a synthetic Root on the named isolated target, signs in with its own password and enrolls/verifies TOTP through the real API. It does not seed MFA proof rows or change application security. Credentials/setup key and authenticated state stay in ignored QA files. An initial synthetic account identifier was corrected to its actual user ID before successful sign-in; no real user was touched.

`verify-audit-contrast.mjs` measures actual rendered badge colors (minimum 4.5:1), light/dark at 1440/390px, browser exceptions, private headers, and denied Admin/anonymous API access. No interception. Root-only access and MFA guards remain unchanged.

Real Root browser checks passed for role badges and avatar initials in both themes at 1440/390px; every measured pair exceeds 4.5:1. Screenshots inspected. Private/no-store headers remain; ordinary Admin gets 403 and anonymous gets 401. No intercepted responses, page exceptions or unexpected console errors.

All 102 unit tests, ESLint, standalone TypeScript, production build (43 pages, 14 PDF font faces/21 assets) and diff checks passed. The detector reports only the same three pre-existing CSS warnings and one advisory outside this declaration.

What this change does: lets badges/avatars use their own foreground colors instead of generic helper-text styling. Review checked selector specificity and exclusions, both theme token sets, identity/role consumers, real Root MFA authentication and denied API access. Screenshot review's avatar finding was fixed and re-tested. No blocking findings. Verdict: Ship.

 No migrations, record deletion, production configuration change or remote data write.

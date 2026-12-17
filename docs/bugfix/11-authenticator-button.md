# Issue 11 — Authenticator Confirm button contrast

Status: complete; pushed `9dd32dfc4244a95096cdbd6450d11e415385b03f`, exact remote SHA verified. Baseline `f9af7cf` was pushed and remote-verified first.

Report page 8 requires at least 4.5:1 contrast in all button states. The real password/TOTP-authenticated Root Settings dialog reproduced **2.107:1** contrast: dark ink on dark teal (`bug-11-before.log`, screenshot).

Use the existing theme-paired `--ui-on-primary` foreground with the existing primary background, and keep this primary button at opacity 1 even when disabled/busy. This keeps white on dark teal in light mode and dark ink on the lighter primary in dark mode. Native disabled behavior, busy text, pointer cursor and MFA validation remain unchanged; no new global button rule or security change.

`verify-authenticator-button.mjs` measures enabled/hover/focus/loading-disabled contrast, including opacity compositing, in the real dialog at desktop/mobile widths and both themes. It uses genuine TOTP and actual local company draft/publication mutations on the approved isolated target to observe the busy state. CDP adds network latency only; no request/response is intercepted or replaced. It waits for a new TOTP step when required by the existing anti-replay guard. No production/public deployment, remote write, external mail or migration.

All 14 measured states passed, including actual loading/disabled during successful TOTP mutations in both themes. Desktop busy light and mobile dark screenshots inspected; no horizontal overflow, page exceptions or unexpected console errors. The target's company fixture alone was saved; no external publication/deployment occurred.

All 103 unit tests, ESLint, standalone TypeScript, production build (43 pages; 14 PDF font faces/21 assets) and diff checks passed. The UI detector reports one unchanged border-accent warning outside this declaration.

What this change does: restores theme-paired button text and prevents disabled opacity from reducing legibility. Review checked specificity, hover and native busy/disabled behavior, opacity-composited measurements, real MFA/anti-replay flow and isolated-only test writes. No blocking findings. Verdict: Ship.

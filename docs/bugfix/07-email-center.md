# Issue 7 — Retire Email Center pages

Status: complete; pushed `5855aac4b80deb76b545c40c894cd2a1480b956b`, exact remote SHA verified. Baseline `a645196` was pushed and remote-verified first.

Report page 6 asks to remove Email Center, its sidebar link and route. The baseline real browser resolved both its page heading and panel heading at `/admin/email`; the initial assertion was too broad and reported those two matching elements (`bug-07-before.log`). This confirms the unwanted page was active; it was not an application failure.

Remove Email Center from the module inventory, sidebar/search groups, module access and live/preview renderers. Remove its two unused UI implementations. The hidden Templates and Dispatch History pages share this retired UI and are removed as aliases too, so direct links cannot reopen the Center. Preview test callers no longer expect the retired pages.

Keep existing email/template/recipient/history records, schema, permission names, authorized Admin management APIs, email queue/worker, provider transport and webhook processing. The user asked to remove a workspace page, not to disable necessary email services. No database cleanup, sends, migration or new approval workflow. Staff-specific API restrictions are separately checked under issue 9.

Verification passed: production build (43 pages; PDF packaging 14 font faces/21 assets), all 102 unit tests, ESLint, TypeScript, diff/UI-detector checks and `scripts/verify-email-center-removed.mjs` on the approved isolated target. It retains a synthetic draft/template, checks all three direct routes and navigation in both themes/mobile, verifies historical Admin read access still works and no mail job is queued.

The live check passed: email/templates/dispatch render Not Found, both themes at 390/1440 have no Center navigation, synthetic history remains readable by Admin, the template/draft remain unchanged and no outbox job was added. No browser exceptions/unexpected console errors. Desktop screenshot inspected.

What this change does: retires the obsolete workspace surface and its two alternate views while retaining email services/history. Review traced module lookup and access, preview/live dynamic imports, navigation/search, legacy browser callers and server worker/webhook imports. No application server/email files or data models changed. No blocking findings. Verdict: Ship.

# Issue 4 — Retire Tasks

Status: complete; pushed `a8767d751b87b01ea3811825b633db75e6f5712c`, exact remote SHA verified. Baseline `a934757` was pushed and its exact remote SHA verified before starting.

Report page 4 requests removing Tasks from sidebar, routes and Dashboard. Real-browser baseline opened `/admin/tasks`, rendered Internal tasks, and read its workflow API (200). Screenshot: ignored `.tmp/bug-report-review/bug-04/before.png`.

Changes remove Tasks from module inventory, navigation groups, module access/connected lists, client loading and workflow dispatcher. Unused task UI/server functions were removed. Both workflow Tasks APIs and the central legacy path reject read/write access. Existing task notifications are filtered out while ordinary request notifications remain available. Historical audit entries remain historical records.

No task, notification, permission, audit row or schema was deleted. Historical scope names and Prisma models remain for data compatibility. The historical workflow verification script now expects the retired API to reject access and no longer opens the removed UI.

Verification passed: production build, ESLint, standalone TypeScript, all 101 unit tests, diff check, UI detector, and the real browser/API/data-preservation regression `scripts/verify-tasks-removed.mjs`, restricted to the approved isolated target. No remote data writes or migration.

Browser checks confirmed no Tasks link on Dashboard, the direct page renders Not Found, five API variants reject both reads/writes, task notifications stay hidden, and both synthetic task and notification remain in PostgreSQL. Desktop screenshot inspected; mobile has no horizontal overflow. No browser exceptions/unexpected console errors.

What this change does: retires the module while preserving its history. Review traced module inventory, server route lookup, sidebar/search sources, notification access and both API dispatchers; unrelated career/return/email handlers retain their authorization and validation. No blocking findings. Verdict: Ship.

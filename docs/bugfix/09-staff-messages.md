# Issue 9 — Staff Messages access

Status: complete; pushed `8cad715e065bbbcc5b73ed97121f39af5c7f567e`, exact remote SHA verified. Baseline `08fe505` was pushed and remote-verified first.

The PDF page 7 labels this Administration > Insights & Comms > Messages but cites `/admin/requests`. Source evidence resolves the ambiguity: the old workspace explicitly renamed module `email` to Messages for Staff; Requests is their separate operational inbox. Remove staff access to email, preserving Requests/Sales work access. The higher-priority global Email Center removal under issue 7 already retired that UI for all roles; this issue keeps the remaining authorized Admin API/service access unchanged.

Real synthetic Staff sign-in reproduced `GET /api/admin/workflows/email` returning 200 after the page had been removed (`bug-09-before.log`). The fixed policy removes `email.view` from the fixed Staff scope cap, and the workflow dispatcher no longer has a Staff email-read exception. Historical role grants/overrides cannot restore this access. No migration, permission-row deletion or other role change.

`verify-staff-messages.mjs` signs in as a synthetic Staff account on the guarded approved local target, tests email read/write denial, absent navigation/direct page, retained Requests/Sales APIs and Requests landing UI, plus unchanged Admin history read access. Credentials/state remain ignored and private. No interception, external email or remote data writes.

Real browser/API checks passed: Staff email GET/POST and template access return 403, Requests/Sales reads return 200, `/admin` lands on Requests, Messages navigation/direct page is absent, and Admin email/Requests reads still return 200. Desktop screenshot inspected; mobile has no horizontal overflow; no page exceptions/unexpected console errors.

All 102 unit tests, ESLint, standalone TypeScript, production build (43 pages; PDF 14 font faces/21 assets) and diff checks passed.

What this change does: closes the obsolete Staff email-read capability without removing their operational inbox. Review traced the fixed role cap, principal scope response, workflow dispatcher, existing navigation policy, role-grant regression and real Staff/Admin callers. No blocking finding. Verdict: Ship.

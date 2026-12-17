# Issue 5 — Customer contact editor and modal layout

Status: complete; pushed `cd5c6df866cbce6c9f917188c9ed0db50d75c45d`, exact remote SHA verified. Baseline `a8767d7` was pushed and remote-verified first.

Report pages 4–5 requests contact fields only and a stable sidebar/footer behind the modal. This interpretation fits the user's request to fix the report; no extra confirmation or destructive cleanup is required.

Real-browser baseline found Archive Customer inside Edit customer. Opening the editor after scrolling moved the background from y=500 to y=5 and shifted the footer. Evidence: ignored `bug-05-before.log` and `bug-05/before.png`.

## Decisions and changes

- Remove Archive from this editor and its unused client confirmation/action handling. Historical archive data and the existing permission-checked API remain for compatibility.
- Edit only name, email, required valid BD mobile, address label and address. Shared contact validation normalizes phone to +880 on the server and supplies accessible field errors/focus in the client. Follow-up operations retain their separate payload and do not require resending contact fields.
- Fetch the current customer before opening; preload the existing primary address and its ID. Editing updates that address instead of silently appending another. Add address explicitly starts a new address. Failed fetch/save retains the current state and reports the error.
- Use the editor's freshly fetched revision for saves; stale writes remain rejected by the server.
- The sidebar now stays fixed to the viewport with the same shared column-width variable at every breakpoint, reserving the main grid column. Browser measurements showed that overflow locking alone still unstuck the previous sticky sidebar at nonzero scroll positions. Shared `useDialogFocus` locks the document root and preserves its scrollbar gutter, instead of changing the body's scroll container. Initial dialog focus prevents scrolling the background. Nested locks keep a counter and restore the original root styles on final close. This shared fix also applies to other hook-based dialogs; issue 6 will verify the wider popup set after this issue is pushed.

No migration, record deletion, remote writes, or added approval stage. Contact emails remain optional; the user's phone requirement is mandatory.

## Verification

All **5 live groups** passed, with no interception, page exceptions or unexpected console errors. Layout coordinates remain within 2px before/after opening a scrolled editor; scroll and root styles restore after closing. Phone/email invalid saves send no request. Contact and existing address edits persist after reload, and Add address preserves the original address. Light/dark layouts passed at 390, 1040, 1180 and 1440px; mobile and scrolled desktop screenshots inspected. A forced scrollbar gutter initially added mobile space; it is now reserved only when a scrollbar gap already exists, and the browser checks equal widths before/after opening.

All **102 unit tests**, ESLint, standalone TypeScript, production build (43 pages, 14 PDF font faces/21 assets) and diff checks passed. The UI detector found no component findings; its three CSS warnings and one advisory are unchanged declarations outside this diff.

What this change does: keeps editing scoped to validated contact details and fixes the shared frame/focus behavior behind the dialog. Review traced both address entry paths, follow-ups, API permissions/origin/concurrency, required phone normalization, nested dialog cleanup, responsive column widths and the server route. One review issue was fixed: old profile-cache revisions must not override the freshly fetched contact revision. No blocking findings remain. Verdict: Ship.

Regression script: `scripts/verify-customer-editor.mjs`, restricted to the approved local target, no interception. It checks layout coordinates, contact-only fields, saved-address preload, invalid-save prevention, canonical persistence/reload, follow-up compatibility, themes/mobile and lock restoration.

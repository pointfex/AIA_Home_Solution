# Issue 13 — Editable customer profile

Scope: item 13 from the supplied updated report, page 10: open a profile from the customer's name and view/edit name, email, phone and address. The new page extends the existing account UI and theme tokens.

## Implementation and review

- The header name links to `/account/profile`. It shares the existing authenticated account shell, retains Dashboard/catalog/request navigation, and shows the saved name immediately.
- `/api/portal/profile` returns only the signed-in customer's profile fields, an optimistic revision and whether password confirmation is available. `PATCH` derives ownership from the live session; it never accepts a customer/user/address ID from the browser.
- The shared strict Zod contract uses the existing account name/email validators and phone normalizer. Email/address are optional, phone is required, internal phone-login aliases stay private, and fields have bounded lengths, names, autocomplete, linked errors and invalid-field focus.
- Update User, linked CRM customer and the first saved address atomically. Preserve the address label and additional addresses. When the address text changes, clear its previous coordinates/consent so an old map location does not silently follow a new address. Issued document/contact snapshots remain historical.
- Changes to email/phone require the current credential password. Accounts using social sign-in instead require a real sign-in within five minutes. Password verification is rate limited and rechecked against current account state inside the transaction. Recheck the live session, disabled status and customer role before writing.
- Normalize changed email, reset its verified flag, reject occupied contacts without identifying another owner, and revoke other sessions after identity changes. The current session stays usable. Blank optional email preserves/creates a private login alias while CRM email remains null.
- Detect stale User/CRM revisions, preserve edits on validation/save/network failures, and expose a reload action for conflicts. Mutations require the configured origin and JSON; all responses are private/no-store. Business roles are denied access.

## Verification

`scripts/verify-customer-profile.mjs` runs nine real browser/API/database check groups against the approved isolated target, with no business API interception: header navigation and field validation; persistence/header/reload/address preservation; ownership/origin/anonymous/Admin denial and stale writes; password/duplicate-contact rejection; canonical identity changes, email verification reset, session revocation and new sign-in; offline preservation/retry; phone-only alias privacy and adding email; the recent-session guard for credential-less accounts; and light/dark rendering at 360, 390, 768, 1024, 1440 and 1920 CSS pixels. Existing sign-in rate limits remain active; the helper waits when they apply. The credential-less regression removes the password only after real synthetic sign-in and then ages that session; it does not exercise the external Google OAuth provider.

Final verification on Node 26.3.0:

- `pnpm test`: 104 tests passed (101 domain/schema/restore plus 3 storage).
- ESLint and standalone TypeScript passed. Production build passed, including the new profile page and private API, plus packaging 14 PDF font faces/21 assets.
- All seven quotation groups and all nine profile groups passed against a real local **production build** with business mode enabled and the approved isolated PostgreSQL target. No browser exceptions or unexpected console errors were recorded. The same core workflows also passed on `next dev` before the production run.
- Profile layout covered twelve theme/width combinations; quotation layout covered four. Desktop light and mobile dark captures were inspected. No horizontal overflow was detected.
- UI detector returned no findings in the three changed components; `git diff --check` passed. In-thread review traced ownership, role/session checks, identity/password updates, snapshot preservation, grant/revision filters, mutation origins, strict schemas, migration invariants and error/retry behavior. No blocking finding remains.
- The Next.js feedback reporting pass found no qualifying framework issue. The observed failures were the existing SQL approval guard and test-harness assumptions (accessible labels, route announcer, migration inventory and active login throttling), which were resolved without changing framework behavior or weakening throttling.

The user requested committing and pushing this follow-up on `fix/sales-tabs-validation`; pre-existing working changes were preserved and the issue 11 publication handoff is included. Local browser state, screenshots and results stay ignored in `.tmp/`. No remote business data mutation, production deployment or production migration is included. The new quotation migration must be explicitly approved/applied on a release target before direct issuance is enabled there. External Google OAuth sign-in itself was not tested.

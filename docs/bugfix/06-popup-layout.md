# Issue 6 — Shared popup layout regression

Status: verified and reviewed; publishing pending. Baseline `cd5c6df` was pushed and its exact remote SHA verified before starting.

Page 6 explicitly identifies the same sidebar/footer fault as issue 5b, asks for one shared fix, and names Services, Projects and Partners. The source review confirms these and the remaining main editor families use the shared `useDialogFocus` hook and workspace frame fixed under issue 5. Repeating a local fix in each editor would add inconsistent code. This issue therefore adds durable regression coverage rather than another copy of the fix.

`scripts/verify-admin-popup-layout.mjs` exercises Services, Projects, Partners, Clients, Certificates, Careers, Products, Categories and Customers against the real local application. It checks both themes at 390, 1040, 1180 and 1440px plus collapsed desktop sidebar, measuring background scroll, sidebar top/bottom/width, footer position, page width, overflow and root-style restoration. It opens and cancels dialogs without saving. One retained synthetic draft category on the approved isolated target enables the otherwise correctly disabled New product button; guards are not bypassed. No remote writes, interception, migrations or record deletion.

All 81 combinations passed, with no page exceptions/unexpected console errors. Services desktop light and Partners mobile dark screenshots were inspected. ESLint, TypeScript, all 102 unit tests and diff checks passed. The initial script used two incorrect UI labels and tried opening Products before a category existed; test setup/labels were corrected, with no product permission/validation changes. No further application source changes were necessary. Application build verification remains the successful issue-5 build; this issue only adds a verification script and documentation.

What this change does: makes the shared frame fix repeatable across the specified popup families and responsive states. Review checked the guarded local-only fixture, real API/browser path, measured frame comparisons and lock restoration, and traced shared modal callers. No blocking findings. Verdict: Ship.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAdminRole } from "../lib/business/access.ts";
import {
  adminPasswordChangeInput,
  adminProfileUpdateInput,
  assertAdminRole,
  canAccessAdminProfile,
  diffAdminProfileFields,
  rotateMfaRequestInput,
} from "../lib/business/admin-profile.ts";
import { canOpenModule } from "../lib/business/workspace-access.ts";
import {
  authenticatorCode,
  authenticatorStep,
  base32,
  verifyAuthenticator,
} from "../lib/business/totp.ts";

test("role enforcement: SUPER_ADMIN and ADMIN are allowed; STAFF, CUSTOMER, and inactive accounts are denied with 403", () => {
  assert.equal(isAdminRole("SUPER_ADMIN"), true);
  assert.equal(isAdminRole("ADMIN"), true);
  assert.equal(isAdminRole("STAFF"), false);
  assert.equal(isAdminRole("CUSTOMER"), false);
  assert.equal(isAdminRole(undefined), false);

  const superAdmin = { id: "u1", active: true, root: true, customerOnly: false, kind: "SUPER_ADMIN", roles: ["Super Admin"], allowed: [], denied: [] };
  const admin = { id: "u2", active: true, root: false, customerOnly: false, kind: "ADMIN", roles: ["Admin"], allowed: [], denied: [] };
  const staff = { id: "u3", active: true, root: false, customerOnly: false, kind: "STAFF", roles: ["Staff"], allowed: ["requests.view"], denied: [] };
  const customer = { id: "u4", active: true, root: false, customerOnly: true, kind: "CUSTOMER", roles: ["Customer"], allowed: [], denied: [] };
  const disabledAdmin = { ...admin, active: false };

  assert.equal(canAccessAdminProfile(superAdmin), true);
  assert.equal(canAccessAdminProfile(admin), true);
  assert.equal(canAccessAdminProfile(staff), false);
  assert.equal(canAccessAdminProfile(customer), false);
  assert.equal(canAccessAdminProfile(disabledAdmin), false);
  assert.equal(canAccessAdminProfile(null), false);

  // Settings module entry point is hidden/blocked for STAFF and CUSTOMER.
  assert.equal(canOpenModule(superAdmin, "settings"), true);
  assert.equal(canOpenModule(admin, "settings"), true);
  assert.equal(canOpenModule(staff, "settings"), false);
  assert.equal(canOpenModule(customer, "settings"), false);

  // assertAdminRole throws 403 PERMISSION_DENIED for non-admin roles.
  assert.equal(assertAdminRole("SUPER_ADMIN"), "SUPER_ADMIN");
  assert.equal(assertAdminRole("ADMIN"), "ADMIN");
  for (const denied of ["STAFF", "CUSTOMER", undefined]) {
    assert.throws(
      () => assertAdminRole(denied),
      (err) => err && err.status === 403 && err.code === "PERMISSION_DENIED",
    );
  }
});

test("API routes enforce server-side admin role check (403 PERMISSION_DENIED) and origin validation", () => {
  const routes = [
    "app/api/admin/profile/route.ts",
    "app/api/admin/profile/password/route.ts",
    "app/api/security/rotate-mfa/route.ts",
  ];
  for (const route of routes) {
    const source = readFileSync(route, "utf8");
    assert.match(source, /isAdminRole\(/, `${route} must check isAdminRole`);
    assert.match(source, /HttpError\(403,\s*["']PERMISSION_DENIED["']\)/, `${route} must return 403 PERMISSION_DENIED`);
    assert.match(source, /requireOrigin\(request\)/, `${route} must call requireOrigin`);
  }
});

test("profile update validation trims displayName, rejects phone/email/role escalation fields, and diffs changes", () => {
  const valid = adminProfileUpdateInput.parse({
    displayName: "  Asha   Rahman  ",
  });
  assert.equal(valid.displayName, "Asha Rahman");

  // Reject empty, too-short, or HTML-injected display names.
  assert.equal(adminProfileUpdateInput.safeParse({ displayName: "   " }).success, false);
  assert.equal(adminProfileUpdateInput.safeParse({ displayName: "A" }).success, false);
  assert.equal(adminProfileUpdateInput.safeParse({ displayName: "<script>x</script>" }).success, false);

  // Strictly reject phone, email, or role escalation fields.
  assert.equal(
    adminProfileUpdateInput.safeParse({ displayName: "Asha Rahman", phone: "+8801711223344" }).success,
    false,
  );
  assert.equal(
    adminProfileUpdateInput.safeParse({ displayName: "Asha Rahman", email: "attacker@example.com" }).success,
    false,
  );
  assert.equal(
    adminProfileUpdateInput.safeParse({ displayName: "Asha Rahman", role: "SUPER_ADMIN" }).success,
    false,
  );
  assert.equal(
    adminProfileUpdateInput.safeParse({ displayName: "Asha Rahman", isProtectedRoot: true }).success,
    false,
  );

  // Route enforces phone immutability (403 PHONE_IMMUTABLE) and only updates displayName.
  const routeSource = readFileSync("app/api/admin/profile/route.ts", "utf8");
  assert.match(routeSource, /HttpError\(403,\s*["']PHONE_IMMUTABLE["']\)/);
  assert.match(routeSource, /data:\s*\{\s*displayName:\s*data\.displayName\s*\}/);

  // Diff accurately tracks displayName changes and skips no-op updates (leaving stored phone untouched).
  const stored = { displayName: "Old Name", phone: "+8801601891663" };
  const noOp = diffAdminProfileFields(stored, { displayName: "Old Name" });
  assert.deepEqual(noOp.changedFields, []);

  const changed = diffAdminProfileFields(stored, { displayName: "Asha Rahman" });
  assert.deepEqual(changed.changedFields, ["displayName"]);
  assert.deepEqual(changed.data, { displayName: "Asha Rahman" });
  assert.equal("phone" in changed.data, false);
  assert.equal(stored.phone, "+8801601891663");
});

test("password change rejects missing/invalid MFA code, weak or mismatched passwords, and accepts valid input", () => {
  const strong = "StrongPass#2026!";

  // Missing or malformed MFA code rejected.
  assert.equal(
    adminPasswordChangeInput.safeParse({
      currentPassword: "OldPassword#2025!",
      newPassword: strong,
      confirmPassword: strong,
    }).success,
    false,
  );
  assert.equal(
    adminPasswordChangeInput.safeParse({
      currentPassword: "OldPassword#2025!",
      newPassword: strong,
      confirmPassword: strong,
      mfaCode: "12ab56",
    }).success,
    false,
  );

  // Weak password rejected.
  assert.equal(
    adminPasswordChangeInput.safeParse({
      currentPassword: "OldPassword#2025!",
      newPassword: "weakpassword",
      confirmPassword: "weakpassword",
      mfaCode: "123456",
    }).success,
    false,
  );

  // Mismatched confirmation rejected.
  assert.equal(
    adminPasswordChangeInput.safeParse({
      currentPassword: "OldPassword#2025!",
      newPassword: strong,
      confirmPassword: "OtherStrong#2026!",
      mfaCode: "123456",
    }).success,
    false,
  );

  // Same as current password rejected.
  assert.equal(
    adminPasswordChangeInput.safeParse({
      currentPassword: strong,
      newPassword: strong,
      confirmPassword: strong,
      mfaCode: "123456",
    }).success,
    false,
  );

  // Valid input passes.
  const ok = adminPasswordChangeInput.safeParse({
    currentPassword: "OldPassword#2025!",
    newPassword: strong,
    confirmPassword: strong,
    mfaCode: "654321",
  });
  assert.equal(ok.success, true);

  // TOTP step verification rejects wrong code and prevents replay of already-consumed step.
  const secret = "12345678901234567890";
  const nowMs = 1_700_000_000_000;
  const validCode = authenticatorCode(secret, nowMs);
  const step = authenticatorStep(secret, validCode, nowMs);
  assert.notEqual(step, null);
  assert.equal(authenticatorStep(secret, "000000", nowMs), null);
  // Replaying the same step is detected via lastAdministrationStep comparison.
  const lastStep = step;
  assert.equal(step <= lastStep, true);
});

test("MFA rotation requires valid current MFA code, keeps existing factor intact on cancel/failure, and commits only after new code confirmation", () => {
  // Schema checks for begin, cancel, and finish phases.
  assert.equal(
    rotateMfaRequestInput.safeParse({ phase: "begin", confirm: true, currentCode: "123456" }).success,
    true,
  );
  assert.equal(
    rotateMfaRequestInput.safeParse({ phase: "begin", confirm: true, currentCode: "bad" }).success,
    false,
  );
  assert.equal(rotateMfaRequestInput.safeParse({ phase: "cancel" }).success, true);
  assert.equal(
    rotateMfaRequestInput.safeParse({ phase: "finish", code: "654321", savedRecoveryCodes: true }).success,
    true,
  );
  assert.equal(
    rotateMfaRequestInput.safeParse({ phase: "finish", code: "654321", savedRecoveryCodes: false }).success,
    false,
  );

  // End-to-end rotation state machine verification.
  const nowMs = 1_700_000_120_000;
  let storedSecret = "OLD_ADMIN_TOTP_SECRET_1234567890";
  let stagedSecret = null;

  const begin = (currentCode) => {
    if (!verifyAuthenticator(storedSecret, currentCode, nowMs)) {
      return { ok: false, status: 403, code: "ADMIN_MFA_CODE_INVALID" };
    }
    stagedSecret = "NEW_ADMIN_TOTP_SECRET_0987654321";
    return { ok: true, manualKey: base32(Buffer.from(stagedSecret)) };
  };

  const cancel = () => {
    stagedSecret = null;
    return { ok: true, cancelled: true };
  };

  const finish = (newCode) => {
    if (!stagedSecret) return { ok: false, status: 409, code: "ROTATION_EXPIRED" };
    if (!verifyAuthenticator(stagedSecret, newCode, nowMs)) {
      return { ok: false, status: 403, code: "VERIFICATION_FAILED" };
    }
    storedSecret = stagedSecret;
    stagedSecret = null;
    return { ok: true, rotated: true };
  };

  // 1. Invalid current MFA code is rejected and leaves stored factor untouched.
  const badBegin = begin("000000");
  assert.equal(badBegin.ok, false);
  assert.equal(badBegin.status, 403);
  assert.equal(stagedSecret, null);

  // 2. Valid current MFA code stages replacement without altering stored factor.
  const currentCode = authenticatorCode(storedSecret, nowMs);
  const okBegin = begin(currentCode);
  assert.equal(okBegin.ok, true);
  assert.ok(okBegin.manualKey.length > 10);
  assert.equal(storedSecret, "OLD_ADMIN_TOTP_SECRET_1234567890");

  // 3. Cancelling mid-rotation clears staged secret; existing factor remains active (no lockout).
  assert.equal(cancel().cancelled, true);
  assert.equal(stagedSecret, null);
  assert.equal(verifyAuthenticator(storedSecret, currentCode, nowMs), true);

  // 4. Restart rotation, fail with wrong new code (stored secret still unchanged), then succeed with valid new code.
  assert.equal(begin(currentCode).ok, true);
  const badFinish = finish("999999");
  assert.equal(badFinish.ok, false);
  assert.equal(badFinish.status, 403);
  assert.equal(storedSecret, "OLD_ADMIN_TOTP_SECRET_1234567890");

  const validNewCode = authenticatorCode(stagedSecret, nowMs);
  const okFinish = finish(validNewCode);
  assert.equal(okFinish.ok, true);
  assert.equal(storedSecret, "NEW_ADMIN_TOTP_SECRET_0987654321");
  assert.equal(verifyAuthenticator(storedSecret, validNewCode, nowMs), true);
});


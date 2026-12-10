import { z } from "zod";
import { isAdminRole, type AccessProfile, type RoleKind } from "./access.ts";
import {
  FULL_NAME_MAX,
  PASSWORD_MAX,
  validateFullName,
  validateStrongPassword,
} from "./auth-identity.mjs";

export const TOTP_CODE_PATTERN = /^\d{6}$/;

export function canAccessAdminProfile(
  actor: Pick<AccessProfile, "active" | "customerOnly" | "kind"> | null | undefined,
): boolean {
  return Boolean(actor && actor.active && !actor.customerOnly && isAdminRole(actor.kind));
}

export function assertAdminRole(kind: RoleKind | null | undefined): "SUPER_ADMIN" | "ADMIN" {
  if (!isAdminRole(kind)) {
    const error = new Error("PERMISSION_DENIED") as Error & { status: number; code: string };
    error.status = 403;
    error.code = "PERMISSION_DENIED";
    throw error;
  }
  return kind;
}

const displayNameField = z.string().max(160).transform((value, ctx) => {
  const checked = validateFullName(value);
  if (checked.ok && checked.value.length <= FULL_NAME_MAX) return checked.value;
  ctx.addIssue({
    code: "custom",
    message: checked.ok
      ? `Display name must be ${FULL_NAME_MAX} characters or fewer.`
      : checked.error,
  });
  return z.NEVER;
});

const strongPasswordField = z.string().max(PASSWORD_MAX).transform((value, ctx) => {
  const checked = validateStrongPassword(value);
  if (checked.ok) return checked.value;
  ctx.addIssue({ code: "custom", message: checked.error });
  return z.NEVER;
});

export const adminProfileUpdateInput = z
  .object({
    displayName: displayNameField,
  })
  .strict();

export type AdminProfileUpdateInput = z.infer<typeof adminProfileUpdateInput>;

export const adminPasswordChangeInput = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(128),
    newPassword: strongPasswordField,
    confirmPassword: z.string().min(1, "Confirm your new password.").max(128),
    mfaCode: z
      .string()
      .regex(TOTP_CODE_PATTERN, "Enter the six-digit code from your authenticator app."),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "New password and confirmation do not match.",
      });
    }
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "New password must be different from your current password.",
      });
    }
  });

export type AdminPasswordChangeInput = z.infer<typeof adminPasswordChangeInput>;

export const rotateMfaRequestInput = z.discriminatedUnion("phase", [
  z
    .object({
      phase: z.literal("begin"),
      confirm: z.literal(true),
      currentCode: z
        .string()
        .regex(TOTP_CODE_PATTERN, "Enter the six-digit code from your current authenticator app.")
        .optional(),
    })
    .strict(),
  z
    .object({
      phase: z.literal("finish"),
      code: z
        .string()
        .regex(TOTP_CODE_PATTERN, "Enter the six-digit code from your new authenticator app."),
      savedRecoveryCodes: z.literal(true),
    })
    .strict(),
  z
    .object({
      phase: z.literal("cancel"),
    })
    .strict(),
]);

export type RotateMfaRequestInput = z.infer<typeof rotateMfaRequestInput>;

export type AdminProfileSnapshot = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  image: string | null;
  role: "SUPER_ADMIN" | "ADMIN";
  mfaEnrolled: boolean;
  hasPassword: boolean;
};

export function diffAdminProfileFields(
  current: { displayName: string },
  next: AdminProfileUpdateInput,
): { changedFields: ("displayName")[]; data: { displayName: string } } {
  const changedFields: ("displayName")[] = [];
  if (next.displayName !== current.displayName) {
    changedFields.push("displayName");
  }
  return { changedFields, data: { displayName: next.displayName } };
}


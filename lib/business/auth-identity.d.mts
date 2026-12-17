export const internalEmailSuffix: string;
export const FULL_NAME_MIN: number;
export const FULL_NAME_MAX: number;
export const EMAIL_MAX: number;
export const PASSWORD_MIN: number;
export const PASSWORD_MAX: number;

export function normalizePhone(raw: unknown): string | null;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateFullName(raw: unknown): ValidationResult<string>;
export function validateOptionalEmail(raw: unknown): ValidationResult<string | undefined>;

export type PasswordStrength = {
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    special: boolean;
  };
  score: number;
  label: "Weak" | "Fair" | "Good" | "Strong";
  valid: boolean;
};

export function evaluatePasswordStrength(raw: unknown): PasswordStrength;
export function validateStrongPassword(raw: unknown): ValidationResult<string>;
export function passwordMatchesIdentity(raw: unknown, identity: { name?: unknown; phone?: unknown; email?: unknown }): boolean;

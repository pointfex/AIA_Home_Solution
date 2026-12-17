import { normalizePhone } from "./auth-identity.mjs";

/** Validate a Bangladesh mobile number and return its canonical +880 form. */
export function bangladeshMobileNumber(input: string): string | null {
  const normalized = normalizePhone(input);
  return normalized && /^\+8801[3-9]\d{8}$/.test(normalized) ? normalized : null;
}

/** @purpose Normalise a typed phone fragment so "+880 1711-000000", "01711000000" and "1711" all match the same stored number. */
export function phoneSearchDigits(input: string): string {
  const digits = input.replace(/\D/g, "").replace(/^(?:880)?0?/, "");
  return digits.length >= 3 ? digits.slice(-10) : "";
}

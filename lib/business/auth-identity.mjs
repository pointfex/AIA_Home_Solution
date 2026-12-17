export const internalEmailSuffix = "@phone.aia.invalid";

export const FULL_NAME_MIN = 2;
export const FULL_NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const DISALLOWED_NAME_CHARS = /[<>{}\x00-\x1F\x7F]/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizePhone(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 40 || !/^[+\d(). -]+$/.test(trimmed)) return null;
  if (trimmed.indexOf("+", 1) !== -1) return null;
  const compact = trimmed.replace(/[(). -]/g, "");

  if (/^01\d{9}$/.test(compact)) {
    return /^01[3-9]\d{8}$/.test(compact) ? `+88${compact}` : null;
  }
  if (/^\+?8801\d{9}$/.test(compact)) {
    const normalized = compact.startsWith("+") ? compact : `+${compact}`;
    return /^\+8801[3-9]\d{8}$/.test(normalized) ? normalized : null;
  }
  if (/^008801\d{9}$/.test(compact)) {
    const normalized = `+${compact.slice(2)}`;
    return /^\+8801[3-9]\d{8}$/.test(normalized) ? normalized : null;
  }
  if (/^880[1-9]\d{6,11}$/.test(compact)) {
    return `+${compact}`;
  }
  const phone = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

export function validateFullName(raw) {
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter your full name." };
  }
  if (DISALLOWED_NAME_CHARS.test(raw)) {
    return { ok: false, error: "Full name cannot contain HTML tags, braces, or control characters." };
  }
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length < FULL_NAME_MIN || value.length > FULL_NAME_MAX) {
    return { ok: false, error: `Full name must be between ${FULL_NAME_MIN} and ${FULL_NAME_MAX} characters.` };
  }
  return { ok: true, value };
}

export function validateOptionalEmail(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== "string") return { ok: false, error: "Enter a valid email address." };
  const value = raw.trim().toLowerCase();
  if (!value) return { ok: true, value: undefined };
  if (value.length > EMAIL_MAX) {
    return { ok: false, error: `Email address must be ${EMAIL_MAX} characters or fewer.` };
  }
  const [local = "", domain = ""] = value.split("@");
  if (
    !EMAIL_PATTERN.test(value) ||
    value.endsWith(internalEmailSuffix) ||
    value.includes("..") ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.startsWith("-") ||
    domain.endsWith("-")
  ) {
    return { ok: false, error: "Enter a valid email address (for example, name@company.com)." };
  }
  return { ok: true, value };
}

export function evaluatePasswordStrength(raw) {
  const password = typeof raw === "string" ? raw : "";
  const hasControl = /[\x00-\x1F\x7F]/.test(password);
  const checks = {
    length: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX && !hasControl,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9\x00-\x1F\x7F]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const valid = checks.length && checks.uppercase && checks.lowercase && checks.number && checks.special;
  const label = score <= 2 ? "Weak" : score === 3 ? "Fair" : score === 4 ? "Good" : "Strong";
  return { checks, score, label, valid };
}

export function validateStrongPassword(raw) {
  if (typeof raw !== "string" || /[\x00-\x1F\x7F]/.test(raw)) {
    return { ok: false, error: "Enter a valid password without control characters." };
  }
  if (raw.length < PASSWORD_MIN || raw.length > PASSWORD_MAX) {
    return { ok: false, error: `Password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters.` };
  }
  const { checks } = evaluatePasswordStrength(raw);
  if (!checks.uppercase || !checks.lowercase || !checks.number || !checks.special) {
    return {
      ok: false,
      error: "Password must include uppercase and lowercase letters, a number, and a special character.",
    };
  }
  return { ok: true, value: raw };
}

export function passwordMatchesIdentity(raw, identity) {
  if (typeof raw !== "string" || !identity || typeof identity !== "object") return false;
  const candidate = raw.trim().toLowerCase();
  if (!candidate) return false;
  const name = validateFullName(identity.name);
  const phone = normalizePhone(identity.phone);
  const values = [
    name.ok ? name.value.toLowerCase() : "",
    typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "",
    phone ?? "",
  ];
  return values.some(value => value && candidate === value);
}

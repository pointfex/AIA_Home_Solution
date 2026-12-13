import "server-only";
import { emailSendingConfigured } from "@/lib/business/email-provider";
import { authConfiguration, businessEnabled } from "./config";
import { storageConfiguration } from "./object-storage";

const booleanSettings = [
  "AIA_BUSINESS_ENABLED",
  "AIA_MFA_ENABLED",
  "AIA_PRODUCTION_AUTH_VERIFIED",
  "AIA_STORAGE_PRIVATE_VERIFIED",
  "AIA_S3_PATH_STYLE",
  "AIA_EMAIL_SENDING_ENABLED",
  "AIA_EMAIL_PROVIDER_VERIFIED",
] as const;

function checkConfiguration(code: string, check: () => unknown) {
  try {
    check();
  } catch {
    throw new Error(code);
  }
}

function validateDatabaseUrl(value: string | undefined) {
  const url = new URL(value || "");
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.username || url.pathname.length <= 1) {
    throw new Error("INVALID_DATABASE_URL");
  }
}

export function validateStartupEnvironment() {
  for (const key of booleanSettings) {
    const value = process.env[key];
    if (value && value !== "true" && value !== "false") throw new Error(`INVALID_FLAG:${key}`);
  }

  if (businessEnabled()) {
    checkConfiguration("INVALID_DATABASE_URL", () => validateDatabaseUrl(process.env.DATABASE_URL));
    if (process.env.DIRECT_URL) checkConfiguration("INVALID_DIRECT_URL", () => validateDatabaseUrl(process.env.DIRECT_URL));
    checkConfiguration("INVALID_AUTH_CONFIGURATION", authConfiguration);
    if (Boolean(process.env.GOOGLE_CLIENT_ID) !== Boolean(process.env.GOOGLE_CLIENT_SECRET)) {
      throw new Error("INCOMPLETE_GOOGLE_OAUTH_CONFIGURATION");
    }
    const clientHeader = process.env.AIA_TRUSTED_IP_HEADER;
    if (clientHeader && !/^[a-zA-Z0-9-]+$/.test(clientHeader)) throw new Error("INVALID_TRUSTED_IP_HEADER");
  }

  if (process.env.AIA_STORAGE_DRIVER) checkConfiguration("INVALID_STORAGE_CONFIGURATION", storageConfiguration);

  if (process.env.AIA_PDF_BROWSER_TOKEN && !process.env.AIA_PDF_BROWSER_WS) {
    throw new Error("PDF_BROWSER_ENDPOINT_REQUIRED");
  }
  if (process.env.AIA_PDF_BROWSER_WS) {
    checkConfiguration("INVALID_PDF_BROWSER_CONFIGURATION", () => {
      const url = new URL(process.env.AIA_PDF_BROWSER_WS!);
      const cloudflare = url.hostname === "api.cloudflare.com";
      const cloudflarePath = /^\/client\/v4\/accounts\/[a-f0-9]{32}\/browser-run\/devtools\/browser$/;
      if (url.protocol !== "wss:" || url.username || url.password || url.hash ||
        Boolean(process.env.AIA_PDF_BROWSER_TOKEN) !== cloudflare || (cloudflare && !cloudflarePath.test(url.pathname))) {
        throw new Error("INVALID_PDF_BROWSER_ENDPOINT");
      }
    });
  }

  if (process.env.AIA_EMAIL_SENDING_ENABLED === "true" &&
    (!emailSendingConfigured(process.env) || (process.env.AIA_EMAIL_WORKER_SECRET?.length ?? 0) < 32)) {
    throw new Error("INVALID_EMAIL_SENDING_CONFIGURATION");
  }
}

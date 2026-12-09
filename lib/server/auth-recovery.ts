import "server-only";
import { createHmac } from "node:crypto";
import { generateRandomString, symmetricDecrypt } from "better-auth/crypto";
import { authConfiguration } from "./config";

const digestPattern = /^aia-recovery-v1:[a-f0-9]{64}$/;
export const generateRecoveryCodes = () => Array.from({length:10},()=>generateRandomString(24,"a-z","A-Z","0-9"));

export function recoveryDigest(code: string) {
  const hash = createHmac("sha256",authConfiguration().secret).update("aia-recovery:").update(code).digest("hex");
  return `aia-recovery-v1:${hash}`;
}

export function storeRecoveryCodes(json: string) {
  const codes: string[] = JSON.parse(json);
  return JSON.stringify(codes.map(code=>digestPattern.test(code)?code:recoveryDigest(code)));
}

export async function readRecoveryDigests(stored: string) {
  if (stored.startsWith("[")) return stored;
  // Convert legacy encrypted codes on the next successful redemption.
  const json = await symmetricDecrypt({key:authConfiguration().secret,data:stored});
  return storeRecoveryCodes(json);
}

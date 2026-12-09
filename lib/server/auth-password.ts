import "server-only";
import * as crypto from "node:crypto";
import { verifyPassword as verifyLegacyPassword } from "better-auth/crypto";

const cost = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 } as const;

// The Node type definitions predate the native Argon2 API.
type NativeArgon2 = (
  algorithm: "argon2id",
  parameters: typeof cost & { message: Buffer; nonce: Buffer },
  callback: (error: Error | null, tag: Buffer) => void,
) => void;

const nativeArgon2 = (crypto as typeof crypto & { argon2?: NativeArgon2 }).argon2;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  const message = Buffer.from(password, "utf8");
  const argon2 = nativeArgon2;
  if (typeof argon2 === "function") {
    return new Promise((resolveTag, reject) => {
      argon2("argon2id", { message, nonce: salt, ...cost }, (error, tag) => {
        if (error) reject(error);
        else resolveTag(tag);
      });
    });
  }

  const { argon2idAsync } = await import("@noble/hashes/argon2.js");
  const tag = await argon2idAsync(message, salt, {
    m: cost.memory,
    t: cost.passes,
    p: cost.parallelism,
    dkLen: cost.tagLength,
    version: 0x13,
  });
  return Buffer.from(tag);
}

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const tag = await derive(password, salt);
  return `argon2id:v1:${salt.toString("hex")}:${tag.toString("hex")}`;
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  if (!hash.startsWith("argon2id:")) return verifyLegacyPassword({ hash, password });
  const match = /^argon2id:v1:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(hash);
  if (!match) return false;

  const tag = await derive(password, Buffer.from(match[1], "hex"));
  return crypto.timingSafeEqual(tag, Buffer.from(match[2], "hex"));
}

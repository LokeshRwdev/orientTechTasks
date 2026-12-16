import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getSupabaseSecretKey } from "@/lib/supabase/env";

function encryptionKey() {
  const secret = getSupabaseSecretKey();
  if (!secret) throw new Error("Configure the server-side Supabase secret key to manage public note links.");
  return createHash("sha256").update(`otgrip-note-link:${secret}`).digest();
}

export function encryptNoteLinkToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function decryptNoteLinkToken(payload: string) {
  const bytes = Buffer.from(payload, "base64url");
  if (bytes.length < 29) throw new Error("The saved public link is invalid.");
  const iv = bytes.subarray(0, 12);
  const tag = bytes.subarray(12, 28);
  const encrypted = bytes.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

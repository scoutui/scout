import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function keyFrom(authSecret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", authSecret, "", "scout notification destination", 32));
}

/** Encrypts `text` with a key derived from `authSecret`, as base64 of the IV, the authentication tag and the ciphertext. */
export function encryptSecret(text: string, authSecret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyFrom(authSecret), iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

/** The text `encryptSecret` encrypted. Throws when `authSecret` is a different one or `stored` was altered. */
export function decryptSecret(stored: string, authSecret: string): string {
  const bytes = Buffer.from(stored, "base64");
  const decipher = createDecipheriv(ALGORITHM, keyFrom(authSecret), bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

/**
 * @file Account-bound Web Crypto AES-GCM 256-bit encryption helpers for private team chat.
 */

const ENC_PREFIX = "enc:v1:";
const KEY_SALT = "ndhu-monster-factory-chat-v1";

/**
 * Convert raw bytes to base64 string cleanly across browser and Node runtimes.
 * @param bytes Uint8Array byte buffer.
 * @returns Base64 encoded string.
 */
function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/**
 * Decode base64 string into Uint8Array across browser and Node runtimes.
 * @param b64 Base64 encoded string.
 * @returns Decoded Uint8Array.
 */
function fromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Check whether a stored chat payload string is AES-GCM encrypted.
 * @param value Raw text or encrypted payload string.
 * @returns True if value carries the `enc:v1:` envelope prefix.
 */
export function isEncryptedPayload(value: string): boolean {
  return value.startsWith(ENC_PREFIX);
}

/**
 * Derive an AES-GCM 256-bit CryptoKey from a team passphrase and account-bound context.
 * @param passphrase Team chat passphrase or account-unlocked secret.
 * @returns Derived AES-GCM CryptoKey.
 */
export async function deriveAccountBoundChatKey(passphrase: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase.trim() || "monster-lab-default-room"),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(KEY_SALT),
      iterations: 60_000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Encrypt plaintext chat content using AES-GCM with a random 96-bit IV.
 * @param plaintext Plaintext chat message body.
 * @param key Derived AES-GCM CryptoKey.
 * @returns Encrypted envelope string `enc:v1:<iv>:<ciphertext>`.
 */
export async function encryptChatText(plaintext: string, key: CryptoKey): Promise<string> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuf = await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  return `${ENC_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuf))}`;
}

/**
 * Decrypt an `enc:v1:` AES-GCM envelope back to plaintext, returning null if key or account is unauthorized.
 * @param payload Encrypted envelope string.
 * @param key Derived AES-GCM CryptoKey for the signed-in account.
 * @returns Decrypted plaintext string, or null when decryption fails.
 */
export async function decryptChatText(payload: string, key: CryptoKey): Promise<string | null> {
  if (!isEncryptedPayload(payload)) return payload;
  const body = payload.slice(ENC_PREFIX.length);
  const [ivB64, cipherB64] = body.split(":");
  if (!ivB64 || !cipherB64) return null;
  try {
    const iv = fromBase64(ivB64);
    const cipher = fromBase64(cipherB64);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      cipher as BufferSource,
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}

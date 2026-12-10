import crypto from "node:crypto";

const MASTER_SECRET =
  process.env.WHATSAPP_ENCRYPTION_KEY ||
  process.env.JWT_SECRET ||
  "mytask-crm-aes256-gcm-master-key-32b-secure";

const SALT = "mytask_waba_salt_2026_enterprise";
const KEY = crypto.scryptSync(MASTER_SECRET, SALT, 32);

/**
 * Encrypts a sensitive string (e.g. Meta Permanent Access Token) using AES-256-GCM.
 * Stored format: {iv_hex}:{auth_tag_hex}:{ciphertext_hex}
 */
export function encryptToken(plainText: string): string {
  if (!plainText) return "";

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", KEY, iv);

  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypts an AES-256-GCM encrypted token.
 * If the input does not match the 3-part hex format, returns the raw input safely.
 */
export function decryptToken(cipherPayload: string): string {
  if (!cipherPayload) return "";

  const parts = cipherPayload.split(":");
  if (parts.length !== 3) {
    // Fallback: If unencrypted plain token exists
    return cipherPayload;
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  if (!ivHex || !authTagHex || !encryptedHex) {
    return cipherPayload;
  }

  try {
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", KEY, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  } catch (error) {
    console.error("❌ Failed to decrypt WhatsApp access token:", error);
    throw new Error("Failed to decrypt secure token. Encryption key mismatch or corrupted data.");
  }
}

/**
 * Returns the last 4 characters of a token for display in the UI.
 */
export function maskToken(token: string): string {
  if (!token) return "";
  const trimmed = token.trim();
  if (trimmed.length <= 4) return trimmed;
  return trimmed.slice(-4);
}

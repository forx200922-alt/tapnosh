const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ENCRYPTION_PREFIX = "v1";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function importChipKey(secret: string): Promise<CryptoKey> {
  let rawKey: Uint8Array<ArrayBuffer>;
  try {
    rawKey = base64UrlToBytes(secret);
  } catch {
    throw new Error("CHIP_KEY must be base64-encoded 32-byte key material");
  }

  if (rawKey.byteLength !== 32) {
    throw new Error("CHIP_KEY must be base64-encoded 32-byte key material");
  }

  return crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export function generateChipPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function encryptChipPassword(password: string, secret: string): Promise<string> {
  const key = await importChipKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(password));
  return `${ENCRYPTION_PREFIX}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptChipPassword(envelope: string, secret: string): Promise<string> {
  const [version, encodedIv, encodedCiphertext, extra] = envelope.split(".");
  if (version !== ENCRYPTION_PREFIX || encodedIv === undefined || encodedCiphertext === undefined || extra !== undefined) {
    throw new Error("Invalid encrypted chip password");
  }

  const key = await importChipKey(secret);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlToBytes(encodedIv) },
    key,
    base64UrlToBytes(encodedCiphertext),
  );
  return decoder.decode(plaintext);
}

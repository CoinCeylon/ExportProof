const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/i;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Computes a lowercase 64-character hex SHA-256 digest from an ArrayBuffer or Uint8Array.
 * Works in both browsers and Node.js 20+ via Web Crypto API.
 */
export async function sha256HexFromBuffer(
  input: ArrayBuffer | Uint8Array
): Promise<string> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Computes the SHA-256 hex digest of a browser File/Blob without uploading it.
 */
export async function sha256HexFromFile(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  return sha256HexFromBuffer(buffer);
}

/**
 * Computes the SHA-256 hex digest of a UTF-8 string.
 */
export async function sha256HexFromText(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  return sha256HexFromBuffer(encoded);
}

export function isValidSha256Hex(value: string): boolean {
  return SHA256_HEX_REGEX.test(value.trim());
}

export function normalizeSha256Hex(value: string): string {
  return value.trim().toLowerCase();
}

export function formatShortHash(hash: string, prefixLen = 10, suffixLen = 8): string {
  if (hash.length <= prefixLen + suffixLen + 3) {
    return hash;
  }
  return `${hash.slice(0, prefixLen)}...${hash.slice(-suffixLen)}`;
}

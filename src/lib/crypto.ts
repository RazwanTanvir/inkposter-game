import { normalizeWord } from './matching';

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

export async function computeWordCommitment(salt: string, word: string): Promise<string> {
  const canonical = normalizeWord(word);
  const payload = new TextEncoder().encode(`${salt}:${canonical}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return toHex(digest);
}

export async function verifyWordCommitment(
  salt: string,
  word: string,
  expectedHash: string,
): Promise<boolean> {
  if (!salt || !word || !expectedHash) return false;
  const actual = await computeWordCommitment(salt, word);
  return actual === expectedHash.toLowerCase();
}

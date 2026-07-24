/**
 * Optional at-rest encryption of the exported JSON (§2). WebCrypto AES-GCM with
 * PBKDF2 key derivation. Off by default. Losing the passphrase means the data
 * is unrecoverable — the UI must make that unmistakable.
 */

const PBKDF2_ITERATIONS = 250_000;
const MAGIC = 'FCC-ENC-1';

interface EncryptedEnvelope {
  magic: string;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

// Cast typed arrays to BufferSource (works around TS 5.5's ArrayBufferLike typing).
const bs = (u: Uint8Array): BufferSource => u as unknown as BufferSource;

function toB64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function fromB64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    bs(enc.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: bs(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptString(plaintext: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: bs(iv) },
    key,
    bs(new TextEncoder().encode(plaintext)),
  );
  const envelope: EncryptedEnvelope = {
    magic: MAGIC,
    salt: toB64(salt.buffer),
    iv: toB64(iv.buffer),
    ciphertext: toB64(ciphertext),
  };
  return JSON.stringify(envelope);
}

export function isEncrypted(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw);
    return parsed?.magic === MAGIC && typeof parsed.ciphertext === 'string';
  } catch {
    return false;
  }
}

export async function decryptString(raw: string, passphrase: string): Promise<string> {
  const envelope = JSON.parse(raw) as EncryptedEnvelope;
  if (envelope.magic !== MAGIC) throw new Error('Not an encrypted finance file.');
  const key = await deriveKey(passphrase, fromB64(envelope.salt));
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bs(fromB64(envelope.iv)) },
    key,
    bs(fromB64(envelope.ciphertext)),
  );
  return new TextDecoder().decode(plaintext);
}

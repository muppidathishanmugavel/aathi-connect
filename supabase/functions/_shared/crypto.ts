// Shared AES-GCM helper for encrypting provider API keys & account tokens in server_provider_secrets.
// Only executed inside Supabase Edge Functions using SUPABASE_SERVICE_ROLE_KEY.

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

async function deriveKey(): Promise<CryptoKey> {
  const seed =
    Deno.env.get('APP_ENCRYPTION_SECRET') ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    'aathi-connect-fallback-seed';
  const hash = await crypto.subtle.digest('SHA-256', textEncoder.encode(seed));
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSecret(plainText: string): Promise<string> {
  const key = await deriveKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(plainText),
  );
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  let bin = '';
  for (let i = 0; i < combined.length; i += 1) {
    bin += String.fromCharCode(combined[i]);
  }
  return btoa(bin);
}

export async function decryptSecret(cipherText: string): Promise<string> {
  const raw = atob(cipherText);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  const iv = bytes.slice(0, 12);
  const data = bytes.slice(12);
  const key = await deriveKey();
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return textDecoder.decode(decrypted);
}

export function maskSecret(secret: string): string {
  const s = secret.trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}***${s.slice(-2)}`;
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

/**
 * Pure Web Crypto Web Push implementation (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
 *
 * - Runs natively in Cloudflare Workers and Node.js 22+ with zero external runtime dependencies.
 * - Works identically with APNs (iOS Safari PWA), FCM (Android Chrome), and Mozilla Autopush.
 */

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidConfig {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export interface PushSendResult {
  ok: boolean;
  status: number;
  expired: boolean;
  error?: string;
}

const textEncoder = new TextEncoder();

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function hmacSha256(
  keyBytes: Uint8Array<ArrayBuffer>,
  dataBytes: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, dataBytes);
  return new Uint8Array(sig);
}

function isCryptoKeyPair(val: CryptoKey | CryptoKeyPair): val is CryptoKeyPair {
  return 'publicKey' in val && 'privateKey' in val;
}

/**
 * Generates a fresh P-256 VAPID key pair (uncompressed 65-byte public key + 32-byte private key).
 */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const generated = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  if (!isCryptoKeyPair(generated)) {
    throw new Error('Expected ECDSA CryptoKeyPair');
  }
  const exportedPub = await crypto.subtle.exportKey('raw', generated.publicKey);
  if (!(exportedPub instanceof ArrayBuffer)) {
    throw new Error('Expected raw ArrayBuffer for VAPID public key');
  }
  const rawPub = new Uint8Array(exportedPub);
  const exportedPriv = await crypto.subtle.exportKey('jwk', generated.privateKey);
  if (exportedPriv instanceof ArrayBuffer || !exportedPriv.d) {
    throw new Error('Failed to export VAPID private scalar');
  }
  return {
    publicKey: toBase64Url(rawPub),
    privateKey: exportedPriv.d,
  };
}

/**
 * Builds an RFC 8292 `Authorization: vapid t=<jwt>, k=<pub>` header for a push endpoint.
 */
export async function buildVapidAuthHeader(
  endpoint: string,
  vapid: VapidConfig,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<string> {
  const aud = new URL(endpoint).origin;
  const pubBytes = fromBase64Url(vapid.publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key (expected 65-byte uncompressed P-256 point)');
  }

  const x = toBase64Url(pubBytes.subarray(1, 33));
  const y = toBase64Url(pubBytes.subarray(33, 65));
  const signingKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d: vapid.privateKey },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const headerB64 = toBase64Url(textEncoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadB64 = toBase64Url(
    textEncoder.encode(
      JSON.stringify({
        aud,
        exp: nowSeconds + 12 * 3600,
        sub: vapid.subject,
      })
    )
  );

  const signingInput = concatBytes(textEncoder.encode(`${headerB64}.${payloadB64}`));
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, signingInput)
  );
  const jwt = `${headerB64}.${payloadB64}.${toBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a push payload using RFC 8291 (`aes128gcm`) content encoding.
 */
export async function encryptWebPushPayload(
  payload: Uint8Array,
  p256dhB64u: string,
  authB64u: string
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPubBytes = fromBase64Url(p256dhB64u);
  const authBytes = fromBase64Url(authB64u);
  if (uaPubBytes.length !== 65 || uaPubBytes[0] !== 0x04) {
    throw new Error('Invalid subscriber p256dh key');
  }
  if (authBytes.length !== 16) {
    throw new Error('Invalid subscriber auth secret');
  }

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  if (!isCryptoKeyPair(ephemeral)) {
    throw new Error('Expected ECDH CryptoKeyPair');
  }
  const exportedAsPub = await crypto.subtle.exportKey('raw', ephemeral.publicKey);
  if (!(exportedAsPub instanceof ArrayBuffer)) {
    throw new Error('Expected raw ArrayBuffer for ephemeral public key');
  }
  const asPubBytes = new Uint8Array(exportedAsPub);
  const uaPubKey = await crypto.subtle.importKey(
    'raw',
    uaPubBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  // @cloudflare/workers-types の旧IDL由来で `public` が `$public` 定義になっているため交差型で実仕様に合わせる
  const ecdhParams: SubtleCryptoDeriveKeyAlgorithm & { public: CryptoKey } = {
    name: 'ECDH',
    public: uaPubKey,
  };
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(ecdhParams, ephemeral.privateKey, 256)
  );

  // RFC 8291 Section 3.3: Combine ECDH shared secret with auth secret
  const prkKey = await hmacSha256(authBytes, ecdhSecret);
  const keyInfo = concatBytes(
    textEncoder.encode('WebPush: info\u0000'),
    uaPubBytes,
    asPubBytes,
    new Uint8Array([1])
  );
  const ikm = await hmacSha256(prkKey, keyInfo);

  // RFC 8188 / RFC 8291 Section 3.4: Derive CEK (16 bytes) and NONCE (12 bytes)
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const prk = await hmacSha256(salt, ikm);

  const cekFull = await hmacSha256(
    prk,
    concatBytes(textEncoder.encode('Content-Encoding: aes128gcm\u0000'), new Uint8Array([1]))
  );
  const cek = cekFull.slice(0, 16);

  const nonceFull = await hmacSha256(
    prk,
    concatBytes(textEncoder.encode('Content-Encoding: nonce\u0000'), new Uint8Array([1]))
  );
  const nonce = nonceFull.slice(0, 12);

  // RFC 8188 final record delimiter 0x02 (no extra padding)
  const plaintext = concatBytes(payload, new Uint8Array([2]));
  if (plaintext.length > 4096 - 16) {
    throw new Error('Web Push payload exceeds single aes128gcm record size');
  }

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext)
  );

  // aes128gcm header: salt(16) || rs(4, BE=4096) || idlen(1, 65) || keyid(65)
  const header = concatBytes(
    salt,
    new Uint8Array([0x00, 0x00, 0x10, 0x00]),
    new Uint8Array([asPubBytes.length]),
    asPubBytes
  );
  return concatBytes(header, ciphertext);
}

/**
 * Encrypts and sends a single Web Push notification.
 */
export async function sendWebPush(
  subscription: PushSubscriptionRecord,
  payloadObj: Record<string, unknown>,
  vapid: VapidConfig,
  options?: { ttlSeconds?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' }
): Promise<PushSendResult> {
  const payloadBytes = textEncoder.encode(JSON.stringify(payloadObj));
  const [authHeader, encryptedBody] = await Promise.all([
    buildVapidAuthHeader(subscription.endpoint, vapid),
    encryptWebPushPayload(payloadBytes, subscription.p256dh, subscription.auth),
  ]);

  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(options?.ttlSeconds ?? 21600),
      Urgency: options?.urgency ?? 'normal',
    },
    body: encryptedBody,
  });

  if (res.ok) {
    return { ok: true, status: res.status, expired: false };
  }

  const errText = await res.text().catch(() => '');
  return {
    ok: false,
    status: res.status,
    expired: res.status === 404 || res.status === 410,
    error: errText.slice(0, 200),
  };
}

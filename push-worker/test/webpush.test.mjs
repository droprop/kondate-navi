import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVapidAuthHeader,
  encryptWebPushPayload,
  fromBase64Url,
  generateVapidKeys,
  toBase64Url,
} from '../src/webpush.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function concatBytes(...chunks) {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, dataBytes));
}

test('VAPID ES256 JWT header verifies with generated public key', async () => {
  const keys = await generateVapidKeys();
  const header = await buildVapidAuthHeader(
    'https://fcm.googleapis.com/fcm/send/example-token',
    {
      subject: 'mailto:kondateboard@rndesk.day',
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    },
    1700000000
  );

  assert.match(header, /^vapid t=[^,]+, k=[^,]+$/);
  const jwt = header.slice('vapid t='.length, header.indexOf(', k='));
  const [hB64, pB64, sigB64] = jwt.split('.');

  const parsedPayload = JSON.parse(decoder.decode(fromBase64Url(pB64)));
  assert.equal(parsedPayload.aud, 'https://fcm.googleapis.com');
  assert.equal(parsedPayload.sub, 'mailto:kondateboard@rndesk.day');
  assert.equal(parsedPayload.exp, 1700000000 + 12 * 3600);

  const pubKey = await crypto.subtle.importKey(
    'raw',
    fromBase64Url(keys.publicKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    pubKey,
    fromBase64Url(sigB64),
    encoder.encode(`${hB64}.${pB64}`)
  );
  assert.equal(valid, true);
});

test('RFC 8291 aes128gcm payload round-trips cleanly back to original UTF-8 JSON', async () => {
  // Simulate a browser PushSubscription keypair (UA)
  const uaPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const uaPubBytes = new Uint8Array(await crypto.subtle.exportKey('raw', uaPair.publicKey));
  const authBytes = crypto.getRandomValues(new Uint8Array(16));

  const original = JSON.stringify({
    title: '🥢 今日はおはしを持っていこう！',
    body: '豚丼（麦ごはん）・七草風汁 ほか｜新年の始まりは七草風汁です。',
    url: '/?from=push_morning',
  });

  const encrypted = await encryptWebPushPayload(
    encoder.encode(original),
    toBase64Url(uaPubBytes),
    toBase64Url(authBytes)
  );

  // Independent RFC 8291 / RFC 8188 decryption as a Push Service / User Agent
  const salt = encrypted.subarray(0, 16);
  const rs = new DataView(encrypted.buffer, encrypted.byteOffset + 16, 4).getUint32(0, false);
  const idlen = encrypted[20];
  assert.equal(rs, 4096);
  assert.equal(idlen, 65);

  const asPubBytes = encrypted.subarray(21, 21 + idlen);
  const ciphertext = encrypted.subarray(21 + idlen);

  const asPubKey = await crypto.subtle.importKey(
    'raw',
    asPubBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asPubKey }, uaPair.privateKey, 256)
  );

  const prkKey = await hmacSha256(authBytes, ecdhSecret);
  const ikm = await hmacSha256(
    prkKey,
    concatBytes(encoder.encode('WebPush: info\u0000'), uaPubBytes, asPubBytes, new Uint8Array([1]))
  );
  const prk = await hmacSha256(salt, ikm);
  const cek = (
    await hmacSha256(prk, concatBytes(encoder.encode('Content-Encoding: aes128gcm\u0000'), new Uint8Array([1])))
  ).subarray(0, 16);
  const nonce = (
    await hmacSha256(prk, concatBytes(encoder.encode('Content-Encoding: nonce\u0000'), new Uint8Array([1])))
  ).subarray(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const decrypted = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext)
  );

  // Verify trailing 0x02 delimiter
  assert.equal(decrypted[decrypted.length - 1], 2);
  const decoded = decoder.decode(decrypted.subarray(0, decrypted.length - 1));
  assert.equal(decoded, original);
});

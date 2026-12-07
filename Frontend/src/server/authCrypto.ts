// Universal WebCrypto + pure-JS EVM secp256k1/Keccak-256 auth & crypto module.
// Runs identically in Node.js (Vite middleware) and Cloudflare Workers with zero npm dependencies.

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PBKDF2_ITERATIONS = 100_000;
const HEX_RE = /^[0-9a-fA-F]+$/;

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (!clean || clean.length % 2 !== 0 || !HEX_RE.test(clean)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) {
    // Still burn constant loop over ab to avoid trivial length short-circuit timing
    let dummy = 1;
    for (let i = 0; i < ab.length; i++) dummy |= ab[i] ^ ab[i];
    return dummy === 0 && false;
  }
  return timingSafeEqualBytes(ab, bb);
}

// ==========================================
// 1. PBKDF2-SHA256 PASSWORD HASHING
// ==========================================
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [saltHex, expectedHex] = storedHash.split(':');
  if (!saltHex || !expectedHex) return false;

  try {
    const salt = hexToBytes(saltHex);
    const expectedBytes = hexToBytes(expectedHex);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );

    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as Uint8Array<ArrayBuffer>,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      expectedBytes.length * 8
    );

    return timingSafeEqualBytes(new Uint8Array(bits), expectedBytes);
  } catch {
    return false;
  }
}

// ==========================================
// 2. TOTP 2FA (RFC 6238, SHA-1, ±30s WINDOW)
// ==========================================
export function generateTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bits = '';
  for (let i = 0; i < bytes.length; i++) {
    bits += bytes[i].toString(2).padStart(8, '0');
  }
  let secret = '';
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, '0');
    secret += BASE32_ALPHABET[parseInt(chunk, 2)];
  }
  return secret;
}

export function base32Decode(secret: string): Uint8Array {
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (let i = 0; i < clean.length; i++) {
    const val = BASE32_ALPHABET.indexOf(clean[i]);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

export function buildTotpUri(secret: string, accountLabel: string, issuer = 'ZenxusBay'): string {
  const cleanIssuer = encodeURIComponent(issuer);
  const cleanLabel = encodeURIComponent(accountLabel || 'user');
  return `otpauth://totp/${cleanIssuer}:${cleanLabel}?secret=${encodeURIComponent(secret)}&issuer=${cleanIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpCode(secret: string, stepOffset = 0, nowMs = Date.now()): Promise<string> {
  const keyBytes = base32Decode(secret);
  if (keyBytes.length === 0) throw new Error('Invalid TOTP secret');
  const counter = Math.floor(nowMs / 1000 / 30) + stepOffset;
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  view.setUint32(0, hi, false);
  view.setUint32(4, lo, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes as Uint8Array<ArrayBuffer>,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return (binary % 1_000_000).toString().padStart(6, '0');
}

export async function verifyTotpCode(
  secret: string,
  codeRaw: string,
  window = 1,
  nowMs = Date.now()
): Promise<boolean> {
  const code = String(codeRaw || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code) || !secret) return false;
  let matched = false;
  for (let offset = -window; offset <= window; offset++) {
    const candidate = await generateTotpCode(secret, offset, nowMs);
    if (timingSafeEqualStrings(candidate, code)) {
      matched = true;
    }
  }
  return matched;
}

// ==========================================
// 3. TELEGRAM LOGIN WIDGET VERIFICATION
// ==========================================
export async function verifyTelegramLogin(
  payload: Record<string, unknown>,
  botToken: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<{ ok: boolean; error?: string; telegramId?: string; displayName?: string }> {
  if (!botToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' };
  }
  const hash = String(payload.hash || '').trim().toLowerCase();
  const id = String(payload.id || '').trim();
  const authDate = Number(payload.auth_date);

  if (!id || !hash || !Number.isFinite(authDate)) {
    return { ok: false, error: 'Missing required Telegram auth fields' };
  }
  if (Math.abs(nowSec - authDate) > 300) {
    return { ok: false, error: 'Telegram authorization expired (older than 5 minutes)' };
  }

  const entries = Object.entries(payload)
    .filter(([k, v]) => k !== 'hash' && v !== undefined && v !== null && String(v) !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`);

  const dataCheckString = entries.join('\n');
  const secretKeyBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken));
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    secretKeyBuf,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(dataCheckString))
  );
  const expectedHex = bytesToHex(sig);
  if (!timingSafeEqualStrings(expectedHex, hash)) {
    return { ok: false, error: 'Invalid Telegram signature' };
  }

  const firstName = String(payload.first_name || '').trim();
  const lastName = String(payload.last_name || '').trim();
  const username = String(payload.username || '').trim();
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || (username ? `@${username}` : `tg_${id}`);

  return { ok: true, telegramId: id, displayName };
}

// ==========================================
// 4. PURE-JS KECCAK-256 + SECP256K1 ECRECOVER (EVM PERSONAL_SIGN)
// ==========================================
const KECCAK_RC: bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const KECCAK_ROTC = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

const KECCAK_PILN = [
  0, 6, 12, 18, 24,
  3, 9, 10, 16, 22,
  1, 7, 13, 19, 20,
  4, 5, 11, 17, 23,
  2, 8, 14, 15, 21,
];

const MASK64 = 0xffffffffffffffffn;

function rotl64(x: bigint, n: number): bigint {
  if (n === 0) return x;
  return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
}

function keccakF1600(state: bigint[]): void {
  const b = new Array<bigint>(25).fill(0n);
  const c = new Array<bigint>(5).fill(0n);
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) {
        state[x + y] ^= d;
      }
    }
    for (let i = 0; i < 25; i++) {
      b[i] = rotl64(state[KECCAK_PILN[i]], KECCAK_ROTC[i]);
    }
    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 5; x++) {
        state[y + x] = b[y + x] ^ ((~b[y + ((x + 1) % 5)] & MASK64) & b[y + ((x + 2) % 5)]);
      }
    }
    state[0] ^= KECCAK_RC[round];
  }
}

export function keccak256(input: Uint8Array): Uint8Array {
  const rate = 136; // (1600 - 512) / 8
  const paddedLen = Math.ceil((input.length + 1) / rate) * rate;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] ^= 0x01; // Ethereum Keccak-256 domain separator
  padded[paddedLen - 1] ^= 0x80;

  const state = new Array<bigint>(25).fill(0n);
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let i = 0; i < rate / 8; i++) {
      const lo = BigInt(view.getUint32(offset + i * 8, true));
      const hi = BigInt(view.getUint32(offset + i * 8 + 4, true));
      state[i] ^= lo | (hi << 32n);
    }
    keccakF1600(state);
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) {
    const lane = state[i];
    outView.setUint32(i * 8, Number(lane & 0xffffffffn), true);
    outView.setUint32(i * 8 + 4, Number((lane >> 32n) & 0xffffffffn), true);
  }
  return out;
}

const SECP_P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const SECP_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const SECP_GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const SECP_GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;

interface JacPoint {
  x: bigint;
  y: bigint;
  z: bigint;
}

function mod(a: bigint, m: bigint): bigint {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  let res = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = mod(res * b, m);
    b = mod(b * b, m);
    e >>= 1n;
  }
  return res;
}

function modInv(a: bigint, m: bigint): bigint {
  let lm = 1n;
  let hm = 0n;
  let low = mod(a, m);
  let high = m;
  while (low > 1n) {
    const ratio = high / low;
    const nm = hm - lm * ratio;
    const nw = high - low * ratio;
    hm = lm;
    high = low;
    lm = nm;
    low = nw;
  }
  return mod(lm, m);
}

function jacDouble(p: JacPoint): JacPoint {
  if (p.z === 0n || p.y === 0n) return { x: 0n, y: 1n, z: 0n };
  const A = mod(p.x * p.x, SECP_P);
  const B = mod(p.y * p.y, SECP_P);
  const C = mod(B * B, SECP_P);
  const D = mod(2n * (mod((p.x + B) * (p.x + B), SECP_P) - A - C), SECP_P);
  const E = mod(3n * A, SECP_P);
  const F = mod(E * E, SECP_P);
  const X3 = mod(F - 2n * D, SECP_P);
  const Y3 = mod(E * (D - X3) - 8n * C, SECP_P);
  const Z3 = mod(2n * p.y * p.z, SECP_P);
  return { x: X3, y: Y3, z: Z3 };
}

function jacAdd(p: JacPoint, q: JacPoint): JacPoint {
  if (p.z === 0n) return q;
  if (q.z === 0n) return p;
  const Z1Z1 = mod(p.z * p.z, SECP_P);
  const Z2Z2 = mod(q.z * q.z, SECP_P);
  const U1 = mod(p.x * Z2Z2, SECP_P);
  const U2 = mod(q.x * Z1Z1, SECP_P);
  const S1 = mod(p.y * q.z * Z2Z2, SECP_P);
  const S2 = mod(q.y * p.z * Z1Z1, SECP_P);
  if (U1 === U2) {
    if (S1 === S2) return jacDouble(p);
    return { x: 0n, y: 1n, z: 0n };
  }
  const H = mod(U2 - U1, SECP_P);
  const I = mod(4n * H * H, SECP_P);
  const J = mod(H * I, SECP_P);
  const r = mod(2n * (S2 - S1), SECP_P);
  const V = mod(U1 * I, SECP_P);
  const X3 = mod(r * r - J - 2n * V, SECP_P);
  const Y3 = mod(r * (V - X3) - 2n * S1 * J, SECP_P);
  const Z3 = mod(((p.z + q.z) * (p.z + q.z) - Z1Z1 - Z2Z2) * H, SECP_P);
  return { x: X3, y: Y3, z: Z3 };
}

function jacMul(p: JacPoint, scalar: bigint): JacPoint {
  let k = mod(scalar, SECP_N);
  let acc: JacPoint = { x: 0n, y: 1n, z: 0n };
  let cur = p;
  while (k > 0n) {
    if (k & 1n) acc = jacAdd(acc, cur);
    cur = jacDouble(cur);
    k >>= 1n;
  }
  return acc;
}

function toAffine(p: JacPoint): { x: bigint; y: bigint } | null {
  if (p.z === 0n) return null;
  const zInv = modInv(p.z, SECP_P);
  const zInv2 = mod(zInv * zInv, SECP_P);
  const zInv3 = mod(zInv2 * zInv, SECP_P);
  return {
    x: mod(p.x * zInv2, SECP_P),
    y: mod(p.y * zInv3, SECP_P),
  };
}

function bigIntToBytes32(val: bigint): Uint8Array {
  const hex = val.toString(16).padStart(64, '0');
  return hexToBytes(hex);
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  return BigInt('0x' + bytesToHex(bytes));
}

export function privateKeyToAddress(privateKeyHex: string): string {
  const priv = bytesToBigInt(hexToBytes(privateKeyHex));
  if (priv <= 0n || priv >= SECP_N) throw new Error('Invalid private key');
  const pub = toAffine(jacMul({ x: SECP_GX, y: SECP_GY, z: 1n }, priv));
  if (!pub) throw new Error('Invalid public key');
  const pubBytes = new Uint8Array(64);
  pubBytes.set(bigIntToBytes32(pub.x), 0);
  pubBytes.set(bigIntToBytes32(pub.y), 32);
  const addrHash = keccak256(pubBytes);
  return '0x' + bytesToHex(addrHash.slice(12));
}

export function ethereumPersonalMessageHash(message: string): Uint8Array {
  const msgBytes = new TextEncoder().encode(message);
  const prefixBytes = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
  const combined = new Uint8Array(prefixBytes.length + msgBytes.length);
  combined.set(prefixBytes, 0);
  combined.set(msgBytes, prefixBytes.length);
  return keccak256(combined);
}

// Deterministic RFC6979-style test helper for signing EVM personal_sign messages in tests/sandbox
export async function signPersonalMessageWithPrivateKey(
  privateKeyHex: string,
  message: string
): Promise<string> {
  const d = bytesToBigInt(hexToBytes(privateKeyHex));
  const digest = ethereumPersonalMessageHash(message);
  const z = bytesToBigInt(digest);
  // Deterministic k derived from H(priv || digest) mod N (safe for secp256k1 test signing)
  const kSeed = new Uint8Array(64);
  kSeed.set(hexToBytes(privateKeyHex), 0);
  kSeed.set(digest, 32);
  const kHash = await crypto.subtle.digest('SHA-256', kSeed);
  const k = mod(bytesToBigInt(new Uint8Array(kHash)), SECP_N - 1n) + 1n;

  const rPoint = toAffine(jacMul({ x: SECP_GX, y: SECP_GY, z: 1n }, k));
  if (!rPoint) throw new Error('Signing failure');
  const r = mod(rPoint.x, SECP_N);
  let s = mod(modInv(k, SECP_N) * mod(z + r * d, SECP_N), SECP_N);
  let recId = Number(rPoint.y & 1n);
  if (s > SECP_N / 2n) {
    s = SECP_N - s;
    recId ^= 1;
  }
  const v = 27 + recId;
  return '0x' + bytesToHex(bigIntToBytes32(r)) + bytesToHex(bigIntToBytes32(s)) + v.toString(16).padStart(2, '0');
}

export function recoverPersonalSignAddress(message: string, signatureHex: string): string | null {
  try {
    const sigBytes = hexToBytes(signatureHex);
    if (sigBytes.length !== 65) return null;

    const r = bytesToBigInt(sigBytes.slice(0, 32));
    const s = bytesToBigInt(sigBytes.slice(32, 64));
    let v = sigBytes[64];
    if (v === 0 || v === 1) v += 27;
    if (v !== 27 && v !== 28) return null;

    if (r <= 0n || r >= SECP_N || s <= 0n || s >= SECP_N) return null;

    const recoveryId = v - 27;
    const x = r;
    if (x >= SECP_P) return null;

    // y^2 = x^3 + 7 mod P
    const alpha = mod(modPow(x, 3n, SECP_P) + 7n, SECP_P);
    const beta = modPow(alpha, (SECP_P + 1n) / 4n, SECP_P);
    if (mod(beta * beta, SECP_P) !== alpha) return null;

    const y = (beta & 1n) === BigInt(recoveryId & 1) ? beta : SECP_P - beta;
    const R: JacPoint = { x, y, z: 1n };

    const e = bytesToBigInt(ethereumPersonalMessageHash(message));
    const rInv = modInv(r, SECP_N);
    const u1 = mod(SECP_N - mod(e * rInv, SECP_N), SECP_N);
    const u2 = mod(s * rInv, SECP_N);

    const G: JacPoint = { x: SECP_GX, y: SECP_GY, z: 1n };
    const Q = toAffine(jacAdd(jacMul(G, u1), jacMul(R, u2)));
    if (!Q) return null;

    const pubBytes = new Uint8Array(64);
    pubBytes.set(bigIntToBytes32(Q.x), 0);
    pubBytes.set(bigIntToBytes32(Q.y), 32);
    const hash = keccak256(pubBytes);
    return '0x' + bytesToHex(hash.slice(12));
  } catch {
    return null;
  }
}

export function verifyWeb3PersonalSign(
  expectedAddress: string,
  message: string,
  signatureHex: string
): boolean {
  if (!/^0x[a-fA-F0-9]{40}$/.test(String(expectedAddress || '').trim())) return false;
  const recovered = recoverPersonalSignAddress(message, signatureHex);
  if (!recovered) return false;
  return recovered.toLowerCase() === expectedAddress.trim().toLowerCase();
}

export function buildWeb3SignMessage(walletAddress: string, nonce: string, domain: string): string {
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    walletAddress,
    '',
    'Sign this one-time cryptographic challenge to authenticate your session. No gas fee or transaction is triggered.',
    '',
    `Nonce: ${nonce}`,
  ].join('\n');
}

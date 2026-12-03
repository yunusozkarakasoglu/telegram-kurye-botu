/* ==========================================================================
   webpush.ts — Web Push (VAPID + aes128gcm) — sağlayıcı hesabı gerekmez
   PWA (Android Chrome) ve iOS 16.4+ (ana ekrana eklenmiş PWA) çalışır.
   Gerekli env: VAPID_PUBLIC (base64url, 65 bayt) · VAPID_PRIVATE (base64url, 32 bayt)
                VAPID_SUBJECT (mailto:... veya https://...)
   ========================================================================== */

export type WebPushAbone = { endpoint: string; keys: { p256dh: string; auth: string } };

export function b64u(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64uCoz(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob(t);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function birlestir(...parcalar: Uint8Array[]): Uint8Array {
  const n = parcalar.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parcalar) { out.set(p, o); o += p.length; }
  return out;
}

/** Abone JSON'u ayrıştır — geçersizse null. */
export function aboneCoz(token: string): WebPushAbone | null {
  try {
    const j = JSON.parse(token);
    const ep = String(j?.endpoint || "");
    const p256 = String(j?.keys?.p256dh || "");
    const auth = String(j?.keys?.auth || "");
    if (!/^https?:\/\//.test(ep) || p256.length < 40 || auth.length < 8) return null;
    return { endpoint: ep, keys: { p256dh: p256, auth } };
  } catch {
    return null;
  }
}

async function hmac256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key as unknown as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as unknown as ArrayBuffer));
}

/** HKDF (RFC 5869) — tek blok yeterli (16 bayt CEK, 12 bayt nonce ayrı çağrıda). */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, uzunluk: number): Promise<Uint8Array> {
  const prk = await hmac256(salt, ikm);
  const t = await hmac256(prk, birlestir(info, new Uint8Array([1])));
  return t.slice(0, uzunluk);
}

/** VAPID JWT (ES256) — `vapid t=<jwt>, k=<public>` başlığında kullanılır. */
async function vapidJwt(endpoint: string, env: Record<string, unknown>): Promise<string | null> {
  const pub = String(env.VAPID_PUBLIC || "");
  const priv = String(env.VAPID_PRIVATE || "");
  const subject = String(env.VAPID_SUBJECT || "mailto:destek@packonexpress.com");
  if (!pub || !priv) return null;
  const pubRaw = b64uCoz(pub);
  if (pubRaw.length !== 65) return null;
  const jwk: JsonWebKey = {
    kty: "EC", crv: "P-256", d: priv,
    x: b64u(pubRaw.slice(1, 33)), y: b64u(pubRaw.slice(33, 65)),
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const aud = new URL(endpoint).origin;
  const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const govde = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject,
  })}`;
  const imza = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(govde));
  return `${govde}.${b64u(imza)}`;
}

/** aes128gcm gövdesi üret (RFC 8188). */
async function sifrele(metin: string, abone: WebPushAbone): Promise<Uint8Array | null> {
  const uaPub = b64uCoz(abone.keys.p256dh);
  const authSecret = b64uCoz(abone.keys.auth);
  if (uaPub.length !== 65 || authSecret.length < 16) return null;
  const uaKey = await crypto.subtle.importKey("raw", uaPub as unknown as ArrayBuffer, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const asKeys = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey) as ArrayBuffer);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, asKeys.privateKey, 256));
  // RFC 8291: PRK = HKDF(auth_secret, ecdh, "WebPush: info" || ua_pub || as_pub)
  const prk = await hmac256(authSecret, ecdh);
  const ikm = await hmac256(prk, birlestir(
    new TextEncoder().encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const ckKey = await crypto.subtle.importKey("raw", cek as unknown as ArrayBuffer, "AES-GCM", false, ["encrypt"]);
  // tek kayıt + son kayıt işareti (0x02)
  const duz = birlestir(new TextEncoder().encode(metin), new Uint8Array([2]));
  const sifreli = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce as unknown as ArrayBuffer, tagLength: 128 }, ckKey, duz as unknown as ArrayBuffer));
  const rs = new Uint8Array([0, 0, 16, 0]);                 // 4096
  return birlestir(salt, rs, new Uint8Array([asPub.length]), asPub, sifreli);
}

export type PushSonuc = { ok: boolean; status?: number; neden?: string };

/** Tek aboneye bildirim gönder. */
export async function webPushGonder(
  env: Record<string, unknown>, abone: WebPushAbone, baslik: string, govde: string, url = "/kurye",
): Promise<PushSonuc> {
  const jwt = await vapidJwt(abone.endpoint, env);
  if (!jwt) return { ok: false, neden: "vapid_yok" };
  const yuk = JSON.stringify({ title: baslik, body: govde, url });
  const gov = await sifrele(yuk, abone);
  if (!gov) return { ok: false, neden: "sifreleme" };
  try {
    const r = await fetch(abone.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${jwt}, k=${String(env.VAPID_PUBLIC || "")}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "3600",
        Urgency: "high",
      },
      body: gov as unknown as BodyInit,
    });
    if (r.status === 404 || r.status === 410) return { ok: false, status: r.status, neden: "abone_olu" };
    return { ok: r.ok, status: r.status };
  } catch (e) {
    return { ok: false, neden: String((e as Error)?.message || e).slice(0, 80) };
  }
}

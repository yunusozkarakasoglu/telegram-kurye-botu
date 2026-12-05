import type { Account, Env } from "./types";

const ITER = 100000;
const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function pbkdf2(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, key, 256);
  return hex(bits);
}
export function validPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
export async function makePinHash(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(pin, salt);
  return `v1$${ITER}$${hex(salt.buffer)}$${hash}`;
}
/** Aynı PIN/hash çifti 60 sn içinde tekrar doğrulanırsa PBKDF2 atlanır (giriş hızı).
 *  Anahtar `hash|pin` — isolate belleği, D1'e yazılmaz; 200 kayıtla sınırlı. */
const pinOnbellek = new Map<string, number>();
const PIN_CACHE_SN = 60;

export async function checkPinHash(pin: string, stored: string): Promise<boolean> {
  const anahtar = `${stored}|${pin}`;
  const simdi = Math.floor(Date.now() / 1000);
  const kayit = pinOnbellek.get(anahtar);
  if (kayit && simdi - kayit < PIN_CACHE_SN) return true;
  const sonuc = await checkPinHashYavas(pin, stored);
  if (sonuc) {
    if (pinOnbellek.size > 200) pinOnbellek.clear();
    pinOnbellek.set(anahtar, simdi);
  }
  return sonuc;
}

async function checkPinHashYavas(pin: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4) return false;
  const salt = new Uint8Array(parts[2].match(/../g)!.map((h) => parseInt(h, 16)));
  const hash = await pbkdf2(pin, salt);
  return hash === parts[3];
}
// F4: token imza anahtarı. Yeni ad: AUTH_SECRET; taşınana kadar BOT_TOKEN'a düşer.
function imzaAnahtari(env: Env): string {
  return String((env as unknown as Record<string, string>).AUTH_SECRET || env.BOT_TOKEN || "");
}

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
export async function pinToken(env: Env, account: number): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const sig = await hmac(imzaAnahtari(env), `${account}:${exp}`);
  return { token: `${exp}.${sig}`, exp };
}
export async function validPinToken(env: Env, account: number, token: string): Promise<boolean> {
  const [expS, sig] = (token || "").split(".");
  const exp = Number(expS);
  if (!exp || !sig || exp < Math.floor(Date.now() / 1000)) return false;
  return (await hmac(imzaAnahtari(env), `${account}:${exp}`)) === sig;
}
/** Erişim token'ı — kısa ömür (15 dk), süresi dolunca `/api/refresh` ile yenilenir. */
export async function loginToken(env: Env, account: number, ttlSn = 15 * 60): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(Date.now() / 1000) + ttlSn;
  const sig = await hmac(imzaAnahtari(env), `${account}:${exp}`);
  return { token: `${account}.${exp}.${sig}`, exp };
}
/** F2: yenileme token'ı — `${account}.${exp}.${jti}.${sig}` (HMAC). */
export async function refreshToken(env: Env, account: number): Promise<{ token: string; exp: number; jti: string }> {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  const jti = hex(crypto.getRandomValues(new Uint8Array(12)).buffer as ArrayBuffer);
  const sig = await hmac(imzaAnahtari(env), `${account}:${exp}:${jti}`);
  return { token: `${account}.${exp}.${jti}.${sig}`, exp, jti };
}

export async function validRefreshToken(env: Env, token: string): Promise<{ account: number; jti: string; exp: number } | null> {
  const [idS, expS, jti, sig] = (token || "").split(".");
  const account = Number(idS), exp = Number(expS);
  if (!Number.isInteger(account) || account <= 0 || !exp || !jti || !sig) return null;
  if (exp < Math.floor(Date.now() / 1000)) return null;
  if ((await hmac(imzaAnahtari(env), `${account}:${exp}:${jti}`)) !== sig) return null;
  return { account, jti, exp };
}

export async function validLoginToken(env: Env, token: string): Promise<number | null> {
  const [idS, expS, sig] = (token || "").split(".");
  const id = Number(idS), exp = Number(expS);
  if (!Number.isInteger(id) || id < 0 || !exp || !sig || exp < Math.floor(Date.now() / 1000)) return null;
  if ((await hmac(imzaAnahtari(env), `${id}:${exp}`)) !== sig) return null;
  return id;
}
export function pinSql(): string[] {
  return [
    "ALTER TABLE accounts ADD COLUMN pin_hash TEXT",
    "ALTER TABLE accounts ADD COLUMN pin_fail INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE accounts ADD COLUMN pin_lock REAL NOT NULL DEFAULT 0",
    "ALTER TABLE accounts ADD COLUMN pin_ok_until REAL NOT NULL DEFAULT 0",
  ];
}

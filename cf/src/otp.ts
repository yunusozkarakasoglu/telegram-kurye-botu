import type { Account, Env } from "./types";
import { checkPinHash, makePinHash } from "./pin";

/**
 * WhatsApp doğrulama kodu (OTP) katmanı.
 * Akış: telefon+PIN → 4 haneli kod (WhatsApp) → kod doğru → oturum.
 * Kod D1'de PBKDF2 özetiyle tutulur; challenge jetonu HMAC ile imzalanır.
 * PIN sıfırlama: telefon → kod → kısa ömürlü `reset` jetonu → yeni PIN.
 */

export const OTP_TTL = 5 * 60;          // kod ömrü
export const OTP_DENEME = 5;            // kod başına deneme hakkı
export const RESET_TTL = 10 * 60;       // pin sıfırlama jetonu ömrü
const TEKRAR_SN = 45;                   // aynı hesaba yeni kod için bekleme

const enc = new TextEncoder();

function anahtar(env: Env): string {
  return String((env as unknown as Record<string, string>).AUTH_SECRET || "");
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function imzala(env: Env, mesaj: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(anahtar(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(mesaj)));
}

function rastgeleKod(): string {
  const b = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
  return String(b).padStart(4, "0");
}

function rastgeleJeton(): string {
  return hex(crypto.getRandomValues(new Uint8Array(18)).buffer as ArrayBuffer);
}

export type OtpAmac = "giris" | "sifir";

export interface OtpKayit {
  challenge: string;
  kod: string;
  exp: number;
}

/** Yeni kod üretir ve D1'e yazar. Gönderim çağıranın işidir. */
export async function otpOlustur(env: Env, hesap: Account, amac: OtpAmac): Promise<OtpKayit> {
  const now = Math.floor(Date.now() / 1000);
  const onceki = await env.DB.prepare(
    "SELECT created_at FROM otp_codes WHERE account=? AND amac=? ORDER BY id DESC LIMIT 1",
  ).bind(hesap.id, amac).first<{ created_at: number }>();
  if (onceki && now - Number(onceki.created_at) < TEKRAR_SN) {
    const kalan = TEKRAR_SN - (now - Number(onceki.created_at));
    throw Object.assign(new Error(`Yeni kod için ${kalan} sn bekleyin.`), { status: 429, code: "otp_bekle" });
  }
  const kod = rastgeleKod();
  const kayit: OtpKayit = { challenge: rastgeleJeton(), kod, exp: now + OTP_TTL };
  await env.DB.prepare(
    `INSERT INTO otp_codes(account, phone, amac, kod_hash, challenge, deneme, exp, created_at)
     VALUES (?,?,?,?,?,0,?,?)`,
  ).bind(hesap.id, hesap.phone || null, amac, await makePinHash(kod), kayit.challenge, kayit.exp, now).run();
  // Aynı hesabın eski, kullanılmamış kodları geçersizleşsin (tek aktif kod).
  await env.DB.prepare(
    "UPDATE otp_codes SET kullanildi_at=? WHERE account=? AND amac=? AND challenge<>? AND kullanildi_at IS NULL",
  ).bind(now, hesap.id, amac, kayit.challenge).run();
  return kayit;
}

export type OtpSonuc =
  | { ok: true; hesap: number; phone: string | null }
  | { ok: false; error: string; code: string; status: number };

/** Kod doğrular: süre, deneme sayısı, tek kullanım. */
export async function otpDogrula(env: Env, challenge: string, kod: string, amac: OtpAmac): Promise<OtpSonuc> {
  const now = Math.floor(Date.now() / 1000);
  const satir = await env.DB.prepare("SELECT * FROM otp_codes WHERE challenge=? AND amac=?")
    .bind(challenge || "", amac).first<{ id: number; account: number; phone: string | null; kod_hash: string; deneme: number; exp: number; kullanildi_at: number | null }>();
  if (!satir) return { ok: false, error: "Doğrulama süresi doldu. Tekrar giriş yapın.", code: "otp_yok", status: 401 };
  if (satir.kullanildi_at) return { ok: false, error: "Bu kod kullanılmış. Yeni kod isteyin.", code: "otp_kullanildi", status: 409 };
  if (Number(satir.exp) < now) return { ok: false, error: "Kodun süresi doldu (5 dk). Yeni kod isteyin.", code: "otp_suresi", status: 410 };
  if (Number(satir.deneme) >= OTP_DENEME) return { ok: false, error: "Çok fazla deneme. Yeni kod isteyin.", code: "otp_kilit", status: 429 };

  if (!/^\d{4}$/.test(String(kod || ""))) {
    return { ok: false, error: "Kod 4 haneli olmalı.", code: "otp_bicim", status: 422 };
  }
  if (!(await checkPinHash(kod, satir.kod_hash))) {
    const deneme = Number(satir.deneme) + 1;
    await env.DB.prepare("UPDATE otp_codes SET deneme=? WHERE id=?").bind(deneme, satir.id).run();
    const kalan = OTP_DENEME - deneme;
    return {
      ok: false,
      error: kalan > 0 ? `Kod hatalı. Kalan deneme: ${kalan}` : "Kod hatalı. Yeni kod isteyin.",
      code: "otp_hatali",
      status: 401,
    };
  }
  await env.DB.prepare("UPDATE otp_codes SET kullanildi_at=? WHERE id=?").bind(now, satir.id).run();
  return { ok: true, hesap: Number(satir.account), phone: satir.phone };
}

/** PIN sıfırlama jetonu: `sifir.<hesap>.<exp>.<imza>` */
export async function sifirJetonu(env: Env, hesap: number): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(Date.now() / 1000) + RESET_TTL;
  const imza = await imzala(env, `sifir:${hesap}:${exp}`);
  return { token: `sifir.${hesap}.${exp}.${imza}`, exp };
}

export async function sifirJetonuGecerli(env: Env, token: string): Promise<number | null> {
  const [etiket, hesapS, expS, imza] = String(token || "").split(".");
  if (etiket !== "sifir" || !hesapS || !expS || !imza) return null;
  const hesap = Number(hesapS), exp = Number(expS);
  if (!Number.isInteger(hesap) || hesap <= 0) return null;
  if (exp < Math.floor(Date.now() / 1000)) return null;
  if ((await imzala(env, `sifir:${hesap}:${exp}`)) !== imza) return null;
  return hesap;
}
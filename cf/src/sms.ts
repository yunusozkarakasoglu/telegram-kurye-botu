import type { Env } from "./types";
import { dialNumber } from "./util";

/**
 * Netgsm OTP SMS (v3) — birincil doğrulama kanalı.
 * Uç: POST https://ext-api.netgsm.com.tr/sms/v3/send/otp
 * Kimlik: API anahtarı → `POST /auth/v3/token/refresh` → Bearer token (55 dk önbellek; token 24 saat geçerli).
 * Gerekli sırlar: SMS_API_KEY (+ isteğe bağlı SMS_BASLIK; hesabın kayıtlı başlığı, ör. "YOZKRAKSOGL").
 * Kısıtlar (OTP paketi): tek mesaj/tek alıcı, **Türkçe karakter yok**, yalnız yurt içi.
 */

const TOKEN_URL = "https://ext-api.netgsm.com.tr/auth/v3/token/refresh";
const OTP_URL = "https://ext-api.netgsm.com.tr/sms/v3/send/otp";
const TOKEN_TTL_SN = 55 * 60;

let onbellek: { token: string; bitis: number } | null = null;

export function smsAktif(env: Env): boolean {
  return !!env.SMS_API_KEY;
}

/** "+90 5xx…" → "+905XXXXXXXXX" (Netgsm OTP ucu yalnız bu biçimi kabul eder). */
export function smsNumara(phone: string | null | undefined): string {
  const e164 = dialNumber(phone || "");
  if (!/^\+90\d{10}$/.test(e164)) return "";
  return e164;
}

/** OTP paketi Türkçe karakter kabul etmez: ş/ı/ğ/ü/ö/ç → ASCII (karakter sayısı da düşer). */
const HARITA: Record<string, string> = {
  ş: "s", Ş: "S", ı: "i", İ: "I", ğ: "g", Ğ: "G",
  ü: "u", Ü: "U", ö: "o", Ö: "O", ç: "c", Ç: "C", â: "a", î: "i", û: "u",
};
export function ascii(metin: string): string {
  return metin.replace(/[şŞıİğĞüÜöÖçÇâîû]/g, (h) => HARITA[h] || h);
}

async function jeton(env: Env): Promise<string | null> {
  if (!env.SMS_API_KEY) return null;
  const simdi = Date.now();
  if (onbellek && onbellek.bitis > simdi) return onbellek.token;
  try {
    const r = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: env.SMS_API_KEY }),
    });
    if (!r.ok) return null;
    const j = (await r.json().catch(() => ({}))) as { access_token?: string; token?: string; expires_in?: number };
    const token = j.access_token || j.token || "";
    if (!token) return null;
    const omur = Math.min(Number(j.expires_in || 3600), TOKEN_TTL_SN);
    onbellek = { token, bitis: simdi + (omur - 60) * 1000 };
    return token;
  } catch {
    return null;
  }
}

export interface SmsSonuc {
  ok: boolean;
  hata?: string;
  /** Netgsm iş kimliği (rapor takibi: GET /sms/v3/report?jobId=…). */
  jobId?: string;
}

export async function smsGonder(env: Env, phone: string | null | undefined, metin: string): Promise<SmsSonuc> {
  if (!smsAktif(env)) return { ok: false, hata: "yapilandirilmadi" };
  const recipient = smsNumara(phone);
  if (!recipient) return { ok: false, hata: "telefon_gecersiz" };
  const token = await jeton(env);
  if (!token) return { ok: false, hata: "token_alinamadi" };

  try {
    const r = await fetch(OTP_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: String(env.SMS_BASLIK || "YOZKRAKSOGL"),
        recipient,
        text: ascii(metin).slice(0, 300),
      }),
    });
    const govde = (await r.json().catch(() => ({}))) as { jobId?: string; code?: string; message?: string; requestId?: string };
    if (r.status === 202 && govde.jobId) return { ok: true, jobId: govde.jobId };
    return { ok: false, hata: `${govde.code || r.status}:${govde.message || "?"}${govde.requestId ? ` (${govde.requestId})` : ""}` };
  } catch (e) {
    return { ok: false, hata: String((e as Error).message || e).slice(0, 200) };
  }
}
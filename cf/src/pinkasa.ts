import type { Env } from "./types";

/**
 * PIN kasası: PIN'in AES-GCM ile şifrelenmiş kopyası (`accounts.pin_enc`).
 * Amaç: “PIN’imi unuttum” akışında kullanıcının MEVCUT PIN’i WhatsApp’tan gönderilebilsin.
 * Anahtar AUTH_SECRET’tan türetilir (SHA-256) — PIN düz metin olarak D1’e yazılmaz.
 * pin_hash (PBKDF2) doğrulama için tek kaynak olmaya devam eder; kasa yalnız kurtarma içindir.
 */

const enc = new TextEncoder();

async function anahtar(env: Env): Promise<CryptoKey | null> {
  const sir = String((env as unknown as Record<string, string>).AUTH_SECRET || "");
  if (!sir) return null;
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(sir + "|pin-kasa-v1"));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function b64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function b64Coz(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export async function pinSakla(env: Env, pin: string): Promise<string | null> {
  const k = await anahtar(env);
  if (!k) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(pin));
  const birlesik = new Uint8Array(iv.length + ct.byteLength);
  birlesik.set(iv, 0);
  birlesik.set(new Uint8Array(ct), iv.length);
  return "v1$" + b64(birlesik.buffer as ArrayBuffer);
}

export async function pinAc(env: Env, sifreli: string | null | undefined): Promise<string | null> {
  if (!sifreli || !sifreli.startsWith("v1$")) return null;
  const k = await anahtar(env);
  if (!k) return null;
  try {
    const ham = b64Coz(sifreli.slice(3));
    const iv = ham.slice(0, 12);
    const ct = ham.slice(12);
    const acik = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, k, ct);
    return new TextDecoder().decode(acik);
  } catch {
    return null;
  }
}

/** Tahmin edilmesi kolay PIN'ler üretilmez (kasa boşsa yeni PIN üretilirken kullanılır). */
const ZAYIF_PIN = new Set([
  "0000", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999",
  "1234", "4321", "1212", "2121", "1122", "2580", "0123", "9876", "1357", "2468",
]);

/**
 * Kriptografik rastgele 4 haneli PIN.
 * `% 10000` yerine **red örnekleme** kullanılır: 2^32 tam bölünmediği için modulo yanlılığı oluşmasın.
 */
export function rastgelePin(): string {
  const sinir = Math.floor(0x100000000 / 10000) * 10000;   // 4.294.900.000
  for (let i = 0; i < 50; i++) {
    const deger = crypto.getRandomValues(new Uint32Array(1))[0];
    if (deger >= sinir) continue;                            // yanlış bölge → tekrar çek
    const pin = String(deger % 10000).padStart(4, "0");
    if (!ZAYIF_PIN.has(pin)) return pin;
  }
  // Aşırı düşük olasılıkla buraya düşerse son çare (yine CSPRNG):
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
}
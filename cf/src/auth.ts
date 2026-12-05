import type { Account, Env } from "./types";

/** initData doğrulama hatası → HTTP durum kodu. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const MAX_AGE_SECONDS = 86400; // 24 saat (vardiya boyunca geçerli)

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSign(key: BufferSource, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
}

/**
 * Telegram Mini App initData doğrulaması.
 * Anahtar zinciri: secret = HMAC_SHA256(bot_token, "WebAppData"); hash = HMAC_SHA256(secret, data_check_string).
 * data_check_string: "hash" ve "signature" hariç, anahtarların sıralı "key=value" listesi, "\n" ile ayrılmış.
 */
async function logAuthFailure(env: Env, initData: string, computed: string, hash: string, error: string) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS auth_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at REAL NOT NULL, error TEXT, hash TEXT, computed TEXT, keys TEXT, init_data TEXT)").run();
    await env.DB.prepare("INSERT INTO auth_log(at,error,hash,computed,keys,init_data) VALUES (?,?,?,?,?,?)")
      .bind(Date.now() / 1000, error, hash, computed, [...new URLSearchParams(initData).keys()].join(","), initData.slice(0, 3000)).run();
  } catch {}
}

/**
 * Oturum çözümü: Mini App başlığından initData; yoksa yalnızca `DEV_AUTH` secret'ı tanımlıysa
 * geliştirme başlığı (X-Dev-Auth + X-Dev-Tg). Üretimde DEV_AUTH tanımlı değilse bu yol kapalıdır.
 */
export async function identity(request: Request, env: Env): Promise<{ id: number; name: string; startParam: string }> {
  // F4: Telegram söküldü — initData kimliği yok; yalnız telefon+PIN (ve yerel DEV_AUTH).
  if (env.DEV_AUTH && request.headers.get("x-dev-auth") === env.DEV_AUTH) {
    const id = Number(request.headers.get("x-dev-tg") || 0);
    if (!id) throw new HttpError(401, "Geliştirme kimliği eksik.");
    return { id, name: "Geliştirme", startParam: "" };
  }
  throw new HttpError(401, "Yetkilendirme başlığı yok.");
}

import type { Account, Env } from "./types";
import { json } from "./apidto";
import { loginToken, pinToken, refreshToken } from "./pin";

/**
 * Oturum verme: erişim (15 dk) + PIN jetonu + yenileme (7 gün, rotation) + HttpOnly çerez.
 * `/api/giris` (PIN doğrulandıktan sonra) ve `/api/giris/kod` (WhatsApp kodu doğrulandıktan sonra)
 * aynı gövdeyi döndürsün diye tek yerde tutulur.
 */

const RT_COOKIE = "rt";

export function rtCerez(deger: string, maxAge: number): string {
  return `${RT_COOKIE}=${encodeURIComponent(deger)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export async function rtKaydet(db: D1Database, hesap: number, jti: string, exp: number, ua: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db.prepare("INSERT OR REPLACE INTO refresh_tokens(account,jti,created,expires,revoked,ua) VALUES (?,?,?,?,NULL,?)")
    .bind(hesap, jti, now, exp, ua.slice(0, 120)).run();
  await db.prepare("DELETE FROM refresh_tokens WHERE expires < ?").bind(now - 86400).run();
}

export async function oturumVer(env: Env, kisi: Account, request: Request): Promise<Response> {
  const t = await loginToken(env, kisi.id);
  const pt = await pinToken(env, kisi.id);
  const rt = await refreshToken(env, kisi.id);
  await rtKaydet(env.DB, kisi.id, rt.jti, rt.exp, request.headers.get("user-agent") || "");
  const yanit = json({
    ok: true,
    token: t.token,
    exp: t.exp,
    role: kisi.role,
    name: kisi.name,
    id: kisi.id,
    phone: kisi.phone,
    pin_must_change: !!kisi.pin_must_change,
    refresh: rt.token,
    refresh_exp: rt.exp,
    pin_token: pt.token,
    pin_exp: pt.exp,
  });
  yanit.headers.append("set-cookie", rtCerez(rt.token, 7 * 24 * 3600));
  return yanit;
}
/* ==========================================================================
   bildirim.ts — Bildirim katmanı (Telegram'dan bağımsız)
   Tek kapı: `bildir(bot, hesap, metin)`.
   Sıra: push (kayıtlı cihaz) → Telegram (yedek) → hiçbiri.
   Push sağlayıcı (FCM/APNs/WebPush) yapılandırılmadıysa sessizce Telegram'a düşer.
   ========================================================================== */
import type { Bot } from "./core";
import { aboneCoz, webPushGonder } from "./webpush";
import { fcmGonder, servisHesabi } from "./fcm";

export type Platform = "android" | "ios" | "web";
export type BildirimSonuc = { push: number; telegram: boolean; ms: number };

const GECERLI: Platform[] = ["android", "ios", "web"];

export function gecerliPlatform(p: unknown): Platform | null {
  const v = String(p || "").toLowerCase() as Platform;
  return GECERLI.includes(v) ? v : null;
}

/** Cihaz token'ı kaydet (aynı token tekrar gönderilirse güncellenir). */
export async function cihazKaydet(
  bot: Bot, account: number, platform: string, token: string,
): Promise<{ ok: boolean; code?: string }> {
  const plat = gecerliPlatform(platform);
  const t = String(token || "").trim();
  if (!plat) return { ok: false, code: "platform" };
  if (t.length < 8 || t.length > 4096) return { ok: false, code: "token" };
  const now = bot.now();
  await bot.db.run(
    `INSERT INTO devices(account,platform,token,created_at,last_seen,active)
     VALUES (?,?,?,?,?,1)
     ON CONFLICT(account,token) DO UPDATE SET platform=excluded.platform,
       last_seen=excluded.last_seen, active=1`,
    account, plat, t, now, now);
  // Aynı hesapta biriken eski abonelikleri buda (en yeni 5 kalsın)
  await bot.db.run(
    `DELETE FROM devices WHERE account=? AND id NOT IN (
       SELECT id FROM devices WHERE account=? ORDER BY last_seen DESC, id DESC LIMIT 5)`,
    account, account);
  return { ok: true };
}

/** Cihazı devre dışı bırak (çıkış / token yenilendi). */
export async function cihazSil(bot: Bot, account: number, token: string): Promise<boolean> {
  const n = await bot.db.run(
    "UPDATE devices SET active=0 WHERE account=? AND token=?", account, String(token || ""));
  return n > 0;
}

/** Hesabın aktif cihazları. */
export async function cihazlar(bot: Bot, account: number) {
  return bot.db.all<{ id: number; platform: string; token: string }>(
    "SELECT id, platform, token FROM devices WHERE account=? AND active=1 ORDER BY id DESC", account);
}

/**
 * Push gönderimi — sağlayıcı yapılandırılana kadar `0` döner (fail-soft).
 * FCM (Android/Web) veya APNs (iOS) entegrasyonu buraya eklenecek:
 *   - env.FCM_SERVICE_ACCOUNT → OAuth2 access token → POST /v1/projects/{id}/messages:send
 *   - env.APNS_KEY_ID/TEAM_ID/PRIVATE_KEY → HTTP/2 jwt → api.push.apple.com
 */
export async function pushGonder(bot: Bot, account: number, metin: string, baslik = "Kurye Paket Servis"): Promise<number> {
  const env = (bot as unknown as { env?: Record<string, unknown> }).env || {};
  if (!env.VAPID_PRIVATE && !env.FCM_SERVICE_ACCOUNT && !env.APNS_KEY_ID) return 0;  // sağlayıcı yok
  const fcmVar = !!servisHesabi(env);
  const list = await cihazlar(bot, account);
  if (!list.length) return 0;
  let gonderilen = 0;
  for (const d of list) {
    if (d.platform === "web") {
      const abone = aboneCoz(d.token);
      if (!abone) continue;
      const t0 = Date.now();
      const r = await webPushGonder(env, abone, baslik, metin);
      const ms = Date.now() - t0;
      if (r.ok) {
        gonderilen++;
        await bot.db.run("UPDATE devices SET last_ok_at=?, push_ok=push_ok+1, last_error=NULL WHERE id=?",
          Math.floor(Date.now() / 1000), d.id);
        continue;
      }
      console.warn("[push] hata", JSON.stringify({ id: d.id, status: r.status, neden: r.neden, ms }));
      await bot.db.run("UPDATE devices SET push_fail=push_fail+1, last_error=? WHERE id=?",
        String(r.neden || r.status || "hata").slice(0, 200), d.id);
      if (r.neden === "abone_olu") await cihazSil(bot, account, d.token);   // 404/410 → temizle
      continue;
    }
    // Android/iOS native (Capacitor + FCM): cihaz token'ı doğrudan FCM token'ıdır
    if ((d.platform === "android" || d.platform === "ios") && fcmVar) {
      const t0n = Date.now();
      const r = await fcmGonder(env, d.token, baslik, metin);
      if (r.ok) {
        gonderilen++;
        await bot.db.run("UPDATE devices SET last_ok_at=?, push_ok=push_ok+1, last_error=NULL WHERE id=?",
          Math.floor(Date.now() / 1000), d.id);
        continue;
      }
      console.warn("[fcm] hata", JSON.stringify({ id: d.id, status: r.status, neden: r.neden, ms: Date.now() - t0n }));
      await bot.db.run("UPDATE devices SET push_fail=push_fail+1, last_error=? WHERE id=?",
        String(r.neden || r.status || "hata").slice(0, 200), d.id);
      if (r.token_olu) await cihazSil(bot, account, d.token);
      continue;
    }
  }
  return gonderilen;
}

/**
 * Tek bildirim kapısı.
 * @param metin  Kullanıcıya gidecek düz metin
 * @param sadeceTelegram  Push'u atla (kritik/otomatik mesajlarda)
 */
export async function bildir(
  bot: Bot, account: number, metin: string, sadeceTelegram = false,
): Promise<BildirimSonuc> {
  let push = 0;
  if (!sadeceTelegram) {
    try { push = await pushGonder(bot, account, metin); } catch { push = 0; }
  }
  const t0 = Date.now();
  let telegram = false;
  const kapali = String(((bot as unknown as { env?: Record<string, unknown> }).env || {}).TELEGRAM_KAPALI || "") === "1";
  if (push === 0 && !kapali) {
    try { telegram = (await bot.send(account, metin)) != null; } catch { telegram = false; }
  }
  const ms = Date.now() - t0;
  if (push > 0 || !sadeceTelegram) {
    // Ölçüm izi: panel → Bilgi → Bildirim durumu (son 10 kayıt)
    try {
      await bot.db.log("info", "push", account,
        `push=${push} telegram=${telegram ? 1 : 0} ${ms}ms`);
    } catch { /* log yazımı akışı bozmaz */ }
  }
  return { push, telegram, ms };
}

/** Test/otomasyon: kanal durumu (hangi sağlayıcı hazır?). */
export function kanalDurumu(env: Record<string, unknown> | undefined) {
  const e = env || {};
  return {
    push: !!(e.FCM_SERVICE_ACCOUNT || e.APNS_KEY_ID),
    webpush: !!(e.VAPID_PRIVATE && e.VAPID_PUBLIC),
    fcm: !!e.FCM_SERVICE_ACCOUNT,
    telegram: false,   // F4: Telegram kanalı kaldırıldı
    sms: !!e.SMS_API_KEY,
  };
}
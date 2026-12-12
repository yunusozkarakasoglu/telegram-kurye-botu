import { Bot } from "./core";
import type { Account, Env, PackageRow } from "./types";
import { HttpError, identity } from "./auth";
import { adminRoutes } from "./apiadmin";
import { topluOdeme } from "./odemeler";
import { json, fail, pkgDto, settings, statesFor } from "./apidto";
export { json, fail } from "./apidto";
import * as apiCourier from "./apicourier";
import { vardiyaCourierRoutes } from "./vardiyakuryeapi";
import { vardiyaEngel } from "./vardiyaaktarim";
import { cihazKaydet, cihazSil, cihazlar, kanalDurumu } from "./bildirim";
import * as forms from "./forms";
import * as acceptFlow from "./accept";
import { dialNumber, validFullName, validPhone } from "./util";
import { checkPinHash, loginToken, makePinHash, pinToken, refreshToken, validLoginToken, validPin, validPinToken, validRefreshToken } from "./pin";
import { CANCEL_REASONS, PAYMENTS, MAX_PACKAGES, UNSPECIFIED } from "./constants";
import * as assign from "./assign";
import * as ops from "./ops";
import { oturumVer, rtCerez, rtKaydet } from "./oturum";
import { maskele, mesajGonder, waAktif } from "./whatsapp";
import { smsAktif, smsGonder } from "./sms";
import { siparisIzinli } from "./cari";
import { pinAc, pinSakla, rastgelePin } from "./pinkasa";

/**
 * Mini App JSON API'si.
 * Kimlik: X-Telegram-Init-Data (initData HMAC doğrulaması) → accounts.id.
 * İş kuralları: mevcut modüllerden çağrılır (accept/ops/forms/views). Burada yalnız taşıma biçimi vardır.
 */

/**
 * Rapor/ödeme aralığı çözücü (TR saat dilimi, gün sınırları).
 * Kapsamlar: today · week (bu hafta, pazartesi) · month (bu ay) · all · custom (from/to ISO).
 */
function aralikCoz(url: URL, simdi: number): {
  kapsam: string; start: number; end: number; etiket: string; from: string | null; to: string | null;
} {
  const TR = 3 * 3600;
  const gunBasi = (t: number) => Math.floor((t + TR) / 86400) * 86400 - TR;
  const iso = (t: number) => new Date((t + TR) * 1000).toISOString().slice(0, 10);
  const kapsamHam = String(url.searchParams.get("range") || "today").toLowerCase();
  const fromHam = String(url.searchParams.get("from") || "");
  const toHam = String(url.searchParams.get("to") || "");
  const gecerli = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x);

  if (fromHam || toHam) {
    const bas = gecerli(fromHam) ? Math.floor(Date.parse(fromHam + "T00:00:00+03:00") / 1000) : 0;
    const bit = gecerli(toHam) ? Math.floor(Date.parse(toHam + "T00:00:00+03:00") / 1000) + 86400 : simdi + 1;
    const etiket = `${iso(bas)} – ${iso(bit - 1)}`;
    return { kapsam: "custom", start: bas, end: bit, etiket, from: iso(bas), to: iso(bit - 1) };
  }
  if (kapsamHam === "all") {
    return { kapsam: "all", start: 0, end: simdi + 1, etiket: "Tüm zamanlar", from: null, to: null };
  }
  if (kapsamHam === "week") {
    const bugun = gunBasi(simdi);
    const gunNo = new Date((bugun + TR) * 1000).getUTCDay(); // 0=pazar
    const pazartesi = bugun - ((gunNo + 6) % 7) * 86400;
    return { kapsam: "week", start: pazartesi, end: simdi + 1, etiket: "Bu hafta", from: null, to: null };
  }
  if (kapsamHam === "month") {
    const bugun = gunBasi(simdi);
    const ay = new Date((bugun + TR) * 1000);
    const ayBasi = Date.UTC(ay.getUTCFullYear(), ay.getUTCMonth(), 1) / 1000 - TR;
    return { kapsam: "month", start: ayBasi, end: simdi + 1, etiket: "Bu ay", from: null, to: null };
  }
  if (kapsamHam === "30" || kapsamHam === "90") {   // eski istemciler
    const gun = Number(kapsamHam);
    return { kapsam: kapsamHam, start: simdi - gun * 86400, end: simdi + 1, etiket: `Son ${gun} gün`, from: null, to: null };
  }
  const bugun = gunBasi(simdi);
  return { kapsam: "today", start: bugun, end: simdi + 1, etiket: "Bugün", from: null, to: null };
}

async function readBody(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}



/** Bildirim listesi (ortak): /bildirimler ve /durum aynı biçimi döner. */
async function apiNotif(bot: Bot, account: number) {
  const rows = await bot.db.all<{ id: number; text: string; created_at: number; kind: string | null; ref: number | null }>(
    `SELECT n.id, n.text, n.created_at, n.kind, n.ref FROM notifications n JOIN notif_targets t ON t.notif=n.id
     WHERE t.account=? ORDER BY n.id DESC LIMIT 50`, account);
  const read = await bot.db.first<{ last_id: number }>("SELECT last_id FROM notif_read WHERE account=?", account);
  const lastId = read?.last_id ?? 0;
  return { items: rows, unread: rows.filter((r) => r.id > lastId).length, last_read: lastId };
}

/** Faz B1: aynı Idempotency-Key ile gelen ikinci istek aynı yanıtı döner (çift kayıt olmaz). */
async function idemJson(bot: Bot, account: number, endpoint: string, key: string, fn: () => Promise<any>): Promise<any> {
  if (!key) return fn();
  try {
    const row = await bot.db.first<{ response: string }>(
      "SELECT response FROM idempotency WHERE key=? AND account=? AND endpoint=? AND at>?",
      key, account, endpoint, bot.nowF() - 86400);
    if (row) return JSON.parse(row.response);
  } catch {}
  const payload = await fn();
  try {
    await bot.db.run("INSERT OR REPLACE INTO idempotency(key,account,endpoint,response,at) VALUES (?,?,?,?,?)",
      key, account, endpoint, JSON.stringify(payload ?? {}), bot.nowF());
  } catch {}
  return payload;
}

/** Faz B4: kurye/restoran başına dakikada en fazla N yazma. */
async function hizAsildi(bot: Bot, account: number, limit = 30): Promise<boolean> {
  const now = bot.nowF();
  const row = await bot.db.first<{ window_start: number; count: number }>(
    "SELECT window_start, count FROM rate_limit WHERE account=?", account);
  if (!row || now - row.window_start > 60) {
    await bot.db.run("INSERT OR REPLACE INTO rate_limit(account,window_start,count) VALUES (?,?,1)", account, now);
    return false;
  }
  if (row.count >= limit) return true;
  await bot.db.run("UPDATE rate_limit SET count=count+1 WHERE account=?", account);
  return false;
}

/** F2: refresh çerezi (HttpOnly) yardımcıları. */
const RT_COOKIE = "rt";
function cerezOku(request: Request, ad: string): string {
  const c = request.headers.get("cookie") || "";
  const m = c.split(";").map((x) => x.trim()).find((x) => x.startsWith(ad + "="));
  return m ? decodeURIComponent(m.slice(ad.length + 1)) : "";
}

/** Rotation toleransı: iptal edilmiş token 120 sn içinde hâlâ kabul edilir (çoklu sekme yarışı). */
const RT_GRACE_SN = 120;
async function rtGecerli(db: D1Database, account: number, jti: string): Promise<boolean> {
  const row = await db.prepare("SELECT revoked, expires FROM refresh_tokens WHERE account=? AND jti=?")
    .bind(account, jti).first<{ revoked: number | null; expires: number }>();
  if (!row) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Number(row.expires) <= now) return false;
  if (row.revoked && now - Number(row.revoked) > RT_GRACE_SN) return false;
  return true;
}
/** CSRF: Origin varsa aynı host olmalı. */
function kokenUygun(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
/** sert=true → tolerans penceresi olmadan anında iptal (çıkış/şüpheli kullanım). */
async function rtIptal(db: D1Database, jti: string, sert = false) {
  const now = Math.floor(Date.now() / 1000);
  if (sert) {
    await db.prepare("UPDATE refresh_tokens SET revoked=?, expires=0 WHERE jti=?").bind(now, jti).run();
    return;
  }
  await db.prepare("UPDATE refresh_tokens SET revoked=? WHERE jti=?").bind(now, jti).run();
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const bot = new Bot(env);
  if (url.pathname === "/api/log" && request.method === "POST") {
    try {
      const body = await readBody(request);
      await bot.db.ensureColumns();
      const rol = String(body.role || "istemci");
      await bot.db.log("istemci", ["kurye", "restoran", "yonetici"].includes(rol) ? rol : "istemci", null,
        String(body.extra || body.msg || JSON.stringify(body)).slice(0, 1000));
    } catch {}
    return json({ ok: true });
  }
  bot.ignoreNotifyErrors = true; // Mini App akışında bildirim hatası isteği bozmasın.
  // Giriş/sıfırlama uçları OTP tablosuna dokunur → şema (kolon + tablo) burada da hazır olmalı.
  if (url.pathname.startsWith("/api/giris") || url.pathname.startsWith("/api/sifirla")) {
    await bot.db.ensureColumns();
  }
  // GEÇİCİ TEST GİRİŞİ: tüm hesapların PIN'ini 1234 yapar ve listeyi döner. Kaldırılacak.
  if (url.pathname === "/api/giris" && request.method === "POST") {
    const body = await readBody(request);
    const phone = String(body.phone || "").replace(/\D/g, "").slice(-10);
    const pin = String(body.pin || "");
    if (phone.length < 3 || !validPin(pin)) return fail("Telefon veya PIN hatalı.", 401, "wrong_login");
    const adaylar = await env.DB.prepare(
      `SELECT * FROM accounts WHERE deleted=0 AND active=1 AND (
         CAST(id AS TEXT)=? OR
         replace(replace(replace(replace(replace(phone,' ',''),'(',''),')',''),'-',''),'+','') LIKE ?)`)
      .bind(phone, `%${phone}`).all<Account>();
    const match = (adaylar.results || []).find((a) =>
      String(a.phone || "").replace(/\D/g, "").slice(-10) === phone || String(a.id) === phone,
    );
    if (!match) return fail("Telefon veya PIN hatalı.", 401, "wrong_login");
    const now = Math.floor(Date.now() / 1000);
    if ((match.pin_lock || 0) > now) return fail("Çok fazla hatalı deneme. 1 dakika sonra tekrar deneyin.", 429, "locked");
    if (!match.pin_hash) return fail("Bu hesap için PIN oluşturulmamış. Yöneticinize başvurun.", 409, "pin_setup");
    if (!(await checkPinHash(pin, match.pin_hash))) {
      const fails = (match.pin_fail || 0) + 1;
      const lock = fails >= 3 ? now + 60 : 0;
      await env.DB.prepare("UPDATE accounts SET pin_fail=?, pin_lock=? WHERE id=?").bind(fails, lock, match.id).run();
      return fail(fails >= 3 ? "3 hatalı şifre. 1 dakika kilitlendi." : `Hatalı şifre. Kalan deneme: ${3 - fails}`, 401, "wrong_pin");
    }
    // PIN doğrulaması bu uçta yapıldı → pin_ok_until tazele (istemci X-Pin-Token ile işlem yapar)
    await env.DB.prepare("UPDATE accounts SET pin_fail=0, pin_lock=0, pin_ok_until=? WHERE id=?")
      .bind(Math.floor(Date.now() / 1000) + 24 * 3600, match.id).run();
    return oturumVer(env, { ...match, pin_fail: 0, pin_lock: 0 } as Account, request);
  }
  // Şifre hatırlatma durumu (istemci butonu buna göre aktif/pasif yapar)
  if (url.pathname === "/api/sifirla/durum" && request.method === "GET") {
    // Sıra (09.12.2026 kararı): WhatsApp birincil → SMS yedek.
    // Firma/başlık başvurusu onaylanınca SMS birincil olacak (bkz. Roadmaps).
    const sms = smsAktif(env), wa = waAktif(env);
    return json({
      aktif: wa || sms,
      kanal: wa ? "whatsapp" : sms ? "sms" : "yok",
      yedek: wa && sms ? "sms" : null,
      kod_uzunluk: 4,
    });
  }
  // PIN hatırlatma: telefon → mevcut PIN WhatsApp’a gider (kullanıcı kendi kendine çözer)
  if (url.pathname === "/api/sifirla/baslat" && request.method === "POST") {
    const body = await readBody(request);
    const phone = String(body.phone || "").replace(/\D/g, "").slice(-10);
    if (phone.length < 10) return fail("Telefon numarası geçersiz.", 422, "invalid");
    const kisi = await env.DB.prepare(
      `SELECT * FROM accounts WHERE deleted=0 AND active=1 AND replace(replace(replace(replace(replace(phone,' ',''),'(',''),')',''),'-',''),'+','') LIKE ?`,
    ).bind(`%${phone}`).first<Account>();
    if (!kisi) return fail("Sistemde bu şekilde kayıt bulunamadı.", 404, "hesap_yok");
    if (!kisi.pin_hash) return fail("Bu hesap için PIN tanımlı değil. Yöneticinize başvurun.", 409, "pin_yok");


    const now = Math.floor(Date.now() / 1000);
    if (Number(kisi.pin_kurtarma_at || 0) + 45 > now) {
      const kalan = 45 - (now - Number(kisi.pin_kurtarma_at || 0));
      return fail(`Yeni mesaj için ${kalan} sn bekleyin.`, 429, "bekle");
    }

    // Mevcut PIN kasada varsa o gönderilir; yoksa (eski kayıt) yeni PIN üretilip kaydedilir.
    let pin = await pinAc(env, kisi.pin_enc);
    let gecici = false;
    if (!pin) {
      pin = rastgelePin();
      gecici = true;
      await env.DB.prepare("UPDATE accounts SET pin_hash=?, pin_enc=?, pin_fail=0, pin_lock=0 WHERE id=?")
        .bind(await makePinHash(pin), await pinSakla(env, pin), kisi.id).run();
    }
    const metin = gecici
      ? `PackOn Express ŞİFRENİZ (yeni): ${pin}\nGiriş ekranında "Şifre" alanına yazın. Kimseyle paylaşmayın.`
      : `PackOn Express ŞİFRENİZ: ${pin}\nGiriş ekranında "Şifre" alanına yazın. Kimseyle paylaşmayın.`;
    if (!smsAktif(env) && !waAktif(env)) {
      return fail("Doğrulama kanalı şu an kapalı. Yöneticinize başvurun.", 503, "kanal_yok");
    }

    // 1) WhatsApp (birincil) · 2) olmazsa SMS (yedek) · 3) ikisi de yoksa hata
    let kanal = "";
    let waHata = "";
    if (waAktif(env)) {
      const sablonAd = String(env.WA_SABLON_PIN || "").trim();
      const g = await mesajGonder(env, kisi.phone, metin,
        sablonAd ? { ad: sablonAd, dil: String(env.WA_DIL || "tr") } : undefined);
      if (g.ok) {
        kanal = "whatsapp";
        await bot.db.log("info", "sifirla", kisi.id, `WA gönderildi wamid=${g.wamid || "-"} gecici=${gecici ? 1 : 0}`);
      } else {
        waHata = g.hata || "?";
        await bot.db.log("warn", "sifirla", kisi.id, `WA gönderilemedi: ${waHata} → SMS denenecek`);
      }
    }
    if (!kanal && smsAktif(env)) {
      const s1 = await smsGonder(env, kisi.phone, metin);
      if (s1.ok) {
        kanal = "sms";
        await bot.db.log("info", "sifirla", kisi.id, `SMS gönderildi jobId=${s1.jobId || "-"} gecici=${gecici ? 1 : 0}`);
      } else {
        await bot.db.log("err", "sifirla", kisi.id, `SMS gönderilemedi: ${s1.hata || "?"}`);
      }
    }
    if (!kanal) {
      const jeton = /code":\s*190|http_401/.test(waHata);
      return fail(
        jeton
          ? "WhatsApp bağlantısının süresi doldu. Yöneticinizden şifre isteyin."
          : "Doğrulama mesajı gönderilemedi. Lütfen sonra tekrar deneyin.",
        502, jeton ? "wa_token" : "gonderim_hatasi");
    }
    await env.DB.prepare("UPDATE accounts SET pin_kurtarma_at=? WHERE id=?").bind(now, kisi.id).run();
    const yanit: Record<string, unknown> = { ok: true, gonderildi: true, gecici, kanal, phone: maskele(kisi.phone) };
    if (String(env.WA_KURU || "") === "1") yanit.test_pin = pin;   // yalnız test ortamı
    return json(yanit);
  }
  // F2: erişim token'ı yenile (cookie veya gövdedeki refresh) — rotation
  if (url.pathname === "/api/refresh" && request.method === "POST") {
    if (!kokenUygun(request)) return fail("Geçersiz kaynak.", 403, "bad_origin");
    const body = await readBody(request).catch(() => ({} as any));
    const gelen = cerezOku(request, RT_COOKIE) || String(body.refresh || "");
    const okunan = await validRefreshToken(env, gelen);
    if (!okunan) return fail("Yenileme geçersiz. Tekrar giriş yapın.", 401, "refresh_invalid");
    if (!(await rtGecerli(env.DB, okunan.account, okunan.jti))) {
      return fail("Yenileme iptal edilmiş. Tekrar giriş yapın.", 401, "refresh_revoked");
    }
    const kisi = await env.DB.prepare("SELECT * FROM accounts WHERE id=?").bind(okunan.account).first<Account>();
    if (!kisi || kisi.deleted || !kisi.active) return fail("Hesap aktif değil.", 403, "account_inactive");
    await rtIptal(env.DB, okunan.jti);                    // rotation: eski jti geçersiz
    const t = await loginToken(env, okunan.account);
    const rt = await refreshToken(env, okunan.account);
    await rtKaydet(env.DB, okunan.account, rt.jti, rt.exp, request.headers.get("user-agent") || "");
    const y = json({ ok: true, token: t.token, exp: t.exp, refresh: rt.token, refresh_exp: rt.exp, role: kisi.role });
    y.headers.append("set-cookie", rtCerez(rt.token, 7 * 24 * 3600));
    return y;
  }

  // F2: çıkış — refresh token'ı iptal et
  if (url.pathname === "/api/cikis" && request.method === "POST") {
    const body = await readBody(request).catch(() => ({} as any));
    const gelen = cerezOku(request, RT_COOKIE) || String(body.refresh || "");
    const okunan = await validRefreshToken(env, gelen);
    if (okunan) await rtIptal(env.DB, okunan.jti, true);
    const y = json({ ok: true });
    y.headers.append("set-cookie", rtCerez("", 0));
    return y;
  }

  let user: Account;
  // (Faz E) isolate içi tek seferlik şema hazırlığı
  let ident: { id: number; name: string; startParam: string };
  const loginTok = request.headers.get("x-login-token") || "";
  let loginId: number | null = null;
  if (loginTok) loginId = await validLoginToken(env, loginTok);
  if (loginTok && loginId === null) return fail("Oturum süresi doldu. Tekrar giriş yapın.", 401, "login_required");
  if (loginId !== null) {
    ident = { id: loginId, name: "", startParam: "" };
  } else {
    try {
      ident = await identity(request, env);
    } catch (e: any) {
      return fail(e.message || "Yetkilendirme hatası", e instanceof HttpError ? e.status : 401, "unauthorized");
    }
  }
  const existing = await env.DB.prepare("SELECT * FROM accounts WHERE id=?").bind(ident.id).first<Account>();
  const path0 = url.pathname.replace(/^\/api/, "") || "/";
  // Hesaplar yalnız yönetici tarafından açılır; tanınmayan Telegram kimliği giriş ekranına düşer.
  if (!existing) {
    if (path0 === "/oturum") return json({ need_login: true, user: { id: ident.id, name: ident.name } });
    return fail("Bu Telegram hesabı tanımlı değil. Telefon ve PIN ile giriş yapın.", 403, "need_login");
  }
  user = existing!;
  const originalRole = user.role;
  const actAsCourier = originalRole === "yonetici" && request.headers.get("x-act-as") === "kurye";
  if (actAsCourier) user = { ...user, role: "kurye" };
  if (user.deleted || !user.active) {
    return fail("Hesabınız pasif veya silinmiş. Yöneticinizle iletişime geçin.", 403, "account_inactive");
  }
  await bot.db.ensureColumns();

  const path = url.pathname.replace(/^\/api/, "") || "/";
  const method = request.method.toUpperCase();

  // PIN kurulumu/doğrulaması (kurye ve restoran için zorunlu ikinci adım)
  if (path !== "/oturum" && (path.startsWith("/pin/") || originalRole !== "yonetici" || actAsCourier)) {
    // Faz E: PIN kolonları ensureColumns (versiyonlu, Cache API) tarafından hazırlanır — istek yolunda DDL yok.
    if (path === "/pin/durum" && method === "GET") {
      return json({ has_pin: !!user.pin_hash, phone: user.phone || null });
    }
    if (path === "/pin/olustur" && method === "POST") {
      if (user.pin_hash) return fail("PIN zaten oluşturulmuş.", 409, "conflict");
      const body = await readBody(request);
      const pin = String(body.pin || "");
      if (!validPin(pin)) return fail("PIN 4 haneli olmalı.", 422, "invalid");
      const hash = await makePinHash(pin);
      await env.DB.prepare("UPDATE accounts SET pin_hash=?, pin_enc=?, pin_fail=0, pin_lock=0, pin_ok_until=?, online=CASE WHEN role='kurye' THEN 1 ELSE online END WHERE id=?")
        .bind(hash, await pinSakla(env, pin), Math.floor(Date.now() / 1000) + 12 * 3600, user.id).run();
      if (actAsCourier) await env.DB.prepare("UPDATE accounts SET online=1 WHERE id=?").bind(user.id).run();
      const t = await pinToken(env, user.id);
      return json({ ok: true, ...t });
    }
    if (path === "/pin/dogrula" && method === "POST") {
      if (!user.pin_hash) return fail("Önce PIN oluşturun.", 409, "pin_setup");
      const now = Math.floor(Date.now() / 1000);
      if ((user.pin_lock || 0) > now) return fail("Çok fazla hatalı deneme. 1 dakika sonra tekrar deneyin.", 429, "locked");
      const body = await readBody(request);
      const pin = String(body.pin || "");
      if (await checkPinHash(pin, user.pin_hash)) {
        await env.DB.prepare("UPDATE accounts SET pin_fail=0, pin_lock=0, pin_ok_until=?, online=CASE WHEN role='kurye' THEN 1 ELSE online END WHERE id=?")
          .bind(Math.floor(Date.now() / 1000) + 12 * 3600, user.id).run();
        if (actAsCourier) await env.DB.prepare("UPDATE accounts SET online=1 WHERE id=?").bind(user.id).run();
        const t = await pinToken(env, user.id);
        return json({ ok: true, ...t });
      }
      const fails = (user.pin_fail || 0) + 1;
      const lock = fails >= 3 ? now + 60 : 0;
      await env.DB.prepare("UPDATE accounts SET pin_fail=?, pin_lock=? WHERE id=?").bind(fails, lock, user.id).run();
      return fail(fails >= 3 ? "3 hatalı şifre. 1 dakika kilitlendi." : `Hatalı şifre. Kalan deneme: ${3 - fails}`, 401, "wrong_pin");
    }
    if (path === "/pin/degistir" && method === "POST") {
      if (!user.pin_hash) return fail("Önce PIN oluşturun.", 409, "pin_setup");
      const body = await readBody(request);
      const oldPin = String(body.old_pin || "");
      const newPin = String(body.new_pin || "");
      if (!validPin(newPin)) return fail("Yeni PIN 4 haneli olmalı.", 422, "invalid");
      if (!(await checkPinHash(oldPin, user.pin_hash))) return fail("Mevcut PIN hatalı.", 401, "wrong_pin");
      const hash = await makePinHash(newPin);
      await env.DB.prepare("UPDATE accounts SET pin_hash=?, pin_enc=?, pin_must_change=0, pin_fail=0, pin_lock=0, pin_ok_until=? WHERE id=?")
        .bind(hash, await pinSakla(env, newPin), Math.floor(Date.now() / 1000) + 12 * 3600, user.id).run();
      if (actAsCourier) await env.DB.prepare("UPDATE accounts SET online=1 WHERE id=?").bind(user.id).run();
      return json({ ok: true });
    }
    if (path.startsWith("/pin/")) return fail("Bulunamadı", 404, "not_found");
    if (user.pin_must_change && !path.startsWith("/pin/")) {
      return fail("İlk girişte PIN'inizi değiştirmeniz gerekiyor.", 403, "pin_change_required");
    }
    if (loginId === null && !(originalRole === "yonetici" && !actAsCourier)) {
      if (!user.pin_hash) return fail("PIN oluşturmanız gerekiyor.", 403, "pin_setup");
      if (!(await validPinToken(env, user.id, request.headers.get("x-pin-token") || ""))) {
        return fail("PIN doğrulaması gerekli.", 401, "pin_required");
      }
    }
  }

  // Faz E: tohumlar (tarife/limit/bölge) istek yolunda DEĞİL, cron'da yazılır.
  // Her istekte ~20 INSERT OR IGNORE çalıştırmak D1'i boğuyordu.

  try {
    // ---------- oturum ----------
    if (path === "/oturum" && method === "GET") {
      if (originalRole !== "yonetici" && (user.pin_ok_until || 0) < Math.floor(Date.now() / 1000) && user.online) {
        await env.DB.prepare("UPDATE accounts SET online=0 WHERE id=?").bind(user.id).run();
        user = { ...user, online: 0 };
      }
      const incomplete = originalRole !== "yonetici" && (!user.phone ||
        (user.role === "kurye" && !validFullName(user.name)) ||
        (user.role === "restoran" && (!user.contact_name || !user.phone)));
      return json({
        incomplete,
        role: user.role,
        can_admin: originalRole === "yonetici",
        user: {
          id: user.id, name: user.name, phone: user.phone || null,
          contact_name: user.contact_name || null, online: !!user.online, locked: !!user.locked,
          busy: !!user.busy, busy_reason: user.busy_reason || null,
          pin_must_change: !!user.pin_must_change, tg_linked: !!user.tg_chat_id,
        },
        settings: await settings(bot),
      });
    }

    // ---------- kurye ----------
    if (path === "/havuz" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const pkgs = await bot.packages("p.courier IS NULL AND p.delivered_at IS NULL AND p.cancelled_at IS NULL");
      const states = await statesFor(bot, pkgs);
      const mine = await bot.activePackages(user.id);
      const reserved = await bot.db.all<{ package: number; expires: number }>(
        "SELECT package, expires FROM reservations WHERE courier=? AND expires>?", user.id, bot.nowF());
      return json({
        capacity: {
          limit: await bot.activeLimit(),
          active: mine.length,
          free: await bot.capacity(user.id),
          locked: !!user.locked || (await bot.capacity(user.id)) === 0,
        },
        priority: reserved.length ? { package: reserved[0].package, until: Math.floor(reserved[0].expires) } : null,
        packages: pkgs.map((p, i) => pkgDto(p, states[i])),
      });
    }

    // Faz C: tek uç — havuz + teklifler + bildirimler + kapasite (+ kendi paketlerim).
    // ?v=<damga> aynıysa yalnız {unchanged:true} döner → boş yoklama tek turda biter.
    if (path === "/durum" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const url = new URL(request.url);
      const v = url.searchParams.get("v") || "";
      const mine = url.searchParams.get("mine") === "1";
      // Tek sorguda damga: havuz + kendi paketlerim + son hareket + bildirim + teklif
      const sayac = await bot.db.first<{ pool: number; mine: number; son: number; notif: number; teklif: number }>(
        `SELECT (SELECT count(*) FROM packages WHERE courier IS NULL AND delivered_at IS NULL AND cancelled_at IS NULL) AS pool,
                (SELECT count(*) FROM packages WHERE courier=? AND delivered_at IS NULL AND cancelled_at IS NULL) AS mine,
                (SELECT COALESCE(max(COALESCE(accepted_at,0)+COALESCE(picked_up_at,0)*2+COALESCE(delivered_at,0)*3+COALESCE(cancelled_at,0)*4),0) FROM packages) AS son,
                (SELECT COALESCE(max(n.id),0) FROM notifications n JOIN notif_targets t ON t.notif=n.id WHERE t.account=?) AS notif,
                (SELECT COALESCE(max(expires),0) FROM claim_offers WHERE courier=?) AS teklif`,
        user.id, user.id, user.id);
      const damga = [sayac?.pool ?? 0, sayac?.mine ?? 0, sayac?.son ?? 0, sayac?.notif ?? 0, sayac?.teklif ?? 0, mine ? 1 : 0].join(".");
      if (v && v === damga) return json({ unchanged: true, v: damga });
      const pkgs = await bot.packages("p.courier IS NULL AND p.delivered_at IS NULL AND p.cancelled_at IS NULL");
      const durumlar = await statesFor(bot, pkgs);
      const azami = await bot.activeLimit();
      const bos = await bot.capacity(user.id);
      const benim = await bot.activePackages(user.id);
      const rezerve = await bot.db.all<{ package: number; expires: number }>(
        "SELECT package, expires FROM reservations WHERE courier=? AND expires>?", user.id, bot.nowF());
      const notif = await apiNotif(bot, user.id);
      const yanit: Record<string, unknown> = {
        v: damga,
        pool: {
          capacity: { limit: azami, active: benim.length, free: bos, locked: !!user.locked || bos === 0 },
          priority: rezerve.length ? { package: rezerve[0].package, until: Math.floor(rezerve[0].expires) } : null,
          packages: pkgs.map((p, i) => pkgDto(p, durumlar[i])),
        },
        offers: await apiCourier.offersFor(bot, user.id),
        notifs: notif,
        vardiya: await vardiyaEngel(bot, user.id, bot.now()),
      };
      if (mine) {
        const sirali = benim.sort((a, b) => a.batch - b.batch || a.number - b.number);
        const st = await statesFor(bot, sirali);
        yanit.mine = {
          packages: sirali.map((p, i) => pkgDto(p, st[i])),
          summary: {
            count: sirali.length,
            ready: sirali.filter((r) => r.picked_up_at).length,
            waiting_km: sirali.filter((r) => !r.picked_up_at).length,
            limit: azami,
          },
        };
      }
      return json(yanit);
    }

    if (path === "/kabul" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0);
      if (!ids.length) return fail("Paket seçilmedi.", 422, "invalid");
      if (await hizAsildi(bot, user.id)) return fail("Çok hızlı işlem. Birkaç saniye sonra tekrar deneyin.", 429, "rate_limited");
      const engel = await vardiyaEngel(bot, user.id, bot.now());
      if (engel.engel) return fail(engel.mesaj || "Vardiyanız yok.", 409, engel.kod || "vardiya_yok");
      // Kapasite doluysa hiç yazma denemesi yapma (boş yere D1 yazımı/kilit üretmesin)
      if (!user.online || user.busy) {
        const y = fail(user.busy ? "Meşgul görünüyorsunuz. Durumu güncelleyin." : "Çevrimdışısınız. Durumu güncelleyin.", 409, "musait_degil");
        y.headers.set("retry-after", "5");
        return y;
      }
      const serbest = await bot.capacity(user.id);
      if (serbest <= 0) {
        const y = fail("Kapasiteniz dolu. Önce teslim edin.", 409, "kapasite_dolu");
        y.headers.set("retry-after", "5");
        return y;
      }
      // Erişilebilir paket yoksa (havuzda değil, teklif/rezervasyon yok) erken 409 — D1 yazımı boşa gitmesin
      const yer = ids.map(() => "?").join(",");
      const musait = await env.DB.prepare(
        `SELECT count(*) AS n FROM packages p
          WHERE p.delivered_at IS NULL AND p.cancelled_at IS NULL AND p.id IN (${yer})
            AND (p.courier IS NULL
                 OR EXISTS (SELECT 1 FROM reservations r WHERE r.package=p.id AND r.courier=?)
                 OR EXISTS (SELECT 1 FROM claim_offers c WHERE c.package=p.id AND c.courier=? AND c.expires>?))`)
        .bind(...ids, user.id, user.id, Math.floor(Date.now() / 1000)).first<{ n: number }>();
      if (Number(musait?.n ?? 0) === 0) {
        const y = fail("Bu paketler artık havuzda değil.", 409, "havuz_bos");
        y.headers.set("retry-after", "3");
        return y;
      }
      const idemKey = request.headers.get("idempotency-key") || "";
      const out = await idemJson(bot, user.id, "kabul", idemKey, () => apiCourier.acceptPackages(bot, user, ids));
      return json(out);
    }

    // Yönetici notu (yalnız yönetici)
    if (path === "/paket/yonetici-not" && method === "POST") {
      if (user.role !== "yonetici") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const id = Number(body.id || 0);
      const not_ = String(body.note ?? "").trim().slice(0, 500);
      if (!id) return fail("Paket seçilmedi.", 422, "invalid");
      const n = await bot.db.run("UPDATE packages SET admin_note=? WHERE id=?", not_ || null, id);
      return n ? json({ ok: true, admin_note: not_ || null }) : fail("Paket bulunamadı.", 404, "not_found");
    }

    // Atama onayı (yönetici/aktarım kaynaklı claim teklifi): kurye uygulamadan kabul/red eder.
    const atama = path.match(/^\/atama\/(\d+)\/(kabul|reddet)$/);
    if (atama && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      if (atama[2] === "kabul") {
        const engelA = await vardiyaEngel(bot, user.id, bot.now());
        if (engelA.engel) return fail(engelA.mesaj || "Vardiyanız yok.", 409, engelA.kod || "vardiya_yok");
      }
      const sonuc = await acceptFlow.claimOfferStep(bot, user, atama[2] === "kabul" ? "coa" : "cod", `co${atama[1]}`);
      return json({ ok: true, message: sonuc });
    }

    let match = path.match(/^\/paket\/(\d+)\/(km|teslim|iptal|aktar|aktar-iptal|not)$/);
    if (match && method === "POST") {
      const packageId = Number(match[1]);
      const action = match[2];
      const body = await readBody(request);
      if (action === "km") {
        const value = String(body.km ?? "").trim();
        if (!value) return fail("Kilometre girin.", 422, "invalid");
        const not_ = String(body.note ?? "").trim().slice(0, 500);
        if (await hizAsildi(bot, user.id)) return fail("Çok hızlı işlem. Birkaç saniye sonra tekrar deneyin.", 429, "rate_limited");
        const idemKey = request.headers.get("idempotency-key") || "";
        const result = await idemJson(bot, user.id, `km:${packageId}`, idemKey,
          () => apiCourier.setDistance(bot, user, packageId, value, not_ || null));
        return result.ok ? json(result) : fail(result.error || "Kilometre kaydedilemedi.", 422, "invalid");
      }
      if (action === "not") {
        const note = String(body.note ?? "").trim().slice(0, 500);
        const degisti = await bot.db.run(
          "UPDATE packages SET courier_note=? WHERE id=? AND courier=? AND cancelled_at IS NULL", note || null, packageId, user.id);
        if (!degisti) return fail("Bu pakete not eklenemiyor.", 409, "conflict");
        return json({ ok: true, courier_note: note || null });
      }
      if (action === "teslim") {
        if (await hizAsildi(bot, user.id)) return fail("Çok hızlı işlem. Birkaç saniye sonra tekrar deneyin.", 429, "rate_limited");
        const idemKey = request.headers.get("idempotency-key") || "";
        const result = await idemJson(bot, user.id, `teslim:${packageId}`, idemKey,
          () => apiCourier.deliver(bot, user, packageId, body.paid == null ? null : !!body.paid));
        return result.ok ? json(result) : fail(result.error || "İşlem tamamlanamadı.", 409, "conflict");
      }
      if (action === "iptal") {
        const reason = String(body.reason ?? "").trim();
        if (!CANCEL_REASONS.includes(reason)) return fail("Geçersiz iptal gerekçesi.", 422, "invalid");
        const idemKey = request.headers.get("idempotency-key") || "";
        const result = await idemJson(bot, user.id, `iptal:${packageId}`, idemKey,
          () => apiCourier.cancel(bot, user, packageId, reason));
        return result.ok ? json(result) : fail(result.error || "İşlem tamamlanamadı.", 409, "conflict");
      }
      if (action === "aktar-iptal") {
        const r = await apiCourier.transferIptal(bot, user, packageId);
        return r.ok ? json(r) : fail(r.error || "Aktarım iptal edilemedi.", 409, "conflict");
      }
      if (action === "aktar-iptal") {
        const r = await apiCourier.transferIptal(bot, user, packageId);
        return r.ok ? json(r) : fail(r.error || "Aktarım iptal edilemedi.", 409, "conflict");
      }
      if (String(body.hedef || "") === "kurye") {
        const courierId = Number(body.courier_id);
        if (!courierId) return fail("Kurye seçilmedi.", 422, "invalid");
        const sent = await apiCourier.transferToCourier(bot, user, packageId, courierId);
        return sent.ok ? json(sent) : fail(sent.error || "Aktarılamadı.", 409, "conflict");
      }
      const result = await apiCourier.transferToPool(bot, user, packageId, body.iptal_et === true);
      return result.ok ? json(result) : fail(result.message || "Aktarılamadı.", 409, (result as any).code || "conflict");
    }

    if (path === "/durum" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const status = ["online", "offline", "busy"].includes(String(body.status)) ? String(body.status) : (body.online ? "online" : "offline");
      const reason = ["Mola", "Arıza", "Kaza", "Diğer", "İhtiyaç"].includes(String(body.reason)) ? String(body.reason) : null;
      if (status !== "online") {
        const aktif = await bot.activeCount(user.id);
        if (aktif > 0) {
          return fail("Üzerinizde paket varken meşgul/offline seçimi yapılamaz. " +
            "Üzerinizdeki paketleri havuza/kuryeye aktardıktan sonra durum değişimi yapılabilir.", 409, "has_active");
        }
      }
      if (status === "online") {
        const engelD = await vardiyaEngel(bot, user.id, bot.now());
        if (engelD.engel) return fail(engelD.mesaj || "Vardiyanız yok.", 409, engelD.kod || "vardiya_yok");
      }
      const online = status === "online" ? 1 : status === "busy" ? 1 : 0;
      const busy = status === "busy" ? 1 : 0;
      await bot.db.run("UPDATE accounts SET online=?, busy=?, busy_reason=? WHERE id=? AND role='kurye'", online, busy, busy ? (reason || "Mola") : null, user.id);
      if (!online || busy) {
        await bot.db.run("DELETE FROM reservations WHERE courier=?", user.id);
        await bot.db.run("DELETE FROM auto_offers WHERE courier=? AND state='pending'", user.id);
      }
      return json({ ok: true, status, busy: !!busy, reason: busy ? (reason || "Mola") : null });
    }

    if (path === "/odeme" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
      const all = body.all === true;
      if (!all && !ids.length) return fail("Paket seçilmedi.", 422, "invalid");
      const idemKey = request.headers.get("idempotency-key") || "";
      const r = await idemJson(bot, user.id, "odeme", idemKey, () => apiCourier.markPaid(bot, user, ids, all));
      return r.ok ? json(r) : fail(r.error || "Kaydedilemedi", 422, "invalid");
    }

    if (path === "/bildirimler" && method === "GET") {
      return json(await apiNotif(bot, user.id));
    }

    if (path === "/bildirimler/okundu" && method === "POST") {
      const body = await readBody(request);
      const upto = Number(body.upto) || 0;
      await bot.db.run("INSERT INTO notif_read(account,last_id) VALUES (?,?) ON CONFLICT(account) DO UPDATE SET last_id=max(last_id,?)", user.id, upto, upto);
      return json({ ok: true });
    }

    if (path === "/bildirimler/temizle" && method === "POST") {
      await bot.db.run("CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created_at REAL NOT NULL)");
      await bot.db.run("CREATE TABLE IF NOT EXISTS notif_targets(notif INTEGER NOT NULL, account INTEGER NOT NULL, PRIMARY KEY(notif,account))");
      if (user.role === "yonetici") {
        await bot.db.batch([
          bot.db.d1.prepare("DELETE FROM notif_targets"),
          bot.db.d1.prepare("DELETE FROM notifications"),
          bot.db.d1.prepare("DELETE FROM notif_read"),
        ]);
      } else {
        await bot.db.run("DELETE FROM notif_targets WHERE account=?", user.id);
        await bot.db.run("DELETE FROM notif_read WHERE account=?", user.id);
      }
      return json({ ok: true });
    }

    // Bildirim cihazı (FCM/APNs/WebPush token) — Telegram'dan bağımsız kanal
    if (path === "/cihaz" && method === "POST") {
      const body = await readBody(request);
      const r = await cihazKaydet(bot, user.id, String(body.platform || ""), String(body.token || ""));
      if (!r.ok) return fail(r.code === "platform" ? "Geçersiz platform." : "Geçersiz token.", 422, "invalid");
      return json({ ok: true, devices: (await cihazlar(bot, user.id)).length });
    }
    // KVKK / mağaza şartı: kullanıcı kendi hesabını silebilir (kişisel veriler anonimleştirilir).
    if (path === "/hesap/sil" && method === "POST") {
      const body = await readBody(request);
      if (user.role === "yonetici") return fail("Yönetici hesabı bu yoldan silinemez.", 403, "yonetici_silinemez");
      if (!user.pin_hash) return fail("PIN tanımlı değil.", 409, "pin_setup");
      if (!(await checkPinHash(String(body.pin || ""), user.pin_hash))) {
        return fail("PIN hatalı.", 401, "wrong_pin");
      }
      // Açık iş varsa silme reddedilir (para/teslim kaydı yarım kalmasın)
      const acik = user.role === "kurye"
        ? await env.DB.prepare(
            "SELECT count(*) AS n FROM packages WHERE courier=? AND delivered_at IS NULL AND cancelled_at IS NULL")
            .bind(user.id).first<{ n: number }>()
        : await env.DB.prepare(
            `SELECT count(*) AS n FROM packages WHERE delivered_at IS NULL AND cancelled_at IS NULL
               AND batch IN (SELECT id FROM batches WHERE owner=?)`).bind(user.id).first<{ n: number }>();
      if (Number(acik?.n ?? 0) > 0) {
        return fail(`Üzerinizde ${acik?.n} açık paket var. Teslim/iptal ettikten sonra tekrar deneyin.`, 409, "acik_paket");
      }
      const simdi = Math.floor(Date.now() / 1000);
      const anonim = `Silinmiş #${user.id}`;
      await env.DB.batch([
        env.DB.prepare(`UPDATE accounts SET deleted=1, active=0, online=0, busy=0, name=?, phone=?,
            contact_name=NULL, latitude=NULL, longitude=NULL, map_url=NULL,
            pin_hash=NULL, tg_chat_id=NULL, pin_ok_until=0, pin_fail=0, pin_lock=0,
            pin_must_change=0 WHERE id=?`).bind(anonim, `silinmis-${user.id}`, user.id),
        env.DB.prepare("DELETE FROM devices WHERE account=?").bind(user.id),
        env.DB.prepare("UPDATE refresh_tokens SET revoked=?, expires=0 WHERE account=?").bind(simdi, user.id),
        env.DB.prepare("DELETE FROM shift_picks WHERE courier=?").bind(user.id),
        env.DB.prepare("DELETE FROM shift_waitlist WHERE courier=?").bind(user.id),
        env.DB.prepare("DELETE FROM shift_holds WHERE courier=?").bind(user.id),
      ]);
      await bot.db.log("warn", "hesap", user.id, "Kullanıcı kendi hesabını sildi (kişisel veriler anonimleştirildi)");
      return json({ ok: true, silindi: user.id, mesaj: "Hesabınız silindi. Finansal kayıtlar yasal saklama süresi boyunca tutulur." });
    }

    if (path === "/cihaz" && method === "DELETE") {
      const body = await readBody(request);
      return json({ ok: await cihazSil(bot, user.id, String(body.token || "")) });
    }
    if (path === "/cihaz" && method === "GET") {
      const list = await cihazlar(bot, user.id);
      return json({
        devices: list.map((d) => ({ platform: d.platform })), count: list.length,
        kanallar: kanalDurumu(env as unknown as Record<string, unknown>),
        vapid: String((env as unknown as Record<string, unknown>).VAPID_PUBLIC || ""),
      });
    }

    if (path === "/sistem" && method === "GET") {
      const restaurants = await bot.db.all<Account>("SELECT * FROM accounts WHERE role='restoran' AND deleted=0 AND active=1 ORDER BY name");
      const couriers = await bot.db.all<Account>("SELECT * FROM accounts WHERE role='kurye' AND deleted=0 AND active=1 ORDER BY name");
      return json({
        settings: await settings(bot),
        restaurants: restaurants.map((r) => ({
          id: r.id, name: r.name, contact_name: r.contact_name || null,
          phone: r.phone || null,
        })),
        couriers: couriers.map((c) => ({
          id: c.id, name: c.name, online: !!c.online,
          phone: c.phone || null,
        })),
      });
    }

    // Destek: restoran/kurye yöneticilere ulaşır (salt okunur kart listesi)
    if (path === "/destek" && method === "GET") {
      const rows = await bot.db.all<Account>(
        "SELECT id,name,phone FROM accounts WHERE role='yonetici' AND deleted=0 AND active=1 ORDER BY name");
      return json({ items: rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone || null })) });
    }

    if (path === "/aktarim/kuryeler" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      return json({ couriers: (await apiCourier.eligibleTargets(bot, user.id)).map((c) => ({ id: c.id, name: c.name, phone: c.phone || null })) });
    }

    if (path === "/aktarim/tumu" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      if (String(body.hedef || "") === "kurye") {
        const courierId = Number(body.courier_id);
        if (!courierId) return fail("Kurye seçilmedi.", 422, "invalid");
        const r = await apiCourier.transferAllToCourier(bot, user, courierId);
        return r.ok ? json(r) : fail(r.error || "Aktarılamadı.", 409, "conflict");
      }
      const r = await apiCourier.transferAllToPool(bot, user);
      return r.ok ? json(r) : fail(r.error || "Aktarılamadı.", 409, "conflict");
    }

    if (path === "/aktarim/teklifler" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      return json({ offers: await apiCourier.offersFor(bot, user.id) });
    }

    match = path.match(/^\/aktarim\/([a-z0-9]+)\/(kabul|reddet)$/);
    if (match && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const result = await apiCourier.offerStep(bot, user, match[1], match[2] === "kabul");
      return result.ok ? json(result) : fail(result.error || "İşlem tamamlanamadı.", 409, "conflict");
    }

    if (path === "/paketlerim" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const active = await bot.activePackages(user.id);
      const sorted = active.sort((a, b) => a.batch - b.batch || a.number - b.number);
      const states = await statesFor(bot, sorted);
      const ready = sorted.filter((r) => r.picked_up_at).length;
      return json({
        packages: sorted.map((p, i) => pkgDto(p, states[i])),
        summary: {
          active: sorted.length,
          waiting_km: sorted.length - ready,
          rows: sorted.slice(0, 20).map((row, index) => {
            const km = row.distance_km ? `${String(row.distance_km).replace(".", ",")} km` : "—";
            const fee = row.courier_fee != null ? `${row.courier_fee} TL` : "—";
            const state = row.picked_up_at ? "Kuryede / Yolda" : "Kabul edildi · Km bekliyor";
            return `Paket ${index + 1} : Talep #${row.batch}-${row.number} · ${row.region || UNSPECIFIED} · ${km} · ${fee} · ${state}`;
          }),
        },
      });
    }

    if (path === "/gecmis" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const items = await bot.packages(
        "p.courier=? AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)", [user.id]);
      const states = await statesFor(bot, items);
      return json({ items: items.map((p, i) => pkgDto(p, states[i])) });
    }

    if (path === "/kazanc" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const dateParam = url.searchParams.get("date") || "";
      const range = url.searchParams.get("range") || "today";
      let start: number | null = null;
      let end: number | null = null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        start = Math.floor(Date.parse(dateParam + "T00:00:00+03:00") / 1000);
        end = start + 86400;
      } else if (range !== "all") {
        const n = bot.now();
        const dayStart = Math.floor((n + 3 * 3600) / 86400) * 86400 - 3 * 3600;
        start = range === "yesterday" ? dayStart - 86400 : dayStart;
        end = start + 86400;
      }
      // Hakediş doğuran işler: teslim edilenler + iptal olup ücreti olanlar
      const hak = "(delivered_at IS NOT NULL OR (cancelled_at IS NOT NULL AND coalesce(courier_fee,0) > 0))";
      const cond = start != null ? " AND coalesce(delivered_at, cancelled_at)>=? AND coalesce(delivered_at, cancelled_at)<?" : "";
      const params: unknown[] = start != null ? [user.id, start, end] : [user.id];
      const row = await bot.db.first<{ total: number | null; count: number; km: number | null }>(
        `SELECT sum(courier_fee) AS total,
                sum(CASE WHEN delivered_at IS NOT NULL THEN 1 ELSE 0 END) AS count,
                sum(CASE WHEN delivered_at IS NULL THEN 1 ELSE 0 END) AS iptal_adet,
                sum(CASE WHEN delivered_at IS NULL THEN coalesce(courier_fee,0) ELSE 0 END) AS iptal_tl,
                sum(CAST(distance_km AS REAL)) AS km
         FROM packages WHERE courier=? AND ${hak}${cond}`, ...params);
      // DİKKAT: bot.packages() kendi ORDER BY'ını ekler → buraya ORDER BY yazılmaz.
      const pcond = start != null
        ? `p.courier=? AND ${hak} AND coalesce(p.delivered_at, p.cancelled_at)>=? AND coalesce(p.delivered_at, p.cancelled_at)<?`
        : `p.courier=? AND ${hak}`;
      const pparams: unknown[] = start != null ? [user.id, start, end] : [user.id];
      const pkgs = await bot.packages(pcond, pparams);
      return json({
        total_tl: row?.total ?? 0,
        count: row?.count ?? 0,
        iptal_adet: (row as any)?.iptal_adet ?? 0,
        iptal_tl: (row as any)?.iptal_tl ?? 0,
        total_km: Math.round((row?.km ?? 0) * 10) / 10,
        items: pkgs.map((p) => pkgDto(p, p.delivered_at ? "Teslim edildi" : "İptal (hakediş)")),
      });
    }

    // ---------- profil ----------
    if (path === "/profil" && method === "PATCH") {
      const body = await readBody(request);
      const name = String(body.name ?? "").trim();
      const contact = String(body.contact_name ?? "").trim();
      const phoneRaw = String(body.phone ?? "").trim();
      if (name.length < 2 || name.length > 80) return fail("Ad en az 2, en fazla 80 karakter olmalı.", 422, "invalid");
      if (contact && (contact.length < 2 || contact.length > 80)) return fail("Yetkili adı geçersiz.", 422, "invalid");
      if (!validPhone(phoneRaw)) return fail("Telefon numarası geçersiz. Örnek: 0546 208 99 00", 422, "invalid");
      const phone = dialNumber(phoneRaw);
      if (user.role === "kurye") {
        await bot.db.run("UPDATE accounts SET name=?, phone=? WHERE id=?", name, phone, user.id);
      } else if (user.role === "restoran") {
        await bot.db.run("UPDATE accounts SET name=?, contact_name=?, phone=? WHERE id=?", name, contact || null, phone, user.id);
      } else if (user.role === "yonetici") {
        await bot.db.run("UPDATE accounts SET name=?, phone=? WHERE id=?", name, phone, user.id);
      } else {
        return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      }
      const fresh = (await bot.account(user.id))!;
      return json({
        ok: true,
        user: {
          id: fresh.id, name: fresh.name, phone: fresh.phone || null,
          contact_name: fresh.contact_name || null, online: !!fresh.online, locked: !!fresh.locked,
        },
      });
    }


    // ---------- cari / kredi sistemi (09.12.2026) ----------
    // Kurye: alacak özeti (sistem + restoran kovası)
    if (path === "/kurye/alacak" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const { kuryeSistemAlacak, kuryeRestoranAlacak } = await import("./cari");
      const sistem = await kuryeSistemAlacak(bot, user.id);
      const restoran = await kuryeRestoranAlacak(bot, user.id);
      return json({
        ok: true,
        sistem,
        restoran: restoran.tutar,
        restoran_adet: restoran.adet,
        toplam: sistem + restoran.tutar,
      });
    }

    // Kurye: ödeme geçmişi (cari hareketler + anlık paketler) — tarih/durum/kaynak filtresi
    // Kurye: restoranlardan tahsil edilecek (elden) + sistemden alacak özeti
    if (path === "/kurye/tahsilat" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const rows = await bot.db.all<any>(
        `SELECT p.id, p.batch, p.number, p.courier_fee, coalesce(p.delivered_at, p.cancelled_at) AS at,
                CASE WHEN p.cancelled_at IS NOT NULL THEN 'iptal' ELSE 'teslim' END AS tur,
                r.id AS rest_id, r.name AS restoran
           FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
          WHERE p.courier=? AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik') <> 'kredi'
            AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
            AND (p.payment_received IS NULL OR p.payment_received=0)
          ORDER BY coalesce(p.delivered_at, p.cancelled_at) ASC`, user.id);
      const harita = new Map<number, any>();
      for (const r of rows) {
        const k = harita.get(r.rest_id) || { id: r.rest_id, name: r.restoran, adet: 0, tutar: 0, paketler: [] as any[] };
        k.adet += 1; k.tutar += Number(r.courier_fee || 0);
        k.paketler.push({ id: r.id, label: `${r.batch}-${r.number}`, at: r.at, tur: r.tur, tutar: Number(r.courier_fee || 0) });
        harita.set(r.rest_id, k);
      }
      const sistem = await bot.db.first<any>(
        `SELECT coalesce(sum(tutar),0) AS b FROM cari_hareket WHERE taraf='kurye' AND hesap=?`, user.id);
      const sistemPaket = await bot.db.first<any>(
        `SELECT count(*) AS n FROM packages WHERE courier=? AND coalesce(odeme_bicimi,'anlik')='kredi'
            AND (delivered_at IS NOT NULL OR cancelled_at IS NOT NULL) AND coalesce(courier_fee,0)>0`, user.id);
      return json({
        ok: true,
        restoranlar: [...harita.values()].map((x) => ({ ...x, tutar: Math.round(x.tutar) })),
        sistem: { tutar: Math.max(0, Math.round(Number(sistem?.b ?? 0))), paket: Number(sistemPaket?.n ?? 0) },
      });
    }

    // Kurye: elden ödeme aldı (seçili paketler / restoranın tümü)
    if (path === "/kurye/odeme-al" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const restId = Number(body.restaurant || 0);
      const ids = Array.isArray(body.ids) ? body.ids.map((x: any) => Number(x)).filter((x: number) => x > 0) : [];
      const hepsi = body.all === true;
      if (!restId) return fail("Restoran seçilmedi.", 422, "invalid");
      if (!hepsi && !ids.length) return fail("Paket seçilmedi.", 422, "invalid");
      const yer = ids.map(() => "?").join(",");
      const kosul = hepsi
        ? `p.courier=? AND b.owner=? AND coalesce(p.odeme_bicimi, 'anlik') <> 'kredi'
           AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
           AND (p.payment_received IS NULL OR p.payment_received=0)`
        : `p.courier=? AND b.owner=? AND coalesce(p.odeme_bicimi, 'anlik') <> 'kredi' AND p.id IN (${yer})
           AND (p.payment_received IS NULL OR p.payment_received=0)`;
      const args: any[] = hepsi ? [user.id, restId] : [user.id, restId, ...ids];
      await bot.db.run(
        `UPDATE packages SET payment_received=1 WHERE id IN (
           SELECT p.id FROM packages p JOIN batches b ON b.id=p.batch WHERE ${kosul})`, ...args);
      const kalan = await bot.db.first<any>(
        `SELECT count(*) AS n, coalesce(sum(p.courier_fee),0) AS tutar
           FROM packages p JOIN batches b ON b.id=p.batch
          WHERE p.courier=? AND b.owner=? AND coalesce(p.odeme_bicimi, 'anlik') <> 'kredi'
            AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
            AND (p.payment_received IS NULL OR p.payment_received=0)`, user.id, restId);
      return json({ ok: true, kalan_adet: Number(kalan?.n ?? 0), kalan_tutar: Math.round(Number(kalan?.tutar ?? 0)) });
    }

    if (path === "/kurye/odeme-gecmis" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const from = Number(url.searchParams.get("from") || 0) || 0;
      const to = Number(url.searchParams.get("to") || 0) || bot.now() + 60;
      const kaynak = String(url.searchParams.get("kaynak") || "hepsi");  // hepsi | sistem | restoran
      const durum = String(url.searchParams.get("durum") || "hepsi");    // hepsi | alindi | alinmadi
      const satirlar: any[] = [];

      if (kaynak !== "restoran") {
        const hareketler = await bot.db.all<any>(
          `SELECT id,tur,tutar,paket,aciklama,at FROM cari_hareket
           WHERE taraf='kurye' AND hesap=? AND kaynak='sistem' AND at>=? AND at<?
           ORDER BY id DESC LIMIT 300`, user.id, from, to);
        for (const h of hareketler) {
          if (h.tur === "hakedis" && (durum === "alindi")) continue;          // hakediş = alınmadı
          if (h.tur === "odeme" && (durum === "alinmadi")) continue;          // ödeme = alındı
          satirlar.push({
            tur: h.tur, kaynak: "sistem", tutar: h.tutar, paket: h.paket,
            aciklama: h.aciklama, at: h.at,
            durum: h.tur === "odeme" ? "alindi" : "alinmadi",
          });
        }
      }
      if (kaynak !== "sistem") {
        const paketler = await bot.db.all<any>(
          `SELECT p.id, p.batch, p.number, p.courier_fee, p.payment_received, p.delivered_at,
                  r.name AS restaurant
             FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
            WHERE p.courier=? AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik') <> 'kredi' AND p.cancelled_at IS NULL
              AND p.delivered_at IS NOT NULL AND p.delivered_at>=? AND p.delivered_at<?
            ORDER BY p.id DESC LIMIT 300`, user.id, from, to);
        for (const p of paketler) {
          const alindi = Number(p.payment_received || 0) === 1;
          if (durum === "alindi" && !alindi) continue;
          if (durum === "alinmadi" && alindi) continue;
          satirlar.push({
            tur: "anlik_paket", kaynak: "restoran", tutar: Number(p.courier_fee || 0), paket: p.id,
            aciklama: `${p.restaurant || ""} · ${p.batch}-${p.number}`.trim(), at: p.delivered_at,
            durum: alindi ? "alindi" : "alinmadi",
          });
        }
      }
      satirlar.sort((a, b) => Number(b.at) - Number(a.at));
      return json({
        ok: true, satirlar,
        toplam_alacak: satirlar.filter((x) => x.durum === "alinmadi").reduce((a, b) => a + b.tutar, 0),
        toplam_alinan: satirlar.filter((x) => x.durum === "alindi").reduce((a, b) => a + b.tutar, 0),
      });
    }

    // Restoran: cari özeti + ekstre
    if (path === "/restoran/cari" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const { restoranBakiye } = await import("./cari");
      const bakiye = await restoranBakiye(bot, user.id);
      const hareketler = await bot.db.all<any>(
        "SELECT id,tur,tutar,paket,kaynak,aciklama,at FROM cari_hareket WHERE taraf='restoran' AND hesap=? ORDER BY id DESC LIMIT 100",
        user.id);
      const b = await bot.db.first<{ borc: number; adet: number }>(
        `SELECT coalesce(sum(p.courier_fee),0) AS borc, count(*) AS adet
         FROM packages p JOIN batches bt ON bt.id=p.batch
         WHERE bt.owner=? AND p.delivered_at IS NOT NULL AND p.cancelled_at IS NULL
           AND (p.payment_received IS NULL OR p.payment_received=0)`, user.id);
      // Kredi tüketim uyarısı: yüklenen kredinin %80'i harcandıysa / rezerv yetmiyorsa
      const toplam = await bot.db.first<{ yuklenen: number; harcanan: number }>(
        `SELECT coalesce(sum(CASE WHEN tur='kredi' THEN tutar ELSE 0 END),0) AS yuklenen,
                coalesce(sum(CASE WHEN tur='ucret' THEN -tutar ELSE 0 END),0) AS harcanan
           FROM cari_hareket WHERE taraf='restoran' AND hesap=?`, user.id);
      const yuklenen = Math.max(0, Number(toplam?.yuklenen ?? 0));
      const harcanan = Math.max(0, Number(toplam?.harcanan ?? 0));
      const izin = await siparisIzinli(bot, user.id, 1);
      const oran = yuklenen > 0 ? Math.min(1, harcanan / yuklenen) : 0;
      const seviye = String(user.odeme_bicimi || "anlik") !== "kredi" ? "yok"
        : (!izin.ok ? "bitti" : (oran >= 0.8 ? "uyari" : "yok"));
      return json({
        ok: true,
        mod: String(user.odeme_bicimi || "anlik"),
        limit: Number(user.kredi_limiti ?? 0),
        bakiye,
        borc_anlik: Number(b?.borc ?? 0),
        borc_adet: Number(b?.adet ?? 0),
        kredi_ozet: {
          yuklenen, harcanan, oran: Math.round(oran * 100) / 100,
          uyari: oran >= 0.8,           // %80 tüketim uyarısı (seviye 'bitti' olsa da bilgi)
          seviye,
          rezerv: izin.rezerv, kullanilabilir: izin.kullanilabilir,
        },
        hareketler,
      });
    }

    // ---------- restoran ----------
    if (path === "/restoran/talep" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const items = Array.isArray(body.packages) ? body.packages : [];
      if (!items.length) return fail("En az bir paket girin.", 422, "invalid");
      if (items.length > MAX_PACKAGES) return fail(`En fazla ${MAX_PACKAGES} paket girilebilir.`, 422, "invalid");
      // Kredi (ön ödemeli) modunda HER gönderimde bakiye/limit kontrolü (rezerv dahil)
      const izin = await siparisIzinli(bot, user.id, items.length);
      if (!izin.ok) {
        return fail(`Bakiye yetersiz. Bakiye ${izin.bakiye} TL, açık paket rezervi ${izin.rezerv} TL, ` +
          `limit ${izin.limit} TL. Kredi yükleyin.`, 409, "bakiye_yetersiz");
      }
      const regions = await bot.regionList();
      const selected: (string | null)[] = [];
      const payments: (string | null)[] = [];
      const notes: (string | null)[] = [];
      for (const item of items) {
        const region = String(item.region ?? "").trim();
        const payment = String(item.payment ?? "").trim();
        if (region && !regions.includes(region)) return fail(`Bilinmeyen bölge: ${region}`, 422, "invalid");
        if (payment && !PAYMENTS.includes(payment as any)) return fail(`Geçersiz ödeme tipi: ${payment}`, 422, "invalid");
        const note = String(item.note ?? "").trim().slice(0, 200);
        selected.push(region || null);
        payments.push(payment || null);
        notes.push(note || null);
      }
      // submit() kendi batch kimliğini döndürür → eşzamanlı siparişlerde başka restoranın
      // talebi gösterilmez (eski `SELECT max(id)` yarışı kaldırıldı).
      const { batchId, ids } = await forms.submit(bot, user.id, selected, payments, notes);
      const pkgs = await bot.db.all<{ id: number; number: number }>(
        "SELECT id, number FROM packages WHERE batch=? ORDER BY number", batchId);
      return json({
        ok: true, req_no: batchId, count: items.length,
        packages: pkgs.length ? pkgs.map((p) => ({ id: Number(p.id), number: Number(p.number) }))
                              : ids.map((id, i) => ({ id, number: i + 1 })),
      });
    }


    // QR/PIN akışı: restoran sipariş satırı için claim açar (kurye seçilmez).
    if (path === "/restoran/atama-ac" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const izinQr = await siparisIzinli(bot, user.id, 1);
      if (!izinQr.ok) {
        return fail(`Bakiye yetersiz. Bakiye ${izinQr.bakiye} TL, açık paket rezervi ${izinQr.rezerv} TL, ` +
          `limit ${izinQr.limit} TL. Kredi yükleyin.`, 409, "bakiye_yetersiz");
      }
      const region = String(body.region ?? "").trim();
      const payment = String(body.payment ?? "").trim();
      const note = String(body.note ?? "").trim().slice(0, 200);
      const regions = await bot.regionList();
      if (region && !regions.includes(region)) return fail(`Bilinmeyen bölge: ${region}`, 422, "invalid");
      if (payment && !PAYMENTS.includes(payment as any)) return fail(`Geçersiz ödeme tipi: ${payment}`, 422, "invalid");
      const r = await assign.openClaim(bot, user.id, region || null, payment || null, note || null);
      if (!r.ok) return fail(r.error || "QR oluşturulamadı.", 409, "conflict");
      return json({ ok: true, claim_id: r.claim_id, code: r.code, qr_token: r.qr_token, qr_link: r.qr_link, expires_at: r.expires_at });
    }

    // Restoran: kurye listesi (bilgi amaçlı; atama artık QR/PIN ile)
    if (path === "/restoran/kuryeler" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const rows = await bot.db.all<Account>(
        `SELECT id, name, online, busy FROM accounts WHERE role='kurye' AND active=1 AND deleted=0 ORDER BY online DESC, name`);
      return json({ couriers: rows.map((c) => ({ id: c.id, name: c.name, online: !!c.online, busy: !!c.busy })) });
    }

    // Restoran: açık QR/PIN claim'leri + son hareketler (görünür kartlar)
    if (path === "/restoran/atamalar" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      return json(await assign.claimsForOwner(bot, user.id));
    }

    // Restoran: iptal öncesi kurye hakedişi (dakika kuralı)
    if (path === "/restoran/iptal-onizleme" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const pkgId = Number(url.searchParams.get("paket") || 0);
      const rows = await bot.packages("p.id=? AND b.owner=?", [pkgId, user.id]);
      if (!rows.length) return fail("Paket bulunamadı.", 404, "not_found");
      const pkg: any = rows[0];
      const hesap = await ops.cancelEarning(bot, pkg, "restoran");
      return json({ ok: true, minutes: hesap.minutes, fee: hesap.fee, reason: hesap.reason,
        courier_name: pkg.courier_name || null, package: pkgId });
    }

    // Restoran: QR ekranı canlı durum (kurye kabul etti mi?)
    if (path === "/restoran/atama-durum" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const id = Number(url.searchParams.get("claim_id") || 0);
      const d = await assign.claimState(bot, user.id, id);
      return d ? json(d) : fail("Kayıt bulunamadı.", 404, "not_found");
    }

    // Restoran notu düzenleme (yalnız kendi paketi, teslim/iptal öncesi)
    if (path === "/restoran/paket-not" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const id = Number(body.id || 0);
      const not_ = String(body.note ?? "").trim().slice(0, 500);
      const n = await bot.db.run(
        `UPDATE packages SET note=? WHERE id=? AND cancelled_at IS NULL
           AND batch IN (SELECT id FROM batches WHERE owner=?)`, not_ || null, id, user.id);
      return n ? json({ ok: true, note: not_ || null }) : fail("Not güncellenemedi.", 409, "conflict");
    }

    // Restoran raporu: kartlar (paket/km/süre ortalamaları) + bölge dağılımı
    if (path === "/restoran/rapor" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const aralik = aralikCoz(url, bot.now());
      const kapsam = aralik.kapsam;
      const rows = await bot.db.all<any>(
        `SELECT p.id, p.region, p.distance_km, b.created_at, p.accepted_at, p.delivered_at, p.cancelled_at, p.courier_fee
         FROM packages p JOIN batches b ON b.id=p.batch
         WHERE b.owner=? AND b.created_at>=? AND b.created_at<?`, user.id, aralik.start, aralik.end);
      const bolgeler = await bot.regionList();
      const paket = rows.length;
      let km = 0, kmAdet = 0, sure = 0, sureAdet = 0, ciro = 0;
      const dagilim: Record<string, number> = {};
      for (const b of bolgeler) dagilim[b] = 0;
      for (const p of rows) {
        const bolge = String(p.region || "Belirtilmedi");
        dagilim[bolge] = (dagilim[bolge] || 0) + 1;
        if (p.distance_km != null) { km += Number(p.distance_km); kmAdet++; }
        if (p.delivered_at && p.created_at) { sure += Math.max(0, Number(p.delivered_at) - Number(p.created_at)); sureAdet++; }
        // Ciro = ödeme doğuran işler (teslim + iptal hakedişi) — ödeme ucuyla aynı taban.
        if ((p.delivered_at || (p.cancelled_at && p.courier_fee != null)) && p.courier_fee != null) {
          ciro += Number(p.courier_fee);
        }
      }
      const teslim = rows.filter((p) => !!p.delivered_at).length;
      return json({
        range: kapsam,
        aralik: { kapsam, etiket: aralik.etiket, from: aralik.from, to: aralik.to },
        ozet: {
          paket, teslim, iptal: rows.filter((p) => !!p.cancelled_at).length,
          km: Math.round(km * 10) / 10,
          km_adet: kmAdet,
          sure_sn: sure,
          sure_adet: sureAdet,
          // Paket/Km = TOPLAM km / TOPLAM paket (km girilmemiş paketler de paydaya dahil).
          paket_km: paket ? Math.round((km / paket) * 10) / 10 : null,
          paket_sure_sn: paket ? Math.round(sure / paket) : null,
          ciro_tl: Math.round(ciro),
        },
        // Çubuk grafik: adet büyükten küçüğe; eşitlikte ayarlardaki sıra korunur.
        // 0 adetli bölgeler de döner (grafikte boş çubuk olarak görünür).
        bolgeler: [
          ...bolgeler.map((ad) => ({ ad, adet: dagilim[ad] || 0 })),
          ...Object.keys(dagilim).filter((ad) => !bolgeler.includes(ad))
            .map((ad) => ({ ad, adet: dagilim[ad] })),
        ].map((x, i) => ({ ...x, i }))
          .sort((a, b) => b.adet - a.adet || a.i - b.i)
          .map(({ ad, adet }) => ({ ad, adet })),
      });
    }

    // Restoran: ödeme analizi — kaç paket, ödenen/ödenmeyen, kurye bazlı gruplama
    if (path === "/restoran/odemeler" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const aralik = aralikCoz(url, bot.now());
      const kapsam = aralik.kapsam;
      // Ödeme aralığı: teslim tarihine göre (ödeme teslimden doğar)
      // Ödeme doğuran paketler: TESLİM edilenler + İPTAL olup hakedişi olanlar
      const rows = await bot.db.all<any>(
        `SELECT p.id, p.batch, p.number, p.courier, p.courier_fee, p.payment_received,
                p.delivered_at, p.cancelled_at, b.created_at, c.name AS courier_name
         FROM packages p JOIN batches b ON b.id=p.batch
         LEFT JOIN accounts c ON c.id=p.courier
         WHERE b.owner=?
           AND (p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0) > 0))
           AND coalesce(p.delivered_at, p.cancelled_at, b.created_at)>=?
           AND coalesce(p.delivered_at, p.cancelled_at, b.created_at)<?
         ORDER BY p.id DESC`, user.id, aralik.start, aralik.end);

      const tutar = (r: any) => Number(r.courier_fee || 0);
      const teslim = rows.filter((r) => !!r.delivered_at);
      const iptalHakedis = rows.filter((r) => !r.delivered_at && !!r.cancelled_at);
      const odenecek = rows;                      // ödeme konusu olan tüm paketler
      const toplam = rows.length;
      const odenen = odenecek.filter((r) => r.payment_received === 1);
      const odenmeyen = odenecek.filter((r) => r.payment_received !== 1);
      const toplamTutar = odenecek.reduce((a, r) => a + tutar(r), 0);
      const odenenTutar = odenen.reduce((a, r) => a + tutar(r), 0);

      const kuryeMap = new Map<number, any>();
      for (const r of odenecek) {
        const k = Number(r.courier || 0);
        const kayit = kuryeMap.get(k) || {
          courier: k, ad: r.courier_name || "Kurye atanmadı",
          paket: 0, tutar: 0, odenen: 0, odenen_tutar: 0, odenmeyen: 0, kalan_tutar: 0,
          teslim: 0, iptal: 0,
        };
        kayit.paket += 1;
        if (r.delivered_at) kayit.teslim += 1; else kayit.iptal += 1;
        kayit.tutar += tutar(r);
        if (r.payment_received === 1) {
          kayit.odenen += 1;
          kayit.odenen_tutar += tutar(r);
        } else {
          kayit.odenmeyen += 1;
          kayit.kalan_tutar += tutar(r);
        }
        kuryeMap.set(k, kayit);
      }
      return json({
        range: kapsam,
        aralik: { kapsam, etiket: aralik.etiket, from: aralik.from, to: aralik.to },
        ozet: {
          // Ödeme konusu paketler = teslim edilenler + iptal hakedişleri
          paket: odenecek.length,
          toplam_paket: toplam,
          teslim: teslim.length,
          iptal: rows.filter((r) => !!r.cancelled_at).length,
          iptal_hakedis: iptalHakedis.length,
          iptal_hakedis_tl: Math.round(iptalHakedis.reduce((a, r) => a + tutar(r), 0)),
          odenen_adet: odenen.length,
          odenmeyen_adet: odenmeyen.length,
          toplam_tl: Math.round(toplamTutar),
          odenen_tl: Math.round(odenenTutar),
          kalan_tl: Math.round(toplamTutar - odenenTutar),
        },
        kuryeler: [...kuryeMap.values()]
          .map((k) => ({
            ...k,
            tutar: Math.round(k.tutar),
            odenen_tutar: Math.round(k.odenen_tutar),
            kalan_tutar: Math.round(k.kalan_tutar),
          }))
          .sort((a, b) => b.kalan_tutar - a.kalan_tutar || b.tutar - a.tutar),
        odenmeyenler: odenmeyen.slice(0, 100).map((r) => ({
          id: r.id, label: `#${r.batch}-${r.number}`, courier_name: r.courier_name || "—",
          fee_tl: r.courier_fee == null ? null : Math.round(tutar(r)),
          delivered_at: r.delivered_at, at: r.delivered_at || r.cancelled_at,
          tur: r.delivered_at ? "teslim" : "iptal",
        })),
      });
    }

    // Restoran: tek kuryenin ödeme dökümü (ödeme sekmesinde satıra dokununca)
    if (path === "/restoran/odemeler/kurye" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const kuryeId = Number(url.searchParams.get("courier") || 0);
      const aralik = aralikCoz(url, bot.now());
      const rows = await bot.db.all<any>(
        `SELECT p.id, p.batch, p.number, p.region, p.courier_fee, p.payment_received,
                p.delivered_at, p.cancelled_at
         FROM packages p JOIN batches b ON b.id=p.batch
         WHERE b.owner=? AND p.courier=?
           AND (p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0) > 0))
           AND coalesce(p.delivered_at, p.cancelled_at)>=? AND coalesce(p.delivered_at, p.cancelled_at)<?
         ORDER BY coalesce(p.delivered_at, p.cancelled_at) DESC`, user.id, kuryeId, aralik.start, aralik.end);
      const kurye = await bot.db.first<Account>("SELECT id, name, phone FROM accounts WHERE id=?", kuryeId);
      const tutar = (r: any) => Number(r.courier_fee || 0);
      const odenen = rows.filter((r) => r.payment_received === 1);
      const odenmeyen = rows.filter((r) => r.payment_received !== 1);
      return json({
        aralik: { kapsam: aralik.kapsam, etiket: aralik.etiket, from: aralik.from, to: aralik.to },
        kurye: { id: kuryeId, name: kurye?.name || "Kurye", phone: kurye?.phone || null },
        ozet: {
          paket: rows.length,
          odenen: odenen.length,
          odenmeyen: odenmeyen.length,
          toplam_tl: Math.round(rows.reduce((a, r) => a + tutar(r), 0)),
          odenen_tl: Math.round(odenen.reduce((a, r) => a + tutar(r), 0)),
          kalan_tl: Math.round(odenmeyen.reduce((a, r) => a + tutar(r), 0)),
        },
        paketler: rows.map((r) => ({
          id: r.id, label: `#${r.batch}-${r.number}`, region: r.region || null,
          fee_tl: Math.round(tutar(r)), delivered_at: r.delivered_at,
          at: r.delivered_at || r.cancelled_at, tur: r.delivered_at ? "teslim" : "iptal",
          odendi: r.payment_received === 1,
        })),
      });
    }

    // Restoran: toplu "ödendi" işaretleme (kurye dökümü / aralık / seçili paketler)
    if (path === "/restoran/odeme" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const aralik = body.from || body.to ? aralikCoz(url, bot.now()) : null;
      const r = await topluOdeme(bot, {
        owner: user.id,
        courier: Number(body.courier || 0) || undefined,
        ids: Array.isArray(body.ids) ? body.ids : undefined,
        all: body.all === true,
        from: aralik ? aralik.start : undefined,
        to: aralik ? aralik.end : undefined,
      });
      return r.ok ? json({ ok: true, count: r.count }) : fail(r.error || "Kaydedilemedi", 422, "invalid");
    }

    // Restoran: kurye iptal bildirimleri (kart) — kurye ekranındaki ile aynı mantık
    if (path === "/restoran/iptaller" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const rows = await bot.db.all<any>(
        `SELECT n.id, n.package, n.by_role, n.by_name, n.reason, n.minutes, n.fee, n.at,
                p.batch, p.number, p.region, p.payment, c.name AS courier_name
         FROM cancel_notices n
         JOIN packages p ON p.id=n.package
         LEFT JOIN accounts c ON c.id=p.courier
         WHERE coalesce(n.target, n.courier)=? AND coalesce(n.target_role,'kurye')='restoran'
           AND n.seen=0 ORDER BY n.id LIMIT 5`, user.id);
      return json({ items: rows });
    }

    if (path === "/restoran/iptal-tamam" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const id = Number(body.notice_id || 0);
      if (!id) return fail("Bildirim belirtilmedi.", 422, "invalid");
      await bot.db.run("UPDATE cancel_notices SET seen=1 WHERE id=? AND coalesce(target, courier)=?", id, user.id);
      return json({ ok: true });
    }

    // Restoran: claim'i iptal et
    if (path === "/restoran/atama-iptal" && method === "POST") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const ok = await assign.cancelClaim(bot, user.id, Number(body.claim_id || body.request_id));
      return ok ? json({ ok: true }) : fail("İptal edilecek açık QR bulunamadı.", 404, "not_found");
    }

    // Kurye: QR token ile teklif özeti (kart gösterimi)
    if (path === "/kurye/atama-teklif" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const r = await assign.offerByToken(bot, url.searchParams.get("token") || "");
      return r.ok ? json(r) : json({ error: r.error, code: r.code }, r.code === "closed" ? 409 : 404);
    }

    // Kurye: QR veya 4 haneli kod ile paketi al (atomik — ilk alan kazanır)
    if (path === "/kurye/atama-al" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const token = String(body.token ?? "").trim();
      const code = String(body.code ?? "").trim();
      if (!token && !code) return fail("QR veya kod gerekli.", 422, "invalid");
      if (await hizAsildi(bot, user.id, 60)) return fail("Çok hızlı deneme. Birkaç saniye bekleyin.", 429, "rate_limited");
      const r = await assign.claim(bot, user.id, { token, code });
      if (r.ok) return json({ ok: true, package_id: r.package_id, req_no: r.req_no });
      const durum = r.code === "locked" ? 423 : (r.code === "wrong_code" || r.code === "invalid" ? 422 : 409);
      return json({ error: r.error, code: r.code }, durum);
    }


    // Kurye: restoran/yönetici iptallerinde "TAMAM"a kadar duran bildirim
    if (path === "/kurye/iptaller" && method === "GET") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const rows = await bot.db.all<any>(
        `SELECT n.id, n.package, n.by_role, n.by_name, n.reason, n.minutes, n.fee, n.at,
                p.batch, p.number, p.region, p.payment, p.courier_note, r.name AS restaurant
         FROM cancel_notices n
         JOIN packages p ON p.id=n.package
         LEFT JOIN batches b ON b.id=p.batch
         LEFT JOIN accounts r ON r.id=b.owner
         WHERE coalesce(n.target, n.courier)=? AND coalesce(n.target_role,'kurye')='kurye'
           AND n.seen=0 ORDER BY n.id LIMIT 5`, user.id);
      return json({ items: rows });
    }

    if (path === "/kurye/iptal-tamam" && method === "POST") {
      if (user.role !== "kurye") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const body = await readBody(request);
      const id = Number(body.notice_id || 0);
      if (!id) return fail("Bildirim belirtilmedi.", 422, "invalid");
      await bot.db.run("UPDATE cancel_notices SET seen=1 WHERE id=? AND coalesce(target, courier)=?", id, user.id);
      return json({ ok: true });
    }

    if (path === "/restoran/paketlerim" && method === "GET") {
      if (user.role !== "restoran") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");
      const filter = url.searchParams.get("filter") || "all";
      const where = filter === "open" ? "p.delivered_at IS NULL AND p.cancelled_at IS NULL"
        : filter === "closed" ? "(p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)"
        : filter === "unpaid" ? "p.delivered_at IS NOT NULL AND p.cancelled_at IS NULL AND (p.payment_received IS NULL OR p.payment_received=0)"
        : filter === "waiting" ? "p.courier IS NULL AND p.cancelled_at IS NULL"
        : filter === "active" ? "p.courier IS NOT NULL AND p.delivered_at IS NULL AND p.cancelled_at IS NULL"
        : filter === "delivered" ? "p.delivered_at IS NOT NULL"
        : "1=1";
      const items = await bot.packages(`b.owner=? AND ${where}`, [user.id]);
      const states = await statesFor(bot, items);
      return json({ items: items.map((p, i) => pkgDto(p, states[i])) });
    }

    // ---------- vardiya (kurye) ----------
    const vardiyaYanit = await vardiyaCourierRoutes(request, bot, user, url);
    if (vardiyaYanit) return vardiyaYanit;

    // ---------- yönetici ----------
    const adminResponse = await adminRoutes(request, bot, user, url);
    if (adminResponse) return adminResponse;

    return fail("Bulunamadı", 404, "not_found");
  } catch (e: any) {
    console.error("api error", e);
    // Sunucu hatası izi (Sistem → Günlükler) — teşhis için ilk 400 karakter
    try {
      const b = new Bot(env);
      await b.db.log("error", "api", null, `${new URL(request.url).pathname} → ${String(e?.message || e)}`);
    } catch { /* log yazımı isteği bozmaz */ }
    return fail("Sunucu hatası", 500, "server_error");
  }
}

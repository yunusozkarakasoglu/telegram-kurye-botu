import { Bot } from "./core";
import type { Account } from "./types";
import { json, fail, pkgDto, settings, statesFor } from "./apidto";
import { pinSakla } from "./pinkasa";
import { hareketYaz, kuryeHakedisDurumToplu, kuryeOde, kuryeOdemeOnizleme, kuryeRestoranAlacak, kuryeSistemAlacak, restoranBakiye } from "./cari";
import { makePinHash, validPin } from "./pin";
import { topluOdeme } from "./odemeler";
import { CANCEL_REASONS, RULE_DEFAULTS } from "./constants";
import { validPhone } from "./util";
import * as accept from "./accept";
import * as apiCourier from "./apicourier";
import { vardiyaAdminRoutes } from "./vardiyaapi";
import { loglar, logYaz } from "./hesaplog";
import { donemCoz, kuryeAnaliz, restoranAnaliz } from "./analiz";

/** Yönetici uçları (Mini App yönetici paneli). Kurallar mevcut modüllerden çağrılır. */

async function readBody(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

/** Eşleşen yönetici ucu yoksa null döner. */

/** "40.99,29.02" veya Google Maps linkinden konum çıkarır. */
export function parseKonum(girdi: string): { lat: number | null; lng: number | null; url: string | null } {
  const metin = String(girdi || "").trim();
  if (!metin) return { lat: null, lng: null, url: null };
  const ondalik = "(-?\\d{1,3}(?:[.,]\\d{1,10})?)";
  const desenler = [
    new RegExp(`@${ondalik},${ondalik}`),                  // .../@40.99,29.02,17z
    new RegExp(`[?&](?:q|daddr|destination|ll|center)=${ondalik},${ondalik}`),
    new RegExp(`^${ondalik}\\s*,\\s*${ondalik}$`),        // 40.99,29.02
    new RegExp(`!3d${ondalik}!4d${ondalik}`),              // data=!3d..!4d..
  ];
  for (const d of desenler) {
    const m = metin.match(d);
    if (m) {
      const lat = Number(String(m[1]).replace(",", "."));
      const lng = Number(String(m[2]).replace(",", "."));
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng, url: /^https?:\/\//i.test(metin) ? metin : null };
      }
    }
  }
  return { lat: null, lng: null, url: /^https?:\/\//i.test(metin) ? metin : null };
}

export async function adminRoutes(
  request: Request, bot: Bot, user: Account, url: URL,
): Promise<Response | null> {
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const method = request.method.toUpperCase();
  if (!path.startsWith("/yonetim/")) return null;
  if (user.role !== "yonetici") return fail("Bu işlem kullanılamıyor.", 403, "forbidden");

  // ---------- vardiya (yönetici) ----------
  const vardiyaYanit = await vardiyaAdminRoutes(request, bot, user, url);
  if (vardiyaYanit) return vardiyaYanit;

  if (path === "/yonetim/ozet" && method === "GET") {
    const pool = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages WHERE courier IS NULL AND delivered_at IS NULL AND cancelled_at IS NULL");
    const active = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages WHERE courier IS NOT NULL AND delivered_at IS NULL AND cancelled_at IS NULL");
    const delivered = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM packages WHERE delivered_at IS NOT NULL");
    const fee = await bot.db.first<{ total: number | null }>(
      "SELECT sum(courier_fee) AS total FROM packages WHERE delivered_at IS NOT NULL");
    const oldest = await bot.db.first<{ at: number | null }>(
      "SELECT min(b.created_at) AS at FROM packages p JOIN batches b ON b.id=p.batch WHERE p.courier IS NULL AND p.cancelled_at IS NULL");
    const activeRest = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM accounts WHERE role='restoran' AND active=1 AND deleted=0");
    const activeCour = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM accounts WHERE role='kurye' AND active=1 AND deleted=0");
    const nowSec0 = bot.now();
    const dayStart = Math.floor((nowSec0 + 3 * 3600) / 86400) * 86400 - 3 * 3600;
    const todayPkgs = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=?", dayStart);
    const waitingRows = await bot.db.all<any>(
      `SELECT p.id, p.batch, p.number, p.region, p.courier, r.name AS restaurant, b.created_at
       FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
       WHERE p.delivered_at IS NULL AND p.cancelled_at IS NULL AND p.courier IS NULL
       ORDER BY b.created_at ASC LIMIT 100`);
    const nowSec = bot.now();
    const waiting = waitingRows
      .map((row) => ({ ...row, minutes: Math.floor((nowSec - (row.created_at || nowSec)) / 60) }))
      .filter((row) => row.minutes >= 10)
      .sort((a, b) => b.minutes - a.minutes)
      .map((row) => ({ id: row.id, label: `#${row.batch}-${row.number}`, restaurant: row.restaurant, region: row.region || "", minutes: row.minutes, courier: row.courier || null }));
    return json({
      waiting,
      active_restaurants: activeRest?.n ?? 0,
      active_couriers: activeCour?.n ?? 0,
      today_packages: todayPkgs?.n ?? 0,
      pool_count: pool?.n ?? 0,
      active_count: active?.n ?? 0,
      delivered_count: delivered?.n ?? 0,
      total_fee_tl: fee?.total ?? 0,
      oldest_wait_min: oldest?.at ? Math.round((bot.now() - oldest.at) / 60) : 0,
      regions: await bot.regionList(),
      settings: await settings(bot),
    });
  }

  if (path === "/yonetim/kuryeler" && method === "GET") {
    const rows = await bot.db.all<Account>("SELECT * FROM accounts WHERE role IN ('kurye','yonetici') AND deleted=0 ORDER BY role DESC, name");
    const counts = await bot.db.all<{ courier: number; n: number }>(
      "SELECT courier, count(*) AS n FROM packages WHERE courier IS NOT NULL AND delivered_at IS NULL AND cancelled_at IS NULL GROUP BY courier");
    return json({
      couriers: rows.map((c) => ({
        id: c.id, name: c.name, phone: c.phone || null, online: !!c.online, locked: !!c.locked, is_admin: c.role === "yonetici",
        busy: !!c.busy, busy_reason: c.busy_reason || null,
        active: !!c.active, deleted: !!c.deleted,
        kayit: c.created_at ?? null, cikis: c.pasif_at ?? null, not: c.admin_not || null,
        active_packages: counts.find((x) => x.courier === c.id)?.n ?? 0,
      })),
    });
  }

  if (path === "/yonetim/restoranlar" && method === "GET") {
    const rows = await bot.db.all<Account>("SELECT * FROM accounts WHERE role='restoran' AND deleted=0 ORDER BY name");
    return json({
      restaurants: rows.map((r) => ({
        id: r.id, name: r.name, phone: r.phone || null, contact_name: r.contact_name || null,
        latitude: r.latitude, longitude: r.longitude, map_url: r.map_url || null,
        active: !!r.active, deleted: !!r.deleted,
      })),
    });
  }

  if (path === "/yonetim/havuz" && method === "GET") {
    const pkgs = await bot.packages("p.courier IS NULL AND p.delivered_at IS NULL AND p.cancelled_at IS NULL");
    const states = await statesFor(bot, pkgs);
    const couriers = await bot.db.all<Account>(
      "SELECT * FROM accounts WHERE role='kurye' AND online=1 AND locked=0 AND active=1 AND deleted=0 ORDER BY name");
    return json({
      packages: pkgs.map((p, i) => pkgDto(p, states[i], true)),
      couriers: couriers.map((c) => ({ id: c.id, name: c.name })),
    });
  }

  if (path === "/yonetim/tarife" && method === "GET") return json(await settings(bot));

  if (path === "/yonetim/tarife" && method === "PUT") {
    const body = await readBody(request);
    const values = Array.isArray(body.tariff) ? body.tariff : [];
    if (values.length !== 9) return fail("Tarife 9 değer içermeli (taban + 8 kademe farkı).", 422, "invalid");
    const stmts = values.map((v: any, i: number) =>
      bot.db.d1.prepare("UPDATE tariff SET amount=? WHERE position=?").bind(Number(v) || 0, i));
    await bot.db.batch(stmts);
    if (body.extra_per_km != null) {
      const extra = Number(body.extra_per_km);
      if (!Number.isFinite(extra) || extra < 0 || extra > 100000) return fail("10+ km ek ücreti geçersiz.", 422, "invalid");
      await bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES ('extra_per_km',?)", extra);
    }
    return json({ ok: true, settings: await settings(bot) });
  }

  if (path === "/yonetim/ata" && method === "POST") {
    const body = await readBody(request);
    const packageId = Number(body.pkgId);
    const courierId = Number(body.courierId);
    if (!packageId || !courierId) return fail("Paket ve kurye seçilmedi.", 422, "invalid");
    const target = await bot.db.first<Account>(
      "SELECT * FROM accounts WHERE id=? AND role='kurye' AND online=1 AND locked=0 AND active=1 AND deleted=0", courierId);
    if (!target) return fail("Bu kurye şu anda paket alamaz.", 409, "conflict");
    const message = await accept.adminGive(bot, user, packageId, courierId);
    try {
      await bot.db.run("CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created_at REAL NOT NULL)");
      await bot.db.run("CREATE TABLE IF NOT EXISTS notif_targets(notif INTEGER NOT NULL, account INTEGER NOT NULL, PRIMARY KEY(notif,account))");
      for (const col of ["kind TEXT", "ref INTEGER"]) {
        try { await bot.db.run(`ALTER TABLE notifications ADD COLUMN ${col}`); } catch {}
      }
      const pkg = (await bot.packages("p.id=?", [packageId]))[0];
      if (pkg && String(message).includes("atandı")) {
        const text = `Size paket atandı: #${pkg.batch}-${pkg.number} · ${pkg.restaurant} · ${pkg.region || "Belirtilmedi"}`;
        await bot.db.run("INSERT INTO notifications(text,created_at,kind,ref) VALUES (?,?,'assign',?)", text, bot.nowF(), pkg.id);
        const last = await bot.db.first<{ id: number }>("SELECT last_insert_rowid() AS id");
        if (last?.id) await bot.db.run("INSERT OR IGNORE INTO notif_targets(notif,account) VALUES (?,?)", last.id, courierId);
      }
    } catch (e) { console.error("assign notify", e); }
    return json({ ok: true, message: typeof message === "string" ? message : "Atandı." });
  }

  if (path === "/yonetim/loglar" && method === "GET") {
    await bot.db.ensureColumns();
    const kaynak = url.searchParams.get("kaynak") || "";
    const limit = Math.min(500, Math.max(20, Number(url.searchParams.get("limit") || 200)));
    const rows = kaynak
      ? await bot.db.all<any>("SELECT * FROM app_logs WHERE source=? ORDER BY id DESC LIMIT ?", kaynak, limit)
      : await bot.db.all<any>("SELECT * FROM app_logs ORDER BY id DESC LIMIT ?", limit);
    const sayi = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM app_logs");
    return json({ items: rows, total: sayi?.n ?? 0, kaynaklar: ["sistem", "kurye", "restoran", "yonetici", "istemci"] });
  }

  if (path === "/yonetim/loglar/temizle" && method === "POST") {
    const body = await readBody(request);
    const kaynak = String(body.kaynak || "");
    const silinen = kaynak
      ? await bot.db.run("DELETE FROM app_logs WHERE source=?", kaynak)
      : await bot.db.run("DELETE FROM app_logs");
    return json({ ok: true, deleted: silinen });
  }

  // Faz D: bildirim kuyruğu görünürlüğü + elle tekrar
  if (path === "/yonetim/kuyruk" && method === "GET") {
    await bot.db.ensureColumns();
    const sayac = await bot.db.first<{ yeni: number; olu: number; toplam: number }>(
      `SELECT SUM(CASE WHEN state='new' THEN 1 ELSE 0 END) AS yeni,
              SUM(CASE WHEN state='dead' THEN 1 ELSE 0 END) AS olu, count(*) AS toplam FROM notify_outbox`);
    const olu = await bot.db.all<any>("SELECT id,account,tries,next_at,last_error,created_at FROM notify_outbox WHERE state='dead' ORDER BY id DESC LIMIT 50");
    const bekleyen = await bot.db.all<any>("SELECT id,account,tries,next_at,last_error,created_at FROM notify_outbox WHERE state='new' ORDER BY id DESC LIMIT 50");
    return json({ counts: { yeni: sayac?.yeni ?? 0, olu: sayac?.olu ?? 0, toplam: sayac?.toplam ?? 0 }, dead: olu, pending: bekleyen });
  }

  // Bildirim testi (yönetici) — hangi kanalın çalıştığını ölçer
  if (path === "/yonetim/bildirim-test" && method === "POST") {
    const body = await readBody(request);
    const metin = String(body.metin || "Test bildirimi — kanal çalışıyor.").slice(0, 300);
    const hedef = Number(body.account || 0);
    if (!hedef) return fail("Hesap gerekli.", 422, "account");
    const hesap = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND deleted=0", hedef);
    if (!hesap) return fail("Hesap bulunamadı.", 404, "not_found");
    const { bildir, kanalDurumu } = await import("./bildirim");
    const sonuc = await bildir(bot, hedef, metin);
    return json({ ok: true, sonuc, kanallar: kanalDurumu((bot as unknown as { env?: Record<string, unknown> }).env) });
  }

  // Bildirim kanalı durumu + cihaz ölçümleri (panel: Bilgi)
  if (path === "/yonetim/bildirim-durum" && method === "GET") {
    await bot.db.ensureColumns();
    const { kanalDurumu } = await import("./bildirim");
    const platformlar = await bot.db.all<{ platform: string; adet: number; son_ok: number | null; hata: number }>(
      `SELECT platform, count(*) AS adet, max(last_ok_at) AS son_ok, coalesce(sum(push_fail),0) AS hata
         FROM devices WHERE active=1 GROUP BY platform`);
    const toplam = await bot.db.first<{ cihaz: number; hesap: number; ok: number; hata: number }>(
      `SELECT count(*) AS cihaz, count(DISTINCT account) AS hesap,
              coalesce(sum(push_ok),0) AS ok, coalesce(sum(push_fail),0) AS hata
         FROM devices WHERE active=1`);
    const son = await bot.db.all<{ at: number; message: string }>(
      "SELECT at, message FROM app_logs WHERE source='push' ORDER BY id DESC LIMIT 10");
    return json({
      kanallar: kanalDurumu((bot as unknown as { env?: Record<string, unknown> }).env),
      platformlar,
      toplam: toplam || { cihaz: 0, hesap: 0, ok: 0, hata: 0 },
      son,
    });
  }

  if (path === "/yonetim/kuyruk/tekrar" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id || 0);
    const simdi = Math.floor(Date.now() / 1000);
    const degisen = id
      ? await bot.db.run("UPDATE notify_outbox SET state='new',tries=0,next_at=? WHERE id=?", simdi, id)
      : await bot.db.run("UPDATE notify_outbox SET state='new',tries=0,next_at=? WHERE state='dead'", simdi);
    const r = await bot.drainOutbox();
    return json({ ok: true, requeued: degisen, ...r });
  }

  if (path === "/yonetim/sistem" && method === "PUT") {
    const body = await readBody(request);
    const ok = (v: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ""));
    const open = String(body.open_time || "");
    const close = String(body.close_time || "");
    if (!ok(open) || !ok(close)) return fail("Saat biçimi SS:DD olmalı (ör. 07:00).", 422, "invalid");
    await bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES ('open_time',?)", open);
    await bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES ('close_time',?)", close);
    const rules = body.rules && typeof body.rules === "object" ? body.rules as Record<string, unknown> : null;
    if (rules) {
      for (const key of ["mesafeler", "teslimat", "iptal", "cihaz", "sabit"]) {
        const val = String(rules[key] ?? "").trim();
        if (val.length > 4000) return fail(`${key} metni çok uzun (en fazla 4000 karakter).`, 422, "invalid");
        await bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)",
          "rule_" + key, val || RULE_DEFAULTS["rule_" + key]);
      }
    }
    return json({ ok: true, open_time: open, close_time: close });
  }

  if (path === "/yonetim/limit" && method === "PUT") {
    const body = await readBody(request);
    const limit = Number(body.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 99) return fail("Limit 1–99 arasında olmalı.", 422, "invalid");
    await bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES ('active_limit',?)", limit);
    return json({ ok: true, limit });
  }

  if (path === "/yonetim/hesap" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id);
    const action = String(body.action || "");
    if (!id) return fail("Hesap seçilmedi.", 422, "invalid");
    const row = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND role IN ('kurye','restoran')", id);
    if (!row) return fail("Hesap bulunamadı.", 404, "not_found");
    if (action === "toggle") {
      const yeni = row.active ? 0 : 1;
      await bot.db.run("UPDATE accounts SET active=?, pasif_at=? WHERE id=?", yeni, yeni ? null : bot.nowF(), id);
      await logYaz(bot, id, yeni ? "aktif" : "pasif", yeni ? "Hesap yeniden açıldı" : "Hesap kapatıldı (giriş engellendi)", user.id);
      return json({ ok: true, active: !!yeni });
    }
    if (action === "delete") {
      await bot.db.run("UPDATE accounts SET deleted=1, active=0, online=0, pasif_at=? WHERE id=?", bot.nowF(), id);
      await logYaz(bot, id, "sil", "Hesap silindi (soft delete)", user.id);
      return json({ ok: true, deleted: true });
    }
    return fail("Geçersiz işlem.", 422, "invalid");
  }

  // PIN sıfırlama (yalnız yönetici). Varsayılan: kullanıcı ilk girişte PIN'i değiştirir.
  if (path === "/yonetim/hesap-not" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id || 0);
    if (!id) return fail("Hesap seçilmedi.", 422, "invalid");
    const hesap = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND deleted=0", id);
    if (!hesap) return fail("Hesap bulunamadı.", 404, "not_found");
    const not = String(body.not ?? "").slice(0, 2000);
    await bot.db.run("UPDATE accounts SET admin_not=? WHERE id=?", not || null, id);
    await logYaz(bot, id, "not", not ? "Not güncellendi" : "Not temizlendi", user.id);
    return json({ ok: true, not: not || null });
  }

  if (path === "/yonetim/hesap-detay" && method === "GET") {
    const id = Number(url.searchParams.get("id") || 0);
    if (!id) return fail("Hesap seçilmedi.", 422, "invalid");
    const hesap = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND deleted=0", id);
    if (!hesap) return fail("Hesap bulunamadı.", 404, "not_found");
    // Kayıt tarihi yoksa ilk paketten türet (göç öncesi hesaplar)
    let kayit = hesap.created_at ? Number(hesap.created_at) : null;
    if (!kayit) {
      const b = hesap.role === "restoran"
        ? await bot.db.first<{ t: number }>("SELECT min(created_at) AS t FROM batches WHERE owner=?", id)
        : await bot.db.first<{ t: number }>("SELECT min(coalesce(accepted_at, delivered_at, cancelled_at)) AS t FROM packages WHERE courier=?", id);
      kayit = b?.t ? Number(b.t) : null;
      if (kayit) await bot.db.run("UPDATE accounts SET created_at=? WHERE id=?", kayit, id);
    }
    const sonPaketler = await bot.db.all<any>(
      hesap.role === "restoran"
        ? `SELECT p.id,p.number,p.region,p.delivered_at,p.cancelled_at,p.courier_fee,p.payment,a.name AS courier_name
             FROM packages p JOIN batches b ON b.id=p.batch LEFT JOIN accounts a ON a.id=p.courier
            WHERE b.owner=? ORDER BY p.id DESC LIMIT 10`
        : `SELECT p.id,p.number,p.region,p.delivered_at,p.cancelled_at,p.courier_fee,p.payment,r.name AS restaurant
             FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
            WHERE p.courier=? ORDER BY p.id DESC LIMIT 10`, id);
    const ozet = hesap.role === "restoran"
      ? { bakiye: await restoranBakiye(bot, id), mod: String(hesap.odeme_bicimi || "anlik"), limit: Number(hesap.kredi_limiti || 0) }
      : { sistem: await kuryeSistemAlacak(bot, id), restoran: (await kuryeRestoranAlacak(bot, id)).tutar };
    return json({
      ok: true,
      hesap: {
        id: hesap.id, role: hesap.role, name: hesap.name, phone: hesap.phone || null,
        contact_name: hesap.contact_name || null, active: !!hesap.active, online: !!hesap.online,
        kayit, cikis: hesap.pasif_at ? Number(hesap.pasif_at) : null, not: hesap.admin_not || null,
        mod: String(hesap.odeme_bicimi || "anlik"), limit: Number(hesap.kredi_limiti || 0),
      },
      ozet, loglar: await loglar(bot, id, 60), sonPaketler,
    });
  }

  if (path === "/yonetim/analiz" && method === "GET") {
    const taraf = url.searchParams.get("taraf") === "restoran" ? "restoran" : "kurye";
    const d = donemCoz(url.searchParams.get("from"), url.searchParams.get("to"), url.searchParams.get("hazir"));
    const id = Number(url.searchParams.get("id") || 0) || undefined;
    if (taraf === "restoran") {
      const satirlar = await restoranAnaliz(bot, d, id);
      return json({ ok: true, taraf, donem: d, satirlar,
        toplam: satirlar.reduce((a, r) => ({
          paket: a.paket + r.paket, teslim: a.teslim + r.teslim, iptal: a.iptal + r.iptal,
          hakedis: a.hakedis + r.hakedis, odenen: a.odenen + r.odenen, kredi: a.kredi + r.kredi,
          tahsilat: a.tahsilat + r.tahsilat, bakiye: a.bakiye + r.bakiye, kurye_borc: a.kurye_borc + r.kurye_borc,
        }), { paket: 0, teslim: 0, iptal: 0, hakedis: 0, odenen: 0, kredi: 0, tahsilat: 0, bakiye: 0, kurye_borc: 0 }) });
    }
    const satirlar = await kuryeAnaliz(bot, d, id);
    return json({ ok: true, taraf, donem: d, satirlar,
      toplam: satirlar.reduce((a, r) => ({
        teslim: a.teslim + r.teslim, iptal: a.iptal + r.iptal, km: Math.round((a.km + r.km) * 10) / 10,
        hakedis: a.hakedis + r.hakedis, odenen: a.odenen + r.odenen, bakiye: a.bakiye + r.bakiye,
      }), { teslim: 0, iptal: 0, km: 0, hakedis: 0, odenen: 0, bakiye: 0 }) });
  }

  if (path === "/yonetim/pin-sifirla" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id || 0);
    const yeni = String(body.pin || "1234");
    if (!id) return fail("Hesap seçilmedi.", 422, "id");
    if (!validPin(yeni)) return fail("PIN 4 haneli olmalı.", 422, "invalid");
    const hesap = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND deleted=0", id);
    if (!hesap) return fail("Hesap bulunamadı.", 404, "not_found");
    const zorunlu = body.zorunlu === undefined ? 1 : body.zorunlu ? 1 : 0;
    await bot.db.run("UPDATE accounts SET pin_hash=?, pin_enc=?, pin_must_change=?, pin_fail=0, pin_lock=0, pin_ok_until=0 WHERE id=?",
      await makePinHash(yeni), await pinSakla(bot.env, yeni), zorunlu, id);
    await bot.db.log("warn", "hesap", id, `PIN yönetici tarafından sıfırlandı (zorunlu=${zorunlu})`);
    return json({ ok: true, id, pin: yeni, pin_must_change: !!zorunlu });
  }

  if (path === "/yonetim/hesap-guncelle" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id);
    const row = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND role IN ('kurye','restoran')", id);
    if (!row) return fail("Hesap bulunamadı.", 404, "not_found");
    const name = String(body.name ?? "").trim();
    if (name.length < 2 || name.length > 80) return fail("Ad 2–80 karakter olmalı.", 422, "invalid");
    const phone = String(body.phone ?? "").trim().replace(/[ ()\-]/g, "");
    if (phone && !/^\+?[0-9]{10,13}$/.test(phone)) return fail("Telefon geçersiz. Örnek: 05462089900", 422, "invalid");
    const contact = String(body.contact_name ?? "").trim();
    const konum = parseKonum(String(body.location ?? ""));
    await bot.db.run("UPDATE accounts SET name=?, phone=?, contact_name=?, latitude=?, longitude=?, map_url=? WHERE id=?",
      name, phone || null, contact || null, konum.lat, konum.lng, konum.url, id);
    const degisen: string[] = [];
    if (row.name !== name) degisen.push("ad");
    if ((row.phone || "") !== (phone || "")) degisen.push("telefon");
    if (row.role === "restoran") {
      if (body.odeme_bicimi != null) {
        const mod = String(body.odeme_bicimi) === "kredi" ? "kredi" : "anlik";
        if (String(row.odeme_bicimi || "anlik") !== mod) degisen.push("çalışma tipi → " + (mod === "kredi" ? "Bakiyeli" : "Anlık"));
        await bot.db.run("UPDATE accounts SET odeme_bicimi=? WHERE id=?", mod, id);
      }
      if (body.kredi_limiti != null) {
        const lim = Math.round(Number(body.kredi_limiti || 0));
        if (Number(row.kredi_limiti || 0) !== lim) degisen.push("kredi limiti → " + lim + " TL");
        await bot.db.run("UPDATE accounts SET kredi_limiti=? WHERE id=?", lim, id);
      }
    }
    await logYaz(bot, id, "guncelle", degisen.length ? "Güncellendi: " + degisen.join(", ") : "Kaydedildi (değişiklik yok)", user.id);
    return json({ ok: true });
  }

  if (path === "/yonetim/mesaj" && method === "POST") {
    const body = await readBody(request);
    const text = String(body.text ?? "").trim();
    if (text.length < 2 || text.length > 1000) return fail("Mesaj 2–1000 karakter olmalı.", 422, "invalid");
    const role = body.role === "restoran" ? "restoran" : "kurye";
    const audience = ["all", "online", "offline"].includes(String(body.audience)) ? String(body.audience) : "all";
    await bot.db.run("CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created_at REAL NOT NULL)");
    await bot.db.run("CREATE TABLE IF NOT EXISTS notif_targets(notif INTEGER NOT NULL, account INTEGER NOT NULL, PRIMARY KEY(notif,account))");
    for (const col of ["role TEXT", "audience TEXT", "delivered INTEGER DEFAULT 0"]) {
      try { await bot.db.run(`ALTER TABLE notifications ADD COLUMN ${col}`); } catch {}
    }
    await bot.db.run("INSERT INTO notifications(text,created_at,role,audience) VALUES (?,?,?,?)", text, bot.nowF(), role, audience);
    const last = await bot.db.first<{ id: number }>("SELECT last_insert_rowid() AS id");
    const notifId = last?.id ?? 0;
    let where = "role=? AND active=1 AND deleted=0";
    const params: unknown[] = [role];
    if (role === "kurye" && audience === "online") where += " AND online=1";
    if (role === "kurye" && audience === "offline") where += " AND online=0";
    const rows = await bot.db.all<Account>(`SELECT * FROM accounts WHERE ${where}`, ...params);
    let delivered = 0;
    for (const row of rows) {
      await bot.db.run("INSERT OR IGNORE INTO notif_targets(notif,account) VALUES (?,?)", notifId, row.id);
      const sent = await bot.send(row.id, `📢 Yönetici mesajı\n\n${text}`);
      if (sent) delivered++;
    }
    await bot.db.run("UPDATE notifications SET delivered=? WHERE id=?", delivered, notifId);
    return json({ ok: true, count: rows.length, delivered });
  }

  // ---------- Cloudflare Time Travel (zamana dönüş) ----------
  if (path === "/yonetim/zaman/geri" && method === "POST") {
    const body = await readBody(request);
    const ts = String(body.timestamp || "");
    // ISO 8601 (UTC) beklenir: 2026-11-29T11:45:00Z
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(ts)) {
      return fail("Geçersiz zaman damgası (ISO 8601 bekleniyor).", 422, "invalid");
    }
    const hedef = Math.floor(Date.parse(ts) / 1000);
    if (!Number.isFinite(hedef)) return fail("Zaman damgası okunamadı.", 422, "invalid");
    if (hedef > bot.now() - 30) return fail("Gelecek/çok yeni bir an seçilemez.", 422, "invalid");
    if (hedef < bot.now() - 30 * 86400) return fail("Time Travel yalnız son 30 günü kapsar.", 422, "too_old");

    const repo = String((bot.env as any).GH_DISPATCH_REPO || "");
    const token = String((bot.env as any).GH_DISPATCH_TOKEN || "");
    if (!repo || !token) return fail("Zamana dönüş tetiklenemiyor (GH_DISPATCH_* secret yok).", 503, "not_configured");

    const bakim = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='maintenance'");
    if (String(bakim?.value || "") !== "1") {
      return fail("Önce bakım modunu açın (yazma durdurulmalı).", 409, "maintenance_required");
    }

    await bot.db.run(
      "INSERT INTO settings(key,value) VALUES ('last_tt',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      JSON.stringify({ timestamp: ts, at: bot.now(), by: user.id }));

    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/zaman-yolculugu.yml/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`, accept: "application/vnd.github+json",
        "content-type": "application/json", "user-agent": "kurye-paket",
      },
      body: JSON.stringify({ ref: "main", inputs: { timestamp: ts, onay: "ZAMANA-DON" } }),
    });
    if (!r.ok) return fail(`GitHub tetikleme hatası (${r.status})`, 502, "github");
    return json({ ok: true, timestamp: ts, mesaj: "Zamana dönüş başlatıldı (~1 dk). Bitince Telegram bildirimi gelir." });
  }

  if (path === "/yonetim/zaman/durum" && method === "GET") {
    const repo = String((bot.env as any).GH_DISPATCH_REPO || "");
    const token = String((bot.env as any).GH_DISPATCH_TOKEN || "");
    const kayit = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='last_tt'");
    const son = kayit?.value ? JSON.parse(kayit.value) : null;
    if (!repo || !token) return json({ son, calisma: null, simdi: bot.now() });
    const r = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/zaman-yolculugu.yml/runs?per_page=1`,
      { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "kurye-paket" } });
    const d: any = r.ok ? await r.json() : {};
    const c = (d.workflow_runs || [])[0];
    return json({
      son, simdi: bot.now(),
      calisma: c ? { durum: c.status, sonuc: c.conclusion, at: c.created_at, url: c.html_url } : null,
    });
  }

  // ---------- Yedek saklama sayısı ayarı (3-30) ----------
  if (path === "/yonetim/yedek/ayar" && method === "GET") {
    const r = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='yedek_sakla'");
    const n = Number(r?.value || 5);
    return json({ sakla: Number.isFinite(n) && n >= 3 && n <= 30 ? n : 5 });
  }

  if (path === "/yonetim/yedek/ayar" && method === "POST") {
    const body = await readBody(request);
    const n = Number(body.sakla);
    if (!Number.isInteger(n) || n < 3 || n > 30) return fail("Saklama sayısı 3–30 arasında olmalı.", 422, "invalid");
    await bot.db.run(
      "INSERT INTO settings(key,value) VALUES ('yedek_sakla',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      String(n));
    return json({ ok: true, sakla: n });
  }

  // ---------- Yedekler: listeleme + geri yükleme (GitHub) ----------
  // GH_YEDEK_TOKEN : yedek deposunu OKUMA (packonexpress PAT)
  // GH_DISPATCH_TOKEN / GH_DISPATCH_REPO : ana repoda `geri-yukle.yml` tetikleme
  if (path === "/yonetim/yedekler" && method === "GET") {
    const repo = String((bot.env as any).GH_YEDEK_REPO || "");
    const token = String((bot.env as any).GH_YEDEK_TOKEN || "");
    if (!repo || !token) {
      return json({ items: [], uyari: "Yedek deposu bağlı değil (GH_YEDEK_REPO / GH_YEDEK_TOKEN secret yok)." });
    }
    const r = await fetch(`https://api.github.com/repos/${repo}/contents/`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "kurye-paket" },
    });
    if (!r.ok) return json({ items: [], uyari: `GitHub: ${r.status}` });
    const liste: any[] = await r.json();
    const dosyalar = (Array.isArray(liste) ? liste : [])
      .filter((x) => x.type === "file" && /^kurye-.*\.sql$/.test(String(x.name)))
      .sort((a, b) => String(b.name).localeCompare(String(a.name)))
      .slice(0, 6)
      .map((x) => ({
        ad: x.name,
        boyut_kb: Math.round((Number(x.size) || 0) / 1024),
        // ad: kurye-YYYYMMDD-HHMM.sql → tarih (UTC)
        tarih: `${x.name.slice(6, 10)}-${x.name.slice(10, 12)}-${x.name.slice(12, 14)} ${x.name.slice(15, 17)}:${x.name.slice(17, 19)}`,
      }));
    return json({ items: dosyalar, repo, uyari: null });
  }

  if (path === "/yonetim/yedek/geri-yukle" && method === "POST") {
    const body = await readBody(request);
    const dosya = String(body.dosya || "");
    if (!/^kurye-\d{8}-\d{4}\.sql$/.test(dosya)) return fail("Geçersiz yedek adı.", 422, "invalid");
    const repo = String((bot.env as any).GH_DISPATCH_REPO || "");
    const token = String((bot.env as any).GH_DISPATCH_TOKEN || "");
    if (!repo || !token) return fail("Geri yükleme tetiklenemiyor (GH_DISPATCH_* secret yok).", 503, "not_configured");

    const bakim = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='maintenance'");
    if (String(bakim?.value || "") !== "1") {
      return fail("Önce bakım modunu açın (yazma durdurulmalı).", 409, "maintenance_required");
    }

    // Kayıt: son geri yükleme bilgisi
    await bot.db.run(
      "INSERT INTO settings(key,value) VALUES ('last_restore',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      JSON.stringify({ dosya, at: bot.now(), by: user.id }));

    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/geri-yukle.yml/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`, accept: "application/vnd.github+json",
        "content-type": "application/json", "user-agent": "kurye-paket",
      },
      body: JSON.stringify({ ref: "main", inputs: { dosya, onay: "GERI-YUKLE" } }),
    });
    if (!r.ok) {
      const hata = await r.text();
      return fail(`GitHub tetikleme hatası (${r.status}): ${hata.slice(0, 160)}`, 502, "github");
    }
    return json({ ok: true, dosya, mesaj: "Geri yükleme başlatıldı (~1 dk). Bitince Telegram bildirimi gelir." });
  }

  if (path === "/yonetim/yedek/durum" && method === "GET") {
    const repo = String((bot.env as any).GH_DISPATCH_REPO || "");
    const token = String((bot.env as any).GH_DISPATCH_TOKEN || "");
    const kayit = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='last_restore'");
    let son = kayit?.value ? JSON.parse(kayit.value) : null;
    if (!repo || !token) return json({ son, calisma: null });
    const r = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/geri-yukle.yml/runs?per_page=1`,
      { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "kurye-paket" } });
    if (!r.ok) return json({ son, calisma: null });
    const d: any = await r.json();
    const calisma = (d.workflow_runs || [])[0];
    // Geri yükleme `settings.last_restore` satırını da silebilir → GitHub çalışmasından türet.
    if (!son && calisma) son = { dosya: "(son çalışma)", at: Math.floor(Date.parse(calisma.created_at) / 1000) };
    return json({
      son,
      calisma: calisma ? {
        durum: calisma.status, sonuc: calisma.conclusion, at: calisma.created_at, url: calisma.html_url,
      } : null,
    });
  }

  // ---------- Bakım modu (panelden aç/kapa) ----------
  if (path === "/yonetim/bakim" && method === "GET") {
    const satir = await bot.db.first<{ value: string }>("SELECT value FROM settings WHERE key='maintenance'");
    const envAcik = String((bot.env as any).MAINTENANCE || "") === "1";
    return json({
      acik: envAcik || String(satir?.value || "") === "1",
      kaynak: envAcik ? "env" : "db",
      db_acik: String(satir?.value || "") === "1",
    });
  }

  if (path === "/yonetim/bakim" && method === "POST") {
    const body = await readBody(request);
    const acik = body.acik === true;
    await bot.db.run(
      "INSERT INTO settings(key,value) VALUES ('maintenance',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      acik ? "1" : "0");
    return json({ ok: true, acik, kaynak: "db" });
  }

  // ---------- Sistem bilgisi / harita (panel "Bilgi" sayfası) ----------
  if (path === "/yonetim/bilgi" && method === "GET") {
    const say = async (sql: string) => Number((await bot.db.first<{ n: number }>(sql))?.n ?? 0);
    const [paket, siparis, hesap, kurye, restoran, olay] = await Promise.all([
      say("SELECT count(*) AS n FROM packages"),
      say("SELECT count(*) AS n FROM batches"),
      say("SELECT count(*) AS n FROM accounts"),
      say("SELECT count(*) AS n FROM accounts WHERE role='kurye' AND deleted=0"),
      say("SELECT count(*) AS n FROM accounts WHERE role='restoran' AND deleted=0"),
      say("SELECT count(*) AS n FROM package_events"),
    ]);
    const env: any = bot.env;
    return json({
      sistem: {
        ad: "Kurye Paket",
        arayuz: "Telegram Mini App",
        rol: ["kurye", "restoran", "yonetici"],
        zaman_dilimi: "Europe/Istanbul (TR sabit +03:00)",
      },
      alan_adi: {
        canli: "panel.packonexpress.com",
        yonetici: "panel.packonexpress.com/admin",
        saglik: "panel.packonexpress.com/saglik",
        staging: "telegram-kurye-botu-staging.packonexpress.workers.dev",
        zone_sahibi: "Yunusozkarakasoglu@gmail.com (packonexpress.com)",
      },
      worker: {
        ad: "telegram-kurye-botu",
        staging: "telegram-kurye-botu-staging",
        hesap: "Packonexpress@gmail.com (Cloudflare)",
        plan: "Workers Paid ($5/ay)",
        cron: "*/1 * * * * (dakikada bir)",
        runtime: "TypeScript · nodejs_compat · observability açık",
      },
      veritabani: {
        ad: "kurye-db",
        id: "10d3a231-84d0-48e6-9ac1-50791afc55ab",
        staging: "kurye-db-staging (824a5a25-…)",
        tur: "Cloudflare D1 (SQLite)",
        time_travel: "30 gün · saniye hassasiyeti",
      },
      yedek: {
        zamanlama: "günde 3 (03:00 · 11:00 · 19:00 TR) · GitHub Actions",
        ikinci_depo: "packonexpress/Telegram-App--kurye-yedek (private, ayrı hesap)",
        saklama: "depoda son 30 dosya · artifact 90 gün · Release son 30",
        bicim: "düz metin SQL (kullanıcı kararı) · şifreleme yok",
        tatbikat: "RTO ≈ 18 sn (export 4 sn + import 6 sn)",
      },
      bot: {
        ad: "@YunusKuryePilot_4862_bot",
        gorev: "yalnız bildirim + Mini App girişi",
        username_env: env.BOT_USERNAME || null,
      },
      depolar: {
        kod: "yunusozkarakasoglu/telegram-kurye-botu",
        yedek: "packonexpress/Telegram-App--kurye-yedek",
      },
      secretlar: [
        "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "TELEGRAM_BOT_TOKEN",
        "TELEGRAM_ADMIN_ID", "YEDEK_REPO", "YEDEK_REPO_TOKEN",
      ],
      limitler: {
        kurye_basina_paket: await bot.activeLimit(),
        yazma_hizi: "30 yazma/dk (kurye başına)",
        atama_kodu: "4 hane · 30 dk · 3 hatalı denemede 30 dk kilit",
        yoklama: "10 sn (iş var) / 30 sn (boş) · sekme gizli → dur",
      },
      veri: { paket, siparis, hesap, kurye, restoran, olay },
      bagimliliklar: [
        "Telegram Bot API + Mini App (giriş ve bildirim)",
        "Cloudflare Workers + D1 (uygulama ve veri)",
        "Cloudflare API token (deploy + yedek export)",
        "GitHub Actions (yedek, izleme) + GitHub depoları",
        "packonexpress.com zone (DNS/proxy)",
      ],
    });
  }

  // ---------- Kota / veri hacmi raporu ----------
  if (path === "/yonetim/kota" && method === "GET") {
    const say = async (sql: string) => Number((await bot.db.first<{ n: number }>(sql))?.n ?? 0);
    const [paket, siparis, hesap, olay, log, kuyruk, olu, idem, atama] = await Promise.all([
      say("SELECT count(*) AS n FROM packages"),
      say("SELECT count(*) AS n FROM batches"),
      say("SELECT count(*) AS n FROM accounts"),
      say("SELECT count(*) AS n FROM package_events"),
      say("SELECT count(*) AS n FROM app_logs"),
      say("SELECT count(*) AS n FROM notify_outbox WHERE state='new'"),
      say("SELECT count(*) AS n FROM notify_outbox WHERE state='dead'"),
      say("SELECT count(*) AS n FROM idempotency"),
      say("SELECT count(*) AS n FROM assign_codes WHERE state='pending'"),
    ]);
    const hafta = Number((await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=?",
      bot.now() - 7 * 86400))?.n ?? 0);
    return json({
      tablolar: { paket, siparis, hesap, olay, log, kuyruk, olu, idem, atama },
      hafta,
      son_budama: (await bot.db.first<{ value: number }>("SELECT value FROM settings WHERE key='last_prune'"))?.value ?? 0,
      at: bot.now(),
      not: "Worker istek/CPU metrikleri Cloudflare panosundan okunur (bu uç yalnız D1 veri hacmi verir).",
    });
  }


  // ---------- kredi / cari sistemi (09.12.2026) ----------
  // Restorana kredi yükle (tahsilat). tutar>0
  if (path === "/yonetim/kredi" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.restoran || 0);
    const tutar = Math.round(Number(body.tutar || 0));
    if (!id) return fail("Restoran seçilmedi.", 422, "invalid");
    if (!Number.isFinite(tutar) || tutar <= 0) return fail("Tutar 0'dan büyük olmalı.", 422, "invalid");
    const r = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND role='restoran' AND deleted=0", id);
    if (!r) return fail("Restoran bulunamadı.", 404, "not_found");
    await hareketYaz(bot, {
      taraf: "restoran", hesap: id, tur: "kredi", tutar,
      aciklama: String(body.aciklama || "kredi yükleme").slice(0, 120), kim: user.id,
      tekil: `kredi:${id}:${bot.nowF()}:${Math.random().toString(36).slice(2, 8)}`,
    });
    await logYaz(bot, id, "kredi", "Kredi yükleme: +" + tutar + " TL" + (body.aciklama ? " · " + String(body.aciklama).slice(0, 60) : ""), user.id);
    return json({ ok: true, bakiye: await restoranBakiye(bot, id) });
  }

  // Cari ekstre (restoran veya kurye)
  if (path === "/yonetim/cari" && method === "GET") {
    const id = Number(url.searchParams.get("id") || 0);
    const taraf = url.searchParams.get("taraf") === "kurye" ? "kurye" : "restoran";
    if (!id) return fail("Hesap seçilmedi.", 422, "invalid");
    const hesap = await bot.db.first<Account>("SELECT id,name,role,odeme_bicimi,kredi_limiti FROM accounts WHERE id=?", id);
    if (!hesap) return fail("Hesap bulunamadı.", 404, "not_found");
    const hareketler = await bot.db.all<any>(
      "SELECT id,tur,tutar,paket,kaynak,aciklama,at FROM cari_hareket WHERE taraf=? AND hesap=? ORDER BY id DESC LIMIT 100",
      taraf, id);
    const bakiye = taraf === "kurye" ? await kuryeSistemAlacak(bot, id) : await restoranBakiye(bot, id);
    return json({ ok: true, hesap, bakiye, hareketler });
  }

  // Kurye alacakları: sistem (cari) + restoran (anlık paketler)
  if (path === "/yonetim/kurye-alacaklar" && method === "GET") {
    const kuryeler = await bot.db.all<Account>(
      "SELECT id,name,phone,online FROM accounts WHERE role='kurye' AND deleted=0 AND active=1 ORDER BY name");
    const satirlar = [];
    for (const k of kuryeler) {
      const sistem = await kuryeSistemAlacak(bot, k.id);
      const restoran = await kuryeRestoranAlacak(bot, k.id);
      if (sistem === 0 && restoran.tutar === 0) continue;
      satirlar.push({ id: k.id, name: k.name, phone: k.phone, online: !!k.online, sistem, restoran: restoran.tutar, restoran_adet: restoran.adet, toplam: sistem + restoran.tutar });
    }
    return json({ ok: true, kuryeler: satirlar, toplam_sistem: satirlar.reduce((a, b) => a + b.sistem, 0), toplam_restoran: satirlar.reduce((a, b) => a + b.restoran, 0) });
  }

  // Kurye ödeme önizlemesi: hangi paketler kapanacak?
  if (path === "/yonetim/kurye-odeme-onizleme" && method === "GET") {
    const kurye = Number(url.searchParams.get("kurye") || 0);
    const tutar = Number(url.searchParams.get("tutar") || 0);
    if (!kurye) return fail("Kurye seçilmedi.", 422, "invalid");
    const o = await kuryeOdemeOnizleme(bot, kurye, tutar);
    return json({ ok: true, ...o });
  }

  // Admin → kurye ödeme (yalnız SİSTEM alacağından düşer)
  if (path === "/yonetim/kurye-ode" && method === "POST") {
    const body = await readBody(request);
    const kurye = Number(body.kurye || 0);
    const tutar = Math.round(Number(body.tutar || 0));
    if (!kurye) return fail("Kurye seçilmedi.", 422, "invalid");
    const r = await kuryeOde(bot, kurye, tutar, user.id, String(body.aciklama || "").slice(0, 120) || null);
    if (!r.ok) return fail(r.error || "Ödeme yapılamadı.", 422, "odeme_hata");
    await logYaz(bot, kurye, "odeme", "Ödeme yapıldı: " + tutar + " TL", user.id);
    return json({ ok: true, kalan: r.kalan, odeme: r.odeme });
  }

  // Restoran tahsilat durumu (anlık: kuryeye ödenmemiş; kredi: bakiye/limit)
  if (path === "/yonetim/restoran-tahsilat" && method === "GET") {
    const restoranlar = await bot.db.all<Account>(
      "SELECT id,name,phone,odeme_bicimi,kredi_limiti FROM accounts WHERE role='restoran' AND deleted=0 AND active=1 ORDER BY name");
    const satirlar = [];
    for (const r of restoranlar) {
      const mod = String(r.odeme_bicimi || "anlik");
      const bakiye = await restoranBakiye(bot, r.id);
      let bekleyen = 0, adet = 0;
      if (mod === "anlik") {
        const b = await bot.db.first<{ adet: number; tutar: number }>(
          `SELECT count(*) AS adet, coalesce(sum(p.courier_fee),0) AS tutar
           FROM packages p JOIN batches bt ON bt.id=p.batch
           WHERE bt.owner=? AND p.delivered_at IS NOT NULL AND p.cancelled_at IS NULL
             AND (p.payment_received IS NULL OR p.payment_received=0)`, r.id);
        bekleyen = Number(b?.tutar ?? 0); adet = Number(b?.adet ?? 0);
      }
      satirlar.push({ id: r.id, name: r.name, mod, bakiye, limit: Number(r.kredi_limiti ?? 0), bekleyen, bekleyen_adet: adet });
    }
    return json({ ok: true, restoranlar: satirlar });
  }

  // ---------- toplu ödeme işaretleme (yönetici) ----------
  if (path === "/yonetim/odeme" && method === "POST") {
    const body = await readBody(request);
    const from = Number(body.from || 0) || undefined;
    const to = Number(body.to || 0) || undefined;
    const r = await topluOdeme(bot, {
      owner: Number(body.owner || 0) || undefined,
      courier: Number(body.courier || 0) || undefined,
      ids: Array.isArray(body.ids) ? body.ids : undefined,
      all: body.all === true,
      from, to,
    });
    return r.ok ? json({ ok: true, count: r.count }) : fail(r.error || "Kaydedilemedi", 422, "invalid");
  }

  // ---------- Saha (canlı) — yönetici ana ekranı ----------
  // Eşikler yalnız GÖRÜNTÜLEME içindir (bildirim gönderilmez): havuz 10 dk, kuryede 45 dk.
  if (path === "/yonetim/saha" && method === "GET") {
    const HAVUZ_DK = 10;
    const KURYE_DK = 45;
    const now = bot.now();
    const gun = bot.now() - 86400;

    const kurye = await bot.db.first<any>(
      `SELECT
         sum(CASE WHEN online=1 AND coalesce(busy,0)=0 THEN 1 ELSE 0 END) AS online,
         sum(CASE WHEN online=1 AND coalesce(busy,0)=1 THEN 1 ELSE 0 END) AS mesgul,
         sum(CASE WHEN coalesce(online,0)=0 THEN 1 ELSE 0 END) AS offline,
         (SELECT value FROM settings WHERE key='active_limit') AS azami
       FROM accounts WHERE role='kurye' AND active=1 AND deleted=0`);

    const havuzToplam = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages WHERE courier IS NULL AND delivered_at IS NULL AND cancelled_at IS NULL");

    const bekleyen = await bot.db.all<any>(
      `SELECT p.id, p.batch, p.number, p.region, p.payment, b.created_at,
              CAST((? - coalesce(b.created_at, ?)) / 60 AS INTEGER) AS dk, r.name AS restaurant
       FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
       WHERE p.courier IS NULL AND p.delivered_at IS NULL AND p.cancelled_at IS NULL
       ORDER BY b.created_at ASC LIMIT 12`, now, now);

    const geciken = await bot.db.all<any>(
      `SELECT p.id, p.batch, p.number, p.region, p.payment, p.courier,
              c.name AS courier_name, r.name AS restaurant,
              CASE WHEN p.courier IS NULL THEN 'havuz' ELSE 'kurye' END AS tur,
              CAST((? - coalesce(p.accepted_at, b.created_at, ?)) / 60 AS INTEGER) AS dk
       FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
       LEFT JOIN accounts c ON c.id=p.courier
       WHERE p.delivered_at IS NULL AND p.cancelled_at IS NULL
         AND ((p.courier IS NULL AND coalesce(b.created_at,0) <= ?)
              OR (p.courier IS NOT NULL AND coalesce(p.accepted_at,0) <= ?))
       ORDER BY dk DESC LIMIT 12`, now, now, now - HAVUZ_DK * 60, now - KURYE_DK * 60);

    const bugun = await bot.db.first<any>(
      `SELECT
         (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=?) AS paket,
         (SELECT count(*) FROM packages WHERE delivered_at>=?) AS teslim,
         (SELECT count(*) FROM packages WHERE cancelled_at>=?) AS iptal,
         (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=?) AS hakedis_tl,
         (SELECT count(*) FROM packages WHERE delivered_at IS NOT NULL AND cancelled_at IS NULL
            AND (payment_received IS NULL OR payment_received=0)) AS odenmeyen_adet,
         (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at IS NOT NULL AND cancelled_at IS NULL
            AND (payment_received IS NULL OR payment_received=0)) AS odenmeyen_tl`,
      gun, gun, gun, gun);

    const liste = await bot.db.all<any>(
      `SELECT a.id, a.name, coalesce(a.online,0) AS online, coalesce(a.busy,0) AS busy, a.busy_reason,
              coalesce(a.locked,0) AS locked, a.assign_lock_until,
              (SELECT count(*) FROM packages p WHERE p.courier=a.id AND p.delivered_at IS NULL AND p.cancelled_at IS NULL) AS aktif
       FROM accounts a WHERE a.role='kurye' AND a.active=1 AND a.deleted=0
       ORDER BY coalesce(a.online,0) DESC, aktif DESC, a.name LIMIT 40`);

    return json({
      esikler: { havuz_dk: HAVUZ_DK, kurye_dk: KURYE_DK },
      kurye: {
        online: Number(kurye?.online ?? 0), mesgul: Number(kurye?.mesgul ?? 0),
        offline: Number(kurye?.offline ?? 0), limit: Number(kurye?.azami ?? 3),
      },
      sayac: {
        havuzda: Number(havuzToplam?.n ?? 0),
        geciken: geciken.length,
        paket: Number(bugun?.paket ?? 0), teslim: Number(bugun?.teslim ?? 0), iptal: Number(bugun?.iptal ?? 0),
        hakedis_tl: Math.round(Number(bugun?.hakedis_tl ?? 0)),
        odenmeyen_adet: Number(bugun?.odenmeyen_adet ?? 0),
        odenmeyen_tl: Math.round(Number(bugun?.odenmeyen_tl ?? 0)),
      },
      havuz: bekleyen.map((b) => ({ ...b, dk: Math.max(0, Number(b.dk)) })),
      geciken: geciken.map((g) => ({ ...g, dk: Math.max(0, Number(g.dk)) })),
      kuryeler: liste,
      at: now,
    });
  }

  // ---------- Gün sonu (manuel özet) ----------
  if (path === "/yonetim/gun-sonu" && method === "GET") {
    return json(await gunSonuVerisi(bot, url.searchParams.get("date") || ""));
  }

  if (path === "/yonetim/gun-sonu/gonder" && method === "POST") {
    const body = await readBody(request);
    const gun = await gunSonuVerisi(bot, String(body.date || ""));
    const satirlar = gun.kuryeler.filter((k: any) => k.paket > 0).map((k: any) =>
      `• ${k.name}: ${k.paket} paket · ${k.tl} TL` + (k.odenmeyen_tl ? ` · ${k.odenmeyen_tl} TL ödenmedi` : " · ödendi") +
      (k.gelmedi ? ` · ⚠ ${k.gelmedi} gelmedi` : ""));
    const metin = [
      `📊 Gün sonu · ${gun.date}`,
      `Paket: ${gun.ozet.paket} · Teslim: ${gun.ozet.teslim} · İptal: ${gun.ozet.iptal}`,
      `Km: ${gun.ozet.km} · Hakediş: ${gun.ozet.hakedis_tl} TL`,
      `Ödenen: ${gun.ozet.odenen_tl} TL · Ödenmeyen: ${gun.ozet.odenmeyen_tl} TL`,
      "",
      "Kurye bazlı:",
      ...(satirlar.length ? satirlar : ["—"]),
    ].join("\n");
    await bot.send(user.id, metin);
    return json({ ok: true, gonderildi: true, text: metin, date: gun.date });
  }

  if (path === "/yonetim/odemeler" && method === "GET") {
    const rows = await bot.db.all<any>(
      `SELECT p.id, p.batch, p.number, p.region, p.courier_fee, p.delivered_at, p.payment_received,
         r.name AS restaurant, c.name AS courier_name
       FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
       LEFT JOIN accounts c ON c.id=p.courier
       WHERE p.delivered_at IS NOT NULL AND p.cancelled_at IS NULL AND (p.payment_received IS NULL OR p.payment_received=0)
       ORDER BY p.delivered_at ASC LIMIT 300`);
    return json({ items: rows });
  }

  if (path === "/yonetim/kurye-paketler" && method === "GET") {
    const courierId = Number(url.searchParams.get("courier") || 0);
    if (!courierId) return fail("Kurye seçilmedi.", 422, "invalid");
    const rows = await bot.packages("p.courier=? AND p.delivered_at IS NULL AND p.cancelled_at IS NULL", [courierId]);
    const states = await statesFor(bot, rows);
    return json({ packages: rows.map((p, i) => pkgDto(p, states[i], true)) });
  }

  if (path === "/yonetim/mesajlar" && method === "GET") {
    try {
      const rows = await bot.db.all<any>(
        `SELECT n.id, n.text, n.created_at, n.role, n.audience, n.delivered,
           (SELECT count(*) FROM notif_targets t WHERE t.notif=n.id) AS targets
         FROM notifications n WHERE n.role IS NOT NULL ORDER BY n.id DESC LIMIT 30`);
      return json({ items: rows });
    } catch {
      return json({ items: [] });
    }
  }

  // ---------- yöneticiler (destek kişileri) ----------
  if (path === "/yonetim/yoneticiler" && method === "GET") {
    const rows = await bot.db.all<Account>(
      "SELECT id,name,phone,active,tg_chat_id FROM accounts WHERE role='yonetici' AND deleted=0 ORDER BY active DESC, name");
    return json({
      items: rows.map((r) => ({
        id: r.id, name: r.name, phone: r.phone || null, active: !!r.active,
        tg_linked: !!r.tg_chat_id, self: r.id === user.id,
      })),
    });
  }

  if (path === "/yonetim/yonetici" && method === "POST") {
    const body = await readBody(request);
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) return fail("Ad soyad 2–80 karakter olmalı.", 422, "invalid");
    const phone = String(body.phone || "").trim().replace(/[ ()\-]/g, "");
    if (!validPhone(phone)) return fail("Telefon numarası geçersiz.", 422, "invalid");

    const son10 = phone.replace(/\D/g, "").slice(-10);
    const hepsi = await bot.db.all<Account>("SELECT id, phone FROM accounts WHERE deleted=0");
    if (hepsi.some((a) => String(a.phone || "").replace(/\D/g, "").slice(-10) === son10)) {
      return fail("Bu telefonla kayıtlı bir hesap var.", 409, "conflict");
    }

    const floor = await bot.db.first<{ value: number }>("SELECT value FROM settings WHERE key='accounts_id_floor'");
    const max = await bot.db.first<{ n: number }>("SELECT coalesce(max(id),0) AS n FROM accounts WHERE id < 1000000");
    const id = Math.max(max?.n ?? 0, floor?.value ?? 2000) + 1;
    const created = bot.nowF();
    await bot.db.run("INSERT INTO settings(key,value) VALUES ('accounts_id_floor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", id);

    const pin = String(Math.floor(1000 + Math.random() * 9000));
    const hash = await makePinHash(pin);
    await bot.db.run(`INSERT INTO accounts(id,role,name,phone,pin_hash,pin_enc,pin_must_change,active,deleted)
      VALUES (?,?,?,?,?,?,1,1,0)`, id, "yonetici", name, phone, hash, await pinSakla(bot.env, pin));
    return json({ ok: true, id, name, phone, pin, pin_must_change: true });
  }

  if (path === "/yonetim/yonetici-sil" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id);
    if (!id) return fail("Yönetici seçilmedi.", 422, "invalid");
    if (id === user.id) return fail("Kendi hesabınızı silemezsiniz.", 422, "invalid");
    const row = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=? AND role='yonetici' AND deleted=0", id);
    if (!row) return fail("Yönetici bulunamadı.", 404, "not_found");
    const kalan = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM accounts WHERE role='yonetici' AND deleted=0 AND active=1");
    if ((kalan?.n ?? 0) <= 1) return fail("Son yönetici silinemez.", 409, "conflict");
    await bot.db.run("UPDATE accounts SET deleted=1, active=0, online=0 WHERE id=?", id);
    return json({ ok: true, deleted: true });
  }

  if (path === "/yonetim/bolgeler" && method === "GET") {
    return json({ regions: await bot.regionList() });
  }

  if (path === "/yonetim/bolge-sirala" && method === "POST") {
    const body = await readBody(request);
    const list: string[] = Array.isArray(body.regions) ? body.regions.map((x: any) => String(x)) : [];
    const current = await bot.regionList();
    if (!list.length || list.length !== current.length || [...list].sort().join("|") !== [...current].sort().join("|")) {
      return fail("Bölge listesi uyuşmuyor; sayfayı yenileyin.", 409, "conflict");
    }
    await bot.db.batch(list.map((name, i) =>
      bot.db.d1.prepare("UPDATE regions SET position=? WHERE name=?").bind(1000 + i, name)));
    await bot.db.batch(list.map((name, i) =>
      bot.db.d1.prepare("UPDATE regions SET position=? WHERE name=?").bind(i + 1, name)));
    return json({ ok: true, regions: list });
  }

  if (path === "/yonetim/bolge" && method === "POST") {
    const body = await readBody(request);
    const action = String(body.action || "add");
    const name = String(body.name ?? "").trim();
    if (name.length < 2 || name.length > 40) return fail("Bölge adı 2–40 karakter olmalı.", 422, "invalid");
    if (action === "add") {
      const exists = await bot.db.first("SELECT 1 FROM regions WHERE name=?", name);
      if (exists) return fail("Bu bölge zaten var.", 409, "conflict");
      const pos = await bot.db.first<{ n: number }>("SELECT coalesce(max(position),0) AS n FROM regions");
      await bot.db.run("INSERT INTO regions(name,position) VALUES (?,?)", name, (pos?.n ?? 0) + 1);
    } else if (action === "del") {
      const used = await bot.db.first<{ n: number }>(
        "SELECT count(*) AS n FROM packages WHERE region=? AND courier IS NULL AND cancelled_at IS NULL AND delivered_at IS NULL", name);
      if ((used?.n ?? 0) > 0) return fail("Bu bölgede havuzda paket var; önce onları kapatın.", 409, "conflict");
      await bot.db.run("DELETE FROM regions WHERE name=?", name);
    } else return fail("Geçersiz işlem.", 422, "invalid");
    return json({ ok: true, regions: await bot.regionList() });
  }

  if (path === "/yonetim/sontalepler" && method === "GET") {
    const rows = await bot.db.all<{ id: number; owner: number; name: string; created_at: number | null; n: number }>(
      `SELECT b.id, b.owner, a.name, b.created_at, count(p.id) AS n FROM batches b
       JOIN accounts a ON a.id=b.owner LEFT JOIN packages p ON p.batch=b.id
       GROUP BY b.id ORDER BY b.id DESC LIMIT 30`);
    return json({ batches: rows });
  }

  if (path === "/yonetim/temizle" && method === "POST") {
    const body = await readBody(request);
    if (String(body.confirm || "") !== "TEMIZLE") return fail("Onay metni hatalı.", 422, "invalid");
    await bot.db.batch([
      bot.db.d1.prepare("DELETE FROM pending_distance"),
      bot.db.d1.prepare("DELETE FROM reservations"),
      bot.db.d1.prepare("DELETE FROM pool_select"),
      bot.db.d1.prepare("DELETE FROM claim_offers"),
      bot.db.d1.prepare("DELETE FROM transfer_offers"),
      bot.db.d1.prepare("DELETE FROM transfer_scope"),
      bot.db.d1.prepare("DELETE FROM transfer_log"),
      bot.db.d1.prepare("DELETE FROM auto_offers"),
      bot.db.d1.prepare("DELETE FROM cancel_flow"),
      bot.db.d1.prepare("DELETE FROM packages"),
      bot.db.d1.prepare("DELETE FROM batches"),
      bot.db.d1.prepare("DELETE FROM drafts"),
    ]);
    return json({ ok: true });
  }


  // ---------- kullanıcı oluşturma (yalnız yönetici) ----------
  if (path === "/yonetim/kullanici" && method === "POST") {
    const body = await readBody(request);
    const role = body.role === "restoran" ? "restoran" : body.role === "kurye" ? "kurye" : "";
    if (!role) return fail("Rol seçilmedi (kurye/restoran).", 422, "invalid");
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) {
      return fail(role === "restoran" ? "Restoran adı geçersiz." : "Ad 2–80 karakter olmalı.", 422, "invalid");
    }
    const phone = String(body.phone || "").trim().replace(/[ ()\-]/g, "");
    if (!validPhone(phone)) return fail("Telefon numarası geçersiz.", 422, "invalid");
    const pin = String(body.pin || "1234");
    if (!validPin(pin)) return fail("PIN 4 haneli olmalı.", 422, "invalid");
    const contact = String(body.contact_name || "").trim();
    if (role === "restoran" && (contact.length < 2 || contact.length > 80)) return fail("Yetkili adı geçersiz.", 422, "invalid");

    const son10 = phone.replace(/\D/g, "").slice(-10);
    const hepsi = await bot.db.all<Account>("SELECT id, phone FROM accounts WHERE deleted=0");
    const cakisan = hepsi.find((a) => String(a.phone || "").replace(/\D/g, "").slice(-10) === son10);
    if (cakisan) return fail("Bu telefonla kayıtlı bir hesap var.", 409, "conflict");

    const floor = await bot.db.first<{ value: number }>("SELECT value FROM settings WHERE key='accounts_id_floor'");
    const max = await bot.db.first<{ n: number }>("SELECT coalesce(max(id),0) AS n FROM accounts WHERE id < 1000000");
    const id = Math.max(max?.n ?? 0, floor?.value ?? 2000) + 1;
    const created = bot.nowF();
    await bot.db.run("INSERT INTO settings(key,value) VALUES ('accounts_id_floor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", id);

    const hash = await makePinHash(pin);
    // Kredi sistemi: restoran için ödeme biçimi + negatif limit
    const modHam = String(body.odeme_bicimi || "anlik");
    const odemeBicimi = modHam === "kredi" ? "kredi" : "anlik";
    const limit = Math.round(Number(body.kredi_limiti || 0));
    // Konum: serbest metin (Google Maps linki veya "lat,lng") ya da ayrı lat/lng
    const konum = parseKonum(String(body.location ?? ""));
    const lat = body.latitude == null || body.latitude === "" ? konum.lat : Number(body.latitude);
    const lng = body.longitude == null || body.longitude === "" ? konum.lng : Number(body.longitude);
    const mapUrl = konum.url;
    if ((lat != null && !Number.isFinite(lat)) || (lng != null && !Number.isFinite(lng))) {
      return fail("Konum koordinatları geçersiz.", 422, "invalid");
    }
    await bot.db.run(`INSERT INTO accounts(id,role,name,phone,contact_name,latitude,longitude,map_url,
        pin_hash,pin_enc,pin_must_change,active,deleted,odeme_bicimi,kredi_limiti,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,1,1,0,?,?,?)`,
      id, role, name, phone, contact ? contact : null, lat, lng, mapUrl, hash, await pinSakla(bot.env, pin),
      role === "restoran" ? odemeBicimi : "anlik", role === "restoran" ? limit : 0, created);
    await logYaz(bot, id, "olustur",
      role === "restoran"
        ? "Restoran oluşturuldu · " + (odemeBicimi === "kredi" ? "Bakiyeli" : "Anlık") + (limit ? " · limit " + limit + " TL" : "")
        : "Kurye oluşturuldu", user.id);

    // Telegram artık OPSİYONEL kanal: birincil yol panel + APK/PWA.
    const PANEL = "https://panel.packonexpress.com";
    const uygulamaUrl = `${PANEL}/kurye`;
    const kurulumUrl = `${PANEL}/indir`;
    const tgKapali = String(bot.env.TELEGRAM_KAPALI || "") === "1";
    const username = "";                       // F4: Telegram söküldü
    const chatUrl = uygulamaUrl;
    const loginUrl = uygulamaUrl;

    const menuler = role === "restoran"
      ? [
          "1) Sipariş Ekle",
          "   Tekli veya çoklu sipariş oluşturabilirsiniz; eklenen siparişler havuza düşer.",
          "   İsterseniz kendi kuryenize QR veya PIN kodu ile doğrudan gönderim yapabilirsiniz.",
          "",
          "2) Paketlerim",
          "   Aktif paket havuzunuzdur. Canlı saha ve geçmiş siparişlerinizi görebilir;",
          "   zaman ve bölgeye göre filtreleyip gruplandırabilirsiniz.",
          "",
          "3) Rapor",
          "   Gelişmiş raporlarla geçmiş paketlerinizi listeleyebilirsiniz.",
          "   Hakediş ödemesi yapılan/yapılmayan siparişleri kuryeye ve zamana göre gruplayın;",
          "   bölge grafiği, toplam km, paket/km ve ödeme analizi tek ekranda.",
          "",
          "4) Menü",
          "   › Sistem → Fiyatlandırma: km aralığı / TL kademeleri.",
          "   › Sistem → Kurallar: teslimat süreleri, iptal durumları, ambalaj/cihaz kuralları.",
          "   › Sistem → Bölgeler: hizmet verdiğimiz bölgelerin listesi.",
          "   › Profil: ad soyad ve PIN kodunuzu düzenleyin.",
          "   › Destek: sistem yöneticilerine ulaşabileceğiniz telefonlar.",
          "   › Yenile: sistemi günceller.",
        ]
      : [
          "1) Havuz",
          "   Restoranlar tarafından havuza eklenen paketlerin listesi. Bölge, restoran ve",
          "   süreye göre gruplanır; paketi tek dokunuşla alırsınız (kapasiteniz kadar).",
          "",
          "2) Açık Paketler",
          "   Üzerinize aldığınız paketler. Karta dokunarak:",
          "   › Mesafe (km): paket teslimat noktasına ait km bilgisi.",
          "   › Sipariş notu: siparişe özel kurye notu.",
          "   › Restoran konumu: tek tıkla restoran konumuna ulaşın (haritada açılır).",
          "   › Restoranı ara: restoran yetkilisini doğrudan arayın.",
          "   › Aktar: paketi havuza veya boşta olan başka bir kuryeye aktarın.",
          "   › Paketi iptal et: paketi açıklama girerek iptal edin.",
          "",
          "3) Geçmiş",
          "   Teslim ettiğiniz paketlerin geçmişi. Tarihe göre filtreleyin, bölge ve restorana",
          "   göre gruplayın; ödemesi alınan ve alınmayan hakedişleri tek pencereden görün.",
          "",
          "4) Menü",
          "   › Durum: Online · Meşgul (mola/arıza/kaza) · Offline.",
          "     Üzerinizde paket varken meşgul/offline seçilemez.",
          "   › Sistem: fiyatlandırma, kurallar, bölgeler.",
          "   › Profil: ad soyad, telefon ve PIN.",
          "   › Destek: sistem yöneticilerine ulaşın.",
          "   › Yenile: sistemi günceller.",
        ];

    const baslik = role === "restoran" ? `🍽️ ${name} — Kurye Paket kurulumu` : `🛵 ${name} — Kurye Paket kurulumu`;
    const mesaj = [
      baslik,
      "",
      "1) Uygulamayı kurun",
      `• Android (APK): ${kurulumUrl}`,
      `• iPhone: Safari → ${uygulamaUrl} → Paylaş → “Ana Ekrana Ekle”`,
      "",
      "2) Uygulamayı açın",
      `• ${uygulamaUrl}`,
      // F4: Telegram satırı kaldırıldı (yalnız PWA/APK)
      "",
      "3) Giriş yapın",
      `• Telefon: ${phone}`,
      `• PIN: ${pin}`,
      "• PIN'i ilk girişte değiştirmeniz istenir. Sonra: Menü → Profil → PIN",
      "",
      "📋 MENÜ",
      ...menuler,
      "",
      "Sorularınız için: Menü → Destek (yönetici telefonları)",
    ].join("\n");

    return json({
      ok: true, id, role, name, phone,
      pin, pin_must_change: true,
      login_url: loginUrl,
      chat_url: chatUrl,
      install: { android: kurulumUrl, iphone: uygulamaUrl, telegram_kapali: tgKapali },
      mesaj,
    });
  }

  if (path === "/yonetim/davet" && method === "POST") {
    return fail("Davet akışı kaldırıldı. Kullanıcıyı /api/yonetim/kullanici ile oluşturun.", 410, "gone");
  }

  if (path === "/yonetim/iptaller" && method === "GET") {
    const items = await bot.packages("p.cancelled_at IS NOT NULL");
    const states = await statesFor(bot, items);
    return json({ items: items.map((p, i) => pkgDto(p, states[i], true)) });
  }


  // Canlı Saha: bugünün tüm siparişleri (tek çağrı) + sayaçlar
  if (path === "/yonetim/siparisler" && method === "GET") {
    const dateParam = url.searchParams.get("date") || "";
    const fromParam = Number(url.searchParams.get("from") || 0);
    const toParam = Number(url.searchParams.get("to") || 0);
    let start: number;
    let end: number;
    if (fromParam > 0) {
      start = fromParam;
      end = toParam > 0 ? toParam : start + 86400;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      start = Math.floor(Date.parse(dateParam + "T00:00:00+03:00") / 1000);
      end = start + 86400;
    } else {
      const n = bot.now();
      start = Math.floor((n + 3 * 3600) / 86400) * 86400 - 3 * 3600;
      end = start + 86400;
    }
    const rows = await bot.packages("b.created_at>=? AND b.created_at<?", [start, end]);
    const states = await statesFor(bot, rows);
    const aktifRest = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM accounts WHERE role='restoran' AND active=1 AND deleted=0");
    const aktifKurye = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM accounts WHERE role='kurye' AND active=1 AND deleted=0 AND online=1");
    const items = rows.map((p, i) => ({
      ...pkgDto(p, states[i]),
      minutes: p.created_at ? Math.max(0, Math.floor((bot.now() - p.created_at) / 60)) : null,
      late: !p.delivered_at && !p.cancelled_at && !!p.created_at && bot.now() - p.created_at >= 600,
    }));
    return json({
      date: new Date(start * 1000 + 3 * 3600 * 1000).toISOString().slice(0, 10),
      kpi: {
        restaurants: aktifRest?.n ?? 0,
        couriers: aktifKurye?.n ?? 0,
        packages: items.length,
        cancelled: items.filter((p) => !!p.cancelled_at).length,
      },
      items,
    });
  }

  // Paket notu güncelle (yönetici): alan = yonetici | kurye | restoran
  if (path === "/yonetim/paket-not" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id || 0);
    const alan = String(body.alan || "yonetici");
    const not_ = String(body.note ?? "").trim().slice(0, 500);
    if (!id) return fail("Paket seçilmedi.", 422, "invalid");
    const kolon = alan === "kurye" ? "courier_note" : alan === "restoran" ? "note" : "admin_note";
    const n = await bot.db.run(`UPDATE packages SET ${kolon}=? WHERE id=?`, not_ || null, id);
    return n ? json({ ok: true, alan, note: not_ || null }) : fail("Paket bulunamadı.", 404, "not_found");
  }

  // Yönetici sipariş iptali (gerekçe zorunlu)
  if (path === "/yonetim/siparis-iptal" && method === "POST") {
    const body = await readBody(request);
    const id = Number(body.id || 0);
    const reason = String(body.reason || "").trim();
    if (!id) return fail("Paket seçilmedi.", 422, "invalid");
    if (!CANCEL_REASONS.includes(reason)) return fail("Geçersiz iptal gerekçesi.", 422, "invalid");
    const pk = await bot.db.first<{ id: number; courier: number | null }>("SELECT id,courier FROM packages WHERE id=? AND cancelled_at IS NULL AND delivered_at IS NULL", id);
    if (!pk) return fail("Paket açık değil.", 409, "conflict");
    const { cancelPackageAdmin } = await import("./apiadmin-iptal");
    const r = await cancelPackageAdmin(bot, id, reason, user.id);
    return r.ok ? json({ ok: true, fee: r.fee }) : fail(r.error || "İptal edilemedi.", 409, "conflict");
  }

  if (path === "/yonetim/siparis" && method === "GET") {
    const id = Number(url.searchParams.get("id") || 0);
    if (!id) return fail("id gerekli", 400);
    const rows = await bot.packages("p.id=?", [id]);
    if (!rows.length) return fail("Sipariş bulunamadı", 404);
    const states = await statesFor(bot, rows);
    return json({ item: pkgDto(rows[0], states[0], true) });
  }

  // Paket düzeyi rapor (Analiz sekmesi): dönem + ödeme durumu
  if (path === "/yonetim/paket-rapor" && method === "GET") {
    const aralik = raporAraligi(bot.now(), url.searchParams.get("range") || "today",
      url.searchParams.get("from") || "", url.searchParams.get("to") || "", "");
    const { start, end } = aralik;
    const odeme = String(url.searchParams.get("odeme") || "all");
    const taraf = String(url.searchParams.get("taraf") || "all");
    const durum = String(url.searchParams.get("durum") || "all");
    const tip = String(url.searchParams.get("tip") || "all");   // kredi (sisteme) | anlik (kuryeye)
    // Paket durumu (tarih alanlarından türetilir)
    const DURUM_SQL = `CASE
        WHEN p.cancelled_at IS NOT NULL THEN 'iptal'
        WHEN p.delivered_at IS NOT NULL THEN 'teslim'
        WHEN p.picked_up_at IS NOT NULL THEN 'yolda'
        WHEN p.accepted_at IS NOT NULL THEN 'kabul'
        WHEN p.incoming=1 THEN 'aktarim'
        ELSE 'havuz' END`;
    let ek = "";
    if (odeme === "odenen") ek += " AND p.payment_received=1";
    else if (odeme === "odenmeyen") ek += " AND (p.payment_received IS NULL OR p.payment_received=0)";
    // Ödeme yönü: restoran kuryeye borçlu (elden) · kurye sistemden alacaklı (kredi hakedişi)
    if (tip === "kredi") ek += " AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik')='kredi'";
    else if (tip === "anlik") ek += " AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik')<>'kredi'";
    if (durum !== "all") {
      const izin = ["havuz", "kabul", "yolda", "teslim", "iptal", "aktarim"];
      if (izin.includes(durum)) ek += ` AND ${DURUM_SQL}='${durum}'`;
    }
    if (taraf === "restoran_borc") {            // R → Kurye (elden, ödenmemiş)
      ek += " AND coalesce(p.odeme_bicimi,'anlik')<>'kredi' AND (p.payment_received IS NULL OR p.payment_received=0)";
    } else if (taraf === "restoran_sistem") {   // R → Sistem (kredili paketler)
      ek += " AND coalesce(p.odeme_bicimi,'anlik')='kredi'";
    } else if (taraf === "kurye_alacak" || taraf === "sistem_kurye") {   // S → Kurye (sistemden alacak)
      ek += ` AND coalesce(p.odeme_bicimi,'kredi')='kredi' AND p.courier IN (
        SELECT hesap FROM cari_hareket WHERE taraf='kurye' GROUP BY hesap HAVING sum(tutar) > 0)`;
    }
    const rows = await bot.db.all<any>(
      `SELECT p.id, p.number, p.delivered_at, p.cancelled_at, p.accepted_at, p.picked_up_at,
              p.distance_km, p.courier_fee, p.payment_received, b.created_at AS batch_at,
              coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik') AS mod,
              ${DURUM_SQL} AS durum,
              r.name AS restoran, a.name AS kurye, p.courier
         FROM packages p JOIN batches b ON b.id=p.batch
         JOIN accounts r ON r.id=b.owner LEFT JOIN accounts a ON a.id=p.courier
        WHERE ((p.delivered_at>=? AND p.delivered_at<?)
           OR (p.cancelled_at>=? AND p.cancelled_at<?)
           OR (p.delivered_at IS NULL AND p.cancelled_at IS NULL))${ek}
        ORDER BY coalesce(p.delivered_at, p.cancelled_at, p.accepted_at, b.created_at) DESC, p.id DESC LIMIT 2000`,
      start, end, start, end);
    const bakiyeler = await bot.db.all<{ hesap: number; n: number }>(
      "SELECT hesap, coalesce(sum(tutar),0) AS n FROM cari_hareket WHERE taraf='restoran' GROUP BY hesap");
    const bakiyeHarita = new Map(bakiyeler.map((b) => [b.hesap, Number(b.n || 0)]));
    // Kurye hakediş ödeme durumu (kredi paketleri, FIFO) — satırlarda göstermek için
    const kuryeIdler = Array.from(new Set(rows.map((x) => Number(x.courier || 0)).filter((x) => x > 0)));
    const hakedisHarita = await kuryeHakedisDurumToplu(bot, kuryeIdler);
    const restIdler = await bot.db.all<{ id: number; name: string }>(
      "SELECT id, name FROM accounts WHERE role='restoran'");
    const restId = new Map(restIdler.map((r) => [r.name, r.id]));
    const paketler = rows.map((x) => ({
      id: x.id, no: x.number, courier: Number(x.courier || 0),
      tarih: x.delivered_at || x.cancelled_at || x.picked_up_at || x.accepted_at || x.batch_at || null,
      durum: String(x.durum || "havuz"),
      restoran: x.restoran || "—", kurye: x.kurye || "—",
      mod: String(x.mod || "anlik"),
      bakiye: String(x.mod || "anlik") === "kredi" ? (bakiyeHarita.get(restId.get(x.restoran) || 0) ?? 0) : null,
      km: Math.round(Number(x.distance_km || 0) * 10) / 10, hakedis: Number(x.courier_fee || 0),
      odendi: Number(x.payment_received || 0) === 1,
    }));
    // Ödeme durumları: restoran (A/B) ve kurye hakedişi (C)
    for (const x of paketler) {
      const kredi = x.mod === "kredi";
      (x as any).restoran_odendi = kredi ? x.tarih != null : !!x.odendi;
      if (kredi) {
        const h = hakedisHarita.get(x.courier);
        const fee = x.hakedis;
        if (!h || fee <= 0) (x as any).kurye_odendi = null;
        else if (h.kapali.has(x.id)) (x as any).kurye_odendi = true;
        else if (h.kismi.has(x.id)) (x as any).kurye_odendi = false;
        else (x as any).kurye_odendi = h.odenen >= h.toplam ? true : false;
      } else {
        (x as any).kurye_odendi = null;   // elden: restoran öder, sistem borcu yok
      }
    }
    const odendiAdet = paketler.filter((x) => x.odendi).length;
    const durumSay = paketler.reduce<Record<string, number>>((a, x) => {
      a[x.durum] = (a[x.durum] || 0) + 1; return a;
    }, {});
    const ozet = {
      durum: durumSay,
      paket: paketler.length,
      km: Math.round(paketler.reduce((a, x) => a + x.km, 0) * 10) / 10,
      hakedis: paketler.reduce((a, x) => a + x.hakedis, 0),
      odenmeyen: paketler.filter((x) => !x.odendi).reduce((a, x) => a + x.hakedis, 0),
      odendi_adet: odendiAdet, odenmedi_adet: paketler.length - odendiAdet,
    };
    return json({ aralik: { from: aralik.from, to: aralik.to, gun: aralik.gun, range: aralik.range }, ozet, paketler });
  }

  if (path === "/yonetim/rapor" && method === "GET") {
    // Aralık: range=today|week|month|all|custom · custom için from/to (YYYY-MM-DD, TR günü)
    const aralik = raporAraligi(bot.now(), url.searchParams.get("range") || "",
      url.searchParams.get("from") || "", url.searchParams.get("to") || "", url.searchParams.get("date") || "");
    const { start, end } = aralik;

    const activeRest = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM accounts WHERE role='restoran' AND active=1 AND deleted=0");
    const working = await bot.db.first<{ n: number }>(
      "SELECT count(DISTINCT courier) AS n FROM packages WHERE courier IS NOT NULL AND accepted_at>=? AND accepted_at<?", start, end);
    const pkgs = await bot.db.first<{ n: number }>(
      "SELECT count(*) AS n FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=? AND b.created_at<?", start, end);

    const ozet = await bot.db.first<any>(
      `SELECT
         (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=? AND b.created_at<?) AS paket,
         (SELECT count(*) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS teslim,
         (SELECT count(*) FROM packages WHERE cancelled_at>=? AND cancelled_at<?) AS iptal,
         (SELECT coalesce(sum(distance_km),0) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS km,
         (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS hakedis_tl,
         (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<? AND payment_received=1) AS odenen_tl,
         (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<?
            AND (payment_received IS NULL OR payment_received=0)) AS odenmeyen_tl`,
      start, end, start, end, start, end, start, end, start, end, start, end, start, end);

    // Ödeme durumu TÜM ZAMANLAR (Ödemeler sayfasıyla aynı kaynak) + son teslim tarihi
    // Ödeme durumu: (B) restoranın kuryeye elden borcu + (C) sistemin kuryeye hakediş borcu
    const eldenBekleyen = await bot.db.first<any>(
      `SELECT coalesce(sum(courier_fee),0) AS tutar, count(*) AS adet
         FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
         WHERE (p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0) > 0))
           AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik') <> 'kredi'
           AND (p.payment_received IS NULL OR p.payment_received=0)`);
    const krediToplam = await bot.db.all<any>(
      `SELECT p.courier AS k, coalesce(sum(p.courier_fee),0) AS tutar
         FROM packages p WHERE p.courier IS NOT NULL AND p.odeme_bicimi='kredi'
           AND coalesce(p.courier_fee,0)>0 AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
         GROUP BY p.courier`);
    const kuryeOdemeleri = await bot.db.all<any>(
      `SELECT hesap AS k, coalesce(sum(-tutar),0) AS odenen FROM cari_hareket
        WHERE taraf='kurye' AND tur='odeme' GROUP BY hesap`);
    const odenenHarita = new Map(kuryeOdemeleri.map((x) => [Number(x.k), Number(x.odenen || 0)]));
    let krediKalan = 0, hakedisToplam = 0;
    for (const r of krediToplam) {
      const toplam = Number(r.tutar || 0);
      const odenen = odenenHarita.get(Number(r.k)) || 0;
      hakedisToplam += toplam;
      krediKalan += Math.max(0, toplam - odenen);
    }
    const eldenTutar = Number(eldenBekleyen?.tutar ?? 0);
    const sonTeslim = await bot.db.first<any>(
      "SELECT max(delivered_at) AS son FROM packages WHERE delivered_at IS NOT NULL");
    const odemeDurum = {
      odenen: hakedisToplam - krediKalan,
      odenmeyen: krediKalan + eldenTutar,
      odenmeyen_adet: Number(eldenBekleyen?.adet ?? 0),
      son: sonTeslim?.son ?? null,
      kuryeye_odenecek: krediKalan + eldenTutar,
      elden_bekleyen: eldenTutar,
      sistem_kalan: krediKalan,
    };

    const bolgeler = await bot.db.all<any>(
      `SELECT coalesce(nullif(p.region,''),'—') AS bolge, count(*) AS adet,
              coalesce(sum(p.courier_fee),0) AS tl, coalesce(sum(p.distance_km),0) AS km
       FROM packages p JOIN batches b ON b.id=p.batch
       WHERE p.delivered_at>=? AND p.delivered_at<? GROUP BY bolge ORDER BY adet DESC`, start, end);

    const couriers = await bot.db.all<any>(
      `SELECT c.id, c.name,
         (SELECT min(p.accepted_at) FROM packages p WHERE p.courier=c.id AND p.accepted_at>=? AND p.accepted_at<?) AS giris,
         (SELECT max(coalesce(p.delivered_at,p.cancelled_at)) FROM packages p WHERE p.courier=c.id AND p.accepted_at>=? AND p.accepted_at<?) AS cikis,
         (SELECT count(*) FROM packages p WHERE p.courier=c.id AND p.delivered_at>=? AND p.delivered_at<?) AS delivered,
         (SELECT count(*) FROM packages p WHERE p.courier=c.id AND p.accepted_at>=? AND p.accepted_at<?) AS accepted,
         (SELECT coalesce(sum(p.distance_km),0) FROM packages p WHERE p.courier=c.id AND p.delivered_at>=? AND p.delivered_at<?) AS km,
         (SELECT coalesce(sum(p.courier_fee),0) FROM packages p WHERE p.courier=c.id AND p.delivered_at>=? AND p.delivered_at<?) AS tl
       FROM accounts c WHERE c.role='kurye' AND c.deleted=0 ORDER BY delivered DESC, c.name`,
      start, end, start, end, start, end, start, end, start, end, start, end);

    const kapasite = await bot.activeLimit();
    const kuryeList = await bot.db.all<any>(
      `SELECT a.id, a.name, a.online, a.busy, a.busy_reason,
         (SELECT count(*) FROM packages p WHERE p.courier=a.id AND p.delivered_at>=? AND p.delivered_at<?) AS bugun_teslim,
         (SELECT coalesce(sum(p.distance_km),0) FROM packages p WHERE p.courier=a.id AND p.delivered_at>=? AND p.delivered_at<?) AS bugun_km,
         (SELECT count(*) FROM packages p WHERE p.courier=a.id AND p.delivered_at IS NULL AND p.cancelled_at IS NULL) AS aktif
       FROM accounts a WHERE a.role='kurye' AND a.deleted=0 AND a.active=1
       ORDER BY bugun_teslim DESC, a.name LIMIT 12`, start, end, start, end);

    const restList = await bot.db.all<any>(
      `SELECT a.id, a.name,
         (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch WHERE b.owner=a.id AND b.created_at>=? AND b.created_at<?) AS bugun,
         (SELECT coalesce(avg(p.delivered_at - coalesce(p.accepted_at, p.delivered_at)),0)
            FROM packages p JOIN batches b ON b.id=p.batch WHERE b.owner=a.id AND p.delivered_at>=? AND p.delivered_at<?) AS ort,
         (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch
            WHERE b.owner=a.id AND p.delivered_at IS NULL AND p.cancelled_at IS NULL) AS aktif
       FROM accounts a WHERE a.role='restoran' AND a.deleted=0 AND a.active=1
       ORDER BY bugun DESC, a.name LIMIT 12`, start, end, start, end);

    const restaurants = await bot.db.all<any>(
      `SELECT a.id, a.name,
         (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch WHERE b.owner=a.id AND b.created_at>=? AND b.created_at<?) AS created,
         (SELECT coalesce(sum(p.courier_fee),0) FROM packages p JOIN batches b ON b.id=p.batch
            WHERE b.owner=a.id AND p.delivered_at>=? AND p.delivered_at<?) AS fee
       FROM accounts a WHERE a.role='restoran' AND a.deleted=0 ORDER BY created DESC, a.name`, start, end, start, end);

    return json({
      date: new Date(start * 1000 + 3 * 3600 * 1000).toISOString().slice(0, 10),
      aralik: { from: aralik.from, to: aralik.to, gun: aralik.gun, range: aralik.range },
      genel: { active_restaurants: activeRest?.n ?? 0, working_couriers: working?.n ?? 0, packages: pkgs?.n ?? 0 },
      ozet: {
        paket: Number(ozet?.paket ?? 0), teslim: Number(ozet?.teslim ?? 0), iptal: Number(ozet?.iptal ?? 0),
        km: Math.round(Number(ozet?.km ?? 0)), hakedis_tl: Math.round(Number(ozet?.hakedis_tl ?? 0)),
        odenen_tl: Math.round(Number(ozet?.odenen_tl ?? 0)), odenmeyen_tl: Math.round(Number(ozet?.odenmeyen_tl ?? 0)),
      },
      odeme: {
        odenen_tl: Math.round(Number(odemeDurum?.odenen ?? 0)),
        odenmeyen_tl: Math.round(Number(odemeDurum?.odenmeyen ?? 0)),
        odenmeyen_adet: Number(odemeDurum?.odenmeyen_adet ?? 0),
        kuryeye_odenecek: Math.round(Number(odemeDurum?.kuryeye_odenecek ?? 0)),
        elden_bekleyen: Math.round(Number(odemeDurum?.elden_bekleyen ?? 0)),
        sistem_kalan: Math.round(Number(odemeDurum?.sistem_kalan ?? 0)),
        son_teslim: odemeDurum?.son ? Number(odemeDurum.son) : null,
      },
      kapasite,
      kurye_list: kuryeList.map((k) => ({
        id: k.id, name: k.name, online: !!k.online, busy: !!k.busy, busy_reason: k.busy_reason || null,
        teslim: Number(k.bugun_teslim || 0), km: Math.round(Number(k.bugun_km || 0)), aktif: Number(k.aktif || 0),
      })),
      restoran_list: restList.map((r) => ({
        id: r.id, name: r.name, paket: Number(r.bugun || 0),
        ort_dk: Math.round(Number(r.ort || 0) / 60), aktif: Number(r.aktif || 0),
      })),
      bolgeler: bolgeler.map((b) => ({ bolge: b.bolge, adet: b.adet, tl: Math.round(b.tl || 0), km: Math.round(b.km || 0) })),
      couriers: couriers.map((c) => ({
        name: c.name, giris: c.giris || null, cikis: c.cikis || null,
        delivered: c.delivered || 0, accepted: c.accepted || 0,
        km: Math.round(c.km || 0), fee_tl: Math.round(c.tl || 0),
      })),
      restaurants: restaurants.map((r) => ({ name: r.name, packages: r.created || 0, fee_tl: r.fee || 0 })),
    });
  }

  return null;
}

/** Gün sonu özeti (manuel) — tarih verilmezse bugün (TR). */
async function gunSonuVerisi(bot: Bot, dateParam: string) {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
    ? Math.floor(Date.parse(dateParam + "T00:00:00+03:00") / 1000)
    : Math.floor((bot.now() + 3 * 3600) / 86400) * 86400 - 3 * 3600;
  const end = start + 86400;

  const ozet = await bot.db.first<any>(
    `SELECT
       (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch WHERE b.created_at>=? AND b.created_at<?) AS paket,
       (SELECT count(*) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS teslim,
       (SELECT count(*) FROM packages WHERE cancelled_at>=? AND cancelled_at<?) AS iptal,
       (SELECT coalesce(sum(distance_km),0) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS km,
       (SELECT coalesce(avg(delivered_at - coalesce(accepted_at, delivered_at)),0)
          FROM packages WHERE delivered_at>=? AND delivered_at<?) AS sure_sn,
       (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<?) AS hakedis_tl,
       (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<?
          AND payment_received=1) AS odenen_tl,
       (SELECT coalesce(sum(courier_fee),0) FROM packages WHERE delivered_at>=? AND delivered_at<?
          AND (payment_received IS NULL OR payment_received=0)) AS odenmeyen_tl`,
    start, end, start, end, start, end, start, end, start, end, start, end, start, end, start, end);

  const kuryeler = await bot.db.all<any>(
    `SELECT c.id, c.name,
            count(p.id) AS paket,
            coalesce(sum(p.distance_km),0) AS km,
            coalesce(sum(p.courier_fee),0) AS tl,
            sum(CASE WHEN p.payment_received=1 THEN 1 ELSE 0 END) AS odenen_adet,
            coalesce(sum(CASE WHEN p.payment_received=1 THEN p.courier_fee ELSE 0 END),0) AS odenen_tl,
            coalesce(sum(CASE WHEN p.payment_received IS NULL OR p.payment_received=0 THEN p.courier_fee ELSE 0 END),0) AS odenmeyen_tl
     FROM accounts c JOIN packages p ON p.courier=c.id
     WHERE c.role='kurye' AND p.delivered_at>=? AND p.delivered_at<? AND p.cancelled_at IS NULL
     GROUP BY c.id ORDER BY paket DESC, c.name`, start, end);

  const bolgeler = await bot.db.all<any>(
    `SELECT coalesce(region,'Belirtilmedi') AS ad, count(*) AS adet
     FROM packages WHERE delivered_at>=? AND delivered_at<? AND cancelled_at IS NULL
     GROUP BY region ORDER BY adet DESC`, start, end);

  // Vardiya "gelmedi" (no-show) — o güne ait slotlarda işaretlenenler
  const trGun = (t: number) => Math.floor((t + 3 * 3600) / 86400);
  const gunIdx = trGun(start);
  const haftaAna = (g: number) => {
    const d = new Date(g * 86400 * 1000);
    return new Date((g - ((d.getUTCDay() + 6) % 7)) * 86400 * 1000).toISOString().slice(0, 10);
  };
  const wsGun = haftaAna(gunIdx);
  const gunNo = ((new Date(gunIdx * 86400 * 1000).getUTCDay() + 6) % 7);
  const gelmediSatir = await bot.db.all<{ courier: number; n: number }>(
    `SELECT p.courier, count(*) AS n FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
     WHERE p.gelmedi=1 AND s.week_start=? AND s.day=? GROUP BY p.courier`, wsGun, gunNo);
  const gelmediHarita = new Map<number, number>(gelmediSatir.map((g) => [Number(g.courier), Number(g.n)]));
  const gelmediToplam = gelmediSatir.reduce((t, g) => t + Number(g.n), 0);

  return {
    date: new Date(start * 1000 + 3 * 3600 * 1000).toISOString().slice(0, 10),
    ozet: {
      paket: Number(ozet?.paket ?? 0), teslim: Number(ozet?.teslim ?? 0), iptal: Number(ozet?.iptal ?? 0),
      km: Math.round(Number(ozet?.km ?? 0) * 10) / 10,
      sure_sn: Math.round(Number(ozet?.sure_sn ?? 0)),
      hakedis_tl: Math.round(Number(ozet?.hakedis_tl ?? 0)),
      odenen_tl: Math.round(Number(ozet?.odenen_tl ?? 0)),
      odenmeyen_tl: Math.round(Number(ozet?.odenmeyen_tl ?? 0)),
      gelmedi: gelmediToplam,
    },
    kuryeler: kuryeler.map((k) => ({
      id: k.id, name: k.name, paket: Number(k.paket || 0),
      km: Math.round(Number(k.km || 0) * 10) / 10, tl: Math.round(Number(k.tl || 0)),
      odenen_adet: Number(k.odenen_adet || 0), odenen_tl: Math.round(Number(k.odenen_tl || 0)),
      odenmeyen_tl: Math.round(Number(k.odenmeyen_tl || 0)),
      gelmedi: gelmediHarita.get(Number(k.id)) || 0,
    })),
    bolgeler: bolgeler.map((b) => ({ ad: b.ad, adet: Number(b.adet || 0) })),
  };
}

/** Rapor aralığı — TR gün sınırları (03:00 UTC = 00:00 TR). */
function raporAraligi(now: number, range: string, from: string, to: string, date: string) {
  const trGun = (t: number) => Math.floor((t + 3 * 3600) / 86400) * 86400 - 3 * 3600;
  const gunIso = (t: number) => new Date((t + 3 * 3600) * 1000).toISOString().slice(0, 10);
  const isoGun = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Math.floor(Date.parse(s + "T00:00:00+03:00") / 1000) : 0);

  let mod = range || (date ? "custom" : "today");
  let start = trGun(now);
  let end = start + 86400;

  if (mod === "custom" && date) { start = isoGun(date); end = start + 86400; }
  else if (mod === "custom" && from) {
    start = isoGun(from);
    end = (to ? isoGun(to) : isoGun(from)) + 86400;
  } else if (mod === "week") {
    const gun = Math.floor((now + 3 * 3600) / 86400);
    const haftaGunu = (gun + 4) % 7;              // 0 = Pazartesi
    start = (gun - haftaGunu) * 86400 - 3 * 3600;
    end = start + 7 * 86400;
  } else if (mod === "month") {
    const d = new Date((now + 3 * 3600) * 1000);
    start = Math.floor(Date.parse(d.toISOString().slice(0, 7) + "-01T00:00:00+03:00") / 1000);
    end = Math.floor(Date.parse(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString()) / 1000) + 3 * 3600;
  } else if (mod === "all") {
    start = 0; end = trGun(now) + 86400;
  } else {
    mod = "today";
  }
  if (end <= start) end = start + 86400;
  const gun = Math.max(1, Math.round((end - start) / 86400));
  return { start, end, gun, range: mod, from: gunIso(start), to: gunIso(end - 1) };
}

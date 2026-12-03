/* ==========================================================================
   vardiyabekleme.ts — Vardiya bekleme listesi (FIFO)
   Dolu saat için "yer açılınca haber ver": yer açılınca sıradaki kuryeye
   bildirim gider (10-30 dk geçerli), İLK GELEN ALIR (otomatik atama yok).
   ========================================================================== */
import type { Bot } from "./core";
import { dk, geceKaydir, gunEpoch, isoGun, saatlerOku, tarihYaz } from "./vardiya";
import { gridOku } from "./vardiyaatama";
import { bildir } from "./bildirim";

export type Bekleme = { slot: number; courier: number; at: number; state: string };

/** Bildirim geçerlilik süresi (dk) — süre dolunca sıradaki kuryeye geçilir. */
export const BILDIRIM_DK = 30;

export async function bekle(bot: Bot, slotId: number, courier: number, now: number) {
  const slot = await bot.db.first<{ kapasite: number; yayin: number }>(
    "SELECT kapasite, yayin FROM shift_slots WHERE id=?", slotId);
  if (!slot) return { ok: false, code: "yok", mesaj: "Slot bulunamadı." };
  if (!Number(slot.yayin)) return { ok: false, code: "yayin_yok", mesaj: "Hafta henüz yayınlanmadı." };
  const sahip = await bot.db.first<{ x: number }>(
    "SELECT 1 AS x FROM shift_picks WHERE slot=? AND courier=? AND state='aktif'", slotId, courier);
  if (sahip) return { ok: false, code: "zaten", mesaj: "Bu saat sizin vardiyanız." };
  const dolu = await bot.db.first<{ n: number }>(
    `SELECT (SELECT count(*) FROM shift_picks WHERE slot=? AND state='aktif')
          + (SELECT count(*) FROM shift_holds WHERE slot=? AND state='aktif' AND expires>?) AS n`,
    slotId, slotId, now);
  if (Number(dolu?.n || 0) < Number(slot.kapasite)) {
    return { ok: false, code: "bos", mesaj: "Bu saatte yer var — doğrudan seçebilirsiniz." };
  }
  const zaten = await bot.db.first<{ x: number }>(
    "SELECT 1 AS x FROM shift_waitlist WHERE slot=? AND courier=? AND state IN ('bekliyor','bildirildi')",
    slotId, courier);
  if (zaten) return { ok: false, code: "zaten", mesaj: "Zaten bekleme listesindesiniz." };
  await bot.db.run(
    `INSERT INTO shift_waitlist(slot,courier,at,state) VALUES (?,?,?,'bekliyor')
     ON CONFLICT(slot,courier) DO UPDATE SET state='bekliyor', at=excluded.at, notified_at=NULL`,
    slotId, courier, now);
  return { ok: true };
}

export async function bekleBirak(bot: Bot, slotId: number, courier: number) {
  const n = await bot.db.run(
    "UPDATE shift_waitlist SET state='iptal' WHERE slot=? AND courier=? AND state IN ('bekliyor','bildirildi')",
    slotId, courier);
  return n > 0;
}

/** Kurye seçim yaptıysa bekleme kaydını 'alindi' yap. */
export async function beklemeAlindi(bot: Bot, slotId: number, courier: number) {
  await bot.db.run(
    "UPDATE shift_waitlist SET state='alindi' WHERE slot=? AND courier=? AND state IN ('bekliyor','bildirildi')",
    slotId, courier);
}

export async function bekleyenSayisi(bot: Bot, slotId: number) {
  const r = await bot.db.first<{ n: number }>(
    "SELECT count(*) AS n FROM shift_waitlist WHERE slot=? AND state IN ('bekliyor','bildirildi')", slotId);
  return Number(r?.n || 0);
}

/** Yönetici paneli için: slot başına bekleyen kuryeler. */
export async function bekleyenler(bot: Bot, slotId: number) {
  return bot.db.all<{ id: number; name: string; state: string }>(
    `SELECT a.id, a.name, w.state FROM shift_waitlist w JOIN accounts a ON a.id=w.courier
     WHERE w.slot=? AND w.state IN ('bekliyor','bildirildi') ORDER BY w.at`, slotId);
}

/** Kuryenin bekleyen/bildirilen kayıtları (UI için). */
export async function kuryeBeklemeleri(bot: Bot, courier: number) {
  return bot.db.all<{ slot: number; state: string; at: number }>(
    "SELECT slot, state, at FROM shift_waitlist WHERE courier=? AND state IN ('bekliyor','bildirildi')", courier);
}

/**
 * Yer açılan saatlerde sıradaki kuryelere bildirim gönder (FIFO).
 * - `bildirildi` kayıtların süresi dolduysa `suresi_doldu` yapılır (sıra ilerler).
 * - Bildirim yalnız Telegram'ı bağlı hesaplara gider; hata cron'u durdurmaz.
 */
export async function beklemeDagit(bot: Bot, now: number) {
  let bildirilen = 0, suresiDolan = 0;

  suresiDolan = await bot.db.run(
    "UPDATE shift_waitlist SET state='suresi_doldu' WHERE state='bildirildi' AND notified_at<?",
    now - BILDIRIM_DK * 60);

  const saatler = await saatlerOku(bot);
  const slotlar = await bot.db.all<{ id: number; week_start: string; day: number; start: string; kapasite: number }>(
    `SELECT DISTINCT s.id, s.week_start, s.day, s.start, s.kapasite
     FROM shift_slots s JOIN shift_waitlist w ON w.slot=s.id AND w.state IN ('bekliyor','bildirildi')
     WHERE s.yayin=1`);

  for (const s of slotlar) {
    const dolu = await bot.db.first<{ n: number }>(
      `SELECT (SELECT count(*) FROM shift_picks WHERE slot=? AND state='aktif')
            + (SELECT count(*) FROM shift_holds WHERE slot=? AND state='aktif' AND expires>?) AS n`,
      s.id, s.id, now);
    let bos = Number(s.kapasite) - Number(dolu?.n || 0);
    if (bos <= 0) continue;

    // Sırada bekleyenler (bildirim gönderilmemiş olanlar) → boş yer kadar bildir
    const sira = await bot.db.all<{ id: number; courier: number }>(
      "SELECT id, courier FROM shift_waitlist WHERE slot=? AND state='bekliyor' ORDER BY at, id LIMIT ?",
      s.id, Math.max(1, bos));
    for (const w of sira) {
      const saat = saatler.find((x) => Number(x.day) === Number(s.day));
      const kay = saat ? geceKaydir(saat, s.start) : 0;
      const gun = tarihYaz(isoGun(gunEpoch(s.week_start) + (Number(s.day) + kay) * 86400));
      const bit = String((Math.floor(dk(s.start) / 60) + 1) % 24).padStart(2, "0") + ":00";
      try {
        await bildir(bot, Number(w.courier),
          `🔔 Vardiyada yer açıldı\n${gun} · ${s.start}–${bit}\n` +
          `${BILDIRIM_DK} dakika içinde alabilirsin (ilk gelen alır).\n` +
          `kurye.packonexpress.com/vardiya`);
      } catch { /* sessiz */ }
      await bot.db.run("UPDATE shift_waitlist SET state='bildirildi', notified_at=? WHERE id=?", now, w.id);
      bildirilen++;
      bos--;
      if (bos <= 0) break;
    }
  }
  return { bildirilen, suresiDolan: Number(suresiDolan || 0) };
}

/** Panel: hafta içindeki slotlar için bekleyen sayıları (grid ile birlikte). */
export async function haftaBekleyenler(bot: Bot, ws: string) {
  const rows = await bot.db.all<{ slot: number; n: number }>(
    `SELECT w.slot, count(*) AS n FROM shift_waitlist w JOIN shift_slots s ON s.id=w.slot
     WHERE s.week_start=? AND w.state IN ('bekliyor','bildirildi') GROUP BY w.slot`, ws);
  return new Map<number, number>(rows.map((r) => [Number(r.slot), Number(r.n)]));
}

/** Grid + bekleme sayıları (panel yanıtı). */
export async function gridBekleme(bot: Bot, ws: string) {
  const g = await gridOku(bot, ws);
  const m = await haftaBekleyenler(bot, ws);
  return g.map((s) => ({ ...s, bekleyen: m.get(Number(s.id)) || 0 }));
}
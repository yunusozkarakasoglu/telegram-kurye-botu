/* ==========================================================================
   vardiyahold.ts — Kısa süreli rezervasyon (hold)
   Onay ekranı açılınca N saat için kapasite ayrılır; TTL dolunca kendiliğinden düşer.
   Kapasite muhasebesi: dolu = aktif pick + aktif hold (expires > now)
   ========================================================================== */
import type { Bot } from "./core";
import { saatSec, type Ayarlar, type SlotSatir } from "./vardiyaatama";

export type TutSonuc = {
  tutulan: number[]; dolan: number[]; atlanan: { id: number; kod: string }[];
  son: number; hold_dk: number;
};

/** Seçilen saatler için rezervasyon oluştur (kısmi sonuç). */
export async function slotTut(
  bot: Bot, slots: number[], courier: number, now: number, ayar: Ayarlar,
): Promise<TutSonuc> {
  const tutulan: number[] = [];
  const dolan: number[] = [];
  const atlanan: { id: number; kod: string }[] = [];
  const son = now + Math.max(1, ayar.holdDk) * 60;

  const mevcut = await bot.db.first<{ n: number }>(
    "SELECT count(*) AS n FROM shift_holds WHERE courier=? AND state='aktif' AND expires>?", courier, now);
  let kota = Math.max(0, ayar.holdMax - Number(mevcut?.n || 0));

  for (const id of slots) {
    const slot = await bot.db.first<SlotSatir>("SELECT * FROM shift_slots WHERE id=?", id);
    if (!slot) { atlanan.push({ id, kod: "yok" }); continue; }
    if (!Number(slot.yayin)) { atlanan.push({ id, kod: "yayin_yok" }); continue; }

    const sahip = await bot.db.first<{ x: number }>(
      "SELECT 1 AS x FROM shift_picks WHERE slot=? AND courier=? AND state='aktif'", id, courier);
    if (sahip) { atlanan.push({ id, kod: "zaten" }); continue; }

    const varMi = await bot.db.first<{ id: number }>(
      "SELECT id FROM shift_holds WHERE slot=? AND courier=? AND state='aktif' AND expires>?", id, courier, now);
    if (varMi) { tutulan.push(id); continue; }   // zaten tutulmuş → süre uzatılmaz
    if (kota <= 0) { atlanan.push({ id, kod: "kota" }); continue; }

    const n = await bot.db.run(
      `INSERT INTO shift_holds(slot,courier,at,expires,state)
       SELECT s.id, ?, ?, ?, 'aktif' FROM shift_slots s
       WHERE s.id=? AND s.yayin=1
         AND ((SELECT count(*) FROM shift_picks p WHERE p.slot=s.id AND p.state='aktif')
            + (SELECT count(*) FROM shift_holds h WHERE h.slot=s.id AND h.state='aktif' AND h.expires>?)) < s.kapasite
       ON CONFLICT(slot,courier) DO UPDATE SET state='aktif', at=excluded.at, expires=excluded.expires`,
      courier, now, son, id, now);
    if (n) { tutulan.push(id); kota--; } else dolan.push(id);
  }
  return { tutulan, dolan, atlanan, son, hold_dk: ayar.holdDk };
}

/** Rezervasyonları kalıcı atamaya çevir (kısmi sonuç). */
export async function slotOnayla(
  bot: Bot, slots: number[], courier: number, now: number,
): Promise<{ eklenen: number[]; atlanan: { id: number; kod: string }[]; bitis: number }> {
  const eklenen: number[] = [];
  const atlanan: { id: number; kod: string }[] = [];
  let bitis = 0;
  for (const id of slots) {
    const h = await bot.db.first<{ expires: number }>(
      "SELECT expires FROM shift_holds WHERE slot=? AND courier=? AND state='aktif'", id, courier);
    if (!h || Number(h.expires) <= now) { atlanan.push({ id, kod: "hold_yok" }); continue; }
    bitis = Math.max(bitis, Number(h.expires));
    await bot.db.run("UPDATE shift_holds SET state='onaylandi' WHERE slot=? AND courier=? AND state='aktif'", id, courier);
    const r = await saatSec(bot, id, courier, now);
    if (r.ok) eklenen.push(id);
    else {
      // Yer kalmadı: rezervasyonu kısa süre geri ver (kurye tekrar deneyebilsin)
      await bot.db.run(
        "UPDATE shift_holds SET state='aktif', expires=? WHERE slot=? AND courier=? AND state='onaylandi'",
        now + 60, id, courier);
      atlanan.push({ id, kod: "dolu" });
    }
  }
  return { eklenen, atlanan, bitis };
}

/** Rezervasyonları bırak (onay ekranından vazgeçme). */
export async function holdBirak(bot: Bot, slots: number[], courier: number): Promise<number> {
  let n = 0;
  for (const id of slots) {
    n += await bot.db.run(
      "UPDATE shift_holds SET state='birakildi' WHERE slot=? AND courier=? AND state='aktif'", id, courier);
  }
  return n;
}

/** Kuryenin aktif rezervasyonları (UI geri sayımı için). */
export async function holdListe(bot: Bot, courier: number, now: number) {
  return bot.db.all<{ slot: number; expires: number }>(
    "SELECT slot, expires FROM shift_holds WHERE courier=? AND state='aktif' AND expires>? ORDER BY expires", courier, now);
}

/** Süresi dolan rezervasyonları kapat (cron + okuma yollarında çağrılabilir). */
export async function holdSuresiDolan(bot: Bot, now: number): Promise<number> {
  return bot.db.run(
    "UPDATE shift_holds SET state='doldu' WHERE state='aktif' AND expires<=?", now);
}
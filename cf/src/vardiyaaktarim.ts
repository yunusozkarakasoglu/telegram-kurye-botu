/* ==========================================================================
   vardiyaaktarim.ts — Aktarım teklifi/kararı, vardiya durumu (yumuşak blok), hafta devri
   ========================================================================== */
import type { Bot } from "./core";
import { TR_OFFSET, dk, hucreZaman, isoGun, saatlerOku, tarihYaz, type Saat } from "./vardiya";
import { ayarlar, haftaKopyala, type SlotSatir } from "./vardiyaatama";

/* ---------------- aktarım ---------------- */
export async function aktarimTeklif(
  bot: Bot, slotId: number, from: number, to: number, now: number, aktarimDk: number, onayDk: number,
) {
  const slot = await bot.db.first<SlotSatir>("SELECT * FROM shift_slots WHERE id=?", slotId);
  if (!slot) return { ok: false, code: "yok", mesaj: "Slot bulunamadı." };
  const benim = await bot.db.first<{ x: number }>(
    "SELECT 1 AS x FROM shift_picks WHERE slot=? AND courier=? AND state='aktif'", slotId, from);
  if (!benim) return { ok: false, code: "sahip_degil", mesaj: "Bu saat sizin vardiyanız değil." };
  if (from === to) return { ok: false, code: "kendine", mesaj: "Kendinize aktaramazsınız." };
  const saatler = await saatlerOku(bot);
  const saat = saatler.find((s) => s.day === Number(slot.day));
  const baslangic = hucreZaman(slot.week_start, Number(slot.day), slot.start, saat);
  if (baslangic - now < aktarimDk * 60) {
    return { ok: false, code: "gec", mesaj: `Aktarım yalnız başlangıçtan ${Math.round(aktarimDk / 60)} saat öncesine kadar yapılabilir.` };
  }
  const hedefte = await bot.db.first<{ x: number }>(
    `SELECT 1 AS x FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
     WHERE p.courier=? AND p.state='aktif' AND s.week_start=? AND s.day=? AND s.start=?`,
    to, slot.week_start, slot.day, slot.start);
  if (hedefte) return { ok: false, code: "hedef_dolu", mesaj: "Alıcının bu saatte vardiyası var." };
  const bekleyen = await bot.db.first<{ id: number }>(
    "SELECT id FROM shift_transfers WHERE slot=? AND state='bekliyor'", slotId);
  if (bekleyen) return { ok: false, code: "bekleyen_var", mesaj: "Bu saat için bekleyen bir teklif var." };
  const expires = now + Math.max(1, onayDk) * 60;
  const n = await bot.db.run(
    "INSERT INTO shift_transfers(slot,from_courier,to_courier,at,expires,state) VALUES (?,?,?,?,?,'bekliyor')",
    slotId, from, to, now, expires);
  const id = Number((await bot.db.first<{ id: number }>(
    "SELECT max(id) AS id FROM shift_transfers WHERE slot=? AND state='bekliyor'", slotId))?.id || 0);
  return n ? { ok: true, id, expires } : { ok: false, code: "yazilamadi", mesaj: "Teklif oluşturulamadı." };
}

export async function aktarimKarar(bot: Bot, id: number, kabul: boolean, courier: number, now: number) {
  const t = await bot.db.first<any>("SELECT * FROM shift_transfers WHERE id=?", id);
  if (!t) return { ok: false, code: "yok" };
  if (t.to_courier !== courier) return { ok: false, code: "yetki" };
  if (t.state !== "bekliyor") return { ok: false, code: "kapali" };
  if (Number(t.expires) < now) {
    await bot.db.run("UPDATE shift_transfers SET state='suresi_doldu', decided_at=? WHERE id=?", now, id);
    return { ok: false, code: "suresi_doldu" };
  }
  if (!kabul) {
    await bot.db.run("UPDATE shift_transfers SET state='red', decided_at=? WHERE id=?", now, id);
    return { ok: true, kabul: false };
  }
  // Devir: önce gönderen bırakır (kapasite açılır), sonra alıcıya yazılır.
  const birakildi = await bot.db.run(
    "UPDATE shift_picks SET state='aktarildi' WHERE slot=? AND courier=? AND state='aktif'", t.slot, t.from_courier);
  if (!birakildi) {
    await bot.db.run("UPDATE shift_transfers SET state='iptal', decided_at=? WHERE id=?", now, id);
    return { ok: false, code: "sahip_yok" };
  }
  const eklendi = await bot.db.run(
    `INSERT INTO shift_picks(slot,courier,at,state) SELECT ?, ?, ?, 'aktif'
     WHERE (SELECT count(*) FROM shift_picks WHERE slot=? AND state='aktif') <
           (SELECT kapasite FROM shift_slots WHERE id=?)`,
    t.slot, courier, now, t.slot, t.slot);
  if (!eklendi) {
    await bot.db.run("UPDATE shift_picks SET state='aktif' WHERE slot=? AND courier=? AND state='aktarildi'", t.slot, t.from_courier);
    await bot.db.run("UPDATE shift_transfers SET state='doldu', decided_at=? WHERE id=?", now, id);
    return { ok: false, code: "doldu" };
  }
  await bot.db.run("UPDATE shift_transfers SET state='kabul', decided_at=? WHERE id=?", now, id);
  return { ok: true, kabul: true };
}

export async function aktarimGeriCek(bot: Bot, id: number, from: number, now: number) {
  const n = await bot.db.run(
    "UPDATE shift_transfers SET state='iptal', decided_at=? WHERE id=? AND from_courier=? AND state='bekliyor'",
    now, id, from);
  return n > 0;
}

export async function aktarimSuresiDolan(bot: Bot, now: number) {
  return bot.db.run("UPDATE shift_transfers SET state='suresi_doldu', decided_at=? WHERE state='bekliyor' AND expires<?", now, now);
}

/* ---------------- durum (yumuşak blok) ---------------- */
export type Durum = {
  vardiyada: boolean; toparlanma: boolean; sonraki: number | null; bitis: number | null;
  slotlar: { id: number; bas: number; bit: number }[];
};

export async function vardiyaDurumu(bot: Bot, courier: number, now: number, toleransDk = 30): Promise<Durum> {
  const saatler = await saatlerOku(bot);
  const rows = await bot.db.all<{ id: number; week_start: string; day: number; start: string }>(
    `SELECT s.id, s.week_start, s.day, s.start FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
     WHERE p.courier=? AND p.state='aktif' AND s.yayin=1`, courier);
  const tol = Math.max(0, toleransDk) * 60;
  let vardiyada = false, toparlanma = false, sonraki: number | null = null, bitis: number | null = null;
  const slotlar: { id: number; bas: number; bit: number }[] = [];
  for (const r of rows) {
    const saat = saatler.find((s) => s.day === Number(r.day));
    const bas = hucreZaman(r.week_start, Number(r.day), r.start, saat);
    const bit = bas + 3600;
    slotlar.push({ id: r.id, bas, bit });
    if (now >= bas - tol && now <= bit) vardiyada = true;
    else if (now > bit && now <= bit + tol) toparlanma = true;
    if (bas > now && (sonraki === null || bas < sonraki)) sonraki = bas;
    if (bas <= now && now <= bit && (bitis === null || bit > bitis)) bitis = bit;
  }
  return { vardiyada, toparlanma, sonraki, bitis, slotlar };
}

/* ---------------- hafta devri (cron) ---------------- */
export async function haftaDevri(bot: Bot, now: number) {
  const buHafta = haftaBasiT(now);
  const gelecek = (() => { const d = new Date(buHafta + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); })();
  const varMi = await bot.db.first<{ n: number }>("SELECT count(*) AS n FROM shift_slots WHERE week_start=?", gelecek);
  if (Number(varMi?.n || 0) > 0) return { kopyalandi: 0 };
  const r = await haftaKopyala(bot, buHafta, gelecek, now);
  return { kopyalandi: r.kopyalanan, hafta: gelecek };
}

function haftaBasiT(now: number): string {
  const d = new Date(isoGun(now) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/* ---------------- yumuşak blok (online / paket) ---------------- */
export type Engel = {
  engel: boolean; aktif: boolean; kod?: string; mesaj?: string;
  vardiyada?: boolean; toparlanma?: boolean; sonraki?: number | null;
};

/**
 * Kurye şu anda çalışabilir mi?
 * - `vardiya_aktif` kapalıysa kural uygulanmaz (geçiş güvenliği).
 * - Vardiya saatinde (±tolerans) → serbest
 * - Vardiya yeni bitti (toparlanma) → yeni paket yok, teslim serbest
 * - Hiç vardiya yok → online/paket kapalı
 */
export async function vardiyaEngel(bot: Bot, courier: number, now: number): Promise<Engel> {
  const a = await ayarlar(bot);
  const d = await vardiyaDurumu(bot, courier, now, a.toleransDk);
  if (!a.aktif) return { engel: false, aktif: false, vardiyada: d.vardiyada, toparlanma: d.toparlanma, sonraki: d.sonraki };
  if (d.vardiyada) return { engel: false, aktif: true, vardiyada: true, toparlanma: false, sonraki: d.sonraki };
  if (d.toparlanma) {
    return {
      engel: true, aktif: true, kod: "vardiya_toparlanma", vardiyada: false, toparlanma: true, sonraki: d.sonraki,
      mesaj: "Vardiyanız sona erdi (30 dk toparlanma). Yeni paket alamazsınız; elinizdekileri teslim edebilirsiniz.",
    };
  }
  return {
    engel: true, aktif: true, kod: "vardiya_yok", vardiyada: false, toparlanma: false, sonraki: d.sonraki,
    mesaj: "Bu saatte vardiyanız yok. Online olamazsınız ve paket alamazsınız. " +
      "Vardiya sayfasından saat seçebilirsiniz (/vardiya).",
  };
}

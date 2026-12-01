/* ==========================================================================
   vardiyaatama.ts — Slot CRUD, kurye seçimi (atomik), aktarım, havuz, durum
   ========================================================================== */
import type { Bot } from "./core";
import {
  TR_OFFSET, dk, geceKaydir, hucreZaman, hucreleriUret, isoGun, pencerede,
  saatlerOku, tarihYaz, tamSaat, type Saat,
} from "./vardiya";

export type SlotSatir = { id: number; week_start: string; day: number; start: string; kapasite: number; yayin: number };
export type GridSlot = SlotSatir & {
  dolu: number; kuryeler: { id: number; name: string; gelmedi: boolean }[]; rezerve?: number;
};

export type Ayarlar = {
  aktif: boolean; toleransDk: number; secimGunleri: number[]; aktarimDk: number; onayDk: number;
  holdDk: number; holdMax: number;
};

export async function ayarlar(bot: Bot): Promise<Ayarlar> {
  const rows = await bot.db.all<{ key: string; value: string }>(
    "SELECT key,value FROM settings WHERE key LIKE 'vardiya%'");
  const m = new Map(rows.map((r) => [r.key, String(r.value ?? "")]));
  const sayi = (k: string, d: number) => {
    const v = Number(m.get(k));
    return Number.isFinite(v) && v >= 0 ? v : d;
  };
  const secim = String(m.get("vardiya_secim_gunleri") ?? "5,6")
    .split(",").map((x) => Number(x.trim())).filter((n) => n >= 0 && n <= 6);
  return {
    aktif: String(m.get("vardiya_aktif") ?? "0") === "1",
    toleransDk: sayi("vardiya_tolerans_dk", 30),
    secimGunleri: secim.length ? secim : [5, 6],
    aktarimDk: sayi("vardiya_aktarim_dk", 60),
    onayDk: sayi("vardiya_onay_dk", 15),
    holdDk: sayi("vardiya_hold_dk", 3),
    holdMax: sayi("vardiya_hold_max", 6),
  };
}

/** Haftanın slotları + atamalar. */
export async function gridOku(bot: Bot, ws: string, now = Math.floor(Date.now() / 1000)): Promise<GridSlot[]> {
  const slots = await bot.db.all<SlotSatir>(
    "SELECT id,week_start,day,start,kapasite,yayin FROM shift_slots WHERE week_start=? ORDER BY day,start", ws);
  if (!slots.length) return [];
  const picks = await bot.db.all<{ slot: number; courier: number; name: string; gelmedi: number }>(
    `SELECT p.slot, p.courier, a.name, coalesce(p.gelmedi,0) AS gelmedi
     FROM shift_picks p JOIN accounts a ON a.id=p.courier
     JOIN shift_slots s ON s.id=p.slot WHERE s.week_start=? AND p.state='aktif' ORDER BY a.name`, ws);
  const harita = new Map<number, { id: number; name: string; gelmedi: boolean }[]>();
  for (const p of picks) {
    const arr = harita.get(p.slot) || [];
    arr.push({ id: p.courier, name: p.name, gelmedi: Number(p.gelmedi) === 1 });
    harita.set(p.slot, arr);
  }
  // Rezervasyonlar (hold) da kapasiteyi tutar → kurye "kalan"ı doğru görür
  const holds = await bot.db.all<{ slot: number }>(
    `SELECT h.slot FROM shift_holds h JOIN shift_slots s ON s.id=h.slot
     WHERE s.week_start=? AND h.state='aktif' AND h.expires>?`, ws, now);
  const holdSay = new Map<number, number>();
  for (const h of holds) holdSay.set(Number(h.slot), (holdSay.get(Number(h.slot)) || 0) + 1);
  return slots.map((s) => {
    const kuryeler = harita.get(s.id) || [];
    const rezerve = holdSay.get(Number(s.id)) || 0;
    return {
      ...s, kapasite: Number(s.kapasite), yayin: Number(s.yayin),
      dolu: kuryeler.length + rezerve, kuryeler, rezerve,
    };
  });
}

export async function haftaOzet(bot: Bot, ws: string) {
  const g = await gridOku(bot, ws);
  const kapasite = g.reduce((t, s) => t + s.kapasite, 0);
  const dolu = g.reduce((t, s) => t + s.dolu, 0);
  const gelmedi = g.reduce((t, s) => t + s.kuryeler.filter((k) => k.gelmedi).length, 0);
  return { slot: g.length, kapasite, dolu, bos: Math.max(0, kapasite - dolu), yayin: g.some((s) => s.yayin), gelmedi };
}

/** Vardiyaya gelmedi işareti (yalnız saat başladıktan sonra, yalnız aktif seçimde). */
export async function gelmediIsaretle(
  bot: Bot, slotId: number, courier: number, evet: boolean, by: number, now: number,
): Promise<{ ok: boolean; code?: string; mesaj?: string }> {
  const slot = await bot.db.first<SlotSatir>("SELECT * FROM shift_slots WHERE id=?", slotId);
  if (!slot) return { ok: false, code: "yok", mesaj: "Slot bulunamadı." };
  const saat = (await saatlerOku(bot)).find((s) => s.day === Number(slot.day));
  const bas = hucreZaman(slot.week_start, Number(slot.day), slot.start, saat);
  if (bas > now) return { ok: false, code: "erken", mesaj: "Vardiya başlamadan 'gelmedi' işaretlenemez." };
  const n = await bot.db.run(
    "UPDATE shift_picks SET gelmedi=?, gelmedi_at=?, gelmedi_by=? WHERE slot=? AND courier=? AND state='aktif'",
    evet ? 1 : 0, evet ? now : null, evet ? by : null, slotId, courier);
  if (!n) return { ok: false, code: "kayit_yok", mesaj: "Bu kuryenin bu saatte aktif vardiyası yok." };
  return { ok: true };
}

/* ---------------- slot yazma ---------------- */
export async function slotEkleAralik(
  bot: Bot, ws: string, gunler: number[], bas: string, bit: string, kapasite: number, now: number,
) {
  if (!tamSaat(bas) || !tamSaat(bit)) {
    return { eklendi: 0, guncellendi: 0, atlandi: 0, hata: "tam_saat" };
  }
  const saatler = await saatlerOku(bot);
  const kap = Math.min(20, Math.max(1, Math.trunc(kapasite || 1)));
  let eklendi = 0, guncellendi = 0, atlandi = 0;
  for (const day of gunler) {
    const saat = saatler.find((s) => s.day === day);
    if (!saat) { atlandi++; continue; }
    for (const start of hucreleriUret(saat, bas, bit)) {
      const mevcut = await bot.db.first<{ id: number }>(
        "SELECT id FROM shift_slots WHERE week_start=? AND day=? AND start=?", ws, day, start);
      if (mevcut) {
        const dolu = await bot.db.first<{ n: number }>(
          "SELECT count(*) AS n FROM shift_picks WHERE slot=? AND state='aktif'", mevcut.id);
        if (Number(dolu?.n || 0) > kap) { atlandi++; continue; }
        await bot.db.run("UPDATE shift_slots SET kapasite=? WHERE id=?", kap, mevcut.id);
        guncellendi++;
      } else {
        await bot.db.run(
          "INSERT INTO shift_slots(week_start,day,start,kapasite,yayin,created_at) VALUES (?,?,?,?,0,?)",
          ws, day, start, kap, now);
        eklendi++;
      }
    }
  }
  return { eklendi, guncellendi, atlandi };
}

export async function slotGuncelle(
  bot: Bot, id: number, day: number, start: string, kapasite: number,
): Promise<{ ok: boolean; code?: string }> {
  const slot = await bot.db.first<SlotSatir>("SELECT * FROM shift_slots WHERE id=?", id);
  if (!slot) return { ok: false, code: "yok" };
  const dolu = Number((await bot.db.first<{ n: number }>(
    "SELECT count(*) AS n FROM shift_picks WHERE slot=? AND state='aktif'", id))?.n || 0);
  const kap = Math.min(20, Math.max(1, Math.trunc(kapasite || 1)));
  if (kap < dolu) return { ok: false, code: "dolu_fazla" };
  if (!tamSaat(start)) return { ok: false, code: "tam_saat" };
  const saat = (await saatlerOku(bot)).find((s) => s.day === day);
  if (!saat || !pencerede(saat, start)) return { ok: false, code: "pencere" };
  const cakisan = await bot.db.first<{ id: number }>(
    "SELECT id FROM shift_slots WHERE week_start=? AND day=? AND start=? AND id<>?", slot.week_start, day, start, id);
  if (cakisan) return { ok: false, code: "cakisma" };
  await bot.db.run("UPDATE shift_slots SET day=?, start=?, kapasite=? WHERE id=?", day, start, kap, id);
  return { ok: true };
}

export async function slotSil(bot: Bot, id: number): Promise<boolean> {
  await bot.db.run("DELETE FROM shift_picks WHERE slot=?", id);
  await bot.db.run("DELETE FROM shift_transfers WHERE slot=? AND state='bekliyor'", id);
  const n = await bot.db.run("DELETE FROM shift_slots WHERE id=?", id);
  return n > 0;
}

export async function gunKopyala(bot: Bot, ws: string, kaynak: number, hedefler: number[], now: number) {
  const kaynakSlotlar = await bot.db.all<SlotSatir>(
    "SELECT * FROM shift_slots WHERE week_start=? AND day=? ORDER BY start", ws, kaynak);
  let kopyalanan = 0, silinen = 0;
  for (const hedef of hedefler) {
    if (hedef === kaynak) continue;
    const eski = await bot.db.all<{ id: number }>(
      "SELECT id FROM shift_slots WHERE week_start=? AND day=?", ws, hedef);
    for (const e of eski) { await slotSil(bot, e.id); silinen++; }
    for (const s of kaynakSlotlar) {
      await bot.db.run(
        "INSERT INTO shift_slots(week_start,day,start,kapasite,yayin,created_at) VALUES (?,?,?,?,0,?)",
        ws, hedef, s.start, s.kapasite, now);
      kopyalanan++;
    }
  }
  return { kopyalanan, silinen };
}

export async function haftaKopyala(bot: Bot, kaynak: string, hedef: string, now: number) {
  const slots = await bot.db.all<SlotSatir>("SELECT * FROM shift_slots WHERE week_start=? ORDER BY day,start", kaynak);
  if (!slots.length) return { kopyalanan: 0 };
  const eski = await bot.db.all<{ id: number }>("SELECT id FROM shift_slots WHERE week_start=?", hedef);
  for (const e of eski) await slotSil(bot, e.id);
  for (const s of slots) {
    await bot.db.run(
      "INSERT INTO shift_slots(week_start,day,start,kapasite,yayin,created_at) VALUES (?,?,?,?,0,?)",
      hedef, s.day, s.start, s.kapasite, now);
  }
  return { kopyalanan: slots.length };
}

export async function haftaTemizle(bot: Bot, ws: string) {
  const slots = await bot.db.all<{ id: number }>("SELECT id FROM shift_slots WHERE week_start=?", ws);
  for (const s of slots) await slotSil(bot, s.id);
  await bot.db.run("UPDATE shift_slots SET yayin=0 WHERE week_start=?", ws);
  return { silinen: slots.length };
}

export async function yayinla(bot: Bot, ws: string, evet: boolean) {
  const n = await bot.db.run("UPDATE shift_slots SET yayin=? WHERE week_start=?", evet ? 1 : 0, ws);
  return { slot: n, yayin: evet };
}

/* ---------------- seçim penceresi ---------------- */
export function secimAcik(ayar: Ayarlar, ws: string, now: number) {
  const buHafta = isoGun(now - ((new Date(isoGun(now) + "T00:00:00Z").getUTCDay() + 6) % 7) * 86400);
  if (ws === buHafta) return true;
  const gelecek = (() => {
    const d = new Date(buHafta + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10);
  })();
  if (ws === gelecek) {
    const gun = new Date(isoGun(now) + "T00:00:00Z").getUTCDay();
    return ayar.secimGunleri.includes((gun + 6) % 7);
  }
  return false;
}

/* ---------------- kurye seçimi (atomik) ---------------- */
export async function saatSec(bot: Bot, slotId: number, courier: number, now: number) {
  const slot = await bot.db.first<SlotSatir>("SELECT * FROM shift_slots WHERE id=?", slotId);
  if (!slot) return { ok: false, code: "yok" as const };
  if (!Number(slot.yayin)) return { ok: false, code: "yayin_yok" as const };
  const zaten = await bot.db.first<{ x: number }>(
    "SELECT 1 AS x FROM shift_picks WHERE slot=? AND courier=? AND state='aktif'", slotId, courier);
  if (zaten) return { ok: false, code: "zaten" as const };
  const n = await bot.db.run(
    `INSERT INTO shift_picks(slot,courier,at,state)
     SELECT s.id, ?, ?, 'aktif' FROM shift_slots s
     WHERE s.id=? AND s.yayin=1
       AND ((SELECT count(*) FROM shift_picks p WHERE p.slot=s.id AND p.state='aktif')
          + (SELECT count(*) FROM shift_holds h WHERE h.slot=s.id AND h.state='aktif' AND h.expires>?)) < s.kapasite
     ON CONFLICT(slot,courier) DO UPDATE SET state='aktif', at=excluded.at`,
    courier, now, slotId, now);
  if (n) {
    await bot.db.run(
      "UPDATE shift_holds SET state='onaylandi' WHERE slot=? AND courier=? AND state='aktif'", slotId, courier);
    await bot.db.run(
      "UPDATE shift_waitlist SET state='alindi' WHERE slot=? AND courier=? AND state IN ('bekliyor','bildirildi')",
      slotId, courier);
  }
  return n ? { ok: true, slot } : { ok: false, code: "dolu" as const };
}

export async function saatBirak(bot: Bot, slotId: number, courier: number, havuz: boolean, now: number) {
  const n = await bot.db.run(
    "UPDATE shift_picks SET state=? WHERE slot=? AND courier=? AND state='aktif'",
    havuz ? "havuza" : "iptal", slotId, courier);
  if (!n) return false;
  if (havuz) await bot.db.run("INSERT INTO shift_pool(slot,from_courier,at) VALUES (?,?,?)", slotId, courier, now);
  await bot.db.run(
    "UPDATE shift_transfers SET state='iptal', decided_at=? WHERE slot=? AND state='bekliyor'", now, slotId);
  return true;
}

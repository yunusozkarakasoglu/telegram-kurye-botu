/* ==========================================================================
   vardiyabildirim.ts — Vardiya Telegram bildirimleri (cron)
   · hatirlatma      : vardiya başlangıcından 2 saat önce kuryeye
   · bos_slot        : gelecek hafta seçime açıldıysa ve boş saat varsa kuryeye
   · yonetici_doluluk: gelecek hafta doluluğu düşükse yöneticilere
   Tekrar gönderim `shift_notices` UNIQUE(kind, week_start, slot, courier) ile engellenir.
   ========================================================================== */
import type { Bot } from "./core";
import { gunEpoch, haftaEkle, haftaEtiket, haftaBasi, hucreZaman, isoGun, saatlerOku, tarihYaz } from "./vardiya";
import { bildir } from "./bildirim";
import { ayarlar, gridOku, haftaOzet, secimAcik, type Ayarlar } from "./vardiyaatama";

const HATIRLATMA_DK = 120;

async function bildirildi(bot: Bot, kind: string, ws: string, slot: number, courier: number): Promise<boolean> {
  const v = await bot.db.first<{ x: number }>(
    "SELECT 1 AS x FROM shift_notices WHERE kind=? AND week_start=? AND slot=? AND courier=?",
    kind, ws, slot, courier);
  return !!v;
}
async function isaretle(bot: Bot, kind: string, ws: string, slot: number, courier: number, now: number) {
  await bot.db.run(
    "INSERT OR IGNORE INTO shift_notices(kind,week_start,slot,courier,at) VALUES (?,?,?,?,?)",
    kind, ws, slot, courier, now);
}

/** Saat → "20:00–21:00" */
function aralik(start: string): string {
  const [h] = start.split(":").map(Number);
  const bit = String((h + 1) % 24).padStart(2, "0") + ":00";
  return `${start}–${bit}`;
}

export type BildirimSonuc = { hatirlatma: number; bos: number; yonetici: number };

export async function vardiyaBildirimleri(bot: Bot, now: number): Promise<BildirimSonuc> {
  const ayar: Ayarlar = await ayarlar(bot);
  const saatler = await saatlerOku(bot);
  const buHafta = haftaBasi(now);
  const sonuc: BildirimSonuc = { hatirlatma: 0, bos: 0, yonetici: 0 };

  /* ---------- 1) Vardiya hatırlatma (2 saat önce) ---------- */
  const yaklasan = await bot.db.all<{ slot: number; week_start: string; day: number; start: string; courier: number }>(
    `SELECT s.id AS slot, s.week_start, s.day, s.start, p.courier
     FROM shift_slots s
     JOIN shift_picks p ON p.slot=s.id AND p.state='aktif'
     JOIN accounts a ON a.id=p.courier AND a.tg_chat_id IS NOT NULL
     WHERE s.yayin=1 AND s.week_start IN (?,?)`, buHafta, haftaEkle(buHafta, 1));
  for (const r of yaklasan) {
    const saat = saatler.find((x) => Number(x.day) === Number(r.day));
    const bas = hucreZaman(r.week_start, Number(r.day), r.start, saat);
    const kalan = bas - now;
    if (kalan <= 0 || kalan > HATIRLATMA_DK * 60) continue;
    if (await bildirildi(bot, "hatirlatma", r.week_start, Number(r.slot), Number(r.courier))) continue;
    const gun = tarihYaz(isoGun(gunEpoch(r.week_start) + Number(r.day) * 86400));
    const metin = `⏰ Vardiya hatırlatma\n${gun} · ${aralik(r.start)}\n` +
      `Yaklaşık ${Math.round(kalan / 60)} saat sonra başlıyor. Hazır olmayı unutma.\n` +
      `Vardiya sayfası: panel.packonexpress.com/vardiya`;
    try { await bildir(bot, Number(r.courier), metin); } catch { /* kanal hatası cron'u durdurmasın */ }
    await isaretle(bot, "hatirlatma", r.week_start, Number(r.slot), Number(r.courier), now);
    sonuc.hatirlatma++;
  }

  /* ---------- 2) Boş slot bildirimi (gelecek hafta seçime açıkken) ---------- */
  const gelecek = haftaEkle(buHafta, 1);
  if (secimAcik(ayar, gelecek, now)) {
    const o = await haftaOzet(bot, gelecek);
    if (o.yayin && o.bos > 0) {
      const kuryeler = await bot.db.all<{ id: number }>(
        "SELECT id FROM accounts WHERE role='kurye' AND active=1 AND deleted=0 AND tg_chat_id IS NOT NULL ORDER BY id LIMIT 200");
      for (const k of kuryeler) {
        if (await bildirildi(bot, "bos_slot", gelecek, 0, Number(k.id))) continue;
        const varMi = await bot.db.first<{ x: number }>(
          `SELECT 1 AS x FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
           WHERE p.courier=? AND p.state='aktif' AND s.week_start=?`, Number(k.id), gelecek);
        if (varMi) continue;   // zaten seçim yapmış
        try {
          await bildir(bot, Number(k.id),
            `📅 Gelecek hafta vardiyası\n${haftaEtiket(gelecek)} için ${o.bos} boş vardiya saati var.\n` +
            `Şimdi seçebilirsin: panel.packonexpress.com/vardiya`);
        } catch { /* sessiz */ }
        await isaretle(bot, "bos_slot", gelecek, 0, Number(k.id), now);
        sonuc.bos++;
      }
    }
  }

  /* ---------- 3) Yöneticiye doluluk uyarısı (haftada bir) ---------- */
  const oG = await haftaOzet(bot, gelecek);
  if (oG.yayin && oG.kapasite > 0 && oG.dolu / oG.kapasite < 0.5) {
    const yoneticiler = await bot.db.all<{ id: number }>(
      "SELECT id FROM accounts WHERE role='yonetici' AND active=1 AND deleted=0 AND tg_chat_id IS NOT NULL");
    for (const y of yoneticiler) {
      if (await bildirildi(bot, "yonetici_doluluk", gelecek, 0, Number(y.id))) continue;
      try {
        await bildir(bot, Number(y.id),
          `⚠️ Vardiya doluluğu düşük\n${haftaEtiket(gelecek)}: ${oG.dolu}/${oG.kapasite} dolu (%` +
          `${Math.round((oG.dolu / oG.kapasite) * 100)}), ${oG.bos} boş.\nPaylaşım için: panel.packonexpress.com/vardiya`);
      } catch { /* sessiz */ }
      await isaretle(bot, "yonetici_doluluk", gelecek, 0, Number(y.id), now);
      sonuc.yonetici++;
    }
  }

  return sonuc;
}

/** Test/elle tetikleme için: belirli hafta için boş slot sayısı. */
export async function haftaBosSayisi(bot: Bot, ws: string) {
  const o = await haftaOzet(bot, ws);
  const g = await gridOku(bot, ws);
  const acik = g.reduce((t, s) => t + Math.max(0, s.kapasite - s.dolu), 0);
  return { ...o, acik };
}
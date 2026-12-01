/* ==========================================================================
   vardiyakuryeapi.ts — Kurye vardiya uçları (/api/vardiya/*)
   ========================================================================== */
import type { Bot } from "./core";
import type { Account } from "./types";
import { fail, json } from "./apidto";
import { dk, haftaBasi, haftaEkle, isoGun, gunEpoch, tarihYaz, saatlerOku } from "./vardiya";
import { ayarlar, gridOku, saatBirak, saatSec, secimAcik } from "./vardiyaatama";
import { aktarimGeriCek, aktarimKarar, aktarimTeklif, vardiyaDurumu } from "./vardiyaaktarim";
import { holdBirak, holdListe, slotOnayla, slotTut } from "./vardiyahold";
import { bekle, bekleBirak, haftaBekleyenler, kuryeBeklemeleri } from "./vardiyabekleme";
import { ekleBirSaat, govde, haftaIso, haftaVerisi } from "./vardiyaapi";

export async function vardiyaCourierRoutes(request: Request, bot: Bot, user: Account, url: URL): Promise<Response | null> {
  const path = url.pathname.replace(/^\/api/, "") || "/";
  if (!path.startsWith("/vardiya")) return null;
  const method = request.method.toUpperCase();
  const now = bot.now();
  const ayar = await ayarlar(bot);
  const buHafta = haftaBasi(now);
  const gelecek = haftaEkle(buHafta, 1);
  if (user.role !== "kurye") return fail("Bu sayfa kurye hesabıyla kullanılır.", 403, "forbidden");
  const ben = Number(user.id);

  if (path === "/vardiya/durum" && method === "GET") {
    const d = await vardiyaDurumu(bot, ben, now, ayar.toleransDk);
    return json({
      aktif: ayar.aktif, tolerans_dk: ayar.toleransDk, secim_gunleri: ayar.secimGunleri,
      aktarim_dk: ayar.aktarimDk, onay_dk: ayar.onayDk,
      hold_dk: ayar.holdDk, hold_max: ayar.holdMax,
      simdi: now, bu_hafta: buHafta, gelecek_hafta: gelecek,
      secim_acik: { bu: secimAcik(ayar, buHafta, now), gelecek: secimAcik(ayar, gelecek, now) },
      durum: d, saatler: await saatlerOku(bot),
    });
  }

  if (path === "/vardiya/hafta" && method === "GET") {
    const ws = haftaIso(url.searchParams.get("week") || "", buHafta);
    if (ws !== buHafta && ws !== gelecek) return fail("Yalnız bu hafta ve gelecek hafta görüntülenir.", 403, "hafta");
    const veri = await haftaVerisi(bot, ws);
    if (!veri.yayin) return json({ ...veri, gunler: [], yayin: false, gizli: true });
    // Kurye yalnız boş/uygun saatleri ve kendi seçimlerini görür (kim seçti gizli).
    const benim = new Set((await bot.db.all<{ slot: number }>(
      "SELECT slot FROM shift_picks WHERE courier=? AND state='aktif'", ben)).map((r) => Number(r.slot)));
    const bekleyenMapDegeri = await haftaBekleyenler(bot, ws);
    const benimBeklemeDegeri = new Set((await kuryeBeklemeleri(bot, ben)).map((b) => Number(b.slot)));
    return json({
      ...veri,
      secim_acik: secimAcik(ayar, ws, now),
      gunler: (() => {
        const bekMap = bekleyenMapDegeri;
        const benimBek = benimBeklemeDegeri;
        return veri.gunler.map((g) => ({
          ...g,
          slotlar: g.slotlar.map((s) => ({
            id: s.id, start: s.start, bitis: s.bitis, kalan: s.kalan,
            benim: benim.has(s.id), dolu: s.dolu, kapasite: s.kapasite,
            bekleyen: s.kalan > 0 ? 0 : (bekMap.get(Number(s.id)) || 0),
            bekliyorum: benimBek.has(Number(s.id)),
          })),
        }));
      })(),
    });
  }

  if (path === "/vardiya/benim" && method === "GET") {
    const slotlar = await bot.db.all<any>(
      `SELECT s.id, s.week_start, s.day, s.start, s.kapasite, coalesce(p.gelmedi,0) AS gelmedi
       FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
       WHERE p.courier=? AND p.state='aktif' AND s.week_start IN (?,?) ORDER BY s.week_start, s.day, s.start`,
      ben, buHafta, gelecek);
    const aktarimlar = await bot.db.all<any>(
      `SELECT t.*, s.week_start, s.day, s.start, af.name AS from_name, at.name AS to_name
       FROM shift_transfers t JOIN shift_slots s ON s.id=t.slot
       JOIN accounts af ON af.id=t.from_courier JOIN accounts at ON at.id=t.to_courier
       WHERE (t.from_courier=? OR t.to_courier=?) AND t.at > ? ORDER BY t.at DESC LIMIT 40`,
      ben, ben, now - 14 * 86400);
    const havuz = await bot.db.all<any>(
      `SELECT sp.id, sp.slot, sp.at, a.name AS from_name, s.week_start, s.day, s.start
       FROM shift_pool sp JOIN shift_slots s ON s.id=sp.slot JOIN accounts a ON a.id=sp.from_courier
       WHERE sp.at > ? ORDER BY sp.at DESC LIMIT 20`, now - 14 * 86400);
    return json({
      bu_hafta: buHafta, gelecek_hafta: gelecek, simdi: now,
      holdlar: await holdListe(bot, ben, now),
      bekleme: await kuryeBeklemeleri(bot, ben),
      slotlar: slotlar.map((s) => ({
        id: s.id, week_start: s.week_start, day: s.day, start: s.start, bitis: ekleBirSaat(s.start),
        tarih: tarihYaz(isoGun(gunEpoch(s.week_start) + Number(s.day) * 86400)),
        gelmedi: Number(s.gelmedi) === 1,
      })),
      aktarimlar: aktarimlar.map((t) => ({
        id: t.id, slot: t.slot, from: t.from_courier, to: t.to_courier,
        from_name: t.from_name, to_name: t.to_name, durum: t.state,
        kalan_sn: Math.max(0, Math.round(Number(t.expires) - now)), expires: t.expires,
        tarih: tarihYaz(isoGun(gunEpoch(t.week_start) + Number(t.day) * 86400)), start: t.start,
      })),
      havuz: havuz.map((h) => ({
        id: h.id, slot: h.slot, from_name: h.from_name, at: h.at,
        tarih: tarihYaz(isoGun(gunEpoch(h.week_start) + Number(h.day) * 86400)), start: h.start,
      })),
    });
  }

  if (path === "/vardiya/sec" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    if (!ids.length) return fail("Saat seçin", 400, "slot");
    const eklendi: number[] = [];
    const atlanan: { id: number; kod: string }[] = [];
    for (const id of ids) {
      const slot = await bot.db.first<any>("SELECT week_start FROM shift_slots WHERE id=?", id);
      if (!slot) { atlanan.push({ id, kod: "yok" }); continue; }
      if (!secimAcik(ayar, String(slot.week_start), now)) { atlanan.push({ id, kod: "pencere" }); continue; }
      const r = await saatSec(bot, id, ben, now);
      if (r.ok) eklendi.push(id); else atlanan.push({ id, kod: String(r.code || 'hata') });
    }
    return json({ eklenen: eklendi, atlanan });
  }

  // Rezervasyon: onay ekranı için kısa süreli kilit (TTL = vardiya_hold_dk)
  // Bekleme listesi: dolu saat için "yer açılınca haber ver"
  if (path === "/vardiya/bekle" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    const eklenen: number[] = [];
    const hatalar: { slot: number; kod: string; mesaj: string }[] = [];
    for (const id of ids) {
      const r = await bekle(bot, id, ben, now);
      if (r.ok) eklenen.push(id);
      else hatalar.push({ slot: id, kod: r.code || "hata", mesaj: r.mesaj || "Eklenemedi" });
    }
    return json({ eklenen, hatalar });
  }

  if (path === "/vardiya/bekle-birak" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    let birakilan = 0;
    for (const id of ids) if (await bekleBirak(bot, id, ben)) birakilan++;
    return json({ birakilan });
  }

  if (path === "/vardiya/tut" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    if (!ids.length) return fail("Saat seçin", 400, "slot");
    for (const id of ids) {
      const slot = await bot.db.first<any>("SELECT week_start FROM shift_slots WHERE id=?", id);
      if (slot && !secimAcik(ayar, String(slot.week_start), now)) {
        return fail("Bu hafta için seçim kapalı.", 409, "pencere");
      }
    }
    return json(await slotTut(bot, ids, ben, now, ayar));
  }

  if (path === "/vardiya/onayla" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    if (!ids.length) return fail("Saat seçin", 400, "slot");
    return json(await slotOnayla(bot, ids, ben, now));
  }

  if (path === "/vardiya/hold-birak" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    return json({ birakilan: await holdBirak(bot, ids, ben) });
  }

  if (path === "/vardiya/birak" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    const havuz = b.havuz !== false;
    const birakilan: number[] = [];
    for (const id of ids) if (await saatBirak(bot, id, ben, havuz, now)) birakilan.push(id);
    return json({ birakilan, havuz });
  }

  if (path === "/vardiya/aktarim/kuryeler" && method === "GET") {
    const slotId = Number(url.searchParams.get("slot") || 0);
    const slot = await bot.db.first<any>("SELECT * FROM shift_slots WHERE id=?", slotId);
    if (!slot) return fail("Slot bulunamadı", 404, "slot");
    const dolu = await bot.db.all<{ courier: number }>(
      `SELECT p.courier FROM shift_picks p JOIN shift_slots s ON s.id=p.slot
       WHERE p.state='aktif' AND s.week_start=? AND s.day=? AND s.start=?`,
      slot.week_start, slot.day, slot.start);
    const haric = new Set<number>([ben, ...dolu.map((d) => Number(d.courier))]);
    const kuryeler = await bot.db.all<{ id: number; name: string }>(
      "SELECT id,name FROM accounts WHERE role='kurye' AND active=1 AND deleted=0 ORDER BY name");
    return json({
      slot: slotId,
      kuryeler: kuryeler.filter((k) => !haric.has(Number(k.id))).map((k) => ({ id: k.id, name: k.name })),
      dolu: dolu.map((d) => Number(d.courier)),
    });
  }

  if (path === "/vardiya/aktarim" && method === "POST") {
    const b = await govde(request);
    const ids: number[] = (Array.isArray(b.slot) ? b.slot : [b.slot]).map((x: any) => Number(x)).filter((x: number) => x > 0);
    const to = Number(b.to || 0);
    if (!ids.length || !to) return fail("Saat ve alıcı gerekli", 400, "eksik");
    const teklifler: { id: number; slot: number }[] = [];
    const hatalar: { slot: number; mesaj: string }[] = [];
    for (const id of ids) {
      const r = await aktarimTeklif(bot, id, ben, to, now, ayar.aktarimDk, ayar.onayDk);
      if (r.ok) teklifler.push({ id: Number(r.id || 0), slot: id });
      else hatalar.push({ slot: id, mesaj: r.mesaj || "Teklif oluşturulamadı" });
    }
    return json({ teklifler, hatalar, onay_dk: ayar.onayDk });
  }

  if (path === "/vardiya/aktarim/karar" && method === "POST") {
    const b = await govde(request);
    const r = await aktarimKarar(bot, Number(b.id), b.kabul !== false, ben, now);
    if (!r.ok) {
      const mesaj: Record<string, string> = {
        yok: "Teklif bulunamadı.", yetki: "Bu teklif size ait değil.", kapali: "Teklif kapandı.",
        suresi_doldu: "Süre doldu, teklif kapandı.", sahip_yok: "Aktaran artık bu vardiyaya sahip değil.",
        doldu: "Kapasite doldu, teklif uygulanamadı.",
      };
      return fail(mesaj[r.code || ""] || "İşlem yapılamadı", 409, r.code || "hata");
    }
    return json(r);
  }

  if (path === "/vardiya/aktarim/geri-cek" && method === "POST") {
    const b = await govde(request);
    return json({ ok: await aktarimGeriCek(bot, Number(b.id), ben, now) });
  }

  return fail("Bulunamadı", 404, "not_found");
}

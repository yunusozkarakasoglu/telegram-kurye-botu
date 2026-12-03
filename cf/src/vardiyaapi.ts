/* ==========================================================================
   vardiyaapi.ts — Vardiya uçları
   Yönetici: /api/yonetim/vardiya* · Kurye: /api/vardiya/*
   ========================================================================== */
import type { Bot } from "./core";
import type { Account } from "./types";
import { fail, json } from "./apidto";
import {
  GUNLER, GUNLER_UZUN, dk, gunEpoch, haftaBasi, haftaEkle, haftaEtiket, haftaNo,
  isoGun, saatlerKaydet, saatlerOku, tarihYaz, type Saat,
} from "./vardiya";
import {
  ayarlar, gelmediIsaretle, gridOku, gunKopyala, haftaKopyala, haftaOzet, haftaTemizle, saatBirak, saatSec,
  secimAcik, slotEkleAralik, slotGuncelle, slotSil, yayinla,
} from "./vardiyaatama";
import {
  aktarimGeriCek, aktarimKarar, aktarimTeklif, haftaDevri, vardiyaDurumu,
} from "./vardiyaaktarim";
import { holdBirak, holdListe, slotOnayla, slotTut } from "./vardiyahold";
import { vardiyaBildirimleri } from "./vardiyabildirim";
import { beklemeDagit, bekleyenler, gridBekleme } from "./vardiyabekleme";

export async function govde(request: Request): Promise<any> {
  try { return await request.json(); } catch { return {}; }
}
export const haftaIso = (v: string, yedek: string): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : yedek;

/** Haftayı 7 güne böl (tarih + slotlar). */
export async function haftaVerisi(bot: Bot, ws: string) {
  const grid = await gridBekleme(bot, ws);
  const gunler = GUNLER.map((ad, day) => {
    const tarih = tarihYaz(isoGun(gunEpoch(ws) + day * 86400));
    const slotlar = grid.filter((s) => Number(s.day) === day).map((s) => ({
      id: s.id, start: s.start, bitis: ekleBirSaat(s.start), kapasite: s.kapasite,
      dolu: s.dolu, kalan: Math.max(0, s.kapasite - s.dolu), kuryeler: s.kuryeler,
      gelmedi: s.kuryeler.filter((k) => k.gelmedi).length,
      bekleyen: (s as any).bekleyen || 0,
    }));
    return { day, ad, ad_uzun: GUNLER_UZUN[day], tarih, slotlar };
  });
  const ozet = await haftaOzet(bot, ws);
  return {
    week_start: ws, etiket: haftaEtiket(ws), no: haftaNo(ws),
    yayin: ozet.yayin, ozet, gunler,
  };
}

export const ekleBirSaat = (s: string) => {
  const v = (dk(s) + 60) % 1440;
  return String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0");
};

/* ============================ YÖNETİCİ ============================ */
export async function vardiyaAdminRoutes(request: Request, bot: Bot, user: Account, url: URL): Promise<Response | null> {
  const path = url.pathname.replace(/^\/api/, "") || "/";
  if (!path.startsWith("/yonetim/vardiya")) return null;
  const method = request.method.toUpperCase();
  const now = bot.now();
  const buHafta = haftaBasi(now);

  if (path === "/yonetim/vardiya" && method === "GET") {
    const ws = haftaIso(url.searchParams.get("week") || "", buHafta);
    return json({
      ...(await haftaVerisi(bot, ws)),
      saatler: await saatlerOku(bot),
      ayarlar: await ayarlar(bot),
      bu_hafta: buHafta, gelecek_hafta: haftaEkle(buHafta, 1),
    });
  }

  if (path === "/yonetim/vardiya/haftalar" && method === "GET") {
    const bas = haftaIso(url.searchParams.get("from") || "", haftaEkle(buHafta, -1));
    const n = Math.min(12, Math.max(1, Number(url.searchParams.get("n") || 7)));
    const kartlar = [];
    for (let i = 0; i < n; i++) {
      const ws = haftaEkle(bas, i);
      const o = await haftaOzet(bot, ws);
      const saatler = await saatlerOku(bot);
      kartlar.push({
        week_start: ws, etiket: haftaEtiket(ws), no: haftaNo(ws), ...o,
        hafta_ici_acilis: saatler[0]?.open ?? "07:00", hafta_ici_kapanis: saatler[0]?.close ?? "23:00",
      });
    }
    return json({ haftalar: kartlar, bu_hafta: buHafta, gelecek_hafta: haftaEkle(buHafta, 1) });
  }

  if (path === "/yonetim/vardiya/slot" && method === "POST") {
    const b = await govde(request);
    const ws = haftaIso(b.week, buHafta);
    const gunler: number[] = (Array.isArray(b.days) ? b.days : [b.day]).map((d: any) => Number(d))
      .filter((d: number) => d >= 0 && d <= 6);
    if (!gunler.length) return fail("Gün seçin", 400, "gun");
    const r = await slotEkleAralik(bot, ws, gunler, String(b.bas || ""), String(b.bit || ""),
      Number(b.kapasite || 1), now);
    if ((r as any).hata === "tam_saat") {
      return fail("Slot saatleri tam saat olmalı (09:00, 10:00 …).", 422, "tam_saat");
    }
    return json({ ...r, hafta: ws });
  }

  if (path === "/yonetim/vardiya/slot" && method === "PATCH") {
    const b = await govde(request);
    const r = await slotGuncelle(bot, Number(b.id), Number(b.day), String(b.start || ""), Number(b.kapasite || 1));
    if (!r.ok) {
      const mesaj: Record<string, string> = {
        yok: "Slot bulunamadı.", dolu_fazla: "Kapasite mevcut doluluğun altına indirilemez.",
        pencere: "Saat çalışma penceresi dışında.", cakisma: "Bu saatte başka slot var.",
        tam_saat: "Saat tam saat olmalı (09:00, 10:00 …).",
      };
      return fail(mesaj[r.code || ""] || "Kaydedilemedi", 409, r.code || "hata");
    }
    return json({ ok: true });
  }

  if (path === "/yonetim/vardiya/slot" && method === "DELETE") {
    const b = await govde(request);
    return json({ ok: await slotSil(bot, Number(url.searchParams.get("id") || b.id)) });
  }

  if (path === "/yonetim/vardiya/gun-kopya" && method === "POST") {
    const b = await govde(request);
    const ws = haftaIso(b.week, buHafta);
    const hedefler: number[] = (Array.isArray(b.hedefler) ? b.hedefler : []).map(Number);
    return json(await gunKopyala(bot, ws, Number(b.kaynak), hedefler, now));
  }

  if (path === "/yonetim/vardiya/hafta-kopya" && method === "POST") {
    const b = await govde(request);
    const kaynak = haftaIso(b.kaynak, haftaEkle(buHafta, -1));
    const hedef = haftaIso(b.hedef, buHafta);
    if (kaynak === hedef) return fail("Kaynak ve hedef aynı olamaz", 400, "ayni");
    return json(await haftaKopyala(bot, kaynak, hedef, now));
  }

  if (path === "/yonetim/vardiya/hafta-temizle" && method === "POST") {
    const b = await govde(request);
    return json(await haftaTemizle(bot, haftaIso(b.week, buHafta)));
  }

  if (path === "/yonetim/vardiya/yayin" && method === "POST") {
    const b = await govde(request);
    return json(await yayinla(bot, haftaIso(b.week, buHafta), b.yayin !== false));
  }

  if (path === "/yonetim/vardiya/bildirim" && method === "POST") {
    const bildirim = await vardiyaBildirimleri(bot, now);
    const bekleme = await beklemeDagit(bot, now);
    return json({ ...bildirim, bekleme });
  }

  if (path === "/yonetim/vardiya/bekleme-dagit" && method === "POST") {
    return json(await beklemeDagit(bot, now));
  }

  if (path === "/yonetim/vardiya/bekleyenler" && method === "GET") {
    const slotId = Number(url.searchParams.get("slot") || 0);
    return json({ slot: slotId, kuryeler: await bekleyenler(bot, slotId) });
  }

  if (path === "/yonetim/vardiya/gelmedi" && method === "POST") {
    const b = await govde(request);
    const r = await gelmediIsaretle(bot, Number(b.slot), Number(b.courier), b.gelmedi !== false, Number(user.id), now);
    if (!r.ok) return fail(r.mesaj || "İşaretlenemedi", 409, r.code || "hata");
    return json({ ok: true, slot: Number(b.slot), courier: Number(b.courier), gelmedi: b.gelmedi !== false });
  }

  if (path === "/yonetim/vardiya/saatler" && method === "GET") {
    return json({ saatler: await saatlerOku(bot) });
  }

  if (path === "/yonetim/vardiya/saatler" && method === "POST") {
    const b = await govde(request);
    const list: Saat[] = (Array.isArray(b.saatler) ? b.saatler : []).map((s: any) => ({
      day: Number(s.day), open: String(s.open || ""), close: String(s.close || ""),
    }));
    return json({ saatler: await saatlerKaydet(bot, list) });
  }

  // Vardiya kuralları (SQL'e gerek kalmadan panelden/otomasyondan aç-kapat)
  if (path === "/yonetim/vardiya/ayar" && method === "GET") {
    const m = await ayarlar(bot);
    return json({ ayar: m });
  }

  if (path === "/yonetim/vardiya/ayar" && method === "PUT") {
    const b = await govde(request);
    const yaz = async (k: string, v: unknown) =>
      bot.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)", k, String(v));
    if (b.aktif !== undefined) await yaz("vardiya_aktif", b.aktif ? 1 : 0);
    if (b.tolerans_dk !== undefined) {
      const n = Number(b.tolerans_dk);
      if (!Number.isInteger(n) || n < 0 || n > 240) return fail("Tolerans 0–240 dk olmalı.", 422, "invalid");
      await yaz("vardiya_tolerans_dk", n);
    }
    if (b.secim_gunleri !== undefined) await yaz("vardiya_secim_gunleri", String(b.secim_gunleri));
    for (const k of ["vardiya_aktarim_dk", "vardiya_onay_dk", "vardiya_hold_dk", "vardiya_hold_max"]) {
      const v = (b as Record<string, unknown>)[k.replace("vardiya_", "")];
      if (v !== undefined) await yaz(k, Number(v));
    }
    return json({ ok: true, ayar: await ayarlar(bot) });
  }

  if (path === "/yonetim/vardiya/devri" && method === "POST") {
    return json(await haftaDevri(bot, now));
  }

  return fail("Bulunamadı", 404, "not_found");
}

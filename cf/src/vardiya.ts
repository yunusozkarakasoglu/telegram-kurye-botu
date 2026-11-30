/* ==========================================================================
   vardiya.ts — Vardiya planlama çekirdeği (zaman, çalışma saatleri, slotlar)
   Model: 1 saatlik hücre + saat başına kapasite. Blok yoktur.
   Zaman: TR (+03:00) sabit; hafta Pazartesi başlar.
   ========================================================================== */
import type { Bot } from "./core";

export const TR_OFFSET = 3 * 3600;
export const GUNLER = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
export const GUNLER_UZUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

export type Saat = { day: number; open: string; close: string };
export type Slot = {
  id: number; week_start: string; day: number; start: string;
  kapasite: number; yayin: number;
};

/* ---------------- zaman yardımcıları ---------------- */
export function dk(s: string): number {
  const [h, m] = String(s || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
export function saatYaz(m: number): string {
  const x = ((m % 1440) + 1440) % 1440;
  return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
}
/** epoch → 'YYYY-MM-DD' (TR günü) */
export function isoGun(t: number): string {
  return new Date((t + TR_OFFSET) * 1000).toISOString().slice(0, 10);
}
/** 'YYYY-MM-DD' → epoch (TR 00:00) */
export function gunEpoch(iso: string): number {
  return Math.floor(Date.parse(iso + "T00:00:00+03:00") / 1000);
}
/** TR hafta numarası (ISO-8601) */
export function haftaNo(iso: string): number {
  const d = new Date(iso + "T00:00:00Z");
  const gun = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() + 3 - gun);
  const ilkPersembe = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const ilkGun = (ilkPersembe.getUTCDay() + 6) % 7;
  ilkPersembe.setUTCDate(ilkPersembe.getUTCDate() + 3 - ilkGun);
  return 1 + Math.round((d.getTime() - ilkPersembe.getTime()) / (7 * 86400000));
}
/** Haftanın Pazartesi'si (epoch → 'YYYY-MM-DD') */
export function haftaBasi(t: number): string {
  const d = new Date(isoGun(t) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function haftaEkle(ws: string, n: number): string {
  const d = new Date(ws + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n * 7);
  return d.toISOString().slice(0, 10);
}
/** gg.aa.yy */
export function tarihYaz(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y.slice(2)}`;
}
/** Hafta etiketi: "24–30 Kasım" */
export function haftaEtiket(ws: string): string {
  const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const a = new Date(gunEpoch(ws) * 1000 + 3 * 3600 * 1000);
  const b = new Date((gunEpoch(ws) + 6 * 86400) * 1000 + 3 * 3600 * 1000);
  const ay = (d: Date) => AYLAR[d.getUTCMonth()];
  if (a.getUTCMonth() !== b.getUTCMonth()) {
    return `${a.getUTCDate()} ${ay(a)}–${b.getUTCDate()} ${ay(b)}`;
  }
  return `${a.getUTCDate()}–${b.getUTCDate()} ${ay(a)}`;
}

/* ---------------- çalışma saatleri ---------------- */
export const VARSAYILAN_SAATLER: Saat[] = GUNLER.map((_, day) => ({
  day, open: day >= 5 ? "10:00" : "07:00", close: "23:00",
}));

export async function saatlerOku(bot: Bot): Promise<Saat[]> {
  const rows = await bot.db.all<{ day: number; open: string; close: string }>(
    "SELECT day, open, close FROM shift_hours ORDER BY day");
  if (!rows.length) return VARSAYILAN_SAATLER.map((s) => ({ ...s }));
  return rows.map((r) => ({ day: Number(r.day), open: r.open, close: r.close }));
}

export async function saatlerKaydet(bot: Bot, list: Saat[]): Promise<Saat[]> {
  for (const s of list) {
    const day = Math.min(6, Math.max(0, Math.trunc(Number(s.day))));
    const open = gecerliSaat(s.open);
    const close = gecerliSaat(s.close);
    if (!open || !close) continue;
    await bot.db.run(
      "INSERT INTO shift_hours(day,open,close) VALUES (?,?,?) ON CONFLICT(day) DO UPDATE SET open=excluded.open, close=excluded.close",
      day, open, close);
  }
  return saatlerOku(bot);
}

export function gecerliSaat(s: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h < 0 || h > 23 || mi < 0 || mi > 59 || mi % 15 !== 0) return null;
  return String(h).padStart(2, "0") + ":" + m[2];
}

/** Gece penceresi: kapanış <= açılış (örn. 07:00–04:00) */
export function gecePencere(s: Saat): boolean { return dk(s.close) <= dk(s.open); }

/** Saat, o günün çalışma penceresinde mi? */
export function pencerede(s: Saat, start: string): boolean {
  const b = dk(start);
  return gecePencere(s) ? b >= dk(s.open) || b < dk(s.close) : b >= dk(s.open) && b < dk(s.close);
}

/** Hücre ertesi güne mi sarkıyor? (gece penceresinde açılış öncesi saatler) */
export function geceKaydir(s: Saat, start: string): number {
  if (!gecePencere(s)) return 0;
  return dk(start) < dk(s.close) ? 1 : 0;
}

/** Hücrenin mutlak başlangıç epoch'u */
export function hucreZaman(ws: string, day: number, start: string, saat: Saat | undefined): number {
  const kay = saat ? geceKaydir(saat, start) : 0;
  return gunEpoch(ws) + (day + kay) * 86400 + dk(start) * 60;
}

/** Pencere içindeki tüm saat hücrelerini üret (başlangıç–bitiş aralığı) */
export function hucreleriUret(saat: Saat, bas: string, bit: string): string[] {
  const sonuc: string[] = [];
  const b = dk(bas);
  const e = dk(bit);
  if (e === b) return sonuc;
  const toplam = e > b ? e - b : e + 1440 - b;
  for (let k = 0; k < toplam; k += 60) {
    const s = saatYaz(b + k);
    if (pencerede(saat, s)) sonuc.push(s);
  }
  return sonuc;
}

/** Slot saatleri TAM saat olmalı (09:00, 10:00 …); bitiş için 24:00 serbest. */
export function tamSaat(s: string): boolean {
  return /^([01]\d|2[0-3]):00$/.test(String(s || "").trim()) || String(s || "").trim() === "24:00";
}

import type { Bot } from "./core";
import type { Account } from "./types";

/** Yönetici analizleri: kurye ve restoran bazında dönemsel özet (rapor/analiz sekmesi). */

export type Donem = { from: number; to: number };

export type KuryeSatir = {
  id: number; name: string; phone: string | null; active: boolean; online: boolean;
  kayit: number | null; cikis: number | null; not: string | null;
  teslim: number; iptal: number; km: number; hakedis: number; odenen: number; bakiye: number;
  ort_dk: number | null;
};

export type RestoranSatir = {
  id: number; name: string; phone: string | null; mod: string; limit: number; active: boolean;
  kayit: number | null; not: string | null;
  paket: number; teslim: number; iptal: number; hakedis: number; odenen: number;
  kredi: number; tahsilat: number; bakiye: number; kurye_borc: number;
};

const sayi = (x: any) => Number(x) || 0;

/** Kurye analizi: teslim/iptal/km/hakediş/ödenen/bakiye + ortalama teslim süresi. */
export async function kuryeAnaliz(bot: Bot, d: Donem, kuryeId?: number): Promise<KuryeSatir[]> {
  const hepsi = await bot.db.all<Account>("SELECT * FROM accounts WHERE role='kurye' AND deleted=0 ORDER BY name");
  const { from, to } = d;
  const paketler = await bot.db.all<any>(
    `SELECT p.courier, p.delivered_at, p.cancelled_at, p.accepted_at, p.distance_km, p.courier_fee
       FROM packages p WHERE p.courier IS NOT NULL
        AND ((p.delivered_at IS NOT NULL AND p.delivered_at BETWEEN ? AND ?)
          OR (p.cancelled_at IS NOT NULL AND p.cancelled_at BETWEEN ? AND ?))`, from, to, from, to);
  const odemeler = await bot.db.all<{ kurye: number; n: number }>(
    "SELECT kurye, SUM(tutar) AS n FROM kurye_odeme WHERE at BETWEEN ? AND ? GROUP BY kurye", from, to);
  const cariler = await bot.db.all<{ hesap: number; n: number }>(
    "SELECT hesap, SUM(tutar) AS n FROM cari_hareket WHERE taraf='kurye' AND at BETWEEN ? AND ? GROUP BY hesap", from, to);

  return hepsi
    .filter((k) => !kuryeId || k.id === kuryeId)
    .map((k) => {
      const kp = paketler.filter((p) => p.courier === k.id);
      const teslim = kp.filter((p) => p.delivered_at && !p.cancelled_at);
      const iptal = kp.filter((p) => p.cancelled_at);
      const km = teslim.reduce((t, p) => t + (parseFloat(String(p.distance_km ?? "0")) || 0), 0);
      const hakedis = teslim.reduce((t, p) => t + sayi(p.courier_fee), 0);
      const sureler = teslim.filter((p) => p.accepted_at).map((p) => (p.delivered_at - p.accepted_at) / 60);
      return {
        id: k.id, name: k.name, phone: k.phone || null, active: !!k.active, online: !!k.online,
        kayit: k.created_at ? Number(k.created_at) : null, cikis: k.pasif_at ? Number(k.pasif_at) : null,
        not: k.admin_not || null,
        teslim: teslim.length, iptal: iptal.length, km: Math.round(km * 10) / 10,
        hakedis, odenen: sayi(odemeler.find((o) => o.kurye === k.id)?.n),
        bakiye: sayi(cariler.find((o) => o.hesap === k.id)?.n),
        ort_dk: sureler.length ? Math.round(sureler.reduce((a, b) => a + b, 0) / sureler.length) : null,
      };
    })
    .sort((a, b) => b.teslim - a.teslim || a.name.localeCompare(b.name, "tr"));
}

/** Restoran analizi: paket/ciro/hakediş/kredi/tahsilat/bakiye/kurye borcu. */
export async function restoranAnaliz(bot: Bot, d: Donem, restoranId?: number): Promise<RestoranSatir[]> {
  const hepsi = await bot.db.all<Account>("SELECT * FROM accounts WHERE role='restoran' AND deleted=0 ORDER BY name");
  const { from, to } = d;
  const paketler = await bot.db.all<any>(
    `SELECT b.owner, p.delivered_at, p.cancelled_at, p.courier_fee, p.payment, p.odeme_bicimi, p.payment_received
       FROM packages p JOIN batches b ON b.id=p.batch WHERE b.owner IS NOT NULL`);
  const cari = await bot.db.all<{ hesap: number; tur: string; n: number }>(
    "SELECT hesap, tur, SUM(tutar) AS n FROM cari_hareket WHERE taraf='restoran' GROUP BY hesap, tur");
  const donemCari = await bot.db.all<{ hesap: number; tur: string; n: number }>(
    "SELECT hesap, tur, SUM(tutar) AS n FROM cari_hareket WHERE taraf='restoran' AND at BETWEEN ? AND ? GROUP BY hesap, tur",
    from, to);

  return hepsi
    .filter((r) => !restoranId || r.id === restoranId)
    .map((r) => {
      const rp = paketler.filter((p) => p.owner === r.id);
      const donem = rp.filter((p) => (p.delivered_at && p.delivered_at >= from && p.delivered_at <= to)
        || (p.cancelled_at && p.cancelled_at >= from && p.cancelled_at <= to));
      const teslim = donem.filter((p) => p.delivered_at && !p.cancelled_at);
      const iptal = donem.filter((p) => p.cancelled_at);
      const hakedis = teslim.reduce((t, p) => t + sayi(p.courier_fee), 0);
      const odenen = teslim.filter((p) => Number(p.payment_received) === 1)
        .reduce((t, p) => t + sayi(p.courier_fee), 0);
      const hareket = cari.filter((c) => c.hesap === r.id);
      const dc = donemCari.filter((c) => c.hesap === r.id);
      const bakiye = hareket.reduce((t, c) => t + sayi(c.n), 0);
      const anlikBorc = teslim
        .filter((p) => String(p.odeme_bicimi || r.odeme_bicimi || "anlik") !== "kredi")
        .reduce((t, p) => t + sayi(p.courier_fee), 0);
      return {
        id: r.id, name: r.name, phone: r.phone || null,
        mod: String(r.odeme_bicimi || "anlik"), limit: sayi(r.kredi_limiti), active: !!r.active,
        kayit: r.created_at ? Number(r.created_at) : null, not: r.admin_not || null,
        paket: donem.length, teslim: teslim.length, iptal: iptal.length,
        hakedis, odenen,
        kredi: dc.filter((c) => c.tur === "kredi").reduce((t, c) => t + sayi(c.n), 0),
        tahsilat: -dc.filter((c) => c.tur !== "kredi").reduce((t, c) => t + sayi(c.n), 0),
        bakiye, kurye_borc: anlikBorc,
      };
    })
    .sort((a, b) => b.paket - a.paket || a.name.localeCompare(b.name, "tr"));
}

/** Dönem çözümleme: ?from=ISO&to=ISO veya hazır aralık (bugun|7|30|tum). */
export function donemCoz(from: string | null, to: string | null, hazir: string | null): Donem {
  const simdi = Math.floor(Date.now() / 1000);
  const gunBas = (t: number) => Math.floor(t / 86400) * 86400;
  if (from || to) {
    const f = from ? Math.floor(new Date(from + "T00:00:00Z").getTime() / 1000) : 0;
    const t = to ? Math.floor(new Date(to + "T23:59:59Z").getTime() / 1000) : simdi;
    return { from: f, to: t };
  }
  if (hazir === "bugun") return { from: gunBas(simdi), to: simdi };
  if (hazir === "7") return { from: gunBas(simdi) - 6 * 86400, to: simdi };
  if (hazir === "30") return { from: gunBas(simdi) - 29 * 86400, to: simdi };
  return { from: 0, to: simdi };
}

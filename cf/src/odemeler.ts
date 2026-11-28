import type { Bot } from "./core";

/**
 * Toplu ödeme işaretleme (tek kaynak).
 *
 * Ödeme konusu paketler = **teslim edilenler** + **iptal olup hakedişi olanlar**
 * (v212 kuralı: iptal hakedişi de restoranın ödemesidir).
 * Yalnızca `payment_received` boş/0 olanlar işaretlenir → tekrar çağrı zararsız (idempotent).
 */
export type OdemeSecim = {
  owner?: number;      // restoran hesabı (verilirse yalnız o restoranın paketleri)
  courier?: number;    // tek kurye
  ids?: number[];      // seçili paketler
  all?: boolean;       // seçim yoksa tüm uygun paketler
  from?: number;       // aralık başlangıcı (unix saniye)
  to?: number;         // aralık bitişi (unix saniye, hariç)
};

const TESLIM_VEYA_IPTAL =
  "(p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0) > 0))";
const ODENMEMIS = "(p.payment_received IS NULL OR p.payment_received=0)";

export async function topluOdeme(bot: Bot, sel: OdemeSecim): Promise<{ ok: boolean; count: number; error?: string }> {
  const kosullar: string[] = [TESLIM_VEYA_IPTAL, ODENMEMIS];
  const params: unknown[] = [];

  if (sel.owner != null) {
    kosullar.push("b.owner=?");
    params.push(sel.owner);
  }
  if (sel.courier != null && sel.courier > 0) {
    kosullar.push("p.courier=?");
    params.push(sel.courier);
  }
  if (sel.from != null && sel.from > 0) {
    kosullar.push("coalesce(p.delivered_at, p.cancelled_at)>=?");
    params.push(sel.from);
  }
  if (sel.to != null && sel.to > 0) {
    kosullar.push("coalesce(p.delivered_at, p.cancelled_at)<?");
    params.push(sel.to);
  }

  let idFiltre = "";
  const ids = (sel.ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 60);
  if (ids.length) {
    idFiltre = ` AND p.id IN (${ids.map(() => "?").join(",")})`;
    params.push(...ids);
  } else if (!sel.all && sel.courier == null) {
    // Ne seçim ne kurye ne "all" → yanlışlıkla hepsini işaretlemeyelim
    return { ok: false, count: 0, error: "Paket seçilmedi." };
  }

  const sql = `UPDATE packages SET payment_received=1 WHERE id IN (
      SELECT p.id FROM packages p JOIN batches b ON b.id=p.batch
      WHERE ${kosullar.join(" AND ")}${idFiltre})`;
  // Db.run() doğrudan değişen satır sayısını döner (meta değil).
  const count = Number((await bot.db.run(sql, ...params)) ?? 0);
  return { ok: true, count };
}
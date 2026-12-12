import type { Bot } from "./core";
import type { Account } from "./types";

/**
 * Cari (ledger) çekirdeği — kredi (ön ödemeli) sistem.
 *
 * Tek defter: `cari_hareket` (taraf = 'restoran' | 'kurye').
 * Bakiye her zaman SUM(tutar) ile hesaplanır; ayrı bakiye kolonu YOK.
 *
 * Kurallar (09.12.2026):
 * - Restoran (kredi modu): teslimde `ucret` −fee → bakiye düşer; limit aşılırsa yeni sipariş bloklanır.
 * - Restoran (anlık modu): teslimde `ucret` −fee; kurye "aldım" derse `odeme` +fee.
 * - Kurye carisine YALNIZ `kaynak='sistem'` (kredi) hakedişleri yazılır.
 *   Anlık (restoran) paketleri kurye carisine hiç yazılmaz → admin ödemesi onları etkilemez.
 * - Idempotans: `tekil` UNIQUE ('ucret:PKG123', 'hakedis:PKG123', 'kredi:<uuid>').
 */

export type Taraf = "restoran" | "kurye";
export type Tur = "kredi" | "ucret" | "odeme" | "duzeltme" | "acilis" | "hakedis" | "kurye_odeme";

export interface HareketGirdi {
  taraf: Taraf;
  hesap: number;
  tur: Tur;
  tutar: number;              // + / −
  paket?: number | null;
  kaynak?: "restoran" | "sistem" | null;
  aciklama?: string | null;
  kim?: number | null;
  tekil?: string | null;
}

/** Hareket yazar. Aynı `tekil` daha önce yazıldıysa sessizce atlar (idempotent). */
export async function hareketYaz(bot: Bot, h: HareketGirdi): Promise<boolean> {
  const simdi = bot.now();
  try {
    await bot.db.run(
      `INSERT INTO cari_hareket(taraf,hesap,tur,tutar,paket,kaynak,aciklama,kim,at,tekil)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      h.taraf, h.hesap, h.tur, Math.round(h.tutar), h.paket ?? null, h.kaynak ?? null,
      h.aciklama ?? null, h.kim ?? null, simdi, h.tekil ?? null,
    );
    return true;
  } catch (e) {
    const m = String((e as Error).message || "");
    if (/UNIQUE/i.test(m)) return false;   // daha önce yazılmış → zararsız
    throw e;
  }
}

export async function bakiye(bot: Bot, taraf: Taraf, hesap: number): Promise<number> {
  const r = await bot.db.first<{ b: number }>(
    "SELECT coalesce(sum(tutar),0) AS b FROM cari_hareket WHERE taraf=? AND hesap=?", taraf, hesap,
  );
  return Number(r?.b ?? 0);
}

/** Kuryenin SİSTEM (kredi) alacağı — admin ödemesi yalnız bunu düşürür. */
export async function kuryeSistemAlacak(bot: Bot, kurye: number): Promise<number> {
  return bakiye(bot, "kurye", kurye);
}

/** Kuryenin RESTORAN (anlık) alacağı — paketlerden okunur, cariye yazılmaz. */
export async function kuryeRestoranAlacak(bot: Bot, kurye: number): Promise<{ adet: number; tutar: number }> {
  const r = await bot.db.first<{ adet: number; tutar: number }>(
    `SELECT count(*) AS adet, coalesce(sum(p.courier_fee),0) AS tutar
     FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
     WHERE p.courier=? AND coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik') <> 'kredi'
       AND (p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0) > 0))
       AND (p.payment_received IS NULL OR p.payment_received=0)`,
    kurye,
  );
  return { adet: Number(r?.adet ?? 0), tutar: Number(r?.tutar ?? 0) };
}

/** Restoranın bakiyesi: negatif = borç (kredi modunda limit kadar). */
export async function restoranBakiye(bot: Bot, restoran: number): Promise<number> {
  return bakiye(bot, "restoran", restoran);
}

/** Kredi modunda sipariş izni: bakiye >= kredi_limiti (limit negatif). */
/**
 * Kredili (sistem ödemeli) restoranda sipariş izni.
 *
 * Kural (12.12.2026): **her** paket gönderiminde bakiye kontrolü yapılır — "ilk paket geçsin"
 * istisnası yoktur. Açık paketlerin ücreti henüz bilinmiyorsa **taban ücret** kadar rezerve edilir:
 *   kullanılabilir = bakiye − açık paket rezervi
 *   izin = kullanılabilir − (yeni paket sayısı × taban) ≥ limit
 */
export async function siparisIzinli(
  bot: Bot, restoran: number, adet = 1,
): Promise<{ ok: boolean; bakiye: number; limit: number; mod: string; rezerv: number; kullanilabilir: number }> {
  const hesap = await bot.db.first<Account>("SELECT * FROM accounts WHERE id=?", restoran);
  const mod = String(hesap?.odeme_bicimi || "anlik");
  const limit = Number(hesap?.kredi_limiti ?? 0);
  if (mod !== "kredi") return { ok: true, bakiye: 0, limit, mod, rezerv: 0, kullanilabilir: 0 };
  const b = await restoranBakiye(bot, restoran);
  const taban = (await bot.tariff())[0];
  const r = await bot.db.first<{ n: number; rezerv: number }>(
    `SELECT count(*) AS n, coalesce(sum(coalesce(p.courier_fee, ?)),0) AS rezerv
       FROM packages p JOIN batches bt ON bt.id=p.batch
      WHERE bt.owner=? AND p.delivered_at IS NULL AND p.cancelled_at IS NULL
        AND coalesce(p.odeme_bicimi,'kredi')='kredi'`, taban, restoran);
  const rezerv = Number(r?.rezerv ?? 0);
  const kullanilabilir = b - rezerv;
  const gerekli = Math.max(1, adet) * taban;
  return { ok: kullanilabilir - gerekli >= limit, bakiye: b, limit, mod, rezerv, kullanilabilir };
}

/** Teslim/iptal anında cari kayıtları (idempotent). */
export async function paketCariYaz(
  bot: Bot,
  pkg: { id: number; owner: number; courier: number | null; courier_fee: number | null; odeme_bicimi?: string | null },
  odemeBicimi: string,
): Promise<void> {
  const fee = Number(pkg.courier_fee ?? 0);
  if (fee <= 0) return;
  const kaynak = odemeBicimi === "kredi" ? "sistem" : "restoran";
  // Restoran borcu (her iki modda da ücret restoranın gideridir)
  await hareketYaz(bot, {
    taraf: "restoran", hesap: pkg.owner, tur: "ucret", tutar: -fee,
    paket: pkg.id, kaynak, aciklama: "teslim ücreti", tekil: `ucret:PKG${pkg.id}`,
  });
  // Kredi modunda kurye hakedişi ADMIN'den → kurye carisine yazılır
  if (kaynak === "sistem" && pkg.courier) {
    await hareketYaz(bot, {
      taraf: "kurye", hesap: pkg.courier, tur: "hakedis", tutar: +fee,
      paket: pkg.id, kaynak: "sistem", aciklama: "kredi paket hakedişi", tekil: `hakedis:PKG${pkg.id}`,
    });
  }
}

/** Anlık modda kurye "ödemeyi aldım" → restoran borcu kapanır. */
export async function anlikOdemeYaz(bot: Bot, pkg: { id: number; owner: number; courier_fee: number | null }): Promise<void> {
  const fee = Number(pkg.courier_fee ?? 0);
  if (fee <= 0) return;
  await hareketYaz(bot, {
    taraf: "restoran", hesap: pkg.owner, tur: "odeme", tutar: +fee,
    paket: pkg.id, kaynak: "restoran", aciklama: "kurye tahsil etti", tekil: `odeme:PKG${pkg.id}`,
  });
}

/**
 * Admin → kurye toplu ödeme. Yalnız SİSTEM alacağından düşer.
 * Tutar sistem alacağından fazla olamaz. Kontrol + yazım tek transaction içinde.
 */
export async function kuryeOde(
  bot: Bot, kurye: number, tutar: number, kim: number | null, not?: string | null,
): Promise<{ ok: boolean; error?: string; kalan?: number; odeme?: number }> {
  const t = Math.round(Number(tutar || 0));
  if (!Number.isFinite(t) || t <= 0) return { ok: false, error: "Tutar geçersiz." };
  const alacak = await kuryeSistemAlacak(bot, kurye);
  if (t > alacak) {
    return { ok: false, error: `Sistem alacağı ${alacak} TL; fazlası ödenemez.`, kalan: alacak };
  }
  const simdi = bot.now();
  const kayit = await bot.db.first<{ id: number }>(
    "INSERT INTO kurye_odeme(kurye,tutar,aciklama,kim,at) VALUES (?,?,?,?,?) RETURNING id",
    kurye, t, not ?? null, kim ?? null, simdi,
  );
  const odemeId = Number(kayit?.id ?? 0);
  await hareketYaz(bot, {
    taraf: "kurye", hesap: kurye, tur: "odeme", tutar: -t, kaynak: "sistem",
    aciklama: not ? `admin ödemesi: ${not}` : "admin ödemesi", kim,
    tekil: odemeId ? `kurye_odeme:${odemeId}` : null,
  });
  return { ok: true, kalan: alacak - t, odeme: odemeId };
}
/**
 * Kurye hakediş ödeme durumu (paket bazlı, TÜRETİLMİŞ).
 *
 * İlke: ayrı "ödendi" kolonu tutmayız; cari defterdeki `odeme` toplamı ile
 * paket hakedişleri FIFO (en eski önce) eşleştirilir.
 *   - Sistem (kredi) paketleri: hakediş sistemden ödenir → FIFO ile kapanır.
 *   - Anlık (elden) paketleri: restoran öder → `payment_received` ile kapanır.
 */
export type HakedisDurum = { odenen: number; toplam: number; kalan: number; kapali: Set<number>; kismi: Map<number, number> };

export async function kuryeHakedisDurum(bot: Bot, kurye: number): Promise<HakedisDurum> {
  const odeme = await bot.db.first<{ t: number }>(
    "SELECT coalesce(sum(-tutar),0) AS t FROM cari_hareket WHERE taraf='kurye' AND hesap=? AND tur='odeme'", kurye);
  const odenen = Math.max(0, Number(odeme?.t ?? 0));
  const paketler = await bot.db.all<{ id: number; fee: number }>(
    `SELECT p.id, coalesce(p.courier_fee,0) AS fee
       FROM packages p
      WHERE p.courier=? AND p.odeme_bicimi='kredi' AND coalesce(p.courier_fee,0) > 0
        AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
      ORDER BY coalesce(p.delivered_at, p.cancelled_at) ASC, p.id ASC`, kurye);
  const toplam = paketler.reduce((a, p) => a + Number(p.fee || 0), 0);
  const kapali = new Set<number>();
  const kismi = new Map<number, number>();
  let kalanPara = odenen;
  for (const p of paketler) {
    const fee = Number(p.fee || 0);
    if (kalanPara >= fee) { kapali.add(p.id); kalanPara -= fee; }
    else if (kalanPara > 0) { kismi.set(p.id, kalanPara); kalanPara = 0; }
  }
  return { odenen, toplam, kalan: Math.max(0, toplam - odenen), kapali, kismi };
}

/** Birden çok kurye için ödeme durumu (rapor ekranları). */
export async function kuryeHakedisDurumToplu(bot: Bot, kuryeler: number[]): Promise<Map<number, HakedisDurum>> {
  const harita = new Map<number, HakedisDurum>();
  for (const k of kuryeler) harita.set(k, await kuryeHakedisDurum(bot, k));
  return harita;
}

/** Yeni bir ödeme yapılırsa hangi paketler kapanır? (önizleme, yazma yok) */
export async function kuryeOdemeOnizleme(bot: Bot, kurye: number, tutar: number) {
  const durum = await kuryeHakedisDurum(bot, kurye);
  const hedef = durum.odenen + Math.max(0, Math.round(Number(tutar) || 0));
  const paketler = await bot.db.all<any>(
    `SELECT p.id, p.number, coalesce(p.delivered_at, p.cancelled_at) AS t, coalesce(p.courier_fee,0) AS fee,
            r.name AS restoran
       FROM packages p JOIN batches b ON b.id=p.batch JOIN accounts r ON r.id=b.owner
      WHERE p.courier=? AND p.odeme_bicimi='kredi' AND coalesce(p.courier_fee,0) > 0
        AND (p.delivered_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
      ORDER BY coalesce(p.delivered_at, p.cancelled_at) ASC, p.id ASC`, kurye);
  let biriken = durum.odenen;
  const kapanan = [];
  for (const p of paketler) {
    const fee = Number(p.fee || 0);
    if (biriken >= fee) { kapanan.push({ id: p.id, no: p.number, restoran: p.restoran, tutar: fee, tarih: p.t, durum: "kapali" }); biriken -= fee; }
    else if (biriken + Math.max(0, hedef - durum.odenen) > 0 && hedef > durum.odenen && biriken < fee) {
      const eklenen = hedef - durum.odenen;
      kapanan.push({ id: p.id, no: p.number, restoran: p.restoran, tutar: fee, tarih: p.t, durum: eklenen >= fee ? "kapali" : "kismi" });
      break;
    }
  }
  return { alacak: durum.toplam - durum.odenen, kalan: Math.max(0, durum.toplam - hedef), kapanan };
}

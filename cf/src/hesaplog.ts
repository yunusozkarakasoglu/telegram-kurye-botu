import type { Bot } from "./core";

/** Hesap yaşam döngüsü kaydı: oluşturma, aktif/pasif, güncelleme, not, kredi, ödeme. */
export type HesapLog = { id: number; hesap: number; tur: string; aciklama: string | null; kim: number | null; at: number };

export async function logYaz(bot: Bot, hesap: number, tur: string, aciklama: string, kim?: number | null): Promise<void> {
  await bot.db.run("INSERT INTO hesap_log(hesap, tur, aciklama, kim, at) VALUES (?,?,?,?,?)",
    hesap, tur, aciklama, kim ?? null, bot.nowF());
}

export function loglar(bot: Bot, hesap: number, limit = 60): Promise<HesapLog[]> {
  return bot.db.all<HesapLog>(
    "SELECT * FROM hesap_log WHERE hesap=? ORDER BY at DESC, id DESC LIMIT ?", hesap, Math.min(200, Math.max(1, limit)));
}

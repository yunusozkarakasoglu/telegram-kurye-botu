/* Yönetici sipariş iptali — restoran/kurye iptaliyle aynı hakediş kuralı (`ops.cancelEarning`). */
import type { Bot } from "./core";
import { cancelEarning } from "./ops";

export async function cancelPackageAdmin(bot: Bot, id: number, reason: string, adminId: number):
  Promise<{ ok: boolean; error?: string; fee?: number }> {
  const pk = await bot.packages("p.id=?", [id]);
  const pkg = pk[0];
  if (!pkg) return { ok: false, error: "Paket bulunamadı." };
  if (pkg.cancelled_at || pkg.delivered_at) return { ok: false, error: "Paket açık değil." };

  // Yönetici iptali: hakediş kuralı restoran gibi (alınmadı 0, <10 dk 0, 10+ dk taban)
  const hesap = await cancelEarning(bot, pkg, "restoran");
  const fee = hesap.minutes == null ? null : hesap.fee;
  await bot.db.run(
    // NOT: `cancelled_by_role` gerçek kolon değil (SELECT'te x.role AS alias) → yazılmaz.
    `UPDATE packages SET cancelled_at=?, cancel_reason=?, cancelled_by=?,
       courier_fee=?, incoming=0, incoming_from=NULL, incoming_at=NULL WHERE id=?`,
    bot.now(), reason, adminId, fee, id);
  if (fee && Number(fee) > 0) {
    const sahip = await bot.db.first<{ odeme_bicimi?: string | null }>(
      "SELECT odeme_bicimi FROM accounts WHERE id=?", pkg.owner);
    const mod = String(pkg.odeme_bicimi || sahip?.odeme_bicimi || "anlik");
    const { paketCariYaz } = await import("./cari");
    await paketCariYaz(bot, { ...pkg, courier_fee: Number(fee), odeme_bicimi: mod }, mod);
  }
  await bot.db.run("DELETE FROM pending_distance WHERE package=?", id);
  await bot.db.run("DELETE FROM reservations WHERE package=?", id);
  await bot.db.run("DELETE FROM claim_offers WHERE package=?", id);
  if (pkg.courier && !pkg.picked_up_at) await bot.db.run("UPDATE accounts SET locked=0 WHERE id=?", pkg.courier);
  return { ok: true, fee: fee ?? 0 };
}

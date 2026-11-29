#!/usr/bin/env python3
"""Kota / veri hacmi raporu — haftalık bakış.

D1 tarafını ölçer (tablo satırları, son 7 gün hacmi, kuyruk sağlığı, budama zamanı).
Worker istek/CPU metrikleri Cloudflare panosundan okunur (token kapsamı dışında);
bu araç "veri büyümesi kontrolde mi?" sorusunu yanıtlar.

Kullanım:
  python3 tools/kota-raporu.py            # yerel D1
  python3 tools/kota-raporu.py --canli    # canlı D1 (salt okunur)
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
CF = KOK / "cf"

SORGU = """
SELECT
  (SELECT count(*) FROM packages) AS paket,
  (SELECT count(*) FROM batches) AS siparis,
  (SELECT count(*) FROM accounts) AS hesap,
  (SELECT count(*) FROM package_events) AS olay,
  (SELECT count(*) FROM app_logs) AS log,
  (SELECT count(*) FROM notify_outbox WHERE state='new') AS kuyruk,
  (SELECT count(*) FROM notify_outbox WHERE state='dead') AS olu,
  (SELECT count(*) FROM idempotency) AS idem,
  (SELECT count(*) FROM assign_codes WHERE state='pending') AS atama,
  (SELECT count(*) FROM packages p JOIN batches b ON b.id=p.batch
     WHERE b.created_at >= strftime('%s','now') - 7*86400) AS hafta_paket,
  (SELECT count(*) FROM packages WHERE cancelled_at IS NOT NULL
     AND cancelled_at >= strftime('%s','now') - 7*86400) AS hafta_iptal,
  (SELECT count(*) FROM packages WHERE delivered_at IS NOT NULL
     AND delivered_at >= strftime('%s','now') - 7*86400) AS hafta_teslim,
  (SELECT coalesce(max(at),0) FROM package_events) AS son_olay,
  (SELECT coalesce(value,0) FROM settings WHERE key='last_prune') AS son_budama
"""

ESIK = {  # uyarı eşikleri (aşılırsa satır kırmızı işaretlenir)
    "olu": (1, "ölü bildirim kuyruğu (Tanılama'dan tekrar dene)"),
    "olay": (500_000, "package_events büyüdü (budama çalışıyor mu?)"),
    "log": (200_000, "app_logs büyüdü (budama çalışıyor mu?)"),
    "kuyruk": (500, "bildirim kuyruğu birikiyor"),
}


def sql(sorgu: str, canli: bool) -> dict:
    komut = ["npx", "wrangler", "d1", "execute", "kurye-db", "--json",
             "--remote" if canli else "--local", "--command", sorgu]
    r = subprocess.run(komut, cwd=CF, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"D1 hatası:\n{r.stdout}\n{r.stderr}")
    try:
        return (json.loads(r.stdout)[0].get("results") or [{}])[0]
    except (json.JSONDecodeError, IndexError, AttributeError):
        return {}


def main() -> int:
    canli = "--canli" in sys.argv
    d = sql(SORGU, canli)
    print(f"== KOTA RAPORU · {'CANLI' if canli else 'yerel'} ==\n")
    print(f"  paket          : {d.get('paket'):>9,}")
    print(f"  sipariş        : {d.get('siparis'):>9,}")
    print(f"  hesap          : {d.get('hesap'):>9,}")
    print(f"  package_events : {d.get('olay'):>9,}")
    print(f"  app_logs       : {d.get('log'):>9,}")
    print(f"  idempotency    : {d.get('idem'):>9,}")
    print(f"  bekleyen atama : {d.get('atama'):>9,}")
    print(f"\n  Son 7 gün → paket {d.get('hafta_paket')} · teslim {d.get('hafta_teslim')} · iptal {d.get('hafta_iptal')}")
    print(f"  Bildirim kuyruğu: yeni {d.get('kuyruk')} · ölü {d.get('olu')}")

    uyarilar = []
    for alan, (esik, mesaj) in ESIK.items():
        if int(d.get(alan) or 0) > esik:
            uyarilar.append(f"  ⚠ {mesaj}: {d.get(alan)} (eşik {esik})")
    print()
    print("\n".join(uyarilar) if uyarilar else "  ✔ Tüm eşikler normal")
    print("\n  Not: Worker istek/CPU metrikleri Cloudflare panosundan okunur.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
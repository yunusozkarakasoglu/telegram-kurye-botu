#!/usr/bin/env python3
"""Açılış bakiyesi göçü — kredi (ön ödemeli) cari sistemi.

Mevcut ÖDENMEMİŞ paketleri (payment_received=0, teslim/iptal hakedişli) restoran carisine
`acilis` hareketi olarak **borç** yazar. Idempotenttir: her restoran için
`tekil = acilis:<restoran>` daha önce yazıldıysa atlar.

Kullanım:
    python3 tools/cari-acilis.py --dry-run     # sadece rapor
    python3 tools/cari-acilis.py               # canlıya yaz (wrangler --remote)
    python3 tools/cari-acilis.py --local       # yerel D1
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

CF = Path(__file__).resolve().parent.parent / "cf"


def sql(sorgu: str, remote: bool = True) -> list[dict]:
    komut = ["npx", "wrangler", "d1", "execute", "kurye-db", "--command", sorgu]
    if remote:
        komut.insert(4, "--remote")
    s = subprocess.run(komut, cwd=CF, capture_output=True, text=True)
    if s.returncode != 0:
        sys.exit(f"D1 hatası:\n{s.stdout}\n{s.stderr}")
    try:
        veri = json.loads(s.stdout[s.stdout.index("[") :])
        return (veri[0].get("results") or []) if veri else []
    except Exception:
        return []


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--local", action="store_true")
    a = ap.parse_args()
    remote = not a.local

    # 1) Zaten açılış yazılmış restoranlar
    yazilan = {int(r["hesap"]) for r in sql(
        "SELECT hesap FROM cari_hareket WHERE tur='acilis' AND taraf='restoran'", remote)}

    # 2) Ödenmemiş paket toplamları (restoran bazında)
    satirlar = sql("""
        SELECT bt.owner AS restoran,
               coalesce(sum(CASE WHEN p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0)>0)
                                 THEN coalesce(p.courier_fee,0) ELSE 0 END),0) AS borc,
               count(*) AS adet
        FROM packages p JOIN batches bt ON bt.id=p.batch
        WHERE (p.delivered_at IS NOT NULL OR (p.cancelled_at IS NOT NULL AND coalesce(p.courier_fee,0)>0))
          AND (p.payment_received IS NULL OR p.payment_received=0)
        GROUP BY bt.owner
        ORDER BY borc DESC
    """, remote)

    if not satirlar:
        print("Aktarılacak açık borç yok.")
        return

    toplam = 0
    yazilacak = 0
    for r in satirlar:
        restoran = int(r["restoran"])
        borc = int(r["borc"] or 0)
        adet = int(r["adet"] or 0)
        if borc <= 0 or restoran <= 0:
            continue   # owner=0 = sahipsiz/fikstür verisi
        toplam += borc
        atlandi = restoran in yazilan
        print(f"  restoran {restoran}: {adet} paket · {borc} TL" + ("  [zaten yazılmış, atlanır]" if atlandi else ""))
        if atlandi:
            continue
        yazilacak += 1
        if not a.dry_run:
            sql(f"""INSERT INTO cari_hareket(taraf,hesap,tur,tutar,paket,kaynak,aciklama,kim,at,tekil)
                    VALUES ('restoran',{restoran},'acilis',{-borc},NULL,'restoran',
                            'açılış: devir ödenmemiş paketler',NULL,{__import__('time').time()},'acilis:{restoran}')""", remote)

    print(f"\nToplam açık borç: {toplam} TL · {'yazılacak restoran: ' + str(yazilacak) if not a.dry_run else 'DRY-RUN (yazılmadı)'}")


if __name__ == "__main__":
    main()
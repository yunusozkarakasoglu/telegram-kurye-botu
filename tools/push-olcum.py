#!/usr/bin/env python3
"""Bildirim kanalı ölçümü — push gecikmesi ve kanal durumu.

    python3 tools/push-olcum.py                       # kanal durumu
    python3 tools/push-olcum.py --hesap 910003        # o hesaba test bildirimi + gecikme
    python3 tools/push-olcum.py --base https://panel.packonexpress.com --hesap 910003
"""
from __future__ import annotations

import argparse
import json
import statistics
import time
import urllib.error
import urllib.request

ADMIN_TEL, ADMIN_PIN = "6005170703", "1234"


def cagir(base: str, method: str, path: str, body: dict | None = None, token: str | None = None):
    r = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, method=method)
    r.add_header("Content-Type", "application/json")
    r.add_header("User-Agent", "push-olcum/1.0")
    if token:
        r.add_header("X-Login-Token", token)
    try:
        with urllib.request.urlopen(r, timeout=45) as y:
            return json.loads(y.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return {"_status": e.code, **json.loads(e.read().decode() or "{}")}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8787")
    ap.add_argument("--hesap", type=int, default=0)
    ap.add_argument("--tekrar", type=int, default=3)
    a = ap.parse_args()
    base = a.base.rstrip("/")

    ad = cagir(base, "POST", "/api/giris", {"phone": ADMIN_TEL, "pin": ADMIN_PIN})
    if not ad.get("token"):
        print("yönetici girişi başarısız:", ad)
        return 1

    durum = cagir(base, "GET", "/api/yonetim/bildirim-durum", token=ad["token"])
    print("kanallar:", json.dumps(durum.get("kanallar"), ensure_ascii=False))
    print("cihazlar :", json.dumps(durum.get("platformlar"), ensure_ascii=False))
    print("toplam   :", json.dumps(durum.get("toplam"), ensure_ascii=False))
    for s in durum.get("son") or []:
        print("  son:", s.get("message"))

    if not a.hesap:
        return 0

    sureler, push_toplam = [], 0
    for i in range(a.tekrar):
        t0 = time.time()
        r = cagir(base, "POST", "/api/yonetim/bildirim-test",
                  {"account": a.hesap, "metin": f"Ölçüm {i + 1}"}, token=ad["token"])
        ms = (time.time() - t0) * 1000
        sureler.append(ms)
        sonuc = r.get("sonuc") or {}
        push_toplam += int(sonuc.get("push") or 0)
        print(f"  deneme {i + 1}: push={sonuc.get('push')} telegram={sonuc.get('telegram')} "
              f"sunucu={sonuc.get('ms')}ms uçtan={round(ms)}ms")

    if sureler:
        print(f"\nÖZET · push gönderilen: {push_toplam}/{a.tekrar} · "
              f"p50={round(statistics.median(sureler))}ms · max={round(max(sureler))}ms")
    return 0 if push_toplam else 2


if __name__ == "__main__":
    raise SystemExit(main())

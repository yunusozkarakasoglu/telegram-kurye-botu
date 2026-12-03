#!/usr/bin/env python3
"""Çoklu kullanıcı / saha yük testi — 10 restoran + 20 kurye + 1 yönetici.

    python3 tests-e2e/coklu.py --kur                 # hesapları kur (staging/yerel)
    python3 tests-e2e/coklu.py                       # S1 + S2 + S5 + S7 çalıştır
    python3 tests-e2e/coklu.py --base URL            # staging vb.
    python3 tests-e2e/coklu.py --paket 100 --json    # parametreler

Canlıda çalıştırılmaz (test hesapları ve yük oluşturur).
"""
from __future__ import annotations

import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ADMIN_TEL = "6005170703"
PIN = "1234"
REST_SAYI, KURYE_SAYI = 10, 20


class Hata(Exception):
    pass


class Api:
    def __init__(self, base: str, zaman_asimi: int = 90) -> None:
        self.base = base.rstrip("/")
        self.zaman_asimi = zaman_asimi

    def cagir(self, method: str, path: str, body: dict | None = None, token: str | None = None):
        veri = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(self.base + path, data=veri, method=method)
        r.add_header("Content-Type", "application/json")
        r.add_header("User-Agent", "kurye-yuk-testi/1.0")   # Cloudflare varsayılan python UA engelini aş
        if token:
            r.add_header("X-Login-Token", token)
        for deneme in range(4):
            try:
                with urllib.request.urlopen(r, timeout=self.zaman_asimi) as y:
                    return json.loads(y.read().decode() or "{}")
            except urllib.error.HTTPError as e:
                govde = e.read().decode()
                if e.code == 429 and deneme < 3:
                    time.sleep(2.5)          # rate limit → bekle, tekrar
                    continue
                try:
                    j = json.loads(govde or "{}")
                except json.JSONDecodeError:
                    j = {}
                j["_status"] = e.code
                return j
            except Exception as e:  # noqa: BLE001
                if deneme < 3:
                    time.sleep(1)
                    continue
                raise Hata(f"{method} {path}: {e}") from e
        return {}

    def giris(self, tel: str) -> dict:
        g = self.cagir("POST", "/api/giris", {"phone": tel, "pin": PIN})
        if not g.get("token"):
            raise Hata(f"giriş başarısız {tel}: {g}")
        # yeni hesap: ilk girişte PIN değişimi zorunlu → aynı PIN'e "değiştir"
        if g.get("pin_must_change"):
            self.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": PIN}, token=g["token"])
            g = self.cagir("POST", "/api/giris", {"phone": tel, "pin": PIN})
        # sunucu PIN'i doğruladıysa pin_token döner → ikinci PBKDF2 çağrısı yok
        if g.get("pin_token"):
            pin = g["pin_token"]
        else:
            pin = self.cagir("POST", "/api/pin/dogrula", {"pin": PIN}, token=g["token"]).get("token")
        return {"kimlik": g["id"], "ad": g["name"], "rol": g["role"], "token": g["token"], "pin": pin}


def rest_tel(i: int) -> str:
    return f"0506{100000 + i:06d}"


def kurye_tel(i: int) -> str:
    return f"0505{200000 + i:06d}"


def kur(api: Api) -> dict:
    ad = api.giris(ADMIN_TEL)
    bolge = f"Yük Bölgesi {time.strftime('%H%M')}"
    rb = api.cagir("POST", "/api/yonetim/bolge", {"name": bolge}, token=ad["token"])
    yapilan = {"bolge": bolge, "bolge_ok": rb.get("ok") or rb.get("_status") == 409, "restoran": [], "kurye": []}
    for i in range(1, REST_SAYI + 1):
        r = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "restoran", "name": f"Yük Restoran {i:02d}", "contact_name": f"Yetkili {i}",
            "phone": rest_tel(i), "pin": PIN,
        }, token=ad["token"])
        yapilan["restoran"].append({"tel": rest_tel(i), "ok": r.get("ok") or r.get("_status") == 409})
    for i in range(1, KURYE_SAYI + 1):
        r = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "kurye", "name": f"Yük Kurye {i:02d}", "phone": kurye_tel(i), "pin": PIN,
        }, token=ad["token"])
        yapilan["kurye"].append({"tel": kurye_tel(i), "ok": r.get("ok") or r.get("_status") == 409})
    return yapilan


def yuzdelik(veri: list[float], p: float) -> float:
    if not veri:
        return 0.0
    s = sorted(veri)
    k = max(0, min(len(s) - 1, int(round((p / 100) * (len(s) - 1)))))
    return round(s[k], 1)


def s1_giris(api: Api) -> dict:
    teller = [ADMIN_TEL] + [rest_tel(i) for i in range(1, REST_SAYI + 1)] + [kurye_tel(i) for i in range(1, KURYE_SAYI + 1)]
    sureler: list[float] = []
    hatalar = 0

    def bir(tel: str) -> None:
        nonlocal hatalar
        t0 = time.time()
        try:
            api.giris(tel)
            sureler.append((time.time() - t0) * 1000)
        except Hata:
            hatalar += 1

    with ThreadPoolExecutor(max_workers=15) as havuz:
        list(havuz.map(bir, teller))
    return {"hesap": len(teller), "basarili": len(sureler), "hata": hatalar,
            "p50_ms": yuzdelik(sureler, 50), "p95_ms": yuzdelik(sureler, 95), "max_ms": round(max(sureler or [0]), 1)}


def bosalt(api: Api, kuryeler: list[dict]) -> int:
    """Kuryelerin üzerindeki paketleri kapat (km + teslim) — test tekrar edilebilir olsun."""
    kapatilan = 0
    for k in kuryeler:
        d = api.cagir("GET", "/api/durum?mine=1", token=k["token"])
        for p in ((d.get("mine") or {}).get("packages") or []):
            pid = p.get("id")
            if p.get("distance_km") is None:
                api.cagir("POST", f"/api/paket/{pid}/km", {"km": 3}, token=k["token"])
            if api.cagir("POST", f"/api/paket/{pid}/teslim", {"paid": True}, token=k["token"]).get("ok"):
                kapatilan += 1
    return kapatilan


def s2_siparis(api: Api, paket_adedi: int, oturumlar: dict, es_zamanli: int = 5) -> dict:
    admin = oturumlar["admin"]
    bolgeler = api.cagir("GET", "/api/yonetim/bolgeler", token=admin["token"]).get("regions") or ["Merkez"]
    bolge = bolgeler[0] if isinstance(bolgeler[0], str) else (bolgeler[0].get("name") or "Merkez")
    restler = oturumlar["restoran"]

    hatalar: list[str] = []

    def siparis(rest: dict) -> int:
        adet = max(1, paket_adedi // len(restler))
        try:
            talep = api.cagir("POST", "/api/restoran/talep", {"packages": [
                {"region": bolge, "payment": "Nakit", "note": "yük", "distance_km": 3.5, "fee": 120}
                for _ in range(adet)]}, token=rest["token"])
        except Hata as e:
            hatalar.append(f"timeout:{str(e)[:40]}")
            return 0
        if talep.get("_status"):
            hatalar.append(f"{talep.get('_status')}:{talep.get('code')}")
        return int(talep.get("count") or 0)

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=max(2, es_zamanli)) as havuz:
        olusan = sum(havuz.map(siparis, restler))
    siparis_ms = (time.time() - t0) * 1000

    kuryeler = oturumlar["kurye"]
    onceki = bosalt(api, kuryeler)            # önceki turdan kalan yükü kapat
    for k in kuryeler:                       # hepsi çevrimiçi
        api.cagir("POST", "/api/durum", {"status": "online"}, token=k["token"])

    sureler: list[float] = []
    alinan: dict[int, set[int]] = {k["kimlik"]: set() for k in kuryeler}

    def kap(k: dict) -> None:
        for _ in range(12):                  # limit dolana kadar dene
            havuz = api.cagir("GET", "/api/durum?mine=1", token=k["token"])
            pool = havuz.get("pool") or {}
            liste = pool.get("packages") if isinstance(pool, dict) else pool
            ids = [p.get("id") for p in (liste or []) if isinstance(p, dict)][:3]
            if not ids:
                return
            t0i = time.time()
            r = api.cagir("POST", "/api/kabul", {"ids": ids}, token=k["token"])
            if r.get("_status") in (409, 429):
                time.sleep(1.0)
                continue
            for p in (r.get("accepted") or []):
                alinan[k["kimlik"]].add(int(p["id"] if isinstance(p, dict) else p))
            if r.get("_status") is None:
                sureler.append((time.time() - t0i) * 1000)

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=max(2, es_zamanli)) as havuz:
        list(havuz.map(kap, kuryeler))
    kabul_ms = (time.time() - t0) * 1000

    tum: list[int] = [p for s in alinan.values() for p in s]
    cift = len(tum) - len(set(tum))
    # sunucudaki gerçek atama sayısı
    saha = api.cagir("GET", "/api/yonetim/saha", token=admin["token"])
    atanmis = len((saha.get("couriers") or []))
    return {"onceki_kapatilan": onceki, "paket_olusan": olusan, "siparis_hatalari": hatalar[:6], "siparis_hata_sayisi": len(hatalar), "siparis_suresi_ms": round(siparis_ms, 0),
            "kabul_sureleri": len(sureler), "cift_atama": cift,
            "atanan_paket": len(set(tum)), "p50_ms": yuzdelik(sureler, 50), "p95_ms": yuzdelik(sureler, 95),
            "kabul_toplam_ms": round(kabul_ms, 0), "saha_kurye": atanmis}


def s5_vardiya(api: Api, oturumlar: dict) -> dict:
    admin = oturumlar["admin"]
    k = oturumlar["kurye"][0]
    sonuc = {}
    api.cagir("PUT", "/api/yonetim/vardiya/ayar", {"aktif": 1}, token=admin["token"])
    time.sleep(1.2)
    r = api.cagir("POST", "/api/durum", {"status": "online"}, token=k["token"])
    sonuc["vardiyasiz_online_status"] = r.get("_status")
    r2 = api.cagir("POST", "/api/kabul", {"ids": [1]}, token=k["token"])
    sonuc["vardiyasiz_kabul_status"] = r2.get("_status")
    api.cagir("PUT", "/api/yonetim/vardiya/ayar", {"aktif": 0}, token=admin["token"])
    time.sleep(1.2)
    sonuc["kural_kapatildi"] = api.cagir("POST", "/api/durum", {"status": "online"}, token=k["token"]).get("_status") is None
    return sonuc


def s7_panel(api: Api, oturumlar: dict) -> dict:
    admin = oturumlar["admin"]
    uclar = ["/api/yonetim/saha", "/api/yonetim/kuryeler", "/api/yonetim/restoranlar",
             "/api/yonetim/rapor?range=today", "/api/yonetim/kuyruk"]
    sureler: dict[str, list[float]] = {u: [] for u in uclar}
    for _ in range(3):
        for u in uclar:
            t0 = time.time()
            api.cagir("GET", u, token=admin["token"])
            sureler[u].append((time.time() - t0) * 1000)
    return {u.split("/")[-1].split("?")[0]: {"p50_ms": yuzdelik(v, 50), "max_ms": round(max(v), 0)} for u, v in sureler.items()}


def oturumlari_al(api: Api) -> dict:
    return {
        "admin": api.giris(ADMIN_TEL),
        "restoran": [api.giris(rest_tel(i)) for i in range(1, REST_SAYI + 1)],
        "kurye": [api.giris(kurye_tel(i)) for i in range(1, KURYE_SAYI + 1)],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8787")
    ap.add_argument("--kur", action="store_true", help="hesapları oluştur")
    ap.add_argument("--paket", type=int, default=100)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--es", type=int, default=5, help="eşzamanlı istek (yerelde 5, staging 10-15)")
    a = ap.parse_args()
    api = Api(a.base)
    rapor: dict = {"base": api.base, "zaman": time.strftime("%Y-%m-%d %H:%M:%S")}

    if a.kur:
        print("kurulum:", json.dumps(kur(api), ensure_ascii=False))
    o = oturumlari_al(api)
    print(f"oturum: 1 yönetici · {len(o['restoran'])} restoran · {len(o['kurye'])} kurye")

    rapor["S1_giris"] = s1_giris(api)
    print("S1 giriş:", rapor["S1_giris"])
    rapor["S2_siparis"] = s2_siparis(api, a.paket, o, a.es)
    print("S2 sipariş/kabul:", rapor["S2_siparis"])
    rapor["S5_vardiya"] = s5_vardiya(api, o)
    print("S5 vardiya bloğu:", rapor["S5_vardiya"])
    rapor["S7_panel"] = s7_panel(api, o)
    print("S7 panel:", rapor["S7_panel"])

    rapor["kabul"] = {
        "cift_atama_0": rapor["S2_siparis"]["cift_atama"] == 0,
        "p95_700ms_alti": rapor["S2_siparis"]["p95_ms"] < 700,
        "giris_p95_400ms_alti": rapor["S1_giris"]["p95_ms"] < 400,
        "vardiya_blogu_calisti": rapor["S5_vardiya"].get("vardiyasiz_online_status") == 409,
        "kural_kapatildi": rapor["S5_vardiya"].get("kural_kapatildi") is True,
    }
    if a.json:
        print(json.dumps(rapor, ensure_ascii=False, indent=2))
    return 0 if all(rapor["kabul"].values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())

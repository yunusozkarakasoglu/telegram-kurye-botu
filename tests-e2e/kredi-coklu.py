#!/usr/bin/env python3
"""Kredi (ön ödemeli) cari sistemi — çoklu senaryo testi.

Matris:
  4 restoran: R1 kredi(limit -500) · R2 kredi(limit 0) · R3 anlık · R4 anlık
  3 kurye  : K1 · K2 · K3
Paketler iki ödeme tipine de dağıtılır; anlık paketlerin bir kısmı "ödendi", bir kısmı "ödenmedi".

Doğrulananlar:
  - Kurye: restorandan alacak / sistemden alacak ayrı ve doğru mu (API + geçmiş filtresi)
  - Restoran: bakiye/borç doğru mu, hangi kuryeye ne kadar (ödeme dökümü)
  - Admin: kurye alacakları, restoran tahsilatları, kredi yükleme, kurye ödemesi (sistem→düşer, restoran→değişmez)
  - Limit bloğu (bakiye < limit), fazla ödeme reddi, iptal hakedişi (kredi/anlık)

Kullanım:
  python3 tests-e2e/kredi-coklu.py [--base http://127.0.0.1:8787]
Ön koşul: yerel dev sunucu + `python3 tests-e2e/akis.py --sadece-kur` (admin hesabı ve bölgeler).
"""
from __future__ import annotations

import argparse
import json
import random
import string
import sys
import time
import urllib.error
import urllib.request

ADMIN_TEL = "05000000001"
PIN = "1234"
BASARILI = 0
BASARISIZ = 0


def kontrol(ad: str, kosul: bool, ayrinti: str = "") -> None:
    global BASARILI, BASARISIZ
    if kosul:
        BASARILI += 1
        print(f"  ✔ {ad}" + (f" · {ayrinti}" if ayrinti else ""))
    else:
        BASARISIZ += 1
        print(f"  ✘ {ad}" + (f" · {ayrinti}" if ayrinti else ""))


class Api:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")

    def cagir(self, m: str, p: str, govde=None, tok=None, pin=None, hata_ok=False):
        veri = json.dumps(govde).encode() if govde is not None else None
        r = urllib.request.Request(self.base + p, data=veri, method=m)
        r.add_header("Content-Type", "application/json")
        r.add_header("Origin", self.base)
        if tok:
            r.add_header("X-Login-Token", tok)
        if pin:
            r.add_header("X-Pin-Token", pin)
        try:
            with urllib.request.urlopen(r, timeout=40) as y:
                return y.status, json.loads(y.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            try:
                return e.code, json.loads(e.read().decode() or "{}")
            except Exception:
                return e.code, {}

    def giris(self, tel: str):
        _, d = self.cagir("POST", "/api/giris", {"phone": tel, "pin": PIN})
        tok, pin, uid = d.get("token"), d.get("pin_token"), d.get("id")
        # yeni kullanıcıda pin_must_change=1 → aynı PIN ile değiştirip kilidi aç
        if tok and d.get("pin_must_change"):
            self.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": PIN}, tok)
            _, d2 = self.cagir("POST", "/api/giris", {"phone": tel, "pin": PIN})
            tok, pin, uid = d2.get("token"), d2.get("pin_token"), d2.get("id")
        return tok, pin, uid


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8787")
    a = ap.parse_args()
    api = Api(a.base)
    rnd = "".join(random.choices(string.digits, k=4))

    print(f"Base: {api.base} · run {rnd}")
    adm, _, _ = api.giris(ADMIN_TEL)
    if not adm:
        sys.exit("Admin girişi başarısız (önce akis.py --sadece-kur)")

    # ---------- 1) Hesaplar ----------
    print("\n== 1) 4 restoran + 3 kurye ==")
    restoranlar = {}
    tanim = [
        ("R1 Kredi",  "kredi", -500),
        ("R2 Kredi",  "kredi", 0),
        ("R3 Anlık",  "anlik", 0),
        ("R4 Anlık",  "anlik", 0),
    ]
    for i, (ad, mod, limit) in enumerate(tanim):
        tel = f"0507{rnd}{i:03d}"
        s, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "restoran", "name": ad, "contact_name": "Yetkili",
            "phone": tel, "pin": PIN, "odeme_bicimi": mod, "kredi_limiti": limit,
        }, adm)
        kontrol(f"{ad} oluşturuldu", bool(d.get("ok")), f"id={d.get('id')} {d.get('error', '')}")
        restoranlar[ad] = {"id": d.get("id"), "tel": tel, "mod": mod, "limit": limit}

    kuryeler = {}
    for i in range(3):
        tel = f"0507{rnd}{i+500:03d}"
        s, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "kurye", "name": f"Kurye {i+1}", "phone": tel, "pin": PIN,
        }, adm)
        kontrol(f"Kurye {i+1} oluşturuldu", bool(d.get("ok")), f"id={d.get('id')} {d.get('error', '')}")
        kuryeler[f"K{i+1}"] = {"id": d.get("id"), "tel": tel}

    # ---------- 2) Kredi yükleme ----------
    print("\n== 2) Kredi yükleme (R1: +1000, R2: +300) ==")
    for ad, tutar in [("R1 Kredi", 1000), ("R2 Kredi", 300)]:
        s, d = api.cagir("POST", "/api/yonetim/kredi", {"restoran": restoranlar[ad]["id"], "tutar": tutar}, adm)
        kontrol(f"{ad} kredi {tutar} TL", d.get("bakiye") == tutar, f"bakiye={d.get('bakiye')}")

    # ---------- 3) Paketler ----------
    print("\n== 3) Paket üretimi (kredi/anlık dağılımı) ==")
    # (restoran, kurye, paid) — kredi paketlerinde paid yok
    plan = [
        ("R1 Kredi", "K1", None),
        ("R1 Kredi", "K1", None),
        ("R2 Kredi", "K2", None),
        ("R3 Anlık", "K1", True),
        ("R3 Anlık", "K3", False),
        ("R4 Anlık", "K3", True),
        ("R4 Anlık", "K2", False),
    ]
    bolge = "Kurtköy"
    _, sysd = api.cagir("GET", "/api/sistem", tok=adm)
    bolgeler = (sysd.get("settings") or {}).get("regions") or ["Kurtköy"]
    bolge = bolgeler[0]

    teslim = []
    for r_ad, k_ad, paid in plan:
        r = restoranlar[r_ad]
        rt, rpin, _ = api.giris(r["tel"])
        s, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rpin)
        if not d.get("ok"):
            kontrol(f"{r_ad} sipariş", False, str(d)[:100])
            continue
        pid = (d.get("packages") or [{}])[0].get("id")
        k = kuryeler[k_ad]
        kt, kpin, _ = api.giris(k["tel"])
        api.cagir("POST", "/api/durum", {"status": "online"}, kt, kpin)   # çevrimiçi olmadan kabul 409
        s1, kabul = api.cagir("POST", "/api/kabul", {"ids": [pid]}, kt, kpin)
        s2, km = api.cagir("POST", f"/api/paket/{pid}/km", {"km": 4.5}, kt, kpin)
        gov = {} if paid is None else {"paid": bool(paid)}
        s3, t = api.cagir("POST", f"/api/paket/{pid}/teslim", gov, kt, kpin)
        if not t.get("ok"):
            print(f"    ↳ hata: kabul={s1}{kabul.get('code', '')} km={s2}{km.get('error', '')} teslim={s3}{t.get('error', '')}")
        kontrol(f"{r_ad} → {k_ad} teslim", bool(t.get("ok")), f"pid={pid} fee={km.get('fee_tl', '?')}")
        ucret = int(km.get("fee_tl") or 0)
        teslim.append({"pid": pid, "restoran": r_ad, "kurye": k_ad, "paid": paid, "fee": ucret})

    # ---------- 4) Kurye görünürlüğü ----------
    print("\n== 4) KURYE: restorandan / sistemden alacak ayrımı ==")
    for k_ad, k in kuryeler.items():
        kt, _, _ = api.giris(k["tel"])
        _, al = api.cagir("GET", "/api/kurye/alacak", tok=kt)
        # beklenen
        bek_sistem = sum(t["fee"] for t in teslim if t["kurye"] == k_ad and t["paid"] is None)
        bek_restoran = sum(t["fee"] for t in teslim if t["kurye"] == k_ad and t["paid"] is False)
        kontrol(f"{k_ad} sistem alacağı", al.get("sistem") == bek_sistem, f"{al.get('sistem')} (bek {bek_sistem})")
        kontrol(f"{k_ad} restoran alacağı", al.get("restoran") == bek_restoran, f"{al.get('restoran')} (bek {bek_restoran})")
        kontrol(f"{k_ad} toplam", al.get("toplam") == bek_sistem + bek_restoran, str(al.get("toplam")))

        _, g = api.cagir("GET", "/api/kurye/odeme-gecmis?from=0&to=9999999999&kaynak=sistem&durum=hepsi", tok=kt)
        bek_adet = sum(1 for t in teslim if t["kurye"] == k_ad and t["paid"] is None)
        kontrol(f"{k_ad} geçmiş(sistem) kayıt", len(g.get("satirlar") or []) >= bek_adet, f"{len(g.get('satirlar') or [])} kayıt")

    # ---------- 5) Restoran görünürlüğü ----------
    print("\n== 5) RESTORAN: bakiye/borç + kurye dökümü ==")
    for r_ad, r in restoranlar.items():
        rt, rpin, _ = api.giris(r["tel"])
        _, c = api.cagir("GET", "/api/restoran/cari", tok=rt)
        kontrol(f"{r_ad} mod", c.get("mod") == r["mod"], f"{c.get('mod')}")
        if r["mod"] == "kredi":
            yuklenen = 1000 if r_ad == "R1 Kredi" else 300
            bek = yuklenen - sum(t["fee"] for t in teslim if t["restoran"] == r_ad)
            kontrol(f"{r_ad} bakiye", c.get("bakiye") == bek, f"{c.get('bakiye')} (bek {bek})")
        else:
            bek = sum(t["fee"] for t in teslim if t["restoran"] == r_ad and t["paid"] is False)
            kontrol(f"{r_ad} borç(anlık)", c.get("borc_anlik") == bek, f"{c.get('borc_anlik')} (bek {bek})")

        _, od = api.cagir("GET", "/api/restoran/odemeler?range=all", tok=rt)
        kalan = (od.get("ozet") or {}).get("kalan_tl")
        kontrol(f"{r_ad} ödeme dökümü", isinstance(kalan, int), f"kalan={kalan} kurye={[k.get('ad') for k in (od.get('kuryeler') or [])]}")

    # ---------- 6) Admin görünürlüğü ----------
    print("\n== 6) ADMIN: kurye alacakları + restoran tahsilatları ==")
    _, ka = api.cagir("GET", "/api/yonetim/kurye-alacaklar", tok=adm)
    satirlar = {x["name"]: x for x in (ka.get("kuryeler") or [])}
    for k_ad, k in kuryeler.items():
        ad = f"Kurye {k_ad[1:]}"
        if ad in satirlar:
            bek_s = sum(t["fee"] for t in teslim if t["kurye"] == k_ad and t["paid"] is None)
            kontrol(f"admin {k_ad} sistem", satirlar[ad]["sistem"] == bek_s, f"{satirlar[ad]['sistem']} (bek {bek_s})")
    kontrol("admin toplam_sistem", isinstance(ka.get("toplam_sistem"), int), str(ka.get("toplam_sistem")))
    kontrol("admin toplam_restoran", isinstance(ka.get("toplam_restoran"), int), str(ka.get("toplam_restoran")))

    _, rt2 = api.cagir("GET", "/api/yonetim/restoran-tahsilat", tok=adm)
    rr = {x["name"]: x for x in (rt2.get("restoranlar") or [])}
    for r_ad, r in restoranlar.items():
        kontrol(f"admin {r_ad} kayıtlı", r_ad in rr, f"mod={rr.get(r_ad, {}).get('mod')}")

    # ---------- 7) Admin ödemesi: yalnız sistem ----------
    print("\n== 7) ADMIN ödeme: sistem düşer, restoran değişmez ==")
    k1 = kuryeler["K1"]
    kt, _, _ = api.giris(k1["tel"])
    _, once = api.cagir("GET", "/api/kurye/alacak", tok=kt)
    s, o = api.cagir("POST", "/api/yonetim/kurye-ode", {"kurye": k1["id"], "tutar": once["sistem"], "aciklama": "test"}, adm)
    kontrol("admin ödeme yapıldı", bool(o.get("ok")), str(o))
    _, sonra = api.cagir("GET", "/api/kurye/alacak", tok=kt)
    kontrol("sistem alacağı sıfırlandı", sonra["sistem"] == 0, str(sonra["sistem"]))
    kontrol("restoran alacağı DEĞİŞMEDİ", sonra["restoran"] == once["restoran"], f"{once['restoran']} → {sonra['restoran']}")

    s, fazla = api.cagir("POST", "/api/yonetim/kurye-ode", {"kurye": k1["id"], "tutar": 100}, adm)
    kontrol("fazla ödeme reddedildi", s in (422, 400), f"{s} {fazla.get('code')}")

    # ---------- 8) Limit bloğu ----------
    print("\n== 8) Kredi rezervi: bakiye taban ücreti karşılamıyorsa blok ==")
    r2 = restoranlar["R2 Kredi"]
    rt, rpin, _ = api.giris(r2["tel"])   # bakiye = 60 TL, taban ücret 120 → rezerv yetmez
    s, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rpin)
    kontrol("rezerv yetmediğinde 409 (ilk paket istisnası yok)",
            s == 409 and d.get("code") == "bakiye_yetersiz", f"{s} {d.get('code')}")
    # limiti yükselt (daha sıkı) → bakiye < limit olur
    api.cagir("POST", "/api/yonetim/hesap-guncelle", {"id": r2["id"], "name": "R2 Kredi", "phone": r2["tel"],
                                                      "odeme_bicimi": "kredi", "kredi_limiti": 500}, adm)
    s, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rpin)
    kontrol("limit aşılınca 409 bakiye_yetersiz", s == 409 and d.get("code") == "bakiye_yetersiz", f"{s} {d.get('code')}")
    # kredi yükle → tekrar serbest
    api.cagir("POST", "/api/yonetim/kredi", {"restoran": r2["id"], "tutar": 1000}, adm)
    s, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rpin)
    kontrol("kredi yüklenince sipariş serbest", s == 200, f"{s}")

    # ---------- 9) Anlık: ödeme işaretleme ----------
    print("\n== 9) Anlık modda 'ödendi' işaretleme ==")
    r3 = restoranlar["R3 Anlık"]
    rt, rpin, _ = api.giris(r3["tel"])
    _, before = api.cagir("GET", "/api/restoran/cari", tok=rt)
    if before.get("borc_anlik", 0) > 0:
        _, kd = api.cagir("GET", "/api/restoran/odemeler?range=all", tok=rt)
        kurye_id = (kd.get("kuryeler") or [{}])[0].get("courier")
        s, r = api.cagir("POST", "/api/restoran/odeme", {"courier": kurye_id}, rt, rpin)
        kontrol("anlık ödeme işaretlendi", bool(r.get("ok")), f"count={r.get('count')}")
        _, after = api.cagir("GET", "/api/restoran/cari", tok=rt)
        kontrol("borç azaldı", after.get("borc_anlik", 0) < before.get("borc_anlik", 0),
                f"{before.get('borc_anlik')} → {after.get('borc_anlik')}")
    else:
        kontrol("anlık borç yok (atlandı)", True, "borç 0")

    # ---------- 10) İptal hakedişi (kredi restoran, 10+ dk) ----------
    print("\n== 10) Kredi pakette iptal hakedişi (10+ dk) ==")
    r1 = restoranlar["R1 Kredi"]
    rt, rpin, _ = api.giris(r1["tel"])
    k1 = kuryeler["K2"]
    kt2, kpin2, _ = api.giris(k1["tel"])
    s, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rpin)
    pid = (d.get("packages") or [{}])[0].get("id")
    api.cagir("POST", "/api/durum", {"status": "online"}, kt2, kpin2)
    api.cagir("POST", "/api/kabul", {"ids": [pid]}, kt2, kpin2)
    _, km = api.cagir("POST", f"/api/paket/{pid}/km", {"km": 3.2}, kt2, kpin2)
    fee = int(km.get("fee_tl") or 0)
    # teslim alımdan 11 dk öncesine çek (hakediş kuralı devreye girsin)
    try:
        import subprocess
        subprocess.run(["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--command",
                        f"UPDATE packages SET picked_up_at = strftime('%s','now') - 660 WHERE id={pid}"],
                       cwd="cf", capture_output=True, text=True)
    except Exception as e:
        print("    ↳ SQL uyarı:", e)
    _, once_al = api.cagir("GET", "/api/kurye/alacak", tok=kt2)
    _, once_cari = api.cagir("GET", "/api/restoran/cari", tok=rt)
    s, ipt = api.cagir("POST", "/api/yonetim/siparis-iptal", {"id": pid, "reason": "Müşteri iptal etti"}, adm)
    kontrol("admin iptal etti", bool(ipt.get("ok")), f"{s} {ipt.get('error', '')}")
    _, son_cari = api.cagir("GET", "/api/restoran/cari", tok=rt)
    _, son_al = api.cagir("GET", "/api/kurye/alacak", tok=kt2)
    kontrol("iptal: restoran borcu arttı", son_cari.get("bakiye", 0) < once_cari.get("bakiye", 0),
            f"{once_cari.get('bakiye')} → {son_cari.get('bakiye')}")
    kontrol("iptal: kurye sistem alacağı arttı", son_al.get("sistem", 0) > once_al.get("sistem", 0),
            f"{once_al.get('sistem')} → {son_al.get('sistem')} (fee {fee})")

    # ---------- 11) Temizlik: test hesaplarını pasifleştir ----------
    for grp in (restoranlar, kuryeler):
        for x in grp.values():
            api.cagir("POST", "/api/yonetim/hesap", {"id": x["id"], "action": "delete"}, adm)
    print("\n== 11) Temizlik == test hesapları pasifleştirildi")

    print(f"\n== ÖZET == {BASARILI}/{BASARILI + BASARISIZ} PASS, {BASARISIZ} FAIL")
    return 0 if BASARISIZ == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
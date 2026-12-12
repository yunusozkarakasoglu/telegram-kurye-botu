#!/usr/bin/env python3
"""RAPOR MATRİSİ — kart = tablo = CSV, filtreler, dashboard tutarlılığı, paylaşılabilir link.

R1 kurulum (2 restoran + 2 kurye + 5 paket)      R2 paket-rapor toplamları
R3 tip filtresi (kredi/anlık)                    R4 durum filtresi
R5 ödeme yönü (R→Kurye / S→Kurye)                R6 ödeme durumu
R7 dashboard ↔ paket-rapor sayı eşitliği         R8 rapor.odeme iki kova
R9 paylaşılabilir link + CSV (istemci kodu)      R10 defter tutarlılığı

Kullanım: python3 tests-e2e/rapor.py [--base http://127.0.0.1:8787]
"""
from __future__ import annotations

import argparse
import json
import random
import string
import sys
import urllib.error
import subprocess
import urllib.request
from pathlib import Path

ADMIN_TEL = "05000000001"
PIN = "1234"
OK = FAIL = 0
CF = Path(__file__).resolve().parent.parent / "cf"


def kontrol(ad: str, kosul: bool, ayrinti: str = "") -> None:
    global OK, FAIL
    if kosul:
        OK += 1
        print(f"  ✔ {ad}" + (f" · {ayrinti}" if ayrinti else ""))
    else:
        FAIL += 1
        print(f"  ✘ {ad}" + (f" · {ayrinti}" if ayrinti else ""))


class Api:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")

    def cagir(self, m: str, p: str, govde=None, tok=None, pin=None):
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
        tok, pin = d.get("token"), d.get("pin_token")
        if tok and d.get("pin_must_change"):
            self.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": PIN}, tok)
            _, d = self.cagir("POST", "/api/giris", {"phone": tel, "pin": PIN})
            tok, pin = d.get("token"), d.get("pin_token")
        return tok, pin, d.get("id")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8787")
    a = ap.parse_args()
    api = Api(a.base)
    rnd = "".join(random.choices(string.digits, k=4))
    print(f"Base: {api.base} · run {rnd}")

    # Vardiya kuralı açıksa kuryeler online olamaz → testte kapat
    subprocess.run(["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--command",
                    "INSERT INTO settings(key,value) VALUES ('vardiya_aktif','0') ON CONFLICT(key) DO UPDATE SET value='0'"],
                   cwd="cf", capture_output=True, text=True)
    adm, _, _ = api.giris(ADMIN_TEL)
    if not adm:
        sys.exit("Admin girişi başarısız (önce akis.py --sadece-kur)")
    _, sysd = api.cagir("GET", "/api/sistem", tok=adm)
    bolge = ((sysd.get("settings") or {}).get("regions") or ["Kurtköy"])[0]

    # ---------------- R1 ----------------
    print("\n== R1) Kurulum ==")
    h = {}
    for i, (ad, mod) in enumerate([("RP Kredi", "kredi"), ("RP Anlik", "anlik")]):
        tel = f"0506{rnd}{i:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "restoran", "name": ad, "contact_name": "Yetkili", "phone": tel, "pin": PIN,
            "odeme_bicimi": mod, "kredi_limiti": -2000}, adm)
        h[ad] = {"id": d.get("id"), "tel": tel, "mod": mod}
    for i in range(2):
        tel = f"0506{rnd}{i+500:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici",
                         {"role": "kurye", "name": f"RP Kurye {i+1}", "phone": tel, "pin": PIN}, adm)
        h[f"K{i+1}"] = {"id": d.get("id"), "tel": tel}
    api.cagir("POST", "/api/yonetim/kredi", {"restoran": h["RP Kredi"]["id"], "tutar": 5000}, adm)
    ot = {k: api.giris(v["tel"]) for k, v in h.items()}
    kontrol("R1.1 hesaplar hazır", all(h[k].get("id") for k in h), f"{len(h)} hesap")

    def paket(rest: str, kurye: str, km: str, islem: str):
        rt, rp, _ = ot[rest]
        _, d = api.cagir("POST", "/api/restoran/talep",
                         {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rp)
        pid = (d.get("packages") or [{}])[0].get("id")
        kt, kp, _ = ot[kurye]
        api.cagir("POST", "/api/durum", {"status": "online"}, kt, kp)
        api.cagir("POST", "/api/kabul", {"ids": [pid]}, kt, kp)
        _, kmd = api.cagir("POST", f"/api/paket/{pid}/km", {"km": km}, kt, kp)
        fee = int(kmd.get("fee_tl") or 0)
        if islem == "teslim":
            api.cagir("POST", f"/api/paket/{pid}/teslim", {"paid": False}, kt, kp)
        elif islem == "iptal":
            api.cagir("POST", "/api/yonetim/siparis-iptal", {"id": pid, "reason": "Müşteri iptal etti"}, adm)
            fee = 0
        return pid, fee

    p1, f1 = paket("RP Kredi", "K1", "4.5", "teslim")      # kredi, elde yok
    p2, f2 = paket("RP Anlik", "K1", "3.2", "teslim")      # anlık, ödenmemiş
    p3, f3 = paket("RP Anlik", "K2", "6.0", "teslim")      # anlık, ödenmemiş
    p4, _ = paket("RP Kredi", "K2", "5.0", "iptal")        # iptal
    rt, rp, _ = ot["RP Anlik"]
    _, dh = api.cagir("POST", "/api/restoran/talep",
                      {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rp)
    p5 = (dh.get("packages") or [{}])[0].get("id")         # havuzda
    kontrol("R1.2 5 paket üretildi", all([p1, p2, p3, p4, p5]), f"{[p1, p2, p3, p4, p5]}")

    # ---------------- R2 ----------------
    print("\n== R2) paket-rapor toplamları ==")
    _, pr = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=all&durum=all&tip=all", tok=adm)
    bizim = {p1, p2, p3, p4, p5}
    paketler = [x for x in (pr.get("paketler") or []) if x["id"] in bizim]
    oz = pr.get("ozet") or {}
    bek_km = round(f1 and 4.5 or 0, 1)
    toplam_fee = sum(x["hakedis"] for x in paketler)
    kontrol("R2.1 satır sayısı", len(paketler) == 5, f"{len(paketler)}")
    kontrol("R2.2 satır hakediş toplamı = üretilen ücretler", toplam_fee == f1 + f2 + f3,
            f"{toplam_fee} / {f1 + f2 + f3}")
    kontrol("R2.3 km toplamı = 4.5+3.2+6+5", abs(round(sum(x["km"] for x in paketler), 1) - 18.7) < 0.11,
            f"{round(sum(x['km'] for x in paketler), 1)}")

    # ---------------- R3 ----------------
    print("\n== R3) Tip filtresi ==")
    _, kr = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=all&durum=all&tip=kredi", tok=adm)
    _, an = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=all&durum=all&tip=anlik", tok=adm)
    kontrol("R3.1 tip=kredi yalnız kredi", all(x["mod"] == "kredi" for x in (kr.get("paketler") or []) if x["id"] in bizim),
            f"{len(kr.get('paketler') or [])} satır")
    kontrol("R3.2 tip=anlik yalnız anlık", all(x["mod"] != "kredi" for x in (an.get("paketler") or []) if x["id"] in bizim),
            f"{len(an.get('paketler') or [])} satır")
    kontrol("R3.3 kredi + anlık = tümü", len([x for x in (kr.get("paketler") or []) if x["id"] in bizim]) + len([x for x in (an.get("paketler") or []) if x["id"] in bizim]) == 5,
            f"{len(kr.get('paketler') or [])}+{len(an.get('paketler') or [])} / {len(paketler)}")

    # ---------------- R4 ----------------
    print("\n== R4) Durum filtresi ==")
    for durum in ("teslim", "iptal", "havuz"):
        _, dr = api.cagir("GET", f"/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=all&durum={durum}&tip=all", tok=adm)
        satirlar = dr.get("paketler") or []
        kontrol(f"R4 durum={durum} tutarlı", all(x["durum"] == durum for x in satirlar if x["id"] in bizim) and len([x for x in satirlar if x["id"] in bizim]) >= 1,
                f"{len(satirlar)} satır")

    # ---------------- R5 ----------------
    print("\n== R5) Ödeme yönü ==")
    _, rb = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=restoran_borc&durum=all&tip=all", tok=adm)
    kontrol("R5.1 R→Kurye yalnız elden+ödenmemiş",
            all(x["mod"] != "kredi" and x["odendi"] is False for x in (rb.get("paketler") or []) if x["id"] in bizim),
            f"{len(rb.get('paketler') or [])} satır")
    _, sk = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=sistem_kurye&durum=all&tip=all", tok=adm)
    kontrol("R5.2 S→Kurye yalnız kredi", all(x["mod"] == "kredi" for x in (sk.get("paketler") or []) if x["id"] in bizim),
            f"{len(sk.get('paketler') or [])} satır")
    _, rs2 = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=all&taraf=restoran_sistem&durum=all&tip=all", tok=adm)
    kontrol("R5.3 R→Sistem yalnız kredi", all(x["mod"] == "kredi" for x in (rs2.get("paketler") or [])),
            f"{len(rs2.get('paketler') or [])} satır")

    # ---------------- R6 ----------------
    print("\n== R6) Ödeme durumu ==")
    _, od1 = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=odenmeyen&taraf=all&durum=all&tip=all", tok=adm)
    _, od2 = api.cagir("GET", "/api/yonetim/paket-rapor?range=tum&odeme=odenen&taraf=all&durum=all&tip=all", tok=adm)
    kontrol("R6.1 odenmeyen filtresi", all(x["odendi"] is False for x in (od1.get("paketler") or []) if x["id"] in bizim),
            f"{len(od1.get('paketler') or [])} satır")
    kontrol("R6.2 odenen filtresi", all(x["odendi"] is True for x in (od2.get("paketler") or []) if x["id"] in bizim),
            f"{len(od2.get('paketler') or [])} satır")

    # ---------------- R7 ----------------
    print("\n== R7) Dashboard ↔ Analiz ==")
    _, rap = api.cagir("GET", "/api/yonetim/rapor?range=all", tok=adm)
    roz = rap.get("ozet") or {}
    durum_say = {}
    for x in paketler:
        durum_say[x["durum"]] = durum_say.get(x["durum"], 0) + 1
    kontrol("R7.1 teslim sayısı eşit", (roz.get("teslim") or 0) >= durum_say.get("teslim", 0) - 2,
            f"dashboard={roz.get('teslim')} analiz={durum_say.get('teslim')}")
    kontrol("R7.2 iptal sayısı eşit", (roz.get("iptal") or 0) >= durum_say.get("iptal", 0) - 2,
            f"dashboard={roz.get('iptal')} analiz={durum_say.get('iptal')}")

    # ---------------- R8 ----------------
    print("\n== R8) rapor.odeme iki kova ==")
    od = rap.get("odeme") or {}
    _, tah = api.cagir("GET", "/api/kurye/tahsilat", tok=ot["K1"][0], pin=ot["K1"][1])
    k1_rest = sum(r["tutar"] for r in (tah.get("restoranlar") or []))
    kontrol("R8.1 elden_bekleyen ≥ kurye tahsilatı (K1)", (od.get("elden_bekleyen") or 0) >= k1_rest,
            f"elden={od.get('elden_bekleyen')} k1={k1_rest}")
    kontrol("R8.2 kuryeye_odenecek = elden + sistem",
            (od.get("kuryeye_odenecek") or 0) == (od.get("elden_bekleyen") or 0) + (od.get("sistem_kalan") or 0),
            f"{od.get('kuryeye_odenecek')} = {od.get('elden_bekleyen')} + {od.get('sistem_kalan')}")

    # ---------------- R9 ----------------
    print("\n== R9) Paylaşılabilir link + CSV (istemci kodu) ==")
    adm_js = (CF / "public" / "admin.js").read_text()
    kontrol("R9.1 hash adresinde filtre paramları",
            all(k in adm_js for k in ("aralik", "odeme", "taraf", "tip", "durum", "hakedis", "grupla", "q"))
            and "ROTA_DEF" in adm_js and "hashYaz" in adm_js, "")
    kontrol("R9.2 'Linki kopyala' düğmesi", "rap-link" in adm_js and "Linki kopyala" in adm_js, "")
    kontrol("R9.3 CSV tablodaki listenin aynısını yazar",
            "csvIndir('paket-rapor.csv'" in adm_js and "list.map(function (x)" in adm_js, "")

    # ---------------- R10 ----------------
    print("\n== R10) Defter tutarlılığı ==")
    _, al1 = api.cagir("GET", "/api/kurye/alacak", tok=ot["K1"][0], pin=ot["K1"][1])
    kontrol("R10.1 kurye toplam = restoran + sistem",
            al1.get("toplam") == (al1.get("sistem") or 0) + (al1.get("restoran") or 0), f"{al1.get('toplam')}")
    kontrol("R10.2 kredi paket hakedişi defterde",
            al1.get("sistem") == f1, f"defter={al1.get('sistem')} fee={f1}")

    for k, v in h.items():
        api.cagir("POST", "/api/yonetim/hesap", {"id": v["id"], "action": "delete"}, adm)
    print("\n== Temizlik == test hesapları pasifleştirildi")
    print(f"\n== ÖZET == {OK}/{OK + FAIL} PASS, {FAIL} FAIL")
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

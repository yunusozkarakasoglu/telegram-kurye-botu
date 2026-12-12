#!/usr/bin/env python3
"""KAYIT / KİMLİK MATRİSİ — telefon normalizasyonu, PIN kuralları, kilit, pasif/silinen hesap, şifre hatırlatma.

K1 telefon normalizasyonu (aynı numara farklı biçimde) · K2 geçersiz PIN
K3 restoran mod/limit kalıcılığı · K4 kurye kaydı + giriş
K5 pasif hesap girişi · K6 3 hatalı PIN → kilit · K7 PIN değiştirme
K8 şifremi unuttum (kayıtsız numara) · K9 silinen hesap girişi

Kullanım: python3 tests-e2e/kayit.py [--base http://127.0.0.1:8787]
"""
from __future__ import annotations

import argparse
import json
import random
import string
import sys
import urllib.error
import urllib.request

ADMIN_TEL = "05000000001"
PIN = "1234"
OK = FAIL = 0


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

    def giris(self, tel: str, pin: str = PIN):
        return self.cagir("POST", "/api/giris", {"phone": tel, "pin": pin})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8787")
    a = ap.parse_args()
    api = Api(a.base)
    rnd = "".join(random.choices(string.digits, k=4))
    print(f"Base: {api.base} · run {rnd}")

    s, d = api.giris(ADMIN_TEL)
    adm = d.get("token")
    if not adm:
        sys.exit("Admin girişi başarısız (önce akis.py --sadece-kur)")

    temiz = []

    # ---------------- K1 ----------------
    print("\n== K1) Telefon normalizasyonu / mükerrer kayıt ==")
    tel = f"0509{rnd}111"
    _, r1 = api.cagir("POST", "/api/yonetim/kullanici",
                      {"role": "kurye", "name": "K1 Kurye", "phone": tel, "pin": PIN}, adm)
    temiz.append(r1.get("id"))
    kontrol("K1.1 kayıt oluştu", bool(r1.get("ok")), f"id={r1.get('id')}")
    s2, r2 = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": "K1 Kopya", "phone": f"+90 {tel[1:4]} {tel[4:7]} {tel[7:]}"}, adm)
    kontrol("K1.2 aynı numara farklı biçimde reddedildi", s2 == 409, f"{s2} {r2.get('code', '')}")
    s3, g3 = api.giris(f"+90{tel[1:]}")
    kontrol("K1.3 normalize giriş çalıştı", bool(g3.get("token")), f"{s3}")

    # ---------------- K2 ----------------
    print("\n== K2) PIN kuralları ==")
    s4, r4 = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": "K2 Kurye", "phone": f"0509{rnd}222", "pin": "12"}, adm)
    kontrol("K2.1 2 haneli PIN reddedildi", s4 == 422, f"{s4}")
    s5, r5 = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": "K2b Kurye", "phone": f"0509{rnd}223", "pin": "abcd"}, adm)
    kontrol("K2.2 harfli PIN reddedildi", s5 == 422, f"{s5}")

    # ---------------- K3 ----------------
    print("\n== K3) Restoran kaydı: mod + limit kalıcı ==")
    _, rr = api.cagir("POST", "/api/yonetim/kullanici", {
        "role": "restoran", "name": "K3 Restoran", "contact_name": "Yetkili",
        "phone": f"0509{rnd}333", "pin": PIN, "odeme_bicimi": "kredi", "kredi_limiti": -750}, adm)
    temiz.append(rr.get("id"))
    kontrol("K3.1 restoran oluştu", bool(rr.get("ok")), f"id={rr.get('id')}")
    _, c = api.cagir("GET", f"/api/yonetim/cari?taraf=restoran&id={rr.get('id')}", tok=adm)
    hesap = c.get("hesap") or {}
    kontrol("K3.2 çalışma tipi kredi", hesap.get("odeme_bicimi") == "kredi", f"{hesap.get('odeme_bicimi')}")
    kontrol("K3.3 limit -750", hesap.get("kredi_limiti") == -750, f"{hesap.get('kredi_limiti')}")

    # ---------------- K4 ----------------
    print("\n== K4) Kurye kaydı + giriş ==")
    _, kk = api.cagir("POST", "/api/yonetim/kullanici",
                      {"role": "kurye", "name": "K4 Kurye", "phone": f"0509{rnd}444", "pin": PIN}, adm)
    temiz.append(kk.get("id"))
    s6, g6 = api.giris(f"0509{rnd}444")
    kontrol("K4.1 kurye girişi", bool(g6.get("token")), f"{s6} rol={g6.get('role')}")
    kontrol("K4.2 rol kurye", g6.get("role") == "kurye", f"{g6.get('role')}")

    # ---------------- K5 ----------------
    print("\n== K5) Pasif hesap girişi ==")
    api.cagir("POST", "/api/yonetim/hesap", {"id": kk.get("id"), "action": "toggle"}, adm)
    s7, g7 = api.giris(f"0509{rnd}444")
    kontrol("K5.1 pasif hesap girişi reddedildi", not g7.get("token"), f"{s7} {g7.get('code', '')}")
    api.cagir("POST", "/api/yonetim/hesap", {"id": kk.get("id"), "action": "toggle"}, adm)

    # ---------------- K6 ----------------
    print("\n== K6) 3 hatalı PIN → 1 dk kilit ==")
    tel6 = f"0509{rnd}555"
    _, k6 = api.cagir("POST", "/api/yonetim/kullanici",
                      {"role": "kurye", "name": "K6 Kurye", "phone": tel6, "pin": PIN}, adm)
    temiz.append(k6.get("id"))
    _, g6b = api.giris(tel6)
    t6, p6 = g6b.get("token"), g6b.get("pin_token")
    if g6b.get("pin_must_change"):
        api.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": PIN}, t6, p6)
        _, g6b = api.giris(tel6)
        t6, p6 = g6b.get("token"), g6b.get("pin_token")
    api.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": "4821"}, t6, p6)
    for i in range(3):
        api.giris(tel6, "0000")
    s8, g8 = api.giris(tel6, "4821")
    kontrol("K6.1 3 hatadan sonra doğru PIN de kilitli", s8 == 429 and g8.get("code") == "locked",
            f"{s8} {g8.get('code', '')}")

    # ---------------- K7 ----------------
    print("\n== K7) PIN değiştirme ==")
    tel7 = f"0509{rnd}666"
    _, k7 = api.cagir("POST", "/api/yonetim/kullanici",
                      {"role": "kurye", "name": "K7 Kurye", "phone": tel7, "pin": PIN}, adm)
    temiz.append(k7.get("id"))
    _, g7b = api.giris(tel7)
    t7, p7 = g7b.get("token"), g7b.get("pin_token")
    s9, h7 = api.cagir("POST", "/api/pin/degistir", {"old_pin": "9999", "new_pin": "7412"}, t7, p7)
    kontrol("K7.1 yanlış eski PIN reddedildi", not h7.get("ok"), f"{s9} {h7.get('code', '')}")
    s10, h8 = api.cagir("POST", "/api/pin/degistir", {"old_pin": PIN, "new_pin": "7412"}, t7, p7)
    kontrol("K7.2 PIN değişti", bool(h8.get("ok")), f"{s10} {h8.get('error', '')}")
    s11, g9 = api.giris(tel7, "7412")
    kontrol("K7.3 yeni PIN ile giriş", bool(g9.get("token")), f"{s11}")

    # ---------------- K8 ----------------
    print("\n== K8) Şifremi unuttum (kayıtsız numara) ==")
    s12, d12 = api.cagir("POST", "/api/sifirla/baslat", {"phone": f"0509{rnd}999"})
    kontrol("K8.1 kayıtsız numara reddedildi", s12 in (400, 404, 422) or not d12.get("ok"),
            f"{s12} {d12.get('code', d12.get('error', ''))[:40]}")

    # ---------------- K9 ----------------
    print("\n== K9) Silinen hesap girişi ==")
    tel9 = f"0509{rnd}777"
    _, k9 = api.cagir("POST", "/api/yonetim/kullanici",
                      {"role": "kurye", "name": "K9 Kurye", "phone": tel9, "pin": PIN}, adm)
    api.cagir("POST", "/api/yonetim/hesap", {"id": k9.get("id"), "action": "delete"}, adm)
    s13, g13 = api.giris(tel9)
    kontrol("K9.1 silinen hesap giriş yapamıyor", not g13.get("token"), f"{s13} {g13.get('code', '')}")

    for i in temiz:
        if i:
            api.cagir("POST", "/api/yonetim/hesap", {"id": i, "action": "delete"}, adm)
    print("\n== Temizlik == test hesapları pasifleştirildi")
    print(f"\n== ÖZET == {OK}/{OK + FAIL} PASS, {FAIL} FAIL")
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

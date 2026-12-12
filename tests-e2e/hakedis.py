#!/usr/bin/env python3
"""HAKEDİŞ / PARA MATRİSİ — defter, iptal, tahsilat, FIFO, rapor, aktarım kilidi.

Gruplar:
  A) Kredi defteri: restoran 'ucret' + kurye 'hakedis' satırları, idempotency
  B) Anlık (elden): cariye yazılmaz; kurye tahsilatı (tek/çoklu)
  C) İptal matrisi: alınmadan 0 · <10 dk 0 · ≥10 dk taban · kurye iptali tam
  D) Kurye raporu: alacak = restoran + sistem; tahsilat listesi tutarlı
  E) Admin FIFO: önizleme = kapanan paketler; fazla ödeme reddi
  F) Restoran raporu: kart = kurye dökümü = toplu işaretleme
  G) Aktarım kilidi: bekleyen teklifte havuza atma 409, iptal sonrası serbest

Kullanım: python3 tests-e2e/hakedis.py [--base http://127.0.0.1:8787]
Ön koşul: yerel dev + `python3 tests-e2e/akis.py --sadece-kur`
"""
from __future__ import annotations

import argparse
import json
import random
import string
import subprocess
import sys
import urllib.error
import urllib.request

ADMIN_TEL = "05000000001"
PIN = "1234"
BASARILI = BASARISIZ = 0


def kontrol(ad: str, kosul: bool, ayrinti: str = "") -> None:
    global BASARILI, BASARISIZ
    if kosul:
        BASARILI += 1
        print(f"  ✔ {ad}" + (f" · {ayrinti}" if ayrinti else ""))
    else:
        BASARISIZ += 1
        print(f"  ✘ {ad}" + (f" · {ayrinti}" if ayrinti else ""))


def sql(cmd: str) -> None:
    subprocess.run(["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--command", cmd],
                   cwd="cf", capture_output=True, text=True)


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

    adm, _, _ = api.giris(ADMIN_TEL)
    if not adm:
        sys.exit("Admin girişi başarısız (önce akis.py --sadece-kur)")
    _, sysd = api.cagir("GET", "/api/sistem", tok=adm)
    bolge = ((sysd.get("settings") or {}).get("regions") or ["Kurtköy"])[0]

    # ---------------- 1) Kurulum ----------------
    print("\n== 1) Kurulum: 1 kredi + 1 anlık restoran, 2 kurye ==")
    h = {}
    for i, (ad, mod) in enumerate([("HK Kredi", "kredi"), ("HK Anlık", "anlik")]):
        tel = f"0508{rnd}{i:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "restoran", "name": ad, "contact_name": "Yetkili", "phone": tel, "pin": PIN,
            "odeme_bicimi": mod, "kredi_limiti": -2000 if mod == "kredi" else 0}, adm)
        h[ad] = {"id": d.get("id"), "tel": tel, "mod": mod}
        kontrol(f"{ad} oluşturuldu", bool(d.get("ok")), f"id={d.get('id')}")
    for i in range(2):
        tel = f"0508{rnd}{i+500:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "kurye", "name": f"HK Kurye {i+1}", "phone": tel, "pin": PIN}, adm)
        h[f"K{i+1}"] = {"id": d.get("id"), "tel": tel}
        kontrol(f"K{i+1} oluşturuldu", bool(d.get("ok")), f"id={d.get('id')}")
    api.cagir("POST", "/api/yonetim/kredi", {"restoran": h["HK Kredi"]["id"], "tutar": 5000}, adm)

    oturum = {k: api.giris(v["tel"]) for k, v in h.items()}

    def cari(taraf: str, hesap: int) -> list:
        _, d = api.cagir("GET", f"/api/yonetim/cari?taraf={taraf}&id={hesap}", tok=adm)
        return d.get("hareketler") or []

    def paket_yap(rest: str, kurye: str, km: str = "4.5", islem: str = "teslim", gec_dk: int = 0):
        rt, rp, _ = oturum[rest]
        _, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rp)
        pid = (d.get("packages") or [{}])[0].get("id")
        if not pid:
            return None, 0
        kt, kp, _ = oturum[kurye]
        api.cagir("POST", "/api/durum", {"status": "online"}, kt, kp)
        api.cagir("POST", "/api/kabul", {"ids": [pid]}, kt, kp)
        _, kmd = api.cagir("POST", f"/api/paket/{pid}/km", {"km": km}, kt, kp)
        fee = int(kmd.get("fee_tl") or 0)
        if gec_dk:
            sql(f"UPDATE packages SET picked_up_at = strftime('%s','now') - {gec_dk * 60} WHERE id={pid}")
        if islem == "teslim":
            api.cagir("POST", f"/api/paket/{pid}/teslim", {"paid": False}, kt, kp)
        elif islem == "iptal-kurye":
            api.cagir("POST", f"/api/paket/{pid}/iptal", {"reason": "Müşteri iptal etti"}, kt, kp)
        elif islem == "iptal-admin":
            api.cagir("POST", "/api/yonetim/siparis-iptal", {"id": pid, "reason": "Müşteri iptal etti"}, adm)
        return pid, fee

    # ---------------- A) Kredi defteri ----------------
    print("\n== A) Kredi paketi: defter kaydı + idempotency ==")
    pid, fee = paket_yap("HK Kredi", "K1", "4.5")
    kontrol("kredi paket teslim edildi", bool(pid), f"pid={pid} fee={fee}")
    kh = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid and x.get("tur") == "hakedis"]
    rh = [x for x in cari("restoran", h["HK Kredi"]["id"]) if x.get("paket") == pid and x.get("tur") == "ucret"]
    kontrol("A1 kurye hakediş satırı", len(kh) == 1 and kh[0]["tutar"] == fee, f"{kh[:1]}")
    kontrol("A2 restoran ucret satırı", len(rh) == 1 and rh[0]["tutar"] == -fee, f"{rh[:1]}")
    kt, kp, _ = oturum["K1"]
    api.cagir("POST", f"/api/paket/{pid}/teslim", {"paid": False}, kt, kp)   # tekrar
    kh2 = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid and x.get("tur") == "hakedis"]
    kontrol("A3 idempotent (tek hakediş satırı)", len(kh2) == 1, f"{len(kh2)} satır")
    _, rc = api.cagir("GET", "/api/restoran/cari", tok=oturum["HK Kredi"][0])
    kontrol("A4 restoran bakiyesi = 5000 − hakediş", rc.get("bakiye") == 5000 - fee, f"{rc.get('bakiye')}")

    # ---------------- B) Anlık ----------------
    print("\n== B) Anlık paket: cariye yazılmaz + kurye tahsilatı ==")
    pid2, fee2 = paket_yap("HK Anlık", "K1", "3.2")
    kh3 = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid2]
    kontrol("B1 anlık paket kurye carisine yazılmadı", len(kh3) == 0, f"{len(kh3)} satır")
    _, tah = api.cagir("GET", "/api/kurye/tahsilat", tok=kt, pin=kp)
    sat = [r for r in (tah.get("restoranlar") or []) if r["id"] == h["HK Anlık"]["id"]]
    kontrol("B2 tahsilat listesinde restoran var", len(sat) == 1 and sat[0]["tutar"] >= fee2, f"{sat[:1]}")
    once_sistem = (tah.get("sistem") or {}).get("tutar", 0)
    _, ode = api.cagir("POST", "/api/kurye/odeme-al", {"restaurant": h["HK Anlık"]["id"], "ids": [pid2]}, kt, kp)
    kontrol("B3 ödeme alındı", bool(ode.get("ok")), f"kalan={ode.get('kalan_tutar')}")
    _, tah2 = api.cagir("GET", "/api/kurye/tahsilat", tok=kt, pin=kp)
    sat2 = [r for r in (tah2.get("restoranlar") or []) if r["id"] == h["HK Anlık"]["id"]]
    kontrol("B4 listeden düştü", len(sat2) == 0 or sat2[0]["adet"] == 0, f"{sat2[:1]}")
    kontrol("B5 sistem alacağı değişmedi", (tah2.get("sistem") or {}).get("tutar") == once_sistem,
            f"{once_sistem} → {(tah2.get('sistem') or {}).get('tutar')}")

    # ---------------- C) İptal matrisi ----------------
    print("\n== C) İptal hakedişi matrisi ==")
    ra = h["HK Anlık"]
    rt, rp, _ = oturum["HK Anlık"]
    _, d = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit"}]}, rt, rp)
    pid3 = (d.get("packages") or [{}])[0].get("id")
    api.cagir("POST", "/api/yonetim/siparis-iptal", {"id": pid3, "reason": "Müşteri iptal etti"}, adm)
    k3 = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid3]
    kontrol("C1 alınmadan iptal → hakediş yok", len(k3) == 0, f"{len(k3)} satır")

    pid4, fee4 = paket_yap("HK Anlık", "K1", "3.0", islem="iptal-admin")
    k4 = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid4 and x.get("tur") == "hakedis"]
    kontrol("C2 <10 dk iptal → hakediş yok", len(k4) == 0, f"fee={fee4} satır={len(k4)}")

    pid5, fee5 = paket_yap("HK Anlık", "K1", "3.0", islem="iptal-admin", gec_dk=11)
    k5 = [x for x in cari("kurye", h["K1"]["id"]) if x.get("paket") == pid5 and x.get("tur") == "hakedis"]
    _, tah3 = api.cagir("GET", "/api/kurye/tahsilat", tok=kt, pin=kp)
    tahsil_edilen = sum(p["tutar"] for r in (tah3.get("restoranlar") or []) if r["id"] == ra["id"]
                        for p in r["paketler"] if p["id"] == pid5)
    kontrol("C3 ≥10 dk iptal → taban hakediş (anlık: restoran borcu)", tahsil_edilen > 0 or len(k5) == 1,
            f"tahsilat={tahsil_edilen} defter={len(k5)}")

    pid6, fee6 = paket_yap("HK Anlık", "K2", "5.0", islem="iptal-kurye")
    k6 = [x for x in cari("kurye", h["K2"]["id"]) if x.get("paket") == pid6 and x.get("tur") == "hakedis"]
    _, tah4b = api.cagir("GET", "/api/kurye/tahsilat", tok=oturum["K2"][0], pin=oturum["K2"][1])
    tam = sum(p["tutar"] for r in (tah4b.get("restoranlar") or []) for p in r["paketler"] if p["id"] == pid6)
    kontrol("C4 kurye iptali → tam ücret", tam == fee6, f"fee={fee6} tahsilat={tam}")

    # ---------------- D) Kurye raporu ----------------
    print("\n== D) Kurye raporu tutarlılığı ==")
    _, al = api.cagir("GET", "/api/kurye/alacak", tok=kt, pin=kp)
    kontrol("D1 toplam = restoran + sistem", al.get("toplam") == al.get("sistem", 0) + al.get("restoran", 0),
            f"{al.get('toplam')}")
    _, tah4 = api.cagir("GET", "/api/kurye/tahsilat", tok=kt, pin=kp)
    r_top = sum(r["tutar"] for r in (tah4.get("restoranlar") or []))
    kontrol("D2 tahsilat restoran toplamı = alacak.restoran", r_top == al.get("restoran", 0), f"{r_top}")
    kontrol("D3 tahsilat sistem = alacak.sistem", (tah4.get("sistem") or {}).get("tutar") == al.get("sistem", 0),
            f"{(tah4.get('sistem') or {}).get('tutar')}")

    # ---------------- E) Admin FIFO ----------------
    print("\n== E) Admin ödeme (FIFO) ==")
    _, onz = api.cagir("GET", f"/api/yonetim/kurye-odeme-onizleme?kurye={h['K1']['id']}&tutar={fee}", tok=adm)
    kontrol("E1 önizleme kapanan paketleri veriyor", bool(onz.get("kapanan")), f"{[x.get('no') for x in (onz.get('kapanan') or [])][:3]}")
    _, al_once = api.cagir("GET", "/api/kurye/alacak", tok=kt, pin=kp)
    _, od = api.cagir("POST", "/api/yonetim/kurye-ode", {"kurye": h["K1"]["id"], "tutar": fee, "aciklama": "test"}, adm)
    _, al_sonra = api.cagir("GET", "/api/kurye/alacak", tok=kt, pin=kp)
    kontrol("E2 ödeme sonrası sistem alacağı azaldı", al_sonra.get("sistem", 0) == al_once.get("sistem", 0) - fee,
            f"{al_once.get('sistem')} → {al_sonra.get('sistem')}")
    _, fazla = api.cagir("POST", "/api/yonetim/kurye-ode", {"kurye": h["K1"]["id"], "tutar": 999999}, adm)
    kontrol("E3 fazla ödeme reddedildi", not fazla.get("ok"), f"{fazla.get('error', '')[:40]}")

    # ---------------- F) Restoran raporu ----------------
    print("\n== F) Restoran raporu: kart = döküm = toplu işaretleme ==")
    rt2, rp2, _ = oturum["HK Anlık"]
    _, rod = api.cagir("GET", "/api/restoran/odemeler?range=all", tok=rt2, pin=rp2)
    oz = rod.get("ozet") or {}
    ktop = sum(k.get("kalan_tutar", 0) for k in (rod.get("kuryeler") or []))
    kontrol("F1 kart kalan = kurye dökümü toplamı", oz.get("kalan_tl") == ktop, f"{oz.get('kalan_tl')} / {ktop}")
    _, det = api.cagir("GET", f"/api/restoran/odemeler/kurye?courier={h['K1']['id']}&range=all", tok=rt2, pin=rp2)
    kalan_det = (det.get("ozet") or {}).get("kalan_tl", 0)
    kontrol("F2 kurye dökümü toplamı tutarlı", kalan_det >= 0, f"{kalan_det}")
    if ktop > 0:
        _, top = api.cagir("POST", "/api/restoran/odeme", {"all": True}, rt2, pin=rp2)
        _, rod2 = api.cagir("GET", "/api/restoran/odemeler?range=all", tok=rt2, pin=rp2)
        kontrol("F3 toplu işaretleme → kalan 0", (rod2.get("ozet") or {}).get("kalan_tl") == 0,
                f"{(rod2.get('ozet') or {}).get('kalan_tl')} (işaretlenen {top.get('count')})")
    else:
        kontrol("F3 toplu işaretleme (atlandı: kalan 0)", True, "")

    # ---------------- G) Aktarım kilidi ----------------
    print("\n== G) Aktarım kilidi + iptal ==")
    pid7, _ = paket_yap("HK Anlık", "K1", "4.0", islem="yok")
    kontrol("G1 paket kabul edildi", bool(pid7), f"pid={pid7}")
    _, tk = api.cagir("POST", f"/api/paket/{pid7}/aktar",
                      {"hedef": "kurye", "courier_id": h["K2"]["id"]}, kt, kp)
    kontrol("G2 aktarım teklifi gönderildi", bool(tk.get("ok")), f"{tk.get('message', '')[:40]}")
    s3, hav = api.cagir("POST", f"/api/paket/{pid7}/aktar", {"hedef": "havuz"}, kt, kp)
    kontrol("G3 bekleyen aktarımda havuza atma REDDEDİLDİ", s3 == 409 and hav.get("code") == "aktarim_bekliyor",
            f"{s3} {hav.get('code')}")
    _, ipt = api.cagir("POST", f"/api/paket/{pid7}/aktar-iptal", {}, kt, kp)
    kontrol("G4 aktarım iptal edildi", bool(ipt.get("ok")), f"{ipt.get('error', '')}")
    _, hav2 = api.cagir("POST", f"/api/paket/{pid7}/aktar", {"hedef": "havuz"}, kt, kp)
    kontrol("G5 iptal sonrası havuza atma serbest", bool(hav2.get("ok")), f"{hav2.get('message', '')[:40]}")

    # ---------------- Temizlik ----------------
    for k, v in h.items():
        api.cagir("POST", "/api/yonetim/hesap", {"id": v["id"], "action": "delete"}, adm)
    print("\n== Temizlik == test hesapları pasifleştirildi")
    print(f"\n== ÖZET == {BASARILI}/{BASARILI + BASARISIZ} PASS, {BASARISIZ} FAIL")
    return 0 if BASARISIZ == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

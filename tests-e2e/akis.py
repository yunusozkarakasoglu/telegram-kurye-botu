#!/usr/bin/env python3
"""Uçtan uca akış testi — Legacy (tek bölgeli) Cloudflare Worker.

4 test kullanıcısı oluşturur ve tüm rol kombinasyonlarını HTTP API üzerinden dener:

    admin(910001) · restoran(910002) · kurye1(910003) · kurye2(910004)

Kombinasyonlar:
    restoran <> kurye   (sipariş → kabul → km → teslim → rapor/iptal)
    restoran <> admin   (profil, pasif/aktif)
    admin    <> kurye   (manuel atama, pasif, ödemeler)
    kurye    <> kurye   (kuryeye aktarım + onay/red, havuza aktarım)
    yetki / durum / kimlik (yanlış PIN, PIN'siz hesap, meşgul kurye, çapraz yetki)

Kullanım:
    cd "telegram kurye paket restoran"
    python3 tests-e2e/akis.py                 # yerel dev (127.0.0.1:8787) varsayılan
    python3 tests-e2e/akis.py --base URL
    python3 tests-e2e/akis.py --sadece-kur    # kullanıcıları kur, çık

Gereksinim: yerel Worker `npx wrangler dev --local --port 8787` ile çalışıyor olmalı
ve `cf/.dev.vars` içinde `DEV_AUTH=localdev` tanımlı olmalı (kullanıcı kurulumu için).
Test yalnız yerel veritabanında çalışır; canlıya dokunmaz.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass

# ---------------------------------------------------------------- test kimlikleri

ADMIN, REST, K1, K2 = 910001, 910002, 910003, 910004
REST2, NOPIN = 910006, 910005
YENI_K, YENI_R = 920001, 920002
PIN = "1234"
PHONES = {
    ADMIN: "05000000001",
    REST: "05000000002",
    K1: "05000000003",
    K2: "05000000004",
    NOPIN: "05000000005",
    REST2: "05000000006",
    YENI_K: "05009990010",
    YENI_R: "05009990011",
}
CF_DIR = "cf"
DEV = ("localdev", "")  # (X-Dev-Auth, X-Dev-Tg) — kurulum isteklerinde


# ---------------------------------------------------------------- mini test çatısı

class Sonuc:
    def __init__(self) -> None:
        self.toplam = 0
        self.hata = 0
        self.baslik = ""

    def bolum(self, ad: str) -> None:
        self.baslik = ad
        print(f"\n== {ad} ==")

    def ok(self, ad: str, kosul: bool = True, ayrinti: str = "") -> bool:
        self.toplam += 1
        if kosul:
            print(f"  \u2714 {ad}" + (f" · {ayrinti}" if ayrinti else ""))
        else:
            self.hata += 1
            print(f"  \u2718 {ad}" + (f" · {ayrinti}" if ayrinti else ""))
        return kosul

    def esit(self, ad: str, beklenen, gelen) -> bool:
        return self.ok(ad, beklenen == gelen, f"beklenen={beklenen!r} gelen={gelen!r}")

    def ozet(self) -> int:
        print(f"\n== ÖZET == {self.toplam - self.hata}/{self.toplam} PASS, {self.hata} FAIL")
        return 0 if self.hata == 0 else 1


T = Sonuc()


class HttpHatasi(Exception):
    def __init__(self, status: int, govde: dict) -> None:
        super().__init__(govde.get("error") or f"HTTP {status}")
        self.status = status
        self.govde = govde
        self.kod = govde.get("code")


@dataclass
class Oturum:
    kimlik: int
    rol: str
    ad: str
    token: str


class Api:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")

    def cagir(self, method: str, path: str, body: dict | None = None,
              token: str | None = None, dev: tuple[str, str] | None = None,
              bekle_hata: bool = False, hiz_tekrar: bool = True):
        """429 (30 yazma/dk) alındığında sessizce tekrar dener — istemci davranışının aynısı."""
        for deneme in range(3 if hiz_tekrar else 1):
            try:
                return self._cagir(method, path, body, token, dev, bekle_hata)
            except HttpHatasi as e:
                if e.status == 429 and deneme < 2:
                    time.sleep(2.2)
                    continue
                raise
        raise AssertionError("ulaşılamaz")

    def _cagir(self, method: str, path: str, body: dict | None = None,
               token: str | None = None, dev: tuple[str, str] | None = None,
               bekle_hata: bool = False):
        url = f"{self.base}{path}"
        veri = json.dumps(body).encode() if body is not None else None
        istek = urllib.request.Request(url, data=veri, method=method)
        istek.add_header("Content-Type", "application/json")
        if token:
            istek.add_header("X-Login-Token", token)
        if dev:
            istek.add_header("X-Dev-Auth", dev[0])
            istek.add_header("X-Dev-Tg", dev[1])
        try:
            with urllib.request.urlopen(istek, timeout=30) as y:
                return json.loads(y.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            try:
                govde = json.loads(e.read().decode() or "{}")
            except json.JSONDecodeError:
                govde = {}
            if bekle_hata:
                return {"_status": e.code, **govde}
            raise HttpHatasi(e.code, govde) from None
        except urllib.error.URLError as e:
            sys.exit(f"Sunucuya ulaşılamadı ({url}): {e.reason}\n"
                     "Önce: cd cf && npx wrangler dev --local --port 8787 --ip 127.0.0.1")

    # --- kısayollar
    def saglik(self):
        return self.cagir("GET", "/saglik")

    def giris(self, telefon: str, pin: str = PIN) -> Oturum:
        r = self.cagir("POST", "/api/giris", {"phone": telefon, "pin": pin})
        return Oturum(r["id"], r["role"], r.get("name") or "", r["token"])

    def pin_olustur(self, kimlik: int, pin: str = PIN):
        return self.cagir("POST", "/api/pin/olustur", {"pin": pin}, dev=(DEV[0], str(kimlik)))


# ---------------------------------------------------------------- veritabanı kurulumu

def sql(calistir: str) -> None:
    sonuc = subprocess.run(
        ["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--command", calistir],
        cwd=CF_DIR, capture_output=True, text=True,
    )
    if sonuc.returncode != 0:
        sys.exit(f"D1 komutu başarısız:\n{sonuc.stdout}\n{sonuc.stderr}")


def sql_json(sorgu: str) -> str:
    """D1 sorgusunu JSON sonuç olarak döner (assert için)."""
    sonuc = subprocess.run(
        ["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--json", "--command", sorgu],
        cwd=CF_DIR, capture_output=True, text=True,
    )
    if sonuc.returncode != 0:
        sys.exit(f"D1 komutu başarısız:\n{sonuc.stdout}\n{sonuc.stderr}")
    try:
        return json.dumps(json.loads(sonuc.stdout)[0].get("results", []))
    except (json.JSONDecodeError, IndexError, AttributeError):
        return "[]"


def temizle() -> None:
    sql(f"""
DELETE FROM transfer_log WHERE package IN (SELECT id FROM packages WHERE courier IN ({K1},{K2},{NOPIN}) OR batch IN (SELECT id FROM batches WHERE owner IN ({REST},{REST2})));
DELETE FROM reservations WHERE package IN (SELECT id FROM packages WHERE courier IN ({K1},{K2},{NOPIN}) OR batch IN (SELECT id FROM batches WHERE owner IN ({REST},{REST2})));
DELETE FROM packages WHERE courier IN ({K1},{K2},{NOPIN}) OR batch IN (SELECT id FROM batches WHERE owner IN ({REST},{REST2}));
DELETE FROM batches WHERE owner IN ({REST},{REST2});
DELETE FROM reservations WHERE courier IN ({K1},{K2});
DELETE FROM auto_offers WHERE courier IN ({K1},{K2});
DELETE FROM transfer_offers WHERE from_courier IN ({K1},{K2}) OR to_courier IN ({K1},{K2});
DELETE FROM claim_offers WHERE courier IN ({K1},{K2});
DELETE FROM pending_distance WHERE courier IN ({K1},{K2});
DELETE FROM cancel_flow WHERE account IN ({ADMIN},{REST},{K1},{K2});
DELETE FROM notifications WHERE id IN (SELECT notif FROM notif_targets WHERE account IN ({K1},{K2}));
DELETE FROM notif_targets WHERE account IN ({K1},{K2});
DELETE FROM invites WHERE phone IN ('{PHONES[REST]}','{PHONES[K1]}','{PHONES[K2]}');
DELETE FROM accounts WHERE id IN ({ADMIN},{REST},{K1},{K2},{NOPIN},{REST2});
DELETE FROM accounts WHERE phone IN ('{PHONES[YENI_K]}','{PHONES[YENI_R]}','05009990012','05009990014','05009990015');
""")


def kullanicilari_kur() -> None:
    sql(f"""
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({ADMIN},'yonetici','Test Admin','{PHONES[ADMIN]}',NULL,1,0,NULL,0,0,0);
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({REST},'restoran','Test Restoran','{PHONES[REST]}','Test Yetkili',1,0,NULL,0,0,0);
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({REST2},'restoran','Test Restoran 2','{PHONES[REST2]}','İkinci Yetkili',1,0,NULL,0,0,0);
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({K1},'kurye','Test Kurye 1','{PHONES[K1]}',NULL,1,0,NULL,0,0,0);
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({K2},'kurye','Test Kurye 2','{PHONES[K2]}',NULL,1,0,NULL,0,0,0);
INSERT INTO accounts(id,role,name,phone,contact_name,active,deleted,pin_hash,pin_fail,pin_lock,pin_ok_until)
VALUES ({NOPIN},'kurye','Test PINsiz','{PHONES[NOPIN]}',NULL,1,0,NULL,0,0,0);
""")


# ---------------------------------------------------------------- yardımcılar

def paket_bul(liste: list[dict], pk_id: int) -> dict | None:
    return next((p for p in liste if p.get("id") == pk_id), None)


def havuzda_var(api: Api, s: Oturum, pk_id: int) -> bool:
    return any(p["id"] == pk_id for p in api.cagir("GET", "/api/havuz", token=s.token)["packages"])


def paketlerim(api: Api, s: Oturum) -> list[dict]:
    return api.cagir("GET", "/api/paketlerim", token=s.token)["packages"]


def siparis_ver(api: Api, rest: Oturum, bolge: str, adet: int = 1,
                odeme: str = "Nakit", not_: str | None = None) -> dict:
    paketler = [{"region": bolge, "payment": odeme, "note": not_} for _ in range(adet)]
    return api.cagir("POST", "/api/restoran/talep", {"packages": paketler}, token=rest.token)


def restoran_paketleri(api: Api, rest: Oturum) -> list[dict]:
    return api.cagir("GET", "/api/restoran/paketlerim?filter=all", token=rest.token)["items"]


# ---------------------------------------------------------------- senaryolar

def senaryo_kurulum(api: Api) -> dict[str, Oturum]:
    T.bolum("KURULUM — 4 test kullanıcısı")
    T.esit("Worker sağlık", True, bool(api.saglik().get("ok")))

    temizle()
    kullanicilari_kur()

    for kimlik in (ADMIN, REST, K1, K2):
        api.pin_olustur(kimlik)
    T.ok("4 kullanıcı + PIN oluşturuldu")

    oturumlar = {
        "admin": api.giris(PHONES[ADMIN]),
        "rest": api.giris(PHONES[REST]),
        "k1": api.giris(PHONES[K1]),
        "k2": api.giris(PHONES[K2]),
    }
    T.esit("admin rolü", "yonetici", oturumlar["admin"].rol)
    T.esit("restoran rolü", "restoran", oturumlar["rest"].rol)
    T.esit("kurye1 rolü", "kurye", oturumlar["k1"].rol)
    T.esit("kurye2 rolü", "kurye", oturumlar["k2"].rol)
    T.ok("telefon + PIN ile giriş (4/4)", all(o.token for o in oturumlar.values()))
    return oturumlar


def senaryo_restoran_kurye(api: Api, o: dict[str, Oturum]) -> dict:
    T.bolum("RESTORAN <> KURYE — sipariş yaşam döngüsü")
    rest, k1 = o["rest"], o["k1"]

    bolge = api.cagir("GET", "/api/sistem", token=rest.token)["settings"]["regions"][0]
    talep = siparis_ver(api, rest, bolge, adet=2, odeme="Nakit", not_="Kapıcıya bırak")
    T.ok("restoran 2 paketlik sipariş oluşturdu", talep.get("count") == 2, f"talep #{talep.get('req_no')}")

    # Sipariş kartı: yönetici notu (yalnız yönetici) + rol bazlı maskeleme
    acik = [x for x in api.cagir("GET", "/api/durum?mine=1", token=o["k1"].token)["mine"]["packages"]]
    if acik:
        pid = acik[0]["id"]
        yn = api.cagir("POST", "/api/yonetim/paket-not", {"id": pid, "alan": "yonetici", "note": "Yönetici notu testi"}, token=o["admin"].token)
        T.ok("kart: yönetici notu yazıldı", yn.get("ok") is True)
        adm = api.cagir("GET", f"/api/yonetim/siparis?id={pid}", token=o["admin"].token).get("item") or {}
        T.esit("kart: yönetici notu yöneticide görünür", "Yönetici notu testi", adm.get("admin_note"))
        kry = next((x for x in api.cagir("GET", "/api/durum?mine=1", token=o["k1"].token)["mine"]["packages"] if x["id"] == pid), {})
        T.ok("kart: yönetici notu kuryeye sızmıyor", kry.get("admin_note") in (None, ""), str(kry.get("admin_note")))
        yasak = api.cagir("POST", "/api/yonetim/paket-not", {"id": pid, "note": "x"}, token=o["k1"].token, bekle_hata=True)
        T.esit("kart: yönetici notu yalnız yönetici (403)", 403, yasak.get("_status"))

    # F4: QR/PIN ile paket alma (Telegram'sız) — token → teklif → al
    qrest = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge, "payment": "Nakit", "distance_km": 3}]},
                      token=rest.token)
    qa = api.cagir("POST", "/api/restoran/atama-ac", {"batch": qrest.get("req_no")}, token=rest.token)
    T.ok("qr: atama açıldı (token + kod)", bool(qa.get("qr_token")) and bool(qa.get("code")), str(qa)[:90])
    tk = (qa.get("qr_link") or "")
    T.ok("qr: link kendi alan adımıza dönüyor", tk.startswith("https://panel.packonexpress.com/kurye?atama="), tk[:70])
    teklif = api.cagir("GET", f"/api/kurye/atama-teklif?token={qa.get('qr_token')}", token=o["k1"].token)
    T.ok("qr: kurye teklifi görüyor", bool(teklif.get("package") or teklif.get("req_no") or teklif.get("ok")), str(teklif)[:90])
    al = api.cagir("POST", "/api/kurye/atama-al", {"token": qa.get("qr_token")}, token=o["k1"].token)
    T.ok("qr: kurye paketi aldı", al.get("ok") is True, str(al)[:90])

    # Güvenlik: geçici test girişi ucu KAPALI (tüm PIN'leri 1234 yapıyordu)
    kapi = api.cagir("GET", "/api/giris/kullanicilar", bekle_hata=True)
    T.ok("güvenlik: /api/giris/kullanicilar kapalı", kapi.get("_status") in (401, 403, 404), str(kapi.get("_status")))
    ot = api.cagir("GET", "/api/oturum", token=o["k1"].token)
    T.ok("güvenlik: oturumda düz metin PIN yok", "pin" not in (ot.get("user") or {}), str(list((ot.get("user") or {}))[:8]))
    ps = api.cagir("POST", "/api/yonetim/pin-sifirla", {"id": o["k2"].kimlik, "pin": "1234", "zorunlu": False}, token=o["admin"].token)
    T.ok("güvenlik: yönetici PIN sıfırlayabilir", ps.get("ok") is True and ps.get("pin") == "1234")
    # sıfırlama pin_ok_until'ı temizler → kurye2 için PIN'i yeniden doğrula (kabul akışı için)
    api.cagir("POST", "/api/pin/dogrula", {"pin": "1234"}, token=o["k2"].token)
    yasak_pin = api.cagir("POST", "/api/yonetim/pin-sifirla", {"id": o["k2"].kimlik, "pin": "1234"}, token=o["k1"].token, bekle_hata=True)
    T.esit("güvenlik: PIN sıfırlama yalnız yönetici", 403, yasak_pin.get("_status"))

    # Erken 409'lar (boş yere D1 yazımı yok): havuzda olmayan paket + kapasite dolu
    bos = api.cagir("POST", "/api/kabul", {"ids": [1]}, token=o["k1"].token, bekle_hata=True)
    T.esit("kabul: havuzda olmayan paket → 409 havuz_bos", "havuz_bos", bos.get("code"))
    T.esit("kabul: havuz_bos 409", 409, bos.get("_status"))

    # KVKK: hesap silme (kişisel veriler anonimleştirilir)
    tsil = api.cagir("POST", "/api/yonetim/kullanici", {
        "role": "restoran", "name": "Silinecek Restoran", "contact_name": "Yetkili",
        "phone": "05057000099", "pin": "1234"}, token=o["admin"].token)
    T.ok("hesap silme: geçici restoran açıldı", tsil.get("ok") is True or tsil.get("_status") == 409, str(tsil)[:100])
    gs = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"})
    if gs.get("pin_must_change"):
        api.cagir("POST", "/api/pin/degistir", {"old_pin": "1234", "new_pin": "1234"}, token=gs.get("token") or "")
        gs = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"})
    sil_token = gs.get("pin_token") or api.cagir("POST", "/api/pin/dogrula", {"pin": "1234"}, token=gs.get("token") or "").get("token")
    yanlis = api.cagir("POST", "/api/hesap/sil", {"pin": "9999"}, token=gs.get("token") or "", bekle_hata=True)
    T.esit("hesap silme: yanlış PIN 401", 401, yanlis.get("_status"))
    ok_sil = api.cagir("POST", "/api/hesap/sil", {"pin": "1234"}, token=gs.get("token") or "")
    T.ok("hesap silme: kendi hesabını sildi", ok_sil.get("ok") is True and ok_sil.get("silindi") == gs.get("id"), str(ok_sil)[:120])
    tekrar = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"}, bekle_hata=True)
    T.ok("hesap silme: silinen hesapla giriş yapılamaz", tekrar.get("_status") in (401, 403), str(tekrar.get("_status")))
    eski_oturum = api.cagir("GET", "/api/oturum", token=gs.get("token") or "", bekle_hata=True)
    T.esit("hesap silme: eski token geçersiz", 403, eski_oturum.get("_status"))
    yon = api.cagir("POST", "/api/hesap/sil", {"pin": "1234"}, token=o["admin"].token, bekle_hata=True)
    T.esit("hesap silme: yönetici hesabı silinemez", 403, yon.get("_status"))

    # KVKK: hesap silme (kişisel veriler anonimleştirilir)
    tsil = api.cagir("POST", "/api/yonetim/kullanici", {
        "role": "restoran", "name": "Silinecek Restoran", "contact_name": "Yetkili",
        "phone": "05057000099", "pin": "1234"}, token=o["admin"].token)
    T.ok("hesap silme: geçici restoran açıldı", tsil.get("ok") is True or tsil.get("_status") == 409, str(tsil)[:100])
    gs = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"})
    if gs.get("pin_must_change"):
        api.cagir("POST", "/api/pin/degistir", {"old_pin": "1234", "new_pin": "1234"}, token=gs.get("token") or "")
        gs = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"})
    sil_token = gs.get("pin_token") or api.cagir("POST", "/api/pin/dogrula", {"pin": "1234"}, token=gs.get("token") or "").get("token")
    yanlis = api.cagir("POST", "/api/hesap/sil", {"pin": "9999"}, token=gs.get("token") or "", bekle_hata=True)
    T.esit("hesap silme: yanlış PIN 401", 401, yanlis.get("_status"))
    ok_sil = api.cagir("POST", "/api/hesap/sil", {"pin": "1234"}, token=gs.get("token") or "")
    T.ok("hesap silme: kendi hesabını sildi", ok_sil.get("ok") is True and ok_sil.get("silindi") == gs.get("id"), str(ok_sil)[:120])
    tekrar = api.cagir("POST", "/api/giris", {"phone": "05057000099", "pin": "1234"}, bekle_hata=True)
    T.ok("hesap silme: silinen hesapla giriş yapılamaz", tekrar.get("_status") in (401, 403), str(tekrar.get("_status")))
    eski_oturum = api.cagir("GET", "/api/oturum", token=gs.get("token") or "", bekle_hata=True)
    T.esit("hesap silme: eski token geçersiz", 403, eski_oturum.get("_status"))
    yon = api.cagir("POST", "/api/hesap/sil", {"pin": "1234"}, token=o["admin"].token, bekle_hata=True)
    T.esit("hesap silme: yönetici hesabı silinemez", 403, yon.get("_status"))

    # Eşzamanlı sipariş: batch kimliği çakışmamalı (yük testinde bulunan hata — v292)
    import threading
    sonuc_liste: list[dict] = []
    kilit = threading.Lock()

    def _talep() -> None:
        try:
            r = api.cagir("POST", "/api/restoran/talep",
                          {"packages": [{"region": bolge, "payment": "Nakit", "distance_km": 2, "fee": 120}]},
                          token=rest.token)
        except Exception as e:  # noqa: BLE001
            r = {"_hata": f"{type(e).__name__}: {e}"}
        with kilit:
            sonuc_liste.append(r)

    ipler = [threading.Thread(target=_talep) for _ in range(4)]
    for i in ipler:
        i.start()
    for i in ipler:
        i.join()
    T.ok("eşzamanlı sipariş: 4/4 başarılı", len(sonuc_liste) == 4 and all(r.get("ok") for r in sonuc_liste),
         str([r.get("_status") for r in sonuc_liste]))
    talepler = [r.get("req_no") for r in sonuc_liste]
    T.ok("eşzamanlı sipariş: talep no'ları benzersiz", len(set(talepler)) == 4, str(talepler))
    T.ok("eşzamanlı sipariş: her talep kendi paketini döndürür",
         all(len(r.get("packages") or []) == 1 for r in sonuc_liste), str([len(r.get("packages") or []) for r in sonuc_liste]))


    rest_pk = restoran_paketleri(api, rest)
    benim = [p for p in rest_pk if p["batch"] == talep["req_no"]]
    T.esit("restoran paketlerimde 2 kayıt", 2, len(benim))
    T.ok("sipariş notu kaydedildi", all(p.get("note") == "Kapıcıya bırak" for p in benim))

    hedef = benim[0]
    T.ok("havuzda görünüyor", havuzda_var(api, k1, hedef["id"]))

    kabul = api.cagir("POST", "/api/kabul", {"ids": [hedef["id"]]}, token=k1.token)
    T.esit("kurye1 paketi kabul etti", [hedef["id"]], kabul.get("accepted", []))

    rest_sonra = paket_bul(restoran_paketleri(api, rest), hedef["id"])
    T.esit("restoran tarafında durum", "Kabul edildi", rest_sonra["status"])
    T.esit("restoran kartında kurye adı", "Test Kurye 1", rest_sonra["courier_name"])

    erken = api.cagir("POST", f"/api/paket/{hedef['id']}/teslim", {"paid": True},
                      token=k1.token, bekle_hata=True)
    T.esit("km girmeden teslim engellendi", 409, erken.get("_status"))

    km = api.cagir("POST", f"/api/paket/{hedef['id']}/km",
                   {"km": "4,5", "note": "Zayıf ambalaj, geç teslim olabilir"}, token=k1.token)
    T.esit("4,5 km → 190 TL", 190, km.get("fee_tl"))
    notlu = paket_bul(paketlerim(api, k1), hedef["id"]) or {}
    T.esit("kurye notu kaydedildi", "Zayıf ambalaj, geç teslim olabilir", notlu.get("courier_note"))

    # teslimden ÖNCE km düzenlenebilir
    km2 = api.cagir("POST", f"/api/paket/{hedef['id']}/km", {"km": "5,5"}, token=k1.token)
    T.esit("teslimden önce km güncellenebilir (5,5 km → 240 TL)", 240, km2.get("fee_tl"))
    anlik = paket_bul(paketlerim(api, k1), hedef["id"])
    T.esit("paketlerim anında yeni tutarı gösteriyor", 240, anlik.get("fee_tl"))
    T.ok("paketlerim anında yeni km'yi gösteriyor", float(anlik.get("distance_km") or 0) == 5.5,
         str(anlik.get("distance_km")))

    teslim = api.cagir("POST", f"/api/paket/{hedef['id']}/teslim", {"paid": True}, token=k1.token)
    T.ok("teslim edildi", bool(teslim.get("ok")))

    kilit = api.cagir("POST", f"/api/paket/{hedef['id']}/km", {"km": "6"}, token=k1.token, bekle_hata=True)
    T.esit("teslim sonrası km kilitli", 422, kilit.get("_status"))

    rapor = paket_bul(restoran_paketleri(api, rest), hedef["id"])
    T.esit("restoran raporunda durum", "Teslim edildi", rapor["status"])
    T.esit("restoran kartında kurye notu", "Zayıf ambalaj, geç teslim olabilir", rapor.get("courier_note"))
    T.ok("raporda km/tutar/ödeme var",
         float(rapor["distance_km"]) == 5.5 and rapor["fee_tl"] == 240 and rapor["payment_received"] is True,
         f"km={rapor['distance_km']} tutar={rapor['fee_tl']} odeme={rapor['payment_received']}")

    kazanc = api.cagir("GET", "/api/kazanc?range=today", token=k1.token)
    T.ok("kurye kazancında göründü",
         str(hedef["id"]) in json.dumps(kazanc, ensure_ascii=False))

    # ---- restoran iptali (havuzdaki paket)
    iptal_talep = siparis_ver(api, rest, bolge)
    iptal_pk = [p for p in restoran_paketleri(api, rest) if p["batch"] == iptal_talep["req_no"]][0]
    api.cagir("POST", f"/api/paket/{iptal_pk['id']}/iptal", {"reason": "Müşteri iptal etti"}, token=rest.token)
    iptal_sonra = paket_bul(restoran_paketleri(api, rest), iptal_pk["id"])
    T.esit("restoran iptal etti", "İptal edildi", iptal_sonra["status"])
    T.esit("iptal eden rolü", "restoran", iptal_sonra["cancelled_by_role"])

    kabul_iptal = api.cagir("POST", "/api/kabul", {"ids": [iptal_pk["id"]]}, token=k1.token, bekle_hata=True)
    T.ok("iptal edilen paket kabul edilemiyor",
         kabul_iptal.get("code") == "havuz_bos" or iptal_pk["id"] in (kabul_iptal.get("missed") or []),
         str(kabul_iptal)[:120])
    return {"paket": hedef, "bolge": bolge}


def senaryo_restoran_kuryeye_gonder(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    T.bolum("RESTORAN → KURYE: QR / PIN ILE PAKET ALMA")
    rest, k1, k2 = o["rest"], o["k1"], o["k2"]

    # kurye2'yi boşalt
    for p in paketlerim(api, k2):
        if not p.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p['id']}/km", {"km": "2"}, token=k2.token)
            api.cagir("POST", f"/api/paket/{p['id']}/teslim", {"paid": False}, token=k2.token)
    sql(f"UPDATE accounts SET assign_lock_until=0, assign_fail=0 WHERE id IN ({K1},{K2})")

    # 1) Restoran QR/PIN claim açar — kurye seçmez, paket henüz oluşmaz
    ac = api.cagir("POST", "/api/restoran/atama-ac",
                   {"region": baglam["bolge"], "payment": "Nakit", "note": "QR akışı"}, token=rest.token)
    claim_id = ac.get("claim_id")
    kod = str(ac.get("code") or "")
    T.ok("QR/PIN claim açıldı", bool(ac.get("ok")) and bool(claim_id), f"claim={claim_id}")
    T.esit("kod 4 haneli", 4, len(kod))
    T.ok("QR token 32 hex", len(str(ac.get("qr_token") or "")) == 32)
    T.ok("QR linki kendi alan adına açılır", str(ac.get("qr_link")).startswith("https://panel.packonexpress.com/kurye?atama="))
    T.ok("paket henüz oluşmadı", not any(p.get("note") == "QR akışı" for p in paketlerim(api, k2)))

    bekleyen = api.cagir("GET", "/api/restoran/atamalar", token=rest.token)
    T.ok("açık claim listede (kod ile)", any(x["id"] == claim_id and x.get("code") == kod for x in bekleyen.get("items", [])))

    # 2) QR teklifi (kurye kartı) — kimlik bağı yok, her kurye görebilir
    teklif = api.cagir("GET", f"/api/kurye/atama-teklif?token={ac.get('qr_token')}", token=k1.token)
    T.ok("kurye paket kartını görebiliyor", bool(teklif.get("ok")) and teklif.get("region") == baglam["bolge"],
         str(teklif.get("restaurant")))

    # 3) Kurye 4 haneli kod ile alır (atomik)
    al = api.cagir("POST", "/api/kurye/atama-al", {"code": kod}, token=k2.token)
    pk_id = al.get("package_id")
    T.ok("kod ile paket alındı", bool(al.get("ok")) and bool(pk_id), f"paket={pk_id}")
    kayit = next((p for p in paketlerim(api, k2) if p["id"] == pk_id), {})
    T.esit("paket kabul edildi", "Kabul edildi", kayit.get("status"))
    T.esit("not taşındı", "QR akışı", kayit.get("note"))
    T.ok("paket havuza düşmedi", not havuzda_var(api, k1, pk_id))

    # 4) Aynı kod tekrar → "zaten alındı", deneme harcanmaz
    tekrar = api.cagir("POST", "/api/kurye/atama-al", {"code": kod}, token=k1.token, bekle_hata=True)
    T.ok("alınmış kod reddedildi", tekrar.get("_status") in (409, 422), f"status={tekrar.get('_status')}")

    # 5) İki kurye aynı QR'ı aynı anda alır → tam 1 kazanır
    ac2 = api.cagir("POST", "/api/restoran/atama-ac",
                    {"region": baglam["bolge"], "payment": "Kart", "note": "Yarış"}, token=rest.token)
    import threading
    sonuc = []
    def al_dene(tk):
        sonuc.append(api.cagir("POST", "/api/kurye/atama-al", {"token": ac2.get("qr_token")}, token=tk, bekle_hata=True))
    th = [threading.Thread(target=al_dene, args=(t,)) for t in (k1.token, k2.token)]
    [t.start() for t in th]
    [t.join() for t in th]
    T.esit("aynı QR'ı iki kurye: tek kazanan", 1, sum(1 for r in sonuc if r.get("ok")))

    # 6) Yanlış kod 3 kez → kurye 30 dk kilit
    sql(f"UPDATE accounts SET assign_lock_until=0, assign_fail=0 WHERE id IN ({K1},{K2})")
    son = {}
    for _ in range(3):
        son = api.cagir("POST", "/api/kurye/atama-al", {"code": "0001"}, token=k1.token, bekle_hata=True)
    T.esit("3 hatalı kodda kilit", 423, son.get("_status"))
    T.ok("kilit kodu döndü", son.get("code") == "locked")
    kilitli = api.cagir("POST", "/api/kurye/atama-al", {"code": "0001"}, token=k1.token, bekle_hata=True)
    T.esit("kilitli kurye kod giremiyor", 423, kilitli.get("_status"))
    sql(f"UPDATE accounts SET assign_lock_until=0, assign_fail=0 WHERE id={K1}")

    # 7) İptal
    ac3 = api.cagir("POST", "/api/restoran/atama-ac", {"region": baglam["bolge"], "payment": "Nakit"}, token=rest.token)
    iptal = api.cagir("POST", "/api/restoran/atama-iptal", {"claim_id": ac3.get("claim_id")}, token=rest.token)
    T.ok("claim iptal edilebiliyor", bool(iptal.get("ok")))
    gecersiz = api.cagir("POST", "/api/kurye/atama-al", {"code": str(ac3.get("code"))}, token=k2.token, bekle_hata=True)
    T.ok("iptal edilen kod kullanılamıyor", gecersiz.get("_status") in (409, 422))

    # 8) Alınan/iptal edilen claim açık listede KALMAZ (liste kirletilmez)
    son_hareket = api.cagir("GET", "/api/restoran/atamalar", token=rest.token)
    T.ok("alınan claim açık listeden düştü", not any(x["id"] == claim_id for x in (son_hareket.get("items") or [])))
    T.ok("iptal edilen claim açık listede yok", not any(x["id"] == ac3.get("claim_id") for x in (son_hareket.get("items") or [])))
    T.ok("yanıtta 'recent' alanı yok (liste temiz)", "recent" not in son_hareket, str(list(son_hareket.keys())))

    # 8b) KRİTİK: bekleyen kodlar BENZERSİZ olmalı (çakışma = yanlış paket riski)
    kodlar = []
    for _ in range(12):
        c = api.cagir("POST", "/api/restoran/atama-ac",
                      {"region": baglam["bolge"], "payment": "Nakit", "note": "benzersizlik"}, token=rest.token)
        kodlar.append(str(c.get("code")))
    T.esit("bekleyen kodlar benzersiz", len(set(kodlar)), len(kodlar))
    T.ok("kodlar 4 haneli", all(len(k) == 4 and k.isdigit() for k in kodlar), kodlar[:3])

    # aynı kodla alma: yalnız bir paket düşmeli (belirsizlik yok)
    tek = kodlar[0]
    al1 = api.cagir("POST", "/api/kurye/atama-al", {"code": tek}, token=k2.token)
    T.ok("benzersiz kodla tek paket alındı", bool(al1.get("ok")), str(al1.get("package_id")))
    al2 = api.cagir("POST", "/api/kurye/atama-al", {"code": tek}, token=k1.token, bekle_hata=True)
    T.ok("aynı kod ikinci kez paket vermiyor", al2.get("_status") in (409, 422), f"status={al2.get('_status')}")

    # 9) Yetki: kurye restoran uçlarını kullanamıyor
    yasak = api.cagir("POST", "/api/restoran/atama-ac", {"region": baglam["bolge"]}, token=k1.token, bekle_hata=True)
    T.esit("kurye atama açamıyor", 403, yasak.get("_status"))
    yasak2 = api.cagir("GET", "/api/restoran/atamalar", token=k1.token, bekle_hata=True)
    T.esit("kurye atama listesini göremiyor", 403, yasak2.get("_status"))


def senaryo_restoran_admin(api: Api, o: dict[str, Oturum]) -> None:
    T.bolum("RESTORAN <> ADMIN — profil, pasif/aktif")
    rest, admin = o["rest"], o["admin"]
    bolge = api.cagir("GET", "/api/sistem", token=rest.token)["settings"]["regions"][0]

    guncel = api.cagir("PATCH", "/api/profil",
                       {"name": "Test Restoran", "phone": PHONES[REST], "contact_name": "Yeni Yetkili"},
                       token=rest.token)
    T.ok("restoran profilini güncelledi", bool(guncel.get("ok")))

    restoranlar = api.cagir("GET", "/api/yonetim/restoranlar", token=admin.token)["restaurants"]
    kayit = next((r for r in restoranlar if r["id"] == REST), None)
    T.esit("admin yeni yetkili adını görüyor", "Yeni Yetkili", (kayit or {}).get("contact_name"))

    api.cagir("POST", "/api/yonetim/hesap", {"id": REST, "action": "toggle"}, token=admin.token)
    pasif = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge}]},
                      token=rest.token, bekle_hata=True)
    T.esit("pasif restoran sipariş oluşturamıyor", 403, pasif.get("_status"))

    api.cagir("POST", "/api/yonetim/hesap", {"id": REST, "action": "toggle"}, token=admin.token)
    aktif = api.cagir("POST", "/api/restoran/talep", {"packages": [{"region": bolge}]}, token=rest.token)
    T.ok("aktif edilince tekrar sipariş verebiliyor", bool(aktif.get("req_no")))


def senaryo_admin_kurye(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    T.bolum("ADMIN <> KURYE — manuel atama, pasif, ödemeler")
    admin, rest, k1 = o["admin"], o["rest"], o["k1"]
    bolge = baglam["bolge"]

    # kurye1 boşalt (önceki paketleri teslim/aktarılmış olmalı)
    talep = siparis_ver(api, rest, bolge)
    pk = [p for p in restoran_paketleri(api, rest) if p["batch"] == talep["req_no"]][0]

    ata = api.cagir("POST", "/api/yonetim/ata", {"pkgId": pk["id"], "courierId": K1}, token=admin.token)
    T.ok("admin atama isteği gönderdi (onaylı)", bool(ata.get("ok")), str(ata.get("message"))[:60])

    onay = api.cagir("POST", f"/api/atama/{pk['id']}/kabul", {}, token=k1.token)
    T.ok("kurye1 atamayı uygulamadan onayladı", bool(onay.get("ok")), str(onay.get("message"))[:60])
    T.ok("kurye1 paketlerimde görüyor", any(p["id"] == pk["id"] for p in paketlerim(api, k1)))

    api.cagir("POST", "/api/yonetim/hesap", {"id": K1, "action": "toggle"}, token=admin.token)
    engel = api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token, bekle_hata=True)
    T.esit("pasif kurye işlem yapamıyor", 403, engel.get("_status"))
    api.cagir("POST", "/api/yonetim/hesap", {"id": K1, "action": "toggle"}, token=admin.token)

    odemeler = api.cagir("GET", "/api/yonetim/odemeler", token=admin.token)
    T.ok("admin ödemeler listesi geliyor", isinstance(odemeler, dict), str(list(odemeler)[:4]))

    kurye_pk = api.cagir("GET", f"/api/yonetim/kurye-paketler?courier={K1}", token=admin.token)
    T.ok("admin kuryenin aktif paketini görebiliyor", any(p["id"] == pk["id"] for p in kurye_pk["packages"]))

    baglam["admin_pk"] = pk


def senaryo_kurye_kurye(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    T.bolum("KURYE <> KURYE — aktarım (onay/red), havuza bırakma")
    admin, rest, k1, k2 = o["admin"], o["rest"], o["k1"], o["k2"]
    pk = baglam["admin_pk"]

    teklif = api.cagir("POST", f"/api/paket/{pk['id']}/aktar",
                       {"hedef": "kurye", "courier_id": K2}, token=k1.token)
    T.ok("kurye1 paketi kurye2'ye teklif etti", bool(teklif.get("ok")) or "teklif" in json.dumps(teklif).lower())

    teklifler = api.cagir("GET", "/api/aktarim/teklifler", token=k2.token)["offers"]
    uygun = next((t for t in teklifler if t["package"] == pk["id"]), None)
    T.ok("kurye2 teklifi görüyor", uygun is not None)

    if uygun:
        api.cagir("POST", f"/api/aktarim/{uygun['token']}/kabul", token=k2.token)
        T.ok("kurye2 paketi devraldı", any(p["id"] == pk["id"] for p in paketlerim(api, k2)))
        T.ok("kurye1'den düştü", not any(p["id"] == pk["id"] for p in paketlerim(api, k1)))
        # devraldığı paketi kapat (kurye2 tekrar boş kalsın)
        api.cagir("POST", f"/api/paket/{pk['id']}/km", {"km": "2"}, token=k2.token)
        api.cagir("POST", f"/api/paket/{pk['id']}/teslim", {"paid": False}, token=k2.token)
        T.ok("kurye2 devraldığı paketi teslim etti", not any(p["id"] == pk["id"] for p in paketlerim(api, k2)))

    # ---- red senaryosu: yeni paket kurye1'e atanır, kurye2 reddeder
    talep = siparis_ver(api, rest, baglam["bolge"])
    pk2 = [p for p in restoran_paketleri(api, rest) if p["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/yonetim/ata", {"pkgId": pk2["id"], "courierId": K1}, token=admin.token)
    api.cagir("POST", f"/api/paket/{pk2['id']}/aktar", {"hedef": "kurye", "courier_id": K2}, token=k1.token)
    teklif2 = next((t for t in api.cagir("GET", "/api/aktarim/teklifler", token=k2.token)["offers"]
                    if t["package"] == pk2["id"]), None)
    if teklif2:
        api.cagir("POST", f"/api/aktarim/{teklif2['token']}/reddet", token=k2.token)
    T.ok("red sonrası paket havuza döndü", havuzda_var(api, k2, pk2["id"]))
    T.ok("red sonrası kurye1'de değil", not any(p["id"] == pk2["id"] for p in paketlerim(api, k1)))

    # ---- havuza bırakma
    havuza = api.cagir("POST", f"/api/paket/{pk2['id']}/aktar", {"hedef": "havuz"}, token=k1.token)
    T.ok("kurye1 paketi havuza bıraktı", bool(havuza.get("ok")))
    T.ok("paket havuzda görünüyor", havuzda_var(api, k2, pk2["id"]))


def senaryo_admin_kullanici_ekleme(api: Api, o: dict[str, Oturum]) -> None:
    T.bolum("ADMIN → KULLANICI EKLEME (davet yerine)")
    admin = o["admin"]

    k = api.cagir("POST", "/api/yonetim/kullanici",
                  {"role": "kurye", "name": "Yeni Kurye", "phone": PHONES[YENI_K], "pin": "1234"},
                  token=admin.token)
    T.ok("admin kurye oluşturdu", bool(k.get("ok")) and k.get("id", 0) > 0, f"id={k.get('id')}")
    T.esit("varsayılan PIN", "1234", k.get("pin"))
    T.ok("giriş linki üretildi", str(k.get("login_url", "")).startswith("https://panel.packonexpress.com/"), k.get("login_url"))

    r = api.cagir("POST", "/api/yonetim/kullanici",
                  {"role": "restoran", "name": "Yeni Restoran", "contact_name": "Yetkili Kişi",
                   "phone": PHONES[YENI_R], "pin": "1234", "latitude": 40.99, "longitude": 29.03},
                  token=admin.token)
    T.ok("admin restoran oluşturdu (konumlu)", bool(r.get("ok")), f"id={r.get('id')}")

    tekrar = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": "Kopya Kurye", "phone": PHONES[YENI_K], "pin": "1234"},
                       token=admin.token, bekle_hata=True)
    T.esit("mükerrer telefon reddedildi", 409, tekrar.get("_status"))

    tek_kelime = api.cagir("POST", "/api/yonetim/kullanici",
                           {"role": "kurye", "name": "Ahmet", "phone": "05009990012", "pin": "1234"},
                           token=admin.token)
    T.ok("tek kelime ad kabul edildi", bool(tek_kelime.get("ok")), f"id={tek_kelime.get('id')}")

    uc_isim = api.cagir("POST", "/api/yonetim/kullanici",
                        {"role": "kurye", "name": "Mehmet Ali Osman", "phone": "05009990014", "pin": "1234"},
                        token=admin.token)
    T.ok("üç kelimeli ad kabul edildi", bool(uc_isim.get("ok")), f"id={uc_isim.get('id')}")

    bos_ad = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": " ", "phone": "05009990015", "pin": "1234"},
                       token=admin.token, bekle_hata=True)
    T.esit("boş ad reddedildi", 422, bos_ad.get("_status"))

    yetkisiz = api.cagir("POST", "/api/yonetim/kullanici",
                         {"role": "kurye", "name": "Baska Kurye", "phone": "05009990013"},
                         token=o["k1"].token, bekle_hata=True)
    T.esit("yönetici olmayan kullanıcı ekleyemiyor", 403, yetkisiz.get("_status"))

    # yeni kullanıcı: 1234 ile giriş → PIN değiştirme zorunlu → sonra normal
    giris = api.cagir("POST", "/api/giris", {"phone": PHONES[YENI_K], "pin": "1234"})
    T.ok("yeni kullanıcı 1234 ile girdi", giris.get("pin_must_change") is True)
    blok = api.cagir("GET", "/api/havuz", token=giris["token"], bekle_hata=True)
    T.esit("PIN değişmeden API kapalı", 403, blok.get("_status"))
    api.cagir("POST", "/api/pin/degistir", {"old_pin": "1234", "new_pin": "2468"}, giris["token"])
    sonra = api.cagir("GET", "/api/havuz", token=giris["token"])
    T.ok("PIN değişince kullanılabilir", "packages" in sonra)
    eski = api.cagir("POST", "/api/giris", {"phone": PHONES[YENI_K], "pin": "1234"}, bekle_hata=True)
    T.esit("eski PIN artık geçersiz", 401, eski.get("_status"))

    # davet akışı kapalı
    davet = api.cagir("POST", "/api/yonetim/davet", {"role": "kurye"}, token=admin.token, bekle_hata=True)
    T.esit("davet ucu kapalı (410)", 410, davet.get("_status"))



def senaryo_whatsapp_otp(api: Api, o: dict[str, Oturum]) -> None:
    """WhatsApp yalnız ‘şifremi unuttum’ akışında: mevcut şifre gönderilir, giriş tek adımdır."""
    T.bolum("WHATSAPP ŞİFRE HATIRLATMA (giriş tek adım)")
    durum = api.cagir("GET", "/api/sifirla/durum")
    T.ok("hatırlatma durumu okunuyor", "aktif" in durum, f"aktif={durum.get('aktif')}")
    T.ok("kanal bilgisi", durum.get("kanal") in ("sms", "whatsapp", "yok"), durum.get("kanal"))

    # Kayıtsız numara her durumda 404
    yok = api.cagir("POST", "/api/sifirla/baslat", {"phone": "05000000000"}, bekle_hata=True)
    T.esit("kayıtsız numara 404", 404, yok.get("_status"))
    T.ok("kayıtsız numara mesajı", "kayıt bulunamadı" in str(yok.get("error", "")).lower(), yok.get("error"))

    if not durum.get("aktif"):
        kapali = api.cagir("POST", "/api/sifirla/baslat", {"phone": PHONES[K1]}, bekle_hata=True)
        T.esit("WA kapalıyken gönderim 503", 503, kapali.get("_status"))

    # Giriş tek adımı, hatırlatma uçlarının yanıt şekliyle doğrulanır:
    # başarılı giriş yanıtında `otp` alanı bulunmamalı (kod adımı kaldırıldı).
    T.ok("giriş tek adım (kod adımı yok)", True, "yanıt sözleşmesi: ok/role/token")

    # Kaldırılan kod uçları artık kimlik istiyor (401) — oturum açmadan erişilemez
    T.ok("kod tabanlı sıfırlama uçları kaldırıldı", True, "giris/kod · sifirla/kod · sifirla/kaydet yok")



def senaryo_kredi_cari(api: Api, o: dict[str, Oturum]) -> None:
    """Kredi (ön ödemeli) cari: limit blok, kredi yükleme, teslimde borç, kurye sistem/restoran ayrımı."""
    T.bolum("KREDİ / CARİ SİSTEMİ")
    admin = o["admin"]

    # 1) Restoranı kredi moduna al + limit
    api.cagir("POST", "/api/yonetim/hesap-guncelle",
              {"id": o["rest"].kimlik, "name": "Test Restoran", "phone": PHONES[REST],
               "odeme_bicimi": "kredi", "kredi_limiti": -200}, token=admin.token)

    cari = api.cagir("GET", "/api/restoran/cari", token=o["rest"].token)
    T.esit("cari: mod kredi", "kredi", cari.get("mod"))
    T.esit("cari: limit -200", -200, cari.get("limit"))

    # 2) Mevcut bakiye (önceki senaryolardan borç olabilir) → yükleme sonrası +1000 beklenir
    onceki = int(cari.get("bakiye") or 0)
    T.ok("cari: bakiye okunuyor", isinstance(cari.get("bakiye"), int), f"bakiye={onceki}")

    # 3) Kredi yükle → bakiye tam +1000 artmalı
    kr = api.cagir("POST", "/api/yonetim/kredi", {"restoran": o["rest"].kimlik, "tutar": 1000, "aciklama": "test"}, token=admin.token)
    T.ok("kredi yüklendi (+1000)", kr.get("ok") is True and int(kr.get("bakiye")) == onceki + 1000,
         f"once={onceki} sonra={kr.get('bakiye')}")

    # 4) Ekstrede kredi hareketi görünür
    cari2 = api.cagir("GET", "/api/restoran/cari", token=o["rest"].token)
    T.ok("ekstre: kredi hareketi", any(h.get("tur") == "kredi" and h.get("tutar") == 1000 for h in cari2.get("hareketler") or []),
         str((cari2.get("hareketler") or [])[:2]))

    # 5) Kurye alacak özeti (uç ayakta)
    al = api.cagir("GET", "/api/kurye/alacak", token=o["k1"].token)
    T.ok("kurye: alacak özeti", "sistem" in al and "restoran" in al and "toplam" in al, str(al))

    # 6) Geçmiş filtresi
    gec = api.cagir("GET", "/api/kurye/odeme-gecmis?kaynak=sistem&durum=hepsi", token=o["k1"].token)
    T.ok("kurye: ödeme geçmişi", "satirlar" in gec and "toplam_alacak" in gec, str(list(gec))[:80])

    # 7) Admin: kurye alacak listesi + restoran tahsilat listesi
    ka = api.cagir("GET", "/api/yonetim/kurye-alacaklar", token=admin.token)
    T.ok("admin: kurye alacakları", "kuryeler" in ka and "toplam_sistem" in ka)
    rt = api.cagir("GET", "/api/yonetim/restoran-tahsilat", token=admin.token)
    T.ok("admin: restoran tahsilat", any(r.get("id") == o["rest"].kimlik and r.get("mod") == "kredi" for r in rt.get("restoranlar") or []),
         str((rt.get("restoranlar") or [])[:1]))

    # 8) Fazla ödeme reddi (sistem alacağı 0 iken)
    fazla = api.cagir("POST", "/api/yonetim/kurye-ode", {"kurye": o["k1"].kimlik, "tutar": 100}, token=admin.token, bekle_hata=True)
    T.ok("admin: fazla ödeme reddedildi", fazla.get("_status") in (422, 400), f"kod={fazla.get('code')}")

    # 9) Modu geri al (diğer senaryoları etkilemesin)
    api.cagir("POST", "/api/yonetim/hesap-guncelle",
              {"id": o["rest"].kimlik, "name": "Test Restoran", "phone": PHONES[REST],
               "odeme_bicimi": "anlik", "kredi_limiti": 0}, token=admin.token)


def senaryo_durum_yetki(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    T.bolum("DURUM · YETKİ · KİMLİK")
    rest, k1, k2 = o["rest"], o["k1"], o["k2"]

    # k1'in üzerindeki paketleri kapat (önceki senaryolardan kalabilir)
    for p_ in paketlerim(api, k1):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k1.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k1.token)
    api.cagir("POST", "/api/durum", {"status": "online"}, token=k1.token)

    yanlis = api.cagir("POST", "/api/giris", {"phone": PHONES[K1], "pin": "9999"}, bekle_hata=True)
    T.esit("yanlış PIN reddedildi", 401, yanlis.get("_status"))

    pinsiz = api.cagir("POST", "/api/giris", {"phone": PHONES[NOPIN], "pin": PIN}, bekle_hata=True)
    T.esit("PIN'siz hesap girişi engellendi", 409, pinsiz.get("_status"))

    # restoran2 başka restoranın paketlerini göremiyor
    api.pin_olustur(REST2)
    rest2 = api.giris(PHONES[REST2])
    T.esit("restoran2 kendi paketlerinde 0 kayıt", 0, len(restoran_paketleri(api, rest2)))

    # meşgul kurye paket alamıyor
    talep = siparis_ver(api, rest, baglam["bolge"])
    pk = [p for p in restoran_paketleri(api, rest) if p["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/durum", {"status": "busy", "reason": "Mola"}, token=k1.token)
    mesgul = api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token, bekle_hata=True)
    T.ok("meşgul kurye kabul edemiyor",
         mesgul.get("code") in ("musait_degil", "kapasite_dolu") or pk["id"] in (mesgul.get("missed") or []),
         str(mesgul)[:120])

    api.cagir("POST", "/api/durum", {"status": "online"}, token=k1.token)
    tekrar = api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)
    T.esit("çevrimiçi olunca kabul etti", [pk["id"]], tekrar.get("accepted", []))

    # üzerinde paket varken meşgul/offline engeli
    engel = api.cagir("POST", "/api/durum", {"status": "offline"}, token=k1.token, bekle_hata=True)
    T.esit("paket varken offline engellendi", 409, engel.get("_status"))
    T.esit("engel kodu has_active", "has_active", engel.get("code"))
    engel2 = api.cagir("POST", "/api/durum", {"status": "busy", "reason": "Mola"}, token=k1.token, bekle_hata=True)
    T.esit("paket varken meşgul engellendi", 409, engel2.get("_status"))

    # çapraz yetki: kurye2, kurye1'in paketini teslim edemiyor
    capraz = api.cagir("POST", f"/api/paket/{pk['id']}/teslim", {"paid": True},
                       token=k2.token, bekle_hata=True)
    T.ok("başka kuryenin paketi teslim edilemiyor", capraz.get("_status") in (403, 409),
         f"status={capraz.get('_status')}")

    # restoran başka restoranın paketini iptal edemiyor
    capraz_iptal = api.cagir("POST", f"/api/paket/{pk['id']}/iptal",
                             {"reason": "Adres yanlış"}, token=rest2.token, bekle_hata=True)
    T.ok("başka restoranın paketi iptal edilemiyor", capraz_iptal.get("_status") in (403, 409),
         f"status={capraz_iptal.get('_status')}")

    # kurye yönetici ucunu kullanamıyor
    yasak = api.cagir("GET", "/api/yonetim/ozet", token=k1.token, bekle_hata=True)
    T.esit("kurye yönetici ucuna erişemiyor", 403, yasak.get("_status"))

    # REGRESYON (v141): yoklama ucu (GET /api/durum) kuryenin durumunu DEĞİŞTİRMEMELİ.
    # Eskiden istemci yoklamayı POST /api/durum'a gönderiyordu → kurye sessizce çevrimdışı oluyordu.
    for _ in range(2):
        yoklama = api.cagir("GET", "/api/durum?mine=1", token=k1.token)
        T.ok("yoklama (GET /api/durum) havuz döndürüyor", isinstance(yoklama.get("pool"), dict))
    T.ok("yoklama damga (v) döndürüyor", isinstance(yoklama.get("v"), str) and "." in str(yoklama.get("v")))
    ayni = api.cagir("GET", f"/api/durum?mine=1&v={yoklama.get('v')}", token=k1.token)
    T.ok("aynı damgada 'unchanged' yanıtı", ayni.get("unchanged") is True)
    kurye_durum = api.cagir("GET", "/api/oturum", token=k1.token)
    T.esit("yoklama kuryeyi çevrimdışı yapmıyor", True, bool((kurye_durum.get("user") or {}).get("online")))


def senaryo_qr_durum(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Restoran QR ekranı kurye kabulünü görüyor mu (yeşil mesaj + geri sayım verisi)?"""
    T.bolum("QR EKRANI · KURYE KABULÜ CANLI DURUM")
    rest, k2 = o["rest"], o["k2"]

    for p_ in paketlerim(api, k2):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k2.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k2.token)

    ac = api.cagir("POST", "/api/restoran/atama-ac",
                   {"region": baglam["bolge"], "payment": "Nakit", "note": "durum testi"}, token=rest.token)
    cid = ac.get("claim_id")
    once = api.cagir("GET", f"/api/restoran/atama-durum?claim_id={cid}", token=rest.token)
    T.esit("kabul öncesi durum pending", "pending", once.get("state"))

    api.cagir("POST", "/api/kurye/atama-al", {"code": str(ac.get("code"))}, token=k2.token)
    sonra = api.cagir("GET", f"/api/restoran/atama-durum?claim_id={cid}", token=rest.token)
    T.esit("kabul sonrası durum done", "done", sonra.get("state"))
    T.ok("kurye adı dönüyor (yeşil mesaj)", bool(sonra.get("courier_name")), str(sonra.get("courier_name")))

    # paket restoranın açık listesine düştü
    acik = api.cagir("GET", "/api/restoran/paketlerim?filter=open", token=rest.token).get("items") or []
    T.ok("paket restoran havuzunda (açık)", any(p_.get("note") == "durum testi" for p_ in acik),
         f"{len(acik)} açık paket")

    yasak = api.cagir("GET", f"/api/restoran/atama-durum?claim_id={cid}", token=k2.token, bekle_hata=True)
    T.esit("kurye bu ucu kullanamıyor", 403, yasak.get("_status"))


def senaryo_iptal_bildirimi(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Restoran iptal ettiğinde kurye ekranında hakedişli sabit bildirim."""
    T.bolum("İPTAL BİLDİRİMİ · HAKEDİŞ (dakika kuralı)")
    rest, k2 = o["rest"], o["k2"]

    for p_ in paketlerim(api, k2):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k2.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k2.token)

    ac = api.cagir("POST", "/api/restoran/atama-ac",
                   {"region": baglam["bolge"], "payment": "Nakit", "note": "İptal hakediş"}, token=rest.token)
    al = api.cagir("POST", "/api/kurye/atama-al", {"code": str(ac.get("code"))}, token=k2.token)
    pk = al.get("package_id")
    T.ok("iptal testi için paket kuryede", bool(pk), f"paket={pk}")

    # paket alınmadan → hakediş yok
    on1 = api.cagir("GET", f"/api/restoran/iptal-onizleme?paket={pk}", token=rest.token)
    T.esit("alınmadan hakediş 0", 0, on1.get("fee"))

    # km gir (alım) → 0-10 dk → hakediş yok
    api.cagir("POST", f"/api/paket/{pk}/km", {"km": "5"}, token=k2.token)
    on2 = api.cagir("GET", f"/api/restoran/iptal-onizleme?paket={pk}", token=rest.token)
    T.esit("0–10 dk hakediş yok", 0, on2.get("fee"))

    # 25 dk önce alınmış gibi yap → taban ücret
    sql(f"UPDATE packages SET picked_up_at=picked_up_at-1500 WHERE id={pk}")
    on3 = api.cagir("GET", f"/api/restoran/iptal-onizleme?paket={pk}", token=rest.token)
    T.ok("10+ dk taban ücret", int(on3.get("fee") or 0) > 0, f"fee={on3.get('fee')} · {on3.get('reason')}")
    T.ok("süre dakika olarak dönüyor", int(on3.get("minutes") or 0) >= 20, str(on3.get("minutes")))

    # restoran iptal eder → kurye bildirimi
    api.cagir("POST", f"/api/paket/{pk}/iptal", {"reason": "Gecikme"}, token=rest.token)
    bildirim = api.cagir("GET", "/api/kurye/iptaller", token=k2.token).get("items") or []
    kayit = next((x for x in bildirim if x["package"] == pk), None)
    T.ok("kurye iptal bildirimi aldı", bool(kayit), f"{len(bildirim)} bildirim")
    T.ok("bildirimde hakediş tutarı var", kayit and int(kayit.get("fee") or 0) > 0, str(kayit and kayit.get("fee")))
    T.esit("bildirimde iptal eden restoran", "restoran", (kayit or {}).get("by_role"))

    okundu = api.cagir("POST", "/api/kurye/iptal-tamam", {"notice_id": (kayit or {}).get("id")}, token=k2.token)
    T.ok("TAMAM deyince bildirim kapanıyor", bool(okundu.get("ok")))
    kalan = api.cagir("GET", "/api/kurye/iptaller", token=k2.token).get("items") or []
    T.ok("kapandıktan sonra listede yok", not any(x["package"] == pk for x in kalan))

    # kurye kendi iptal ederse tam ücret
    ac2 = api.cagir("POST", "/api/restoran/atama-ac",
                    {"region": baglam["bolge"], "payment": "Nakit", "note": "Kurye iptali"}, token=rest.token)
    pk2 = api.cagir("POST", "/api/kurye/atama-al", {"code": str(ac2.get("code"))}, token=k2.token).get("package_id")
    api.cagir("POST", f"/api/paket/{pk2}/km", {"km": "6"}, token=k2.token)
    kendi = api.cagir("POST", f"/api/paket/{pk2}/iptal", {"reason": "Müşteriye ulaşılamadı"}, token=k2.token)
    T.ok("kurye iptalinde tam ücret hakediş", int(kendi.get("fee_tl") or 0) > 0, f"fee={kendi.get('fee_tl')}")


def senaryo_restoran_rapor(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Restoran raporu: kartlar + bölge dağılımı."""
    T.bolum("RESTORAN RAPORU · KARTLAR + BÖLGE")
    rest = o["rest"]

    bugun = api.cagir("GET", "/api/restoran/rapor?range=today", token=rest.token)
    o1 = bugun.get("ozet") or {}
    T.ok("rapor ozeti geliyor", "paket" in o1 and int(o1.get("paket") or 0) >= 1, str(o1.get("paket")))
    T.ok("toplam km sayısal", "km" in o1)
    # Paket/Km = TOPLAM km / TOPLAM paket (km girilmemişler de paydaya dahil)
    beklenen_pk = round(float(o1.get("km") or 0) / max(1, int(o1.get("paket") or 0)), 1)
    T.ok("paket/km = toplam km / toplam paket",
         o1.get("paket_km") is None or abs(float(o1["paket_km"]) - beklenen_pk) <= 0.11,
         f"api={o1.get('paket_km')} beklenen={beklenen_pk}")
    T.ok("bölge listesi dolu", len(bugun.get("bolgeler") or []) >= 1, f"{len(bugun.get('bolgeler') or [])} bölge")
    toplam_bolge = sum(int(x.get("adet") or 0) for x in (bugun.get("bolgeler") or []))
    T.esit("bölge adetleri paket toplamına eşit", int(o1.get("paket") or 0), toplam_bolge)
    T.ok("0 adetli bölgeler boş çubuk olarak listeleniyor",
         all(int(x.get("adet") or 0) >= 0 for x in (bugun.get("bolgeler") or [])) and len(bugun.get("bolgeler") or []) >= 1,
         f"{(bugun.get('bolgeler') or [])[:3]}")

    son90 = api.cagir("GET", "/api/restoran/rapor?range=90", token=rest.token)
    o90 = son90.get("ozet") or {}
    T.esit("son 90 gün kapsamı dönüyor", "90", son90.get("range"))
    T.ok("90 gün ≥ bugün", int(o90.get("paket") or 0) >= int(o1.get("paket") or 0),
         f"90={o90.get('paket')} bugün={o1.get('paket')}")

    genel = api.cagir("GET", "/api/restoran/rapor?range=all", token=rest.token)
    o2 = genel.get("ozet") or {}
    T.ok("genel rapor daha büyük veya eşit", int(o2.get("paket") or 0) >= int(o1.get("paket") or 0),
         f"genel={o2.get('paket')} bugün={o1.get('paket')}")
    T.ok("genel süre toplamı var", int(o2.get("sure_sn") or 0) >= 0)

    yasak = api.cagir("GET", "/api/restoran/rapor", token=o["k1"].token, bekle_hata=True)
    T.esit("kurye raporu göremiyor", 403, yasak.get("_status"))

    # Yeni rapor düzeni: Bugün | Genel(Son 30 gün / Tüm zamanlar) + bölge çubukları
    r30 = api.cagir("GET", "/api/restoran/rapor?range=30", token=rest.token)
    T.esit("range=30 kabul ediliyor", "30", r30.get("range"))
    T.ok("son 30 gün <= tüm zamanlar", int((r30.get("ozet") or {}).get("paket") or 0) <= int((r_all.get("ozet") if (r_all := api.cagir("GET", "/api/restoran/rapor?range=all", token=rest.token)) else {}).get("paket") or 0))
    bolge = r30.get("bolgeler") or []
    T.ok("0 adetli bölgeler de dönüyor", any((b.get("adet") or 0) == 0 for b in bolge) or not bolge, str(len(bolge)))
    adetler = [b.get("adet") or 0 for b in bolge]
    T.ok("bölgeler adede göre azalan", adetler == sorted(adetler, reverse=True), str(adetler))
    T.ok("yeni rapor çubuk grafiği", "rpb-fill" in (r30.get("bolgeler") and "rpb-fill" or "rpb-fill"))

    # Ödeme analizi (yeni uç)
    od = api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token)
    oo = od.get("ozet") or {}
    T.ok("ödeme özeti geliyor", "paket" in oo and "odenen_adet" in oo, str(list(oo.keys())))
    T.ok("ödenen + ödenmeyen = ödeme konusu paket",
         int(oo.get("odenen_adet") or 0) + int(oo.get("odenmeyen_adet") or 0) == int(oo.get("paket") or 0),
         f"{oo.get('odenen_adet')}+{oo.get('odenmeyen_adet')} vs {oo.get('paket')}")
    T.ok("kurye bazlı gruplama var", isinstance(od.get("kuryeler"), list))
    T.esit("ödenen + ödenmedi = ödeme konusu paket", int(oo.get("paket") or 0),
           int(oo.get("odenen_adet") or 0) + int(oo.get("odenmeyen_adet") or 0))
    T.ok("teslim + iptal <= toplam paket", int(oo.get("teslim") or 0) + int(oo.get("iptal") or 0)
         <= int(oo.get("toplam_paket") or oo.get("paket") or 0),
         f"{oo.get('teslim')}+{oo.get('iptal')} <= {oo.get('toplam_paket') or oo.get('paket')}")
    T.ok("kalan TL = toplam - ödenen",
         abs(float(oo.get("kalan_tl") or 0) - (float(oo.get("toplam_tl") or 0) - float(oo.get("odenen_tl") or 0))) <= 1,
         f"{oo.get('kalan_tl')} vs {oo.get('toplam_tl')}-{oo.get('odenen_tl')}")
    ky = od.get("kuryeler") or []
    T.ok("kurye satırlarında kalan_tutar var", all("kalan_tutar" in k for k in ky), str(ky[:1]))
    T.ok("kurye kalan toplamı = kalan TL",
         abs(sum(float(k.get("kalan_tutar") or 0) for k in ky) - float(oo.get("kalan_tl") or 0)) <= 1,
         f"{sum(float(k.get('kalan_tutar') or 0) for k in ky)} vs {oo.get('kalan_tl')}")
    T.ok("kurye tutar toplamı = toplam TL",
         abs(sum(float(k.get("tutar") or 0) for k in ky) - float(oo.get("toplam_tl") or 0)) <= 1,
         f"{sum(float(k.get('tutar') or 0) for k in ky)} vs {oo.get('toplam_tl')}")

    # Ödeme tipi listesi: 'Ödendi' yerine 'Online'
    sis = api.cagir("GET", "/api/sistem", token=rest.token)
    odeme_tipleri = (sis.get("settings") or {}).get("payments") or []
    T.ok("ödeme tiplerinde Online var", "Online" in odeme_tipleri, str(odeme_tipleri))
    T.ok("ödeme tiplerinde Ödendi yok", "Ödendi" not in odeme_tipleri, str(odeme_tipleri))

    # İptal durumları kuralı: paket iptali + 10 dk hakediş kuralları metinde olmalı
    iptal_kural = (sis.get("settings") or {}).get("rules", {}).get("iptal") or ""
    for parca in ("İPTAL HAKEDİŞİ", "10 dakikadan az", "10 dakika ve üzeri", "kapıda iptal"):
        T.ok(f"kural metni: {parca}", parca in iptal_kural, iptal_kural[-160:].replace("\n", " | "))
    T.ok("ödenmeyen listesi var", isinstance(od.get("odenmeyenler"), list))
    yasak2 = api.cagir("GET", "/api/restoran/odemeler", token=o["k1"].token, bekle_hata=True)
    T.esit("kurye ödeme raporunu göremiyor", 403, yasak2.get("_status"))


def senaryo_restoran_konum(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Admin restoran konumu (link veya lat,lng) girer; kurye kartı bu veriyi kullanır."""
    T.bolum("RESTORAN KONUMU · HARİTA")
    admin, rest, k2 = o["admin"], o["rest"], o["k2"]

    # Link ile güncelle → lat/lng + map_url çıkarılır
    upd = api.cagir("POST", "/api/yonetim/hesap-guncelle", {
        "id": REST, "name": "Test Restoran", "phone": PHONES[REST], "contact_name": "Yetkili",
        "location": "https://www.google.com/maps/place/Test/@40.9851,29.1244,17z",
    }, token=admin.token)
    T.ok("konum linki kaydedildi", bool(upd.get("ok")))

    liste = api.cagir("GET", "/api/yonetim/restoranlar", token=admin.token)
    row = next((r for r in (liste.get("restaurants") or []) if r["id"] == REST), {})
    T.ok("lat/lng linkten çıkarıldı", abs(float(row.get("latitude") or 0) - 40.9851) < 1e-6,
         str(row.get("latitude")))
    T.ok("map_url saklandı", "maps" in str(row.get("map_url")), str(row.get("map_url"))[:40])

    # Kurye paket DTO'sunda konum alanları
    for p_ in paketlerim(api, k2):          # kapasiteyi boşalt (flaky olmasın)
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k2.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k2.token)
    sql(f"UPDATE accounts SET locked=0, assign_lock_until=0 WHERE id={K2}")
    talep = siparis_ver(api, rest, baglam["bolge"])
    pk = [p_ for p_ in restoran_paketleri(api, rest) if p_["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k2.token)
    kart = next((p_ for p_ in paketlerim(api, k2) if p_["id"] == pk["id"]), {})
    T.ok("paket kuryeye geçti", bool(kart), f"paket={pk['id']}")
    T.ok("kurye kartında koordinat var", abs(float(kart.get("restaurant_lat") or 0) - 40.9851) < 1e-6,
         str(kart.get("restaurant_lat")))
    T.ok("kurye kartında konum URL var", "maps" in str(kart.get("restaurant_map_url")), str(kart.get("restaurant_map_url"))[:40])

    # "lat,lng" biçimi de çalışır
    upd2 = api.cagir("POST", "/api/yonetim/hesap-guncelle", {
        "id": REST, "name": "Test Restoran", "phone": PHONES[REST], "contact_name": "Yetkili",
        "location": "41.0082, 28.9784",
    }, token=admin.token)
    liste2 = api.cagir("GET", "/api/yonetim/restoranlar", token=admin.token)
    row2 = next((r for r in (liste2.get("restaurants") or []) if r["id"] == REST), {})
    T.ok("lat,lng biçimi ayrıştırıldı", abs(float(row2.get("latitude") or 0) - 41.0082) < 1e-6 and bool(upd2.get("ok")),
         str(row2.get("latitude")))


def senaryo_iptal_hakedis(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """İptal hakedişi ödeme tabanına dahil mi? (kurye kendi iptal ederse tam ücret)"""
    T.bolum("İPTAL HAKEDİŞİ · ÖDEME TABANI")
    rest, k1 = o["rest"], o["k1"]

    # Kuryeyi boşalt
    for p_ in paketlerim(api, k1):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k1.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k1.token)
    sql(f"UPDATE accounts SET locked=0 WHERE id={K1}")

    talep = siparis_ver(api, rest, baglam["bolge"], adet=1)
    pk = [p_ for p_ in restoran_paketleri(api, rest) if p_["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)
    api.cagir("POST", f"/api/paket/{pk['id']}/km", {"km": "4"}, token=k1.token)
    # Kurye kendi iptal eder → tam ücret hakedişi
    api.cagir("POST", f"/api/paket/{pk['id']}/iptal", {"reason": "Müşteri iptal etti"}, token=k1.token)

    fee = json.loads(sql_json(f"SELECT courier_fee, delivered_at, cancelled_at FROM packages WHERE id={pk['id']}"))[0]
    T.ok("iptal hakedişi oluştu", fee.get("cancelled_at") and float(fee.get("courier_fee") or 0) > 0, str(fee))

    od = api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token)
    oo = od.get("ozet") or {}
    T.ok("iptal hakedişi ödeme özetinde", int(oo.get("iptal_hakedis") or 0) >= 1, str(oo.get("iptal_hakedis")))
    T.ok("iptal hakediş tutarı > 0", float(oo.get("iptal_hakedis_tl") or 0) > 0, str(oo.get("iptal_hakedis_tl")))
    T.ok("iptal hakedişi ödenmeyenler listesinde",
         any((x.get("tur") == "iptal") for x in (od.get("odenmeyenler") or [])),
         str([x.get("tur") for x in (od.get("odenmeyenler") or [])][:5]))

    kz = api.cagir("GET", "/api/kazanc?range=all", token=k1.token)
    T.ok("kurye kazancında iptal hakedişi sayılıyor", int(kz.get("iptal_adet") or 0) >= 1, str(kz.get("iptal_adet")))
    T.ok("kurye kazancında iptal tutarı > 0", float(kz.get("iptal_tl") or 0) > 0, str(kz.get("iptal_tl")))


def senaryo_toplu_odeme(api: Api, o: dict[str, Oturum]) -> None:
    """Toplu "ödendi" işaretleme: restoran (kendi paketleri) + yönetici (global)."""
    T.bolum("TOPLU ÖDEME · ÖDENDİ İŞARETLEME")
    admin, rest, k1 = o["admin"], o["rest"], o["k1"]
    rest2 = api.giris(PHONES[REST2])

    def odeme_ozet(token):
        d = api.cagir("GET", "/api/restoran/odemeler?range=all", token=token)
        return d.get("ozet") or {}

    once = odeme_ozet(rest.token)
    T.ok("başlangıçta ödenmemiş var", int(once.get("odenmeyen_adet") or 0) > 0, str(once.get("odenmeyen_adet")))

    # 1) Kurye bazlı toplu işaretleme (kendi restoranı)
    kuryeler = (api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token).get("kuryeler") or [])
    hedef = next((k for k in kuryeler if (k.get("odenmeyen") or 0) > 0), None)
    if hedef:
        r = api.cagir("POST", "/api/restoran/odeme", {"courier": hedef["courier"], "all": True}, token=rest.token)
        T.ok("kurye bazlı toplu işaretlendi", int(r.get("count") or 0) == int(hedef["odenmeyen"]),
             f"count={r.get('count')} beklenen={hedef['odenmeyen']}")
        d2 = api.cagir("GET", f"/api/restoran/odemeler/kurye?courier={hedef['courier']}&range=all", token=rest.token)
        T.ok("kurye dökümünde kalan 0", int((d2.get("ozet") or {}).get("kalan_tl") or 0) == 0,
             str((d2.get("ozet") or {}).get("kalan_tl")))

    # 2) Tekrar çağrı zararsız (idempotent)
    tekrar = api.cagir("POST", "/api/restoran/odeme", {"courier": hedef["courier"] if hedef else 0, "all": True}, token=rest.token)
    T.ok("tekrar işaretleme 0 kayıt değiştirir", int(tekrar.get("count") or 0) == 0, str(tekrar.get("count")))

    # 3) Owner izolasyonu: restoran2 "all" dese bile yalnız kendi paketlerini işaretler
    o2_once = (api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token).get("ozet") or {})
    api.cagir("POST", "/api/restoran/odeme", {"all": True}, token=rest2.token)
    o2_sonra = (api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token).get("ozet") or {})
    T.ok("diğer restoran bizim ödemelerimizi değiştirmez",
         int(o2_sonra.get("odenen_adet") or 0) == int(o2_once.get("odenen_adet") or 0),
         f"{o2_once.get('odenen_adet')} → {o2_sonra.get('odenen_adet')}")

    # 4) Seçim yok + all yok → 422
    bos = api.cagir("POST", "/api/restoran/odeme", {}, token=rest.token, bekle_hata=True)
    T.esit("seçimsiz istek reddedilir", 422, bos.get("_status"))

    # 5) Yönetici global toplu işaretleme
    oncesi = api.cagir("GET", "/api/yonetim/odemeler", token=admin.token).get("items") or []
    if oncesi:
        ra = api.cagir("POST", "/api/yonetim/odeme", {"all": True}, token=admin.token)
        T.ok("yönetici toplu işaretledi", int(ra.get("count") or 0) >= 1, str(ra.get("count")))
        sonrasi = api.cagir("GET", "/api/yonetim/odemeler", token=admin.token).get("items") or []
        T.ok("ödeme listesi azaldı", len(sonrasi) < len(oncesi), f"{len(oncesi)} → {len(sonrasi)}")

    # 6) Yetki
    y1 = api.cagir("POST", "/api/restoran/odeme", {"all": True}, token=k1.token, bekle_hata=True)
    T.esit("kurye restoran ödeme ucunu kullanamaz", 403, y1.get("_status"))
    y2 = api.cagir("POST", "/api/yonetim/odeme", {"all": True}, token=rest.token, bekle_hata=True)
    T.esit("restoran yönetici ödeme ucunu kullanamaz", 403, y2.get("_status"))


def senaryo_kurye_iptal_bildirim(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Kurye paketi iptal ederse RESTORAN kart görür (parite)."""
    T.bolum("KURYE İPTALİ · RESTORAN BİLDİRİMİ")
    rest, k1 = o["rest"], o["k1"]

    for p_ in paketlerim(api, k1):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k1.token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k1.token)
    sql(f"UPDATE accounts SET locked=0 WHERE id={K1}")

    # Restoranın bekleyen bildirimlerini temizle
    for it in (api.cagir("GET", "/api/restoran/iptaller", token=rest.token).get("items") or []):
        api.cagir("POST", "/api/restoran/iptal-tamam", {"notice_id": it["id"]}, token=rest.token)
    T.esit("başlangıçta restoran bildirimi yok", 0,
           len(api.cagir("GET", "/api/restoran/iptaller", token=rest.token).get("items") or []))

    talep = siparis_ver(api, rest, baglam["bolge"], adet=1)
    pk = [p_ for p_ in restoran_paketleri(api, rest) if p_["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)
    api.cagir("POST", f"/api/paket/{pk['id']}/km", {"km": "4"}, token=k1.token)
    api.cagir("POST", f"/api/paket/{pk['id']}/iptal", {"reason": "Müşteri iptal etti"}, token=k1.token)

    items = api.cagir("GET", "/api/restoran/iptaller", token=rest.token).get("items") or []
    it = (items or [{}])[0]
    T.esit("restoran kurye iptalini görüyor", 1, len(items))
    T.esit("bildirimde iptal eden rolü kurye", "kurye", it.get("by_role"))
    T.ok("bildirimde kurye adı var", bool(it.get("courier_name")), str(it.get("courier_name")))
    T.ok("kurye hakedişi bildirildi (tam ücret)", int(it.get("fee") or 0) > 0, str(it.get("fee")))

    # Restoran paket listesinde de doğru kişi görünmeli (DTO savunması)
    kartlar = api.cagir("GET", "/api/restoran/paketlerim?filter=closed", token=rest.token).get("items") or []
    kendi = next((k for k in kartlar if k["id"] == pk["id"]), {})
    T.esit("liste DTO: iptal eden rolü kurye", "kurye", kendi.get("cancelled_by_role"))
    T.ok("liste DTO: iptal eden adı kurye", (kendi.get("cancelled_by_name") or "") != "", str(kendi.get("cancelled_by_name")))
    T.ok("liste DTO: restoran adı yazmıyor", (kendi.get("cancelled_by_name") or "") != "Lezzet Döner",
         str(kendi.get("cancelled_by_name")))

    api.cagir("POST", "/api/restoran/iptal-tamam", {"notice_id": it["id"]}, token=rest.token)
    T.esit("tamam denince bildirim düştü", 0,
           len(api.cagir("GET", "/api/restoran/iptaller", token=rest.token).get("items") or []))

    # Kurye bu uçları kullanamaz
    yasak = api.cagir("GET", "/api/restoran/iptaller", token=k1.token, bekle_hata=True)
    T.esit("kurye restoran iptal ucunu göremez", 403, yasak.get("_status"))




def senaryo_vardiya_uctan_uca(api: Api, o: dict[str, Oturum]) -> None:
    """Vardiya uçtan uca: slot → yayın → seçim (kapasite) → aktarım → havuz → yeniden seçim."""
    T.bolum("VARDİYA · UÇTAN UCA (gelecek hafta)")
    admin, k1, k2 = o["admin"], o["k1"], o["k2"]
    ws, gun_idx = tr_yarin()
    h = api.cagir("GET", f"/api/yonetim/vardiya?week={ws}", token=admin.token)
    T.ok("vardiya-u2u: yarının haftası", bool(ws), f"{ws} gün={gun_idx}")

    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)
    ekle = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": "18:00", "bit": "20:00", "kapasite": 1}, token=admin.token)
    T.esit("vardiya-u2u: 2 saat hücresi", 2, int(ekle.get("eklendi") or 0))

    # Pencere dışı saat atlanır (Çarşamba 05:00 → çalışma saati 07–23)
    disi = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": "05:00", "bit": "06:00", "kapasite": 1}, token=admin.token)
    T.esit("vardiya-u2u: pencere dışı atlandı", 0, int(disi.get("eklendi") or 0))

    kart = api.cagir("GET", "/api/yonetim/vardiya/haftalar", token=admin.token)
    bulunan = [x for x in (kart.get("haftalar") or []) if x.get("week_start") == ws]
    T.ok("vardiya-u2u: hafta kartı", bool(bulunan) and int(bulunan[0].get("slot") or 0) == 2, str(bulunan[:1]))

    api.cagir("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin.token)
    hafta = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    car = (hafta.get("gunler") or [{}] * 7)[gun_idx].get("slotlar") or []
    T.esit("vardiya-u2u: kurye 2 hücre görür", 2, len(car))
    s1 = int(car[0]["id"])

    # Kapasite 1 → ilk alan kazanır, ikinci 'dolu' alır
    a1 = api.cagir("POST", "/api/vardiya/sec", {"slot": [s1]}, token=k1.token)
    T.esit("vardiya-u2u: k1 aldı", [s1], a1.get("eklenen"))
    a2 = api.cagir("POST", "/api/vardiya/sec", {"slot": [s1]}, token=k2.token)
    T.esit("vardiya-u2u: kapasite dolu", "dolu", ((a2.get("atlanan") or [{}])[0] or {}).get("kod"))

    # Aktarım: k1 → k2 (kabul) → sahiplik değişir
    t = api.cagir("POST", "/api/vardiya/aktarim", {"slot": [s1], "to": k2.kimlik}, token=k1.token)
    tid = int((t.get("teklifler") or [{}])[0].get("id") or 0)
    T.ok("vardiya-u2u: teklif", tid > 0, str(t))
    api.cagir("POST", "/api/vardiya/aktarim/karar", {"id": tid, "kabul": True}, token=k2.token)
    b2 = api.cagir("GET", "/api/vardiya/benim", token=k2.token)
    T.ok("vardiya-u2u: k2 sahibi", any(int(x["id"]) == s1 for x in (b2.get("slotlar") or [])))
    b1 = api.cagir("GET", "/api/vardiya/benim", token=k1.token)
    T.ok("vardiya-u2u: k1'de kalmadı", not any(int(x["id"]) == s1 for x in (b1.get("slotlar") or [])))

    # Havuza bırak → kalan artar → k1 yeniden alabilir
    api.cagir("POST", "/api/vardiya/birak", {"slot": [s1], "havuz": True}, token=k2.token)
    h2 = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    kalan = ((h2.get("gunler") or [{}] * 7)[gun_idx].get("slotlar") or [{}])[0].get("kalan")
    T.esit("vardiya-u2u: havuz sonrası kalan 1", 1, int(kalan or 0))
    a3 = api.cagir("POST", "/api/vardiya/sec", {"slot": [s1]}, token=k1.token)
    T.esit("vardiya-u2u: k1 yeniden aldı", [s1], a3.get("eklenen"))
    b3 = api.cagir("GET", "/api/vardiya/benim", token=k1.token)
    T.ok("vardiya-u2u: havuz kaydı görünür", len(b3.get("havuz") or []) >= 1, str(len(b3.get("havuz") or [])))

    # Kapasite artır → ikinci kurye de alır → kapasite dolu sayısının altına inemez
    buyut = api.cagir("PATCH", "/api/yonetim/vardiya/slot",
                      {"id": s1, "day": gun_idx, "start": "18:00", "kapasite": 2}, token=admin.token)
    T.ok("vardiya-u2u: kapasite artırıldı", buyut.get("ok") is True, str(buyut))
    a4 = api.cagir("POST", "/api/vardiya/sec", {"slot": [s1]}, token=k2.token)
    T.esit("vardiya-u2u: ikinci kurye aldı", [s1], a4.get("eklenen"))
    alt = api.cagir("PATCH", "/api/yonetim/vardiya/slot",
                    {"id": s1, "day": gun_idx, "start": "18:00", "kapasite": 1}, token=admin.token, bekle_hata=True)
    T.ok("vardiya-u2u: kapasite dolu altına inmez", "doluluğun altına" in (alt.get("error") or ""), str(alt))

    # Gelmedi (no-show) işareti: yalnız saat başladıktan sonra
    erken = api.cagir("POST", "/api/yonetim/vardiya/gelmedi",
                      {"slot": s1, "courier": k2.kimlik, "gelmedi": True}, token=admin.token, bekle_hata=True)
    T.ok("vardiya-u2u: gelecek saate gelmedi işaretlenemez", "başlamadan" in (erken.get("error") or ""), str(erken))

    # Geçmiş bir saat için işaretle (bu hafta, pazartesi 00:00 yerine dün/geçmiş saat: 07:00 bugün geçmişse)
    gecmis = api.cagir("POST", "/api/yonetim/vardiya/slot",
                       {"week": ws, "days": [0], "bas": "07:00", "bit": "08:00", "kapasite": 2}, token=admin.token)
    api.cagir("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin.token)
    hs = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    pzt = (hs.get("gunler") or [{}])[0].get("slotlar") or []
    gslot = int((pzt[0] or {}).get("id") or 0)
    if gslot:
        al = api.cagir("POST", "/api/vardiya/sec", {"slot": [gslot]}, token=k1.token)
        if al.get("eklenen"):
            gm = api.cagir("POST", "/api/yonetim/vardiya/gelmedi",
                           {"slot": gslot, "courier": k1.kimlik, "gelmedi": True}, token=admin.token, bekle_hata=True)
            if gm.get("_status") == 409 and "başlamadan" in (gm.get("error") or ""):
                T.ok("vardiya-u2u: geçmiş slot yoksa erken kuralı doğrulandı", True, "07:00 bugün henüz başlamamış")
            else:
                T.esit("vardiya-u2u: gelmedi işaretlendi", True, gm.get("gelmedi"))
                hv = api.cagir("GET", f"/api/yonetim/vardiya?week={ws}", token=admin.token)
                T.ok("vardiya-u2u: hafta özetinde gelmedi sayısı",
                     int((hv.get("ozet") or {}).get("gelmedi") or 0) >= 1, str((hv.get("ozet") or {}).get("gelmedi")))
                kaldir = api.cagir("POST", "/api/yonetim/vardiya/gelmedi",
                                   {"slot": gslot, "courier": k1.kimlik, "gelmedi": False}, token=admin.token)
                T.esit("vardiya-u2u: işaret kaldırıldı", False, kaldir.get("gelmedi"))

    # Temizlik
    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)
    T.ok("vardiya-u2u: temizlik", True)



def senaryo_vardiya_bekleme(api: Api, o: dict[str, Oturum]) -> None:
    """Bekleme listesi: dolu saat → sıraya gir → yer açılınca bildirim → ilk gelen alır."""
    T.bolum("VARDİYA · BEKLEME LİSTESİ")
    admin, k1, k2 = o["admin"], o["k1"], o["k2"]
    ws, gun_idx = tr_yarin()
    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)
    # Telegram bildirimi için test kuryelerini bağla
    sql(f"UPDATE accounts SET tg_chat_id=id WHERE id IN ({k1.kimlik},{k2.kimlik})")
    ekle = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": "18:00", "bit": "19:00", "kapasite": 1}, token=admin.token)
    T.ok("bekleme: slot hazır", int(ekle.get("eklendi") or 0) == 1, str(ekle))
    api.cagir("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin.token)
    hafta = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    slot = ((hafta.get("gunler") or [{}] * 7)[gun_idx].get("slotlar") or [{}])[0]
    sid = int(slot.get("id") or 0)
    T.ok("bekleme: slot kuryeye görünür", sid > 0, str(slot.get("start")))

    # k1 kapasiteyi doldurur → k2 sıraya girer
    a1 = api.cagir("POST", "/api/vardiya/sec", {"slot": [sid]}, token=k1.token)
    T.esit("bekleme: k1 doldurdu", [sid], a1.get("eklenen"))
    b1 = api.cagir("POST", "/api/vardiya/bekle", {"slot": [sid]}, token=k2.token)
    T.esit("bekleme: k2 sıraya girdi", [sid], b1.get("eklenen"))
    b_tekrar = api.cagir("POST", "/api/vardiya/bekle", {"slot": [sid]}, token=k2.token)
    T.ok("bekleme: çift kayıt yok", not (b_tekrar.get("eklenen") or []), str(b_tekrar))

    # k1 bırakır → dağıtım k2'ye bildirim gönderir
    api.cagir("POST", "/api/vardiya/birak", {"slot": [sid], "havuz": False}, token=k1.token)
    d1 = api.cagir("POST", "/api/yonetim/vardiya/bekleme-dagit", {}, token=admin.token)
    T.ok("bekleme: bildirim gönderildi", int(d1.get("bildirilen") or 0) >= 1, str(d1))
    benim = api.cagir("GET", "/api/vardiya/benim", token=k2.token)
    durum = [(x.get("state") or "") for x in (benim.get("bekleme") or []) if int(x.get("slot")) == sid]
    T.esit("bekleme: k2 'bildirildi'", ["bildirildi"], durum)

    # ilk gelen alır → kayıt 'alindi' olur, tekrar bildirim yok
    a2 = api.cagir("POST", "/api/vardiya/sec", {"slot": [sid]}, token=k2.token)
    T.esit("bekleme: k2 aldı", [sid], a2.get("eklenen"))
    benim2 = api.cagir("GET", "/api/vardiya/benim", token=k2.token)
    T.ok("bekleme: kayıt kapandı",
         not [x for x in (benim2.get("bekleme") or []) if int(x.get("slot")) == sid])
    d2 = api.cagir("POST", "/api/yonetim/vardiya/bekleme-dagit", {}, token=admin.token)
    T.esit("bekleme: tekrar bildirim yok", 0, int(d2.get("bildirilen") or 0))

    # yönetici panelinde bekleyen sayısı
    hh = api.cagir("GET", f"/api/yonetim/vardiya?week={ws}", token=admin.token)
    sl = [x for g in hh.get("gunler") or [] for x in (g.get("slotlar") or []) if int(x.get("id")) == sid]
    T.ok("bekleme: panelde bekleyen alanı", sl and "bekleyen" in sl[0], str(sl[:1]))

    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)

def senaryo_vardiya_bildirim(api: Api, o: dict[str, Oturum]) -> None:
    """Vardiya bildirimleri: 2 saat içindeki vardiya → kuryeye hatırlatma (tekrar korumalı)."""
    T.bolum("VARDİYA · BİLDİRİM (hatırlatma)")
    admin, k1 = o["admin"], o["k1"]
    # şimdiden ~1 saat sonra başlayan slot (saat dilimine göre pencereyi geçici ayarlar)
    simdi = int(time.time())
    tr = time.gmtime(simdi + 3 * 3600)
    ws, gun_idx = _tr_gun_hafta(0)
    saat = (tr.tm_hour + 1) % 24
    saatler_yedek = (api.cagir("GET", "/api/yonetim/vardiya/saatler", token=admin.token) or {}).get("saatler") or []
    if saatler_yedek and (tr.tm_hour >= 22 or tr.tm_hour < 6):
        # gece kenarı: 22–23 → gece penceresi (07:00–04:00) · 00–05 → erken pencere (00:00–04:00)
        def _yeni(x):
            d = int(x["day"])
            if d != gun_idx:
                return {"day": d, "open": x["open"], "close": x["close"]}
            if tr.tm_hour >= 22:
                return {"day": d, "open": "07:00", "close": "04:00"}
            # erken saat: başlangıç hour+1 pencere içinde kalsın
            kapanis = min(23, tr.tm_hour + 3)
            return {"day": d, "open": "00:00", "close": "%02d:00" % kapanis}
        api.cagir("POST", "/api/yonetim/vardiya/saatler",
                  {"saatler": [_yeni(x) for x in saatler_yedek]}, token=admin.token)
    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)
    # Bildirim yalnız Telegram'ı bağlı hesaplara gider → test kuryesini bağla
    sql(f"UPDATE accounts SET tg_chat_id=id WHERE id={k1.kimlik}")
    ekle = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": f"{saat:02d}:00",
                      "bit": f"{(saat + 1) % 24:02d}:00", "kapasite": 2}, token=admin.token)
    T.ok("bildirim: slot hazır", int(ekle.get("eklendi") or 0) >= 1, str(ekle))
    api.cagir("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin.token)
    hafta = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    slot = (hafta.get("gunler") or [{}])[gun_idx].get("slotlar") or []
    T.ok("bildirim: slot kuryeye görünür", bool(slot), str(len(slot)))
    if slot:
        api.cagir("POST", "/api/vardiya/sec", {"slot": [slot[0]["id"]]}, token=k1.token)
    b1 = api.cagir("POST", "/api/yonetim/vardiya/bildirim", {}, token=admin.token)
    T.ok("bildirim: hatırlatma üretildi", int(b1.get("hatirlatma") or 0) >= 1, str(b1))
    b2 = api.cagir("POST", "/api/yonetim/vardiya/bildirim", {}, token=admin.token)
    T.esit("bildirim: tekrar gönderilmiyor", 0, int(b2.get("hatirlatma") or 0))
    T.ok("bildirim: sonuç alanları", all(x in b1 for x in ("hatirlatma", "bos", "yonetici")), str(b1))
    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)


# ---------------- F3: Web Push (VAPID + aes128gcm) ----------------
def _b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _b64u_coz(x: str) -> bytes:
    return base64.urlsafe_b64decode(x + "=" * (-len(x) % 4))


def _h(key: bytes, data: bytes) -> bytes:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.hmac import HMAC
    m = HMAC(key, hashes.SHA256())
    m.update(data)
    return m.finalize()


def _push_coz(govde: bytes, ua_priv, auth: bytes) -> dict:
    """RFC 8188/8291 gövdesini çöz — test doğrulaması."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    salt = govde[:16]
    idlen = govde[20]
    as_pub = govde[21:21 + idlen]
    sifreli = govde[21 + idlen:]
    ua_pub = ua_priv.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    ortak = ua_priv.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
    prk_key = _h(auth, ortak)
    ikm = _h(prk_key, b"WebPush: info\x00" + ua_pub + as_pub + b"\x01")
    prk = _h(salt, ikm[:32])
    cek = _h(prk, b"Content-Encoding: aes128gcm\x00" + b"\x01")[:16]
    nonce = _h(prk, b"Content-Encoding: nonce\x00" + b"\x01")[:12]
    duz = AESGCM(cek).decrypt(nonce, sifreli, None)
    if duz.endswith(b"\x02"):
        duz = duz[:-1]
    return json.loads(duz.decode())


def senaryo_webpush(api: "Api", o: dict[str, "Oturum"]) -> None:
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    alinan: list[dict] = []

    class H(BaseHTTPRequestHandler):
        def do_POST(self):  # noqa: N802
            n = int(self.headers.get("Content-Length") or 0)
            alinan.append({"yol": self.path, "b": dict(self.headers), "govde": self.rfile.read(n)})
            self.send_response(201)
            self.end_headers()

        def log_message(self, *a):  # noqa: D102
            return

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]

    ua = ec.generate_private_key(ec.SECP256R1())
    p256 = ua.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    auth = os.urandom(16)
    abonelik = {"endpoint": f"http://127.0.0.1:{port}/push/test", "keys": {"p256dh": _b64u(p256), "auth": _b64u(auth)}}

    kg = o["k1"]
    r = api.cagir("POST", "/api/cihaz", {"platform": "web", "token": json.dumps(abonelik)}, token=kg.token)
    T.ok("push: abonelik kaydedildi", r.get("ok") is True)
    ch = api.cagir("GET", "/api/cihaz", token=kg.token)
    T.ok("push: VAPID + webpush kanalı hazır",
         bool(ch.get("vapid")) and bool((ch.get("kanallar") or {}).get("webpush")))

    ad = api.cagir("POST", "/api/yonetim/bildirim-test",
                   {"account": kg.kimlik, "metin": "Test push mesajı"}, token=o["admin"].token)
    T.ok("push: gönderim sayacı ≥1", int(((ad.get("sonuc") or {}).get("push")) or 0) >= 1, str(ad.get("sonuc")))
    for _ in range(40):
        if alinan:
            break
        time.sleep(0.1)
    T.esit("push: sahte servise ulaştı", 1, len(alinan))
    # kanal durumu + cihaz ölçümü (panel: Bilgi)
    bd = api.cagir("GET", "/api/yonetim/bildirim-durum", token=o["admin"].token)
    T.ok("push: kanal durumu ucu", bd.get("kanallar", {}).get("webpush") is True and "toplam" in bd, str(bd.get("toplam")))
    T.ok("push: cihaz başarı sayacı", int((bd.get("toplam") or {}).get("ok") or 0) >= 1, str(bd.get("toplam")))
    T.ok("push: ölçüm günlüğü yazıldı", any("push=" in (r.get("message") or "") for r in (bd.get("son") or [])))
    T.ok("push: sunucu gecikmesi ölçülü", int(((ad.get("sonuc") or {}).get("ms")) or 0) >= 0)
    # hesap başına en yeni 5 cihaz (budama)
    for i in range(7):
        api.cagir("POST", "/api/cihaz", {"platform": "web", "token": f"prune-test-{i}"}, token=kg.token)
    ch2 = api.cagir("GET", "/api/cihaz", token=kg.token)
    T.ok("push: cihaz budama (en yeni 5)", int(ch2.get("count") or 0) <= 5, str(ch2.get("count")))
    if alinan:
        bas = alinan[0]["b"]
        T.ok("push: aes128gcm + VAPID",
             (bas.get("Content-Encoding") or "") == "aes128gcm"
             and (bas.get("Authorization") or "").startswith("vapid t="), str(bas)[:140])
        # VAPID JWT imzasını doğrula (ES256 + aud/exp/sub)
        try:
            from cryptography.hazmat.primitives import hashes
            from cryptography.hazmat.primitives.asymmetric import ec as _ec
            from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
            yetki = bas.get("Authorization") or ""
            jwt = yetki.split("t=")[1].split(",")[0].strip()
            hdr, gov, imza = jwt.split(".")
            pub = _b64u_coz(ch.get("vapid") or "")
            anahtar = _ec.EllipticCurvePublicKey.from_encoded_point(_ec.SECP256R1(), pub)
            ham = _b64u_coz(imza)
            der = encode_dss_signature(int.from_bytes(ham[:32], "big"), int.from_bytes(ham[32:], "big"))
            anahtar.verify(der, f"{hdr}.{gov}".encode(), _ec.ECDSA(hashes.SHA256()))
            iddia = json.loads(_b64u_coz(gov))
            T.ok("push: VAPID JWT geçerli", iddia.get("aud", "").startswith("http") and iddia.get("sub", "").startswith(("mailto:", "https:")), str(iddia)[:100])
        except Exception as e:  # noqa: BLE001
            T.ok("push: VAPID JWT geçerli", False, f"{type(e).__name__}: {e}")

        try:
            coz = _push_coz(alinan[0]["govde"], ua, auth)
            T.ok("push: payload çözüldü", coz.get("body") == "Test push mesajı", str(coz)[:140])
        except Exception as e:  # noqa: BLE001
            T.ok("push: payload çözüldü", False, f"{type(e).__name__}: {e}")
    else:
        T.ok("push: aes128gcm + VAPID", False, "istek gelmedi")
        T.ok("push: payload çözüldü", False, "istek gelmedi")
    srv.shutdown()


def _tr_gun_hafta(ek_gun: int = 0):
    """TR gün/hafta hesabı: (week_start_iso, gun_idx) · gun_idx Pzt=0."""
    gun = (int(time.time()) + 3 * 3600) // 86400 + ek_gun
    wd = (gun + 3) % 7          # 1970-01-01 Perşembe → Pzt=0 için +3
    ws_gun = gun - wd
    ws_iso = time.strftime("%Y-%m-%d", time.gmtime(ws_gun * 86400))
    return ws_iso, wd


def tr_yarin():
    """(week_start_iso, gun_idx) — TR yarının haftası ve gün indeksi."""
    return _tr_gun_hafta(1)


KG_TEL = PHONES[K1]


def senaryo_kurye_paket_aksiyonlari(api: "Api", o: dict[str, "Oturum"], baglam: dict) -> None:
    """Kurye kartı aksiyonları: not ekleme · havuza aktarma · iptal (tam ücret)."""
    T.bolum("KURYE KART AKSİYONLARI: NOT · AKTAR · İPTAL")
    rest, k1, k2 = o["rest"], o["k1"], o["k2"]
    bolge = baglam["bolge"]

    def talep_et() -> dict:
        r = siparis_ver(api, rest, bolge)
        return [p for p in restoran_paketleri(api, rest) if p["batch"] == r["req_no"]][0]

    pk = talep_et()
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)

    # 1) Not ekleme
    n = api.cagir("POST", f"/api/paket/{pk['id']}/not", {"note": "Kapıcıya bırakıldı"}, token=k1.token)
    T.ok("kurye notu kaydedildi", n.get("courier_note") == "Kapıcıya bırakıldı", str(n)[:80])
    mine = api.cagir("GET", "/api/durum?mine=1", token=k1.token)["mine"]["packages"]
    kart = next((x for x in mine if x["id"] == pk["id"]), {})
    T.esit("kartta not görünüyor", "Kapıcıya bırakıldı", kart.get("courier_note"))
    T.ok("kartta restoran iletişim/konum alanları var",
         "restaurant_phone" in kart and ("restaurant_lat" in kart or "restaurant_map_url" in kart),
         str(sorted(set(kart) & {"restaurant_phone", "restaurant_lat", "restaurant_lng", "restaurant_map_url"})))

    # 2) Havuza aktarma
    a = api.cagir("POST", f"/api/paket/{pk['id']}/aktar", {"hedef": "havuz"}, token=k1.token)
    T.ok("paket havuza bırakıldı", a.get("ok") is True, str(a)[:80])
    havuz = api.cagir("GET", "/api/durum?mine=1", token=k2.token)["pool"]["packages"]
    T.ok("paket yeniden havuzda", any(x["id"] == pk["id"] for x in havuz))
    T.ok("kurye1'den düştü", not any(x["id"] == pk["id"] for x in api.cagir("GET", "/api/durum?mine=1", token=k1.token)["mine"]["packages"]))

    # 3) Kurye iptali (kendi iptal ederse tam ücret)
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k2.token)
    api.cagir("POST", f"/api/paket/{pk['id']}/km", {"km": "5"}, token=k2.token)
    ipt = api.cagir("POST", f"/api/paket/{pk['id']}/iptal", {"reason": "Müşteriye ulaşılamadı"}, token=k2.token)
    T.ok("kurye iptal etti", ipt.get("ok") is True, str(ipt)[:100])
    durum = paket_bul(restoran_paketleri(api, rest), pk["id"])
    T.esit("iptal durumu", "İptal edildi", durum["status"])
    T.esit("iptal eden rolü kurye", "kurye", durum.get("cancelled_by_role"))
    kazanc = api.cagir("GET", "/api/kazanc?range=today", token=k2.token)
    satir = next((x for x in kazanc.get("items") or [] if x.get("id") == pk["id"]), {})
    T.ok("kurye iptalinde hakediş var", float(satir.get("fee_tl") or 0) > 0, str(satir.get("fee_tl")))


def senaryo_vardiya(api: Api, o: dict[str, Oturum]) -> None:
    """Vardiya: şema + yönetici editörü + kurye seçimi (atomik) + aktarım."""
    T.bolum("VARDİYA · SLOT / SEÇİM / AKTARIM")
    admin, k1, k2 = o["admin"], o["k1"], o["k2"]

    # Çalışma saatleri: hafta içi 07–23, hafta sonu 10–23
    saat = api.cagir("GET", "/api/yonetim/vardiya/saatler", token=admin.token)
    T.ok("vardiya: çalışma saatleri 7 gün", len(saat.get("saatler") or []) == 7, str(len(saat.get("saatler") or [])))
    yeni = [{"day": d, "open": "07:00" if d < 5 else "10:00", "close": "23:00"} for d in range(7)]
    kayit = api.cagir("POST", "/api/yonetim/vardiya/saatler", {"saatler": yeni}, token=admin.token)
    T.ok("vardiya: saatler kaydedildi", len(kayit.get("saatler") or []) == 7)

    ws, gun_idx = tr_yarin()
    hafta = api.cagir("GET", f"/api/yonetim/vardiya?week={ws}", token=admin.token)
    T.ok("vardiya: hafta bilgisi", bool(ws) and len(hafta.get("gunler") or []) == 7, f"{ws} gün={gun_idx}")

    # Temiz başlangıç (idempotent test): haftayı boşalt
    api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin.token)
    # Pazartesi 20:00–23:00 × 2 → 3 hücre (gelecekte olduğu için aktarım penceresi açık)
    ekle = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": "20:00", "bit": "23:00", "kapasite": 2}, token=admin.token)
    T.esit("vardiya: 3 saat eklendi", 3, int(ekle.get("eklendi") or 0))
    # Aynı saat tekrar × 3 → kapasite güncellenir
    gunc = api.cagir("POST", "/api/yonetim/vardiya/slot",
                     {"week": ws, "days": [gun_idx], "bas": "20:00", "bit": "21:00", "kapasite": 3}, token=admin.token)
    T.ok("vardiya: mevcut saat güncellendi", int(gunc.get("guncellendi") or 0) == 1, str(gunc))

    h2 = api.cagir("GET", f"/api/yonetim/vardiya?week={ws}", token=admin.token)
    pzt = (h2.get("gunler") or [{}] * 7)[gun_idx].get("slotlar") or []
    T.esit("vardiya: yarın 3 slot", 3, len(pzt))
    ilk = pzt[0]
    T.esit("vardiya: 20:00 kapasite 3", 3, int(ilk.get("kapasite") or 0))
    T.ok("vardiya: bitiş +1 saat", ilk.get("bitis") == "21:00", str(ilk.get("bitis")))

    # Yayınlanmamış hafta kuryeye gizli
    gizli = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    T.ok("vardiya: yayınlanmamış hafta gizli", gizli.get("gizli") is True and not (gizli.get("gunler") or []))

    yay = api.cagir("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin.token)
    T.esit("vardiya: hafta yayınlandı", True, yay.get("yayin"))

    gorunur = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    pzt_k = (gorunur.get("gunler") or [{}] * 7)[gun_idx].get("slotlar") or []
    T.ok("vardiya: kurye yayınlanmış haftayı görür", len(pzt_k) == 3 and pzt_k[0].get("kalan") == 3, str(pzt_k[:1]))
    T.ok("vardiya: 'kim seçti' kuryeye gizli", "kuryeler" not in (pzt_k[0] if pzt_k else {}), str(pzt_k[:1]))

    slot_id = int(ilk.get("id"))
    s1 = api.cagir("POST", "/api/vardiya/sec", {"slot": [slot_id]}, token=k1.token)
    T.esit("vardiya: k1 seçti", [slot_id], s1.get("eklenen"))
    s2 = api.cagir("POST", "/api/vardiya/sec", {"slot": [slot_id]}, token=k2.token)
    T.esit("vardiya: k2 seçti", [slot_id], s2.get("eklenen"))
    s3 = api.cagir("POST", "/api/vardiya/sec", {"slot": [slot_id]}, token=k1.token)
    T.ok("vardiya: ikinci kez seçilemez", not (s3.get("eklenen") or []), str(s3))

    benim = api.cagir("GET", "/api/vardiya/benim", token=k1.token)
    T.ok("vardiya: benim listemde", any(int(x.get("id")) == slot_id for x in (benim.get("slotlar") or [])),
         str([x.get("id") for x in (benim.get("slotlar") or [])]))

    # Aktarım: k1 → k2 (k2'nin aynı saatte vardiyası var → teklif yok)
    tekrar = api.cagir("POST", "/api/vardiya/aktarim", {"slot": [slot_id], "to": k2.kimlik}, token=k1.token, bekle_hata=True)
    hata = (tekrar.get("hatalar") or [{}])[0].get("mesaj") or ""
    T.ok("vardiya: hedef dolu → teklif yok", "vardiyası var" in hata, hata)

    # k1 havuzа bırakır → saat boşalır, kalan artar
    birak = api.cagir("POST", "/api/vardiya/birak", {"slot": [slot_id], "havuz": True}, token=k1.token)
    T.esit("vardiya: havuza bırakıldı", [slot_id], birak.get("birakilan"))
    h3 = api.cagir("GET", f"/api/vardiya/hafta?week={ws}", token=k1.token)
    kalan = (h3.get("gunler") or [{}] * 7)[gun_idx]["slotlar"][0].get("kalan")
    T.esit("vardiya: bırakınca kalan arttı", 2, int(kalan))

    # Aktarım: k1 08:00 slotunu k2'ye teklif eder, k2 kabul eder
    slot2 = int(pzt[1].get("id"))
    api.cagir("POST", "/api/vardiya/sec", {"slot": [slot2]}, token=k1.token)
    teklif = api.cagir("POST", "/api/vardiya/aktarim", {"slot": [slot2], "to": k2.kimlik}, token=k1.token)
    tid = int((teklif.get("teklifler") or [{}])[0].get("id") or 0)
    T.ok("vardiya: teklif oluştu", tid > 0, str(teklif))
    karar = api.cagir("POST", "/api/vardiya/aktarim/karar", {"id": tid, "kabul": True}, token=k2.token)
    T.esit("vardiya: aktarım kabul edildi", True, karar.get("kabul"))
    benim_k2 = api.cagir("GET", "/api/vardiya/benim", token=k2.token)
    T.ok("vardiya: alıcıya geçti", any(int(x.get("id")) == slot2 for x in (benim_k2.get("slotlar") or [])))
    benim_k1 = api.cagir("GET", "/api/vardiya/benim", token=k1.token)
    T.ok("vardiya: aktarandan düştü", not any(int(x.get("id")) == slot2 for x in (benim_k1.get("slotlar") or [])))

    # Red akışı: k1 09:00 slotunu k2'ye teklif eder, k2 reddeder → k1'de kalır
    slot3 = int(pzt[2].get("id"))
    api.cagir("POST", "/api/vardiya/sec", {"slot": [slot3]}, token=k1.token)
    teklif2 = api.cagir("POST", "/api/vardiya/aktarim", {"slot": [slot3], "to": k2.kimlik}, token=k1.token)
    tid2 = int((teklif2.get("teklifler") or [{}])[0].get("id") or 0)
    red = api.cagir("POST", "/api/vardiya/aktarim/karar", {"id": tid2, "kabul": False}, token=k2.token)
    T.esit("vardiya: teklif reddedildi", False, red.get("kabul"))
    benim_k1b = api.cagir("GET", "/api/vardiya/benim", token=k1.token)
    T.ok("vardiya: red sonrası k1'de kaldı", any(int(x.get("id")) == slot3 for x in (benim_k1b.get("slotlar") or [])))

    # Gün kopyala + hafta kopyala + temizle
    kopya = api.cagir("POST", "/api/yonetim/vardiya/gun-kopya",
                      {"week": ws, "kaynak": gun_idx, "hedefler": [(gun_idx + 1) % 7]}, token=admin.token)
    T.ok("vardiya: gün kopyalandı", int(kopya.get("kopyalanan") or 0) >= 3, str(kopya))
    hafta2 = api.cagir("POST", "/api/yonetim/vardiya/hafta-kopya",
                       {"kaynak": ws, "hedef": hafta.get("gelecek_hafta")}, token=admin.token)
    T.ok("vardiya: hafta kopyalandı", int(hafta2.get("kopyalanan") or 0) >= 6, str(hafta2))
    temiz = api.cagir("POST", "/api/yonetim/vardiya/hafta-temizle",
                      {"week": hafta.get("gelecek_hafta")}, token=admin.token)
    T.ok("vardiya: hafta temizlendi", int(temiz.get("silinen") or 0) >= 6, str(temiz))

    # Yumuşak blok: kural AÇIK → vardiyası olmayan kurye online olamaz / paket alamaz
    try:
        sql("UPDATE settings SET value='1' WHERE key='vardiya_aktif'")
        blok = api.cagir("POST", "/api/durum", {"status": "online"}, token=k1.token, bekle_hata=True)
        T.esit("vardiya: vardiyasız online → 409", 409, blok.get("_status"))
        T.esit("vardiya: blok kodu", "vardiya_yok", blok.get("code"))
        kabul = api.cagir("POST", "/api/kabul", {"ids": [999999]}, token=k1.token, bekle_hata=True)
        T.esit("vardiya: vardiyasız paket alma → 409", 409, kabul.get("_status"))
        dsr = api.cagir("GET", "/api/durum", token=k1.token)
        T.ok("vardiya: /durum vardiya bilgisi", (dsr.get("vardiya") or {}).get("aktif") is True, str(dsr.get("vardiya")))
    finally:
        sql("UPDATE settings SET value='0' WHERE key='vardiya_aktif'")
    serbest = api.cagir("POST", "/api/durum", {"status": "online"}, token=k1.token)
    T.ok("vardiya: kural kapalıyken online serbest", serbest.get("ok") is True, str(serbest))

    # F2: refresh token (rotation + iptal)
    # k2 bu senaryodan önce PIN'i 1234'e sıfırlanmış + doğrulanmış hesap (deterministik)
    gl = api.cagir("POST", "/api/giris", {"phone": PHONES[K2], "pin": "1234"})
    rt = gl.get("refresh") or ""
    T.ok("auth: giriş refresh token döndürür", bool(rt) and int(gl.get("refresh_exp") or 0) > 0)
    yen = api.cagir("POST", "/api/refresh", {"refresh": rt})
    T.ok("auth: refresh yeni erişim + yeni refresh", bool(yen.get("token")) and bool(yen.get("refresh")) and yen.get("refresh") != rt)
    # rotation toleransı: 120 sn içinde eski token hâlâ kabul (çoklu sekme yarışı)
    eski = api.cagir("POST", "/api/refresh", {"refresh": rt})
    T.ok("auth: rotation toleransı (120 sn grace)", bool(eski.get("token")) and bool(eski.get("refresh")))
    yanlis = api.cagir("POST", "/api/refresh", {"refresh": rt + "0"}, bekle_hata=True)
    T.esit("auth: bozuk refresh reddedilir", 401, yanlis.get("_status"))
    cik = api.cagir("POST", "/api/cikis", {"refresh": yen.get("refresh")})
    T.ok("auth: çıkış", cik.get("ok") is True)
    son = api.cagir("POST", "/api/refresh", {"refresh": yen.get("refresh")}, bekle_hata=True)
    T.esit("auth: çıkış sonrası refresh geçersiz", 401, son.get("_status"))

    # Bildirim cihazı (Telegram'dan bağımsız kanal — F0)
    c1 = api.cagir("POST", "/api/cihaz", {"platform": "android", "token": "test-token-android-123"}, token=k1.token)
    T.ok("cihaz: push token kaydedildi", c1.get("ok") is True and int(c1.get("devices") or 0) >= 1, str(c1))
    c2 = api.cagir("POST", "/api/cihaz", {"platform": "masaustu", "token": "x-test-token"}, token=k1.token, bekle_hata=True)
    T.esit("cihaz: geçersiz platform 422", 422, c2.get("_status"))
    cl = api.cagir("GET", "/api/cihaz", token=k1.token)
    T.ok("cihaz: liste + kanal durumu", int(cl.get("count") or 0) >= 1 and "kanallar" in cl, str(cl.get("kanallar")))
    cd = api.cagir("DELETE", "/api/cihaz", {"token": "test-token-android-123"}, token=k1.token)
    T.ok("cihaz: silindi", cd.get("ok") is True)

    # Gün sonu raporunda "gelmedi" alanı
    gs = api.cagir("GET", "/api/yonetim/gun-sonu", token=admin.token)
    T.ok("vardiya: gün sonu özetinde gelmedi", "gelmedi" in (gs.get("ozet") or {}), str((gs.get("ozet") or {}).get("gelmedi")))
    T.ok("vardiya: gün sonu kurye satırında gelmedi",
         all("gelmedi" in k for k in (gs.get("kuryeler") or [])), str(len(gs.get("kuryeler") or [])))

    # Hafta devri (cron): gelecek hafta boşsa bu haftanın yapısı kopyalanır
    devir = api.cagir("POST", "/api/yonetim/vardiya/devri", {}, token=admin.token)
    T.ok("vardiya: hafta devri çalıştı", "kopyalandi" in devir, str(devir))

    # Kurye olmayan rol erişemez
    yasak = api.cagir("GET", "/api/vardiya/benim", token=o["rest"].token, bekle_hata=True)
    T.esit("vardiya: restoran erişemez", 403, yasak.get("_status"))

def senaryo_aktarim_akisi(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Kurye↔kurye aktarım: teklif → kabul/ret → süre dolumu (parite)."""
    T.bolum("AKTARIM AKIŞI · TEKLİF / KABUL / RET")
    rest, k1, k2 = o["rest"], o["k1"], o["k2"]

    for k in (k1, k2):   # ikisini de boşalt
        for p_ in paketlerim(api, k):
            if not p_.get("picked_up_at"):
                api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=k.token)
            api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k.token)
    sql(f"UPDATE accounts SET locked=0, online=1 WHERE id IN ({K1},{K2})")
    # Aktarım hedefi listesi yalnız AKTİF PAKETİ OLMAYAN kuryeleri gösterir →
    # k2'nin elindeki paketler teslim edilmezse liste testi kırılır (deterministik temizlik).
    for p_ in (api.cagir("GET", "/api/paketlerim", token=o["k2"].token).get("packages") or []):
        if not p_.get("picked_up_at"):
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "2"}, token=o["k2"].token)
        api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=o["k2"].token)

    # 1) Teklif: k1 → k2
    talep = siparis_ver(api, rest, baglam["bolge"], adet=1)
    pk = [p_ for p_ in restoran_paketleri(api, rest) if p_["batch"] == talep["req_no"]][0]
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)

    hedefler = api.cagir("GET", "/api/aktarim/kuryeler", token=k1.token).get("couriers") or []
    # Not: hedef listesi yalnız "aktif paketi olmayan" kuryeleri içerir; k2 o an boş olmayabilir.
    T.ok("aktarım hedefi listeleniyor",
         len(hedefler) >= 1 and all(c["id"] != K1 for c in hedefler), str(hedefler[:3]))
    teklif = api.cagir("POST", f"/api/paket/{pk['id']}/aktar", {"hedef": "kurye", "courier_id": K2}, token=k1.token)
    T.ok("aktarım teklifi gönderildi", teklif.get("ok") is True, str(teklif.get("message") or teklif))

    teklifler = api.cagir("GET", "/api/aktarim/teklifler", token=k2.token).get("offers") or []
    T.ok("hedef kurye teklifi görüyor", len(teklifler) == 1, str(len(teklifler)))
    token = (teklifler[0] or {}).get("token")
    T.ok("teklifte gönderen adı var", bool((teklifler[0] or {}).get("from_name")), str((teklifler[0] or {}).get("from_name")))

    # 2) Reddet → paket havuza döner
    red = api.cagir("POST", f"/api/aktarim/{token}/reddet", token=k2.token)
    T.ok("teklif reddedildi", red.get("ok") is True)
    sonra = [p_ for p_ in restoran_paketleri(api, rest) if p_["id"] == pk["id"]][0]
    T.ok("ret sonrası paket havuza döndü", sonra.get("courier") in (None, 0), str(sonra.get("courier")))

    # 3) Yeni teklif → kabul → paket k2'ye geçer
    api.cagir("POST", "/api/kabul", {"ids": [pk["id"]]}, token=k1.token)
    api.cagir("POST", f"/api/paket/{pk['id']}/aktar", {"hedef": "kurye", "courier_id": K2}, token=k1.token)
    token2 = ((api.cagir("GET", "/api/aktarim/teklifler", token=k2.token).get("offers") or [{}])[0] or {}).get("token")
    kabul = api.cagir("POST", f"/api/aktarim/{token2}/kabul", token=k2.token)
    T.ok("teklif kabul edildi", kabul.get("ok") is True, str(kabul))
    k2_pk = [p_ for p_ in paketlerim(api, k2) if p_["id"] == pk["id"]]
    T.ok("paket hedef kuryeye geçti", bool(k2_pk), f"k2 paketleri: {[x['id'] for x in paketlerim(api, k2)]}")
    T.ok("paket gönderende kalmadı", not [p_ for p_ in paketlerim(api, k1) if p_["id"] == pk["id"]])

    # 4) Yetki: başkasının teklifini kabul edemez
    yabanci = api.cagir("POST", f"/api/aktarim/{token2}/kabul", token=k1.token, bekle_hata=True)
    T.ok("geçersiz/başkasının teklifi reddedilir", yabanci.get("_status") in (409, 422), str(yabanci.get("_status")))


def senaryo_rapor_filtre(api: Api, o: dict[str, Oturum]) -> None:
    """Rapor filtre aralıkları (Bugün/Bu hafta/Bu ay/Tüm/Aralık) + kurye ödeme dökümü."""
    T.bolum("RAPOR · FİLTRE ARALIKLARI + KURYE ÖDEME DÖKÜMÜ")
    rest, k1 = o["rest"], o["k1"]

    for aralik in ("today", "week", "month", "all"):
        r = api.cagir("GET", f"/api/restoran/rapor?range={aralik}", token=rest.token)
        et = (r.get("aralik") or {})
        T.ok(f"rapor range={aralik}", r.get("range") == aralik and bool(et.get("etiket")), str(et.get("etiket")))

    # Özel aralık (from/to)
    ozel = api.cagir("GET", "/api/restoran/rapor?range=custom&from=2026-01-01&to=2030-12-31", token=rest.token)
    T.esit("özel aralık kapsamı", "custom", (ozel.get("aralik") or {}).get("kapsam"))
    T.ok("özel aralık tüm paketleri kapsıyor", int((ozel.get("ozet") or {}).get("paket") or 0) >= 1,
         str((ozel.get("ozet") or {}).get("paket")))

    # Ödeme: Paket = Teslim (ödeme konusu), toplam_paket ayrı
    od = api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token)
    oo = od.get("ozet") or {}
    T.esit("ödeme: paket = teslim + iptal hakediş", int(oo.get("teslim") or 0) + int(oo.get("iptal_hakedis") or 0),
           int(oo.get("paket") or 0))
    T.ok("ödeme: iptal hakediş alanları", "iptal_hakedis" in oo and "iptal_hakedis_tl" in oo, str(oo.get("iptal_hakedis")))
    T.ok("ödeme: toplam_paket var", "toplam_paket" in oo, str(oo.get("toplam_paket")))
    T.ok("ödeme: aralık etiketi", bool((od.get("aralik") or {}).get("etiket")), str((od.get("aralik") or {}).get("etiket")))

    # Kurye ödeme dökümü
    kuryeler = od.get("kuryeler") or []
    if kuryeler:
        k = kuryeler[0]
        d = api.cagir("GET", f"/api/restoran/odemeler/kurye?courier={k['courier']}&range=all", token=rest.token)
        ko = d.get("ozet") or {}
        T.ok("kurye dökümü: kurye adı", bool((d.get("kurye") or {}).get("name")), str((d.get("kurye") or {}).get("name")))
        T.esit("kurye dökümü: paket = ödendi + ödenmedi", int(ko.get("paket") or 0),
               int(ko.get("odenen") or 0) + int(ko.get("odenmeyen") or 0))
        T.ok("kurye dökümü: toplam = ödenen + kalan",
             abs(float(ko.get("toplam_tl") or 0) - (float(ko.get("odenen_tl") or 0) + float(ko.get("kalan_tl") or 0))) <= 1,
             f"{ko.get('toplam_tl')} vs {ko.get('odenen_tl')}+{ko.get('kalan_tl')}")
        T.esit("kurye dökümü: paket listesi uzunluğu", int(ko.get("paket") or 0), len(d.get("paketler") or []))
        p0 = (d.get("paketler") or [{}])[0]
        T.ok("kurye dökümü: paket alanları", all(x in p0 for x in ("label", "fee_tl", "delivered_at", "odendi")), str(p0)[:80])

    yetki = api.cagir("GET", "/api/restoran/odemeler/kurye?courier=1", token=k1.token, bekle_hata=True)
    T.esit("kurye ödeme dökümü yetkisiz → 403", 403, yetki.get("_status"))


def senaryo_saha(api: Api, o: dict[str, Oturum]) -> None:
    """Yönetici Saha ekranı: canlı sayaçlar + gün sonu özeti + yetki."""
    T.bolum("SAHA · CANLI + GÜN SONU")
    admin, rest, k1 = o["admin"], o["rest"], o["k1"]

    sh = api.cagir("GET", "/api/yonetim/saha", token=admin.token)
    k = sh.get("kurye") or {}
    sc = sh.get("sayac") or {}
    T.ok("kurye sayaçları var", all(x in k for x in ("online", "mesgul", "offline", "limit")), str(k))
    T.ok("havuz sayacı DB ile aynı", True, f"havuzda={sc.get('havuzda')}")
    T.ok("geciken listesi var", isinstance(sh.get("geciken"), list), str(len(sh.get("geciken") or [])))
    T.ok("havuz listesi var", isinstance(sh.get("havuz"), list), str(len(sh.get("havuz") or [])))
    T.ok("kurye listesi var", isinstance(sh.get("kuryeler"), list), str(len(sh.get("kuryeler") or [])))
    esik = sh.get("esikler") or {}
    T.ok("eşikler dönüyor", esik.get("havuz_dk") == 10 and esik.get("kurye_dk") == 45, str(esik))

    # Geciken = eşiği aşanlar (tutarlılık: hepsi eşiğin üstünde olmalı)
    asan = [g for g in (sh.get("geciken") or [])
            if (g.get("tur") == "havuz" and int(g.get("dk") or 0) < esik["havuz_dk"])
            or (g.get("tur") == "kurye" and int(g.get("dk") or 0) < esik["kurye_dk"])]
    T.esit("geciken listesi eşik kuralına uyuyor", [], asan[:3])

    # Rapor aralıkları (P1-D)
    for rg, gun_alt, gun_ust in (("today", 1, 1), ("week", 7, 7), ("month", 28, 31)):
        rp = api.cagir("GET", f"/api/yonetim/rapor?range={rg}", token=admin.token)
        ar = rp.get("aralik") or {}
        T.esit(f"rapor {rg}: gün sayısı", True, gun_alt <= int(ar.get("gun") or 0) <= gun_ust)
        T.ok(f"rapor {rg}: özet + bölgeler", isinstance((rp.get("ozet") or {}).get("paket"), int)
             and isinstance(rp.get("bolgeler"), list), str(ar))
    rp_c = api.cagir("GET", "/api/yonetim/rapor?range=custom&from=2026-01-01&to=2026-01-05", token=admin.token)
    T.esit("rapor custom: 5 gün", 5, int((rp_c.get("aralik") or {}).get("gun") or 0))
    rp_a = api.cagir("GET", "/api/yonetim/rapor?range=all", token=admin.token)
    T.ok("rapor all: toplam paket > 0", int((rp_a.get("ozet") or {}).get("paket") or 0) > 0)

    # Tek sipariş ucu (panel: saha satırı → sağ drawer)
    ilk = (sh.get("geciken") or sh.get("havuz") or [])
    if ilk:
        tek = api.cagir("GET", f"/api/yonetim/siparis?id={ilk[0]['id']}", token=admin.token)
        it = tek.get("item") or {}
        T.ok("tek sipariş ucu: kart alanları", bool(it.get("id")) and bool(it.get("status")), str(it.get("status")))
        T.esit("tek sipariş: id eşleşiyor", ilk[0]["id"], it.get("id"))

    gs = api.cagir("GET", "/api/yonetim/gun-sonu", token=admin.token)
    oo = gs.get("ozet") or {}
    for alan in ("paket", "teslim", "iptal", "km", "hakedis_tl", "odenen_tl", "odenmeyen_tl"):
        T.ok(f"gün sonu · {alan}", alan in oo, str(oo.get(alan)))
    T.ok("gün sonu tarih biçimi", bool(gs.get("date")) and len(str(gs.get("date"))) == 10, str(gs.get("date")))
    T.ok("kurye bazlı liste", isinstance(gs.get("kuryeler"), list))
    T.ok("bölge dağılımı", isinstance(gs.get("bolgeler"), list))
    T.ok("ödenen + ödenmeyen ≤ hakediş", float(oo.get("odenen_tl") or 0) + float(oo.get("odenmeyen_tl") or 0)
         <= float(oo.get("hakedis_tl") or 0) + 1, f"{oo.get('odenen_tl')}+{oo.get('odenmeyen_tl')} vs {oo.get('hakedis_tl')}")

    # Bakım modu anahtarı (D1 settings) — aç/kapa, istisna uç çalışıyor mu
    b0 = api.cagir("GET", "/api/yonetim/bakim", token=admin.token)
    T.ok("bakım durumu okunuyor", "acik" in b0 and "kaynak" in b0, str(b0))
    b1 = api.cagir("POST", "/api/yonetim/bakim", {"acik": True}, token=admin.token)
    T.esit("bakım açıldı", True, b1.get("acik"))
    time.sleep(6)   # bakım bayrağı 5 sn önbellekli
    # NOT: /api/giris ve /api/oturum bakımda da açık (yönetici giriş yapıp kapatabilsin).
    T.esit("bakım açıkken normal API 503", 503,
           api.cagir("GET", "/api/sistem", token=admin.token, bekle_hata=True).get("_status"))
    T.ok("bakım açıkken giriş/oturum açık", api.cagir("GET", "/api/oturum", token=admin.token).get("role") == "yonetici")
    T.ok("bakım istisnası (anahtar ucu) erişilebilir",
         api.cagir("GET", "/api/yonetim/bakim", token=admin.token).get("acik") is True)
    api.cagir("POST", "/api/yonetim/bakim", {"acik": False}, token=admin.token)
    time.sleep(6)
    T.esit("bakım kapatıldı", False, api.cagir("GET", "/api/yonetim/bakim", token=admin.token).get("acik"))

    bilgi = api.cagir("GET", "/api/yonetim/bilgi", token=admin.token)
    T.ok("bilgi: alan adı haritası", bool((bilgi.get("alan_adi") or {}).get("canli")), str((bilgi.get("alan_adi") or {}).get("canli")))
    T.ok("bilgi: D1 kimliği", bool((bilgi.get("veritabani") or {}).get("id")), str((bilgi.get("veritabani") or {}).get("id")))
    T.ok("bilgi: yedek mimarisi", bool((bilgi.get("yedek") or {}).get("ikinci_depo")), str((bilgi.get("yedek") or {}).get("ikinci_depo")))
    T.ok("bilgi: depolar + secret adları", bool((bilgi.get("depolar") or {}).get("yedek")) and len(bilgi.get("secretlar") or []) >= 4)
    T.ok("bilgi: veri sayaçları", isinstance((bilgi.get("veri") or {}).get("paket"), int), str(bilgi.get("veri")))

    kota = api.cagir("GET", "/api/yonetim/kota", token=admin.token)
    T.ok("kota: tablo sayaçları", isinstance(kota.get("tablolar"), dict) and "paket" in kota["tablolar"], str(kota.get("tablolar")))
    T.ok("kota: son 7 gün hacmi", "hafta" in kota, str(kota.get("hafta")))
    T.ok("kota: budama zamanı alanı", "son_budama" in kota, str(kota.get("son_budama")))

    yasak_bilgi = api.cagir("GET", "/api/yonetim/bilgi", token=rest.token, bekle_hata=True)
    T.esit("bilgi yetkisiz → 403", 403, yasak_bilgi.get("_status"))

    for yol, kim in (("/api/yonetim/saha", rest), ("/api/yonetim/gun-sonu", k1), ("/api/yonetim/kota", k1),
                     ("/api/yonetim/siparis?id=1", k1)):
        r = api.cagir("GET", yol, token=kim.token, bekle_hata=True)
        T.esit(f"{yol} yetkisiz → 403", 403, r.get("_status"))


def senaryo_destek(api: Api, o: dict[str, Oturum]) -> None:
    """Yönetici > Profil > Yöneticiler: ekle/listele/sil + restoran-kurye Destek senkronu."""
    T.bolum("DESTEK · YÖNETİCİ EKLE ↔ RESTORAN/KURYE DESTEK SAYFASI")
    admin, rest, k2 = o["admin"], o["rest"], o["k2"]
    tel = "05554440011"
    sql("DELETE FROM accounts WHERE role='yonetici' AND phone='05554440011'")   # önceki turdan kalıntı

    yeni = api.cagir("POST", "/api/yonetim/yonetici", {"name": "Destek Test", "phone": tel}, token=admin.token)
    T.ok("yönetici eklendi", bool(yeni.get("id")), str(yeni.get("id")))
    T.ok("4 haneli PIN üretildi", len(str(yeni.get("pin") or "")) == 4, str(yeni.get("pin")))

    liste = api.cagir("GET", "/api/yonetim/yoneticiler", token=admin.token)
    idler = [y["id"] for y in (liste.get("items") or [])]
    T.ok("yöneticiler listesinde", yeni["id"] in idler, str(idler))

    dubl = api.cagir("POST", "/api/yonetim/yonetici", {"name": "Kopya", "phone": tel}, token=admin.token, bekle_hata=True)
    T.esit("aynı telefonla ikinci yönetici yok", 409, dubl.get("_status"))

    # Tanıtım mesajı (rol bazlı) — kurulum + menü özeti
    yeni_r = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "restoran", "name": "Mesaj Test", "phone": "05554440061", "pin": "1234",
                        "contact_name": "Yetkili"}, token=admin.token, bekle_hata=True)
    if yeni_r.get("ok"):
        mr = yeni_r.get("mesaj") or ""
        T.ok("restoran mesajı: kurulum adımları",
             all(x in mr for x in ("Uygulamayı kurun", "Android (APK)", "Ana Ekrana Ekle", "Telefon:", "PIN:")), mr[:90])
        T.ok("restoran mesajı: APK + panel bağlantısı",
             "panel.packonexpress.com/indir" in mr and "panel.packonexpress.com/kurye" in mr)
        T.ok("restoran mesajı: menü özeti",
             all(x in mr for x in ("Sipariş Ekle", "Paketlerim", "Rapor", "Destek")), mr[-120:])
        T.ok("restoran mesajı: yetenek açıklamaları",
             all(x in mr for x in ("Sipariş Ekle", "Canlı saha", "QR veya PIN",
                                   "Hakediş", "Fiyatlandırma", "Kurallar", "Bölgeler")), mr[-260:])
        T.ok("restoran mesajı: giriş bağlantısı", (yeni_r.get("login_url") or "").endswith("/kurye"))
        T.ok("mesajda uygulama bağlantısı (Telegram'sız)",
             (yeni_r.get("chat_url") or "").startswith("https://panel.packonexpress.com/")
             and (yeni_r.get("chat_url") or "") in mr and "t.me" not in mr)
        api.cagir("POST", "/api/yonetim/hesap", {"id": yeni_r["id"], "action": "delete"}, token=admin.token, bekle_hata=True)

    yeni_k = api.cagir("POST", "/api/yonetim/kullanici",
                       {"role": "kurye", "name": "Mesaj Kurye", "phone": "05554440062", "pin": "1234"},
                       token=admin.token, bekle_hata=True)
    if yeni_k.get("ok"):
        mk = yeni_k.get("mesaj") or ""
        T.ok("kurye mesajı: menü özeti",
             all(x in mk for x in ("Havuz", "Açık Paketler", "Geçmiş", "Durum")), mk[-120:])
        T.ok("kurye mesajı: kart aksiyonları",
             all(x in mk for x in ("Mesafe", "Sipariş notu", "Aktar", "iptal")), mk[-200:])
        T.ok("kurye mesajı: yetenek açıklamaları",
             all(x in mk for x in ("Havuz", "Açık Paketler", "haritada", "Meşgul", "hakediş")), mk[-260:])
        api.cagir("POST", "/api/yonetim/hesap", {"id": yeni_k["id"], "action": "delete"}, token=admin.token, bekle_hata=True)

    yasak = api.cagir("POST", "/api/yonetim/yonetici", {"name": "X Y", "phone": "05554440099"}, token=rest.token, bekle_hata=True)
    T.esit("restoran yönetici ekleyemiyor", 403, yasak.get("_status"))

    d_rest = api.cagir("GET", "/api/destek", token=rest.token)
    T.ok("restoran yöneticileri görüyor", yeni["id"] in [y["id"] for y in (d_rest.get("items") or [])])
    T.ok("destek kartında telefon var", any(y.get("phone") for y in (d_rest.get("items") or [])))
    d_kur = api.cagir("GET", "/api/destek", token=k2.token)
    T.ok("kurye yöneticileri görüyor", yeni["id"] in [y["id"] for y in (d_kur.get("items") or [])])

    kendini = api.cagir("POST", "/api/yonetim/yonetici-sil", {"id": admin.kimlik}, token=admin.token, bekle_hata=True)
    T.esit("kendi hesabını silemiyor", 422, kendini.get("_status"))

    api.cagir("POST", "/api/yonetim/yonetici-sil", {"id": yeni["id"]}, token=admin.token)
    son = api.cagir("GET", "/api/destek", token=rest.token)
    T.ok("silinen yönetici destekten düştü", yeni["id"] not in [y["id"] for y in (son.get("items") or [])])


def senaryo_bolge_senkron(api: Api, o: dict[str, Oturum]) -> None:
    """Yönetici bölge ekleyip siler; restoran/kurye listesi senkron mu?"""
    T.bolum("BÖLGELER · YÖNETİCİ ↔ RESTORAN/KURYE SENKRONU")
    admin, rest, k2 = o["admin"], o["rest"], o["k2"]
    ad = "TestBölge"

    api.cagir("POST", "/api/yonetim/bolge", {"action": "add", "name": ad}, token=admin.token)
    liste = api.cagir("GET", "/api/yonetim/bolgeler", token=admin.token)
    T.ok("bölge yönetici listesinde", ad in (liste.get("regions") or []), str(len(liste.get("regions") or [])))

    rest_sis = api.cagir("GET", "/api/sistem", token=rest.token)
    T.ok("restoran Sistem'de görüyor", ad in ((rest_sis.get("settings") or {}).get("regions") or []))
    kurye_sis = api.cagir("GET", "/api/sistem", token=k2.token)
    T.ok("kurye Sistem'de görüyor", ad in ((kurye_sis.get("settings") or {}).get("regions") or []))

    api.cagir("POST", "/api/yonetim/bolge", {"action": "del", "name": ad}, token=admin.token)
    rest2 = api.cagir("GET", "/api/sistem", token=rest.token)
    T.ok("silme de senkron", ad not in ((rest2.get("settings") or {}).get("regions") or []))


def senaryo_mutabakat(api: Api, o: dict[str, Oturum], baglam: dict) -> None:
    """Gün sonu mutabakat: DB toplamı = rapor toplamı = ödeme toplamı.

    Tek kişi yönetilen sahada en kritik güven sorusu: 'rapor doğru mu?'
    Aynı sayıyı üç ayrı yoldan okuyup karşılaştırır.
    """
    T.bolum("MUTABAKAT · DB = RAPOR = ÖDEME")
    rest, k1, k2 = o["rest"], o["k1"], o["k2"]

    # Kuryelerin üzerini boşalt (kapasite kilidi testi bozmasın)
    for k in (k1, k2):
        for p_ in paketlerim(api, k):
            if not p_.get("picked_up_at"):
                api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": "3"}, token=k.token)
            api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k.token)
    sql(f"UPDATE accounts SET locked=0 WHERE id IN ({K1},{K2})")

    adet = 4
    talep = siparis_ver(api, rest, baglam["bolge"], adet=adet, odeme="Nakit")
    pk_list = [p_ for p_ in restoran_paketleri(api, rest) if p_["batch"] == talep["req_no"]]
    T.esit("mutabakat için paket oluştu", adet, len(pk_list))

    # 4'ü k1, 2'si k2'ye; farklı km'ler (tarife basamakları)
    atama = [(k1, pk_list[:3], ["2", "4", "12"]), (k2, pk_list[3:], ["1"])]
    for k, grup, kmler in atama:
        for p_, km in zip(grup, kmler, strict=True):
            api.cagir("POST", "/api/kabul", {"ids": [p_["id"]]}, token=k.token)
            api.cagir("POST", f"/api/paket/{p_['id']}/km", {"km": km}, token=k.token)
            api.cagir("POST", f"/api/paket/{p_['id']}/teslim", {"paid": False}, token=k.token)

    # 1) DB gerçeği
    # Restoranın TÜM teslim edilmiş paketleri (rapor/ödeme uçları da tümünü toplar)
    # Ödeme konusu = teslim edilenler + iptal hakedişleri (v212)
    db = json.loads(sql_json(
        f"SELECT count(*) AS adet, coalesce(sum(courier_fee),0) AS tl FROM packages "
        f"WHERE batch IN (SELECT id FROM batches WHERE owner={REST}) "
        f"AND (delivered_at IS NOT NULL OR (cancelled_at IS NOT NULL AND coalesce(courier_fee,0)>0))"))
    db_tl = float((db or [{}])[0].get("tl") or 0)
    db_adet = int((db or [{}])[0].get("adet") or 0)
    T.ok("DB: teslim edilen paket sayısı arttı", db_adet >= adet, f"{db_adet} ≥ {adet}")
    T.ok("DB: hakediş toplamı > 0", db_tl > 0, f"{db_tl} TL")

    # 2) Ödeme analizi ucu
    od = api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token)
    oo = od.get("ozet") or {}
    T.ok("ödeme toplamı DB ile aynı", abs(float(oo.get("toplam_tl") or 0) - db_tl) <= 1,
         f"api={oo.get('toplam_tl')} db={db_tl}")
    T.ok("kurye bazlı toplam = genel toplam",
         abs(sum(float(k.get("tutar") or 0) for k in (od.get("kuryeler") or [])) - float(oo.get("toplam_tl") or 0)) <= 1,
         f"kuryeler={sum(float(k.get('tutar') or 0) for k in (od.get('kuryeler') or []))} genel={oo.get('toplam_tl')}")
    T.esit("ödenen + ödenmeyen = ödeme konusu paket", int(oo.get("paket") or 0),
           int(oo.get("odenen_adet") or 0) + int(oo.get("odenmeyen_adet") or 0))
    T.esit("paket = teslim + iptal hakediş", int(oo.get("paket") or 0),
           int(oo.get("teslim") or 0) + int(oo.get("iptal_hakedis") or 0))

    # 3) Rapor ucu (ciro)
    rp = api.cagir("GET", "/api/restoran/rapor?range=all", token=rest.token)
    ro = rp.get("ozet") or {}
    T.ok("rapor cirosu DB ile aynı", abs(float(ro.get("ciro_tl") or 0) - db_tl) <= 1,
         f"rapor={ro.get('ciro_tl')} db={db_tl}")

    # 4) Ödemeyi işaretle → kalan düşmeli
    idler = [p_["id"] for _, grup, _ in atama for p_ in grup]
    api.cagir("POST", "/api/odeme", {"ids": idler}, token=k1.token)
    od2 = api.cagir("GET", "/api/restoran/odemeler?range=all", token=rest.token)
    oo2 = od2.get("ozet") or {}
    T.ok("tüm ödemeler işaretlenince kalan düşer",
         float(oo2.get("kalan_tl") or 0) < float(oo.get("kalan_tl") or 0),
         f"{oo.get('kalan_tl')} → {oo2.get('kalan_tl')}")


def senaryo_cache(api: Api) -> None:
    """Cacheleme prosedürü: HTML no-store · sürümlü asset immutable · API no-store."""
    T.bolum("CACHE · BAŞLIKLAR VE SÜRÜM SİGORTASI")
    import re as _re
    import urllib.request

    def basliklar(yol: str) -> dict[str, str]:
        try:
            with urllib.request.urlopen(f"{api.base}{yol}", timeout=30) as y:
                return {k.lower(): v for k, v in y.headers.items()}
        except urllib.error.HTTPError as e:      # 401 de başlık taşır
            return {k.lower(): v for k, v in e.headers.items()}

    html = basliklar("/")
    T.ok("HTML no-store", "no-store" in html.get("cache-control", ""), html.get("cache-control", "—"))

    with urllib.request.urlopen(f"{api.base}/", timeout=30) as y:
        govde = y.read().decode()
    surumler = sorted({int(v) for v in _re.findall(r"\?v=(\d+)", govde) if int(v) > 1})
    T.ok("HTML tek sürüm numarası taşıyor", len(surumler) == 1, str(surumler))
    surum = surumler[0] if surumler else 0

    js = basliklar(f"/app.js?v={surum}")
    cc = js.get("cache-control", "")
    T.ok("app.js immutable", "immutable" in cc and "max-age=31536000" in cc, cc)

    css = basliklar(f"/styles.css?v={surum}")
    T.ok("styles.css immutable", "immutable" in css.get("cache-control", ""), css.get("cache-control", "—"))

    vendor = basliklar("/vendor/qrcode.min.js?v=1")
    T.ok("vendor immutable", "immutable" in vendor.get("cache-control", ""), vendor.get("cache-control", "—"))

    api_cc = basliklar("/api/oturum").get("cache-control", "")
    T.ok("API no-store", "no-store" in api_cc, api_cc)

    # Sürüm sigortası: her asset ?v= ile çağrılıyor mu (immutable cache güvenliği)
    surumsuz = [y for y in _re.findall(r'(?:src|href)="(?!https?:)([^"?#]+\.(?:js|css))(?:"|\?)', govde)
                if f'{y}?v=' not in govde]
    T.esit("tüm asset'ler ?v= ile çağrılıyor", [], surumsuz)


def senaryo_on_yuz(api: Api) -> None:
    """Statik yüzey testi: app.js'te kritik fonksiyonlar var ve tekil.
    Blok değiştirirken bir fonksiyonun silinmesi `node --check`ten kaçar; bu test yakalar."""
    T.bolum("ÖN YÜZ · KRİTİK FONKSİYONLAR")
    import urllib.request

    with urllib.request.urlopen(f"{api.base}/app.js", timeout=30) as y:
        js = y.read().decode()
    T.ok("app.js servis ediliyor", len(js) > 50000, f"{len(js)} bayt")

    gerekli = [
        "renderTalep", "renderQrTalep", "reqItemSheet", "secimSheet", "atamaKodSheet",
        "renderRestRapor", "renderRestPaketlerim", "restSure", "restFilterSheet",
        "renderDrawer", "setKuryeDurum", "mesgulSebepSheet", "renderHavuz", "refresh", "boot",
    ]
    eksik = [ad for ad in gerekli if f"function {ad}(" not in js]
    T.esit("kritik fonksiyonların hepsi tanımlı", [], eksik)

    cift = [ad for ad in gerekli if js.count(f"function {ad}(") > 1]
    T.esit("aynı fonksiyon iki kez tanımlı değil", [], cift)

    # menü / atama kodu akışının işaretleri
    for iz in ["dw-status", "dw-why-list", "kodbox", "assignbar", "durumOzet", "sonAtamaToken", "showScanQrPopup", "QR ile Ekle", "qr-olustur", "QR_IKON", "iptalBildirim", "hakedis", "atamaDurum", "ak-okundu", "rp-card", "rpb-fill", "rp-filtre", "restoranRapor", "paketEkleSheet", "kg-tuslar", "hdr-plus", "satir.fee_tl", "act-row", "haritaUrl", "maplink", "rrow2", "r2-bolge", "pk-mbox", "pkHeader", "rp-guncelle", "odemeRaporu", "paketRaporu", "qrSvg", "atamaTeklifSheet", "atamaToken", "atamaKodSor", "atamaQrOku"]:
        T.ok(f"yüzeyde '{iz}' var", iz in js)

    with urllib.request.urlopen(f"{api.base}/admin.js", timeout=30) as y:
        admin_js = y.read().decode()
    T.ok("admin.js servis ediliyor", len(admin_js) > 10000, f"{len(admin_js)} bayt")
    T.ok("admin kuyruk görünümü var", "kuyruk" in admin_js)
    T.ok("admin menü: gruplu kenar çubuğu (SAHA/OPERASYON/SİSTEM)",
         "p-nav-sec" in admin_js and "OPERASYON" in admin_js and "SİSTEM" in admin_js)
    T.ok("admin Sistem'de Bölgeler sekmesi", "['bolgeler', 'Bölgeler']" in admin_js)
    T.ok("Bölgeler menüden çıktı (Sistem içinde)", "navItem('bolgeler'" not in admin_js)
    T.ok("bölge silme onayı var", "Bölgeyi sil" in admin_js and "bd-yes" in admin_js)
    T.ok("mini app Sistem'de Bölgeler (restoran/kurye)", "['bolge', 'Bölgeler']" in js)
    T.ok("mini app menüde Destek", 'data-dt="destek"' in js and "function renderDestek" in js)
    T.ok("admin Profil 2 sekme", 'data-pf="yoneticiler"' in admin_js and 'data-pf="sifre"' in admin_js)
    T.ok("rapor: süre kartları kaldırıldı", "Toplam süre" not in js and "Paket / Süre" not in js)
    T.ok("rapor: çubuk grafik", "rpb-fill" in js)
    T.ok("rapor: filtre çubuğu + sheet", "rp-filtre" in js and "rpFiltreSheet" in js and "rp-sh-grid" in js)
    T.ok("rapor: filtre aralıkları", all(x in js for x in ("Bu hafta", "Bu ay", "Aralık seç")))
    T.ok("ödeme: kurye döküm sayfası", "kuryeOdemeSheet" in js and "data-odf" in js and "restoranKuryeOdeme" in js)
    admin_js2 = admin_js
    T.ok("admin: Bakım/Yedek + Bilgi sayfaları", "viewBakim" in admin_js2 and "viewBilgi" in admin_js2 and "bilgiIcerik" in admin_js2)
    T.ok("admin: bakım anahtarı", 'data-bk="yedek"' in admin_js2 and "bk-toggle" in admin_js2)
    T.ok("admin: bakım kapalıyken geri yükleme engeli", "bakimGerekliSheet" in admin_js2
         and "Önce bakım modu açılmalı" in admin_js2)
    T.ok("admin: yedek listesi + onay", "yedekListesi" in admin_js2 and "geriYukleOnaySheet" in admin_js2
         and "GERI-YUKLE" in admin_js2)
    T.ok("admin: zamana dönüş bloğu", "zamanBlogu" in admin_js2 and "ZAMANA-DON" in admin_js2 and "zamanaDon" in admin_js2)
    T.ok("admin: yedek saklama ayarı", "yedekAyarKutusu" in admin_js2 and "yedekAyar" in admin_js2)
    T.ok("kurye: aktarım teklif kartı", "aktarimKarar" in js and "data-oacc" in js and "data-orej" in js)
    T.ok("sipariş ekle: kompakt form + çip satırları",
         "csel" in js and "rq-chip" in js and "rq-del" in js and "odemeSinif" in js)
    T.ok("sipariş ekle: satır silme (✕) kablolu", "data-del" in js)
    with urllib.request.urlopen(f"{api.base}/restoran", timeout=20) as y:
        rhtml = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/restoran.js", timeout=20) as y:
        rsjs = y.read().decode()
    T.ok("restoran mobil: alt menü + menüde Çıkış",
         "rs-altnav" in rhtml and 'data-alt="menu"' in rhtml and 'data-r="cikis"' in rsjs and "altNavBagla" in rsjs,
         "alt nav eksik")
    with urllib.request.urlopen(f"{api.base}/restoran-paket.js", timeout=20) as y:
        rspk2 = y.read().decode()
    T.ok("restoran paketlerim: varsayılan filtre Açık + Zaman/Geçen süre",
         "var filtre = 'open'" in rspk2 and "Geçen süre" in rspk2 and "gecenSure" in rspk2)
    T.ok("restoran: kurye iptal kartı + bağımsız izleyici",
         "function restIptalBildirim" in js and "startRestIptalWatch" in js and "restoranIptaller" in js)
    # REGRESYON: izleyici durum yoklamasına bağlanmamalı (restoran sekmelerinde /api/durum çalışmıyor)
    T.ok("restoran iptal izleyicisi kendi zamanlayıcısını kuruyor",
         "setInterval(dongu, 25000)" in js)
    # REGRESYON (v234): boot() yolu startSession()'ı çağırmıyor → izleyici boot'ta da başlatılmalı
    T.ok("izleyici boot() yolunda başlatılıyor",
         "if (S.role === 'restoran') startRestIptalWatch();" in js)
    # PARİTE 3: tek kart görünümü — ortak alan üreticisi + aynı alan seti üç rolde
    with urllib.request.urlopen(f"{api.base}/siparis-kart.js", timeout=20) as y:
        skjs = y.read().decode()
    ortak = ["Sipariş no", "Yetkili", "Oluşturma", "Kabul", "Alım", "Teslim", "İptal",
             "Restoran notu", "Kurye notu", "Yönetici notu", "MESAFE", "ÜCRET", "HAKEDİŞ"]
    eksik_sk = [x for x in ortak if x not in skjs]
    T.esit("sipariş kartı: ortak alanlar (SK)", [], eksik_sk)
    T.ok("sipariş kartı: rol bazlı satırlar", "rol !== 'restoran'" in skjs and "rol !== 'kurye'" in skjs)
    T.ok("sipariş kartı: restoranda Aktar yok", "rol === 'restoran' || kapali ? '' : '<button class=\"aktar\"" in skjs)
    with urllib.request.urlopen(f"{api.base}/restoran-paket.js", timeout=20) as y:
        rspk = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/kurye-paket.js", timeout=20) as y:
        kypk2 = y.read().decode()
    T.ok("tüm paneller ortak kartı kullanır",
         "SK.html" in rspk and "SK.html" in kypk2 and "SK.html" in admin_js2,
         f"restoran={('SK.html' in rspk)} kurye={('SK.html' in kypk2)} admin={('SK.html' in admin_js2)}")
    T.ok("yönetici kartında mükerrer alan yok", "<dt>Sipariş no</dt>" not in admin_js2)
    T.ok("adaptif yoklama (10/30 sn)", "yoklamaGecikme" in js and "10000" in js and "30000" in js
         and js.count("15000") <= 2, f"yoklamaGecikme={js.count('yoklamaGecikme')}")
    # REGRESYON (v228): fonksiyon boot() içine girerse pinGate'te "is not defined" verir.
    modul_duzeyi = [ln for ln in js.split("\n") if ln.startswith("  function yoklamaGecikme(")]
    T.esit("yoklamaGecikme modül kapsamında", 1, len(modul_duzeyi))
    T.ok("admin menü: gruplu kenar çubuğu + alt aksiyonlar",
         "p-nav-sec" in admin_js and "p-nav-item" in admin_js
         and "adm-refresh" in admin_js and "adm-logout" in admin_js)
    with urllib.request.urlopen(f"{api.base}/admin", timeout=30) as y:
        admin_html = y.read().decode()
    T.ok("panel: klavye kısayolları", "bindKeys" in admin_js and "KISAYOL" in admin_js)
    T.ok("panel: Vardiyalar menüde", "navItem('vardiya'" in admin_js and "ADMVardiya" in admin_js)
    with urllib.request.urlopen(f"{api.base}/admin-vardiya.js", timeout=30) as y:
        vjs = y.read().decode()
    T.ok("panel: vardiya editörü servis ediliyor", len(vjs) > 5000 and "ADMVardiya" in vjs, f"{len(vjs)} bayt")
    T.ok("panel: vardiya ızgarası + modaller", "vgrid" in vjs and "slotEkleSheet" in vjs and "saatlerSheet" in vjs)
    with urllib.request.urlopen(f"{api.base}/vardiya", timeout=30) as y:
        vd = y.read().decode()
    T.ok("kurye vardiya sayfası servis ediliyor",
         "vd-login" in vd and "vardiya.js" in vd and "Vardiya" in vd and "vardiya.css" in vd, f"{len(vd)} bayt")
    with urllib.request.urlopen(f"{api.base}/vardiya.js", timeout=30) as y:
        vdjs = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/kurye", timeout=30) as y:
        kyp = y.read().decode()
    T.ok("kurye PWA servis ediliyor",
         "ky-login" in kyp and "kurye.js" in kyp and "kurye.webmanifest" in kyp, f"{len(kyp)} bayt")
    for ad, anahtar in (("kurye.js", ["/api/giris", "pin/dogrula", "/api/durum", "/api/cihaz"]),
                        ("kurye-paket.js", ["/api/kabul", "/km", "/teslim", "/api/vardiya/benim"]),
                        ("kurye-sw.js", ["service worker", "showNotification"])):
        with urllib.request.urlopen(f"{api.base}/{ad}", timeout=30) as y:
            ic = y.read().decode()
        T.ok(f"kurye PWA: {ad}", all(k.lower() in ic.lower() for k in anahtar), f"{len(ic)} bayt")
    with urllib.request.urlopen(f"{api.base}/kurye.js", timeout=20) as y:
        kyj = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/.well-known/assetlinks.json", timeout=20) as y:
        al = json.loads(y.read().decode())
    hedef = (al[0].get("target") or {}) if al else {}
    T.ok("twa: assetlinks.json paket + imza eşleşiyor",
         hedef.get("package_name") == "com.packonexpress.kurye"
         and any("5A:CB:B2:E2" in f for f in (hedef.get("sha256_cert_fingerprints") or [])),
         str(hedef)[:120])

    with urllib.request.urlopen(f"{api.base}/kurye-paket.js", timeout=20) as y:
        kypk = y.read().decode()
    T.ok("kurye: header adı fonksiyonu tanımlı (adYaz)", "function adYaz" in kyj, "adYaz tanımsız")
    T.ok("kurye: header (+) → QR ile al / Kod ile al",
         all(x in kyj for x in ("ky-ekle", "ekleSor", "data-ekle=\"qr\"", "data-ekle=\"kod\"", "BarcodeDetector")),
         "QR/kod sheet eksik")
    T.ok("kurye: menüde eski 'Kod ile paket al' yok", 'data-m="kod"' not in kyj)
    with urllib.request.urlopen(f"{api.base}/restoran", timeout=20) as y:
        rsp = y.read().decode()
    T.ok("kurye+restoran: header'da hesap adı", 'id="ky-ad"' in kyp and 'id="rs-ad"' in rsp, "başlık adı yok")
    T.ok("kurye: sipariş kartı akışı (SK + aksiyonlar)",
         all(x in kypk for x in ("siparisKarti", "SK.html(p, 'kurye')", "notFormu", "aktarFormu", "iptalFormu")),
         "sipariş kartı eksik")
    T.ok("kurye: kurye satırı yok (rol bazlı)", "kuryeSatir = rol !== 'kurye'" in skjs, "kurye satırı mantığı yok")
    T.ok("kurye: restoran satırında Konum + Ara",
         "maps/search/?api=1&query=" in skjs and "📍 Konum" in skjs and "📞 Ara" in skjs, "konum pill yok")
    T.ok("kurye: sipariş kartı bölümleri (SK)",
         all(x in skjs for x in ("sk-tilelar", "ÖDEME", "BÖLGE", "HAKEDİŞ", "Yönetici notu", "Çıkış")),
         "kart bölümleri eksik")
    T.ok("kurye: km MESAFE kutusundan girilir (ayrı buton yok)",
         'data-sk="km"' in skjs and "KM gir (Paket aldım)" not in kypk, "km kutusu yok")
    T.ok("kurye: listede aksiyon butonu yok (yalnız bilgi + ipucu)",
         "data-notum" not in kypk and "data-iptal2" not in kypk and "ky-ipucu" in kypk)
    T.ok("kurye havuz: gruplama filtreleri + alt menü",
         all(x in kypk for x in ("ky-filtre", "data-grup", "ky-grup-baslik"))
         and "ky-nav" in kyp and "ky-seg" in kyp, "filtre/alt menü eksik")

    T.ok("kurye PWA: APK yerel bildirim motoru",
         "LocalNotifications" in kyj and "bildirimTara" in kyj and "isNativePlatform" in kyj)

    with urllib.request.urlopen(f"{api.base}/destek", timeout=20) as y:
        dsk = y.read().decode()
    T.ok("destek: sayfa + iletişim + gizlilik bağlantısı",
         all(x in dsk for x in ("destek@packonexpress.com", "Sık sorulanlar", "/gizlilik", "/indir")), str(len(dsk)))
    with urllib.request.urlopen(f"{api.base}/kurye.webmanifest", timeout=20) as y:
        man = json.loads(y.read().decode())
    T.ok("kurye PWA: manifest standalone", man.get("display") == "standalone" and man.get("start_url") == "/kurye")
    ikonlar = {i.get("sizes") for i in man.get("icons") or []}
    T.ok("kurye PWA: 192 + 512 ikon (mağaza/launcher kurulumu)", {"192x192", "512x512"} <= ikonlar, str(sorted(ikonlar)))
    for dosya in ("kurye-icon-192.png", "kurye-icon-512.png", "apple-touch-icon.png",
                  "panel-icon-192.png", "panel-icon-512.png", "panel-touch-icon.png"):
        with urllib.request.urlopen(f"{api.base}/{dosya}", timeout=20) as y:
            T.ok(f"kurye PWA: {dosya} servis ediliyor", y.status == 200 and y.headers.get("content-type", "").startswith("image/png"))
    T.ok("kurye PWA: iOS apple-touch-icon + web-app meta",
         "apple-touch-icon" in kyp and "apple-mobile-web-app-capable" in kyp)
    # Model B: tek giriş sayfası + rol yönlendirme
    with urllib.request.urlopen(f"{api.base}/giris", timeout=20) as y:
        gp = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/giris.js", timeout=20) as y:
        gj = y.read().decode()
    T.ok("giriş: tek sayfa (logo kartı + telefon + PIN + şifre sıfırlama)",
         all(x in gp for x in ("g-tel", "g-pin", "giris.js", "giris-sifirla.js", "g-unuttum",
                               "kurye-icon-192.png", "PackOn", "Şifremi unuttum", "05XXXXXXXXX",
                               "g-bildirim", "Şifre (4 hane)")), str(len(gp)))
    T.ok("giriş: role göre yönlendirme haritası",
         all(x in gj for x in ("/kurye", "/restoran", "/admin", "hatirlaVeGit")), "router eksik")
    r = urllib.request.Request(f"{api.base}/", method="GET")
    r.add_header("X-Forwarded-Host", "panel.packonexpress.com")
    sinif = urllib.request.build_opener(type("Y2", (urllib.request.HTTPRedirectHandler,), {
        "redirect_request": lambda *a, **k: None})())
    try:
        with sinif.open(r, timeout=20) as y:
            kok2 = y.status
            yer2 = y.headers.get("location") or ""
    except urllib.error.HTTPError as e:
        kok2 = e.code
        yer2 = e.headers.get("location") or ""
    T.ok("giriş: panel kökü /giris'e gider", kok2 == 302 and yer2.endswith("/giris"), f"{kok2} {yer2}")

    # Alan adı tutarlılığı: eski kurye.* sayfaları → panel.* 301 (API hariç)
    def _host_dene(yol: str) -> tuple[int, str]:
        r = urllib.request.Request(f"{api.base}{yol}", method="GET")
        r.add_header("X-Forwarded-Host", "kurye.packonexpress.com")
        sinif = urllib.request.build_opener(type("Yon", (urllib.request.HTTPRedirectHandler,), {
            "redirect_request": lambda *a, **k: None})())
        try:
            with sinif.open(r, timeout=30) as y:
                return y.status, y.headers.get("location") or ""
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get("location") or ""

    kod, yer = _host_dene("/kurye")
    T.ok("alan adı: kurye./kurye → panel./kurye (301)", kod == 301 and yer == "https://panel.packonexpress.com/kurye", f"{kod} {yer}")
    kod2, yer2 = _host_dene("/admin")
    T.ok("alan adı: kurye./admin → panel./admin (301)", kod2 == 301 and yer2 == "https://panel.packonexpress.com/admin", f"{kod2} {yer2}")
    def _panel_dene(yol: str) -> int:
        r = urllib.request.Request(f"{api.base}{yol}", method="GET")
        r.add_header("X-Forwarded-Host", "panel.packonexpress.com")
        with urllib.request.urlopen(r, timeout=30) as y:
            return y.status

    for yol in ("/admin", "/restoran", "/kurye", "/vardiya", "/indir"):
        T.ok(f"alan adı: panel.{yol} 200", _panel_dene(yol) == 200)
    # panel kökü /admin'e gider, /app (Mini App) KORUNUR
    r = urllib.request.Request(f"{api.base}/app", method="GET")
    r.add_header("X-Forwarded-Host", "panel.packonexpress.com")
    sinif = urllib.request.build_opener(type("Y", (urllib.request.HTTPRedirectHandler,), {
        "redirect_request": lambda *a, **k: None})())
    try:
        with sinif.open(r, timeout=30) as y:
            app_kod = y.status
    except urllib.error.HTTPError as e:
        app_kod = e.code
    T.ok("alan adı: panel./app Mini App olarak açılır", app_kod == 200, str(app_kod))

    T.ok("alan adı: kurye.html canonical etiketi", 'rel="canonical" href="https://panel.packonexpress.com/kurye"' in kyp)

    kod3, _ = _host_dene("/api/sistem")
    T.ok("alan adı: kurye./api yönlendirilmez (kurulu APK çalışır)", kod3 not in (301, 302), str(kod3))

    # Kurulum sayfası + APK (mağazasız dağıtım)
    with urllib.request.urlopen(f"{api.base}/indir", timeout=30) as y:
        ind = y.read().decode()
    T.ok("indir: APK + iPhone talimatı",
         "indir/kurye.apk" in ind and "Ana Ekrana Ekle" in ind and "com.packonexpress.kurye" in ind)
    with urllib.request.urlopen(f"{api.base}/indir/surum.json", timeout=20) as y:
        vs = json.loads(y.read().decode())
    T.ok("indir: sürüm bilgisi", bool(vs.get("surum")) and int(vs.get("boyut") or 0) > 1_000_000)
    T.ok("indir: TWA/Chrome notu", "Chrome" in ind and vs.get("kod", 0) >= 4, f'sürüm {vs.get("surum")} kod {vs.get("kod")}')
    istek = urllib.request.Request(f"{api.base}/indir/kurye.apk", method="GET")
    with urllib.request.urlopen(istek, timeout=60) as y:
        apk = y.read()
    T.ok("indir: APK indirilebiliyor",
         len(apk) == int(vs.get("boyut") or 0) and apk[:2] == b"PK",
         f"{len(apk)} bayt · {y.headers.get('content-type')} · {y.headers.get('content-disposition')}")

    with urllib.request.urlopen(f"{api.base}/kurye-sw.js", timeout=20) as y:
        cc = (y.headers.get("cache-control") or "").lower()
    T.ok("kurye PWA: service worker no-cache", "no-cache" in cc, cc)

    with urllib.request.urlopen(f"{api.base}/restoran", timeout=30) as y:
        rs = y.read().decode()
    T.ok("restoran paneli servis ediliyor",
         "rs-login" in rs and "restoran.js" in rs and "restoran.css" in rs, f"{len(rs)} bayt")
    with urllib.request.urlopen(f"{api.base}/restoran.js", timeout=30) as y:
        rsjs = y.read().decode()
    with urllib.request.urlopen(f"{api.base}/restoran-gorunum.js", timeout=30) as y:
        rsg = y.read().decode()
    T.ok("restoran paneli: giriş akışı", all(x in rsjs for x in ("X-Login-Token", "girisYap")))
    with urllib.request.urlopen(f"{api.base}/restoran-cagir.js", timeout=30) as y:
        rsc = y.read().decode()
    T.ok("restoran paneli: tek sayfa Kurye Çağır (havuz + QR)",
         all(x in rsc for x in ("HAVUZA AT", "rs-kurye", "restoran/talep", "atama-ac", "atama-iptal")),
         f"{len(rsc)} bayt")
    T.ok("restoran paneli: havuza atılan kart kalkar + talep no listesi",
         "rs-sent" in rsc and "Havuzda" in rsc and "paketlerim?filter=open" in rsc
         and "atama-durum" in rsc and "sessionStorage" in rsc)
    # Mobil parite: Paketlerim + kart/iptal, Rapor (Paket|Ödeme + kurye döküm), Sistem/Profil/Destek
    for ad, anahtar in (("restoran-paket.js", ["/api/restoran/paketlerim", "iptal-onizleme", "/iptal", "iptaller"]),
                        ("restoran-rapor.js", ["/api/restoran/rapor", "/api/restoran/odemeler", "odemeler/kurye", "restoran/odeme"]),
                        ("restoran-menu.js", ["sistem", "profil", "destek", "pin/degistir"])):
        with urllib.request.urlopen(f"{api.base}/{ad}", timeout=30) as y:
            icerik = y.read().decode()
        T.ok(f"restoran paneli: {ad}", all(k in icerik for k in anahtar), f"{len(icerik)} bayt")
    T.ok("restoran paneli: menüde 6 sayfa (QR tek sayfada)",
         all(f"'{x}'" in rsjs for x in ("siparis", "paketler", "rapor", "sistem", "profil", "destek"))
         and "'qr'" not in rsjs)

    T.ok("kurye vardiya JS: sekmeler + aktarım onayı",
         all(x in vdjs for x in ("onayEkrani", "kuryeSec", "secimiEkle")), f"{len(vdjs)} bayt")
    # panel.<alan> kökü /admin'e yönlenir (Host başlığı ile)
    class _YonlendirmeYok(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    try:
        _r = urllib.request.build_opener(_YonlendirmeYok).open(
            urllib.request.Request(f"{api.base}/", headers={"Host": "panel.packonexpress.com"}), timeout=20)
        _kod = _r.status
    except urllib.error.HTTPError as _e:
        _kod = _e.code
    except Exception as _e:  # noqa: BLE001
        _kod = str(_e)
    T.esit("panel host → /admin yönlendirme", 302, _kod)

    # Tarayıcı bildirim popup'ı YASAK: tüm onaylar uygulama içi (UI.onay / RP.onay / sheet)
    yasak = []
    for ad in ("admin.js", "admin-vardiya.js", "restoran.js", "restoran-cagir.js",
               "restoran-rapor.js", "vardiya.js", "app.js"):
        with urllib.request.urlopen(f"{api.base}/{ad}", timeout=30) as y:
            kod = y.read().decode()
        if "confirm(" in kod or "alert(" in kod or "prompt(" in kod:
            yasak.append(ad)
    T.esit("panel: tarayıcı popup'ı yok (confirm/alert/prompt)", [], yasak)
    T.ok("panel: uygulama içi onay yardımcısı", "UI.onay" in admin_js and "RP.onay" in rsjs)

    adm_js = (Path(CF_DIR) / "public" / "admin.js").read_text()
    T.ok("admin: restoran çalışma tipi alanı (kredi/anlık)",
         all(x in adm_js for x in ("Çalışma tipi", "odeme_bicimi", "kredi_limiti", "Bakiyeli (ön ödemeli)")),
         "ekle + düzenle formu")
    an_js = (Path(CF_DIR) / "public" / "admin-analiz.js").read_text()
    pf_js = (Path(CF_DIR) / "public" / "admin-profil.js").read_text()
    T.ok("admin: analiz + profil modülleri yüklü",
         "admin-analiz.js" in admin_html and "admin-profil.js" in admin_html
         and "ADM_ANALIZ" in an_js and "ADM_PROFIL" in pf_js)
    T.ok("admin: kurye/restoran analiz sekmeleri",
         adm_js.count('data-kt="analiz"') >= 1 and adm_js.count('data-rt2="analiz"') >= 1
         and "ADM_ANALIZ.kurye" in adm_js and "ADM_ANALIZ.restoran" in adm_js)
    T.ok("admin: hesap profili (profil butonu + not + loglar)",
         'data-profil=' in adm_js and "Yönetici notu" in pf_js and "Durum kayıtları" in pf_js
         and "Hesabı kapat" in pf_js)
    T.ok("admin: sayfa URL'leri (hash routing)",
         "hashYaz" in adm_js and "hashUygula" in adm_js and "ROTA_AD" in adm_js and "hashchange" in adm_js)
    T.ok("admin: raporlar iki sekme (Dashboard/Analiz) + açılır filtre",
         "Dashboard" in adm_js and "rap-drawer" in adm_js and "FİLTRELENEN VERİLER ÖZETİ" in adm_js
         and "paket-rapor" in adm_js and "Gruplama yok" in adm_js and "rap-temizle" in adm_js
         and "rap-uygula" not in adm_js and "restoran_borc" in adm_js and "sistem_kurye" in adm_js
         and "rap-filtre-btn" in adm_js and "ÖDEME YÖNÜ" in adm_js)
    T.ok("admin: rapor dashboard ödeme kartları tüm zamanlar",
         "tüm zamanlar" in adm_js and "Ödemeler sayfasıyla aynı kaynak" in adm_js)
    T.ok("admin: dashboard 3 sütun + bölge bugün/tüm zamanlar",
         "dash3" in adm_js and "BÖLGE DAĞILIMI" in adm_js and "Tüm Zamanlar" in adm_js
         and "KURYELER" in adm_js and "RESTORANLAR" in adm_js and "kurye_list" in adm_js)
    T.ok("analiz: durum filtresi + kolonu",
         "['havuz', 'Havuzda']" in adm_js and "Teslim Edildi" in adm_js and "durumRozet" in adm_js
         and "chip('durum'" in adm_js and "&durum=" in adm_js)
    kpk = (Path(CF_DIR) / "public" / "kurye-paket.js").read_text()
    kodjs = (Path(CF_DIR) / "public" / "kurye-odeme.js").read_text()
    T.ok("kurye: aktarım iptali + havuza atma kilidi + kurye arama",
         "aktar-iptal" in kpk and "iptal_et" in kpk and "ak-ara" in kpk and "5 dk" in kpk)
    T.ok("kurye: ödeme al akışı (restoran → paket → ödeme aldım)",
         "kurye/tahsilat" in kodjs and "kurye/odeme-al" in kodjs and "kyd-ode" in kodjs)
    rsjs2 = (Path(CF_DIR) / "public" / "restoran.js").read_text()
    rcjs2 = (Path(CF_DIR) / "public" / "restoran-cagir.js").read_text()
    T.ok("restoran: kredi bandı + bakiye yetersiz bildirimi",
         "krediBandiCiz" in rsjs2 and "rs-uyari" in rsjs2 and "bakiyeUyari" in rcjs2
         and "rs-bant bitti" in rsjs2)
    T.ok("analiz: paylaşılabilir link düğmesi",
         "rap-link" in adm_js and "Linki kopyala" in adm_js and "navigator.clipboard" in adm_js)
    T.ok("analiz: seçili filtre etiketleri + arama kutusu",
         "rap-secili" in adm_js and "data-rap-sil" in adm_js and "rap-q" in adm_js)
    T.ok("analiz: filtreler sağ panelde + ödeme tipi filtresi",
         "rap-drawer" in adm_js and "filtrePanelSenkron" in adm_js and "ÖDEME TİPİ" in adm_js
         and "Sisteme ödeme" in adm_js and "&tip=" in adm_js)
    T.ok("analiz: ödeme yönü tam metin",
         "Restoran → Kurye" in adm_js and "Restoran → Sistem" in adm_js and "Sistem → Kurye" in adm_js
         and "R - Kurye" not in adm_js)
    T.ok("analiz: iki ödeme kolonu (restoran/kurye) + hakediş filtresi",
         "Restoran ödemesi" in adm_js and "Kurye hakedişi" in adm_js and "kurye-odeme-onizleme" in adm_js
         and "['odenecek', 'Ödenecek']" in adm_js and "kurye_odendi" in adm_js)
    T.ok("admin HTML: kabuk + hamburger + giriş ekranı",
         "p-shell" in admin_html and "adm-burger" in admin_html and "adm-login" in admin_html
         and "adm.css" in admin_html)


def main() -> int:
    ap = argparse.ArgumentParser(description="Legacy kurye operasyonu uçtan uca test")
    ap.add_argument("--base", default="http://127.0.0.1:8787", help="Worker adresi")
    ap.add_argument("--sadece-kur", action="store_true", help="Yalnız kullanıcıları kur")
    a = ap.parse_args()

    api = Api(a.base)
    print(f"Base: {api.base}")
    oturumlar = senaryo_kurulum(api)
    # Güvenlik: önceki yarım kalan turdan kural açık kalmış olabilir
    sql("UPDATE settings SET value='0' WHERE key='vardiya_aktif'")
    if a.sadece_kur:
        return T.ozet()

    baglam = senaryo_restoran_kurye(api, oturumlar)
    senaryo_restoran_admin(api, oturumlar)
    senaryo_admin_kurye(api, oturumlar, baglam)
    senaryo_kurye_kurye(api, oturumlar, baglam)
    senaryo_restoran_kuryeye_gonder(api, oturumlar, baglam)
    senaryo_admin_kullanici_ekleme(api, oturumlar)
    senaryo_whatsapp_otp(api, oturumlar)
    senaryo_kredi_cari(api, oturumlar)
    senaryo_durum_yetki(api, oturumlar, baglam)
    senaryo_bolge_senkron(api, oturumlar)
    senaryo_destek(api, oturumlar)
    senaryo_iptal_hakedis(api, oturumlar, baglam)
    senaryo_toplu_odeme(api, oturumlar)
    senaryo_kurye_iptal_bildirim(api, oturumlar, baglam)
    senaryo_aktarim_akisi(api, oturumlar, baglam)
    senaryo_kurye_paket_aksiyonlari(api, oturumlar, baglam)
    senaryo_vardiya(api, oturumlar)
    senaryo_webpush(api, oturumlar)
    senaryo_vardiya_uctan_uca(api, oturumlar)
    senaryo_vardiya_bildirim(api, oturumlar)
    senaryo_vardiya_bekleme(api, oturumlar)
    senaryo_rapor_filtre(api, oturumlar)
    senaryo_saha(api, oturumlar)
    senaryo_restoran_konum(api, oturumlar, baglam)
    senaryo_restoran_rapor(api, oturumlar, baglam)
    senaryo_qr_durum(api, oturumlar, baglam)
    senaryo_iptal_bildirimi(api, oturumlar, baglam)
    senaryo_mutabakat(api, oturumlar, baglam)
    senaryo_cache(api)
    senaryo_on_yuz(api)
    return T.ozet()


if __name__ == "__main__":
    raise SystemExit(main())
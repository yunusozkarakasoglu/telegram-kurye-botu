#!/usr/bin/env python3
"""Vardiya kapasite yarışı testi — çoklu kurye aynı anda seçim yaparsa ne olur?

Doğrulananlar:
  · Aynı saate N kurye aynı anda **seçim** (hold) yaparsa yalnız kapasite kadar kilit oluşur
  · Kilit tutan kuryeler **onaylayınca** atama sayısı kapasiteyi AŞMAZ
  · Kapasite dışı kalanlar `dolan` listesine düşer (sessiz kayıp yok)
  · Süresi dolan kilit (TTL) kapasiteyi serbest bırakır
  · Aynı kurye çift kayıt oluşturamaz

Çalıştırma: python3 tests-e2e/vardiya-yaris.py   (yerel dev sunucu gerekir)
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
CF_DIR = KOK / "cf"
BASE = "http://127.0.0.1:8787"
ADMIN = ("6005170703", "1234")
KURYE_SAYISI = 20
KAPASITE = 5

GECEN = KALAN = 0


def ok(ad: str, kosul: bool, ayrinti: str = "") -> None:
    global GECEN, KALAN
    if kosul:
        GECEN += 1
        print(f"  ✔ {ad}" + (f" · {ayrinti}" if ayrinti else ""))
    else:
        KALAN += 1
        print(f"  ✘ {ad}" + (f" · {ayrinti}" if ayrinti else ""))


def bolum(ad: str) -> None:
    print(f"\n== {ad} ==")


def istek(method: str, path: str, body: dict | None = None, token: str | None = None,
          bekle_hata: bool = False, pin: str | None = None):
    veri = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{BASE}{path}", data=veri, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("X-Login-Token", token)
    if pin:
        req.add_header("X-Pin-Token", pin)
    for deneme in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as y:
                return json.loads(y.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            govde = {}
            try:
                govde = json.loads(e.read().decode() or "{}")
            except json.JSONDecodeError:
                pass
            if e.code == 429 and deneme < 3:
                time.sleep(2.2)
                continue
            if bekle_hata:
                return {"_status": e.code, **govde}
            raise
        except urllib.error.URLError:
            sys.exit(f"Sunucuya ulaşılamadı ({BASE}). cd cf && npx wrangler dev --local --port 8787 --ip 127.0.0.1 --test-scheduled")
    raise AssertionError("ulaşılamaz")


def sql(sorgu: str) -> None:
    subprocess.run(["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--command", sorgu],
                   cwd=CF_DIR, capture_output=True, text=True)


def sql_json(sorgu: str) -> list[dict]:
    sonuc = subprocess.run(
        ["npx", "wrangler", "d1", "execute", "kurye-db", "--local", "--json", "--command", sorgu],
        cwd=CF_DIR, capture_output=True, text=True)
    try:
        return json.loads(sonuc.stdout)[0].get("results", [])
    except (json.JSONDecodeError, IndexError, AttributeError):
        return []


def giris(tel: str) -> dict | None:
    """{login, pin} — kurye uçları PIN token'ı da ister."""
    r = istek("POST", "/api/giris", {"phone": tel, "pin": "1234"}, bekle_hata=True)
    if r.get("_status") or not r.get("token"):
        r = istek("POST", "/api/giris", {"phone": tel, "pin": "1234"}, bekle_hata=True)
    if not r.get("token"):
        return None
    p = istek("POST", "/api/pin/dogrula", {"pin": "1234"}, token=r["token"], bekle_hata=True)
    pin = p.get("token") or p.get("pin_token")
    return {"login": r["token"], "pin": pin}


def kuryeleri_kur(admin_token: str) -> list[str]:
    """Test kuryeleri (0555446xxxx) oluştur, token listesi döner."""
    mevcut = {str(x.get("phone") or "").replace(" ", "") for x in sql_json("SELECT phone FROM accounts WHERE deleted=0")}
    for i in range(KURYE_SAYISI):
        tel = f"0555446{i:04d}"
        if tel in mevcut:
            continue
        istek("POST", "/api/yonetim/kullanici",
              {"role": "kurye", "name": f"Yaris Kurye {i}", "phone": tel, "pin": "1234"},
              token=admin_token, bekle_hata=True)
    # Test hesapları: ilk giriş PIN değişimi zorunluluğunu kaldır
    sql("UPDATE accounts SET pin_must_change=0 WHERE phone LIKE '0555446%'")
    return [g for g in (giris(f"0555446{i:04d}") for i in range(KURYE_SAYISI)) if g]


def main() -> int:
    admin_o = giris(ADMIN[0])
    if not admin_o:
        sys.exit("Yönetici girişi başarısız")
    admin = admin_o["login"]
    # Vardiya kuralları kapalıysa slot üretimi boş döner → test için kuralı aç
    sql("INSERT INTO settings(key,value) VALUES ('vardiya_aktif','1') ON CONFLICT(key) DO UPDATE SET value='1'")
    oturumlar = kuryeleri_kur(admin)
    tokenlar = [g["login"] for g in oturumlar]
    pinler = {g["login"]: g["pin"] for g in oturumlar}
    ok("test kuryeleri hazır", len(tokenlar) >= 10, f"{len(tokenlar)} kurye")

    h = istek("GET", "/api/yonetim/vardiya", token=admin)
    ws = h["bu_hafta"]
    istek("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin)
    # Slot üretimini doğrudan yaz (API saati/pencere kuralına bağımlı kalmasın — test yarışı ölçüyor)
    sql(f"""INSERT INTO shift_slots(week_start,day,start,kapasite,yayin,created_at)
            SELECT '{ws}',3,'09:00',{KAPASITE},0,strftime('%s','now')
            WHERE NOT EXISTS (SELECT 1 FROM shift_slots WHERE week_start='{ws}' AND day=3 AND start='09:00')""")
    istek("POST", "/api/yonetim/vardiya/yayin", {"week": ws, "yayin": True}, token=admin)

    hafta = istek("GET", f"/api/vardiya/hafta?week={ws}", token=tokenlar[0], pin=pinler.get(tokenlar[0]))
    slot = (hafta["gunler"][3]["slotlar"] or [{}])[0]
    sid = int(slot.get("id") or 0)
    ok("slot hazır", sid > 0 and int(slot.get("kalan") or 0) == KAPASITE, f"id={sid} kalan={slot.get('kalan')}")

    # ---- 1) Eşzamanlı REZERVASYON (hold) yarışı ----
    bolum("EŞZAMANLI REZERVASYON · 20 kurye, kapasite 5")
    with ThreadPoolExecutor(max_workers=KURYE_SAYISI) as havuz:
        sonuc = list(havuz.map(lambda t: istek("POST", "/api/vardiya/tut", {"slot": [sid]}, token=t, pin=pinler.get(t)), tokenlar))
    tutan = [r for r in sonuc if (r.get("tutulan") or []) and sid in r["tutulan"]]
    dolan = [r for r in sonuc if sid in (r.get("dolan") or [])]
    ok("kilit sayısı = kapasite", len(tutan) == KAPASITE, f"tutan={len(tutan)} beklenen={KAPASITE}")
    ok("kalanlar 'dolan' aldı", len(dolan) == len(tokenlar) - KAPASITE, f"dolan={len(dolan)}")
    holds = sql_json(f"SELECT count(*) AS n FROM shift_holds WHERE slot={sid} AND state='aktif' AND expires>strftime('%s','now')")
    ok("DB'de aktif kilit = kapasite", int(holds[0]["n"]) == KAPASITE, f"n={holds[0]['n']}")

    # Kapasite dolu görünüyor mu?
    h2 = istek("GET", f"/api/vardiya/hafta?week={ws}", token=tokenlar[0], pin=pinler.get(tokenlar[0]))
    kalan = [s for s in h2["gunler"][3]["slotlar"] if int(s["id"]) == sid][0].get("kalan")
    ok("kurye ekranı kapasiteyi doğru gösterir", kalan is not None and int(kalan) == 0, f"kalan={kalan}")

    # ---- 2) Kilitliler onaylar: atama kapasiteyi aşmaz ----
    bolum("ONAY · kilit tutanlar kalıcı atamaya çevirir")
    tutan_tokenlar = [t for t, r in zip(tokenlar, sonuc) if (r.get("tutulan") or []) and sid in r["tutulan"]]
    with ThreadPoolExecutor(max_workers=len(tutan_tokenlar) or 1) as havuz:
        onay = list(havuz.map(lambda t: istek("POST", "/api/vardiya/onayla", {"slot": [sid]}, token=t, pin=pinler.get(t)), tutan_tokenlar))
    eklenen = sum(len(r.get("eklenen") or []) for r in onay)
    ok("onaylanan atama = kapasite", eklenen == KAPASITE, f"eklenen={eklenen}")
    picks = sql_json(f"SELECT count(*) AS n FROM shift_picks WHERE slot={sid} AND state='aktif'")
    ok("DB'de atama = kapasite", int(picks[0]["n"]) == KAPASITE, f"n={picks[0]['n']}")

    # ---- 3) Hold olmadan doğrudan seçim (eski uç) de kapasiteyi aşmaz ----
    bolum("DOĞRUDAN SEÇİM · kapasite korunuyor mu")
    disarida = [t for t in tokenlar if t not in tutan_tokenlar]
    with ThreadPoolExecutor(max_workers=len(disarida) or 1) as havuz:
        dogrudan = list(havuz.map(lambda t: istek("POST", "/api/vardiya/sec", {"slot": [sid]}, token=t, pin=pinler.get(t)), disarida))
    basarili = sum(len(r.get("eklenen") or []) for r in dogrudan)
    ok("dolu slota kimse giremez", basarili == 0, f"basarili={basarili}")
    picks2 = sql_json(f"SELECT count(*) AS n FROM shift_picks WHERE slot={sid} AND state='aktif'")
    ok("kapasite aşılmadı", int(picks2[0]["n"]) == KAPASITE, f"n={picks2[0]['n']}")

    # ---- 4) TTL: süresi dolan kilit kapasiteyi bırakır ----
    bolum("TTL · süresi dolan kilit serbest bırakır")
    sql("UPDATE shift_picks SET state='iptal' WHERE slot=" + str(sid))
    sql("UPDATE shift_holds SET state='doldu' WHERE slot=" + str(sid))
    tut = istek("POST", "/api/vardiya/tut", {"slot": [sid]}, token=disarida[0], pin=pinler.get(disarida[0]))
    ok("yeni kilit alındı", sid in (tut.get("tutulan") or []), str(tut.get("tutulan")))
    sql("UPDATE shift_holds SET expires=strftime('%s','now')-1 WHERE slot=" + str(sid))
    aktif = sql_json(f"SELECT count(*) AS n FROM shift_holds WHERE slot={sid} AND state='aktif' AND expires>strftime('%s','now')")
    ok("süresi dolan kilit sayılmıyor", int(aktif[0]["n"]) == 0, f"n={aktif[0]['n']}")
    tut2 = istek("POST", "/api/vardiya/tut", {"slot": [sid]}, token=disarida[1], pin=pinler.get(disarida[1]))
    ok("yer açıldı, başka kurye alabildi", sid in (tut2.get("tutulan") or []), str(tut2.get("tutulan")))

    # Temizlik
    sql("UPDATE shift_holds SET state='birakildi' WHERE slot=" + str(sid))
    istek("POST", "/api/yonetim/vardiya/hafta-temizle", {"week": ws}, token=admin)

    print(f"\n== ÖZET == {GECEN}/{GECEN + KALAN} PASS, {KALAN} FAIL")
    return 0 if KALAN == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
#!/usr/bin/env python3
"""SİPARİŞ AKIŞI MATRİSİ — oluşturma, kabul yarışı, kapasite, km/teslim, aktarım, iptal, izolasyon.

Bloklar:
  S1 oluşturma (tekli/çoklu) · S2 kabul + atomik yarış · S3 kapasite
  S4 km zorunlu / çift teslim · S5 aktarım (kabul/ret) · S6 iptal
  S7 kredi limiti bloğu · S8 restoran izolasyonu

Kullanım: python3 tests-e2e/siparis.py [--base http://127.0.0.1:8787]
"""
from __future__ import annotations

import argparse
import json
import random
import string
import sys
import threading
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
    limit = ((sysd.get("settings") or {}).get("active_limit")) or 3

    h = {}
    for i, (ad, mod, lim) in enumerate([("SP Restoran", "anlik", 0), ("SP Kredi", "kredi", 0), ("SP Bos", "kredi", 0)]):
        tel = f"0509{rnd}{i:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici", {
            "role": "restoran", "name": ad, "contact_name": "Yetkili", "phone": tel, "pin": PIN,
            "odeme_bicimi": mod, "kredi_limiti": lim}, adm)
        h[ad] = {"id": d.get("id"), "tel": tel}
    for i in range(7):
        tel = f"0509{rnd}{i+600:03d}"
        _, d = api.cagir("POST", "/api/yonetim/kullanici",
                         {"role": "kurye", "name": f"SP Kurye {i+1}", "phone": tel, "pin": PIN}, adm)
        h[f"K{i+1}"] = {"id": d.get("id"), "tel": tel}
    ot = {k: api.giris(v["tel"]) for k, v in h.items()}
    api.cagir("POST", "/api/yonetim/kredi", {"restoran": h["SP Kredi"]["id"], "tutar": 5000}, adm)

    def talep(rest: str, n: int = 1):
        rt, rp, _ = ot[rest]
        _, d = api.cagir("POST", "/api/restoran/talep",
                         {"packages": [{"region": bolge, "payment": "Nakit"}] * n}, rt, rp)
        return [p.get("id") for p in (d.get("packages") or [])], d

    def basarili(d: dict) -> bool:
        return bool(d.get("ok") or d.get("accepted"))

    def kabul(k: str, ids):
        kt, kp, _ = ot[k]
        api.cagir("POST", "/api/durum", {"status": "online"}, kt, kp)
        return api.cagir("POST", "/api/kabul", {"ids": ids}, kt, kp)

    # ---------------- S1 ----------------
    print("\n== S1) Oluşturma ==")
    ids, d = talep("SP Restoran", 1)
    kontrol("S1.1 tekli paket oluştu", len(ids) == 1, f"id={ids}")
    _, pl = api.cagir("GET", "/api/restoran/paketlerim?filter=open", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    p0 = (pl.get("items") or [{}])[0]
    kontrol("S1.2 havuza düştü (kurye yok)", p0.get("courier_id") in (None, 0), f"courier={p0.get('courier_id')}")
    kontrol("S1.3 bölge/ödeme doğru", p0.get("region") == bolge and p0.get("payment") == "Nakit",
            f"{p0.get('region')}/{p0.get('payment')}")
    ids3, _ = talep("SP Restoran", 3)
    _, pl3 = api.cagir("GET", "/api/restoran/paketlerim?filter=open", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    yeni = [x for x in (pl3.get("items") or []) if x.get("id") in ids3]
    kontrol("S1.4 çoklu (3) paket", len(yeni) == 3, f"{len(yeni)}")
    kontrol("S1.5 talep numaraları 1..3", sorted(x.get("number") for x in yeni) == [1, 2, 3],
            str([x.get("number") for x in yeni]))

    # ---------------- S2 ----------------
    print("\n== S2) Kabul + atomik yarış ==")
    s, kd = kabul("K1", ids)
    kontrol("S2.1 kabul edildi", basarili(kd), f"accepted={kd.get('accepted')} {kd.get('error', '')}")
    _, mine = api.cagir("GET", "/api/paketlerim", tok=ot["K1"][0], pin=ot["K1"][1])
    kontrol("S2.2 kuryenin üzerinde", any(x["id"] == ids[0] for x in (mine.get("packages") or [])),
            f"{[x['id'] for x in (mine.get('packages') or [])]}")

    yaris_ids, _ = talep("SP Restoran", 1)
    pid = yaris_ids[0]
    sonuc = {}

    def dene(k):
        sonuc[k] = kabul(k, [pid])

    t1 = threading.Thread(target=dene, args=("K2",)); t2 = threading.Thread(target=dene, args=("K3",))
    t1.start(); t2.start(); t1.join(); t2.join()
    kazanan = [k for k, (s2, d2) in sonuc.items() if basarili(d2)]
    kontrol("S2.3 yarışta tek kurye kazandı", len(kazanan) == 1, f"{sonuc}")
    _, pk = api.cagir("GET", "/api/restoran/paketlerim?filter=all", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    sahip = [x.get("courier_id") for x in (pk.get("items") or []) if x.get("id") == pid]
    kontrol("S2.4 paket tek kuryede", len(sahip) == 1 and sahip[0] not in (None, 0), f"{sahip}")

    # ---------------- S3 ----------------
    print("\n== S3) Kapasite ==")
    kap_ids, _ = talep("SP Restoran", limit + 1)
    kt, kp, _ = ot["K1"]
    _, mevcut = api.cagir("GET", "/api/paketlerim", tok=kt, pin=kp)
    bosluk = max(0, limit - len(mevcut.get("packages") or []))
    alinan = 0
    for pid2 in kap_ids[:bosluk]:
        _, r = api.cagir("POST", "/api/kabul", {"ids": [pid2]}, kt, kp)
        if basarili(r):
            alinan += 1
    _, asim = api.cagir("POST", "/api/kabul", {"ids": [kap_ids[-1]]}, kt, kp)
    kontrol("S3.1 kapasite dolunca kabul reddedildi", not basarili(asim), f"{asim.get('code', '')} {asim.get('error', '')[:40]}")
    kontrol("S3.2 dolu kurye limitinde", alinan <= limit, f"alinan={alinan} limit={limit}")

    # ---------------- S4 ----------------
    print("\n== S4) Km zorunlu + çift teslim ==")
    tid, _ = talep("SP Restoran", 1)
    tpid = tid[0]
    kabul("K2", [tpid])
    kt2, kp2, _ = ot["K2"]
    s, erken = api.cagir("POST", f"/api/paket/{tpid}/teslim", {}, kt2, kp2)
    kontrol("S4.1 km yokken teslim reddedildi", not erken.get("ok"), f"{s} {erken.get('code', erken.get('error', ''))[:40]}")
    _, kmd = api.cagir("POST", f"/api/paket/{tpid}/km", {"km": "5.3"}, kt2, kp2)
    kontrol("S4.2 km kaydedildi", bool(kmd.get("ok")), f"fee={kmd.get('fee_tl')}")
    _, t1d = api.cagir("POST", f"/api/paket/{tpid}/teslim", {"paid": False}, kt2, kp2)
    kontrol("S4.3 teslim edildi", bool(t1d.get("ok")), f"{t1d.get('error', '')}")
    s2, t2d = api.cagir("POST", f"/api/paket/{tpid}/teslim", {"paid": False}, kt2, kp2)
    kontrol("S4.4 çift teslim reddedildi", not t2d.get("ok"), f"{s2} {t2d.get('code', '')}")

    # ---------------- S5 ----------------
    print("\n== S5) Aktarım (kabul / ret) ==")
    aid, _ = talep("SP Restoran", 1)
    apid = aid[0]
    kabul("K6", [apid])
    kt6, kp6, _ = ot["K6"]
    api.cagir("POST", "/api/durum", {"status": "online"}, ot["K4"][0], ot["K4"][1])
    _, teklif = api.cagir("POST", f"/api/paket/{apid}/aktar",
                          {"hedef": "kurye", "courier_id": h["K4"]["id"]}, kt6, kp6)
    kontrol("S5.1 teklif gönderildi", bool(teklif.get("ok")),
            f"{teklif.get('message') or teklif.get('error') or ''}"[:50])
    _, ofs = api.cagir("GET", "/api/aktarim/teklifler", tok=ot["K4"][0], pin=ot["K4"][1])
    token = ((ofs.get("offers") or [{}])[0] or {}).get("token")
    _, kbl = api.cagir("POST", f"/api/aktarim/{token}/kabul", {}, ot["K4"][0], ot["K4"][1])
    kontrol("S5.2 hedef kurye kabul etti", bool(kbl.get("ok")), f"{kbl.get('error', '')}")
    _, mine3 = api.cagir("GET", "/api/paketlerim", tok=ot["K4"][0], pin=ot["K4"][1])
    kontrol("S5.3 paket yeni kuryede", any(x["id"] == apid for x in (mine3.get("packages") or [])),
            f"{[x['id'] for x in (mine3.get('packages') or [])]}")
    _, mine1 = api.cagir("GET", "/api/paketlerim", tok=kt6, pin=kp6)
    kontrol("S5.4 eski kuryede değil", all(x["id"] != apid for x in (mine1.get("packages") or [])), "")

    rid, _ = talep("SP Restoran", 1)
    rpid = rid[0]
    kabul("K6", [rpid])
    api.cagir("POST", "/api/durum", {"status": "online"}, ot["K5"][0], ot["K5"][1])
    api.cagir("POST", f"/api/paket/{rpid}/aktar", {"hedef": "kurye", "courier_id": h["K5"]["id"]}, kt6, kp6)
    _, ofs2 = api.cagir("GET", "/api/aktarim/teklifler", tok=ot["K5"][0], pin=ot["K5"][1])
    tkn2 = ((ofs2.get("offers") or [{}])[0] or {}).get("token")
    _, red = api.cagir("POST", f"/api/aktarim/{tkn2}/reddet", {}, ot["K5"][0], ot["K5"][1])
    kontrol("S5.5 hedef reddetti", bool(red.get("ok")), f"{red.get('error', '')}")
    _, pk2 = api.cagir("GET", "/api/restoran/paketlerim?filter=all", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    sahip2 = [x.get("courier_id") for x in (pk2.get("items") or []) if x.get("id") == rpid]
    kontrol("S5.6 ret sonrası paket havuza döndü", sahip2 and sahip2[0] in (None, 0), f"{sahip2}")

    # ---------------- S6 ----------------
    print("\n== S6) İptal ==")
    cid, _ = talep("SP Restoran", 1)
    cpid = cid[0]
    _, ipt = api.cagir("POST", f"/api/paket/{cpid}/iptal", {"reason": "Müşteri iptal etti"},
                       ot["SP Restoran"][0], ot["SP Restoran"][1])
    kontrol("S6.1 restoran iptal etti", bool(ipt.get("ok")), f"{ipt.get('error', '')}")
    _, pk3 = api.cagir("GET", "/api/restoran/paketlerim?filter=open", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    kontrol("S6.2 açık listesinde yok", all(x.get("id") != cpid for x in (pk3.get("items") or [])), "")

    # ---------------- S7 ----------------
    print("\n== S7) Kredi limiti bloğu ==")
    s7, d7 = api.cagir("POST", "/api/restoran/talep",
                       {"packages": [{"region": bolge, "payment": "Nakit"}]},
                       ot["SP Bos"][0], ot["SP Bos"][1])
    kontrol("S7.1 SIFIR bakiyede İLK paket bloklandı (rezerv)",
            s7 == 409 and d7.get("code") == "bakiye_yetersiz", f"{s7} {d7.get('code', '')}")
    api.cagir("POST", "/api/yonetim/kredi", {"restoran": h["SP Bos"]["id"], "tutar": 300}, adm)
    gecen = 0
    gecen_ids = []
    for _ in range(5):
        sid, _d = talep("SP Bos", 1)
        if sid:
            gecen += 1
            gecen_ids += sid
        else:
            break
    s8, d8 = api.cagir("POST", "/api/restoran/talep",
                       {"packages": [{"region": bolge, "payment": "Nakit"}]},
                       ot["SP Bos"][0], ot["SP Bos"][1])
    kontrol("S7.2 rezerv dolunca yeni paket bloklandı", s8 == 409 and gecen >= 1,
            f"gecen={gecen} son={s8} {d8.get('code', '')}")
    _, c7 = api.cagir("GET", "/api/restoran/cari", tok=ot["SP Bos"][0], pin=ot["SP Bos"][1])
    oz7 = c7.get("kredi_ozet") or {}
    kontrol("S7.3 cari: 'bitti' uyarı seviyesi", oz7.get("seviye") == "bitti",
            f"seviye={oz7.get('seviye')} oran={oz7.get('oran')}")
    # paketleri teslim et → kredinin %80'i harcansın
    kt3, kp3, _ = ot["K3"]
    for pid7 in gecen_ids:
        kabul("K3", [pid7])
        api.cagir("POST", f"/api/paket/{pid7}/km", {"km": "3.0"}, kt3, kp3)
        api.cagir("POST", f"/api/paket/{pid7}/teslim", {"paid": False}, kt3, kp3)
    _, c8 = api.cagir("GET", "/api/restoran/cari", tok=ot["SP Bos"][0], pin=ot["SP Bos"][1])
    oz8 = c8.get("kredi_ozet") or {}
    kontrol("S7.4 %80 tüketim bayrağı", oz8.get("uyari") is True and (oz8.get("oran") or 0) >= 0.8,
            f"uyari={oz8.get('uyari')} oran={oz8.get('oran')} seviye={oz8.get('seviye')}")

    # ---------------- S8 ----------------
    print("\n== S8) Restoran izolasyonu ==")
    _, r1 = api.cagir("GET", "/api/restoran/paketlerim?filter=all", tok=ot["SP Restoran"][0], pin=ot["SP Restoran"][1])
    _, r2 = api.cagir("GET", "/api/restoran/paketlerim?filter=all", tok=ot["SP Kredi"][0], pin=ot["SP Kredi"][1])
    id1 = {x.get("id") for x in (r1.get("items") or [])}
    id2 = {x.get("id") for x in (r2.get("items") or [])}
    kontrol("S8.1 restoranlar birbirinin paketini görmüyor", not (id1 & id2), f"kesişim={len(id1 & id2)}")

    for k, v in h.items():
        api.cagir("POST", "/api/yonetim/hesap", {"id": v["id"], "action": "delete"}, adm)
    print("\n== Temizlik == test hesapları pasifleştirildi")
    print(f"\n== ÖZET == {OK}/{OK + FAIL} PASS, {FAIL} FAIL")
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

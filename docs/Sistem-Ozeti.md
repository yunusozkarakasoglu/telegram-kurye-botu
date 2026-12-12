# Sistem Özeti — PackOn Express (tek kaynak)

> **Bu dosya sistemin tek sayfalık haritasıdır**: roller, modüller, sayfalar/ekranlar, para denklemleri,
> veri modeli, API uçları. Bir bilgi burada yaşar; `index.md` / `Mimari.md` / `Project_info.md`
> yalnız tek satır referans verir. Güncel canlı sürüm bilgisi `index.md`'dedir.

**Yığın:** Cloudflare Workers + D1 (SQLite) · saf HTML/CSS/JS (build adımı yok) · Capacitor APK · FCM + Web Push
**Canlı:** `panel.packonexpress.com` (yönetici `/admin`, kurye `/kurye`, restoran `/restoran`, indirme `/indir`)
**Kod:** `cf/src/` (backend), `cf/public/` (arayüz), `mobile/` (APK kabuğu), `tools/` (yayın/bakım), `tests-e2e/` (test matrisi)

---

## 1) Roller ve giriş akışı

```
/giris → telefon + şifre → rol otomatik → /kurye · /restoran · /admin
         (tek uygulama, tek kapı; hiçbir panelde rol-özel login yok)
```

- Rol **hesaba** bağlıdır, cihaza değil. Cihaz yalnız görünüm (responsive) ve bildirim kanalını değiştirir
  (APK → FCM, PWA → Web Push).
- Oturum: access 15 dk · refresh 7 gün (rotation, `HttpOnly` çerez). Hatalı şifre: 3 deneme → 1 dk kilit.
- Şifremi unuttum: WhatsApp Cloud API (birincil) → Netgsm OTP SMS (yedek).

---

## 2) Modüller (backend `cf/src/`)

| Dosya | Sorumluluk |
| --- | --- |
| `index.ts` | Router, statik servis, güvenlik başlıkları, asset sürümü |
| `api.ts` | Restoran/kurye uçları: talep, kabul, km, teslim, durum, tahsilat, ödeme-al |
| `apiadmin.ts` | Yönetim uçları: kullanıcılar, rapor, paket-rapor, analiz, kredi, ödemeler |
| `apiadmin-iptal.ts` | İptal akışı + hakediş yazımı |
| `adminops.ts` | Tarife/bölge/ayar yönetimi, toplu işlemler |
| `assign.ts` | Atomik kabul (yarış koruması), kapasite, aktarım, rezervasyon |
| `cari.ts` | Kredi defteri: bakiye, hakediş durumu, izin, ödeme, FIFO eşleşmesi |
| `analiz.ts` | Kurye/restoran analizi, dönem çözümleme |
| `hesaplog.ts` | Hesap değişiklik günlüğü (`hesap_log`) |
| `ops.ts` | `feeFor`, `parseKm`, teslim/iptal, hakediş kuralları |
| `forms.ts` | Paket oluşturma (ödeme modu snapshot'ı dahil) |
| `vardiya.ts` · `vardiyaapi.ts` · `vardiyaatama.ts` · `vardiyabekleme.ts` · `vardiyabildirim.ts` · `vardiyahold.ts` | Vardiya planlama/atama/hold/bildirim |
| `bildirim.ts` | FCM + Web Push gönderimi |
| `oturum.ts` | Token/çerez oturumu |
| `whatsapp.ts` · `sms.ts` | Şifre doğrulama kanalları |
| `pinkasa.ts` | PIN kasası (şifreli saklama) |
| `db.ts` | Şema göçü (`NEW_COLUMNS`), şema önbelleği |
| `core.ts` · `util.ts` · `views.ts` · `constants.ts` · `apidto.ts` · `types.ts` | Çekirdek, yardımcılar, sabitler, DTO |

**Mimari kuralları:** her modül ≤ ~300 satır ve tek sorumluluk; atama/rezervasyon/aktarım/km düzeltme yalnız kısa
`BEGIN IMMEDIATE` işlemi içinde; Telegram/ağ işi işlemin dışında (ayrı gönderim yolu).
Şema değişikliği yalnız `db.ts → NEW_COLUMNS` ile geriye uyumlu göç olarak eklenir; canlı DB silinmez.

---

## 3) Sayfalar ve ekranlar (`cf/public/`)

| Dosya | Ekran |
| --- | --- |
| `giris.html/js` | Tek giriş + “şifremi unuttum” |
| `kurye.html/js` · `kurye-paket.js` · `kurye-odeme.js` · `kurye-profil.js` | Kurye paneli |
| `restoran.html/js` · `restoran-cagir.js` · `restoran-paket.js` · `restoran-rapor.js` · `restoran-menu.js` | Restoran paneli |
| `admin.html/js` · `admin-analiz.js` · `admin-profil.js` · `admin-vardiya.js` | Yönetim paneli |
| `vardiya.html/js/css` | Vardiya planlama tahtası |
| `indir.html` · `gizlilik.html` | APK indirme · gizlilik politikası |
| `native-geri.js` | Android geri tuşu → `history.back()` |

### Kurye ekranları (hash: `#/havuz|paketlerim|gecmis|vardiya|destek|profil`)
- **Havuz** — bölgeye göre gruplu kartlar, tek/çoklu kabul, kapasite göstergesi
- **Paketlerim** — km girişi/düzeltme, teslim, aktarım, iptal
- **Geçmiş** — `📊 Rapor | 💸 Ödemeler` sekmeleri
  - Ödemeler: **SİSTEMDEN ALACAK** (kredi, yönetici öder) + **RESTORANLARDAN ALACAK** (elden);
    restoran aç → paket seç (tek/çoklu) → “✔ Ödeme aldım”
- **Vardiya** — saat seçimi/hold/aktarım · **Destek** — yöneticilere ara · **Profil** — bilgiler, çıkış

### Restoran ekranları (hash: `#/siparis|paketler|rapor|sistem|profil|destek`)
- **Sipariş** — bölge/ödeme/not → **Havuza At** veya **Kuryeye At (QR)**
- **Paketlerim** — mobilde kart, masaüstünde 5 kolon tablo; `⚙ Filtre` paneli
- **Rapor** — paket/ödeme dökümü · **Sistem** — fiyat tablosu, kurallar, kredi durumu
- Üstte **kredi bandı**: `⚠️ %80 tükendi` (× ile kapanır) veya `⛔ Bakiye yetersiz` (kapatılabilir, imza değişince geri gelir)
- Paket gönderimi reddedilirse (`409 bakiye_yetersiz`) **“Tamam”a basmadan kapanmayan** modal

### Yönetim ekranları (hash: `#/...`)
| Ekran | İçerik |
| --- | --- |
| Canlı Saha | 3 kolon + sağ drawer, gerçek zamanlı paket/kurye durumu |
| Kuryeler · Restoranlar | tablo + toplu işlem + CSV, kredi yükle, çalışma tipi/limit |
| Kurye Durumu · Vardiyalar | anlık durum, vardiya tahtası |
| **Raporlar** | `Dashboard` (9 kart, bölge grafiği) + `Analiz` (filtre drawer, 11 kolonlu liste, CSV, **🔗 Linki kopyala**) |
| Ödemeler | admin→kurye toplam-hakediş ödemesi, FIFO önizleme |
| Kredi / Cari | restoran bakiyeleri, hareket defteri |
| Mesaj · Sistem · Bakım/Yedek · Bilgi · Profil | duyuru, ayarlar, yedek, sürüm, hesap |

**Arayüz kuralları:** header + alt menü sabit, yalnız içerik kayar; `confirm/alert/prompt` yasak
(`UI.onay` · `RP.modal` · sheet); derin bağlantı/hash routing + geri tuşu; asset `?v=` mühürlü.

---

## 4) Denklemler (para matematiği)

### 4.1 Paket ücreti — km bandı (sabit ücret)

| Km | Ücret | Km | Ücret |
| --- | --- | --- | --- |
| 0–3 | **120** | >6–7 | **300** |
| >3–4 | **150** | >7–8 | **370** |
| >4–5 | **190** | >8–9 | **450** |
| >5–6 | **240** | >9–10 | **540** |
| | | >10 | **640** + km × **100** |

```
bant  = ilk i, km ≤ TARIFF_BOUNDS[i]        TARIFF_BOUNDS = [3,4,5,6,7,8,9,10]
taban = tarife[bant]
km > 10  →  ücret = 640 + ceil(km − 10) × 100
```
Örnek: 4,5 km → **190 TL** · 12,3 km → 640 + 3×100 = **940 TL**.
Km teslimden önce girilebilir/düzeltilebilir; teslimden sonra kilitli.

### 4.2 İptal hakedişi (`ops.cancelEarning`)

```
alınmadı (picked_up_at boş)   → 0
alındı, süre < 10 dk          → 0
alındı, süre ≥ 10 dk          → tarife[0] (taban)
kurye kendi iptal etti        → tam ücret (courier_fee)
```
Hakediş iptal anındaki moda yazılır: **kredi** → sistem kovası · **anlık** → restoranın borcu / kuryenin alacağı.
Tüm iptaller yöneticiye bildirilir.

### 4.3 Kredi (ön ödemeli) sistemi

```
bakiye         = Σ cari_hareket(taraf=restoran, hesap=X).tutar
rezerv         = Σ açık kredi paketleri (courier_fee ?? taban)
kullanılabilir = bakiye − rezerv
izin           = (kullanılabilir − adet × taban) ≥ kredi_limiti     (limit negatif)
```
- **Her** gönderimde kontrol edilir; “ilk paket geçsin” istisnası yoktur.
- Kredi yükleme `+tutar`, teslim `−fee` olarak yazılır.
- **%80 uyarısı:** `oran = harcanan / yuklenen`; `oran ≥ 0,8` → sarı bant; izin yoksa → kırmızı bant + modal.

### 4.4 İki ödeme kovası (asla karışmaz)

| Kova | Alan | Kaynak |
| --- | --- | --- |
| Restoran → Kurye (elden) | `packages.restoran_odendi` | anlık modda “Ödeme aldım” |
| Sistem → Kurye (kredi) | `packages.kurye_odendi` | FIFO, `cari_hareket` defterinden türetilir |

```
kurye sistem alacak   = Σ kredi hakedişleri − Σ kurye_odeme
kurye restoran alacak = Σ anlık teslim/iptal ücretleri − elden alınanlar
kurye toplam alacak   = sistem + restoran
restoran borcu        = Σ anlık ödenmemiş paket ücretleri
kuryeye ödenecek      = elden bekleyen + sistem kalanı
```
Ödeme yönü filtreleri: `restoran_borc` (R→Kurye) · `restoran_sistem` (R→Sistem) · `sistem_kurye` (S→Kurye).

### 4.5 Operasyon sabitleri

| Kural | Değer |
| --- | --- |
| Aktif paket limiti | **3** / kurye (dolunca aktifler teslim edilene kadar kilit) |
| 10 sn seçim önceliği | ilk kabul eden kazanır (atomik toplu kabul) |
| Aktarım teklifi | **300 sn**; ret/süre/çevrimdışı → havuza |
| Aktarım varken havuza atma | **409** (önce aktarım iptal edilmeli) |
| Hatalı şifre | 3 deneme → 1 dk kilit |
| Durum etiketleri | Havuzda bekliyor → Kabul edildi → Kuryede/Yolda → Teslim edildi |

---

## 5) Veri modeli (D1)

| Tablo | İçerik |
| --- | --- |
| `accounts` | rol, telefon, `pin_enc`, `odeme_bicimi`, `kredi_limiti`, `admin_not`, `pasif_at` |
| `batches` | restoran talebi (paket grubu) |
| `packages` | durum, km, ücret, `restoran_odendi`, `kurye_odendi`, iptal bilgisi, mod snapshot |
| `cari_hareket` | kredi defteri (taraf, tür, tutar, `tekil` — idempotent) |
| `kurye_odeme` | admin→kurye ödemeleri (FIFO eşleşmesi) |
| `hesap_log` | hesap değişiklik günlüğü |
| `transfer_offers` | aktarım teklifleri |
| `vardiya*` | plan, atama, bekleme, hold |
| `settings` | tarife, bölgeler, limitler, `vardiya_aktif` |

---

## 6) API uçları (özet)

| Grup | Uçlar |
| --- | --- |
| Kimlik | `POST /api/giris` · `/api/pin/dogrula` · `/api/pin/degistir` · `/api/sifre/sifirla` |
| Restoran | `POST /api/restoran/talep` · `/api/restoran/atama-ac` · `GET /api/restoran/cari` (+`kredi_ozet`) |
| Kurye | `POST /api/kabul` · `/api/paket/:id/km` · `/teslim` · `/durum` · `/aktar` · `/aktar-iptal` · `GET /api/kurye/tahsilat` · `POST /api/kurye/odeme-al` |
| Yönetim | `GET /api/yonetim/rapor` · `/paket-rapor` · `/analiz` · `/hesap-detay` · `/kurye-odeme-onizleme` · `POST /api/yonetim/kredi` · `/hesap-not` |
| Sistem | `/api/sistem` · bildirim · yedek |

---

## 7) Kalite kapısı

| Test | Sayı |
| --- | --- |
| `tests-e2e/akis.py` | **603/603** |
| `tests-e2e/hakedis.py` | 32/32 |
| `tests-e2e/siparis.py` | 28/28 |
| `tests-e2e/rapor.py` | 25/25 |
| `tests-e2e/kayit.py` | 17/17 |
| `tests-e2e/kredi-coklu.py` | 61/61 |
| `tests-e2e/cron.py` · `vardiya-yaris.py` | 15 · 13 |
| `tools/tutarlilik.py` | TEMİZ |

Yayın: `./tools/yayin.sh --hizli` (kalite → staging smoke → canlı smoke) · geri alma `--geri-al <id>` ·
asset sürümü `python3 tools/surum-kontrol.py --muhurle` (32 dosya, `?v=` zorunlu).

---

## 8) Beklemede (kullanıcı kararı)

- Mağaza başvuruları (Play AAB hazır)
- Meta `packon_giris_sifresi` şablon onayı
- `PACKON` SMS başlığı (originator) başvurusu
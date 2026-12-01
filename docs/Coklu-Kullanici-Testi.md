# Çoklu Kullanıcı / Saha Yük Testi (02.12.2026)

Amaç: **aynı anda 10 restoran + 20 kurye + 1 yönetici** gerçek akışları çalıştırırken sistemin
doğru (çift atama yok, kapasite aşımı yok) ve hızlı kalmasını ölçmek.

> Öncelik: **staging** (gerçek Cloudflare, canlı veri kirlenmez). Yerel yalnız hızlı ön test.
> **Canlıda yük testi yapılmaz** (demo veri ve cron etkilenir).

---

## 1. Ortam

| Ortam | Ne için | Not |
|---|---|---|
| `127.0.0.1:8787` | Hızlı döngü, senaryo geliştirme | Tek workerd; yoğun eşzamanlılıkta `SQLITE_BUSY` görülebilir |
| **staging** (`telegram-kurye-botu-staging…`) | **Asıl yük testi** | cron kapalı → süre dolumu/hafta devri **elle** tetiklenir |
| canlı | Yalnız küçük smoke | Yük testi yok |

Staging şema: `npx wrangler d1 execute kurye-db-staging --remote --file=src/schema.sql`

---

## 2. Test verisi (staging)

| Varlık | Adet | Üretim |
|---|---|---|
| Yönetici | 1 | `6005170703` (fixture) |
| Restoran | **10** | `POST /api/yonetim/kullanici {role:'restoran', name, phone, pin:'1234'}` |
| Kurye | **20** | aynı uç, `role:'kurye'`; `tg_chat_id` test için `id` yapılır |
| Vardiya haftası | 1 | Panelden veya API: gün 1–5, 18:00–23:00, kapasite 2–4 |
| Paket | 10 restoran × 10 = **100** | `POST /api/restoran/siparis` (paket başına km/ücret) |

Hazırlık betiği: test başında hesaplar oluşturulur, PIN'ler `1234`'e sabitlenir,
`UPDATE accounts SET pin_must_change=0` + `tg_chat_id=id`.

---

## 3. Senaryolar

### S1 — Kimlik / giriş (30 eşzamanlı)
- 30 hesap aynı anda `POST /api/giris` + `POST /api/pin/dogrula`
- Beklenen: %100 başarı, ortalama < 400 ms; yanlış PIN → 401, kilit 3 hata → 429

### S2 — Sipariş trafiği (asıl yük)
- 10 restoran paralel: her biri 10 paket oluşturur (**100 paket**)
- 20 kurye paralel: havuzdan `POST /api/kabul` ile **kapmaya çalışır**
- Ölçüm: **çift atama = 0**, kaybolan paket = 0, kabul edilen = havuzdaki, p95 < 700 ms
- Ardından 5 kurye `km` + `teslim`, 3 restoran `toplu ödeme`

### S3 — Vardiya planlama + eşzamanlı seçim
- Yönetici: gün kopyala + hafta kopyala + slot ekle (arka arkaya)
- Aynı anda 20 kurye: boş slot seçimi (`/api/vardiya/sec`) ve dolu saatlerde **bekleme listesi**
- Ölçüm: `dolu ≤ kapasite` (her saat), çift kayıt = 0, bekleme FIFO bozulmuyor

### S4 — Kısa rezervasyon (hold) yarışı
- Kapasite 5 olan saate 20 kurye aynı anda `/api/vardiya/tut`
- Beklenen: **tam 5 kilit**, 15'i `dolan`; onayda atama = 5; TTL dolunca yer açılır
- (Bu senaryo `tests-e2e/vardiya-yaris.py` ile aynı; staging'e uyarlanır)

### S5 — Giriş kontrolü (yumuşak blok)
- `vardiya_aktif=1` → vardiyasız kurye: `POST /api/durum online` **409**, `POST /api/kabul` **409**
- Vardiyalı kurye: **200**; vardiya bitişinden 30 dk sonra **toparlanma** (yeni paket yok)
- Test sonunda **`vardiya_aktif=0`** (canlı/app default)

### S6 — Bekleme + bildirim
- Dolu saate 5 kurye sıraya girer → biri bırakır → `bekleme-dagit` → **1 bildirim** (FIFO), kalan 4 bekler
- 30 dk sonra süre dolumu → sıra ilerler (staging'de cron kapalı → elle tetikleme)

### S7 — Panel eşzamanlı kullanım
- 1 yönetici panelde: Saha (10 sn yoklama), Vardiyalar, Kuryeler/Restoranlar tabloları, CSV, Rapor aralıkları
- Ölçüm: panel istekleri p95, hata oranı, `surum-kontrol` mtime çakışması yok

---

## 4. Araçlar

| Araç | İş |
|---|---|
| `tests-e2e/coklu.py` (yeni) | S1–S7 otomasyonu, `ThreadPoolExecutor`, JSON rapor |
| `tests-e2e/vardiya-yaris.py` | Hold/kapasite yarışı (staging'e `--base` ile) |
| `tools/tutarlilik.py` | Test sonrası 6 invaryant |
| `GET /api/yonetim/kota` + `tools/kota-raporu.py` | D1 boyut/satır etkisi |
| `npx wrangler tail --env staging` | Canlı hata/log izleme |

**Rate limit notu:** yazma uçlarında 30 istek/dk sınırı var → testte `Retry-After`'a uyulur
(429 → 2 sn bekle, tekrar). Script bunu otomatik yapar.

---

## 5. Kabul kriterleri

| Ölçüt | Hedef |
|---|---|
| Çift atama / aynı paket iki kuryede | **0** |
| Vardiya kapasitesi aşımı | **0** |
| Hata oranı (5xx) | **< %1** |
| p95 (havuz kabul / slot seçim) | **< 700 ms** |
| Test sonrası `tutarlilik.py` | **TEMİZ** |
| `vardiya_aktif` | Test sonrası **0** |

---

## 6. Yapılacaklar (02.12)

1. Staging şema + 30 hesap + 100 paket hazırlığı (`tests-e2e/coklu.py --kur`)
2. S1 → S2 → S3 (paralel) çalıştır; ölçümleri kaydet
3. S4 hold yarışı + S5 blok + S6 bekleme (elle tetiklemeli)
4. S7 panel paralel kullanım (tarayıcı + script)
5. Sonuçları `docs/Coklu-Kullanici-Sonuc.md`'ye yaz (p50/p95, hata, bulgular)
6. Bulunan hatalar → düzeltme + commit + `./tools/yayin.sh` (canlıya)
7. Hafıza: `Test-Raporu.md` + `index.md` + `Tasks.md`

---

## 7. Riskler / önlemler

| Risk | Önlem |
|---|---|
| Staging cron kapalı → süre dolumu test edilemez | Manuel uçlar: `POST /yonetim/vardiya/bekleme-dagit`, `/bildirim`, `/devri` |
| Rate limit (30 yazma/dk) testi yavaşlatır | Script 429'da bekler; senaryo süreleri buna göre |
| D1 `SQLITE_BUSY` (yalnız yerel) | Yük testi staging'de; yerde yalnız fonksiyonel |
| Test hesapları canlıya sızar | Yalnız staging'de oluştur; canlıda `@example` telefon aralığı kullanılmaz |
| Panel + script aynı anda yazarsa veri karışır | Panel senaryosu ayrı restoran/kurye setiyle |
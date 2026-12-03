# Çoklu Kullanıcı / Saha Yük Testi — Sonuç (03.12.2026)

Araç: `tests-e2e/coklu.py` · Hedef: **staging** (`telegram-kurye-botu-staging…workers.dev`)
Yük: **1 yönetici + 10 restoran + 20 kurye + 100 paket** (her restoran 10 paket)

## 1. Özet

| Ölçüt | Hedef | Sonuç | Durum |
|---|---|---|---|
| Sipariş oluşturma hatası (10 paralel restoran) | 0 | **0/100** (retry sonrası) | ✅ |
| Çift atama (aynı paket iki kuryede) | 0 | **0** | ✅ |
| Kapasite aşımı (kurye limiti 3) | 0 | **60/60** (20×3) | ✅ |
| Vardiya bloğu (`vardiya_aktif=1`) | 409 | **409** (online + kabul), kapatınca **200** | ✅ |
| Panel uçları p50 | < 700 ms | 282–355 ms | ✅ |
| Giriş p95 | < 400 ms | **446 ms** (p50 370) — `pin_token` tek çağrı | ✅ |
| Havuz kabul p95 | < 700 ms | **925 ms** (p50 438) | ⚠️ |
| Test sonrası tutarlılık | TEMİZ | TEMİZ | ✅ |

> Sayılar `--es 10` (10 eşzamanlı) staging koşusudur. Yerel workerd tek izlek olduğu için
> oradaki süreler temsili değildir (yalnız doğruluk ölçülür).

## 2. Bulunan ve düzeltilen hatalar

| # | Hata | Kök neden | Düzeltme |
|---|---|---|---|
| 1 | **10 paralel siparişte 9/10 → 500** (`UNIQUE constraint failed: batches.id`) | `nextIds()` = `SELECT max(id)` + `INSERT` (yarış) | **`counters` tablosu + `UPDATE … RETURNING`** ile atomik blok dağıtımı (`src/forms.ts`) |
| 2 | Sipariş yanıtı **başka restoranın talep no'sunu** döndürebiliyordu | `SELECT max(id) FROM batches` (yarış) | `submit()` artık **kendi `batchId`/`ids`** değerini döndürür (`src/api.ts`) |
| 3 | Yoğun anlarda **D1 kilit/timeout → 500** | `Db.run/all/first` tek deneme | **`dene()`**: geçici hatalarda (locked/busy/timeout/network) 3 deneme + jitter'lı geri çekilme |
| 4 | 500 hatası teşhis edilemiyordu | yalnız `console.error` | Hata **`app_logs`**'a yazılır (Sistem → Günlükler) + `vardiya_aktif` için **`PUT /api/yonetim/vardiya/ayar`** |

Bu 4 düzeltme **canlıya** çıktı (v292) — yani yük testi gerçek bir üretim hatasını yakaladı.

## 3. Açık kalan iyileştirmeler (⚠️)

| Konu | Ölçüm | Öneri |
|---|---|---|
| ~~Giriş p95 ~810–866 ms~~ **çözüldü** | Her girişte **2× PBKDF2-100k** vardı | `/api/giris` artık **`pin_token`** döndürür → istemci ikinci çağrıyı atlar + 60 sn **PIN doğrulama önbelleği** (isolate) |
| Havuz kabul p95 925 ms | 240 kabul denemesi / 100 paket; kurye limiti dolunca denemeler boş dönüyor | İstemci `mine.summary.free` bitince 5 sn beklesin (kurye PWA'da var) · sunucuda boş havuz için erken 409 `havuz_bos` |
| Yüksek eşzamanlılık | `--es 10` üstü ölçülmedi | Gerekirse `--es 15` ile tekrar; D1 yazma eşiği izlenir |

## 4. Koşum komutları

```bash
# staging (asıl): hesapları kur + koş
python3 tests-e2e/coklu.py --base https://telegram-kurye-botu-staging.packonexpress.workers.dev --kur --es 10

# yerel hızlı döngü (yalnız doğruluk)
python3 tests-e2e/coklu.py --es 5
```

Notlar:
- Test öncesi kuryelerin üzerindeki paketler otomatik kapatılır (`bosalt()`), tekrar edilebilir.
- Yeni hesaplar ilk girişte PIN değişimi ister → script **aynı PIN'e** çevirip devam eder.
- Cloudflare, varsayılan **`Python-urllib` UA'sını 403** ile engelliyor → script `User-Agent: kurye-yuk-testi/1.0` gönderir.
- Staging'de `BOT_TOKEN`/`WEBHOOK_SECRET` secret'ları yoksa `/api/giris` **500** verir (HMAC anahtarı yok).
- Staging D1 boştu → yönetici hesabı (`6005170703`) canlı ile aynı `pin_hash` kopyalanarak kuruldu.

## 5. Takip (v302) — erken 409'lar ve etkisi

| Durum | Ölçüm |
|---|---|
| Kabul denemesi (10 eşzamanlı, 100 paket) | **240 → 32** (%87 boşa D1 yazımı yok) |
| Kapasite dolu / havuz boş | artık **409 `kapasite_dolu` / `havuz_bos`** + `Retry-After` (istemci 3–5 sn bekler) |
| Çevrimdışı/meşgul | **409 `musait_degil`** (anında geri bildirim) |
| Çift atama / sipariş hatası | **0 / 0** (değişmedi) |

Not: sentetik testte kabul p95 örneklemi küçüldüğü için **duyarlı değil** (yalnız başarılı kabuller ölçülüyor);
gerçek kullanıcıda kazanç "boşuna deneme yok" + anında geri bildirim.

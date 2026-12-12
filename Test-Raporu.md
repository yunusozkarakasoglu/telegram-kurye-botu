# Telegram Kurye Botu v2 — Uygulama ve Test Raporu

## Sonuç

Onaylanan plan uygulandı. **382 otomatik test kaynakta ve dağıtım ZIP'inden çıkarılan kod üzerinde geçti.** Ruff lint ve Python derleme kontrolleri başarılı. Kabul/öncelik test grubu üç ek koşuda da geçti.

Bu sonuç izole testler içindir; gerçek Telegram hesabı, telefon arayüzü veya Cloudflare yayını test edilmedi. Çalışma sırasında token kullanılmadı, harici ağa Telegram isteği yapılmadı; sanal sunucu/Telegram uygulaması kurulmadı.

## Uygulanan operasyon kuralları

- Restoran 1–10 paketi **aynı mesajda düzenlenen karttan** oluşturur. Adet, bölge ve ödeme değişiklikleri yeni soru mesajları üretmez.
- Bölge/ödeme isteğe bağlı; boş bırakılabilir veya temizlenebilir. Paketlerin alanları herhangi bir sırada düzenlenebilir.
- Kurye talepteki paketleri aynı kartta görür; tek paket veya kapasitesine sığan en eski uygun paketleri birlikte alır. Düğme gerçek alınabilir adedi gösterir.
- Toplu atama, rol/çevrimiçi durum/kapasite/rezervasyon denetimleriyle **tek kısa SQLite işlemi** içinde yapılır; ağ isteği işlem dışında kalır.
- İlk tekli kabulde **aynı talebin** kalan uygun paketlerinden kapasite kadarı **10 saniye** ayrılır. Süre sunucudaki kabul anında başlar; kartta bitiş saati görünür.
- Öncelik başka talebe taşmaz, tekrar tıklamayla uzamaz veya yeniden başlamaz. Süre dolması, vazgeçme veya çevrimdışı olma kalan paketleri açar. Kabul edilmiş paket geri alınmaz.
- Kapasite üstündeki paketler diğer kuryelere açık kalır. Limit düşürülürse rezervasyon kalan kapasiteye indirilir.
- Limitine ulaşan kurye **tüm aktif paketlerini teslim etmeden** yeniden paket alamaz. Bir teslim veya limit artırımı tek başına kilidi açmaz.
- Yönetici elle atamada da geçerli önceliği aşamaz. Mevcut kilometre, tarife, teslim, davet ve yetkili rapor davranışları korundu.

## Düzeltilen dayanıklılık sorunları

| Sorun | Yeni davranış / kanıt |
|---|---|
| Bildirim hatasının yeni işlem alımını durdurması | Alım ve gönderim ayrı işçiler/SQLite bağlantıları; 429 ve 5xx gecikmeli yeniden denemede diğer sohbetler ve güncelleme alımı ilerliyor. |
| ID tekrar kullanımında sipariş mesajlarının temizlenmemesi | Sipariş bağı kuyruk kaydı oluşturulurken açıkça yazılıyor; eski kilit bildirimi temizleniyor. |
| Açık paket kartlarının birikmesi | Talep/sohbet başına tek kart, tekrar listelerde aynı mesaj düzenleniyor; açık paket kalmayınca referanslar temizleniyor. |
| Hatalı callback'in süreci düşürmesi | ASCII sayı/aralık/uzunluk doğrulaması; büyük sayfa/superscript gibi veriler reddediliyor ve checkpoint ilerliyor. Büyük geçerli Telegram kimlikleri kabul ediliyor. |
| Gönderim sırasında yenilenen kuyruk satırının kaybolması | Tekilleştirme anahtarı ve değişen stamp; ilk mesajın referansı kaydedilip yeni durum aynı hedefte güncelleniyor. |
| Son kabul veya çevrimdışına geçişin ilk kart HTTP yanıtıyla çakışması | İkinci kart oluşturulmadan ilk kart kapatılıyor/güncelleniyor; yeniden çevrimiçi olunca mevcut kart kullanılıyor. |
| Eski şemada teslim geçmişinden kilit üretilmesi | Göç yalnız aktif paketleri ve kayıtlı limiti sayıyor; aktif işi olmayan eski kilit onarılıyor. |
| Kesik HTTP yanıtının gönderim işçisini öldürmesi | Normal yanıt ve HTTP hata yanıtı gövdelerindeki `IncompleteRead` dahil HTTP hataları yeniden denenebilir API hatasına dönüştürülüyor. |
| Yoğun duyurular arasında seçim önceliği kartının gecikmesi | Callback, rezervasyon, form ve işlem cevapları duyurulardan öncelikli. Gönderimde kart güncel veriden yeniden hazırlanıyor. |

Gönderimlerde toplam ve sohbet başına hız sınırlama var; testlerde bunun mantığı ayrıca denendi. Bu, Telegram'ın hiçbir zaman 429 üretmeyeceği garantisi değildir; Telegram ek sınırlar uygulayabilir.

## Test kapsamı

| Grup | Test |
|---|---:|
| Tekli/toplu kabul, rezervasyon ve eşzamanlılık | 19 |
| Kalıcılık, sıfırlama, kuyruk ve yerel operasyon simülasyonu | 9 |
| Tek kart restoran formu ve opsiyonel alanlar | 9 |
| Eski SQLite şemasından geçiş | 6 |
| Teslimat, limit, ücret ve raporlar | 21 |
| Kuyruk, gönderim çakışmaları, hız yönetimi ve HTTP hataları | 14 |
| Havuz/Açık Paketler, kart yenileme, toplu kabul metni ve paket numaralandırma | 16 |
| **Uçtan uca (yönetici/restoran/kurye/roller arası)** | **22** |
| Hesap yönetimi: filtre, arama, aktif/pasif, sil, ara | 17 |
| Kart biçimi: kalın/büyük harf başlık, HTML, Türkçe harf | 4 |
| Aktarım bildirimi + durum tutarlılığı | 12 |
| İptal: neden/onay, ücret kuralı, filtreler | 10 |
| İptal uçtan uca (rol/zaman/ücret sınırları) | 14 |
| Havuz bölge gruplama + seçerek toplu alım | 8 |
| 10 paketlik havuz + yönetici özeti/atama | 6 |
| Medya/dosya yok sayma ve uyarı freni | 8 |
| Aktarım + otomatik teklif (havuz/kurye, süre, kilit, 3-ret uyarısı) | 23 |
| Restoran profili (yetkili/telefon/konum), harita ve arama düğmesi | 12 |
| Konum girişi: harita bağlantısı/koordinat ayrıştırma | 6 |
| Komut menüsü ve restoran sipariş filtresi (tümü/bekleyen/teslim + tarih) | 27 |
| Tarife düzenleyici (açıklama, taban/kademe, doğrulama) | 11 |
| Eski kusur regresyonları ve belgelenmiş gönderim sınırı | 7 |
| Roller, davetler, yetki ve veri kapsamı | 15 |
| **Toplam** | **382** |

Kritik eşzamanlılık senaryoları:
- 10 bağlantı aynı 10 paketli talepte toplu kabul: atamalar 3+3+3+1, çift atama/limit aşımı yok.
- 10 bağlantı aynı kurye için farklı talepleri kabul: toplam atama yönetici limitiyle sınırlı.
- 10 kurye aynı üç paketli talepte aynı anda tekli kabul: tek kazanan, kalan iki pakette o kuryenin önceliği korunuyor.
- Rezervasyon 9,999 saniyede geçerli, tam 10 saniyede sona eriyor; yeniden başlatma son zamanı değiştirmiyor.

SQLite bütünlük ve yabancı anahtar kontrolleri geçti. Yeni uygulama/test modüllerinin her biri 300 satır altında; eski 852 satırlık ZIP kaynağı değiştirilmedi.

## 20 kurye / 200 paket simülasyonu

20 kurye çevrimiçi; 20 adet 10 paketli talep. Güncel senaryoda kapasite kadar toplu kabul ve paket bazında alım/teslim kullanıldı. Test API'si gecikmesiz ve hız sınırlamasız; bu bir gerçek zaman/hız veya fatura ölçümü değil.

| Ölçüm | Eski sürüm | v2 |
|---|---:|---:|
| Oluşturulan/teslim edilen paket | 200 / 200 | 200 / 200 |
| İlk dağıtım kartı | 4.000 | 400 |
| Senaryo boyunca sahte API çağrısı | 10.700 | 4.710 |
| Teslimlerden sonra kalan açık kart referansı | 4.000 | 0 |
| Gerçek dış ağ çağrısı | 0 | 0 |

İlk dağıtım kartı sayısı **%90 azaldı**. Toplam çağrı karşılaştırmasında yalnız kuyruk değil, yeni toplu kabul akışı da değişmiştir; bunu aynı işlemin saf performans kıyası veya Cloudflare gelen istek sayısı olarak yorumlamayın.

## Bilinen ve açıkça korunan sınır

**İlk `sendMessage` Telegram tarafından kabul edildikten sonra, yerel kayıt tamamlanmadan süreç çökerse bildirim tekrar gidebilir.** Telegram ile SQLite arasında ortak atomik işlem yoktur; mutlak tam-bir-kez gönderim garantisi verilmez. Bu sınır testte açıkça doğrulanıp belgelenmiştir; 382 testin biri bu davranışın sınır testidir, düzeltilmiş davranış iddiası değildir.

Bilinen mesaj kimliğiyle yapılan güncellemeler çökme sonrası aynı mesajı hedefler ve yeni kart oluşturmaz. Ayrıca reset anında zaten başlamış bir HTTP isteği geri alınamaz; test, silinen yerel sipariş/kart kayıtlarının yeniden oluşmadığını doğrular, uzaktaki mesajı geri çekme garantisi vermez.

## Cloudflare sürümü doğrulaması

- `cf/` TypeScript: `tsc --noEmit` temiz; `npx wrangler deploy` ile yayınlandı (aktif sürüm `df60c6bf…`).
- D1 şeması 31 tablo ile kuruldu; webhook `pending 0`, hata yok.
- Canlı doğrulanan: yönetici bağlama, bölge/tarife/limit/davet komutları, kurye kaydı (ad+telefon), havuz grupları ve seçimli kabul.
- **Not:** Cloudflare tarafı için otomatik test paketi henüz yok; Python 382 testlik paket yalnız yerel sürümü kapsar.

### Yerel uçtan uca simülasyon (restoran akışı, telefon gerekmez)

`wrangler dev --local` + yerel D1 üzerinde webhook güncellemeleri yeniden oynatıldı (sahte sohbet kimlikleri; Telegram 400'leri yutulur):

| Adım | Sonuç |
|---|---|
| Restoran "Kurye Çağır" → talep gönder | ✅ batch/paket D1'e yazıldı |
| Kurye `take` | ✅ paket atandı |
| Km `4,5` | ✅ `distance_km=4.5`, ücret **190 TL** |
| Teslim | ✅ `delivered_at` |
| 2 paketli talep + aktarım (havuz) | ✅ `courier=NULL`, rezervasyonlar temiz |
| İptal (alınmadan) | ✅ ücret **ödenmez**, neden kaydı |

**Not:** Bu simülasyon gerçek Telegram sohbetine mesaj göndermez; mantık/D1 doğrular. Gerçek cihaz testi için restoranın kendi Telegram hesabı (kendi telefon numarası) veya davet linkini kullanacak bir kişi gerekir.

## Mini App doğrulaması (sürüm `e1e02837…`)

- `tsc --noEmit` temiz; `wrangler deploy` ile statik arayüz + `/api/*` yayınlandı.
- Canlı uçlar: `/saglik` → `{"ok":true,"accounts":5}`; `/` → 200 HTML; `/styles.css` → 200; `/api/oturum` kimliksiz → **401**; geçersiz initData → **401**; `/webhook` yanlış secret → **403**.
- Yerel D1 + `DEV_AUTH` ile API zinciri: oturum → havuz → kabul `[6001]` → km `3,5` → **150 TL** → teslim → yönetici özeti (teslim 2, toplam 340 TL).
- **Bekleyen:** gerçek Telegram `initData` ile cihaz testi (kurye/restoran/yönetici).

### Kayıt adı doğrulaması

- Kurye/restoran kaydında `Adınızı ve soyadınızı yazın` adımı zorunlu; `Atla` reddediliyor.
- Kural: 2–5 kelime, her kelime ≥2 harf, toplam 5–80 karakter (Türkçe harfler dahil).
- CF: `validFullName` (`cf/src/util.ts`) + `profile.ts`; Python: `FULL_NAME_RE` (`kurye/profile.py`).
- Testler: **382/382 OK**, `ruff` temiz; CF `tsc` temiz ve yayınlandı (`bb8c0be0…`).

### Son doğrulama (bu tur)

- Python: **382/382 OK**, `ruff` temiz.
- Cloudflare: `tsc --noEmit` temiz; `wrangler deploy` başarılı.
- Canlı: gerçek `initData` ile `/api/oturum` 200; 2 saatlik initData kabul, 25 saatlik reddediliyor.
- Yönetici paneli yerel: kartlar+arama, hamburger, bölge ▲▼, KPI, geciken atama, davet paylaş/kopyala.
- Ücret: 4,5 km → **190 TL**.

### Son doğrulama (gece turu)

- Python **382/382 OK**, `ruff` temiz, `tsc` temiz.
- Canlı: kayıt akışı (boş davet → form; dolu davet → doğrudan giriş; silinmiş hesap reaktivasyonu) test edildi.
- Yönetici: 3 sekme + ☰, il/restoran kartları, yenile, bölge sıralama, raporlar, mesaj geçmişi.
- Kurye: global header ikonları, geçmiş tarih filtresi, kazanç 3 kart, atama popup'ı + 🔔.

### Son doğrulama

- Panel: Anasayfa alt sekmeleri, son sekme hatırlama, çekmece geçişleri.
- Kurye kartı **Paketler** popup'ı (aktif paket listesi) yerel testte çalıştı.
- **382/382** Python testi, `ruff` ve `tsc` temiz.

### Son doğrulama (ödeme + rol modu)

- Yerel: teslim `{paid:false}` → `payment_received=0`; Geçmiş "Tümünü Ödeme Alındı" → 2 paket `true`.
- Kazanç: 3 kart + ödeme filtresi + 2 sipariş.
- Yönetici Ödemeler: "700 TL · 5 paket", restoran grupları.
- Yönetici `X-Act-As: kurye` → `role:kurye, can_admin:true`; kurye UI + 🛠.
- **382/382** Python, `ruff`/`tsc` temiz.

### Son doğrulama (PIN + domain + durum)

- `panel.packonexpress.com/saglik` → 200 (Wi‑Fi dahil); Mini App CANLI; admin `/admin` yönlendirmesi.
- PIN: ilk oluşturma → giriş; yanlış PIN "Kalan deneme"; 24s token ile yenilemede PIN sorulmadı.
- Durum: Meşgul + Arıza → DB `online=1,busy=1,busy_reason=Arıza`; yönetici kartında "Meşgul · Arıza".
- Admin Düzenle düzeltildi (accountEdit geri eklendi); kurye modu PIN sonrası 403 giderildi.
- **382/382** Python, `ruff`/`tsc` temiz.

## Kanıtlar ve tekrar çalıştırma

```bash
ruff check bot.py kurye tests tools
python3 -m compileall -q bot.py kurye tests tools
python3 -m unittest discover -s tests -v
python3 tools/package.py
python3 tools/verify_package.py
```

- `tests/results/unittest.log`: kaynak üzerinde 382 test.
- `tests/results/package.log`: dağıtım ZIP'i kaynaklarıyla 382 test ve CLI/derleme kontrolü.
- `tests/results/concurrency-repeat.log`: 19 kabul testinin üç ek koşusu.
- `tests/results/unittest-legacy.log`: eski 50 test ve başlangıç ölçümleri.
- Eski `bot.py` SHA-256: `86ec28ad9faa65686b79ccfa143dd863d5749deb3e7f65ae77ae6be641a6ab70` (değişmedi).

## Teslim ve sonraki aşama

- Güncel kaynak: `bot.py` + `kurye/`.
- Kurulum paketi: **`Telegram-Kurye-Botu-v2.zip`**; ayar örneği ve güncel kılavuz dahil, gerçek token/veritabanı yok.
- Eski `Telegram-Kurye-Botu.zip` referans olarak korundu.
- Mevcut veriyle yükseltmeden önce botu durdurup ayar/SQLite yedeği alınmalı; önce ayrı kopyada pilot yapılmalı. Gönderilmemiş eski form taslakları sıfırlanır.
- Yerel projede Git deposu/remote bulunmadığı için commit/push yapılmadı.
- **Sıradaki aşama:** Ayrı Telegram test botu ve yönetici/restoran/kurye hesaplarıyla canlı pilot. Ardından ücretsiz Cloudflare webhook/D1 uyarlaması; mevcut Python dosyalarını Workers'a doğrudan yüklemek yeterli değildir.

### Son doğrulama (2026-11-25, geri alma sonrası)

- `git diff 676f01d HEAD -- cf/` → **boş** (tenant katmanı tamamen çıktı).
- `ruff check .` ✅ · `python3 -m unittest discover -s tests` → **382 OK** · `tsc --noEmit` ✅.
- Canlı: `/saglik` → `{"ok":true,"accounts":6}`; `6005170703 / 1234` → `/admin · Özet`.
- Telegram: `getWebhookInfo` → `pending: 0`, son hata yok.
- Kurye > Açık Paketler satırı yerel doğrulandı:
  `Belirtilmedi · Lezzet Döner` / `#910004-1 · Belirtilmedi · 4,5 km` / `190 TL`.

### Son doğrulama (2026-11-25, kullanıcı açma + e2e)

- `tests-e2e/akis.py` → **62/62 PASS** (4 kullanıcı, 6 blok, atama/kullanıcı ekleme dahil).
- Yeni akış: admin `POST /api/yonetim/kullanici` → id 9100xx, PIN 1234, `pin_must_change=1`;
  giriş → `403 pin_change_required` → `PIN değiştir` → normal; eski PIN 401.
- Mükerrer telefon 409 · tek kelime ad 422 · yönetici olmayan 403 · davet ucu 410.
- Restoran kaydı konumla (40.99 / 29.03) oluştu; harita alanları D1'de doğrulandı.
- `ruff` ✅ · Python 382 test ✅ · `tsc --noEmit` ✅ · deploy `f5e4f70e`.

### Son doğrulama (2026-11-25, yönetici paneli + Canlı Saha)

- Canlı Saha: 4 KPI tek satır (`179.75px × 4`), 7 sipariş satırı, `Filtreler` düğmesi, filtrede `✕` temizle.
- Filtreler: Gecikenler → 4 satır; Ödeme alındı → 1; Ödeme alınmadı → 1; ✕ → 7 satır.
- Satır detayı açıldı, kurye atama alanı geldi. Ayarlar sekmeleri (3) çalıştı; Profil ad/telefon kaydı doğrulandı.
- `tsc --noEmit` ✅ · e2e **64/64** · deploy `210e9bfb` (v84).

### Son doğrulama (2026-11-26, kuryeye doğrudan gönderim)

- Restoran → Sipariş Ekle → **Kurye Ekle**: Bölge/Ödeme/Kurye/Not dolduruldu → “Kuryeye gönderildi · Talep #910012”.
- D1: `courier=910004`, `accepted_at` dolu, `note` taşındı; havuzda görünmüyor.
- Kurye tarafında durum **Kabul edildi**.
- Negatif: olmayan kurye reddedildi, kurye rolü ucu kullanamıyor (403), kurye kurye listesini göremiyor (403).
- e2e **73/73** · `tsc` ✅ · deploy `1c9c3503` (v85).

### Son doğrulama (2026-11-26, operasyon kuralları)

- Menü → **Kurallar**: 5 başlık, 14 madde göründü.
- Km girişi 12,1 km: “Bu paketten alacağınız: 940 TL” + **10 km üzeri uyarısı**; kayıt engellenmedi.
- `/api/sistem` → `payments` içinde “Cihaz hatası (ödemesiz)”; `reasons` içinde “Ambalaj yetersiz/patladı” ve “30 dk teslim süresi aşıldı”.
- e2e **73/73** · `tsc` ✅ · deploy `5525ee3c` (v86).

### Son doğrulama (2026-11-26, kurye notu + filtre düzeni)

- Km girişinde not: “Zayıf ambalaj, geç teslim olabilir” → `packages.courier_note` dolu; kartta **Kurye notu** amber kutuda.
- Restoran kartında da aynı not görünüyor (DTO `courier_note`).
- Filtre paneli başlığı: `Filtrele 🧹 ✕` (37px ikonlar); geniş “Filtreyi temizle” butonu kaldırıldı, 🧹 sıfırlıyor.
- Kurye Geçmiş: hızlı filtre segleri yok; `⚙ Filtre` + zaman/durum/ödeme/grupla panelde.
- e2e **75/75** · `tsc` ✅ · deploy `290ec9d0` (v96).

### Son doğrulama (2026-11-26, kurye notu alanı görünürlüğü)

- Km penceresinde alan mevcut ve görünür: etiket **📝 Kurye notu (opsiyonel)**, alan 384×62 px, amber çerçeve + açıklama.
- Kayıt: “Ambalaj zayıf” → `packages.courier_note` dolu; kart yeniden açıldığında **Kurye notu** amber kutuda.
- Asset **v100** (önbellek kırma).

### Son doğrulama (2026-11-26, kurye kartı düzeni)

- Kart: **Restoran notu** = “Kapıda bekle”, **Kurye notu** = “Ambalaj zayıf, geç teslim” (ikisi de her zaman görünür).
- Butonlar: `Restoran Konumu (180px) | Restoranı Ara (180px)` → `Km gir · teslim aldım (367px)` → `Aktar | İptal et`.
- Km penceresinde `#knote` görünür (384×62), etiket **📝 Kurye notu (opsiyonel)**; kaydetti (150 TL, not DB'de).
- deploy `15bb6915` (v104).

### Olay kaydı (2026-11-26, Cloudflare kesintisi)

- `wrangler deploy` → `Unable to authenticate request [code: 10001]`; Workers API bazı çağrılarda 504 HTML döndü.
- Token `user/tokens/verify` → **active**; `zones` API → 200 ⇒ sorun bizim yetkide değil.
- Runtime: `/saglik` 20/20 → 200; `/api/giris` 19/20 → 200. Hata gövdesi: “Worker exceeded resource limits” (CPU).
- Tarayıcıda (Telegram dışı) `Yetkilendirme başlığı yok` beklenen davranış; v118 ile giriş ekranına düşecek.
- Yerel doğrulama yapılamadı (dev sunucu kapalı); kod `tsc` temiz, commit `b399385`.

### Son doğrulama (2026-11-26, Workers Paid sonrası)

- Deploy: `49f48e91` → `d07391bf` (v119), blokaj bitti.
- 30 ardışık `/api/giris` → **30/30 200**; “Worker exceeded resource limits” yok.
- Tarayıcıda (Telegram dışı): 401 → **giriş ekranı** + test kullanıcı listesi (6); `undefined.apply` promise hatası giderildi.
- Yerel yedek: `backups/kurye-20261126-1931.sql` (48 KB, 40 tablo), geri yükleme doğrulandı (9 hesap/40 paket). Günlük 03:00 systemd timer aktif.
- İzleme workflow: 10 dk'da bir, başarılı (`kod=200`).

### Kapanış doğrulaması (2026-11-26 akşam)

- Deploy: `d07391bf` (v119) — Workers Paid sonrası blokaj bitti.
- 30 ardışık `/api/giris` → **30/30 200** (CPU 503 yok).
- Yedek: yerel `backups/kurye-*.sql` (48 KB, 40 tablo) + CI artifact + Release `yedek-20261126-1708` (48.406 bayt).
- Geri yükleme: `sqlite3` → 9 hesap / 40 paket / 25 batch doğrulandı.
- İzleme workflow: `success`, `kod=200`.
- `tsc --noEmit` ✅ · `ruff` ✅ · e2e **78/78** (son çalıştırma) · asset v119.

### Son doğrulama (2026-11-26, kurye kartı v2)

- Kart başlığı: restoran + bölge + durum; **✕ yok**.
- Alanlar: … Kurye, **Restoran notu = "Zili çalma, kapıda bekle"**.
- **Kurye notu** kart içi sarı alan (border `rgb(245,197,66)`), blur'da “Not kaydedildi”, DB `courier_note="Ambalaj zayıf"`.
- Butonlar: `Km gir · teslim aldım` → `Restoran Konumu | Restoranı Ara` → `Aktar | Paketi iptal et` → `Çıkış` (sheet kapandı).
- e2e **78/78** · deploy `cd0e7ce5` (v120).

### Son doğrulama (2026-11-26, dinamik sistem verileri)

- Yönetici Ayarlar sekmeleri: **Fiyatlandırma · Kurallar · Tanılama · Logs** (4/4).
- Kurallar: 5 metin alanı + saatler; kaydet → `PUT /api/yonetim/sistem` “Kurallar ve saatler kaydedildi”.
- Dinamik akış: panelde “Panelden değişti” → kurye `/api/sistem` ve Kurallar sekmesinde aynı metin göründü.
- Kurye Sistem sekmeleri: **Fiyatlandırma + Kurallar** (Tanılama yok).
- Logs: `/api/log` → `app_logs` (kaynak kurye), liste 1 kayıt, `temizle` → `deleted:1`.
- e2e **80/80** · deploy `d478d7c4` (v130).

### Senkron doğrulaması (2026-11-26, yönetici → kurye/restoran)

- Yönetici Ayarlar → Kurallar artık **dolu** (5 metin + saatler); boş görünme nedeni `d.settings || d` düzeltmesi.
- Panelden kaydet (09:15/20:45 + “SENKRON TESTİ 123”) → **kurye** `/api/sistem` aynı değerleri gördü; **restoran** da aynı.
- UI: panelde “UI SENKRON 777” yazıldı → kurye **Sistem → Kurallar** ekranında saatler `09:15/20:45` ve metin “UI SENKRON 777”.
- Boş metin gönderilince **varsayılana** döndü (`RULE_DEFAULTS`), saatler 07:00/22:00.
- Canlı: `v131`, `/api/yonetim/tarife` → `open 08:00`, mesafeler varsayılan metin.

### Son doğrulama (2026-11-26, Sistem sekmesi + anlık limit)

- Menüde **⚙ Sistem** (eski “Ayarlar”), başlık **Sistem**.
- Sekmeler tek satır: `Fiyatlandırma · Kurallar · Tanılama · Logs` (4 × 182 px, top=98).
- Kurallar → paket limiti: **“Limiti Kaydet” butonu yok**; değer 4 yapılınca “Limit kaydedildi: 4” → kurye `/api/sistem` `limit=4`; 3'e geri alındı.
- deploy `c7d286dd`/`e7c499e` (v134).

### Yük ölçümü (2026-11-26, Faz A)

| Test | Sonuç |
|---|---|
| 300 istek / 30 paralel (retry öncesi) | 248×403 + **~52×500** (`D1 DB is overloaded`) |
| 300 istek / 30 paralel (retry sonrası) | **300×403, 0×500** |
| 600 istek / 60 paralel (burst) | 161×500 → D1 10 sn penceresi; Faz B/C gerekli |
| İstemci yoklama | 5 sn → **15 sn ± %20 jitter**, sekme gizliyken durur |
| e2e | **80/80** · deploy `23b47dc4` (v135) |

### Faz B doğrulaması (2026-11-26)

| Test | Sonuç |
|---|---|
| Aynı `Idempotency-Key` ile 2× km | İkisi de aynı yanıt (`150 TL`, `3.5 km`), `idempotency` tablosunda **1 kayıt** |
| Hız sınırı: 35 hızlı km isteği | **25 normal + 10×429** (`rate_limit`) |
| Ağ kesikken not kaydı | `eylemKuyrugu`'na düştü (`tries` arttı) |
| Ağ gelince (`online`) | Kuyruk boşaldı, not **tek kez** DB'ye yazıldı |
| e2e | **80/80** · deploy `611454e3` (v136) |

### Faz C doğrulaması (2026-11-26)

| Test | Sonuç |
|---|---|
| `/api/durum?mine=1` | `v=8.3.12…3.0.1`, havuz 8 · teklif 0 · bildirim 2 · kendi 3 |
| Aynı damga ile tekrar | `{"unchanged":true}` (yalnız 3 ucuz sorgu) |
| 20 yoklama turu (yerel) | eski **3 uç 13,4 s** → yeni **1 uç 6,7 s** → delta **3,7 s** (184 ms/tur) |
| `package_events` | km kaydı: `{"km":6.5,"fee":300}` yazıldı |
| e2e | **80/80** · deploy `53f58e01` (v137) |

### Faz D doğrulaması (2026-11-26)

| Test | Sonuç |
|---|---|
| Sahte bot token ile talep (bildirim hatası) | 2 bildirim `notify_outbox`'a düştü, `last_error=Telegram 401 Unauthorized`, `state=new` |
| `tries=7` iken tekrar deneme | `tries=8` → **`state=dead`** (8 deneme sınırı) |
| Yönetici `/api/yonetim/kuyruk` | `{yeni:0, olu:2, toplam:2}` + `last_error` görünür |
| Panel Tanılama | Kuyruk sayacı + “Ölüleri tekrar dene” düğmesi |
| e2e | **80/80** · deploy `0e3e369f` (v138) |

### Faz E — yük, kaos ve kapasite (2026-11-27)

| Test | Sonuç |
|---|---|
| 30 eşzamanlı · 20 sn | 1.726 istek, **0 hata**, p50 137 ms / p95 167 ms |
| 60 eşzamanlı · 20 sn | 3.382 istek, **0 hata**, p50 140 ms / p95 172 ms |
| 100 eşzamanlı · 20 sn | 4.628 istek, 326 × 500 (%7) → D1 10 sn penceresi |
| `/api/durum` yanıt süresi | 1,13 s → 0,59 s → **0,14 s** (ensureSeeds + DDL temizliği) |
| Kaos: 5× aynı anahtar km | tek sonuç, tek kayıt |
| Kaos: 2× eşzamanlı teslim | 1 × 200 + 1 × 409 |
| Kaos: 2 kurye aynı paket | tam 1 kazanan |
| Kapasite (15 sn yoklama) | **≈ 1.290 kurye** hatasız (hedef 200+) |
| e2e | **80/80** · deploy `d8d23243` |

### Restoran UX (2026-11-27, v140)

| Test | Sonuç |
|---|---|
| Ödeme listesi | `Nakit · Kart · Ödendi · **Yemek Çeki** · Cihaz hatası` (canlı `/api/oturum`) |
| “Kurye Ekle” sekmesi | kaldırıldı (seg boş) |
| Satır popup'ı | Bölge · Ödeme · Kurye · Not · Kaydet/Sil/Vazgeç (görseldeki tasarım) |
| Kurye seçilen satır | `Gönderildi: Boş Kurye · #1` → paket **“Kabul edildi”**, havuza düşmedi |
| Paketlerim sekmeleri | Tümü / **Açık\*** / Kapalı (varsayılan Açık) |
| Kapalı sekme | Teslim: `✓ 48 dk` **yeşil sabit**; iptal: süre yok; canlı sayaç 0 |
| Açık sekme | Teslim edilmemiş tüm paketler + canlı süre |
| e2e | **80/80** · deploy `78994777` |

### Restoran UX (2026-11-27, v140)

| Test | Sonuç |
|---|---|
| Ödeme listesi | Nakit · Kart · Ödendi · **Yemek Çeki** · Cihaz hatası (canlı `/api/oturum`) |
| "Kurye Ekle" sekmesi | kaldırıldı |
| Satır popup'ı | Bölge · Ödeme · Kurye · Not · Kaydet/Sil/Vazgeç |
| Kurye seçilen satır | `Gönderildi: Boş Kurye · #1` → paket "Kabul edildi", havuza düşmedi |
| Paketlerim sekmeleri | Tümü / **Açık** (varsayılan) / Kapalı |
| Kapalı sekme | Teslim: `✓ 48 dk` **yeşil sabit**; iptal: süre yok; canlı sayaç 0 |
| Açık sekme | Teslim edilmemiş tüm paketler + canlı süre |
| e2e | **80/80** · deploy `78994777` |

### Kritik düzeltme (2026-11-27, v141)

| Bulgu | Etki | Çözüm |
|---|---|---|
| `api.js → real` nesnesinde `durum` iki kez (GET yoklama + POST durum) | Sonuncusu kazandı → yoklama **POST /api/durum** oldu | GET yeniden adlandırıldı: **`durumOzet`** |
| Paketi olan kurye | 409 `has_active` → ekran **"Bağlanıyor…"**da kaldı | Hata artık görünür + yoklama POST değil |
| Paketi olmayan kurye | yoklama her 15 sn'de onu **çevrimdışı** yapıyordu | Yoklama durum değiştirmiyor |

Doğrulama: 5× `GET /api/durum` → hepsi 200, `online` korunuyor; e2e **85/85** (3 yeni regresyon testi: havuz döndürme, `v` damgası, `unchanged`, çevrimiçi kalma). Deploy `ef1a90cd` (v141).

### Header düzeni (2026-11-27, v143)

| Önce | Sonra |
|---|---|
| `#hdr-right{position:absolute;right:14px;top:0}` → 🔔, 📦 ve durum noktasının **üstüne** biniyordu | `#hdr-right{position:static}` → ikonlar `.hstats` içinde sırayla: `📦 0 · ● · 🔔` |
| `KURYE` rozeti daralıp kırpılıyordu | `inline-flex; flex:none; white-space:nowrap` |
| 4'lü segment etiketleri iki satıra kırılıyordu | `font-size:11px; white-space:nowrap; ellipsis` |
| Başlık uzun isimde taşıyordu | `header{display:flex}` + `h1{overflow:hidden;text-overflow:ellipsis}` |

Doğrulama: 390 px viewport ekran görüntüsü — tek satır, çakışma yok · e2e **85/85** · deploy `afd2ccbf` (v143).

### Hamburger menü (2026-11-27, v144)

| Beklenen (tasarım) | Sonuç |
|---|---|
| Profil kartı: avatar baş harf + ad + durum | ✔ `B` · Boş Kurye · ● Online |
| DURUM bölümü 3 satır | ✔ Online (yeşil çerçeve + ✓) · Meşgul · Offline |
| Alt 2×2 ızgara | ✔ Sistem · Profil · Yenile · **Çıkış (kırmızı)** |
| Sayfa sekmeleri menüden kaldırıldı | ✔ (alt menüde kalıyor) |
| Restoranda DURUM yok | ✔ |

Doğrulama: 390×760 ekran görüntüsü tasarımla birebir · e2e **85/85** · deploy `18da9369` (v144).

### Meşgul sebebi + durum düzeltmesi (2026-11-27, v145)

| Test | Sonuç |
|---|---|
| Meşgul'e bas → sebepler satırın **altında** | ✔ Mola · Arıza · Kaza · İhtiyaç |
| Sebep seç (Arıza) | ✔ Meşgul satırı sağında **`Arıza`** rozeti, satır **amber vurgulu** |
| Profil kartı | ✔ `Meşgul · Arıza` (offline değil) |
| Hata (düzeltildi) | `setKuryeDurum` `online=false` yapıyordu → meşgul = **Offline** görünüyordu |
| Paket varken meşgul | ✔ kilit uyarısı korunuyor |
| e2e | **85/85** · deploy `479a061e` (v145) |

### Meşgul sebep yerleşimi (2026-11-27, v146)

| Beklenen (tasarım) | Sonuç |
|---|---|
| Meşgul'e bas → sebepler **Meşgul ile Offline arasında** 2×2 | ✔ Mola · Arıza / Kaza · Diğer |
| Meşgul satırı bu sırada vurgulu + ✓ | ✔ amber çerçeve + ✓ |
| Sebep seçilince liste **kapanır** | ✔ `.dw-why-list` sayısı 0 |
| Seçilen sebep Meşgul satırının **sağında** rozet | ✔ `Mola` / `Arıza` |
| Profil kartı | ✔ `Meşgul · Mola` |
| Sunucu | `Diğer` sebebi kabul ediliyor (İhtiyaç geriye uyum için duruyor) |
| e2e | **85/85** · deploy `7e23eb06` (v146) |

### Oturum özeti (27.11.2026)

| Tur | Sürüm | Sonuç |
|---|---|---|
| Faz A–E (performans/kuyruk/kapasite) | v135–v138 | 30/60 eşzamanlı **%0 hata**, p95 ~170 ms; ≈1.290 kurye |
| Şema önbelleği otomatik imza | `94222e6` | elle sürüm artırma kalktı |
| Restoran UX | v140 | Yemek Çeki · satır popup'ı · Paketlerim Tümü/Açık/Kapalı |
| **Kritik** yoklama düzeltmesi | v141 | POST→GET (`durumOzet`); “Bağlanıyor…” + sessiz çevrimdışı bitti |
| Header düzeni | v143 | ikon çakışması yok |
| Hamburger menü + meşgul akışı | v144–v146 | tasarım birebir; Mola/Arıza/Kaza/Diğer |
| **Toplam kalite** | — | ruff ✅ · Python **382/382** ✅ · tsc ✅ · e2e **85/85** ✅ |

### Kurye atama onayı — 4 haneli kod (2026-11-27, v147)

| Test | Sonuç |
|---|---|
| Atama isteği (`kurye-talep`) | ✔ `{needs_code, request_id, code}` — **paket oluşmuyor** |
| Kod | ✔ 4 hane, 15 dk geçerli, kuryeye Telegram + Mini App zili |
| Bekleyen atama listesi | ✔ `GET /api/restoran/atamalar` |
| Yanlış kod | ✔ 422 + `kalan: 2` |
| Doğru kod | ✔ paket oluşup kuryeye atanıyor (`Kabul edildi`), not taşınıyor, havuza düşmüyor |
| 3 hatalı deneme | ✔ **423 locked** + kurye **30 dk** atama kilidi |
| Kilitliyken atama | ✔ 409 “30 dakika kilitli” · **normal havuza sipariş 200** |
| İptal | ✔ `atama-iptal` → istek kapanır, kod kullanılamaz |
| Yetki | ✔ kurye bu uçları kullanamıyor (403) |
| e2e | **97/97 PASS** · deploy `6b950322` (v147) |

### Seçim penceresi (2026-11-27, v148)

| Sorun | Çözüm | Test |
|---|---|---|
| Sipariş Ekle'de Bölge/Ödeme açılır listesi dokununca açılmıyor (Telegram WebView native select) | `secimSheet()` — buton + `.pick` listesi | Bölge → Ataşehir ✔, Ödeme → Yemek Çeki ✔ |
| Satır popup'ındaki 3 alan | Aynı pencere (Kurye listesi `assign_locked` etiketiyle) | Popup: Ataşehir / Yemek Çeki / — seçin — ✔ |
| Gönderim | Değişmedi | "Gönderildi: 1 havuza" ✔ |
| e2e | — | **97/97** · deploy `29fa23e8` (v148) |

### QR ile kurye onayı (2026-11-27, v150)

| Test | Sonuç |
|---|---|
| Restoran: atama isteği | ✔ `qr_token` (32 hex) + `qr_link` (`t.me/...?startapp=atama_...`) + yedek kod |
| Restoran ekranı | ✔ QR görünüyor (`qrSvg`, yerel kütüphane) + "Yedek kod" kutusu + PIN girişi |
| Kurye: QR okutma | ✔ `?atama=<token>` → **"📦 Atama onayı"** penceresi (restoran · bölge · ödeme · not) |
| Kurye: onay | ✔ "Onaylandı · paket hesabınıza eklendi" → paket `Kabul edildi` |
| Tek kullanım | ✔ aynı QR ikinci kez → 409 |
| Yetki | ✔ başka kurye teklifi göremez/onaylayamaz (403) |
| PIN yedeği | ✔ eski akış korunuyor (3 hata → 30 dk kilit) |
| e2e | **120/120 PASS** · deploy `40e09d9b` (v150) |

### QR/PIN self-claim — kurye seçimi kaldırıldı (2026-11-27, v153)

| Test | Sonuç |
|---|---|
| Restoran satır popup'ı | ✔ Bölge · Ödeme · **"Kurye QR/PIN ile alsın" anahtarı** · Not (kurye listesi yok) |
| Gönderim | ✔ QR'lı satır → claim (`claim_id`, `code`, `qr_token`); diğerleri havuza |
| Kurye: kod ile al | ✔ Havuz → 🔑 Kod ile paket al → 4 hane → "Paket alındı" |
| Kurye: QR | ✔ `startapp=atama_<token>` → paket kartı → **Kabul et** |
| Atomik yarış | ✔ iki kurye aynı QR: **tek kazanan** |
| Alınmış kod | ✔ 409 "zaten alındı" (deneme hakkı harcanmaz) |
| 3 hatalı kod | ✔ 423 + kurye 30 dk kilit |
| Restoran kartları | ✔ `🔑 QR/PIN bekliyor · kod` · `✅ Kurye QR/PIN ile aldı` · `⛔ QR iptal edildi` |
| İptal | ✔ claim kapanır, kod kullanılamaz |
| Yetki | ✔ kurye atama açamaz/listeleyemez (403) |
| e2e | **113/113 PASS** · deploy `63e86ebe` (v153) |

### QR düzeltmeleri (2026-11-27, v154)

| Sorun | Çözüm | Test |
|---|---|---|
| İptal edilen QR'lar Paketlerim listesini kirletiyordu | `recent` yalnız `done`/`expired`, **son 30 dk**, en fazla **3** kayıt | ✔ iptaller listede yok |
| Telefon kamerasıyla okutunca "hiçbir şey olmadı" (Mini App açıkken `start_param` yenilenmiyor) | `sonAtamaToken` + **1,5 sn izleyici** + `visibilitychange` → yeni token'da paket kartı açılır | ✔ `history.replaceState` ile simüle edildi → "📦 Paket kartı" açıldı |
| Uygulama içi QR okutma yok | Header'a **📷** ikonu → `Telegram.WebApp.showScanQrPopup` (Bot API 6.4+) | ✔ tarayıcıda nazik fallback ("kodu elle girin") + kod penceresi |
| QR metni çeşitli biçimlerde | `atama_<token>`, tam URL, 32 hex → regex ile ayrıştırma | ✔ |
| e2e | — | **116/116** · deploy `43b16a1f` (v154) |

### "QR ile Ekle" sekmesi (2026-11-27, v155)

| Adım | Sonuç |
|---|---|
| Sekmeler | ✔ Sipariş Ekle · **QR ile Ekle** |
| QR sekmesi alanları | ✔ Bölge · Ödeme tipi · Not (opsiyonel) |
| "QR Oluştur" | ✔ QR (yerel) + yedek kod `7059` + Tamam / QR'ı iptal et |
| Kurye: kod ile al | ✔ "Paket alındı · açık paketlerinizde" → Açık Paketler |
| Restoran listesi | ✔ Paketlerim'de kabul edildi + `✅ Kurye QR/PIN ile aldı` kartı |
| Satır popup'ı | ✔ sadeleşti (QR anahtarı kaldırıldı) |
| e2e | **118/118 PASS** · deploy `09b386e4` (v155) |

### Paketlerim listesi temizliği (2026-11-27, v156)

| Test | Sonuç |
|---|---|
| Paketlerim ekranı | ✔ `atakart` (kurye aldı / iptal) **0** · yalnız paket satırları (24) |
| Açık QR/PIN bekleyen | ✔ `🔑 QR/PIN bekliyor · kod` satırı kalır |
| Alınan claim | ✔ açık listeden düşer |
| API `/api/restoran/atamalar` | ✔ yalnız `{items}` (recent yok) |
| e2e | **119/119 PASS** · deploy `44b2c243` (v156) |

### İptal bildirimi + hakediş (2026-11-27, v157)

| Test | Sonuç |
|---|---|
| Paket alınmadan | ✔ hakediş **0** |
| 0–10 dk (km girildi) | ✔ hakediş **0** ("0 dk (<10) — hakediş yok") |
| 25 dk sonra restoran iptali | ✔ **120 TL (taban)** · kurye bildirimi: "Geçen süre 25 dk · Hakedişiniz 120 TL" |
| Kurye kendi iptal etti | ✔ **tam ücret** (240 TL) |
| Kurye ekranı | ✔ TAMAM'a kadar kapanmayan pencere (dışına dokunma kapatmıyor) |
| TAMAM | ✔ bildirim kapanır, listeden düşer |
| Restoran iptal ekranı | ✔ "Kurye hakedişi: 120 TL · 15 dk · taban ücret" |
| Header QR ikonu | ✔ SVG (köşe çerçeveli QR) |
| e2e | **133/133 PASS** · deploy `8c7e327d` (v157) |

### QR ekranı kabul geri bildirimi (2026-11-27, v159)

| Test | Sonuç |
|---|---|
| Kabul öncesi | ✔ `state=pending` |
| Kurye kabul etti | ✔ `state=done` + `courier_name` döndü |
| Restoran ekranı | ✔ Yeşil **“✔ Boş Kurye kabul etti”** + **“Ekranın kapanmasına kalan süre: 4”** (5'ten geri sayar) |
| Geri sayım | ✔ 10→0 sonra otomatik kapanır, Paketlerim/Açık açılır |
| Manuel | ✔ **Tamam** hemen kapatır · **Kapat** elle kapatır (kabul sonrası) |
| Paket | ✔ restoranın **açık/havuz** listesine düşer (5 açık paket testi) |
| Yetki | ✔ kurye `atama-durum` ucunu kullanamaz (403) |
| e2e | **140/140 PASS** · deploy `89902ce5` (v159) |

### Kapanış özeti (27.11 akşam)

| Tur | Sürüm | Özet |
|---|---|---|
| Atama kodu (4 hane) | v147 | kurye onayı kodla; 3 hata → 30 dk kilit |
| Seçim pencereleri | v148 | native `<select>` yerine dokunmatik sheet |
| `atamaKodSheet` kaybı | v149 | silinen restoran ekranları geri + **e2e yüzey testi** |
| QR onay | v150 | tek kullanımlık QR (startapp token) + PIN yedeği |
| Meşgul sebebi / menü | v145-146 | Mola/Arıza/Kaza/Diğer akışı |
| QR düzeltmeleri | v154 | iptaller listeden çıktı · header QR · açık uygulamada start_param yakalama |
| “QR ile Ekle” sekmesi | v155 | akış tek yerden |
| Paketlerim temizliği | v156 | atama kartları kaldırıldı |
| İptal bildirimi + hakediş | v157 | TAMAM'a kadar sabit pencere; 0–10 dk 0, 10+ taban, kurye iptali tam |
| QR kabul geri bildirimi | v159 | yeşil mesaj + 10 sn geri sayım |
| **Toplam kalite** | — | ruff ✅ · Python **382/382** ✅ · tsc ✅ · e2e **140/140** ✅ |

### Restoran Raporu yenilendi (2026-11-27, v160)

| Kart | Değer / kaynak |
|---|---|
| Toplam paket | dönemdeki paket sayısı |
| Toplam Km | `sum(distance_km)` |
| Toplam süre | `sum(delivered_at - batch.created_at)` (havuza düşüş → teslim) |
| Paket / Km | `km / km girilmiş paket` |
| Paket / Süre | `süre / teslim edilmiş paket` |

| Test | Sonuç |
|---|---|
| `/api/restoran/rapor?range=today` | ✔ `ozet` + `bolgeler` |
| Bölge adetleri toplamı | ✔ paket sayısına **eşit** (9 = 9) |
| Genel ≥ Bugün | ✔ |
| Bölge sırası | ✔ ayar sırası + “Belirtilmedi” sonda |
| Yetki | ✔ kurye 403 |
| e2e | **151/151 PASS** · deploy `73fd1f59` (v160) |

### Rapor: sıfır bölgeler gizlendi (2026-11-27, v161)

| Test | Sonuç |
|---|---|
| Bölge listesi | ✔ yalnız adedi > 0 olanlar (`Ataşehir 25 · Belirtilmedi 2`) |
| Adet toplamı | ✔ paket sayısına eşit (9 = 9) |
| Boş durum | ✔ "Bu dönemde paket yok" |
| e2e | **152/152 PASS** · deploy `1e6053fb` (v161) |

### Rapor kotası optimizasyonu (2026-11-27, v162)

| Ölçüm / test | Sonuç |
|---|---|
| Rapor sekmesinde 20 sn bekleme | **0** API isteği (önce: 15 sn'de 1 → ~80/saat) |
| **↻ Yenile** | **1** istek |
| Genel kapsamı | **son 90 gün** (`range=90`) |
| Tüm zamanlar | ayrı buton (bilinçli tıklama), `range=all` |
| 90 gün ≥ bugün | ✔ 9 ≥ 9 |
| Kota projeksiyonu | ~%95 daha az rapor sorgusu (100 restoran senaryosunda 115 M/gün → ~5 M/gün) |
| e2e | **156/156 PASS** · deploy `91eec581` (v162) |

### Kapanış (27.11 gece)

| Tur | Sürüm | Özet |
|---|---|---|
| Rapor sayfası | v160–v161 | Bugün/Genel · 5 kart · bölge chipleri · 0 adetli bölge gizli |
| Rapor kotası | v162 | sessiz yoklama kaldırıldı · **↻ Yenile** · Genel=90 gün |
| **Toplam kalite** | — | ruff ✅ · Python **382/382** ✅ · tsc ✅ · e2e **156/156** ✅ · canlı `91eec581` (v162) |

### QR geri sayımı 5 sn (2026-11-27, v163)

| Test | Sonuç |
|---|---|
| Kurye kabul etti | ✔ geri sayım **5**'ten başlar (2 sn sonra "4") |
| Süre bitince | ✔ ekran otomatik kapandı → **Paketlerim/Açık** |
| Paket | ✔ `#910190-1` "Kabul edildi · 0 dk" |
| e2e | **156/156** · deploy `cc0068eb` (v163) |

### Kod girme + benzersizlik (2026-11-27, v164)

| Test | Sonuç |
|---|---|
| Header (+) | ✔ yeşil yuvarlak buton (QR ikonu kaldırıldı) |
| "Paket Ekle" menüsü | ✔ **QR Okut** · **Kod Gir** · Vazgeç |
| Kod girişi | ✔ "4 haneli kodu girin" + 4 kutu + tuş takımı (1-9, 0, ⌫) |
| Kod ile alma | ✔ "Paket alındı · açık paketlerinizde" |
| **Benzersizlik** | ✔ 25 claim → **25 farklı kod** · e2e 12/12 benzersiz |
| Aynı kod 2. kez | ✔ 409 (ikinci paket verilmez) |
| Kilit (3 hata) | ✔ korunuyor |
| e2e | **162/162 PASS** · deploy `87f65434` (v164) |

### Header (+) butonu düzeltmesi (2026-11-27, v165–v166)

| Önce | Sonra |
|---|---|
| `36×44` + `border-radius:50%` → **oval**, zilden büyük | **34×34 daire**; zil 36×36 ile aynı hizada |
| Sebep: global `button{min-height:44px}` | `.ico{min-height:36px}` + `.ico-plus{min-height:34px}` |

Doğrulama: ölçüm `plus [34,34]` / `bell [36,36]`, `border-radius:50%` · e2e **162/162** · deploy `639a6346` (v166).

### km sonrası anlık tutar (2026-11-27, v167)

| Test | Sonuç |
|---|---|
| Km güncelle (4 → 7 km) | ✔ toast "Kilometre güncellendi: **300 TL**" |
| Paket satırı (yenilemeden) | ✔ `#910046-1 · Nakit · **7 km** · **300 TL**` |
| Sunucu doğrulaması | ✔ `paketlerim` anında `fee_tl=240` / `distance_km=5.5` |
| Sebep | Yoklama guard'ı (`document.activeElement` INPUT) erken dönüyordu → `blur()` + yerel güncelleme + `render()` |
| e2e | **165/165 PASS** · deploy v167 |

### Sipariş kartı: Harita aç (2026-11-27, v168)

| Test | Sonuç |
|---|---|
| Buton yerleşimi | ✔ `[Km gir ███][Harita aç]` · `[Restoran Konumu][Restoranı Ara]` · `[⇄ Aktar]` · `[Paketi iptal et]` · `[Çıkış]` |
| Harita aç | ✔ `https://www.google.com/maps/dir/?api=1&destination=40.9923,29.1244` açıldı (mobilde `geo:` / `maps://`) |
| Koordinat yoksa | ✔ "Restoranın konumu kayıtlı değil" uyarısı |
| DTO | ✔ `restaurant_lat/lng` alanları eklendi |
| e2e | **168/168 PASS** · deploy `4ca71003` (v168) |

### Harita açılmama düzeltmesi (2026-11-27, v169)

| Sorun | Çözüm |
|---|---|
| Telegram WebView `geo:` / `maps://` şemalarını sessizce yutuyor | Telegram içinde **https**: Android `google.com/maps/dir`, iOS `maps.apple.com` |
| Koordinat yok | `map_url` yedeği → yine https |
| PWA/tarayıcı | `geo:` (Android) / `maps://` (iOS) korunuyor |

Doğrulama (tarayıcı): `https://www.google.com/maps/dir/?api=1&destination=40.9923,29.1244` açıldı · e2e **168/168** · deploy `95265605` (v169).

### Harita aç — gerçek bağlantı + mavi buton (2026-11-27, v170–v172)

| Sorun | Çözüm |
|---|---|
| JS `openLink` bazı istemcilerde hiçbir şey yapmıyor | Buton **`<a href="https://…" target="_blank">`** — tarayıcı/Telegram kendi açar |
| `a` etiketi `button.p` stilini almıyordu (alt çizgi, şeffaf zemin) | `a.pk-map` stili: **mavi**, `text-decoration:none`, 40 px, radius 10 |
| Yükseklik uyumsuzluğu (40 vs 44) | `.act-row > * { min-height:40px }` |

Doğrulama: `href=https://www.google.com/maps/dir/?api=1&destination=40.9923,29.1244`, `target=_blank`, `background: rgb(90,170,240)`, `h=40`, `text-decoration:none` · e2e **168/168** · deploy `a09ffd08` (v172).

### Restoran konumu + harita (2026-11-27, v173)

| Test | Sonuç |
|---|---|
| Admin "konum" alanı | ✔ Maps linki → `latitude=40.9851, longitude=29.1244`, `map_url` saklandı |
| "lat,lng" biçimi | ✔ `41.0082, 28.9784` ayrıştırıldı |
| Kurye kartı | ✔ `📍 Haritada aç` satırı (teslim edilene kadar) · `restaurant_lat` + `restaurant_map_url` |
| Harita URL sırası | koordinat → admin linki → harita **araması** (her durumda çalışır) |
| e2e | **176/176 PASS** · deploy v173 |

### Harita aç — app-first + maps.google.com (2026-11-27, v174)

| Değişiklik | Detay |
|---|---|
| https biçimi | `https://maps.google.com/?q=lat,lng` (Android'de harita uygulamasını açar) |
| Tıklama | önce `geo:` (Android) / `maps://` (iOS), **1,2 sn** içinde sayfa gizlenmezse **https**'e düşer |
| Konum yok | `https://maps.google.com/?q=<restoran> <bölge>` |
| e2e | **176/176 PASS** · deploy `7284bc5f` (v174) |

### Harita: buton kaldırıldı, saf link (2026-11-27, v176)

| Sorun | Çözüm |
|---|---|
| `geo:` / `maps://` → **ERR_UNKNOWN_URL_SCHEME** | Bu şemalar hiç denenmiyor; buton kaldırıldı |
| Harita erişimi | Kartta **`📍 Haritada aç`** = saf `<a href="https://maps.google.com/?q=lat,lng" target=_blank>` (JS yok) |
| Kart 2. satırı | **Restoranı Ara · ⇄ Aktar · Paketi iptal et** (3 sütun, 40 px) |
| Konum yok | `https://maps.google.com/?q=<Restoran> <Bölge>` |

Doğrulama: `href=https://maps.google.com/?q=40.9851,29.1244` · `a.btn.act-sm` (alt çizgi yok, koyu buton) · e2e **174/174** · deploy `1cd5ce07` (v176).

### Restoran konumu kutusu (2026-11-27, v177)

| Kontrol | Sonuç |
|---|---|
| Kenarlık | ✔ `dashed rgb(59,130,246)` (mavi) |
| Zemin | ✔ `rgba(59,130,246,.10)` |
| Yükseklik | ✔ 26 px, yuvarlak 7 px |
| Link | ✔ `https://maps.google.com/?q=lat,lng` — saf `<a>` |
| e2e | **174/174 PASS** · deploy v177 |

### Sipariş kartı teması (2026-11-27, v178–v179)

| Öğe | Sonuç |
|---|---|
| Başlık kartı | ✔ çerçeveli blok · restoran adı 17px bold + sağda durum |
| Çipler | ✔ **ÖDEME** amber `#f0a020` · **BÖLGE** yeşil `#3ecf8e` (etiket + değer) |
| Alan listesi | ✔ Sipariş no · Yetkili · Kabul · Alım · Teslim · Mesafe · Paket ücreti · Ödeme (hakediş) · Durum · Kurye · **Restoran konumu (mavi kesikli)** · Restoran notu · Kurye notu |
| Butonlar | ✔ `Km gir`/`Teslim ettim` (tam) · `Restoranı Ara · ⇄ Aktar · Paketi iptal et` · `Çıkış` |
| **Harita aç butonu** | ✔ **kaldırıldı** (yalnız 📍 Haritada aç linki) |
| e2e | **174/174 PASS** · deploy v179 |

### Kart butonlarına kenarlık (2026-11-27, v180)

| Buton | Kenarlık |
|---|---|
| Restoranı Ara | ✔ `1px rgba(148,163,184,.45)` |
| ⇄ Aktar | ✔ aynı |
| Paketi iptal et | ✔ aynı (kırmızı yazı korunuyor) |

Zemin `var(--card)`, aktifken `var(--el)`. e2e **174/174** · deploy v180.

### Restoran kartı açılmıyordu (2026-11-27, v181)

| Sorun | Neden | Çözüm |
|---|---|---|
| Paketlerim'de satıra basınca kart açılmıyordu | `restPkgSheet` içinde `duzenlenebilir` **tanımsız** (v173'te eklenen konum satırı) → `ReferenceError` | `!p.cancelled_at && !p.delivered_at` |
| Restoran/yönetici kartı teması | eski başlık düzeni | Kurye kartıyla aynı: çerçeveli başlık + **ÖDEME/BÖLGE çipleri** |

Doğrulama: kart açılıyor (`SİPARİŞ KARTI` + çipler) · konsolda hata yok · e2e **174/174** · deploy v181.

### Kapanış (27.11 · kart turu, v163–v181)

| Tur | Sürüm | Özet |
|---|---|---|
| QR geri sayımı | v163 | 10 sn → **5 sn** |
| (+) Paket Ekle | v164 | QR Okut / Kod Gir + **tuş takımı**; bekleyen kodlar **benzersiz** (partial unique index) |
| Header butonu | v165-166 | 34 px **gerçek daire** (min-height tuzağı) |
| km anlık tutar | v167 | Onayla/Güncelle sonrası **sayfa yenilemeden** |
| Harita/konum | v168-177 | konum alanı · `📍 Haritada aç` (saf https) · **Harita aç butonu kaldırıldı** (ERR_UNKNOWN_URL_SCHEME) · mavi kesikli kutu |
| Kart teması | v178-181 | çerçeveli başlık + **ÖDEME/BÖLGE çipleri** · 3 sütun alt butonlar (kenarlıklı) · **`duzenlenebilir` hatası düzeltildi** |
| **Toplam kalite** | — | ruff ✅ · Python **382/382** ✅ · tsc ✅ · e2e **174/174** ✅ · canlı `67de93a4` (v181) |

### Yönetici menüsü sağ alt (2026-11-27, v182–v184)

| Kontrol | Sonuç |
|---|---|
| Üstteki `☰` | ✔ kaldırıldı (mobil) |
| FAB | ✔ sağ alt, 52 px yuvarlak, marka rengi |
| Panel konumu | ✔ sağ alt (`sag:27px`, `alt:78px`), genişlik 320, yükseklik **içerik kadar** (218 px) |
| İçerik | ✔ 2 sütun sayfalar + **2×2 aksiyon** (Sistem · Profil · Yenile · Çıkış) |
| Masaüstü | ✔ sol sabit menü korunuyor (≥900px) |
| e2e | **177/177 PASS** · deploy `20248750` (v184) |

### Yönetici menüsü: sağdan panel (2026-11-27, v185–v187)

| Kontrol | Sonuç |
|---|---|
| Panel konumu | ✔ sağ kenar (`panelGenislik=320`, `height=479` tam boy) |
| Animasyon | ✔ `translateX(105%) → 0` (0,22 s) |
| İçerik | ✔ 2 sütun sayfalar üstte, **2×2 aksiyonlar en altta** (`altAksiyonAlt=15px`) |
| FAB | ✔ kapalıyken görünür (opaklık 1), açıkken **gizli** (0) |
| Kapatma | ✔ scrim'e dokununca kapanır |
| Masaüstü | ✔ sol sabit menü korunuyor |
| e2e | **177/177 PASS** · deploy v187 |

### Restoran Paketlerim kartı + kurye arama (2026-11-27, v188–v189)

| Öğe | Sonuç |
|---|---|
| Satır düzeni | ✔ `[Bölge] … [Durum]` · ayırıcı · `[Ödeme] … [27.11.26 · 21:53 / 842 dk]` |
| Talep no | ✔ satırdan kaldırıldı (kartta “Sipariş no” olarak duruyor) |
| Oluşturma tarihi | ✔ `dd.MM.yy · HH:mm` (havuza düşme zamanı = `batch.created_at`) |
| Kurye satırı | ✔ çerçeveli kutu + **☎ Ara** → `tel:05550001122` |
| Kapsam | ✔ **Ara yalnız restoran panelinde** (kurye kartında düz metin) |
| e2e | **180/180 PASS** · deploy `ab4b6c6a` (v189) |

### Kart: MESAFE / ÜCRET / KURYE kutuları (2026-11-27, v190–v193)

| Kontrol | Sonuç |
|---|---|
| Restoran kartı | ✔ başlık + çipler + `MESAFE —` · `ÜCRET —` · `KURYE Boş Kurye ☎ Ara` |
| Kurye kartı | ✔ `MESAFE ✎ 7 km` · `ÜCRET 300 TL` (2 kutu) — aynı görünüm |
| Mesafe düzenleme | ✔ ✎ → km penceresi (teslim edilene kadar) |
| Kutu yükseklikleri | ✔ ikisi de **57 px** (global `min-height:44px` tuzağı çözüldü) |
| Alan listesi | ✔ Mesafe/Ücret/Kurye mükerrer satırları kaldırıldı |
| e2e | **180/180 PASS** · deploy `f47ae0cc` (v193) |

### Rapor: Paket / Ödeme sekmeleri (2026-11-27, v194)

| Kontrol | Sonuç |
|---|---|
| Üst sekmeler | ✔ **Paket** · **Ödeme** (eski “Genel” kaldırıldı) |
| İç sekmeler | ✔ Bugün / Genel (Paket içinde taşındı) |
| Yenileme | ✔ otomatik yok · **↻ Raporu güncelle** düğmesi (ilk açılış + elle) |
| Ödeme kartları | ✔ Paket **46** · Toplam tutar **700 TL** · Ödendi **1** · Ödenmedi **3** · Kalan **510 TL** |
| Kurye bazlı | ✔ `Test Kurye 2 paket · 270 TL · 0/2 ödendi` · `Kaos Kurye … ✔ Ödendi` |
| Ödenmeyen liste | ✔ paket + kurye + tarih + tutar |
| Tutarlılık | ✔ ödenen + ödenmeyen = teslim |
| e2e | **187/187 PASS** · deploy `857d316a` (v194) |

### Bölgeler: Sistem sekmesi + senkron (2026-11-27, v195)

| Kontrol | Sonuç |
|---|---|
| Yönetici | ✔ **Sistem → Bölgeler** sekmesi (Ekle · ▲▼ · ✕) · menüden kaldırıldı |
| Restoran | ✔ **Sistem → Bölgeler** salt okunur liste (1. Ataşehir …) |
| Kurye | ✔ aynı sekme |
| Senkron | ✔ liste `settings.regions`'tan gelir (yönetici düzenlemesi anında yansır) |
| e2e | **191/191 PASS** · deploy `ed980037` (v195) |

### Bölgeler: otomatik kayıt + senkron testi (2026-11-27, v196)

| İşlem | Davranış | Sunucu çağrısı |
|---|---|---|
| **Ekle** | anında kaydedilir | `POST /api/yonetim/bolge {action:add}` |
| **✕ Sil** | anında kaydedilir | `POST … {action:del}` |
| **▲▼ Sırala** | her taşımada kaydedilir | `POST /api/yonetim/bolge-sirala` |

| Test | Sonuç |
|---|---|
| Bölge ekle → yönetici listesi | ✔ |
| Restoran `Sistem` listesi | ✔ aynı bölgeyi görüyor |
| Kurye `Sistem` listesi | ✔ |
| Silme senkronu | ✔ her iki taraftan da düştü |
| e2e | **195/195 PASS** · deploy v196 |

### Kapanış (27.11 · Bölgeler + onay, v195–v197)

| Tur | Sürüm | Özet |
|---|---|---|
| Bölgeler → Sistem | v195 | yönetici sekmesi (ekle/sil/sırala) + restoran/kurye salt okunur senkron |
| Otomatik kayıt notu | v196 | ekranda “Değişiklikler otomatik kaydedilir” + senkron e2e |
| **Silme onayı** | v197 | **“Bölgeyi sil — <ad> silinsin mi?” · Hayır / Evet, sil** |
| Rapor | v194 | **Paket / Ödeme** sekmeleri · ödeme analizi (kurye bazlı + ödenmeyenler) · `↻ Raporu güncelle` |
| **Toplam kalite** | — | ruff ✅ · Python **382/382** ✅ · tsc ✅ · e2e **196/196** ✅ · canlı `06463ba7` (v197) |

### Destek + yönetici yönetimi (2026-11-27, v199)

| Kontrol | Sonuç |
|---|---|
| Profil sekmeleri | ✔ **Yöneticiler** · **Şifre** |
| Yönetici ekle | ✔ ad soyad + telefon → kart + 4 haneli PIN bildirimi |
| Kart listesi | ✔ avatar baş harf · ad · telefon · **📞 Ara** · ✕ (onaylı) · “siz” rozeti |
| Mükerrer telefon | ✔ **409** (aynı numarayla ikinci yönetici yok) |
| Yetki | ✔ restoran `POST /yonetim/yonetici` → **403** |
| Kendini silme | ✔ **422** · son yönetici **409** |
| Destek sayfası (restoran) | ✔ yönetici kartları + Ara · 403 yok |
| Destek sayfası (kurye) | ✔ aynı liste |
| Senkron | ✔ ekleme/silme anında iki panelde de yansır |
| e2e | **208/208 PASS** · deploy `db377fd7` (v199) |

### Rapor tasarımı (2026-11-27, v200–v203)

| Kontrol | Sonuç |
|---|---|
| Süre kartları | ✔ kaldırıldı (3 kart: paket · toplam km · paket/km) |
| Dönem etiketi | ✔ `BUGÜN` / `SON 30 GÜN` / `TÜM ZAMANLAR` |
| Yenile | ✔ ↻ ikon düğmesi (34×34) · otomatik yenileme yok |
| Bugün | ✔ aralık filtresi **yok** |
| Genel | ✔ **Son 30 gün** (varsayılan) / **Tüm zamanlar** |
| Bölge grafiği | ✔ yatay çubuk: 1. sıra yeşil, kalanlar mavi, 0 adet boş çubuk |
| Sıralama | ✔ adet azalan (`[35, 6, 3, 2, 0]`) |
| `range=30` | ✔ yeni kapsam; 30 gün ≤ tüm zamanlar |
| **BUG** | `odenmeyenler` ↔ `odemmeyenler` yazım hatası (Ödeme sekmesi çöküyordu) → düzeltildi |
| e2e | **216/216 PASS** · deploy `91b4d242` (v203) |

### Hafıza kapanışı (27.11.2026)

| Alan | Değer |
|---|---|
| Canlı sürüm | `91b4d242` · asset **v203** |
| e2e | **216/216 PASS** (`python3 tests-e2e/akis.py`) |
| Python | **382/382** (`python3 -m unittest discover -s tests`) |
| Tip kontrolü | `cd cf && ./node_modules/.bin/tsc --noEmit` ✅ |
| Lint | `ruff check .` ✅ |
| Kapsam | Rapor tasarımı (Paket/Ödeme · Bugün/Genel · çubuk grafik) · Destek + yönetici ekleme · Bölgeler → Sistem · bölge silme onayı · kart teması |
| Sıradaki | PackOn Express Faz 2 (Süper Admin paneli) |

### Cacheleme prosedürü (27.11.2026, v204)

| Kontrol | Yerel | Canlı |
|---|---|---|
| HTML `cache-control` | `no-store, max-age=0` ✔ | `no-store, max-age=0` ✔ |
| `app.js?v=204` | `public, max-age=31536000, immutable` ✔ | aynı ✔ |
| `styles.css` | immutable ✔ | — |
| `vendor/telegram-web-app.js?v=1` | immutable ✔ | aynı ✔ |
| API `/api/oturum` | `no-store` ✔ | — |
| Tüm asset'ler `?v=` ile | ✔ (0 sürümsüz çağrı) | ✔ |

**Sürüm sigortası (`tools/surum-kontrol.py`) — 4 senaryo denendi**

| Senaryo | Beklenen | Sonuç |
|---|---|---|
| İçerik değişti, sürüm aynı | HATA | ✔ `theme.js: İÇERİK DEĞİŞTİ ama sürüm artırılmadı` |
| Sürüm artırıldı, mühür eski | HATA | ✔ `sürüm mühürü uyuşmuyor: HTML v204 · mühür v203` |
| Mühürlendi | TEMİZ | ✔ `SÜRÜM SİGORTASI TEMİZ · v204 · 9 dosya` |
| `?v=` olmadan çağrı | HATA | ✔ (vendor/telegram-web-app.js yakalandı → `?v=1` eklendi) |

**e2e:** 223/223 PASS (yeni **CACHE** senaryosu, 7 kontrol) · deploy `8457bd17` · asset `v204`

### Kapsamlı test turu · 1. blok (27.11.2026)

**Cron akışları — `tests-e2e/cron.py` (ilk kez test edildi) · 9/9**

| Test | Sonuç |
|---|---|
| Cron tetiği (`/__scheduled`) | ✔ HTTP 200 |
| Süresi geçen teklif → `expired` | ✔ |
| Bildirim kuyruğu: 8. denemede `dead` | ✔ `tries=8`, `last_error=Telegram 401` |
| Bekleyen paket uyarısı (`last_wait_warn`) | ✔ |
| 20 dk bekleyen pakete otomatik teklif | ✔ `courier=910004` |
| Süresi geçen atama kodu süpürme | ✔ `expired` |
| İki kez tetikleme → çift kayıt yok | ✔ `1 → 1` |

**Tutarlılık denetçisi — `tools/tutarlilik.py`**

| İnvaryant | Yerel | Canlı |
|---|---|---|
| Öksüz paket | 0 ✔ | 0 ✔ |
| Teslim + iptal çelişkisi | 0 ✔ | 0 ✔ |
| Teslimde ücret yok/negatif | 0 ✔ | 0 ✔ |
| Bayat bekleyen atama kodu | **598 → 0** (fix sonrası) | **4 → 0** (cron süpürdü) |
| Sahipsiz bildirim kuyruğu | 0 ✔ | 0 ✔ |
| Kuryeden düşmüş işaretli paket | 0 ✔ | 0 ✔ |

**Bulunan gerçek hata (canlı veri):** `assign_codes` içinde süresi geçen kayıtlar hiç kapatılmıyordu.
Partial UNIQUE index yalnız `state='pending'` satırları kapsadığı için bayat kayıtlar **4 haneli kod havuzunu kalıcı işgal ediyordu**.
Düzeltme: `assign.expireClaims()` → cron `tick` başında + `openClaim` başında süpürme. Canlı D1'de 4 kayıt temizlendi (doğrulandı).

**Gün sonu mutabakat senaryosu — `akis.py`**

| Test | Sonuç |
|---|---|
| DB teslim sayısı | ✔ 14 |
| Ödeme toplamı = DB toplamı | ✔ `2800 = 2800` |
| Kurye bazlı toplam = genel toplam | ✔ `2800 = 2800` |
| Ödenen + ödenmeyen = teslim | ✔ `14 = 14` |
| Rapor cirosu = DB | ✔ `2800 = 2800` |
| Ödeme işaretlenince kalan düşer | ✔ `2560 → 1150` |

**e2e:** 231/231 PASS · deploy `f50721af` · asset `v204`

### Kapsamlı test turu · 2. blok — yoğun saat (27.11.2026)

**`tests-e2e/yogun.py` · 15/15 PASS** (9 kurye, 20 paket, eşzamanlı kabul)

| Test | Sonuç |
|---|---|
| 20 paketlik sipariş (2×10, tek sipariş limiti 10) | ✔ |
| Havuzda 20 paket | ✔ |
| Eşzamanlı kabul (4 paralel) | ✔ `[3,3,0,0,3,3,0,3,3]` |
| Paket kaybı yok | ✔ `18 + 2` |
| Atanan = kabul sayısı | ✔ `18 vs 18` |
| Aynı paket iki kez kayıtlı değil | ✔ `[]` |
| Atananların tamamı teslim | ✔ `18 / 18` |
| **Ücret tarifeye birebir** | ✔ **0 hata** (km 2/3/4/5/7/9/12/15) |
| Kurye başına kapasite aşılmadı | ✔ ≤ 3 |
| İkinci teslim reddedildi | ✔ HTTP 409 |

**Bulunan 2 saha hatası (ikisi de canlıya çıkacaktı)**

1. **Havuz 100+ pakette 500** — `apidto.statesFor` tek sorguda her paket id'sini parametre olarak bağlıyordu.
   D1 sınırı **100 bağlı değişken**; havuz 100'ü geçince `D1_ERROR: too many SQL variables`, kurye ekranı komple 500.
   *Düzeltme:* 90'lık parçalar + claim/transfer ayrı sorgular (`STATE_CHUNK`).
2. **Toplu kabulde boş dönme** — `accept.takePackages` aday listesini **kesme (slice)** yapıp sonra boşta olanları süzüyordu.
   İlk N paket başka kurye tarafından alınmışsa kurye "Alınabilecek paket yok" alıyordu (havuzda paket varken).
   *Düzeltme:* kesmeden önce `courier IS NULL …` süzgeci; atomik `UPDATE … WHERE courier IS NULL` korundu.

**Doğrulama zinciri:** e2e 231/231 · cron 9/9 · yoğun 15/15 · tutarlılık (yerel + canlı) TEMİZ · deploy `ff9b90f0`

### Yayın prosedürü + staging (28.11.2026, v205)

| Kontrol | Sonuç |
|---|---|
| Staging D1 oluşturma | ✔ `kurye-db-staging` · `824a5a25-1a3a-41d9-bbd1-0a240069d80b` |
| Staging şema | ✔ `schema.sql` uygulandı |
| Staging deploy | ✔ `telegram-kurye-botu-staging.packonexpress.workers.dev` |
| Staging smoke | ✔ `/`, `/admin`, `/saglik` = 200 · HTML `no-store` · asset `immutable` |
| **Rollback provası (staging)** | ✔ `21cffbec…` sürümüne dönüş → `/saglik` 200 |
| `yayin.sh --staging` | ✔ 5 adım, "BİTTİ (yalnız staging)" |
| `yayin.sh --hizli` (tam) | ✔ staging smoke → canlı deploy `9a678b16` → canlı smoke 2/2 200 |
| "staging bozuksa canlıya çıkma" | ✔ kod: `dur "staging smoke başarısız — CANLIYA ÇIKILMADI"` |
| Sürüm sigortası entegrasyonu | ✔ adım 0'da `surum-kontrol.py` (v205 mühürlü) |

### Saha ekranı (28.11.2026, v206–v207)

**Uçlar**

| Uç | İçerik |
|---|---|
| `GET /api/yonetim/saha` | kurye on/meşgul/off · havuzda bekleyen · geciken · ödenmeyen (adet+TL) · bugün paket/teslim/iptal/hakediş · geciken/havuz/kurye listeleri |
| `GET /api/yonetim/gun-sonu?date=` | manuel özet: paket, teslim, iptal, km, ort. süre, hakediş, ödenen, ödenmeyen + kurye bazlı + bölge |
| `POST /api/yonetim/gun-sonu/gonder` | özeti Telegram'a gönderir (kuyruk üzerinden) |

**Arayüz**

| Kontrol | Sonuç |
|---|---|
| Menü adı | ✔ **Saha** (Anasayfa kaldırıldı) |
| Sekmeler | ✔ **Canlı saha** · **Gün sonu** |
| Canlı saha KPI'ları | ✔ `22 / 1 / 0` kurye · `90` havuz · `12` geciken · `25.280 TL` ödenmeyen · `170` paket · `96` teslim · `6` iptal · `25.810 TL` hakediş |
| Listeler | ✔ GECİKEN (12) · HAVUZDA BEKLEYEN (90) · KURYE DURUMU (23) · satıra dokun → sipariş kartı |
| Gün sonu | ✔ `Özet al` → 158 paket · 96 teslim · 443,5 km · 338 dk · 25.810 TL hakediş · 1.350 ödenen · 24.460 ödenmeyen · 11 kurye satırı · bölge dağılımı |
| Yenileme | ✔ yalnız **↻** (otomatik yok) |
| Yetki | ✔ restoran/kurye → **403** |

**e2e:** SAHA senaryosu **20 test** · toplam **251/251 PASS** · cron 9/9 · tutarlılık TEMİZ · deploy `a521bafb` (v207)

### Hesap tutarlılığı (28.11.2026, v209)

**Kullanıcının bildirdiği tutarsızlık (canlı veri, restoran 7002)**

| Kart | Önce görünen | Gerçek | Açıklama |
|---|---|---|---|
| Paket | 34 | 34 | ✔ toplam paket |
| Ödendi | 19 | 19 | ✔ |
| Ödenmedi | 4 | 4 | ✔ (**teslim edilmiş** ama ödenmemiş) |
| Kalan TL | — | **670 TL** | 4 paketin hakedişi |

34 − 19 = **15 paket** geri kalan, ama bunların **11'i iptal** edilmiş → ödeme doğurmaz.
Bu yüzden ekran artık **iki tutarlı satır** gösteriyor: `34 = teslim 23 + iptal 11` ve `19 + 4 = teslim 23`.

**Paket/Km hatası (düzeltildi)**

| | Formül | Sonuç (7002) |
|---|---|---|
| Eski | toplam km ÷ **km girilmiş** paket (25) | 8,7 km ❌ |
| Yeni | toplam km ÷ **toplam** paket (34) | **6,4 km** ✔ |

**e2e (8 yeni tutarlılık testi)**

| Test | Sonuç |
|---|---|
| `paket_km = toplam km / toplam paket` | ✔ |
| `ödenen + ödenmedi = teslim` | ✔ |
| `teslim + iptal ≤ paket` | ✔ |
| `kalan TL = toplam − ödenen` | ✔ |
| `kurye kalan toplamı = kalan TL` | ✔ |
| `kurye tutar toplamı = toplam TL` | ✔ |
| Ödeme tiplerinde **Online** var / Ödendi yok | ✔ |

**e2e:** 259/259 PASS · deploy `1d7253a2` (v209) · canlı migrasyon: 9 paket `Ödendi → Online`

### Rapor filtreleri + kurye ödeme dökümü (28.11.2026, v210–v211)

| Kontrol | Sonuç |
|---|---|
| Filtre çubuğu | ✔ `⚙ Filtre` + seçili aralık (`Tüm zamanlar`) + **✕** (filtre varsa) + **↻** |
| Filtre sheet | ✔ başlık **Filtre · Paket / Ödeme**, **ZAMAN** etiketi, 5 seçenek, **Uygula** |
| Aralıklar | ✔ Bugün · Bu hafta (pazartesi) · Bu ay · Tüm zamanlar · **Aralık seç** (from/to) |
| Sunucu | ✔ `aralikCoz` TR gün sınırları · yanıtta `aralik.etiket` |
| Ödeme kartları | ✔ Paket(=teslim) 88 · Ödendi 1 · Ödenmedi 87 · Toplam 24.200 TL · Kalan 24.010 TL |
| Kurye kartı | ✔ `Boş Kurye › 0/25 ödendi · 25 ödenmedi · 4.930 TL` |
| Kurye dökümü | ✔ kartlar (25/0/25 · 4.930 TL · 4.930 TL) + **Ödenmeyen (25) / Tümü (25)** + paket listesi (`#910227-5 · 28/11 16:22 · 840 TL · Ödenmedi`) |
| Yetki | ✔ kurye → **403** |

**e2e:** 277/277 PASS (RAPOR FİLTRE senaryosu: 18 test) · cron 9/9 · tutarlılık TEMİZ · deploy `39645022` (v211)

### İptal hakedişi + kapsam farkı (28.11.2026, v212)

**Kullanıcının bildirdiği tutarsızlık:** kurye panelinde 5 ödenmeyen, restoran raporunda aynı kurye için 3.

| Kontrol | Sonuç |
|---|---|
| Kurye 9268711533 · ödenmemiş (teslim) | Burger House **3** + Pilot **1** + Pizza Locale **1** = **5** ✔ |
| Restoran (Burger House) raporu | **3** ✔ (yalnız kendi paketleri) |
| Teşhis | hesap hatası **değil**, **kapsam farkı** (global vs restoran bazlı) → döküm sayfasına “Yalnız bu restoranın paketleri” notu eklendi |

**Bulunan gerçek para açığı:** iptal olup hakedişi olan paketler (`courier_fee>0`, `delivered_at IS NULL`) **hiçbir ödeme ekranında yoktu** (canlıda 2 paket / 240 TL).

| Düzeltme | Etki |
|---|---|
| `/restoran/odemeler` | teslim + **iptal hakedişi** = ödeme tabanı · `iptal_hakedis`, `iptal_hakedis_tl`, `odenmeyenler.tur` |
| `/restoran/odemeler/kurye` | iptal hakedişleri listede (`tur: iptal`) |
| `/kazanc` | `iptal_adet`, `iptal_tl` + liste (durum: “İptal (hakediş)”) |
| `/restoran/rapor` | `ciro_tl` ödeme tabanıyla aynı |

**e2e (6 yeni test):** iptal hakedişi oluşuyor · ödeme özetinde · tutar > 0 · ödenmeyenler listesinde (`tur=iptal`) · kurye kazancında adet/tutar.

**Toplam:** e2e **285/285** · cron 9/9 · tutarlılık TEMİZ · deploy `fbc457dc` (v212)

### İptal hakediş kuralları metni (28.11.2026, v213)

| Kontrol | Sonuç |
|---|---|
| Yönetici **Sistem → Kurallar** | ✔ “İptal durumları (paket iptali + 10 dk hakediş kuralı)” alanı düzenlenebilir |
| Metin içeriği | ✔ **alınmadı → 0** · **<10 dk → 0** · **10+ dk → taban** · **kapıda iptal → tam hakediş** |
| Alt not | ✔ “hakediş koddan hesaplanır: … 10+ dk → taban ücret **120 TL**” (tarifeden okunur) |
| Yeni kurulum | ✔ `RULE_DEFAULTS.rule_iptal` güncellendi |
| Canlı mevcut kurulum | ✔ `settings.rule_iptal` migrate edildi (633 → 962 karakter, `changes: 1`) |
| Kod uyumu | ✔ `ops.cancelEarning`: alınmadı 0 · <10 dk 0 · 10+ dk `tariff[0]` · kurye iptali tam |
| e2e | ✔ 4 metin testi · **289/289 PASS** · deploy `f8fdf0c8` (v213) |

### Toplu "ödendi" işaretleme (28.11.2026, v214)

| Kontrol | Sonuç |
|---|---|
| Restoran kurye dökümü | ✔ “✔ Tümünü ödendi işaretle (2) · 300 TL” → tıklayınca kartlar 33/33/0, Kalan 0 TL, rapor yenilendi |
| Yönetici Ödemeler | ✔ “✔ Tümünü ödendi işaretle (N)” + onay (“Hayır / Evet, işaretle”) |
| Uçlar | ✔ `POST /api/restoran/odeme` · `POST /api/yonetim/odeme` |
| Kapsam | ✔ ödeme konusu = teslim + iptal hakedişi · yalnız ödenmemiş → **idempotent** (2. çağrı `count=0`) |
| Owner izolasyonu | ✔ restoran2 “all” dese bile başka restoranın ödemesi değişmiyor (`3 → 3`) |
| Seçimsiz istek | ✔ **422** |
| Yetki | ✔ kurye → restoran ucu **403** · restoran → yönetici ucu **403** |

**e2e:** 299/299 PASS (TOPLU ÖDEME senaryosu: 10 test) · cron 9/9 · tutarlılık TEMİZ · deploy `485143a9` (v214)

### Kesintisiz saha + bakım modu (29.11.2026, v215–v216)

**Geri yükleme tatbikatı — `tools/geri-yukle.sh --tatbikat`**

| Adım | Sonuç |
|---|---|
| Export (canlı D1) | ✔ 4 sn · 80 KB |
| Import (geçici D1) | ✔ 6 sn |
| Doğrulama | ✔ `hesap 11 · paket 50 · sipariş 35` **birebir aynı** |
| **RTO** | ✔ **≈ 18 sn** (hedef ≤ 900 sn) |
| Time Travel | ✔ `d1 time-travel info` bookmark · 30 gün · `restore --bookmark/--timestamp` |

**Bakım modu (`MAINTENANCE=1`)**

| Kontrol | Sonuç |
|---|---|
| `/saglik` | ✔ 200 `{"ok":true,"maintenance":true}` |
| `/api/oturum` | ✔ **503** `{"code":"maintenance"}` + `retry-after: 60` |
| `/` (HTML) | ✔ **200** (arayüz açık) |
| Mini App | ✔ “🛠 Kısa bakım” ekranı + “Bekleyen işlemleriniz kaybolmaz” + **Tekrar dene** |
| Normal mod | ✔ `maintenance:false` (e2e kontrolü) |

**İzleme:** `izleme.yml` → `*/5` (5 dk) + `yedek-tazelik` job (son artifact > 26 saat → Telegram).

**e2e:** 299/299 · deploy `104eed51` (v216)

### Optimizasyonlar (29.11.2026, v217)

**İndeks denetimi — `EXPLAIN QUERY PLAN` (canlı D1)**

| Sorgu | Önce | Sonra |
|---|---|---|
| Ödeme/tahsilat sayacı (`delivered + payment_received`) | `SCAN packages` | `SEARCH packages USING INDEX packages_odeme` (50 satırda SQLite yine scan seçer; 300 bin satırda indeks) |
| `package_events` budama (`at<?`) | `SCAN` | ✔ `SEARCH ... USING INDEX package_events_at` |
| Rapor (owner + created_at) | ✔ `COVERING INDEX batches_by_owner` | aynı |
| Havuz / aktif paketler | ✔ `packages_by_courier` | aynı |
| Bildirim kuyruğu | ✔ `notify_outbox_durum` | aynı |

**Budama (cron, saatte 1)** — `tests-e2e/cron.py` · 13/13

| Test | Sonuç |
|---|---|
| 100 günlük `package_events` silindi | ✔ |
| 100 günlük `app_logs` silindi | ✔ |
| `last_prune` işareti yazıldı | ✔ |
| **Canlıda çalıştı** | ✔ `last_prune = 2026-11-29 11:38:41` |

**Kota raporu — `tools/kota-raporu.py --canli`**
```
paket 50 · sipariş 35 · hesap 11 · package_events 31 · idempotency 32
Son 7 gün → paket 50 · teslim 39 · iptal 11
Bildirim kuyruğu: yeni 0 · ölü 0 · Tüm eşikler normal
```

**Adaptif yoklama** — iş varken 10 sn / boşta 30 sn / sekme gizli → dur (e2e yüzey testi).

**Minify kararı:** `npx esbuild app.js --minify` → 153.750 → 109.057 bayt (**%29**). Immutable cache + brotli sonrası gerçek kazanç ~%10, buna karşılık saha hata ayıklaması zorlaşır → **uygulanmadı** (ölçüm kayıtlı).

**e2e:** 304/304 · cron 13/13 · tutarlılık TEMİZ · deploy `22dea231` (v217)

### Otomatik yedek — ikinci depo (29.11.2026)

| Kontrol | Sonuç |
|---|---|
| Yeni hesap/depo | ✔ `packonexpress/Telegram-App--kurye-yedek` · **private** |
| Token | ✔ classic PAT (`repo`) · yalnız bu depoya yazma · `~/.pi/packone-yedek-token` (600) |
| Secret'lar | ✔ `YEDEK_REPO`, `YEDEK_REPO_TOKEN` bu depoya eklendi |
| Zamanlama | ✔ `0 0,8,16 * * *` → **03:00 · 11:00 · 19:00 TR** |
| Workflow | ✔ `D1 yedegi (gunde 3)` — run `46248336606` **success** (26 sn) |
| Yükleme | ✔ depoda `kurye-20261129-0937.sql` (77.925 bayt) + elle alınan `…-1236.sql` |
| Saklama | ✔ son 30 dosya (eskiler API ile silinir) |
| Geri yükleme | ✔ `wrangler d1 execute --file` (tatbikat RTO ≈ 18 sn) |
| Doküman | ✔ `docs/Yedek-ve-Geri-Yukleme.md` |

### Bilgi + Bakım/Yedek sayfası (29.11.2026, v218–v219)

| Kontrol | Sonuç |
|---|---|
| Menü | ✔ **Bakım/Yedek** (🛠) · **Bilgi** (ℹ) · Sistem · Profil |
| Bakım/Yedek sekmeleri | ✔ **Yedekler** · **Bilgi** |
| Bakım anahtarı | ✔ “Kapalı — sistem normal çalışıyor” + **Aç** → açılınca “AÇIK … kuyruk korunur” + **Kapat** |
| Bakım etkisi | ✔ `/api/oturum` **503** `code:maintenance` · `/saglik` `maintenance:true` · HTML 200 |
| Anahtar istisnası | ✔ bakım açıkken `GET/POST /api/yonetim/bakim` çalışır (panelden kapatılabiliyor) |
| Bilgi sayfası | ✔ 10 kart · 41 satır: Sistem · Alan adları · Worker · D1 · Yedekleme · Bot · Depolar · Limitler · Bağımlılıklar · Geri dönüş |
| Veri | ✔ `205 paket · 72 sipariş · 38 hesap (23 kurye · 10 restoran)` |
| Yetki | ✔ restoran/kurye → `/api/yonetim/bilgi` **403** |
| e2e | **317/317** · cron 13/13 · tutarlılık TEMİZ · deploy `74904ac0` (v219) |

### Yedekten geri yükleme (29.11.2026, v220)

| Kontrol | Sonuç |
|---|---|
| Canlı `GET /api/yonetim/yedekler` | ✔ 3 yedek listelendi (76 KB · 12:36 / 09:47 / 09:37) |
| `POST .../geri-yukle` bakım **kapalı** | ✔ **409** `maintenance_required` (“Önce bakım modunu açın”) |
| Yetki | ✔ yönetici dışı erişim engelli |
| Workflow tetikleme (geçersiz dosya testi) | ✔ GitHub Actions **çalıştı**, “Yedek indirilemedi (404)” ile durdu → **veriye dokunmadı** |
| Workflow adımları | güvenlik yedeği → bakım modu → DROP → import → bakım kapat → smoke → Telegram |
| Not | Bu test bilinçli başarısızdı; GitHub “başarısız” e-postası bundan/26.11 kurulum denemesinden gelir. **Yedek workflow'unun son 8 çalışması başarılı.** |

### Geri yükleme UX (29.11.2026, v221)

| Senaryo | Beklenen | Sonuç |
|---|---|---|
| Bakım **kapalı** + “Geri yükle” | “Önce bakım modu açılmalı” açıklaması + [Vazgeç] [Bakımı aç ve devam et] | ✔ |
| “Bakımı aç ve devam et” | bakım açılır, onay penceresi gelir, liste tazelenir | ✔ |
| Onay penceresi (boş) | “Geri yükle” **pasif**, ipucu: “buton, onay metni yazılınca etkinleşir” | ✔ |
| `GERI-YUKLE` yazılınca | buton etkin, ipucu yeşil “Onay alındı” | ✔ |
| Eski davranış | “onay metni hatalı” toast'ı | **kaldırıldı** |
| e2e | 319/319 · cron 13/13 · deploy `5a53a4f1` (v221) | ✔ |

### GERÇEK geri yükleme provası (29.11.2026, v221–v224)

| Adım | Sonuç |
|---|---|
| Panel → Bakım/Yedek → bakım aç | ✔ `/api/oturum` 503 · `/saglik` `maintenance:true` |
| Yedek seçimi | ✔ `kurye-20261129-1236.sql` (en yeni) |
| Tetikleme (`POST /api/yonetim/yedek/geri-yukle`) | ✔ `{"ok":true}` → Actions run `46255203179` |
| Workflow adımları | ✔ 12/12 success: yedek indir → **güvenlik yedeği** → bakım aç → **FK-güvenli DROP (47 tablo)** → import → bakım kapat → smoke → Telegram |
| Süre | ✔ ~1 dk (11:01:59 → success) |
| `/saglik` sonrası | ✔ `{"ok":true,"accounts":11,"maintenance":false}` |
| Sayımlar | ✔ `11 hesap · 50 paket · 35 sipariş · 49 tablo` |
| Tutarlılık | ✔ 6/6 invaryant TEMİZ |
| Panel durumu | ✔ `Actions: completed/success` + log bağlantısı |

**Yol boyunca düzeltilen 3 tuzak:** (1) `FOREIGN KEY constraint failed` → DROP sırası çocuktan ebeveyne (otomatik topolojik sıra), (2) `table sqlite_sequence may not be dropped` → DROP yerine `DELETE FROM sqlite_sequence`, (3) bakım modu kilitlenmesi → `giris/oturum/bakim/yedek*` istisnaları.

### Zamana dönüş (Time Travel) + saklama ayarı (29.11.2026, v225–v226)

| Kontrol | Sonuç |
|---|---|
| Panel bloğu | ✔ ⚡ Cloudflare · zamana dönüş · **1 / 3 / 5 / 10 / 15 / 30 dk** + “Belirli an” (datetime) |
| Onay | ✔ metin `ZAMANA-DON` yazılmadan buton pasif · bakım kapalıysa “Önce bakım modu açılmalı” |
| Uçlar | ✔ `POST /api/yonetim/zaman/geri`, `GET /api/yonetim/zaman/durum` (bakımda da erişilebilir) |
| **Gerçek prova** | ✔ hedef `-5 dk` → run `46259889928` **12/12 success** |
| Kanıt (geri sarma) | ✔ TT öncesi yazılan `settings.last_tt` satırı restore sonrası **yok** = DB gerçekten o ana döndü |
| Sonrası | ✔ `/saglik` `{"ok":true,"maintenance":false}` · `11 hesap · 50 paket · 35 sipariş` |
| Saklama ayarı | ✔ `settings.yedek_sakla` · GET/POST `/api/yonetim/yedek/ayar` · **5** (3–30) · yedek workflow'u D1'den okuyor · depoda 4 dosya (5'i geçince silinir) |
| e2e | **322/322** · cron 13/13 · deploy `f4aaa60f` (v226) |

### Parite 1–2: Aktarım akışı + 429 (29.11.2026, v227)

**Aktarım akışı — `akis.py → AKTARIM AKIŞI` (10 test)**

| Test | Sonuç |
|---|---|
| Hedef kurye listesi | ✔ |
| Teklif gönderildi | ✔ |
| Hedef teklifi görüyor (gönderen adı ile) | ✔ |
| **Reddet** → paket havuza döndü | ✔ |
| **Kabul** → paket hedef kuryeye geçti, gönderende kalmadı | ✔ |
| Başkasının/geçersiz teklifi kabul → 409 | ✔ |

**Bildirim paritesi**
| Değişiklik | Kanıt |
|---|---|
| Teklif mesajı artık HTML + detay (restoran/bölge/ödeme/sipariş no + süre) | `apicourier.transferToCourier` → `details()` |
| Kabul edilince **gönderene** bildirim | `accept.transferOfferStep` |
| Süre dolumu: cron `expireTransfers` (satır silinir + gönderene mesaj) | `cron.py → AKTARIM TEKLİFİ SÜRESİ` (2 test) ✔ |

**429 / `retry_after`**
| Yer | Davranış |
|---|---|
| `Bot.kuyrugaAl` | `retry_after + 2 sn` (yoksa 60 sn) |
| `Bot.drainOutbox` | `retry_after` öncelikli, yoksa üstel geri çekilme (1dk→…→12sa) |

**Toplam:** e2e **333/333** · cron **15/15** · tutarlılık TEMİZ · deploy `731a01cd` (v227)

### 🔴 v228 acil düzeltme — `yoklamaGecikme is not defined` (29.11.2026)

| | |
|---|---|
| Belirti | Mini App: **“Bağlantı kurulamadı · yoklamaGecikme is not defined”** (canlı) |
| Kök neden | Adaptif yoklama yardımcısı **`boot()` fonksiyonunun içine** yazılmıştı; `pinGate` ve PIN sonrası yoklama döngüsü aynı fonksiyonu çağırıyor → kapsam dışı |
| Neden test yakalamadı | `node --check` yalnız sözdizimine bakar; kapsam hatası **runtime** |
| Düzeltme | Fonksiyon **modül kapsamına** taşındı (`^  function yoklamaGecikme(`) |
| Yeni test | e2e **statik kapsam testi**: tam 1 kez, 2 boşluk girintiyle tanımlı olmalı |
| Canlı doğrulama | Kurye (`05074459257`) girişi → **Havuz** ekranı açıldı, hata yok, 20 sn yoklama sonrası hâlâ çalışıyor |
| Sürüm | `257d7101` · asset **v228** · e2e **334/334** |

### Parite 3: tek kart görünümü (29.11.2026, v229)

**Ortak alan seti** — `pkFields(p, opts)` · üç rol de aynı sırayı görür:

| # | Alan | Kurye | Restoran | Yönetici |
|---|---|---|---|---|
| 1 | Sipariş no | ✔ | ✔ | ✔ |
| 2 | Yetkili | ✔ | ✔ | ✔ |
| 3 | Oluşturma | ✔ *(yeni)* | ✔ | ✔ |
| 4 | Kabul | ✔ | ✔ | ✔ |
| 5 | Alım | ✔ | ✔ | ✔ |
| 6 | Teslim | ✔ | ✔ | ✔ |
| 7 | İptal | ✔ *(yeni)* | ✔ | ✔ |
| 8 | İptal eden (+gerekçe) | ✔ | ✔ *(yeni)* | ✔ |
| 9 | Durum | ✔ | ✔ *(yeni)* | ✔ *(yeni)* |
| 10 | Hakediş | ✔ | ✔ | ✔ |
| 11 | Restoran konumu | ✔ (açıkken) | ✔ (açıkken) | ✔ |
| 12 | Restoran notu | ✔ | ✔ | ✔ |
| 13 | Kurye notu | ✔ (düzenlenebilir) | ✔ | ✔ |

**Temizlik:** yönetici kartında header'da bulunan **Restoran · Bölge · Ödeme · Mesafe · Paket ücreti** tekrarı kaldırıldı.

**e2e (4 statik test)**

| Test | Sonuç |
|---|---|
| Ortak üretici var ve iki yerde kullanılıyor | ✔ |
| Kurye/restoran kartında 11 ortak alanın tamamı | ✔ |
| Yönetici kartında aynı alanlar | ✔ |
| Yönetici kartında mükerrer alan yok | ✔ |

**Toplam:** e2e **338/338** · cron 15/15 · canlı `eabe7fde` (v229) · kurye girişi canlıda doğrulandı (Havuz, hata yok)

### Kurye iptali → restoran bildirimi + kimlik düzeltmesi (29.11.2026, v230–v231)

| Test | Sonuç |
|---|---|
| Kurye iptal eder | ✔ `cancelled_by = kurye`, `courier_fee` tam ücret |
| Restoran `GET /api/restoran/iptaller` | ✔ 1 bildirim · `by_role = kurye` · kurye adı · `fee = 150` |
| Restoran kartı (TAMAM) | ✔ `POST /api/restoran/iptal-tamam` → bildirim düşer |
| **Liste DTO** | ✔ `cancelled_by_role = kurye`, ad kurye adı (**restoran adı yazmıyor**) |
| Yetki | ✔ kurye → restoran uçları **403** |
| Canlı DTO (geçmiş kayıt) | ✔ `#900045-1 → kurye / Erkan Dursun`; gerçekten restoranın iptal ettiği `#900045-2/3 → restoran / Burger House` |
| Sunum | ✔ kartta **rozet**: `KURYE` / `RESTORAN` / `YÖNETİCİ` + ad + neden |

**Not (veri kanıtı):** Üretimde “Gecikme” ile iptal edilen `#900045-2` ve `#900045-3` kayıtlarında `cancelled_by = 7002` (restoran) görünüyor — yani o iptaller **restoran hesabından** yapılmış. Kuryenin kendi iptali (`#900045-1`) doğru şekilde `kurye` olarak kayıtlı. Yine de karışıklığı bitirmek için DTO savunması + rozet eklendi.

**Toplam:** e2e **348/348** · cron 15/15 · deploy `7a9e6e57` (v231)

### Restoran iptal kartı — neden açılmıyordu (29.11.2026, v232–v234)

| Kök neden | Ayrıntı |
|---|---|
| 1 | `restIptalBildirim()` yalnız `/api/durum` yoklamasının `.then`'i içinde çağrılıyordu — restoran **Sipariş Ekle / Paketlerim / Rapor** sekmelerinde bu yoklama hiç çalışmıyor |
| 2 | `boot()` kendi oturum kurulumunu yapıyor, `startSession()`'ı çağırmıyor → izleyici hiç başlamıyordu (`__riptalWatch` = false ile kanıtlandı) |

| Düzeltme | Sonuç |
|---|---|
| **`startRestIptalWatch()`** bağımsız zamanlayıcı (ilk 1,5 sn + her 25 sn + görünürlük) | ✔ |
| `boot()` içinde de başlatma | ✔ |
| Paketlerim/Rapor açılışında erken kontrol | ✔ |
| Açık pencere varsa bölmez (`UI.sheetOpen()`), TAMAM'a kadar kapanmaz | ✔ |
| e2e | 3 yeni statik test · **351/351** · deploy `ba118887` (v234) |

### Sipariş Ekle kompakt düzen (29.11.2026, v235–v236)

| Öğe | Önce | Sonra |
|---|---|---|
| Bölge / Ödeme satırı | `.prow` 12 px padding (~48 px) | **34 px** (etiket solda 88 px, seçici sağda) |
| Not | 2 satır textarea | **tek satır dashed input** |
| + Paket Ekle | 46 px | **40 px** |
| Eklenen paket satırı | “#1 · bölge · ödeme” + chevron (~44 px) | **çip düzeni**: bölge çipi + renkli ödeme çipi + **✕** + altında ⚡not (~56 px’e kadar) |
| Ödeme renkleri | yok | Nakit amber · Kart mavi · Online yeşil · Yemek Çeki mor · diğer gri |
| Satır silme | yok | ✔ **✕** (dokununca silinir) |

**e2e:** 353/353 (2 yeni statik test) · cron 15/15 · deploy v236

### Tur kapanışı — 29.11.2026 akşam (v230–v236)

| Konu | Kanıt |
|---|---|
| Kurye iptali → restoran kartı | ✔ uçlar + kart (canlı/yerel), TAMAM'a kadar kalır |
| İptal eden kimliği | ✔ DTO savunması (`cancelled_by == courier → kurye`) + rozet |
| Restoran kartı açılmama hatası | ✔ bağımsız 25 sn izleyici + `boot()` başlatma (regresyon testi) |
| Sipariş Ekle kompakt | ✔ 34 px satırlar, tek satır not, çip satırları + ✕ sil |
| **Toplam** | e2e **353/353** · cron **15/15** · yoğun 15/15 · tutarlılık TEMİZ |
| Canlı | `d195b9c0` · asset **v236** · staging + canlı smoke ✔ |

### Kayıt sonrası tanıtım mesajı (29.11.2026, v237)

**Restoran mesajı** — canlı doğrulandı:
```
🍽️ <Restoran> — Kurye Paket kurulumu
1) Telegram'ı yükleyin (yoksa)
   • Android: https://play.google.com/store/apps/details?id=org.telegram.messenger&hl=tr
   • iPhone: https://apps.apple.com/tr/app/telegram-messenger/id686449807?l=tr
2) Botu açın ve “Başlat”a basın
   • https://t.me/YunusKuryePilot_4862_bot?startapp=login
3) Giriş yapın  • Telefon: …  • PIN: …  (“Menü → Profil → PIN”)
📋 MENÜ: Sipariş Ekle · Paketlerim · Rapor · Menü (Sistem/Profil/Destek/Yenile)
Sorularınız için: Menü → Destek
```

**Kurye mesajı** — canlı doğrulandı: aynı kurulum adımları + menü: **Havuz** · **Açık Paketler** (Mesafe · Sipariş notu · Restoran konumu · Restoranı ara · Aktar · Paketi iptal et) · **Geçmiş** · **Menü → Durum/Sistem/Profil/Destek/Yenile**.

| Test (e2e) | Sonuç |
|---|---|
| Restoran: kurulum adımları (Telegram/Botu açın/Telefon/PIN) | ✔ |
| Restoran: mağaza linkleri (`&hl=tr`, `?l=tr`) | ✔ |
| Restoran: menü özeti | ✔ |
| Restoran: `login_url` → `startapp=login` | ✔ |
| Kurye: menü özeti (Havuz/Açık Paketler/Geçmiş/Durum) | ✔ |
| Kurye: kart aksiyonları (Mesafe/Sipariş notu/Aktar/iptal) | ✔ |

**Toplam:** e2e **359/359** · deploy `1bc672e2` (v237) · canlıda test hesabı oluşturulup **silindi**

### Tanıtım mesajı — yetenek rehberi (29.11.2026, v238)

**Restoran** (canlı doğrulandı): Sipariş Ekle (tekli/çoklu + QR/PIN ile kuryeye gönderim) · Paketlerim (canlı saha + geçmiş, zaman/bölge filtresi) · Rapor (hakediş ödenen/ödenmeyen, bölge grafiği, km, paket/km) · Menü (Fiyatlandırma · Kurallar · Bölgeler · Profil · Destek · Yenile).

**Kurye** (canlı doğrulandı): Havuz (bölge/restoran/süreye göre gruplu, kapasite kadar alım) · Açık Paketler (Mesafe · Sipariş notu · Restoran konumu · Restoranı ara · Aktar · Paketi iptal et) · Geçmiş (tarih filtresi, bölge/restoran gruplama, hakediş ödemeleri) · Menü (Durum kuralı: paket varken meşgul/offline seçilemez · Sistem · Profil · Destek · Yenile).

| Test | Sonuç |
|---|---|
| Restoran yetenek açıklamaları (Sipariş Ekle · Canlı saha · QR veya PIN · Hakediş · Fiyatlandırma · Kurallar · Bölgeler) | ✔ |
| Kurye yetenek açıklamaları (Havuz · Açık Paketler · haritada · Meşgul · hakediş) | ✔ |
| Başlıklar Title Case (görsellerle uyumlu) | ✔ |
| **Toplam** | e2e **361/361** · deploy `43244a0c` (v238) |

### Link davranışı: mobil vs Telegram Web/Desktop (29.11.2026, v239–v240)

| Ortam | `t.me/<bot>?startapp=login` | Sonuç |
|---|---|---|
| **Mobil Telegram** (6.4+) | Mini App **doğrudan** açılır | ✔ (kullanıcı doğruladı: login ekranı geldi) |
| **Telegram Web / Desktop** | Yalnız **sohbet** açılır (Telegram `startapp` desteği yok) | ⚠ platform sınırı → çözüm aşağıda |
| Düz link `t.me/<bot>` | Sohbet açılır → **Başlat** | her yerde çalışır |

**Yapılan iyileştirmeler**
| Değişiklik | Etki |
|---|---|
| Tanıtım mesajı: düz sohbet linki (ilk) + `?startapp=login` (parantez içinde) + “Başlat → sağ alttaki **Kurye** düğmesi” yönlendirmesi | Web/Desktop'ta da net yol |
| `/start` yanıtına **inline `web_app` düğmesi** (“Kurye Paket · Uygulamayı Aç”, `APP_URL` yoksa `https://panel.packonexpress.com/`) | tek dokunuşla Mini App (tüm istemciler) |

**Doğrulama:** `t.me` sayfası `tg://resolve?domain=YunusKuryePilot_4862_bot&startapp=login` üretiyor · bot menü düğmesi `web_app → https://panel.packonexpress.com/` (getChatMenuButton) · e2e **362/362** · deploy `cb081f44` (v240)

### Bot kimliği doğrulaması (29.11.2026)

| Alan | Değer | Kaynak |
|---|---|---|
| Görünen ad | **Kurye Paket Servis** | `getMe` → `first_name` |
| Username | `@YunusKuryePilot_4862_bot` (değişmedi) | `getMe` → `username` |
| Link | `https://t.me/YunusKuryePilot_4862_bot` | — |
| Menü düğmesi | `web_app · "Kurye" · https://panel.packonexpress.com/` | `getChatMenuButton` |
| Username değiştirme | **BotFather'da yok** (Edit Bot: Name · About · Description · Botpic · Commands · Privacy) | ekran görüntüsü |
| Etki | Kod/secret değişikliği **gerekmedi** (ad yalnız kozmetik; link aynı) | — |

## Vardiya + panel testleri (30.11.2026 · sürüm v267)

| Kapı | Komut | Sonuç |
|---|---|---|
| Uçtan uca API/akış | `python3 tests-e2e/akis.py` | **432/432 PASS** |
| Cron (dakikalık iş) | `python3 tests-e2e/cron.py` | **15/15 PASS** |
| Kapasite yarışı (yeni) | `python3 tests-e2e/vardiya-yaris.py` | **13/13 PASS** |
| Yoğun havuz (mevcut) | `python3 tests-e2e/yogun.py` | 15/15 PASS |
| Veri tutarlılığı | `python3 tools/tutarlilik.py` | TEMİZ |
| Sürüm sigortası | `python3 tools/surum-kontrol.py` | TEMİZ · v267 · 14 asset |
| TypeScript | `cd cf && ./node_modules/.bin/tsc --noEmit` | temiz |

**Vardiya kapsamı:** slot modeli (1 saat hücresi, tam saat zorunlu), pencere dışı atlama, yayın kapısı (taslak hafta kuryeye gizli), “kim seçti” gizliliği, atomik seçim + kapasite, aktarım (dolu hedef → teklif yok, kabul/red, sahiplik devri), havuza bırakma, gün/hafta kopya, hafta temizleme, **yumuşak blok** (online + paket alma 409), hafta devri, **hold yarışı**: 20 kurye eşzamanlı → tam 5 kilit, onayda atama = kapasite, TTL dolan kilit kapasiteyi bırakır.

**Panel testleri (elle + e2e):** giriş ekranı yalnız yönetici, gruplu menü, klavye kısayolları, `panel.*` host → `/admin` 302, tablolar/toplu işlem/CSV, Saha 3 kolon + sağ drawer, rapor aralıkları (`today/week/month/all/custom`), vardiya editörü (ızgara, slot ekle/düzenle, çalışma saatleri, kopya, yayın), kurye `/vardiya` (rezervasyon geri sayımı, onay, aktarım).

### Faz 2-A “Gelmedi” (01.12.2026 · v268)
| Kontrol | Sonuç |
|---|---|
| Gelecek saate işaret | ✔ 409 `erken` |
| Geçmiş saatte işaret | ✔ `gelmedi:true` |
| Hafta özeti sayacı | ✔ `gelmedi:1` |
| İşareti kaldırma | ✔ `gelmedi:false` |
| Panel görünümü (ızgara `1/2 !` + kurye rozeti) | ✔ ekran görüntüsü |
| Gün sonu özeti + kurye satırında `gelmedi` | ✔ |
| e2e toplam | **438/438** |

### Canlı saha provası (01.12.2026 · `panel.packonexpress.com`)
| Adım | Sonuç |
|---|---|
| Slot ekle + yayınla (13:00–14:00, kap. 1) | ✔ |
| Erkan seçim | ✔ `eklenen:[24]` |
| Soner aynı saate seçim | ✔ `dolu` (kapasite korunuyor) |
| `vardiya_aktif=1` · Erkan (vardiyada) online | ✔ 200 |
| `vardiya_aktif=1` · Soner (vardiyasız) online + paket | ✔ 409 `vardiya_yok` |
| Geri alma (kural 0, slot sil, Taslak) | ✔ |
| Panel canlı (masaüstü 1500 px + mobil 390 px) | ✔ Saha/Vardiyalar/ızgara çerçeveleri |
| Kurye `/vardiya` canlı (390 px) | ✔ yayın kapısı mesajı |

### Faz 2-B Telegram bildirimleri (01.12.2026 · v270)
| Kontrol | Sonuç |
|---|---|
| 2 saat içindeki vardiya → hatırlatma üretildi | ✔ `hatirlatma:1` |
| Aynı tur tekrar çalıştırma | ✔ `hatirlatma:0` (idempotent) |
| Sonuç alanları (`hatirlatma/bos/yonetici`) | ✔ |
| Yalnız Telegram bağlı hesaplara gönderim | ✔ (`tg_chat_id` filtresi) |
| e2e toplam | **443/443** |

### Faz 2-C bekleme listesi (01.12.2026 · v271)
| Kontrol | Sonuç |
|---|---|
| Dolu slota sıraya girme / çift kayıt koruması | ✔ |
| Slot boşalınca FIFO bildirim (`bildirilen ≥ 1`) | ✔ |
| Kayıt durumu `bildirildi` → seçimde `alindi` | ✔ |
| Tekrar dağıtımda bildirim yok | ✔ |
| Panel `bekleyen` alanı | ✔ |
| e2e toplam | **454/454** |

### 03.12.2026 — Restoran paneli + onay standardı (v286)
| Kontrol | Sonuç |
|---|---|
| Tek sayfa Kurye Çağır: Havuza At → kart havuzda görününce kalkar, talep no “Son gönderilenler”de | ✔ |
| QR kartı: kod + QR + geri sayım, okutulunca kalkar | ✔ |
| Paket kartı/iptal, kurye iptal bildirimleri, Rapor (Paket\|Ödeme, kurye dökümü, toplu ödeme) | ✔ |
| Sistem: fiyat tablosu + 10 km ek ücret + ödeme tipleri + 5 kural metni | ✔ |
| Panelde `confirm/alert/prompt` yok (tarama) · `UI.onay`/`RP.onay` mevcut | ✔ |
| e2e toplam · cron | **464/464** · **15/15** |
| Tutarlılık · sürüm sigortası | TEMİZ · v286 (21 asset) |

## 03.12.2026 — Yük testi (staging, 10 restoran + 20 kurye + 100 paket)
- e2e **489/489** · cron 15/15 · tutarlılık **TEMİZ** · mühür **v292**
- **Bulunan/düzeltilen**: `batches.id` UNIQUE yarışı (10 paralel siparişte 9/10 hata) · talep no sızıntısı · D1 geçici hata retry'i · 500 hata günlüğü · `vardiya_afif` ayar ucu
- **Ölçüm**: çift atama **0** · kapasite **60/60** · sipariş hatası **0** · panel p50 **282–355 ms** · ⚠️ giriş p95 **~850 ms**, kabul p95 **950 ms**
- Ayrıntı: `docs/Coklu-Kullanici-Sonuc.md`
- **v293**: giriş p95 850 → **446 ms** (`/api/giris` `pin_token` + PIN önbelleği)
- **v295**: 🔴 sürüm sigortası hatası düzeltildi (`?v=` otomatik artırma); asset `v=289 → 295`

## 03.12.2026 — Güvenlik temizliği (v306)
- `/api/giris/kullanicilar` → **401** (uç kaldırıldı) · oturumda `pin` alanı yok · `pin_plain` kolonu **DROP** (canlı 17 / staging 31 satır NULL'landı)
- **e2e 529/529** · vardiya-yaris 13/13 · cron 15/15 · tutarlılık TEMİZ
- Yeni: `POST /api/yonetim/pin-sifirla` (yalnız yönetici, denetim kaydı)

## 07.12.2026 — Cihaz turu + mağaza hazırlığı
- e2e **567/567** · cron 15/15 · tutarlılık TEMİZ · asset v329
- Cihaz (Xiaomi/Android 15): `/giris` ✔ · restoran hesabı → Restoran Paneli ✔ · kurye hesabı → Havuz ✔
  · sipariş kartı **MESAFE ✎** → km 5 → **190 TL / Kuryede-Yolda** ✔ · (+) → QR ekranı + yapıştırma yedeği ✔
- Mobil restoran (390 px): alt bar (Kurye Çağır/Paketlerim/Hamburger) ✔ · Paketlerim varsayılan **Açık** ✔ · 5 kolon tablo ✔
- Play **AAB** 3.2.1 (3,4 MB) CI'da üretildi ✔

## 07.12.2026 — v339 (profil + giriş + WhatsApp OTP)
| Takım | Sonuç |
| --- | --- |
| `tests-e2e/akis.py` | **577/577** (OTP senaryosu: durum/503, geçersiz challenge, hatalı biçim, sahte reset, PIN girişi) |
| `tests-e2e/cron.py` | 15/15 |
| `tests-e2e/vardiya-yaris.py` | 13/13 |
| `tests.test_js_yukleme` | OK (3) |
| `tools/tutarlilik.py` | TEMİZ |
| `tools/surum-kontrol.py` | TEMİZ · v339 · 28 dosya |
| `tsc --noEmit` | OK |

## 07.12.2026 — v346–v349 (kimlik + WhatsApp kapanışı)
| Takım | Sonuç |
| --- | --- |
| `tests-e2e/akis.py` | **577/577** (WhatsApp senaryosu: kayıtsız 404, tek adımlı giriş, eski kod uçları kapalı) |
| `tests-e2e/cron.py` | 15/15 · `vardiya-yaris.py` 13/13 · `test_js_yukleme` 3/3 |
| `tools/tutarlilik.py` | TEMİZ · `tools/surum-kontrol.py` TEMİZ (v346 · 28 dosya) |
| Canlı | `/api/giris` → `{ok:true,role}` (kod yok) · `/api/sifirla/durum` → `{aktif:true}` · oturumsuz `/admin` → `/giris?next=/admin` |
| WhatsApp | Doğrudan gönderim `wamid` ✔ · Worker `/api/sifirla/baslat` → `{ok:true,gonderildi:true}` ✔ |

## 07.12.2026 — v350 (rastgele şifre üretimi)
- `rastgelePin()` red örnekleme + zayıf PIN filtresi → **200.000 örnek**: 9.980 farklı PIN, beklenen ≈20/sayı, zayıf sızıntı **0**.
- Akış doğrulaması: `sifirla` günlüklerinde **7/7 `gecici=0`** → tekrar gelen 5536 = aynı kayıtlı şifre (yeniden üretim yok).
- Kalite kapısı: e2e 577/577 · cron 15/15 · vardiya 13/13 · tutarlılık TEMİZ · sürüm sigortası TEMİZ (v346).

## 09.12.2026 — v351 (Netgsm SMS yedeği, gerçek telefonla)
| Test | Sonuç |
| --- | --- |
| Doğrudan Netgsm OTP gönderimi (05510098529) | ✔ `202` + `jobId` · SMS telefona geldi ("PACKON SIFRENIZ 5536") |
| WhatsApp birincil | ✔ `{kanal:"whatsapp"}` (izin listesindeki numara) |
| **Yedek geçiş (gerçek telefon)** | ✔ `WA_PHONE_ID=0` → `code=100` → **SMS** `jobId=1796772303279298185845310` → SMS geldi |
| Geri alma | ✔ `WA_PHONE_ID` eski değere döndü · sonraki istek yine `kanal:"whatsapp"` |
| `/api/sifirla/durum` | ✔ `{aktif:true, kanal:"whatsapp", yedek:"sms"}` |
| Kalite kapısı | e2e 576/576 · cron 15/15 · vardiya 13/13 · JS 3/3 · tutarlılık TEMİZ |

## 09.12.2026 — v355 (kredi sistemi matris testi)
| Senaryo | Sonuç |
| --- | --- |
| 4 restoran (2 kredi + 2 anlık) × 3 kurye, 7 paket | ✔ |
| Kurye: **sistem** ve **restoran** alacağı ayrı ayrı doğru | ✔ |
| Kurye: ödeme geçmişi (kaynak filtresi) | ✔ |
| Restoran: kredi bakiyesi / anlık borç doğru | ✔ |
| Restoran: kurye bazlı ödeme dökümü (kim ne kadar) | ✔ |
| Admin: kurye alacakları + restoran tahsilat listesi | ✔ |
| Admin ödeme: yalnız sistem düşer, restoran alacağı sabit | ✔ |
| Fazla ödeme reddi (422) | ✔ |
| Kredi limit bloğu → 409 `bakiye_yetersiz` | ✔ |
| Anlık “ödendi” işaretleme → borç düşer | ✔ |
| İptal hakedişi (kredi, 10+ dk) → restoran borcu + kurye sistem alacağı | ✔ |
| **Toplam** | **61/61 PASS** |
| Regresyon: akis 586/586 · cron 15/15 · vardiya 13/13 | ✔ |

## 09.12.2026 — v356/v357 (admin formu + kredi yükleme)
| Kontrol | Sonuç |
| --- | --- |
| Restoran Ekle/Düzenle → **çalışma tipi + kredi limiti** alanları (e2e statik) | ✔ |
| Restoran satırında **💰 Kredi Yükle** paneli (canlı, 1440×900) | ✔ (mod + mevcut bakiye gösterildi) |
| akis **587/587** · kredi matrisi **61/61** · cron 15/15 · vardiya-yarış 13/13 · JS 3/3 | ✔ |
| Canlı asset v355 · sürüm sigortası temiz (28 dosya) | ✔ |

## 09.12.2026 — v360 (admin analiz + hesap profili)
| Kontrol | Sonuç |
| --- | --- |
| akis (analiz/profil statik + API kontrolleri dahil) | **590/590** |
| kredi matrisi | **61/61** |
| cron · tutarlılık | 15/15 · **TEMİZ** |
| Canlı analiz sekmeleri (kurye/restoran, KPI+tablo) | ✔ |
| Canlı hesap profili (kayıt tarihi, not, loglar, son paketler) | ✔ |
| Asset v360 (30 dosya) · canlı `bf534163-9a71-41b7-9a75-a71f70a3c773` | ✔ |

## 10.12.2026 — v361–v365 (Raporlar: Dashboard + Analiz)
| Kontrol | Sonuç |
| --- | --- |
| akis (rapor sekmeleri + filtre statik iddiaları) | **591/591** |
| kredi matrisi | **61/61** |
| Dinamik kartlar (filtre değişince): Bugün 28 → Yapılmadı 6 | ✔ |
| Tek satır kenarlıklı filtre (Tarih · Ödeme · Grupla) + Temizle | ✔ (bar 40 px) |
| Gruplama (kurye/restoran) grup başlığı + alt satırlar | ✔ |
| Canlı asset v365 · sürüm `c3dcf1f5-b340-454a-bc41-3208952b9766` | ✔ |

## 10.12.2026 — v366 (Kim kime filtresi)
| Kontrol | Sonuç |
| --- | --- |
| `taraf=all` | 35 paket · 6.540 TL |
| `taraf=restoran_borc` | **7 paket · 910 TL** (hepsi ödenmemiş) ✔ |
| `taraf=kurye_alacak` | **3 paket · 570 TL · 190 TL ödenmemiş** ✔ |
| akis | **591/591** · canlı asset **v366** |

## 10.12.2026 — v367 (analiz tablosu)
| Kontrol | Sonuç |
| --- | --- |
| Kolonlar (9) | Tarih/Saat · Talep no · Restoran · Kurye · Km · Hakediş · Ödeme tipi · Kredi bakiyesi · Ödeme ✔ |
| Kredi satırında bakiye | `mod=kredi` → 1110 TL gösterildi ✔ · elden satırlarda “—” ✔ |
| Satır → sipariş kartı | açıldı (Teslim edildi · bölge · nakit · notlar · km/ücret/hakediş) ✔ |
| akis | **591/591** · canlı asset **v367** |

## 10.12.2026 — v369 (açılır filtre + ödeme yönü)
| Kontrol | Sonuç |
| --- | --- |
| Filtre/CSV konumu | sağ kenar (Filtre sağ 1332, CSV sağ 1428 / içerik 1440) ✔ |
| Kapalı → açık | `rap-filtre-kutu` açıldı; gruplar TARİH · ÖDEME · GRUPLA · ÖDEME YÖNÜ ✔ |
| Ödeme yönü chip’leri | Tümü · R - Kurye · R - Sistem · S - Kurye ✔ |
| API taraf değerleri | restoran_borc 6 · restoran_sistem 9 · sistem_kurye 3 paket ✔ |
| akis | **591/591** · canlı asset **v369** |

## 10.12.2026 — v371/v372 (rapor tutarlılığı)
| Kontrol | Sonuç |
| --- | --- |
| Hata | `range=bugun/tum` sunucuda tanınmıyordu → her istek “bugün” (0) dönüyordu |
| Ödemeler sayfası | 10 paket · 1.900 TL bekliyor |
| Analiz (Tümü) | **1.900 TL ödenmeyen · 10 yapılmadı · 38 yapıldı** ✔ |
| Dashboard | ÖDENEN **76.290 TL** · ÖDENMEYEN **1.900 TL** (tüm zamanlar) ✔ |
| Bugün 0 | “bugün hareket yok · son teslim: 09.12.2026” uyarısı ✔ |
| akis | **592/592** · canlı asset **v372** |

## 10.12.2026 — v373–v377 (Dashboard 3 sütun)
| Kontrol | Sonuç |
| --- | --- |
| Sütun sayısı | **3** (bölge · kuryeler · restoranlar) ✔ |
| Bölge seçeneği | `Bugün / Tüm Zamanlar` tek satır (135 px) · Bugün 0 → “Bugün için kayıt yok”, Tüm Zamanlar 5 bölge ✔ |
| Kurye listesi | 6 satır (bildirim/rozet/doluluk çubuğu) · “Aktif 3 kurye · Bugün 0 paket” ✔ |
| Restoran listesi | 4 satır · “Aktif 4 restoran · Bugün 0 paket” ✔ |
| CSS düzeltmesi | eksik `.rap-chips{display:flex}` geri eklendi (chip’ler dikey yığılıyordu) ✔ |
| akis | **593/593** · canlı asset **v377** |

## 10.12.2026 — v378/v379 (durum filtresi)
| Kontrol | Sonuç |
| --- | --- |
| Filtre grupları | TARİH · ÖDEME · GRUPLA · ÖDEME YÖNÜ · **DURUM** (7 chip, sarılı) ✔ |
| Durum filtresi | havuz 493 · teslim 35 · iptal 9 · yolda 1 · kabul 63 (tek tek doğrulandı) ✔ |
| Açık paketler | listede tarih = paket oluşturma anı (1970 hatası yok) ✔ |
| Özet | `Durum: Teslim Edildi 48 · Havuzda 6 · İptal 22 · Kabul Edildi 2` ✔ |
| Kolonlar | … Ödeme · **Durum** (10 kolon) ✔ |
| akis | **594/594** · canlı asset **v379** |

## 10.12.2026 — v381 (ödeme durumu ayrımı)
| Kontrol | Sonuç |
| --- | --- |
| Kredi paketi (teslim) | Restoran ödemesi **Tahsil edildi** · Kurye hakedişi **Ödenecek/Ödendi** (FIFO) ✔ |
| Elden paket | Restoran ödemesi = kurye “aldım” durumu · Kurye hakedişi `—` (sistem borcu yok) ✔ |
| Kolonlar | 11 kolon: … Ödeme tipi · Kredi bakiyesi · **Restoran ödemesi** · **Kurye hakedişi** · Durum ✔ |
| Filtre grupları | TARİH · ÖDEME · GRUPLA · ÖDEME YÖNÜ · **HAKEDİŞ** · DURUM ✔ |
| Önizleme | `kurye-odeme-onizleme` → `alacak 190 · kapanan 1 paket` ✔ |
| rapor.odeme | `elde 720 + sistem 1.710 = kuryeye ödenecek 2.430` ✔ |
| akis | **595/595** · canlı asset **v381** |

## 10.12.2026 — v382–v387 (filtre paneli)
| Kontrol | Sonuç |
| --- | --- |
| Drawer | sağdan 400 px panel, 7 grup, Temizle/Kapat ✔ |
| Ödeme tipi | kredi **50** · anlık **551** · tümü **601** paket ✔ |
| Ödeme yönü | `Restoran → Kurye` · `Restoran → Sistem` · `Sistem → Kurye` (tam metin) ✔ |
| Panel kalıcılığı | tablo yenilenince panel açık kalıyor (`body` düzeyi) ✔ |
| CDP | test tarayıcısı **headless** (ekranda pencere açılmıyor) ✔ |
| akis | **597/597** · canlı asset **v387** |

## 10.12.2026 — v389–v391 (hash routing)
| Kontrol | Sonuç |
| --- | --- |
| Açılış | `#/saha` (varsayılan) ✔ |
| Derin bağlantı | `#/raporlar/analiz?durum=teslim&tip=kredi` → Analiz sekmesi + 27 paket ✔ |
| Menü gezinme | `#/kuryeler/list` ✔ |
| Geri tuşu | analiz + filtreler geri geldi ✔ |
| Sunucu | değişmedi (yalnız istemci) ✔ |
| akis | **599/599** · canlı asset **v391** |

## 10.12.2026 — v392 (kurye/restoran geri tuşu)
| Kontrol | Sonuç |
| --- | --- |
| Kurye açılış | `#/havuz` ✔ · sekme → `#/paketlerim` ✔ |
| Kurye menü aç → geri | menü kapandı, sayfa `/kurye`'de kaldı ✔ |
| Restoran açılış | `#/siparis` ✔ · sekme → `#/paketler` ✔ |
| Restoran menü aç → geri | menü kapandı ✔ |
| akis | **599/599** · canlı asset **v392** |

## 10.12.2026 — APK 3.2.2 (kod 9)
| Kontrol | Sonuç |
| --- | --- |
| CI derleme | ✔ (`android-apk.yml`, 3.2.2 / 9) |
| APK içinde `AppPlugin` | ✔ (5 eşleşme) |
| `surum.json` | 3.2.2 · kod 9 · boyut **3808318** · sha `f59f45729a5d…` |
| `/indir/kurye.apk` | 200 · 3808318 bayt |
| `native-geri.js` yüklemesi | `/kurye` → `native-geri.js?v=392` ✔ |
| Cihazda geri tuşu | ⏳ kullanıcı testi |

## 11.12.2026 — v393 (kurye paneli)
| Kontrol | Sonuç |
| --- | --- |
| Menü içeriği | 9 öğe · **Hesabımı sil yok** ✔ |
| Geçmiş ve kazanç | `#/gecmis` açıldı · TOPLAM ALACAK 570 TL (3 paket) ✔ |
| Profil | `#/profil` açıldı · ad/PIN ekranı ✔ |
| `/api/kurye/odeme-gecmis` | 200 (önce 500 — `packages.restaurant` kolonu yok) ✔ |
| akis | **599/599** · canlı asset **v393** |

## 11.12.2026 — v395 (mobil kabuk)
| Kontrol | Sonuç |
| --- | --- |
| body kaydırma | `scrollY=0`, `overflow:hidden`, `docH=winH` ✔ |
| içerik kaydırma | `.p-content.scrollTop=700` ✔ |
| header | `top=0` sabit ✔ |
| alt menü | `bottom=viewport` sabit (fixed) ✔ |
| akis | **599/599** · canlı asset **v395** |

## 11.12.2026 — v396 (cihaz doğrulaması)
| Kontrol | Sonuç |
| --- | --- |
| APK 3.2.2 · restoran girişi | alt menü göründü ✔ |
| İçerik kaydırma | header `top` sabit · alt menü `bottom` sabit ✔ |
| Header taşması | ≤520 px'de tek satır ✔ |
| akis | **599/599** · canlı asset **v396** |

## 11.12.2026 — v397/v398 (restoran paketlerim)
| Kontrol | Sonuç |
| --- | --- |
| Mobil kart görünümü | talep no · durum · bölge · kurye · zaman · süre · ücret ✔ |
| Filtre | tek düğme + açılır panel (7 seçenek), seçimde panel kapanır ✔ |
| Masaüstü | 5 kolonlu tablo korunuyor ✔ |
| akis | **599/599** · canlı asset **v398** |

## 12.12.2026 — v399 (kurye ödeme al)
| Kontrol | Sonuç |
| --- | --- |
| Sekmeler | 📊 Rapor · 💸 Ödemeler ✔ |
| Sistem alacağı | ayrı gösterim, “yönetici öder” ✔ |
| Restoran listesi | Saha Restoran 01 (190) · Pilot Restoran (380) ✔ |
| Kısmi tahsilat | paket seç → “Ödeme aldım · 190 TL (1 paket)” → onay ✔ |
| Sonrası | Saha Restoran listeden düştü, Pilot 380 kaldı ✔ |
| İptal hakedişi | anlık: restoran borcu / kurye alacağı (dahil edildi) ✔ |
| akis | **599/599** · canlı asset **v399** |

## 12.12.2026 — v400 (kurye geçmiş ekranı)
| Kontrol | Sonuç |
| --- | --- |
| Yoklama (Geçmiş) | 32 sn'de **0** istek (önce 2) ✔ |
| Sekmeler | filtre tıklamasından sonra **Rapor/Ödemeler korunuyor** ✔ |
| Filtre durumu | seçim korunuyor (“7 gün”) ✔ |
| akis | **599/599** · canlı asset **v400** |

## 12.12.2026 — v401 (aktarım)
| Kontrol | Sonuç |
| --- | --- |
| Bekleyen aktarımda havuza atma | **409 aktarim_bekliyor** (kilit) ✔ |
| Aktarmayı iptal | `POST /paket/:id/aktar-iptal` → teklif silinir ✔ |
| Havuza at (onaylı) | `iptal_et:true` → iptal + havuza ✔ |
| Teklif süresi | 5 dk (300 sn) — metin düzeltildi ✔ |
| Kurye arama | “Kurye ara…” + 📞 `tel:` ✔ |
| akis | **601/601** · canlı asset **v401** |

## 12.12.2026 — v401b (hakediş matrisi)
| Blok | Sonuç |
| --- | --- |
| A kredi defteri + idempotency | 4/4 ✔ |
| B anlık (cariye yazılmaz) + tahsilat | 5/5 ✔ |
| C iptal matrisi (0 / <10 / ≥10 / kurye) | 4/4 ✔ |
| D kurye raporu (alacak = restoran + sistem) | 3/3 ✔ |
| E admin FIFO + fazla ödeme reddi | 3/3 ✔ |
| F restoran raporu (kart = döküm = toplu) | 3/3 ✔ |
| G aktarım kilidi + iptal | 5/5 ✔ |
| **Toplam** | **32/32** · akis 601/601 · kredi 61/61 |

## 12.12.2026 — v401c (sipariş + kayıt matrisi)
| Dosya | Bloklar | Sonuç |
| --- | --- | --- |
| `tests-e2e/siparis.py` | oluşturma · kabul yarışı · kapasite · km/çift teslim · aktarım · iptal · limit · izolasyon | **25/25** |
| `tests-e2e/kayit.py` | normalizasyon · PIN kuralları · mod/limit · pasif · kilit · PIN değiştirme · sıfırlama · silinen | **17/17** |
| Toplam | | **42/42** (yeni) |

## 12.12.2026 — v401d (kredi rezervasyonu)
| Kontrol | Sonuç |
| --- | --- |
| Bakiye 0 + limit 0 → **ilk paket** | 409 bakiye_yetersiz ✔ |
| Bakiye 300 → kaç paket | 2 paket geçti, 3. blok (300 − 240 rezerv < 120) ✔ |
| kredi matrisi (R2 yeni kural) | 61/61 ✔ |
| sipariş matrisi | 26/26 ✔ · hakediş 32/32 · kayıt 17/17 · akis 601/601 |

## 12.12.2026 — v406 (kredi bakiye bildirimleri)
| Kontrol | Sonuç |
| --- | --- |
| 409 bakiye_yetersiz → kapanmayan modal | ✔ (Tamam) |
| %80 tüketim bandı (uyarı) | ✔ `Bakiyenizin %85’i tükendi` (× ile kapanır) |
| Bakiye bitti bandı | ✔ `⛔ yeni paket gönderilemez` (kırmızı, kapatılamaz) |
| `kredi_ozet` alanları | yuklenen/harcanan/oran/uyari/seviye/rezerv ✔ |
| sipariş · akis | **28/28** · **602/602** |

## 12.12.2026 — v407 (bant kapatma)
| Kontrol | Sonuç |
| --- | --- |
| Kırmızı bantta × | ✔ |
| × sonrası kapalı kalma | ✔ (imza kaydı) |
| Aynı durumda tekrar çizim | kapalı kalır ✔ |
| Bakiye değişince | yeniden görünür ✔ |
| akis | **602/602** |

## 12.12.2026 — v408 (rapor matrisi)
| Blok | Sonuç |
| --- | --- |
| R2 kart/tablo · R3 tip · R4 durum | 6/6 ✔ |
| R5 yön · R6 ödeme durumu | 5/5 ✔ |
| R7 dashboard↔analiz · R8 iki kova | 4/4 ✔ |
| R9 link+CSV · R10 defter | 5/5 ✔ |
| **Toplam** | **25/25** · akis 603/603 |

# Android / iPhone — Ne Gerekli? (Gereksinim Listesi)

Elimizde olanlar: **çalışan uygulama** (`panel.packonexpress.com` — Worker + D1 + PWA + Web Push)
ve **Cloudflare hesabı** (domain, HTTPS, cron, D1). Başka hiçbir şey yok.

Üç seçenek var; her biri farklı şeyler ister.

---

## ✅ Bugün HAZIR: market dışı kurulum (link ile)

| Platform | Ne var | Nerede |
|---|---|---|
| **Android** | **İmzalı APK** (3 MB, `com.packonexpress.kurye`) — indir, kur, tam ekran | `https://panel.packonexpress.com/indir` → `/indir/kurye.apk` |
| **iPhone** | Safari → Paylaş → **Ana Ekrana Ekle** (bildirim dâhil) | aynı sayfada anlatım |

Kurulum/dağıtım ayrıntısı: `docs/Mobil-Kurulum.md` · APK derleme: GitHub Actions `android-apk.yml`

> ⚠️ iPhone’da **dosya indirip kurmak mümkün değil** (Apple kısıtı). Gerçek `.ipa` için
> Apple Developer (99 USD/yıl) + ad-hoc cihaz kaydı veya TestFlight şart. Market dışı tek ücretsiz yol: ana ekrana ekleme.

---

## 0. Bugün hazır olan (0 TL, 0 hesap)

| Yetenek | Durum |
|---|---|
| Telefon + PIN girişi (kurye / restoran / yönetici) | ✅ Canlı |
| Kurye PWA `/kurye` — “Ana ekrana ekle” ile tam ekran | ✅ Canlı (manifest + service worker) |
| **Bildirim (push)** — Android Chrome + iOS 16.4+ (ana ekrana eklenmişse) | ✅ Canlı (VAPID + aes128gcm) |
| Restoran paneli `/restoran` · yönetici `/admin` · vardiya `/vardiya` | ✅ Canlı |
| HTTPS, özel alan adı, yedek, izleme | ✅ Cloudflare |

> **Yani mağazaya girmeden** kuryeler bugün telefonlarına ekleyip kullanabilir.
> Bu yolu seçersek **hiçbir yeni hesap / ödeme gerekmez.**

---

## 1. Android

### 1.A — PWA (mağazasız, bugün)
| Gereksinim | Durum |
|---|---|
| Chrome + HTTPS | ✅ var |
| Manifest + service worker | ✅ var |
| Web Push (VAPID) | ✅ var |
| **Yeni hesap / ödeme** | **Gerekmiyor** |

Kurye: Chrome → `panel.packonexpress.com/kurye` → menü → **Ana ekrana ekle** → 🔔 Bildirimleri aç.

### 1.B — Google Play’de APK/AAB (mağaza)
| # | Gereksinim | Açıklama | Maliyet |
|---|---|---|---|
| 1 | **Google Play Developer hesabı** | Kimlik doğrulaması zorunlu (kimlik + adres) | **25 USD, tek seferlik** |
| 2 | **İmza anahtarı (keystore)** | `keytool` ile üretilir; **kaybı = uygulamayı güncelleyememek**. Play App Signing’e yüklenir | 0 |
| 3 | **Firebase projesi + FCM** | Bildirim için `google-services.json`; Cloudflare Worker FCM v1 (servis hesabı) ile gönderir | **0 (ücretsiz)** |
| 4 | **Kap Wrap** | Capacitor 6/7 (önerilen) — `/kurye` sayfasını sarmalar; ya da TWA (Trusted Web Activity) | 0 |
| 5 | **Derleme ortamı** | Android Studio + JDK 17 (yerel) **veya** CI (GitHub Actions Ubuntu — ücretsiz kotada) | 0 |
| 6 | **Mağaza görselleri** | 512×512 ikon · 1024×500 feature graphic · en az 2 telefon ekran görüntüsü (tercihen 4–8) | 0 |
| 7 | **Zorunlu beyanlar** | Gizlilik politikası URL’si · **Data safety** formu · içerik derecelendirmesi (IARC) · hedef kitle | 0 |
| 8 | **Hesap silme** | Uygulama içinden hesap silme (Play şartı) | 0 |
| 9 | **Kapalı test şartı** | **Kişisel** hesaplarda: **12 test kullanıcısı × 14 gün** kapalı test, sonra üretime başvuru | 0 |
| 10 | **Deep link (opsiyonel)** | `assetlinks.json` — Cloudflare Worker’da yayınlanır | 0 |
| 11 | **Market metni** | Başlık (30), kısa açıklama (80), tam açıklama (4000), anahtar kelimeler | 0 |

**Android toplam: 25 USD + ~2–4 hafta** (14 günlük test şartı dâhil).

---

## 2. iPhone / iOS

### 2.A — PWA (mağazasız, bugün)
| Gereksinim | Durum / Not |
|---|---|
| Safari + HTTPS | ✅ var |
| **Ana ekrana ekle** (kullanıcı yapmalı) | iOS’ta push **yalnızca** eklenmiş PWA’da çalışır (16.4+) |
| Bildirim izni | Ekledikten sonra ilk açılışta sorulur |
| Yeni hesap / ödeme | **Gerekmiyor** |

⚠️ iOS PWA sınırları: arka planda konum sürekli takip edilemez, push gecikebilir, 50 MB depolama, mağaza güncellemesi yok (her açılışta ağdan gelir).

### 2.B — App Store
| # | Gereksinim | Açıklama | Maliyet |
|---|---|---|---|
| 1 | **Apple Developer Program** | Bireysel veya şirket (şirket → **D-U-N-S numarası** gerekir) | **99 USD / yıl** |
| 2 | **Kimlik doğrulama** | Apple ID + kimlik/şirket doğrulaması | 0 |
| 3 | **macOS + Xcode 16** | iOS derlemesi **sadece macOS’ta** yapılır | aşağıya bak |
| 3′ | *Mac yoksa:* **bulut macOS** | Codemagic (ayda ~500 dk ücretsiz) · GitHub Actions macOS runner (~0,08 USD/dk) · MacStadium/AWS EC2 mac (24 saat minimum kiralama) | 0–~200 USD/ay |
| 4 | **APNs Auth Key (.p8)** | Apple Developer → Keys; push gönderimi (FCM üzerinden de olur) | 0 |
| 5 | **Sertifika + provisioning** | Xcode otomatik yönetir; App Store Connect API key ile CI’da imza | 0 |
| 6 | **App Store Connect kaydı** | Uygulama adı, bundle id (`com.packonexpress.kurye`), kategori | 0 |
| 7 | **TestFlight** | İç test (100 kişi) / dış test (10.000) — **inceleme gerekmez (iç test)** | 0 |
| 8 | **Gizlilik** | Gizlilik politikası URL + **App Privacy** beyanları + **hesap silme** (App Store şartı) | 0 |
| 9 | **Görseller** | 1024×1024 ikon (alfa yok) · **6.7" ve 6.5"** ekran görüntüleri zorunlu · iPad (opsiyonel) | 0 |
| 10 | **İnceleme** | Ortalama 1–3 gün; demo hesap bilgisi vermek zorunlu (test kullanıcısı) | 0 |
| 11 | **Deep link (opsiyonel)** | `apple-app-site-association` — Cloudflare’dan yayınlanır | 0 |

**iOS toplam: 99 USD/yıl + Mac (veya bulut macOS) + ~1–2 hafta.**

⚠️ Apple kuralı: uygulama **sadece web sayfası sarmalıyorsa** (4.2 “minimum functionality”) reddedilebilir → en az yerel katkı (push, kamera/QR okuma, çevrimdışı, konum) şart. Bizde QR okutma + push + offline kabuk var → geçer.

---

## 3. İki platformda da gereken ortak şeyler

| Konu | Gereksinim | Maliyet |
|---|---|---|
| **Push altyapısı** | **Zorunlu değil**: Web Push (VAPID, Cloudflare'da hazır) → PWA + TWA APK + iOS 16.4+ PWA. FCM/APNs yalnız Chrome'suz cihaz veya native iOS uygulaması için | 0 |
| **Konum izni** | Android: `ACCESS_FINE_LOCATION` + arka plan için ayrı izin; iOS: “Uygulama açıkken” yeterli | 0 |
| **Gizlilik / KVKK** | Aydınlatma metni + gizlilik politikası sayfası (`/gizlilik`) | 0 |
| **Hesap silme** | Uygulama içinde “Hesabımı sil” (iki mağaza da zorunlu tutuyor) | 0 |
| **Destek URL’si** | `destek@packonexpress.com` + sayfa | 0 |
| **Sürüm/duyuru** | Mağaza güncellemesi (native) veya anında (PWA) | 0 |
| **Test cihazları** | En az 1 gerçek Android + 1 gerçek iPhone (bildirim testi için) | elde var |

---

## 4. Maliyet özeti

| Yol | Tek seferlik | Yıllık | Süre | Not |
|---|---|---|---|---|
| **A. PWA (bugün)** | 0 | 0 | **0 gün** | Android+iOS “ana ekrana ekle”, push çalışıyor |
| **B. Android mağaza + iOS PWA** | 25 USD | 0 | 2–4 hafta | En hızlı mağaza görünürlüğü |
| **C. İki mağaza (native)** | 25 USD | 99 USD + (Mac/bulut macOS) | 3–5 hafta | Tam native deneyim, arka plan konum |

> Mac yoksa C için ek: Codemagic ücretsiz kota (ayda 500 dk) çoğu projeye yeter; yetmezse ~50–100 USD/ay.

---

## 5. Sıralı yapılacaklar (öneri: **B** ile başla, C’ye geç)

**Faz 1 — bugün (0 TL)**
1. Kuryelere PWA’yı kurduralım: `/kurye` → Ana ekrana ekle → 🔔 Bildirimleri aç.
2. Gerçek cihazda push testi: yönetici → `POST /api/yonetim/bildirim-test` (panelde “Test bildirimi”).
3. `/gizlilik` sayfası + hesap silme ucu (`POST /api/hesap/sil`) — **mağaza için de zorunlu**, önce yapalım.

**Faz 2 — Android mağaza (25 USD)**
4. Play Developer hesabı aç (kimlik doğrulaması).
5. Firebase projesi + FCM servis hesabı → Worker secret (`FCM_SERVICE_ACCOUNT`).
6. Capacitor ile `android/` ekle → AAB üret (CI).
7. Mağaza görselleri + Data safety + gizlilik + 12 test kullanıcısı / 14 gün → üretim.

**Faz 3 — iOS**
8. Apple Developer Program (99 USD/yıl) — bireysel hesap yeterli.
9. APNs `.p8` anahtarı → FCM’e yükle (tek yerden iki platform).
10. macOS/bulut macOS ile `ios/` derle → TestFlight (iç test) → inceleme.

**Faz 4 — Telegram sökümü (F4)**
11. Native push çalıştıktan sonra `/webhook`, `telegram.ts`, `t.me` linkleri kaldırılır.

---

## 6. Tek satır özet

- **Android:** 25 USD (tek sefer) + Firebase (ücretsiz) + imza anahtarı + mağaza görselleri + 12 tester/14 gün.
- **iPhone:** 99 USD/yıl + **Mac veya bulut macOS** + APNs anahtarı + App Store görselleri + inceleme.
- **İkisi için ortak:** gizlilik politikası, hesap silme, push anahtarları (FCM/APNs), destek adresi.
- **Hiçbiri olmadan da olur:** PWA bugün çalışıyor (0 TL) — mağaza yalnız görünürlük/güven için.
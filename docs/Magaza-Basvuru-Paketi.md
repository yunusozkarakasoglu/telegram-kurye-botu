# Mağaza Başvuru Paketi (Google Play + App Store)

**Durum:** yayın **henüz yapılmadı** — hesaplar açılınca bu paketle başvurulacak.
**Tek uygulama modeli:** aynı APK/AAB üç rolü de açar (`/giris` → role göre arayüz).

## 1. Ortak bilgiler
| Alan | Değer |
|---|---|
| Uygulama adı | **PackOn Express — Kurye** (kısa: *PackOn Kurye*) |
| Paket adı | `com.packonexpress.kurye` |
| Web | `https://panel.packonexpress.com/giris` |
| Gizlilik politikası | `https://panel.packonexpress.com/gizlilik` |
| Kurulum sayfası | `https://panel.packonexpress.com/indir` |
| Destek | `destek@packonexpress.com` |
| Hesap silme | Uygulama içi **Menü → Hesabımı sil** + `POST /api/hesap/sil` |
| Kategori | İş (Business) / Verimlilik |
| İçerik derecelendirmesi | 3+ (şiddet/cinsellik/kumar yok) |
| Dil | Türkçe (varsayılan) |

## 2. Metinler (TR)

**Kısa açıklama (≤80):**
> Kurye paket takibi: havuz, teslim, km, kazanç ve vardiya tek uygulamada.

**Tam açıklama:**
> **PackOn Express**, restoran–kurye operasyonunu tek uygulamada yönetir.
>
> • **Kurye:** canlı havuz, tek dokunuşla paket kabulü, KM girişi, teslim, kazanç takibi, vardiya seçimi ve paket aktarma.
> • **Restoran:** saniyeler içinde paket oluşturup havuza bırakma veya QR/PIN ile doğrudan kuryeye gönderme; paket, rapor ve ödeme ekranları.
> • **Yönetici:** canlı saha, kurye/restoran yönetimi, raporlar, tarife ve vardiya planlama.
>
> Giriş: telefon numarası + 4 haneli PIN. Rolünüz otomatik belirlenir; tek uygulama, rolünüze uygun arayüz.
> Bildirimler: yeni paket, teslim ve vardiya hatırlatmaları.
> Gizlilik: konum yalnız restoran adresi için kullanılır, arka planda sürekli izlenmez.

**Anahtar kelimeler:** kurye, paket teslim, restoran, kurye yönetimi, teslimat takip, vardiya

## 3. Görseller (`magaza/`)
| Dosya | Boyut | Nerede |
|---|---|---|
| `play/ikon-512.png` | 512×512 PNG | Play ikon |
| `play/feature-graphic-1024x500.png` | 1024×500 | Play öne çıkan grafik |
| `ekran/01-giris.png` … `04-siparis-karti.png` | 1080×2400 | Play (≥2, en az 2 telefon) |
| App Store | 1290×2796 (6.7") + 1242×2208 (6.5") gerekir | `magaza/appstore/` (yeniden boyutlandırılacak) |

## 4. Google Play — Data safety (beyan)
| Soru | Cevap |
|---|---|
| Veri topluyor mu? | **Evet** |
| Veri tipleri | Kişisel bilgiler (ad, telefon), Konum (yaklaşık/restoran adresi), Uygulama etkinliği (paket/teslim kayıtları), Cihaz kimlikleri (push token) |
| Amaç | Uygulama işlevi, bildirim, dolandırıcılık önleme |
| Paylaşım | Restoran↔kurye (teslimat için), altyapı: Cloudflare, Google (FCM) |
| Şifreleme | Aktarımda **HTTPS/TLS** |
| Silme talebi | **Evet** (uygulama içi hesap silme + e-posta) |
| Reklam | **Yok** |
| Konum arka planda | **Hayır** |

## 5. Google Play — İçerik derecelendirme (IARC)
- Şiddet / cinsellik / küfür / kumar / uyuşturucu: **yok**
- Kullanıcı etkileşimi: **Evet** (restoran ↔ kurye iletişimi)
- Konum paylaşımı: **Evet** (restoran adresi)
- Sonuç: **3+ / Herkes**

## 6. App Store — App Privacy
| Kategori | Veri | Amaç |
|---|---|---|
| Contact Info | Ad, telefon | Hesap |
| Location | Restoran adresi | Teslimat |
| Identifiers | Kullanıcı kimliği, push token | Bildirim |
| Usage Data | Paket/teslim kayıtları | Uygulama işlevi |
- Tracking (ATT): **Hayır** → `NSUserTrackingUsageDescription` gerekmez.
- Demo hesap (inceleme için): `05071112233 / 1234` (kurye) · `05071112244 / 1234` (restoran)

## 7. Yayınlanacak dosyalar
| Platform | Format | Üretim |
|---|---|---|
| Play | **AAB** (`bundleRelease`) ✅ üretildi: **kurye-3.2.1.aab** (3,4 MB, sha256 `a8fec884…`) | `android-aab.yml` → artifact `kurye-aab` |
| Play (yan yükleme) | APK | `./tools/apk-yayinla.sh` |
| App Store | IPA | macOS + Xcode gerekir (Apple hesabı sonrası) |

## 8. Başvuru sırası (hesaplar açılınca)
1. **Play Console** (25 USD) → kimlik doğrulama → uygulama oluştur (`com.packonexpress.kurye`)
2. AAB yükle → Data safety + içerik derecelendirme + mağaza kaydı (metin/görseller) → **kapalı test (12 tester × 14 gün)** → üretim
3. **App Store Connect** (99 USD/yıl) → App ID + APNs anahtarı Firebase'e → Capacitor iOS derleme → TestFlight (iç test) → inceleme
4. İnceleme notuna demo hesap + “konum arka planda kullanılmıyor” bilgisi

## 9. Eksikler (başvuru öncesi)
- [ ] 6.5" ve 6.7" iOS ekran görüntüleri (1290×2796, 1242×2208)
- [ ] Play kısa video (opsiyonel, 30 sn)
- [x] **Destek sayfası** `/destek` (SSS + e-posta + kurulum) — v332
- [ ] KVKK aydınlatma + açık rıza metni (gizlilik sayfası var; ayrı onay akışı istenirse)

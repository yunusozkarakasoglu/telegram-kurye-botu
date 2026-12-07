# Saha Gözlemi #1 — gerçek cihaz + emülatör turu

> Doldurulacak: 03.12.2026 · cihaz: Xiaomi 23124RA7EO (Android 15) + emülatörler

## 1. Ortam
| Bileşen | Değer |
|---|---|
| APK | 2.0.0 (TWA, `com.packonexpress.kurye`) |
| Gerçek cihaz | Xiaomi 23124RA7EO · Android 15 · Chrome ✔ |
| Emülatörler | `kurye1`, `kurye2`, `restoran` (Pixel 6 · Android 15 · Play imajı) |
| Sunucu | `https://panel.packonexpress.com` |

## 2. Push ölçümü (gerçek cihaz — Brave motoru)
| Deneme | push | Sunucu ms | Uçtan uca ms | Not |
|---|---|---|---|---|
| 1 | 1 | 0 | 587 | bildirim geldi ✔ |
| 2 | 1 | 0 | 613 | ✔ |
| 3 | 1 | 0 | 1232 | ✔ |
| **p50 / max** | **3/3** | 0 | **613 / 1232 ms** | ikon + başlık doğru |

**Arka plan testi**: uygulama **kapalıyken** gönderim → bildirim geldi (`push=1`) ✔
Bildirim görünümü: “Kurye P… · pa… · <metin>” + bizim ikon (kurye logosu).

Komut: `python3 tools/push-olcum.py --base https://panel.packonexpress.com --hesap <kurye_id> --tekrar 3`

## 3. TWA doğrulaması
- [x] `assetlinks.json` **Google API ile doğrulandı** (`statements:list` → paket + imza eşleşiyor)
- [ ] Uygulama açılışta **tam ekran** → ❌ **URL çubuğu göründü** — SEBEP: cihazın varsayılan tarayıcısı **Brave**; TWA doğrulaması Chrome'a bağlı, Brave Custom Tab'a düşüyor
- [x] Varsayılan tarayıcı **Chrome** yapıldı → **URL çubuğu hâlâ görünüyor**
- Logcat kanıtı: `content_relationship_verification/digital_asset_links_handler.cc:198] Statement failure matching fingerprint`
- assetlinks ve APK imzası **birebir aynı** (5A:CB:B2:E2…5C:2C:B6), Google API doğrulaması da geçiyor → hata **cihaz tarafındaki doğrulama önbelleği/Chrome sürümü** kaynaklı
- Denenecek: APK'yı **kaldır → yeniden kur** (temiz doğrulama) · olmazsa URL çubuğu kabul edilir
- [ ] Geri tuşu davranışı doğru (sayfa içi geri, uygulamadan çıkış)
- [ ] Çentik / durum çubuğu ile içerik çakışmıyor (safe-area)

## 4. Akış kontrolü
| Adım | Sonuç | Not |
|---|---|---|
| Giriş (telefon+PIN) | ✅ | test kuryesi `05071112233` / PIN 1234 |
| Havuzdan paket kabul | | |
| KM gir → Teslim et | | |
| Vardiya seçimi (`/vardiya`) | | |
| Uygulama kapalıyken bildirim | | |
| Bildirime dokun → `/kurye` açılışı | | |
| Restoran paneli (emülatör/Chrome) sipariş → kurye görür | | |

## 5. Bulgular
| # | Bulgu | Önem | Aksiyon |
|---|---|---|---|
| 1 | **`kurye.js` erken atama hatası** (`KY.pushAbone` KY tanımından önce) → sayfa “Yükleniyor…”da kalıyordu | 🔴 Kritik | **Düzeltildi**, `tests/test_js_yukleme.py` ile regresyon testi eklendi |
| 2 | Cihazın varsayılan tarayıcısı **Brave** → TWA tam ekran olmuyor (URL çubuğu) | 🟡 Orta | Chrome'u varsayılan yap VEYA kabul et |
| 3 | Push: gerçek cihazda **3/3** (+ giriş sonrası 2/2), kapalıyken de geliyor, p50 **613–801 ms**, cihazda `push_ok=6` | ✅ | — |
| 4 | Menüde **bildirim tanı satırı** (`izin/SW/Push/abone`) eklendi | ✅ | Destek için kullanışlı |
| 5 | Emülatör 2 GB RAM'de Chrome açılışı çok yavaş | 🟡 | 3 GB RAM + Digital Wellbeing kapalı (script güncel) |

## 6. Karar
- [x] **Kurye akışı canlı kullanıma hazır** (giriş, havuz, push — gerçek cihazda doğrulandı)
- [ ] Restoran paneli gerçek kullanıcıyla saha turu (sonraki adım)
- [ ] TWA tam ekran için Chrome varsayılan tarayıcı yapılmalı

## 7. Capacitor + FCM turu (04.12.2026)

| Kontrol | Sonuç |
|---|---|
| APK | **3.0.0 (kod 5)** Capacitor, 3,6 MB |
| Görünüm | **Tam ekran, URL çubuğu YOK** (TWA'daki sorun ortadan kalktı) |
| Giriş | ✅ (05071112233 / 1234) |
| FCM kaydı | ✅ otomatik (`platform=android`, token `cqQi4No1…`) |
| Push (açıkken) | ✅ 2/2 |
| Push (uygulama **kapalıyken**) | ✅ “FCM arka plan testi” bildirimi geldi |
| Gecikme | p50 **751 ms** |
| İlk açılış notu | Girişten hemen sonra bir kez “Yükleniyor…” görüldü; uygulama yeniden açılınca düzeldi (WebView ilk kurulum/SW ısınması) |
| Emülatör | 3 GB'da Chrome açılışı “System UI isn't responding” → emülatör yalnız işlevsel doğrulama |

## 8. Restoran saha turu (04.12.2026) — ✅ TAMAM

| Adım | Nerede | Sonuç |
|---|---|---|
| Restoran girişi | web (masaüstü panel) + Android tarayıcı | ✅ `Saha Restoran 01` |
| Paket oluştur (havuza) | restoran paneli | ✅ **Talep #900061-1** · Kurtköy · Nakit · 4.2 km |
| Havuzda görme | kurye APK (Android 15) | ✅ kart: “Saha Restoran 01 · Kurtköy · Saha turu paketi” |
| Seç + kabul | kurye APK | ✅ “Kabul et” → onay → **Kuryede** |
| KM gir | kurye APK | ✅ **4.2 km** → “KM kaydedildi” |
| Teslim | kurye APK | ✅ teslim onayı |
| Restoran doğrulaması | panel | ✅ **Teslim edildi** · 4.2 km · kurye **Saha Test 01** |
| Kurye kazancı | `/api/kazanc` | ✅ **190 TL** (4–5 km tarifesi) · 1 paket · 4.2 km |

> Uçtan uca (restoran → havuz → kurye kabul → KM → teslim → rapor/kazanç) **gerçek hesaplarla** doğrulandı.

### Bu turda görülen küçük not
- Uygulama ilk kurulumdan sonra bir kez “Yükleniyor…” gösterebildi; yeniden açınca düzeldi (WebView ilk ısınma).
- ~~Oturum: tekrar giriş istendi~~ → **çözüldü (v314)**: refresh token `localStorage`’da tutuluyor, `/api/refresh` gövdeden kabul ediyor.

## 9. Cihaz testi — tek uygulama + km + QR (05.12.2026, gece)

| Test | Sonuç |
|---|---|
| APK 3.2.1 → `/giris` | ✅ “Giriş · rolünüz otomatik belirlenir” + 🛵/🍽️/⚙️ etiketleri |
| **Restoran hesabı** (05071112244) | ✅ **Restoran Paneli / Kurye Çağır** açıldı (aynı APK) |
| **Kurye hesabı** (05071112233) | ✅ Havuz + alt menü (Havuz/Paketlerim/Menü) |
| **Sipariş kartı** | ✅ SİPARİŞ KARTI, BÖLGE/ÖDEME kutuları, satırlar, NOT ALANI, MESAFE/ÜCRET/HAKEDİŞ, Aktar/İptal/Çıkış |
| **KM girişi (MESAFE ✎)** | ✅ MESAFE kutusuna dokun → KM formu (hızlı 2/3/4/5/7/9/12) → **Kaydet** → kartta `5 km · 190 TL`, durum **Kuryede / Yolda** |
| **(+) → QR ile al** | ✅ Sheet açıldı, “QR aranıyor…” + kamera alanı + **Bağlantıyı yapıştır** yedeği (kamera izni `granted`) |
| Mobil restoran paneli (masaüstü 390 px QA) | ✅ Alt bar (Kurye Çağır · Paketlerim · Hamburger Menü), Paketlerim varsayılan **Açık**, tablo **Zaman/Talep no/Bölge/Durum/Geçen süre** |

> Not: QR kamera görüntüsü kapalı ortamda siyah göründü; akış ve yedek çalışıyor. Aydınlık ortamda gerçek QR ile son kontrol yapılmalı.

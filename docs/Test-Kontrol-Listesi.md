# Sayfa Sayfa Test Kontrol Listesi

> Amaç: mağaza başvurusundan **önce** her ekranı senin gözünden doğrulamak.
> Not: Test hesapları **canlı veritabanındadır** (demo). Gerçek restoran/kurye verisiyle karıştırma.

## Test hesapları (canlı)
| Rol | Telefon | PIN | Not |
|---|---|---|---|
| Yönetici | `6005170703` | `1234` | tüm paneller |
| Kurye | `05071112233` | `1234` | “Saha Test 01” |
| Restoran | `05071112244` | `1234` | “Saha Restoran 01” |

**Tek giriş:** `https://panel.packonexpress.com/giris` → rol otomatik. APK da aynı ekranı açar.
**APK:** `https://panel.packonexpress.com/indir` → `kurye.apk` (3.2.1, kod 8)

---

## A. Giriş / genel
| # | Ekran | Kontrol | ✔/✘ |
|---|---|---|---|
| A1 | `/giris` | Telefon+PIN ile 3 rol ayrı ayrı giriyor; rol etiketleri görünüyor; “Destek/Gizlilik” linkleri çalışıyor | |
| A2 | `/giris` | **Oturum hatırlama**: giriş yap → uygulamayı kapat/aç → doğrudan kendi ekranı | |
| A3 | `/` | `panel.packonexpress.com` → `/giris`'e düşüyor (302) | |
| A4 | `/admin` (girişsiz) | `/giris`'e devrediyor | |
| A5 | Hatalı PIN | 3 hatadan sonra 5 dk kilit mesajı | |
| A6 | `/destek` | SSS açılıyor, e-posta bağlantısı, `/gizlilik` ve `/indir` linkleri | |
| A7 | `/gizlilik` | Metin okunuyor; hesap silme anlatımı | |
| A8 | `/indir` | APK indirme + iPhone “Ana Ekrana Ekle” adımları; sürüm 3.2.1 | |
| A9 | **Çıkış (kurye)** | Menü → Çıkış → **varsayılan `/giris`** ekranı (role özel login YOK) | |
| A10 | **Çıkış (restoran)** | Hamburger → Çıkış → **varsayılan `/giris`** | |
| A11 | Yönetici mobil | Header çentik altında değil; **sağ-alt yuvarlak ☰**; menü **2 sütun** | |
| A18 | **Yönetici çıkışı** | Çıkış → **varsayılan `/giris`** (logo + Şifremi unuttum); `/admin` oturumsuz açılınca da `/giris` | |
| A16 | **Destek geri** | `/destek` → **← Geri** giriş ekranına döner | |
| A13 | **Giriş ekranı** | Logo kartı · Telefon (05XXXXXXXXX) · **Şifre** · **Şifremi unuttum** (her zaman görünür) · Destek | |
| A17 | **Şifremi unuttum doğrulamaları** | Eksik numara → “05553332211 şeklinde olmalıdır.” · harf → “Sadece rakam girişi olmalıdır.” · kayıtsız → “Sistemde bu şekilde kayıt bulunamadı.” | |
| A14 | **Şifremi unuttum** (WhatsApp açıksa) | Telefon → **Gönder** → üstte “Şifreniz WhatsApp’a gönderildi · 05xx…” → giriş ekranı → o şifre ile giriş | |
| A15 | **Giriş (tek adım)** | Telefon + şifre → doğrudan panel; **kod sorulmaz** | |
| A12 | Menü öğeleri (3 panel) | Her öğe **kenarlıklı buton**; aktif öğede yeşil kenar/vurgu; alt sekmeler de kenarlıklı | |

## B. Kurye — `/kurye` (mobil) / APK
| # | Ekran | Kontrol | ✔/✘ |
|---|---|---|---|
| B1 | Header | **Kurye adı** yazıyor + **（+）** + durum çipi (Online/Offline) | |
| B2 | Alt menü | 🏊 Havuz · 📦 Paketlerim · ☰ Menü (aktif sekme vurgulu) | |
| B3 | Havuz | Kartlar; **Tümü / Restorana göre / Bölgeye göre** gruplama; grup başlığı + “N paket” | |
| B4 | Havuz | Kart **sade** (aksiyon butonu yok); dokun → seçim; alt bar “Kabul et” | |
| B5 | Paketlerim | Kart sade + “dokun → sipariş kartı” | |
| B6 | Sipariş kartı | SİPARİŞ KARTI, BÖLGE/ÖDEME kutuları, Sipariş no/Yetkili/Oluşturma/Kabul/Alım/Teslim/İptal, **Restoran satırı** (📍 Konum + 📞 Ara), NOT ALANI, MESAFE/ÜCRET/HAKEDİŞ, Aktar/İptal/Çıkış | |
| B7 | Sipariş kartı | **Kurye satırı YOK** (kendi kendini aramaz) | |
| B8 | **MESAFE ✎** | Dokun → KM formu → 4,5 gir → Kaydet → kartta `4,5 km` + ücret; durum **Kuryede / Yolda** | |
| B9 | Not | Kurye notu **Düzenle** → kaydet → kartta görünür | |
| B10 | Aktar | Havuza bırak ✔ / Kuryeye gönder ✔ (teklif 15 dk) | |
| B11 | İptal | 9 gerekçe + onay; iptal sonrası paket listeden düşer, hakediş “tam ücret” | |
| B12 | Menü | Geçmiş ve kazanç · Vardiyalarım · Destek · **Hesabımı sil** · Çıkış | |
| B13 | **（+）→ Kod ile al** | 4 haneli kod → “Paket sende” | |
| B14 | **（+）→ QR ile al** | Kamera açılıyor; olmazsa **Bağlantıyı yapıştır** çalışıyor | |
| B15 | Bildirim | 🔔 izin → yönetici test bildirimi geliyor (kapalıyken de) | |
| B16 | Destek | Yönetici telefonları + **Ara** | |

## C. Restoran — `/restoran`
| # | Ekran | Kontrol | ✔/✘ |
|---|---|---|---|
| C1 | Mobil alt menü | 🛵 Kurye Çağır · 📦 Paketlerim · ☰ **Hamburger Menü** (üstte ☰ yok) | |
| C2 | Hamburger menü | Paketlerim/Rapor/Sistem/Profil/Destek/Yenile + **Çıkış** | |
| C3 | Kurye Çağır | Bölge + Ödeme + Not → **HAVUZA AT** (kart havuzda göründüğü an kalkar, talep no “Son gönderilenler”de) | |
| C4 | Kurye Çağır | **KURYEYE AT (QR)** → QR çıkıyor; kurye okutunca panelden kaybolur | |
| C5 | Paketlerim | **Varsayılan filtre “Açık”**; çipler: Tümü/Açık/Bekleyen/Yolda/Teslim + Ödenmemiş/Kapalı/↻ Yenile | |
| C6 | Paketlerim tablo | **Zaman · Talep no · Bölge · Durum · Geçen süre**; satıra tıkla → **sipariş kartı** | |
| C7 | Sipariş kartı | **Restoran satırı YOK**; Kurye satırı var; Restoran notu **Düzenle**; **Aktar YOK**; İptal + Çıkış | |
| C8 | Rapor | Aralık (bugün/hafta/ay/tümü/özel), **Paket | Ödeme** sekmeleri, kurye dökümü, CSV | |
| C9 | Sistem | Çalışma saatleri, fiyat tablosu, ödeme tipleri, bölgeler, 5 kural metni | |
| C10 | Profil | Ad/telefon görünümü, PIN değiştir, **Hesabımı sil** | |
| C11 | Destek | Yöneticilere **Ara** | |
| C12 | İptal | Paket iptali + hakediş önizlemesi | |

## D. Yönetici — `/admin`
| # | Ekran | Kontrol | ✔/✘ |
|---|---|---|---|
| D1 | Saha | Canlı sayaçlar (online/meşgul/havuz/geciken/ödenmeyen), 3 kolon ≥1100px, satıra tıkla → sağ drawer | |
| D2 | Saha → sipariş kartı | **Yönetici kartı**: Restoran + Kurye satırları, 3 not (**Yönetici notu** düzenlenebilir), Aktar/İptal/Çıkış | |
| D3 | Kuryeler | Tablo, sıralama, toplu Aktif/Pasif, CSV, PIN sıfırla | |
| D4 | Restoranlar | Tablo, düzenleme, aktif/pasif, CSV | |
| D5 | Raporlar | Aralık + bölge grafiği + kurye/restoran tabloları + CSV | |
| D6 | Ödemeler | Kurye kartları, döküm, **toplu ödeme** | |
| D7 | Vardiyalar | Hafta gezinme, ızgara, slot ekle/sil, çalışma saatleri, gün/hafta kopya, yayın, **gelmedi** işareti, bekleme listesi | |
| D8 | Sistem | Tarife aralıkları, çalışma saatleri, limit, bölgeler, kurallar | |
| D9 | Profil | Kendi bilgileri + PIN | |
| D10 | Bakım/Yedek | Bakım anahtarı, yedek listesi, geri yükleme, zaman yolculuğu | |
| D11 | Bilgi | Sürüm, kanal durumu (push/webpush/fcm), cihaz sayaçları, **test bildirimi** | |
| D12 | Gün sonu | Özet + Telegram/push gönderimi | |

## E. Vardiya — `/vardiya` (kurye)
| # | Kontrol | ✔/✘ |
|---|---|---|
| E1 | Boş slotlar · Slotlarım · Aktarımlar sekmeleri | |
| E2 | Slot seç → **kısa rezervasyon (3 dk)** geri sayımı → Onayla | |
| E3 | Slottan bırak → havuza düşüyor | |
| E4 | Aktarım teklifi: onay/red + geri çek | |
| E5 | Bekleme listesi: sıraya gir / ayrıl | |

## F. Bilinen sınırlar (şimdilik normal)
- **iOS**: native uygulama yok → Safari → “Ana Ekrana Ekle” (push 16.4+).
- **QR kamera**: kapalı/az ışıklı ortamda siyah görünebilir → “Bağlantıyı yapıştır” yedeği.
- **Konum izni istenmez** (cihaz GPS’i kullanılmıyor; restoran konumu sunucudan).
- `panel /` → `/admin` → `/giris` zinciri (kenar kuralı) — davranış doğru.
- Mağaza başvuruları **ertelendi** (senin kararın); AAB hazır.

## Not aldığın yer
Bulduğun hatayı `Tasks.md` altına tek satır yaz ya da bana söyle: ekran + beklenen/gerçek davranış + ekran görüntüsü yeterli.

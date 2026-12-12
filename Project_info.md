# Proje künyesi

## Güncel künye (12.12.2026)
- **PackOn Express** — Cloudflare Workers + D1, tek uygulama (APK/PWA), tek giriş `/giris`, rol otomatik.
- **Telegram tamamen kaldırıldı**; `bot.py` + `kurye/` dondurulmuş legacy (davranış referansı). Geçerli kaynak `cf/`.
- Canlı `panel.packonexpress.com` · sürüm/asset bilgisi `index.md` · roller/modüller/denklemler → `docs/Sistem-Ozeti.md`.
- Para: kredi (ön ödemeli) cari + iki ödeme kovası (`restoran_odendi` / `kurye_odendi`) · bildirim FCM + Web Push.
- Aşağıdaki metin **legacy dönem** künyesidir; güncel bilgi için yukarıdaki satırlar ve `docs/Sistem-Ozeti.md` geçerlidir.

---

# Legacy künye (Telegram botu)

**Telegram Kurye Botu v2** — Restoran paket taleplerini kurye firması adına Telegram üzerinden yöneten operasyon uygulaması.

- Roller: yönetici, restoran, kurye. **Hesabı yalnız yönetici açar** (ad soyad/telefon + PIN); giriş **telefon + 4 haneli PIN** (24 saat HMAC token), rol otomatik belirlenir; ilk girişte PIN değiştirme zorunlu. Hesaplar aktif/pasif/silinmiş olabilir.
- Teknoloji: Python 3.11+, standart kütüphane, SQLite, Telegram Bot API (long polling + ayrı gönderim işçisi).
- Öne çıkanlar: tek kart talep formu, atomik tekli/toplu kabul, 10 sn öncelik, bölgeye göre havuz + ✅/⬜ seçim, arıza aktarımı (🔔 bildirim, onay, geçmiş), sipariş iptali (neden/onay, 10 dk ücret kuralı, 🔴 kart), restoran profili (yetkili/telefon/konum) + harita/arama düğmeleri, bölge/telefon/tarife yönetimi, rol bazlı komut menüleri, durum etiketleri, dosya yok sayma, raporlar.
- Kurulum: `Readme.md`, `Kurulum-Kilavuzu.md`. Mimari: `Mimari.md`. Doğrulama: `Test-Raporu.md`, `Canli-Pilot-Raporu.md`.
- **Cloudflare sürümü (canlı):** `cf/` — Worker + D1 + Mini App. Yeni modüller: `cf/src/assign.ts` (QR/PIN ile kurye atama claim'i), `apiadmin.parseKonum()` (Maps linki/`lat,lng` → koordinat), `cf/src/events.ts` (`package_events` denetim izi), `cf/src/autooffer.ts` (cron + `notify_outbox` kuyruğu).
- Destek: yöneticiler **Profil → Yöneticiler**'de eklenir; restoran/kurye **Destek** sayfasında görür (Ara).
- **Yönetim Paneli (web, P1 tamam):** koyu tema (`cf/public/adm.css`), gruplu sol menü + sticky üst bar, **telefon/PIN giriş ekranı** (`adm-login.js`), Kuryeler/Restoranlar tablo + toplu işlem + CSV, Saha 3 kolon + sağ drawer, Raporlar (aralık + bölge grafiği + CSV), klavye kısayolları, Sistem/Profil/Bakım düzeni. Rehber: `docs/Yonetim-Paneli.md`.
- **Vardiya modülü (V1–V6 tamam):** 1 saatlik hücre + kapasite, gün bazlı çalışma saatleri (gece penceresi), yayın kapısı, **atomik seçim**, **kısa rezervasyon (hold, 180 sn)**, aktarım (60 dk / 15 dk onay / iz kaydı), havuz, **yumuşak blok (±30 dk toparlanma)**, cron (süre dolumu + hafta devri). Rehber: `docs/Vardiya.md`.
- **Restoran web paneli** (`/restoran`, v275–v286): tek sayfa **Kurye Çağır** (bölge/ödeme/not → Havuza At veya Kuryeye At (QR); havuza düşen kart anında kalkar, talep no “Son gönderilenler”de) · Paketlerim (kart/iptal/kurye iptal bildirimi) · Rapor (Paket|Ödeme, aralık, kurye dökümü, toplu ödeme) · Sistem (fiyat tablosu, ödeme tipleri, kurallar) · Profil · Destek. Rehber: `docs/Restoran-Paneli.md`.
- **Panel onayları uygulama içi**: hiçbir panelde `confirm/alert/prompt` yok (`UI.onay` / `RP.onay` / sheet).
- Sonraki hedef: **çoklu kullanıcı yük testi** (10 restoran + 20 kurye) → sonra PackOn Express Faz 2.
- Bot görünen adı: **Kurye Paket Servis** · kullanıcı adı: `@YunusKuryePilot_4862_bot` (Telegram bot username değişimini BotFather'dan kaldırdı → değiştirilemiyor).

## Proje durumu (27.11.2026)

| Alan | Değer |
|---|---|
| Durum | **Legacy / frozen** — yeni özellik eklenmez |
| Plan | **Workers Paid $5/ay** (26.11.2026) |
| Aktif sürüm | Cloudflare **`61bb86f9`** · asset **`v286`** · e2e **464/464** · cron **15/15** · yoğun 15/15 · vardiya-yaris 13/13 · staging var |
| Yayın | `https://panel.packonexpress.com/` (yönetici `/admin`) · kurye vardiya `/vardiya` |
| Yeni proje | `~/Masaüstü/Kurye-Flow-Mobil` — **PackOn Express** (çok bölgeli SaaS + Android) |
| Geri alma | tenant fazı `28c9837` → `8c55b6c` ile çıkarıldı; `cf/` = `676f01d` |

## Mobil dağıtım (07.12.2026)
- **Tek uygulama (Model B)**: APK 3.2.1 (kod 8) · `server.url = /giris` · rol otomatik → `/kurye` · `/restoran` · `/admin`
- **Play AAB**: `kurye-3.2.1.aab` (CI `android-aab.yml`) — mağaza başvurusu ertelendi
- iOS: şimdilik PWA (Safari → Ana Ekrana Ekle); native iOS Apple Developer sonrası

## Bildirim/doğrulama kanalları (07.12.2026)
- **Push**: FCM (Capacitor APK) + Web Push/VAPID (PWA/TWA) — `bildirim.ts`, `fcm.ts`, `webpush.ts`.
- **Netgsm OTP SMS**: `sms.ts` — WhatsApp gönderemezse **yedek kanal** (`POST /sms/v3/send/otp`, Bearer token 55 dk önbellek, ASCII metin, `jobId` günlüğü). Sırlar: `SMS_API_KEY`, `SMS_BASLIK` (şu an `YOZKRAKSOGL`; `PACKON` başvurusu bekliyor).
- **WhatsApp Cloud API**: `whatsapp.ts` — yalnız **şifre hatırlatma**; Meta app `PackOn Express` (App ID `1404307179443198`), test numarası `+1 555 645 0451`, Phone ID `1553809384475477`, `WA_TOKEN` System User (süresiz), şablon `packon_giris_sifresi` (AUTHENTICATION, tr).
- **Telegram**: tamamen kaldırıldı (F4).

## Ön ödemeli (kredi) cari sistemi — 09.12.2026
- Restoran iki modda çalışır: **kredi** (restoran→admin→kurye) veya **anlık** (restoran→kurye doğrudan).
- Kurye alacağı iki kovada izlenir: **restorandan** (anlık paketler, `payment_received=0`) ve **sistemden** (kredi hakedişleri, kurye carisi).
- Açılış göçü: mevcut ödenmemiş paketler 880 TL olarak carilere `acilis` hareketiyle aktarıldı.
- **Kredi yükleme:** Yönetici → Restoranlar → satırdaki **💰 Kredi Yükle** ya da **Kredi / Cari** sayfası → `POST /api/yonetim/kredi` (+kredi hareketi).
- **Çalışma tipi** restoran kaydında/düzenlemesinde seçilir (Bakiyeli/Anlık + kredi limiti).

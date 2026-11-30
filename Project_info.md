# Proje künyesi

**Telegram Kurye Botu v2** — Restoran paket taleplerini kurye firması adına Telegram üzerinden yöneten operasyon uygulaması.

- Roller: yönetici, restoran, kurye. **Hesabı yalnız yönetici açar** (ad soyad/telefon + PIN); giriş **telefon + 4 haneli PIN** (24 saat HMAC token), rol otomatik belirlenir; ilk girişte PIN değiştirme zorunlu. Hesaplar aktif/pasif/silinmiş olabilir.
- Teknoloji: Python 3.11+, standart kütüphane, SQLite, Telegram Bot API (long polling + ayrı gönderim işçisi).
- Öne çıkanlar: tek kart talep formu, atomik tekli/toplu kabul, 10 sn öncelik, bölgeye göre havuz + ✅/⬜ seçim, arıza aktarımı (🔔 bildirim, onay, geçmiş), sipariş iptali (neden/onay, 10 dk ücret kuralı, 🔴 kart), restoran profili (yetkili/telefon/konum) + harita/arama düğmeleri, bölge/telefon/tarife yönetimi, rol bazlı komut menüleri, durum etiketleri, dosya yok sayma, raporlar.
- Kurulum: `Readme.md`, `Kurulum-Kilavuzu.md`. Mimari: `Mimari.md`. Doğrulama: `Test-Raporu.md`, `Canli-Pilot-Raporu.md`.
- **Cloudflare sürümü (canlı):** `cf/` — Worker + D1 + Mini App. Yeni modüller: `cf/src/assign.ts` (QR/PIN ile kurye atama claim'i), `apiadmin.parseKonum()` (Maps linki/`lat,lng` → koordinat), `cf/src/events.ts` (`package_events` denetim izi), `cf/src/autooffer.ts` (cron + `notify_outbox` kuyruğu).
- Destek: yöneticiler **Profil → Yöneticiler**'de eklenir; restoran/kurye **Destek** sayfasında görür (Ara).
- **Yönetim Paneli (web, P1 tamam):** koyu tema (`cf/public/adm.css`), gruplu sol menü + sticky üst bar, **telefon/PIN giriş ekranı** (`adm-login.js`), Kuryeler/Restoranlar tablo + toplu işlem + CSV, Saha 3 kolon + sağ drawer, Raporlar (aralık + bölge grafiği + CSV), klavye kısayolları, Sistem/Profil/Bakım düzeni. Rehber: `docs/Yonetim-Paneli.md`.
- **Vardiya modülü (V1–V6 tamam):** 1 saatlik hücre + kapasite, gün bazlı çalışma saatleri (gece penceresi), yayın kapısı, **atomik seçim**, **kısa rezervasyon (hold, 180 sn)**, aktarım (60 dk / 15 dk onay / iz kaydı), havuz, **yumuşak blok (±30 dk toparlanma)**, cron (süre dolumu + hafta devri). Rehber: `docs/Vardiya.md`.
- Sonraki hedef: PackOn Express Faz 2 (Süper Admin paneli).
- Bot görünen adı: **Kurye Paket Servis** · kullanıcı adı: `@YunusKuryePilot_4862_bot` (Telegram bot username değişimini BotFather'dan kaldırdı → değiştirilemiyor).

## Proje durumu (27.11.2026)

| Alan | Değer |
|---|---|
| Durum | **Legacy / frozen** — yeni özellik eklenmez |
| Plan | **Workers Paid $5/ay** (26.11.2026) |
| Aktif sürüm | Cloudflare **`628e0103`** · asset **`v267`** · e2e **432/432** · cron **15/15** · yoğun 15/15 · **vardiya-yaris 13/13** · staging var |
| Yayın | `https://kurye.packonexpress.com/` (yönetici `/admin`) · kurye vardiya `/vardiya` |
| Yeni proje | `~/Masaüstü/Kurye-Flow-Mobil` — **PackOn Express** (çok bölgeli SaaS + Android) |
| Geri alma | tenant fazı `28c9837` → `8c55b6c` ile çıkarıldı; `cf/` = `676f01d` |

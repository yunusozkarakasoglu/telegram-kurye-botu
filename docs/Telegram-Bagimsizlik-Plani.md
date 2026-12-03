# Telegram Bağımlılığından Kurtulma — Plan ve Durum

Hedef: kurye **APK/iOS**, restoran **web (responsive)**, yönetici **web (responsive)**.
Telegram yalnız *opsiyonel yedek kanal* olarak kalabilir.

## Bağımlılık envanteri

| Kapı | Yer | Durum |
|---|---|---|
| Kimlik (initData) | `src/auth.ts` `identity/verifyInitData`, `api.ts` `x-telegram-init-data` | 🟡 Telefon+PIN var; initData yalnız otomatik giriş |
| Bildirim | `src/telegram.ts`, `bot.send`, `notify_outbox` | 🔴 (F0 ile soyutlandı: `src/bildirim.ts`) |
| Giriş kapısı | `/webhook`, `/start`, `t.me` davet linkleri | 🟡 |
| Mini App UI | `public/app.js`, `theme.js`, `vendor/telegram-web-app.js` | 🟢 Kurye PWA (F1) + mevcut panel/restoran web |
| Veri | `accounts.tg_chat_id` | 🟢 `devices` tablosu eklendi |

## Fazlar

| Faz | İş | Durum | Sürüm |
|---|---|---|---|
| **F0** | **Bildirim katmanı**: `bildir()` → push → telegram; `devices` + `/api/cihaz` | ✅ | v287 |
| **F1** | **Kurye PWA `/kurye`**: giriş, Havuz (kabul), Paketlerim (KM/teslim), Geçmiş+Kazanç, Vardiyalarım, Destek · manifest + service worker | ✅ | v288 |
| **F2** | Kimlik sertleştirme: refresh 7 gün + rotation/jti iptal + HttpOnly çerez + **erişim 15 dk** + **rotation toleransı 120 sn** + **CSRF Origin kontrolü** + istemci otomatik yenileme ✅ · kalan: initData varsayılan kapalı | ✅ | v290 |
| **F3-web** | **Web Push (VAPID + aes128gcm)** — PWA'ya gerçek bildirim, sağlayıcı hesabı gerekmez | ✅ | v291 |
| **F3-native** | Capacitor (APK/iOS) + **FCM/APNs** + arka plan konum (Firebase + Apple hesabı şart) | ⏳ | — |
| **F4** | Telegram sökümü: **`TELEGRAM_KAPALI=1` bayrağı** (webhook 410, bildirim atlar, initData reddedilir) ✅ · kalan: kodu silmek + `t.me` linklerini değiştirmek | 🟡 | v289 |
| **F5** | **PWA manifest** (`/admin`, `/restoran`) ✅ · kalan: rötuş/tur | 🟡 | v289 |

## Kurye PWA (F1) — kullanım
- `https://panel.packonexpress.com/kurye` → telefon + PIN
- Android Chrome: **“Ana ekrana ekle”** → tam ekran uygulama gibi (manifest `standalone`)
- Sekmeler: **Havuz** (çoklu seçim → Kabul et) · **Paketlerim** (📏 KM gir → ✅ Teslim ettim)
- Menü: Online / Meşgul / Offline · Geçmiş+Kazanç · Vardiyalarım · Destek · Çıkış
- Service worker: kabuk önbelleği (offline açılış) + `push` altyapısı hazır

## Sıradaki teknik adımlar
1. **F2**: `/api/refresh` + `refresh_tokens(jti)`; web'de `HttpOnly` çerez; kurye PWA'da bearer; CSRF.
2. **F3**: Capacitor sarmalama → `devices.platform = android|ios`; FCM/APNs gönderimi `pushGonder()` içine.
3. **F4**: `index.ts` webhook dalı ve `telegram.ts` kaldırılır; davet/QR linkleri kendi alan adımıza döner.
4. **F3-native**: Firebase projesi + Apple Developer → `pushGonder()` içindeki TODO yeri doldurulur.

## Web Push (v291) — nasıl çalışır
1. Kurye `/kurye` → menü → **🔔 Bildirimleri aç** → izin + abonelik.
2. Abonelik `devices` tablosuna (`platform='web'`, token = abonelik JSON'u) yazılır.
3. Sunucu `bildir()` → `pushGonder()` → VAPID imzalı `aes128gcm` gövde → push servisi.
4. 404/410 dönen abonelik **otomatik silinir**; push gitmezse **Telegram yedeği** devreye girer.

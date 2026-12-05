# Telegram Bağımlılığını Sökme (F4) — Plan ve Durum

Hedef: **Telegram opsiyonel yedek kanal**. Birincil: PWA/TWA APK + Web Push (Cloudflare).

## Bugün nerede duruyoruz

| Kapı | Durum | Not |
|---|---|---|
| **Bildirim** | ✅ Bağımsız | `src/bildirim.ts` → **push (VAPID → Web/TWA/iOS-PWA)** → Telegram yedek |
| **Kimlik** | ✅ Bağımsız | Telefon + PIN (15 dk erişim + 7 gün refresh) · `initData` yalnız `TELEGRAM_KAPALI≠1` iken |
| **Giriş/link** | ✅ Bağımsız | Bot menü düğmesi + webhook **panel host**; kurulum mesajı **APK/PWA** odaklı |
| **Mini App (`/app`)** | 🟡 Legacy | Panel host'ta Cloudflare kenarında 302 → `/admin`; artık kullanılmıyor |
| **Bot etkileşimi** (`/webhook`: menü, form, davet) | 🟡 Yedek | `TELEGRAM_KAPALI=1` → **410** |

## Bayrak: `TELEGRAM_KAPALI=1`

Açıldığında:
- `/webhook` → **410** (bot komutları durur)
- `bildir()` → Telegram'a **düşmez** (yalnız push)
- `identity()` → **initData kabul edilmez** (yalnız telefon+PIN)

**Doğrulandı (yerel, `--var TELEGRAM_KAPALI:1`)**: `/saglik` 200 · `/webhook` **410** · giriş çalışıyor ·
kurulum mesajında **`t.me` yok**, APK/PWA adımları var, `install.telegram_kapali = true`.

```bash
# canlıda kapatmak için (worker secret/vars):
npx wrangler secret put TELEGRAM_KAPALI   # değer: 1
# geri açmak: secret'ı sil → wrangler secret delete TELEGRAM_KAPALI
```

> ⚠️ Kapatmadan önce **push'un çalıştığını** doğrula: `/api/cihaz` listesinde `web` cihazı olmalı ve
> `POST /api/yonetim/bildirim-test` → `sonuc.push ≥ 1`.

## Kod sökümü (bayrak açıkken yapılır)

| Sıra | Dosya | Ne |
|---|---|---|
| 1 | `src/index.ts` | `/webhook` dalı + `TELEGRAM_KAPALI` kontrolü kaldırılır |
| 2 | `src/telegram.ts` | Silinir (Bot API istemcisi) |
| 3 | `src/core.ts` | `tg` istemcisi ve `drainOutbox` telegram yolu kaldırılır (push-only kalır) |
| 4 | `src/auth.ts` | `verifyInitData` yolu kaldırılır (yalnız telefon+PIN) |
| 5 | `src/apiadmin.ts` | `BOT_USERNAME`, `t.me` davet linkleri, Telegram kurulum satırları temizlenir |
| 6 | `src/vardiyabildirim.ts` / `vardiyabekleme.ts` | `bildir(..., sadeceTelegram)` parametresi sadeleşir |
| 7 | `cf/public/vendor/telegram-web-app.js` + `theme.js` TG init | Kaldırılır |
| 8 | Worker secret | `BOT_TOKEN`, `WEBHOOK_SECRET`, `BOT_USERNAME` silinir |

## Geri dönüş
- Sürüm geri alma: `./tools/yayin.sh --geri-al <önceki-id>`
- `TELEGRAM_KAPALI` silinmesi → webhook yeniden açılır (bot token hâlâ duruyorsa)
- Push kanalı bozulursa: `bildirim.ts` zaten fail-soft, Telegram yedeği bayrak kapalıyken çalışır

## Kalan işler (F4 sonrası)
- `/app` (Mini App) yolu tamamen kaldırılıp `index.html` yalnız web arayüzü olarak kalır
- `t.me` davet akışı yerine **QR/PIN ile kurye bağlama** (panelde hazır)

---

## ✅ UYGULANDI (04–05.12.2026)

| Adım | Durum |
|---|---|
| `TELEGRAM_KAPALI=1` canlıda | ✅ (kalıcı) |
| `/webhook` | ✅ **her zaman 410** — istek işleyici kaldırıldı, `bot.process` bağlantısı silindi |
| `verifyInitData` + `authenticate` | ✅ **silindi** (`auth.ts`) → kimlik yalnız **telefon + PIN** |
| `/api/giris` içindeki initData eşleştirmesi | ✅ kaldırıldı (`tg_linked` artık hep `false`) |
| `vendor/telegram-web-app.js` | ✅ 4 HTML'den kaldırıldı (index/vardiya/admin/kurye) |
| `Bot.send()` / `drainOutbox()` Telegram çağrıları | ✅ kaldırıldı → **yalnız push**; gönderilemezse üstel geri çekilme + `dead` (korundu) |
| `t.me` linkleri (kurulum mesajı, davet, QR) | ✅ kaldırıldı → **`panel.packonexpress.com`**; QR artık `…/kurye?atama=<token>` |
| **QR / PIN ile paket alma (Telegram'sız)** | ✅ yeni: `?atama=` → teklif sheet'i → “Paketi al”; menüde **🔢 Kod ile paket al** |
| Secret temizliği | ✅ `WEBHOOK_SECRET`, `BOT_USERNAME` **silindi** |
| `BOT_TOKEN` | ⚠️ **KALDI** — artık yalnız **HMAC anahtarı** (PIN/oturum token'ları). Yeniden adlandırma: `AUTH_SECRET` (sıradaki adım) |

**Doğrulama:** `/webhook` **410** · giriş **200** · `/admin` `/kurye` **200** · e2e **554/554** · cron **15/15** · tutarlılık **TEMİZ**

## ✅ Temizlik turu (v319)
1. ✅ `src/telegram.ts` **silindi**; `core.tg` **no-op** taşıyıcıya dönüştü (ağ çağrısı yok).
2. ✅ `vendor/telegram-web-app.js` **silindi** (+ `VENDOR` listesinden çıkarıldı, mühür 23 dosya).
3. ✅ `pin.ts` **`AUTH_SECRET`** desteği (`AUTH_SECRET || BOT_TOKEN`).

## ✅ Tamamlandı (v320)
- [x] **`AUTH_SECRET`** yeni rastgele 256-bit değerle yazıldı (`~/.pi/packone-auth-secret`).
- [x] **`BOT_TOKEN` silindi**; kalan secret'lar: `AUTH_SECRET`, `GH_YEDEK_REPO`, `GH_YEDEK_TOKEN`, `PANEL_URL`.
- [x] `/api/yonetim/bot-host` kaldırıldı · `kanalDurumu.telegram = false`.
- Not: anahtar değiştiği için **tüm oturumlar bir kez yenilendi** (PIN'ler aynı, kullanıcı sadece tekrar giriş yapar).
- [ ] (isteğe bağlı) Eski bot modülleri (`forms.ts`, `adminops.ts`, `pool.ts` içindeki menü/form akışları) tamamen silinir — davranış etkisi yok, yalnız paket boyutu.
- [ ] **Kullanıcı duyurusu**: bir kez yeniden giriş gerekiyor (whatsapp/SMS panosu).

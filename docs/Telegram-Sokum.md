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

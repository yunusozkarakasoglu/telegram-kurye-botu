# Bildirim Kanalları — Durum, Ölçüm, Kurulum

Kanal sırası: **Web Push (VAPID)** → Telegram (yedek) → hiçbiri. Kod: `src/bildirim.ts`, `src/webpush.ts`.

## Kanallar

| Kanal | Nerede çalışır | Hesap | Durum |
|---|---|---|---|
| **Web Push** | PWA (Chrome/Android), **TWA APK**, iOS 16.4+ (ana ekrana eklenmiş) | Yok — VAPID Cloudflare'da | ✅ Canlı |
| **Telegram** | Bot üzerinden (`TELEGRAM_KAPALI≠1`) | Bot token | 🟡 Opsiyonel yedek |
| **FCM** | Chrome'suz cihaz / native iOS | Firebase (ücretsiz) | ⏳ Opsiyonel, kurulmadı |

Env: `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (worker secret). `kanalDurumu()` `/api/cihaz` ve
`/api/yonetim/bildirim-durum` yanıtlarında görünür.

## Ölçüm (v308)

| Araç | Ne yapar |
|---|---|
| `tools/push-olcum.py` | Kanal durumu + hedef hesaba N kez test bildirimi → **push sayısı, sunucu ms, uçtan uca ms, p50/max** |
| `GET /api/yonetim/bildirim-durum` | `kanallar`, `platformlar` (adet/son başarı/hata), `toplam {cihaz, hesap, ok, hata}`, son 10 ölçüm satırı |
| `POST /api/yonetim/bildirim-test` | Tek hesaba test bildirimi → `{push, telegram, ms}` |
| `devices` tablosu | `last_ok_at`, `push_ok`, `push_fail`, `last_error` — cihaz bazlı sağlık |

```bash
python3 tools/push-olcum.py                                   # sadece durum
python3 tools/push-olcum.py --hesap 910003 --tekrar 3         # gecikme ölçümü
python3 tools/push-olcum.py --base https://panel.packonexpress.com --hesap 910003
```

**Ölçülen (e2e, sahte push servisi)**: `push=1`, VAPID imzası doğrulandı, `aes128gcm` payload çözüldü,
sunucu gecikmesi `ms` alanında; kanal günlüğü `app_logs` (`source='push'`, `push=N telegram=0 Nms`).

## Cihaz yaşam döngüsü
- Kayıt: `POST /api/cihaz {platform, token}` (web'de abonelik JSON'u).
- **Budama**: hesap başına **en yeni 5** cihaz tutulur (`cihazKaydet`).
- **Sessiz temizlik (cron)**: `push_fail ≥ 10` veya 90 gündür hiç başarılı gönderim yok → `active=0`.
- Push 404/410 dönerse abonelik anında silinir.

## TWA APK'da bildirim (kullanıcı akışı)
1. `panel.packonexpress.com/indir` → APK (TWA 2.0.0) kur → aç.
2. Menü → **🔔 Bildirimleri aç** → tarayıcı izni.
3. Abonelik `devices`'a `platform='web'` olarak yazılır; **uygulama kapalıyken de** bildirim gelir.
4. Kanal testi: yönetici paneli → `POST /api/yonetim/bildirim-test` veya `tools/push-olcum.py`.

## Sorun giderme

| Belirti | Olası neden | Çözüm |
|---|---|---|
| `push: 0` | Kayıtlı cihaz yok | Kullanıcı 🔔 açsın; `/api/cihaz` listesini kontrol et |
| `push: 0`, hata 401/403 | VAPID anahtarı uyuşmuyor | `VAPID_PUBLIC`/`PRIVATE` çiftini yenile, cihaz yeniden abone olsun |
| `abone_olu` (404/410) | Abonelik iptal | Abonelik otomatik silinir; kullanıcı yeniden açar |
| Bildirim gelmiyor (APK) | Chrome yok / URL çubuğu görünüyor | Chrome kur / `assetlinks.json` doğrula |
| Gecikme yüksek | Push servisi yavaş (FCM/Apple) | `push-olcum.py` ile p50/max ölç, tekrar dene |

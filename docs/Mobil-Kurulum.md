# Mobil Kurulum — Market Dışı Dağıtım

Kullanıcıya **link** verilir: `https://panel.packonexpress.com/indir` · APK sürümü **1.1.0** (hedef: panel host)

| Platform | Ne indirir | Durum |
|---|---|---|
| **Android** | **APK** (3 MB, imzalı) → kurulur, tam ekran açılır | ✅ **Hazır ve canlı** |
| **iPhone / iPad** | Dosya **yok** (Apple izin vermiyor) → **Safari → Paylaş → Ana Ekrana Ekle** | ✅ Aynı sayfada anlatılıyor |

> iPhone’da market dışı kurulum (APK benzeri) **mümkün değil**; tek ücretsiz yol ana ekrana ekleme
> (iOS 16.4+ bildirim dâhil çalışır). Gerçek `.ipa` için Apple Developer hesabı (99 USD/yıl)
> + cihaz kaydı (ad-hoc) veya TestFlight gerekir.

---

## 1. Android APK — nasıl üretildi

| Parça | Yer |
|---|---|
| Capacitor projesi | `mobile/` (`capacitor.config.json`, `www/`, `android/`) |
| Uygulama kimliği | `com.packonexpress.kurye` · ad **Kurye Paket Servis** |
| Açılış | `server.url = https://panel.packonexpress.com/kurye` (canlı site, tam ekran) |
| Derleme | **GitHub Actions** → `.github/workflows/android-apk.yml` (JDK 21 + Android SDK 35) |
| İmza | `~/.pi/packone-kurye.jks` (alias `kurye`) — şifre `~/.pi/packone-kurye-pass` |
| CI sırları | `KEYSTORE_B64`, `KEYSTORE_PASS`, `KEY_ALIAS` (repo secrets) |
| Yayın dosyası | `cf/public/indir/kurye.apk` + `surum.json` (sha256, boyut) |

**Yeni sürüm yayınlama:**
1. `Actions → Android APK → Run workflow` → `surum` (ör. 1.1.0), `surum_kodu` **artırılarak** (2, 3…).
2. Bitince: `gh run download <run-id> -D /tmp/apk` → `cp /tmp/apk/kurye-apk/*.apk cf/public/indir/kurye.apk`
3. `python3 - <<'PY' …` ile `indir/surum.json` sha256/boyut güncelle (veya `tools/apk-yayinla.sh`).
4. `python3 tools/surum-kontrol.py --muhurle && ./tools/yayin.sh --hizli`

> ⚠️ **İmza anahtarı kaybolursa** yeni APK eskisinin üzerine kurulamaz (kullanıcı önce kaldırmak zorunda).
> `~/.pi/packone-kurye.jks` yedekte (private repo) tutulmalıdır.

---

## 2. Android kurulum akışı (kullanıcı)

1. `panel.packonexpress.com/indir` → **APK indir**
2. Bildirime dokun → “Bilinmeyen kaynaklara izin ver” → **İzin ver**
3. **Yükle** → **Aç**
4. Telefon + PIN ile giriş

Kurulum dosyası: `com.packonexpress.kurye` · `versionCode 1` · imza SHA-256
`5bacb2e2…5c2cb6` · Play Protect, imzasız/yanlış imzalı APK’ları zaten engeller.

---

## 3. iPhone kurulum akışı

1. Safari → `panel.packonexpress.com/kurye`
2. **Paylaş** (□↑) → **Ana Ekrana Ekle** → **Ekle**
3. Simgeye dokun → menü → **🔔 Bildirimleri aç** → izin ver

Kısıtlar (iOS PWA): arka planda sürekli konum yok, push yalnız ana ekrana ekliyken, mağaza güncellemesi yok (her açılışta ağdan yüklenir).

---

## 4. İki APK türü (v2.0.0'dan itibaren **TWA** yayında)

| | TWA (2.0.0 · güncel) | Capacitor (1.2.0 · eski) |
|---|---|---|
| Motor | **Chrome** (Android'de hazır) | Kendi WebView'i |
| Push | **Web Push (VAPID) — kapalıyken de gelir** | Yalnız uygulama açıkken (30 sn yoklama) |
| Hesap | Gerekmez | Gerekmez (FCM istersen Firebase) |
| Boyut | **2,6 MB** | 3,0 MB |
| Proje | `mobile/twa/` | `mobile/` |

`/indir/kurye.apk` artık **TWA 2.0.0**'ı verir; aynı paket adı + imza olduğu için önceki APK'nın **üzerine günceller**.

## 4.1 APK izinleri (3.1.0)

| İzin | Ne zaman istenir | Ne için |
|---|---|---|
| `POST_NOTIFICATIONS` | Giriş sonrası otomatik | FCM bildirimi |
| `CAMERA` | (+) → QR ile al → kamera | QR okutma |
| Konum | **İstenmez** | Uygulama cihaz GPS'i kullanmaz (restoran konumu sunucudan) |

Kamera açılamazsa QR ekranındaki **“Bağlantıyı yapıştır”** ile QR linki/kodu girilerek aynı akış sürer.

## 5. APK içinde bildirim durumu

Capacitor WebView **Web Push desteklemez**; bu yüzden APK'da **yerel bildirim motoru** var (v1.2.0):
- Uygulama **açıkken** 30 sn'de bir `/api/durum?mine=1` yoklanır.
- Havuzda **yeni paket** → “Havuzda N yeni paket”; **bana yeni atama** → “Yeni paket sende · Restoran · Bölge · #id”.
- Menü → **🔔 Bildirimleri aç** → Android izin isteği (`POST_NOTIFICATIONS`).
- **Uygulama kapalıyken** bildirim için iki yol var (FCM **zorunlu değil**):
  1. **TWA** (Chrome tabanlı APK): Web Push APK içinde de çalışır → **Firebase gerekmez**. `/.well-known/assetlinks.json`
     yayınlandı (paket `com.packonexpress.kurye` + imza `5A:CB:B2:E2…`); APK'yı TWA olarak derlemek kaldı.
  2. **FCM** + `@capacitor/push-notifications`: Chrome olmayan cihazlarda da çalışır, Firebase projesi (ücretsiz) gerekir.

Öneri: kritik bildirim için **PWA (Chrome → Ana ekrana ekle)** kanalı şu an en güvenilir; APK pratik erişim + açıkken anlık bildirim sağlar.

---

## 5. Doğrulama

```bash
# paket bilgisi + imza
~/Android/Sdk/build-tools/35.0.0/aapt dump badging cf/public/indir/kurye.apk | head -3
~/Android/Sdk/build-tools/35.0.0/apksigner verify --print-certs cf/public/indir/kurye.apk

# canlı indirme
curl -sI https://panel.packonexpress.com/indir/kurye.apk | grep -i "content-type\|content-length"
```

- e2e: `indir:` testleri → sayfa, `surum.json`, **APK indirilebiliyor** (boyut + `PK` imzası + content-type) ✔
- İndirme `application/vnd.android.package-archive` + `attachment` başlığıyla servis edilir (`cf/public/_headers`).

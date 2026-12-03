# Mobil Test Matrisi — gerçek cihaz + emülatör + script

Hangi testi **nerede** koşacağız: tek gerçek cihaz (Xiaomi Redmi, Android 15, Chrome), 2–3 emülatör
(Pixel 6 · Android 15 · Google Play imajı) ve HTTP yük scripti.

## 1. Rol → cihaz eşlemesi

| Rol | Cihaz | Ne için |
|---|---|---|
| **Kurye 1** | **Gerçek Xiaomi** (`4fe6acb3`) | Gerçek push (FCM), OEM arka plan davranışı, TWA doğrulaması, kamera/QR |
| **Kurye 2** | Emülatör `kurye1` | Eşzamanlı kabul, aktarım, vardiya seçimi |
| **Kurye 3** | Emülatör `kurye2` | Kapasite/havuz yarışı, bekleme listesi |
| **Restoran** | Emülatör `restoran` (Chrome PWA) | Sipariş verme, QR ile çağırma, talep no takibi |
| **Yönetici** | Masaüstü tarayıcı | Saha, vardiya, rapor, ödeme |
| **Yük (10+20 kullanıcı)** | `tests-e2e/coklu.py` | Ölçek: çift atama, kapasite, p95 |

> Emülatör sayısı RAM'e bağlı: **boş RAM ≥ 6 GB → 3 AVD**, 4–5 GB → 2 AVD, < 4 GB → 1 AVD.
> Bu makinede toplam 19 GB, kullanılabilir ~5 GB → **2 AVD**, RAM boşaltılırsa 3.

## 2. Karar tablosu: hangi test nerede?

| Test | Gerçek cihaz | Emülatör | Script |
|---|---|---|---|
| Giriş (telefon+PIN), oturum yenileme | ✅ | ✅ | ✅ |
| Havuz → kabul → KM → teslim | ✅ | ✅ | ✅ |
| **TWA doğrulaması** (URL çubuğu yok = `assetlinks` OK) | ✅ kesin | 🟡 Play imajı + Chrome | ❌ |
| **Push: uygulama kapalıyken** | ✅ | 🟡 (gecikme temsili değil) | ✅ sayaç |
| Bildirime dokun → uygulama açılışı | ✅ | 🟡 | ❌ |
| Safe-area / çentik / klavye | ✅ | ✅ | ❌ |
| QR okutma | ✅ | ✅ (virtualscene) | ❌ |
| Arka planda öldürülme (Xiaomi agresif) | ✅ | ❌ | ❌ |
| Kapasite/çift atama yarışı (20 kurye) | ❌ | ❌ | ✅ `coklu.py` |
| Vardiya hold yarışı | ❌ | ❌ | ✅ `vardiya-yaris.py` |

## 3. Kurulum (tek sefer)

```bash
# Emülatör + Google Play imajı (~3 GB) — RAM gerektirmez
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
SDK=$HOME/Android/Sdk/cmdline-tools/latest/bin
yes | $SDK/sdkmanager "emulator" "system-images;android-35;google_apis_playstore;x86_64"

# AVD'ler + başlatma + APK + konum
./tools/emulator-coklu.sh --kur
./tools/emulator-coklu.sh --baslat      # RAM kontrolü yapar, headless açar
./tools/emulator-coklu.sh --apk         # TWA APK + POST_NOTIFICATIONS izni
./tools/emulator-coklu.sh --geo         # İstanbul
./tools/emulator-coklu.sh --liste       # serial + AVD adı
./tools/emulator-coklu.sh --kapat
```

Gerçek cihaza kurulum (USB hata ayıklama açık):
```bash
adb -s 4fe6acb3 install -r cf/public/indir/kurye.apk
adb -s 4fe6acb3 shell pm grant com.packonexpress.kurye android.permission.POST_NOTIFICATIONS
adb -s 4fe6acb3 shell am start -n com.packonexpress.kurye/com.google.androidbrowserhelper.trusted.LauncherActivity
```

## 4. Kabul senaryosu (30 dk)

1. **Gerçek cihaz**: kur → giriş → 🔔 **Bildirimleri aç** → `tools/push-olcum.py --hesap <id> --tekrar 3`
   → `push=3/3`, p50/max ms kaydet.
2. **Emülatör kurye1/kurye2**: giriş → çevrimiçi → havuzdan paket kap.
3. **Emülatör restoran**: 3 paket havuza at → kuryelerden biri alır → KM + teslim.
4. **Gerçek cihaz**: uygulamayı **kapat** → yönetici test bildirimi gönder → bildirim gelir mi? Dokun → `/kurye` açılır mı?
5. **TWA kontrolü** (gerçek cihaz): uygulama tam ekran mı (URL çubuğu yok) → `assetlinks` doğrulandı.
6. Notlar → `docs/Saha-Gozlem-1.md` (gecikme, hata, ekran görüntüsü).

## 4.1 İlk gözlem (03.12 — emülatör `kurye1`, 2 GB RAM)

| Bulgu | Detay |
|---|---|
| Emülatör | **37.3.10** kuruldu, 3 AVD oluşturuldu (`kurye1`, `kurye2`, `restoran`) |
| TWA kurulumu | `adb install` ✔ · `LauncherActivity` açıldı ✔ |
| **URL çubuğu görünüyor** | İlk açılışta doğrulama (assetlinks) tamamlanmamış → Chrome sekmesi gibi açıldı. Doğrulama Play Services'te asenkron; **gerçek cihaz kesin sonuç** verir |
| Sayfa | Başlık + “Yükleniyor…” göründü, giriş formu 2 dk içinde gelmedi → **2 GB RAM + yazılım GPU** aşırı yavaş; AVD RAM **3 GB**'a çıkarıldı ve Digital Wellbeing/animasyonlar kapatıldı |
| Ağ | `panel.packonexpress.com` erişilebilir (sayfa yüklendi) |

**Kural**: UI hızı için emülatörde `-gpu swiftshader_indirect` + 3 GB RAM; gerçek push ve TWA doğrulaması **Xiaomi'de** test edilir.

## 4.2 RAM hijyeni (3 AVD öncesi zorunlu)

Emülatör başına ~3 GB gerekiyor. Aşağıdakiler **boşta** durup RAM yiyor (03.12 ölçümü):

| Süreç | RAM | Kapatma |
|---|---|---|
| **Gradle daemon** (`java …gradle`) | 2,4 GB | `./gradlew --stop` veya `kill <pid>` |
| **Kotlin compiler daemon** (`java …kotlin-compiler`) | 2,7 GB | `kill <pid>` |
| Eski/ikinci `workerd` | 0,4 GB | `kill <pid>` (aktif 8787'yi kapatma) |
| Headless Chrome (CDP 9222) | ~2,2 GB | `pkill -f "chrome.*9222"` |

Bu dördü kapatınca kullanılabilir RAM **6,0 → 12,4 GB** oldu (3 AVD için yeterli).
Docker (`postgres-proje`, `packon-postgres`, `packon-redis`) yalnız ~55 MB — dokunmaya gerek yok.

## 5. Bilinen sınırlar
- Emülatörde **Google Play imajı** şart (Chrome + push altyapısı); `google_apis` (Play'siz) imajda Chrome yok → TWA açılmaz.
- Headless + `-gpu swiftshader_indirect` yavaş ama RAM dostu; görsel kontrol için `scrcpy -s <serial>`.
- Aynı anda 3+ AVD bu makinede RAM'i tüketir; `--baslat` boş RAM kontrolü yapar.

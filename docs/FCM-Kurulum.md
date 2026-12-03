# FCM Kurulumu (Capacitor APK için) — Firebase

Hedef: Capacitor APK'da **uygulama kapalıyken** bildirim (FCM HTTP v1).

## ✅ Kuruldu (04.12.2026)
| Kalem | Değer |
|---|---|
| Firebase projesi | `packonexpress-kurye` (no **953731048334**) · hesap **packonexpress@gmail.com** |
| Android uygulaması | paket `com.packonexpress.kurye` · app id `1:953731048334:android:9b5ad73d2e8ce8a438fadf` |
| `google-services.json` | `mobile/android/app/google-services.json` (repo) + GitHub secret `GOOGLE_SERVICES_JSON` |
| Servis hesabı | `firebase-adminsdk-fbsvc@packonexpress-kurye.iam.gserviceaccount.com` → `~/.pi/fcm-service-account.json` (600) |
| Worker secret | **`FCM_SERVICE_ACCOUNT`** (tek satır JSON) |
| Kanal durumu | `/api/yonetim/bildirim-durum` → `kanallar.fcm: true` |
| APK | **3.0.0 (kod 5)** Capacitor · tam ekran · FCM |
| Doğrulama | giriş sonrası cihaz **otomatik** FCM token'ı kaydetti (`platform=android`) · arka planda bildirim geldi · p50 **751 ms** |

FCM, Google'ın ücretsiz servisidir; **ücret yok**, kredi kartı gerekmez.

## 1. Firebase projesi (tek sefer, ~5 dk)

**A) Tarayıcıdan (en kolay)**
1. https://console.firebase.google.com → Google hesabıyla giriş
2. **Add project** → isim: `packonexpress-kurye` → Analytics **kapat** (gereksiz) → Create
3. Proje → ⚙️ **Project settings** → **Add app** → **Android**
   - Package name: **`com.packonexpress.kurye`** (birebir aynı olmalı)
   - App nickname: `Kurye`
   - **Register app** → **`google-services.json`** indir (dosyayı bana ver)
4. **Project settings → Service accounts** → **Generate new private key** → JSON indir (bu **gizli**, `FCM_SERVICE_ACCOUNT` olarak Worker'a yazılacak)

**B) Terminalden (gcloud + firebase CLI kurulu)**
```bash
# packonexpress@gmail.com ile giriş (tarayıcı açılır, onay sen verirsin)
gcloud auth login packonexpress@gmail.com

PROJE=packonexpress-kurye
gcloud projects create $PROJE --name="PackOn Kurye"
gcloud config set project $PROJE
gcloud services enable firebase.googleapis.com fcm.googleapis.com

# Firebase'i projeye ekle
npx --yes firebase-tools projects:addfirebase $PROJE --account packonexpress@gmail.com

# Android uygulaması + google-services.json
npx --yes firebase-tools apps:create ANDROID "Kurye" \
  --package-name com.packonexpress.kurye --project $PROJE --account packonexpress@gmail.com
APP_ID=$(npx --yes firebase-tools apps:list --project $PROJE --account packonexpress@gmail.com --json | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['result'][0]['appId'])")
npx --yes firebase-tools apps:sdkconfig ANDROID $APP_ID --project $PROJE \
  --account packonexpress@gmail.com -o mobile/android/app/google-services.json

# Servis hesabı (FCM gönderimi için)
gcloud iam service-accounts create fcm-push --display-name="FCM Push" --project $PROJE
gcloud projects add-iam-policy-binding $PROJE \
  --member="serviceAccount:fcm-push@$PROJE.iam.gserviceaccount.com" \
  --role="roles/firebasecloudmessaging.admin"
gcloud iam service-accounts keys create ~/.pi/fcm-service-account.json \
  --iam-account="fcm-push@$PROJE.iam.gserviceaccount.com" --project $PROJE
```

## 2. Sunucu (Worker) — benim yapacağım kısım
```bash
cd cf
python3 - <<'PY'
import json, pathlib
p = pathlib.Path.home() / ".pi/fcm-service-account.json"
print(json.dumps(json.loads(p.read_text())))   # tek satır
PY
# çıktıyı secret olarak yaz:
node -e "console.log(require('fs').readFileSync(process.env.HOME+'/.pi/fcm-service-account.json','utf8').replace(/\n/g,''))" \
  | npx wrangler secret put FCM_SERVICE_ACCOUNT
```
`/api/yonetim/bildirim-durum` → `kanallar.fcm: true` görünmeli.

## 3. APK derleme (CI)
- `google-services.json` → **GitHub secret** `GOOGLE_SERVICES_JSON` (tek satır JSON)
- `Actions → Android APK → Run workflow` → sürüm **3.0.0**, kod **5**
- `./tools/apk-yayinla.sh <run-id> 3.0.0` → `/indir` güncellenir

## 4. Doğrulama
1. APK'yı kur → giriş → **🔔 Bildirimleri aç** (FCM izni)
2. `python3 tools/push-olcum.py --base https://panel.packonexpress.com --hesap <id> --tekrar 3`
   → `push=3/3` beklenir; cihazda `platform=android`, `push_ok` artar
3. Uygulamayı **kapat** → tekrar gönder → bildirim gelmeli

## Notlar
- `google-services.json` **gizli değil** (istemciye gömülür) ama repoya koymuyoruz; CI secret'ı olarak duruyor.
- Servis hesabı JSON'u **gizlidir** → yalnız Worker secret `FCM_SERVICE_ACCOUNT`.
- FCM token'ı cihaz değişince/uygulama silinince geçersizleşir → `UNREGISTERED` yanıtında cihaz otomatik pasifleştirilir.
- TWA (Web Push) yolu **yedek** olarak duruyor; Capacitor APK ile birlikte iki kanal da çalışabilir.

# Proje yönlendirmesi

## Güncel durum (07.12.2026 kapanışı)
| Kalem | Değer |
| --- | --- |
| Canlı sürüm | **`b1626fe4-8e2c-41d2-82d2-d0558042164b`** · asset **v408** (32 dosya mühürlü) |
| Giriş | **Tek ekran `/giris`** → telefon + **şifre (4 hane)** → role göre `/kurye` · `/restoran` · `/admin` (kod sorulmaz) |
| Şifre hatırlatma | `/giris` → **Şifremi unuttum** → **WhatsApp birincil → SMS yedek** (`/api/sifirla/baslat`, 45 sn limit) |
| Çıkışlar | kurye / restoran / yönetici → hepsi **`/giris`** (panele özel giriş kartı yok) |
| WhatsApp | Meta app `PackOn Express` (App ID `1404307179443198`) · test numarası `+1 555 645 0451` · **Phone ID `1553809384475477`** · `WA_TOKEN` **System User (süresiz)** · şablon `packon_giris_sifresi` (PENDING) |
| **SMS (Netgsm)** | OTP paketi 1.000 · `SMS_API_KEY` + `SMS_BASLIK=YOZKRAKSOGL` · `cf/src/sms.ts` (`POST /sms/v3/send/otp`) · **yedek kanal** |
| Şablon | `packon_giris_sifresi` (AUTHENTICATION · tr · ID `1278284067855400`) → **PENDING**; onaylanınca `./tools/wa-sablon-kur.sh` |
| Mobil | APK **3.2.1 (kod 8)** `/indir` · Play AAB hazır (`kurye-3.2.1.aab`) — mağaza başvurusu test sonrası |
| Test | e2e **603/603** · hakediş **32/32** · sipariş **28/28** · rapor **25/25** · kayıt **17/17** · kredi **61/61** · cron 15/15 · vardiya 13/13 · tutarlılık **TEMİZ** |

**09.12 kapanışı (v351):** Netgsm OTP SMS canlı → **WhatsApp birincil, SMS yedek**; yedek geçiş **gerçek telefonla** kanıtlandı (WA kapatıldı → `code=100` → SMS `jobId` → telefonuna geldi → WA geri açıldı). `PACKON` başlık başvurusu onaylanınca **SMS birincil** olacak.

**07.12 kapanışı (v342 → v350):** WhatsApp Cloud API canlı (test numarası) → **System User süresiz jeton** → **giriş tek adım** (telefon+şifre) → **Şifremi unuttum = mevcut şifre WhatsApp’a** → yönetici/oturumsuz panel → `/giris` → **rastgele şifre üretimi sertleştirildi** (red örnekleme + zayıf PIN filtresi). Arşiv rehberi: `docs/WhatsApp-SMS-Dogrulama-Kurulum.md`.

**Kimlik/şifre katmanı (v339–v349):** `cf/src/whatsapp.ts` (Meta Cloud API) · `cf/src/pinkasa.ts` (PIN AES-GCM kasası) · `cf/src/oturum.ts` (erisim+PIN+yenileme token'ı) · hatalı şifre 3 denemede **1 dk kilit**.
Kaldırıldı: `otp.ts`, `otp_codes` tablosu, `/api/giris/kod`, `/api/sifirla/kod|kaydet`, girişteki kod adımı.

### Alan adları (kanonik — 03.12 kararı)
| Yüzey | Adres |
|---|---|
| Yönetici | `https://panel.packonexpress.com/admin` |
| Restoran | `https://panel.packonexpress.com/restoran` |
| Kurye uygulaması (PWA) | `https://panel.packonexpress.com/kurye` |
| Vardiya | `https://panel.packonexpress.com/vardiya` |
| Kurulum (APK + iPhone) | `https://panel.packonexpress.com/indir` |
| Gizlilik / KVKK | `https://panel.packonexpress.com/gizlilik` |
| Sağlık | `https://panel.packonexpress.com/saglik` |

**Bildirim ölçümü (v308):** `devices` sağlık kolonları + `GET /api/yonetim/bildirim-durum` + `tools/push-olcum.py`; cihaz başına en yeni 5, cron ölü abonelik temizliği.

**F4 hazırlık (v307):** kurulum mesajı/linkler panel+APK odaklı · `TELEGRAM_KAPALI=1` → `/webhook` 410 + `initData` reddi (doğrulandı) · söküm sırası `docs/Telegram-Sokum.md`.

**🔴 Güvenlik (v306):** `/api/giris/kullanicilar` (tüm PIN'leri 1234 yapan uç) **kaldırıldı** · `pin_plain` kolonu **DROP edildi** (canlı+staging) · PIN sıfırlama yalnız yönetici. Tuzak: `pin-sifirla` `pin_ok_until`'ı sıfırlar → kurye yeniden PIN doğrulamalı.

**09.12 kapanışı (v351 → v357):** Netgsm OTP SMS (yedek) → **kredi/cari sistemi canlı** (şema, hook'lar, API, arayüz, açılış göçü 880 TL, matris testi 61/61) → giriş ekranı ortalama → restoran header rozetleri + Rapor inline filtre → **admin restoran formunda çalışma tipi** + **satırdan kredi yükleme**. Admin iptal 500 hatası (var olmayan kolon) düzeltildi.

**Raporlar (v365):** Dashboard (bugün önizleme + bölge grafiği) · Analiz (kenarlıklı tek satır filtre: Tarih/Ödeme/Grupla · anında filtre · Temizle · 4 dinamik kart · paket tablosu · CSV) · uç: `GET /api/yonetim/paket-rapor` · **ÖDEME YÖNÜ** filtresi (`taraf=restoran_borc|restoran_sistem|sistem_kurye`); filtre paneli **açılır/kapanır**, düğmeler sekme satırının sağında.

**Admin analiz/profil (v360):** Kuryeler → **📊 Analiz** · Restoranlar → **📊 Analiz** (dönem + tip filtresi, KPI, CSV). Satırlarda **Profil** → not, durum kayıtları (`hesap_log`), hesap aç/kapat. API: `/api/yonetim/analiz`, `/api/yonetim/hesap-detay`, `/api/yonetim/hesap-not`. Yeni asset: `admin-analiz.js`, `admin-profil.js`.

**Kredi yükleme yolu (v357):** Admin → **Restoranlar** → satırdaki **💰 Kredi Yükle** (veya **Kredi / Cari** sayfası) → tutar + açıklama → `POST /api/yonetim/kredi` (`+kredi` hareketi).

**Kredi sistemi (v352–v355, CANLI):** restoran `kredi|anlik` modu · `cari_hareket` (taraf: restoran/kurye, `tekil` UNIQUE) · `kurye_odeme` (toplam hakediş) · teslim/iptal hook'ları · limit bloğu (409 `bakiye_yetersiz`) · admin **Kredi/Cari** ekranı · kurye **Alacaklarım** (sistem/restoran ayrımı) · restoran **bakiye/ekstre** · açılış göçü 880 TL · **matris testi 61/61** (`tests-e2e/kredi-coklu.py`) · admin iptal 500 hatası düzeltildi. Plan: `docs/Kredi-Sistemi-Plani.md`.

**Kredi sistemi (tasarım, 09.12):** `docs/Kredi-Sistemi-Plani.md` — restoran `kredi|anlik` modu, `cari_hareket` (restoran+kurye), `kurye_odeme` (toplam hakediş bazlı), kurye **Ödeme ve Geçmiş** kaynak filtreleri, admin **Ödemeler** ekranı. Kod başlamadı.

**SMS kanalı (v351):** Netgsm OTP SMS canlı · sırlar `SMS_API_KEY`/`SMS_BASLIK=YOZKRAKSOGL` · **WhatsApp birincil → SMS yedek** (`/api/sifirla/durum` → `{kanal,yedek}`) · `PACKON` başlığı onaylanınca **SMS birincil** olacak (Roadmaps).

**Şifre üretimi (v350):** kasa boşsa `crypto.getRandomValues` + red örnekleme + zayıf PIN filtresi; üretilen şifre `pin_hash`+`pin_enc`. Kasa doluysa **mevcut** şifre gönderilir (`gecici=0`).

**Arşiv dokümanı:** `docs/WhatsApp-SMS-Dogrulama-Kurulum.md` (masaüstü kopyası: `~/Masaüstü/whatsup-sms-dogrulama-nasil-kurulur.md`) — WhatsApp + SMS doğrulama kurulumunun uçtan uca rehberi (karar, Meta adımları, şablon, 24 saat penceresi, kod mimarisi, maliyet, test, tuzaklar).

**WhatsApp şablonu (v348):** `packon_giris_sifresi` (AUTHENTICATION · tr · ID `1278284067855400`) — onay bekliyor; onaylanınca `./tools/wa-sablon-kur.sh` (`WA_SABLON_PIN`).

**Tek giriş (v349):** `/admin` oturumsuz → **`/giris?next=/admin`** · yönetici çıkışı → **`/giris`** · kurye/restoran çıkışı → `/giris` (kendi login kartları gösterilmez).

**Giriş kuralı (v346):** Giriş = **telefon + şifre (tek adım)**. WhatsApp yalnız **Şifremi unuttum** → mevcut şifre gönderilir (`/api/sifirla/durum|baslat`). Kod adımı/OTP tablosu kaldırıldı.

**Giriş kuralı (v345):** Şifre = WhatsApp’taki **ŞİFRENİZ** mesajı (4 hane, kalıcı) · Giriş kodu = **GİRİŞ KODU** mesajı (tek kullanım, 5 dk) · 3 hatalı şifrede **1 dk** kilit.

**WhatsApp CANLI (v342):** Meta app `1404307179443198` · test numarası `+1 555 645 0451` · **Phone ID `1553809384475477`** · izin listesi 0551 009 85 29 · sırlar `WA_TOKEN/WA_PHONE_ID/WA_DIL` · kod gitmezse **tek adımlı girişe düşer** (kilit yok, `OTP_ZORUNLU=1` ile katı mod) · `docs/WhatsApp-Dogrulama.md`.

**Giriş tasarımı (v341):** `/giris` referans tasarım (logo kartı · Telefon 05XXXXXXXXX · **Şifre** · **Şifremi unuttum** her zaman görünür · Destek) · üstte yeşil “Şifreniz WhatsApp’a gönderildi” bildirimi · numara doğrulama metinleri (biçim/rakam/kayıt yok).

**PIN hatırlatma (v340):** `/api/sifirla/baslat` = telefon → **mevcut PIN WhatsApp’a** (`pin_enc` AES-GCM, `pinSakla`/`pinAc`, `pinkasa.ts`); 45 sn limit; `/destek` ← Geri.

**Giriş/dogrulama (v339):** `/giris` tek kapı · telefon+PIN+**WhatsApp kodu** (`/api/giris/kod`) · PIN sıfırlama (`/api/sifirla/*`) · sırlar: `WA_TOKEN`,`WA_PHONE_ID`,`WA_SABLON`,`WA_DIL` → `docs/WhatsApp-Dogrulama.md` · kurye **Profil** (`kurye-profil.js`) · vardiya `ky_login` + `?next=/vardiya`.

**Menü butonları (v335):** üç panelde menü öğeleri **kenarlıklı buton** (aktif: yeşil kenar + sol vurgu); restoran girişsiz açılış **`/giris`**'e döner.

**Mobil düzeltmeler (v334):** yönetici header güvenli alan + küçük boyut, **sağ-alt hamburger** (backdrop-filter tuzağı), menü **2 sütun**; kurye/restoran **çıkış → `/giris`**.

**Son tur (v332):** `/destek` sayfası (SSS+iletişim), Play **AAB 3.2.1** üretildi, cihaz testi (MESAFE ✎ km = 5 km/190 TL, (+) QR ekranı, tek uygulama restoran+kurye) ✔.

**Mobil restoran (v331):** alt bar (Kurye Çağır · Paketlerim · Hamburger Menü) + menüde **Çıkış**; Paketlerim varsayılan **Açık**, tablo **Zaman·Talep·Bölge·Durum·Geçen süre**.

**Tek uygulama kanıtı (v330):** APK **3.2.1** → `/giris` → restoran hesabı → **Restoran Paneli** ✔ (aynı APK kurye rolünü de açıyor). Mağaza paketi: `magaza/` + `docs/Magaza-Basvuru-Paketi.md` + AAB CI.

**🔴 Cloudflare iki hesap (v329):** zone+canlı proxy **Yunus@** (`ccca888b…`), ana Worker+D1 **Packonexpress@** (`6d2d90…`). Proxy deploy'u **Yunus hesabına** yapılmalı → `docs/Cloudflare-Iki-Hesap.md`. Kök `/` artık **`/giris`**.

**Model B durumu (v326):** **`/giris` canlı** + **APK 3.2.0** (açılışta giriş → role göre `/kurye` `/restoran` `/admin`); oturum hatırlanıyor. Kenar kuralı: `panel /` hâlâ `/admin`’e gidiyor (Dashboard’dan silinecek).

**Tek uygulama kararı (05.12):** **Model B** — tek APK/PWA + **`/giris`** rol yönlendirici → `kurye→/kurye`, `restoran→/restoran`, `yonetici→/admin`. Plan: `docs/Tek-Uygulama-Rol-Yonlendirme.md`.

**Sipariş kartı (v323):** tek modül `siparis-kart.js` → 3 rol aynı yapı; **rol bazlı alanlar** (restoran satırı restoranda yok, kurye satırı kuryede yok), **yönetici notu** yalnız yöneticide, **km MESAFE kutusundan**; `admin_note` kolonu + `/yonetim/paket-not`, `/yonetim/siparis-iptal`, `/restoran/paket-not`.

**Kurye header (v321):** ad + **（+）QR ile al / Kod ile al** (menüde kod yok) · **QR kamera taraması** (`BarcodeDetector`) · restoran header’ında restoran adı.

**🔻 Telegram söküldü (v318–320):** **`BOT_TOKEN` silindi** → imza anahtarı **`AUTH_SECRET`** (256-bit, `~/.pi/packone-auth-secret`); `telegram.ts`, `vendor/telegram-web-app.js`, `/api/yonetim/bot-host`, `/webhook` yok. Tek seferlik tüm oturumlar yenilendi.

**🔻 Telegram söküldü (v318–319):** `src/telegram.ts` + `vendor/telegram-web-app.js` **silindi**, `core.tg` no-op; mühür **23 dosya**; `AUTH_SECRET` desteği hazır (secret geçişi kaldı).

**🔻 Telegram söküldü (v318):** `/webhook` **410** · `verifyInitData` silindi · bildirim **yalnız push** · `t.me` linkleri yok · **QR `panel…/kurye?atama=<token>`** + menüde **🔢 Kod ile paket al** · `WEBHOOK_SECRET`/`BOT_USERNAME` silindi. **`BOT_TOKEN` = HMAC anahtarı** (adı `AUTH_SECRET` olacak).

**Sipariş kartı (v317):** tam ekran; ÖDEME/BÖLGE renkli kutuları, zaman satırları (Oluşturma/Kabul/Alım/Teslim/İptal), Kurye (yalnız ad), Restoran (**📍 Konum + 📞 Ara**), Mesafe/Ücret/Hakediş, notlar, KM gir · Aktar · İptal · Çıkış. Satır aralıkları sıkı → tek ekran.

**Kurye akışı (v316):** Paketlerim kartı **sade** → karta dokun → **sipariş kartı** (KM/Teslim · Not · Aktar · İptal · Ara · Konum). Alt bar: Havuz · Paketlerim · Menü; havuzda Tümü/Restoran/Bölge gruplama.

**Kurye mobil UX (v315):** alt bar (🏊 Havuz · 📦 Paketlerim · ☰ Menü), havuzda **Tümü/Restorana göre/Bölgeye göre** gruplama, kart köşesinde **📞 Restoranı ara** (yalnız kabul edilenlerde). Üst sekmeler kaldırıldı.

**Kurye kartı (v314):** 📞 ara + 📍 konum köşe ikonları (46 px), 📝 Not / 🔁 Aktar (havuz·kurye) / ✕ İptal; refresh token localStorage’da (tekrar giriş bitti).

**Saha turu (v313):** restoran paneli → havuz → kurye APK kabul → KM → teslim → **Teslim edildi** · kazanç **190 TL** (gerçek hesaplar). **iOS**: şimdilik PWA “Ana Ekrana Ekle”, native iOS Apple Developer sonrası; **mağaza başvuruları en son**.

**FCM (v312):** Firebase `packonexpress-kurye` · Worker secret **`FCM_SERVICE_ACCOUNT`** · APK **3.0.0 (kod 5)** Capacitor **tam ekran** + FCM arka plan bildirimi (kapalıyken ✔, p50 751 ms). `google-services.json` repoda + GitHub secret `GOOGLE_SERVICES_JSON`.

**🔴 JS yükleme kuralı (v310):** `KY.*` atamaları **`var KY = window.KY` tanımından SONRA** yazılmalı — erken atama tüm script'i durdurur, sayfa “Yükleniyor…”da kalır. Koruması: `tests/test_js_yukleme.py` (node ile require).

**Gerçek cihaz (v310):** Xiaomi/Android 15/Brave → push **3/3**, p50 **613 ms**, kapalıyken ✔ · **Brave varsayılan tarayıcı olduğu için TWA tam ekran değil** (assetlinks Google API'de doğru).

**TWA APK (v305):** `mobile/twa/` (Chrome tabanlı) → **APK 2.0.0** (2,6 MB, `minSdk 21`) **Web Push destekli**, FCM gerekmez; `tools/apk-yayinla.sh --twa`. Tuzak: `androidbrowserhelper` için **appcompat** + kotlin-stdlib `jdk7/jdk8` hariç tutulmalı.

**Push (v304):** FCM **zorunlu değil** — Web Push (VAPID) PWA + **TWA APK** + iOS PWA'da çalışır; `/.well-known/assetlinks.json` yayında (TWA doğrulaması).

**APK bildirim (v303):** `@capacitor/local-notifications` + 30 sn yoklama; APK **1.2.0** (`/indir`). Uygulama kapalıyken bildirim → FCM/TWA (sıradaki).

**Kabul (v302):** `POST /api/kabul` yazmadan önce **409 `musait_degil`/`kapasite_dolu`/`havuz_bos`** + `Retry-After` → boşa D1 yazımı yok (staging: 240 → 32 deneme).

**KVKK (v301):** `POST /api/hesap/sil` — PIN onaylı; `deleted=1` + ad/telefon/PIN/konum/cihaz temizliği, paket-ödeme kaydı **10 yıl** anonim. Açık paket varsa **409**, yönetici **403**. Asset sürümü artık **otomatik** artıyor (v297).

**Bot (v300):** menü düğmesi ve webhook artık **panel** host'ta; taşıma **`POST /api/yonetim/bot-host`** ile yapılır (Worker kendi `BOT_TOKEN` sırrını kullanır, token istemciye verilmez).

**Tuzak (edge):** `panel./app` ve `/app/` **Cloudflare kenarında** 302 → `/admin` dönüyor (kodda böyle bir kural yok; eski Telegram Mini App yolu). `/app` artık kullanılmıyor (bot menüsü `/kurye`), F4'te kalkacak.

**Eski `kurye.packonexpress.com`**: sayfa istekleri **301 → panel**; **`/api/*`, `/webhook`, `/saglik`, asset'ler yönlendirilmez** (kurulu APK/eski PWA çalışmaya devam eder). Push aboneliği **origin'e bağlı** → panel'de 🔔 yeniden açılmalı. APK **1.1.0** (`server.url` → panel).

## Güncel durum (30.11.2026)

| Konu | Durum |
|---|---|
| Canlı | **`2ca70817`** · asset **v341** · `/giris` `/kurye` `/restoran` `/admin` `/indir` `/destek` `/gizlilik` **200** · APK **3.2.1** · AAB **3.2.1** · e2e **567/567** |
| Arayüz | kurye: havuz/paketlerim/geçmiş + hamburger menü + **(+) Paket Ekle** (QR/Kod tuş takımı) · **sipariş kartı tek tema** (başlık + ÖDEME/BÖLGE çipleri) · restoran: sipariş ekle/**QR ile ekle**/paketlerim/rapor |
| Plan | **Workers Paid ($5/ay)** — CPU 503'leri bitti, deploy açık |
| Performans | **Faz A–E bitti** · kapasite ~1.290 kurye (hatasız), p95 ~170 ms → `docs/Kapasite-Raporu.md` |
| Yedek | yerel (systemd 03:00) + CI artifact (90 gün) + GitHub Release (son 30) — üçü de çalışıyor |
| İzleme | `izleme.yml` 10 dk'da bir `/saglik` → Telegram uyarısı |
| Geri yükleme | yerel `sqlite3` testi geçti; otomatik tatbikat **açık** (`Tasks.md → Yedekleme ve Geri Yükleme`) |
| VPS soğuk yedek | plan hazır (`docs/VPS-Yedek-Plani.md`), kurulum **ertelendi** |
| CI token | Packonexpress hesabı D1+Workers Scripts Write (`~/.pi/packone-d1-token`) |

- **Sır kuralı:** `files/` klasörü **gitignore'da** (ham ekran görüntüleri/token içerebilir); token'lar yalnız `~/.pi/packone-token` / `~/.pi/packone-d1-token`.
- **Çalışma kuralı (26.11):** Faz bitimlerinde **commit + push zorunlu**; hafıza (index/Tasks/Roadmaps/Project_info/Test-Raporu) aynı commit'te güncellenir.
- **Link davranışı (v239-240):** `t.me/<bot>?startapp=login` **mobilde** Mini App'i doğrudan açar; **Telegram Web/Desktop'ta açmaz** (Telegram sınırı) → sohbet açılır. Bu yüzden tanıtım mesajına **düz sohbet linki** (`t.me/<bot>`) + “Başlat → sağ alttaki **Kurye** düğmesi” yedeği eklendi. Ayrıca `/start` yanıtı artık **inline `web_app` düğmesi** (“Kurye Paket · Uygulamayı Aç”) gönderiyor — Web/Desktop dahil tek dokunuşla açılır (`APP_URL` yoksa `https://kurye.packonexpress.com/`).
- **Kayıt sonrası tanıtım mesajı (v237-238):** `POST /yonetim/kullanici` artık **rol bazlı hazır mesaj** döner (`mesaj`): 1) Telegram kurulumu (Android/iPhone mağaza linkleri) 2) Botu aç + **Başlat** (`t.me/<bot>?startapp=login`) 3) Telefon + PIN + “Menü → Profil → PIN”. Ardından rolün **yetenek açıklamalı menü rehberi** (restoran: Sipariş Ekle / Paketlerim / Rapor açıklamaları + Menü alt kalemleri; kurye: Havuz / Açık Paketler kart aksiyonları (Mesafe·Not·Konum·Ara·Aktar·İptal) / Geçmiş / Durum kuralı). Yönetici ekranında **önizleme + “Mesajı Kopyala”**.
- **Sipariş Ekle kompakt (v235-236):** bölge/ödeme satırları **34 px** (etiket solda, seçici sağda), not **tek satır dashed** input, **+ Paket Ekle** 40 px; eklenen satırlar **çip** düzeninde (bölge çipi + renkli ödeme çipi + **✕** + altında ⚡not) → aynı ekranda **daha çok satır** görünür.
- **🔴 v232-234 restoran iptal kartı (canlı):** kart vardı ama **hiç açılmıyordu**: izleyici `/api/durum` yoklamasının içine bağlanmıştı; restoran **Sipariş Ekle/Paketlerim/Rapor** sekmelerinde bu yoklama çalışmıyor. Ayrıca `boot()` yolu `startSession()`'ı çağırmadığı için izleyici hiç başlamıyordu. Çözüm: **`startRestIptalWatch()`** bağımsız zamanlayıcı (25 sn + görünürlük + liste/rapor açılışı) ve **boot() içinde de** başlatma. Kart artık açılıyor (canlı/yerel doğrulandı).
- **Kurye iptali → restoran bildirimi (v230-231):** `cancel_notices` artık **hedef** taşır (`target`, `target_role`); kurye iptal ettiğinde restoran panelinde **“Kurye siparişi iptal etti”** kartı çıkar (TAMAM'a basılana kadar). Uçlar: `GET /api/restoran/iptaller`, `POST /api/restoran/iptal-tamam`. **İptal eden kimliği** DTO'da savunmalı türetilir: `cancelled_by == courier` ise **rol her zaman `kurye`**, ad kurye adı; kartta **rozet** (KURYE / RESTORAN / YÖNETİCİ).
- **Parite 3 — tek kart (v229):** ortak **`pkFields(p, opts)`** üreticisi (app.js) → kurye + restoran aynı alan setini kullanır: **Sipariş no · Yetkili · Oluşturma · Kabul · Alım · Teslim · İptal · İptal eden · Durum · Hakediş · [Konum] · Restoran notu · Kurye notu**. Yönetici kartı da bu sete hizalandı; mükerrer alanlar (Restoran/Bölge/Ödeme/Mesafe/Paket ücreti) kaldırıldı (header'da var). e2e statik “ortak alan” testi (4 kontrol).
- **🔴 v228 acil düzeltme (canlı):** `yoklamaGecikme` **boot() içinde** tanımlanmıştı; `pinGate` gibi başka fonksiyonlardan çağrılınca **“yoklamaGecikme is not defined”** → Mini App “Bağlantı kurulamadı”. Fonksiyon **modül kapsamına** alındı. **Tuzak:** `node --check` bunu yakalamaz (kapsam hatası runtime) → e2e'ye **statik kapsam testi** eklendi (`^  function yoklamaGecikme(` tam 1 kez).
- **Parite 1-2 (v227):** **aktarım** teklifi artık legacy gibi: hedefe **detaylı HTML bildirim** (restoran/bölge/ödeme/sipariş no + süre), kabul edilince **gönderene bildirim**, süresi geçince cron **`expireTransfers`** → satır silinir + gönderene “zaman aşımı” mesajı (LEFT JOIN: öksüz kayıt da temizlenir). **Telegram 429:** `ApiError.retryAfter` kuyrukta ve drain'de öncelikli (sabit üstel yerine sunucunun söylediği süre).
- **Zamana dönüş (v225-226):** panelde **⚡ Cloudflare · zamana dönüş** bloğu (1/3/5/10/15/30 dk + belirli an) · `.github/workflows/zaman-yolculugu.yml` (güvenlik yedeği → bakım → `d1 time-travel restore --timestamp` → bakım kapat → smoke → Telegram) · uçlar `POST /api/yonetim/zaman/geri`, `GET /api/yonetim/zaman/durum` · onay metni **`ZAMANA-DON`**. **Gerçek prova:** run `46259889928` success · TT öncesi yazılan `last_tt` satırı geri sarmada silindi (kanıt) · `/saglik` normal. Yedek saklama: `settings.yedek_sakla` (3–30, varsayılan **5**) — panelden ayarlanır.
- **Geri yükleme provası (29.11, v221-224):** panelden **gerçek** geri yükleme yapıldı → run `46255203179` **success** (12 adım) · `/saglik` `maintenance:false` · `11 hesap · 50 paket · 35 sipariş` · tutarlılık TEMİZ. Tuzaklar: **(a)** D1 FK yüzünden DROP sırası çocuk→ebeveyn olmalı, **(b)** `sqlite_sequence` DROP edilemez (DELETE ile sıfırla), **(c)** bakımda `/api/giris` + `/api/oturum` + `/api/yonetim/{bakim,yedek*}` **açık** kalmalı (yönetici kapatabilsin).
- **Geri yükleme (v220):** panel **Bakım/Yedek → Yedekler**: son **6** yedek (tarih/boyut) → **Geri yükle** → onay metni `GERI-YUKLE` → `.github/workflows/geri-yukle.yml` tetiklenir (önce güvenlik yedeği + `MAINTENANCE` → tabloları DROP → `d1 execute --file` → smoke → Telegram). Worker uçları: `GET /api/yonetim/yedekler`, `GET /api/yonetim/yedek/durum`, `POST /api/yonetim/yedek/geri-yukle` (bakım modu zorunlu → 409). Secret'lar: `GH_YEDEK_REPO`, `GH_YEDEK_TOKEN`, `GH_DISPATCH_REPO`, `GH_DISPATCH_TOKEN`.
- **Bilgi + Bakım sayfası (v218-219):** yönetici menüsünde **Bakım/Yedek** (sekmeler: Yedekler · Bilgi) ve **Bilgi** (sistem haritası). Uçlar: `GET/POST /api/yonetim/bakim` (bakım modu **D1 settings** üzerinden, 5 sn önbellek, `/api/yonetim/bakim` istisna) · `GET /api/yonetim/bilgi` (alan adları, Worker/D1 kimlikleri, yedek mimarisi, depolar, secret **adları**, limitler, bağımlılıklar, geri dönüş yolları).
- **Yedek (v217 sonrası, 29.11):** **günde 3** (03/11/19 TR) otomatik D1 export → **`packonexpress/Telegram-App--kurye-yedek`** (ayrı private hesap, son 30 dosya) + artifact + Release. Secret'lar: `YEDEK_REPO`, `YEDEK_REPO_TOKEN` (yerel: `~/.pi/packone-yedek-token`). Ayrıntı: `docs/Yedek-ve-Geri-Yukleme.md`.
- **Yedek kararı (29.11):** VPS **iptal**; `age` ile şifreli günlük dump → **ayrı private repo** (+ isteğe bağlı yerel PC kopyası). Geri yükleme: `tools/geri-yukle.sh --coz` → yeni D1'e import. Sunucusuz model.
- **Güvenlik ertelendi (29.11):** `pin_plain` + test giriş ucu **en son aşamada** kaldırılacak (kullanıcı kararı).
- **Sistem raporu:** `docs/Sistem-Raporu.md` — yetenekler, iş kuralları, mimari, dayanıklılık, kalite, riskler.
- Hedef: restoran → kurye Telegram operasyon botu; Python 3.11+ / SQLite, ek Python paketi yok.
- Durum ve açık işler: `Tasks.md` → `Roadmaps.md`; kararlar `Mimari.md`; canlı pilot `Canli-Pilot-Raporu.md`.
- **D1 parametre sınırı (tuzak):** sorgu başına **en fazla 100 bağlı değişken**. `IN (...)` listelerini **90'lık parçalara** böl (`apidto.STATE_CHUNK`). 100+ paketli havuzda `statesFor` 500 veriyordu (düzeltildi).
- **Toplu kabul (tuzak):** adaylar **kesilmeden önce** `courier IS NULL` ile süzülmeli; aksi hâlde ilk N paket başkasında ise kurye boş döner (`accept.takePackages`).
- **Test araçları (27.11):** `tests-e2e/akis.py` (**231** senaryo) · `tests-e2e/cron.py` (cron: teklif süresi, outbox `dead`, bekleyen uyarısı, otomatik teklif, atama kodu süpürme, tekrar tetikleme — **9/9**) · `tests-e2e/yogun.py` (yoğun saat: 9 kurye yarışı, çift atama/kayıp/ücret — 15/15) · `tools/tutarlilik.py` (6 invaryant; `--canli`) · `tools/yuk-testi.py` (yük/kaos). Dev sunucu: `npx wrangler dev --local --port 8787 --ip 127.0.0.1 --test-scheduled`.
- **Optimizasyon (v217):** indeksler `packages_odeme(delivered_at,payment_received)` + `package_events_at(at)` (canlı+staging uygulandı) · cron **budama** (90 gün: `package_events`, `app_logs`; 2 gün: `idempotency`; 30 gün: `dead` kuyruk, saatte 1) · `GET /api/yonetim/kota` + `tools/kota-raporu.py` · **adaptif yoklama** (iş varken 10 sn, boşta 30 sn, sekme gizli → dur). **Minify yapılmadı** (ölçüm: 153→109 KB, %29; immutable cache'te ağ kazancı ~%10, saha hata ayıklaması bozulur).
- **Bakım modu (v215-216):** `MAINTENANCE=1` secret → `/api/*` **503** `{code:"maintenance"}` · **HTML/asset açık** · `/saglik` `{maintenance:true}` · Mini App **“🛠 Kısa bakım” ekranı** + “Tekrar dene”; istemci eylem kuyruğu korunur. Aç/kapa: `npx wrangler secret put|delete MAINTENANCE`.
- **İzleme (v216):** `izleme.yml` **5 dakikada bir** + **yedek tazeliği** job'u (son artifact > 26 saat → Telegram uyarısı).
- **Kesintisiz saha (v215):** `tools/geri-yukle.sh` (**export/import tatbikatı** — ölçüldü: 4 sn + 6 sn = **RTO ≈ 18 sn**, satırlar birebir aynı) · `--bookmark` Time Travel anahtarı · `docs/Kesinti-Runbook.md` (belirti → karar ağacı → rollback/restore/bakım → iletişim şablonları). Time Travel: 30 gün, `wrangler d1 time-travel restore kurye-db --bookmark|--timestamp`.
- **Toplu ödeme (v214):** `src/odemeler.ts → topluOdeme()` tek kaynak (teslim + iptal hakedişi, yalnız ödenmemiş, idempotent). Uçlar: `POST /api/restoran/odeme` (owner izolasyonu; `ids`/`courier`+aralık/`all`) ve `POST /api/yonetim/odeme` (global). Arayüz: **kurye ödeme dökümünde “✔ Tümünü ödendi işaretle (N) · tutar”** ve **yönetici Ödemeler → “✔ Tümünü ödendi işaretle (N)”** (onay pencereli).
- **Kural metni (v213):** yönetici **Sistem → Kurallar → İptal durumları** alanına **paket iptali + 10 dk hakediş** kuralları eklendi (alınmadı → 0 · <10 dk → 0 · 10+ dk → taban · kurye/müşteri kapıda iptali → tam). Metin `RULE_DEFAULTS.rule_iptal` (yeni kurulum) + canlı `settings.rule_iptal` migrate edildi; altında “hakediş koddan hesaplanır” notu (`ops.cancelEarning`).
- **İptal hakedişi ödeme tabanına girdi (v212):** **kurye panelindeki “ödenmeyen” listesi tüm restoranları** kapsar, **restoran raporundaki liste yalnız kendi paketlerini** gösterir (fark bundandı, hesap hatası değil). Ayrıca iptal olup hakedişi olan paketler (`cancelled_at + courier_fee>0`) artık **restoran ödeme tabanında** (`ozet.iptal_hakedis`, `iptal_hakedis_tl`, `odenmeyenler.tur='iptal'`), **kurye ödeme dökümünde** ve **kurye kazanç toplamında** (`iptal_adet`, `iptal_tl`) sayılıyor. `rapor.ciro_tl` de aynı tabanı kullanır.
- **Rapor filtreleri (v210-211):** üst segment **Paket | Ödeme** altında **filtre çubuğu**: `⚙ Filtre` + seçili aralık + **✕ temizle** + **↻**. Filtre sheet: **Bugün · Bu hafta · Bu ay · Tüm zamanlar · Aralık seç** (from/to tarih) + **Uygula**. Aralıklar sunucuda TR gün sınırlarıyla çözülür (`aralikCoz`; `range=today|week|month|all|custom&from=&to=`, yanıtta `aralik.etiket`). **Ödeme** sekmesinde Paket = **teslim edilen** (ödeme konusu), ayrıca `toplam_paket`; kurye satırı **kart** (ad · `x/y ödendi` · `N ödenmedi · TL`) ve dokununca **kurye ödeme dökümü** (`GET /restoran/odemeler/kurye?courier=&from=&to=`): kartlar + **Ödenmeyen/Tümü** segmenti + paket listesi.
- **Hesap tutarlılığı (v208-209):** ödeme tipi **“Ödendi” → “Online”** (`constants.PAYMENTS`, canlı veri migrate edildi) · **Paket/Km = TOPLAM km / TOPLAM paket** (eskiden yalnız km girilmiş paketlere bölüyordu) · ödeme raporu 2 tutarlı satır: **Paket = Teslim + İptal (+Açık)** ve **Ödendi + Ödenmedi = Teslim** · kurye satırında **paket adedi + tutar + “Alacak X TL”** (`kalan_tutar`).
- **Saha ekranı (v206-207):** yönetici menüsünde **Anasayfa → Saha**; iki sekme: **Canlı saha** (kurye on/meşgul/off · havuzda bekleyen · geciken · ödenmeyen + bugünkü paket/teslim/iptal/hakediş + 3 liste: geciken, havuz, kurye durumu) ve **Gün sonu** (tarih seç → **Özet al**; kartlar + kurye bazlı tablo + bölge dağılımı + **Telegram'a gönder**). Uçlar: `GET /api/yonetim/saha`, `GET /api/yonetim/gun-sonu?date=`, `POST /api/yonetim/gun-sonu/gonder`. Eşikler yalnız görüntüleme (havuz 10 dk / kuryede 45 dk) — **bildirim gönderilmez**.
- **Yayın (v205):** `./tools/yayin.sh` — kalite kapısı → **staging** deploy+smoke → **canlı** deploy+smoke; `--staging`, `--hizli`, `--e2e`, `--geri-al <id>`. Staging: Worker `telegram-kurye-botu-staging` + D1 `kurye-db-staging` (`824a5a25…`, **cron kapalı**). Rollback provası yapıldı. Ayrıntı: `docs/Yayin-Proseduru.md` · `CHANGELOG.md`.
- **Yönetim paneli teması + kabuk (v245, P1-A):** kabuk `cf/public/admin.html` (gruplu sol menü `#adm-nav`, sticky üst bar `#adm-pool/#adm-online/#mode`, `#adm-burger`, `#adm-scrim`) · tema `cf/public/adm.css` (koyu palet, `body.adm2` kapsamlı; Mini App etkilenmez) · **giriş ekranı** `cf/public/adm-login.js` (`ADMLogin.ensure/show/logout`, token `loginToken`) · menü ikonları inline SVG (`admin.js → ICONS/navItem`) · **P1-B tablo yardımcıları** `tbl/tblEmpty/thSort/bindBulk/csvIndir` (`admin.js`) + `.d-desk/.d-mob` (900 px eşiği) ve `.p-tbl/.bulkbar/.tw` (`adm.css`) · **Saha 3 kolon + sağ drawer**: `.saha-cols` (≥1100 px), sheet masaüstünde sağ panel (`body.adm2 .sh`), tek paket ucu **`GET /api/yonetim/siparis?id=`** (`src/apiadmin.ts`). **Rapor aralıkları (v252)**: `GET /api/yonetim/rapor?range=today|week|month|all|custom&from&to` → `ozet/bolgeler/couriers(km,fee)/restaurants`; panel `viewRapor` + `.bgraph` (adm.css). **Panel host (v253)**: `src/index.ts` → `panel.*` kök istekleri `/admin`'e 302; klavye kısayolları `admin.js → bindKeys/KISAYOL`; rehber `docs/Yonetim-Paneli.md`. **Restoran paneli mobil parite (v276)**: Paketlerim (kart+iptal+iptal bildirimi), Rapor (Paket|Ödeme, aralık, kurye dökümü, toplu ödeme), Sistem/Profil/Destek; `restoran-paket|rapor|menu.js`. **Restoran web paneli (v275)**: `/restoran` → `public/restoran.html|css|js|restoran-gorunum.js` (kurye çağır, QR ile çağır + canlı durum, paketlerim, rapor, destek) · rehber `docs/Restoran-Paneli.md`. **Vardiya bekleme listesi (v271)**: `shift_waitlist` + `src/vardiyabekleme.ts` (FIFO, 30 dk bildirim, “ilk gelen alır”), uçlar `/vardiya/bekle|bekle-birak` + `/yonetim/vardiya/bekleme-dagit|bekleyenler`, cron. **Vardiya bildirimleri (v270)**: `src/vardiyabildirim.ts` (2 saat önce hatırlatma, boş slot, yönetici doluluk) + `shift_notices` + cron; elle `POST /yonetim/vardiya/bildirim`. **Vardiya blok (V4)**: `vardiyaaktarim.ts → vardiyaEngel` (online/kabul 409), `index.ts scheduled` → `aktarimSuresiDolan` + `haftaDevri`, Mini App `S.vardiya` bandı + menü **Vardiyalarım**. **Vardiya kurye sayfası (V3)**: `/vardiya` → `public/vardiya.html` + `vardiya.css` + `vardiya.js` (`cf/src/index.ts` no-store rota, `wrangler.jsonc → run_worker_first`). **Vardiya paneli (V2)**: `cf/public/admin-vardiya.js` (`ADMVardiya.baslat`, hafta ızgarası, slot/çalışma saati modalleri, pano `localStorage`) + `.vgrid/.vtoolbar/.vlist` (`adm.css`). **Vardiya uçları (V1b)**: `src/vardiyaapi.ts` → `/api/yonetim/vardiya*` + `/api/vardiya/*`. **Vardiya (v258, V1a)**: `src/vardiya.ts` (zaman/saat/hücre) · `src/vardiyaatama.ts` (slot+seçim) · `src/vardiyaaktarim.ts` (aktarım/durum/hafta devri) · tablolar `shift_hours/shift_slots/shift_picks/shift_transfers/shift_pool` (`schema.sql`). **P1-F (v257)**: `.ay2/.tier-grid` (Sistem 2 kolon), `.ycard/.yava/.ycall` (Profil), `.g` butonları koyu tema. **Sürüm artırırken `adm.css`/`adm-login.js` de `SURUMLU` listesinde** (`tools/surum-kontrol.py`).
- **Cacheleme (v204):** HTML `no-store` · sürümlü asset `immutable` (`cf/public/_headers`) · API `no-store` · şema damgası Cache API. Sürüm sigortası: `python3 tools/surum-kontrol.py` (→ `--muhurle`). Ayrıntı: `docs/Cacheleme.md`.
- **Son commit'ler:** *(v264 yayın: panel P1 + vardiya V1–V6)* · `6d0295a` tanıtım mesajı · `27eda72` tanıtım mesajı ilk sürüm (v237) · `567dbe7` hafıza tur kapanışı · `07f9dfe` Sipariş Ekle kompakt (v236) · `58e17b7` restoran iptal kartı (v234) · `478c9fc` kurye iptali bildirimi (v231) · `25c98a6` tek kart parite (v229) · `aa86e08` 🔴 yoklamaGecikme düzeltmesi (v228).
- Çalıştırma: `python3 bot.py --ayarlar ayarlar.json --veritabani kurye.sqlite3`.
- Test: `python3 -m unittest discover -s tests -v` · Kalite: `ruff check bot.py kurye tests tools` · Paket: `python3 tools/package.py` + `python3 tools/verify_package.py`.
- Modül haritası: komutlar `commands.py` · hesaplar/aktif-pasif/arama `accounts_admin.py` · bölge gruplama `pool_view.py` · iptal `cancel.py` · otomatik teklif `autooffer.py` · aktarım `transfer.py` · iptal/aktarım bildirimi `incoming.py` · profil/harita/arama `profile.py` · sipariş filtresi `orders.py` · tarife `pricing.py` · bölgeler `regions.py` · telefonlar `contacts.py`.
- Komut menüsü: rol bazlı iki sütunlu inline liste (`cmd:*`); kısayollar `/havuz /acik /paketlerim /cagir /analiz /siparisler /yoneticiyi-ara /sohbeti-temizle`; yönetici `/kuryepaketlimiti`, `/redlog`.
- Dosya haritası: form `kurye/forms.py` · kabul/öncelik `kurye/acceptance.py` · aktarım `kurye/transfer.py` · kartlar `kurye/batch_views.py` + `kurye/views.py` · kuyruk `kurye/outbox.py` · göç `kurye/database.py` · servis döngüsü `kurye/runner.py`.
- Menü adları: kurye `Havuz` → **Bölgeye Göre Grupla** + `Talebe göre göster`, `Açık Paketler` (üzerindeki işler), `Paketlerim`; yönetici `Havuz` → Tümü/Bekleyenler/Kuryede + Özet, `İptal Siparişler`, `Restoranlar`, `Kuryeler`, `Kurye Paket Limiti`.
- Paket görünen adı `Talep #<batch>-<number>`; grup ortak, toplu kabul aynı grupta.
- Ödeme takibi: `packages.payment_received` (1 alındı / 0 alınmadı / null eski). Teslimde kurye Evet/Hayır der; geçmişte tekil/çoklu/tümü sonradan işaretlenir. Yönetici **Ödemeler** sayfası + restoran/kurye filtreleri.
- Yönetici hesabı aynı zamanda kurye olabilir: panelde **Kurye Modu** (`X-Act-As: kurye`), kurye ekranında **🛠** ile panele dönüş (yalnız `can_admin`).
- Ücret modeli: **km aralığı başına sabit ücret** (`tariff` 9 değer: 0–3, >3–4 … >10) **+ 10 km üzeri her km için ek ücret** (`tenant_settings`/`settings.extra_per_km`, varsayılan 100 TL). Hesap: `cf/src/ops.ts feeFor`, önizleme: `public/api.js feePreview`, `kurye/pricing.py`.
- **Kullanıcı açma (2026-11-25):** Davet/kayıt akışı **kaldırıldı**. Hesaplar yalnız yönetici tarafından açılır: `POST /api/yonetim/kullanici` (rol, ad, telefon, PIN=1234, restoran için yetkili + konum). Yapay `accounts.id` (2001+) + `tg_chat_id` (ilk girişte otomatik eşleşir; bildirimler bu id'ye gider). İlk girişte PIN değiştirme zorunlu (`pin_must_change`, `403 pin_change_required`). Panel: Kuryeler/Restoranlar → **＋ Ekle** + giriş linki kopyala. **Ad alanı serbest metin** (2–80 karakter; tek kelime, 3+ isim, unvan kabul edilir; `validFullName` artık yalnız uzunluk bakar).
- **SaaS/çok bölgeli çalışma bu projeden ÇIKARILDI** (2026-11-25): tenant fazı `28c9837` geri alındı (`8c55b6c`), `cf/` içeriği `676f01d` ile birebir. Yeni proje: `~/Masaüstü/Kurye-Flow-Mobil` (PackOn Express) — devir talimatı orada `AGENTS.md`. Bu proje **legacy**: yeni özellik eklenmez, yalnız acil düzeltme.
- Cloudflare sürümü: `cf/` (TypeScript Worker + D1). Modüller: `core.ts` router · `pool.ts` havuz/gruplar/seçim · `accept.ts` kabul/aktarım · `ops.ts` teslim/km/iptal · `adminops.ts` komut/tarife/bölge/telefon/limit/reset · `accounts.ts` hesap listeleri · `profile.ts` kayıt·ad/telefon/konum·arama düğmeleri · `reports.ts` sipariş filtresi/rapor/analiz · `autooffer.ts` cron teklifleri · `views.ts` kart+klavye. Şema `cf/src/schema.sql`. Yayın `cd cf && ./node_modules/.bin/tsc --noEmit && npx wrangler deploy` (aktif sürüm `cb081f44…`, asset `v240`, **Workers Paid $5/ay**); yedek `npx wrangler d1 export kurye-db --remote --output=yedek.sql`; geri alma `npx wrangler rollback`. Ayrıntı `cf/README.md`. Webhook Python long-polling ile aynı anda çalışmaz. Bot **görünen adı “Kurye Paket Servis”** (29.11'de güncellendi) · kullanıcı adı `@YunusKuryePilot_4862_bot` **değiştirilemiyor** — Telegram bot username düzenlemesini BotFather'dan kaldırdı (`Edit Bot` menüsünde yok); değişiklik gerekirse ya @BotSupport ya yeni bot + kullanıcı geçişi. Menü düğmesi: `web_app → https://kurye.packonexpress.com/`.
- Eski sürüm `Telegram-Kurye-Botu.zip` değiştirilmez; güncel dağıtım `Telegram-Kurye-Botu-v2.zip` (token/sqlite içermez).
- İptal: kart altı `İptal` → neden → onay; 10 dk altı taban, üstü tam ücret; 🔴 kart, yönetici bildirimi.
- Kayıt: `/davet kurye|restoran` isimsiz → kişi kendi ad/telefonunu (restoran ayrıca konum) girer; isim verilirse yönetici girer.
- Canlı pilot verisi depo dışında: `~/.local/share/telegram-kurye-pilot/` (700/600, `phase-*.sqlite3` + yedekler). Servis: `systemctl --user` `telegram-kurye-pilot`.
- Token/ayar/veritabanı commit edilmez. Testler sahte API kullanır; canlı test iddiası yalnız `Canli-Pilot-Raporu.md`'de.

## Vardiya & panel iş haritası (30.11.2026)

| İş | Nerede |
|---|---|
| Vardiya kuralları/şeması/`vardiya_aktif` prosedürü | `docs/Vardiya.md` |
| **Android/iPhone yayın gereksinimleri (hesap, ücret, mağaza)** | `docs/Mobil-Yayin-Gereksinimleri.md` |
| **Market dışı kurulum (APK üret/yayınla, iPhone ana ekran)** | `docs/Mobil-Kurulum.md` · `tools/apk-yayinla.sh` |
| **Bildirim kanalları + ölçüm** | `docs/Bildirim.md` · `tools/push-olcum.py` |
| **Mobil test matrisi (gerçek cihaz/emülatör/script)** | `docs/Mobil-Test-Matrisi.md` · `tools/emulator-coklu.sh` |
| **Sayfa sayfa test kontrol listesi (kullanıcı testi)** | `docs/Test-Kontrol-Listesi.md` |
| **Gerçek cihaz saha gözlemi** | `docs/Saha-Gozlem-1.md` |
| Panel rehberi (tema, kabuk, kısayollar, `panel.` DNS adımı) | `docs/Yonetim-Paneli.md` |
| Vardiya domain | `cf/src/vardiya.ts` · `vardiyaatama.ts` · `vardiyahold.ts` · `vardiyaaktarim.ts` |
| Vardiya uçları | `cf/src/vardiyaapi.ts` (yönetici) · `cf/src/vardiyakuryeapi.ts` (kurye) |
| Panel editörü | `cf/public/admin-vardiya.js` (+ `adm.css` `.vgrid/.vtoolbar/.vlist`) |
| Kurye sayfası | `cf/public/vardiya.html|css|js` — rota `cf/src/index.ts` (`/vardiya`, `no-store`), `wrangler.jsonc → run_worker_first` |
| Testler | `tests-e2e/akis.py` (`senaryo_vardiya`, `senaryo_vardiya_uctan_uca`) · `tests-e2e/vardiya-yaris.py` (kapasite yarışı) |

**Kapasite kuralı (tek cümle):** `dolu = aktif pick + aktif hold (expires > now)`; hold TTL = `vardiya_hold_dk` (3 dk), kişi başı `vardiya_hold_max` (6).

### Bu turda öğrenilen tuzaklar
- **`/vardiya.html` isteği 307 döngüsü yapar** (assets html_handling) → Worker içinde `env.ASSETS.fetch("/vardiya")` (uzantısız) kullan.
- **Yeni HTML sayfası eklenince** `tools/surum-kontrol.py` içindeki `HTML_DOSYALARI` + `SURUMLU` listelerine ekle; tüm HTML'lerde `?v=N` **eşit** olmalı.
- **Staging şeması** eski olabilir: `cancel_notices.target` kolonu yoksa `schema.sql` indekste patlar → önce `ALTER TABLE … ADD COLUMN`, sonra şema.
- **Slot saatleri tam saat** olmalı (`:00`); sunucu aksi hâlde `422 tam_saat` döner (`vardiya.ts → tamSaat`).
- **e2e `sql()` + yerel dev aynı D1'e yazar** → aynı anda koşan testlerde `SQLITE_BUSY` görülür; testleri sırayla koştur.

### 01.12.2026 oturumu (tamamlanan)
### 01.12.2026 oturumu — özet
| Adım | Sonuç | Sürüm |
|---|---|---|
| Canlı saha provası | Erkan aldı / Soner `dolu`; `vardiya_aktif=1` iken Erkan online **200**, Soner **409**; kural geri kapatıldı | v267 |
| `panel.packonexpress.com` | **kanonik host** · DNS `AAAA panel 100::` + route → `kurye-proxy`; kök **302 /admin**; proxy `X-Forwarded-Host` iletir (`tools/kurye-proxy.js` ≡ `cf/proxy-worker/worker.js`) | v298 |
| Faz 2-A “Gelmedi” | `shift_picks.gelmedi*`, `POST /yonetim/vardiya/gelmedi` (yalnız başladıktan sonra), ızgarada kırmızı `1/2 !` | v268 |
| Faz 2-D rapor | Gün sonu `ozet.gelmedi` + kurye satırı, panel kolonu/KPI, Telegram satırı, kurye rozeti | v269 |
| Faz 2-B bildirim | `shift_notices` + `src/vardiyabildirim.ts`: 2 saat önce hatırlatma · boş slot · yöneticiye doluluk; cron + `POST /yonetim/vardiya/bildirim` | **v270 (canlı `dccc1568`)** |

**Test kapıları:** e2e **443/443** · cron **15/15** · vardiya-yaris **13/13** · tutarlılık temiz · `tsc` temiz · mühür v270.
**Not:** `senaryo_vardiya` artık **yarın (Çarşamba)** üzerinde çalışıyor — 20:00’ye yakın saatlerde aktarım penceresi testi kırılmıyor.

1. **Vardiya saha testleri**: panelden hafta kur → yayınla → kuryelerle seçim → `vardiya_aktif=1` açma provası.
2. **Web panel testleri**: Kuryeler/Restoranlar tablo + toplu işlem + CSV, Saha 3 kolon + drawer, Raporlar aralıkları, vardiya editörü (mobil 390 px dahil).
3. Açık küçük işler: `panel.packonexpress.com` DNS+route, “gelmedi” işareti, Telegram hatırlatma, bekleme listesi (Faz 2).

### 02.12.2026 — sıradaki görev: çoklu kullanıcı (saha yük) testi
Plan: **`docs/Coklu-Kullanici-Testi.md`**
- Ortam: **staging** (canlıda yük testi yok) · 1 yönetici + **10 restoran** + **20 kurye**
- Senaryolar: S1 giriş · S2 sipariş trafiği (100 paket, çift atama 0) · S3 vardiya planlama+seçim (kapasite aşımı 0) · S4 hold yarışı · S5 yumuşak blok · S6 bekleme/bildirim · S7 panel eşzamanlı
- Araç: yeni **`tests-e2e/coklu.py`** (`--kur` ile hazırlık) + `vardiya-yaris.py` + `tools/tutarlilik.py` + `/yonetim/kota`
- Kabul: 0 çift atama · 0 kapasite aşımı · hata <%1 · p95 <700 ms · tutarlılık TEMİZ · `vardiya_aktif=0`
- Çıktı: `docs/Coklu-Kullanici-Sonuc.md` (bulgular + ölçümler) → düzeltmeler → yayın

### 03.12.2026 oturumu — kapanış
| Adım | Sonuç | Sürüm |
|---|---|---|
| Restoran mobil parite | Paketlerim (kart/iptal/bildirim) · Rapor (Paket\|Ödeme, kurye dökümü, toplu ödeme) · Sistem/Profil/Destek | v276 |
| Kurye Çağır içinde QR/PIN + Sistem tam veri | Fiyat tablosu, ödeme tipleri, 5 kural metni (`/api/sistem`) | v279 |
| **Tek sayfa Kurye Çağır** | Sol form → Havuza At / Kuryeye At (QR) · sağ kart ızgarası · havuza düşen kart **anında** kalkar · talep no “Son gönderilenler” | v282–v285 |
| **Tarayıcı popup'ı yok** | `UI.onay` (yönetici/vardiya) · `RP.onay` (restoran) · sheet (kurye) | v286 |

**Test:** e2e **464/464** · cron **15/15** · vardiya-yaris 13/13 · tutarlılık temiz · mühür **v286 (21 asset)** · canlı `61bb86f9`.

#### Bu turda öğrenilen tuzaklar
- **`RP.gorunumler` başlatılmazsa** ekranlar sessizce kaydolmaz (`RP.gorunumler = {}` çekirdekte olmalı) → “Sayfa bulunamadı”.
- **`expires_at` ms/saniye karışabilir** → `sonSaniye()` ile normalize et (geri sayım `15:0.548…` gibi bozulur).
- **Havuza atılan kart beklemez**: paket `filter=open` listesinde `courier_name==null` göründüğü an kart kaldırılır; talep no ayrı “Son gönderilenler” listesinde tutulur.
- **Testlerde `cron.py` sabit `batches.id`** kullanıyor → önceki yarım tur `UNIQUE` hatası verir; başına `DELETE` ekle (idempotent).
- **Gece/erken saat testleri**: hatırlatma senaryosu 22–23 → gece penceresi (`07:00–04:00`), 00–05 → `00:00–(hour+3)` penceresi kurar.
- **Panelde popup yasağı**: `confirm/alert/prompt` yerine `UI.onay`/`RP.onay`; e2e bunu tarar.

### 03.12.2026 (gece) — Telegram'sızlaştırma F0–F2 (+F4 bayrak, F5 manifest)
| Faz | Ne | Sürüm |
|---|---|---|
| F0 | `src/bildirim.ts` (`bildir` → push/telegram) · `devices` · `/api/cihaz` | v287 |
| F1 | **Kurye PWA `/kurye`** (havuz/kabul, KM-teslim, geçmiş+kazanç, vardiya, destek) · manifest + SW | v288 |
| F2 | **`refresh_tokens`** + `/api/refresh` (rotation + jti iptal) + HttpOnly çerez + **erişim 15 dk** + **grace 120 sn** + **CSRF Origin** + istemci otomatik yenileme | v289–290 |
| F3-web | **Web Push**: `src/webpush.ts` (VAPID ES256 + aes128gcm) · `Bot.send`/`drainOutbox` push-önce · `/api/yonetim/bildirim-test` · PWA **🔔 Bildirimleri aç** | v291 |
| F4 | **`TELEGRAM_KAPALI=1`** bayrağı (webhook 410 · bildirim atlar · initData reddedilir) | v289 |
| F5 | `panel.webmanifest` + `restoran.webmanifest` (“Ana ekrana ekle”) | v289 |

**Tuzaklar (bu tur):**
- **Şema her ortama ayrı uygulanır**: yeni tablo (`refresh_tokens`, `devices`) → `wrangler d1 execute <db> --remote --file=src/schema.sql` (canlı **ve** staging).
- `Set-Cookie` için `Response.headers.append` kullan; `sameSite` büyük/küçük harf duyarlı.
- Refresh rotation'da **önce eski `jti` iptal**, sonra yeni token yaz (yarış/tekrar kullanım engeli).
- İstemci 401-retry **tek deneme** olmalı (sonsuz döngü koruması).
- `TELEGRAM_KAPALI=1` iken `bildir()` Telegram'a düşmez → push sağlayıcı yoksa bildirim gitmez (**F3 şart**).

**🔴 Sürüm sigortası (v295):** `surum-kontrol.py --muhurle` **içerik değiştiyse `?v=`'yi otomatik artırır** (eski davranış: aynı sürümle yeniden mühürlüyordu → bayat immutable cache). Asset değiştirdikten sonra **sadece** `python3 tools/surum-kontrol.py --muhurle` çalıştırmak yeterli.

**Giriş hızı (v293):** `/api/giris` artık **`pin_token`** döndürür (istemci `/api/pin/dogrula` çağırmaz) + `checkPinHash` 60 sn isolate önbelleği → p95 850 ms → **446 ms**. Eski istemciler ikinci çağrıyı yapmaya devam edebilir (geriye uyumlu).

**Yük testi (03.12) tuzakları:** `nextIds` artık `counters`+`RETURNING` (max(id) yarışı YASAK) · `/api/restoran/talep` `submit()`'in `batchId`'sini kullanır · D1 geçici hatalarda `dene()` 3 deneme · Cloudflare **`Python-urllib` UA'sını 403** ile engelliyor (testte `User-Agent` gönder) · staging'de `BOT_TOKEN` yoksa `/api/giris` 500 · yeni hesap ilk girişte `pin_must_change` → testte aynı PIN'e çevir.

**Web Push tuzakları:** `VAPID_*` secret'ları her ortama ayrı; `pushManager.subscribe` için `applicationServerKey` base64url→Uint8Array; RFC 8291'de `HKDF(auth_secret, ecdh)` sonra `"WebPush: info\0"||ua||as`; testte sahte push servisi + python ile şifre çözme doğrulaması.

**Sıradaki:** F2 kalanı (access 15 dk, CSRF, initData varsayılan kapalı) → **F3 Capacitor + FCM/APNs** → F4 kod sökümü → F5 rötuş → sonra çoklu kullanıcı yük testi.

## 04.12.2026 — Oturum kapanışı (yarın buradan devam)

**Canlı durum:** sürüm `9dd09107` · asset **v315** · e2e **550/550** · cron 15/15 · tutarlılık temiz
**APK:** `3.0.0 (kod 5)` Capacitor + FCM → `/indir/kurye.apk` · tam ekran · arka planda bildirim ✔
**FCM:** Firebase `packonexpress-kurye` · secret `FCM_SERVICE_ACCOUNT` · `kanallar.fcm: true`
**Saha:** restoran → havuz → kabul → KM → teslim uçtan uca ✔ (kazanç 190 TL)

**Bu oturumda tamamlananlar (v297 → v316):** kanonik host (`panel.*`), bot taşıma, KVKK (gizlilik + hesap silme),
güvenlik (test girişi kaldırıldı, `pin_plain` DROP), Web Push ölçümü, TWA → **Capacitor+FCM** geçişi,
kurye mobil UX (alt bar, havuz gruplama, **kart → sipariş kartı** akışı), oturum kalıcılığı, **sipariş kartı tasarımı (v317)**.

**Yarının tek işi: F4 Telegram sökümü** (ayrıntı: `docs/Telegram-Sokum.md`):
1. `TELEGRAM_KAPALI=1` → canlıda doğrula (push iki kanal: FCM + WebPush)
2. `/webhook` dalını, `src/telegram.ts`, `verifyInitData`, `t.me` linkleri, `vendor/telegram-web-app.js`, `BOT_*` secret'larını kaldır
3. Her adımda `tsc` + e2e + commit + push

## CDP test penceresi kuralı (10.12.2026)
Kullanıcının Chrome'u (profil `~/.chrome-cdp-profile`) **kendi sekmeleriyle açık** → test **orada açılmaz**.
- Ayrı görünür Chrome: profil `/tmp/cdp-test-profile`, port **9333**, pencere **arka planda** (`background: true`, odak çalınmaz) — kullanıcı isterse geçip izler.
- Yardımcı: `NODE_PATH=$(npm root -g) node /tmp/cdp-vis.cjs <url> [çıktı.png] [gen] [yük] [bekleme]`
- Kalıcı başlatma: `google-chrome --headless=new --remote-debugging-port=9333 --user-data-dir=/tmp/cdp-test-profile --disable-gpu --window-size=1440,900` → **headless** (ekranda hiç pencere açılmaz, kullanıcının penceresine dokunmaz)
- Port 9222 (kullanıcının tarayıcısı) yalnız **kullanıcı isterse** (canlı oturum izleme) kullanılır.

## Rapor tutarlılığı tuzağı (10.12.2026)
`/api/yonetim/rapor` ve `/paket-rapor` **İngilizce** aralık anahtarı bekler: `today|week|month|all|custom`. Türkçe anahtar (`bugun`, `tum`) gönderilirse **sessizce “bugün”e düşer** → rapor 0 görünür. Frontend eşlemesi: `ARALIK_API = {bugun:'today', hafta:'week', ay:'month', tum:'all'}`.

## Ödeme durumu kuralı (v381)
- `restoran_odendi`: kredi → teslimde tahsil (otomatik) · elden → `payment_received`
- `kurye_odendi`: YALNIZ kredi paketlerinde, cari `odeme` toplamı ile **FIFO** eşleşmesinden türetilir (`kuryeHakedisDurum`)
- Ayrı “ödendi” kolonu tutulmaz; tek doğruluk kaynağı `cari_hareket`.

## Admin sayfa URL'leri (v391)
`#/<ekran>/<sekme>?<filtreler>` — örn. `#/raporlar/analiz?durum=teslim&tip=kredi`.
`hashYaz()` adresi yazar, `hashUygula()` açar, `hashchange` geri/ileri. URL adları `ROTA_AD` içinde (`raporlar`→`rapor`, `vardiyalar`→`vardiya`); geçersiz hash → Canlı Saha.

## Kurye/Restoran geri tuşu (v392)
`#/havuz`, `#/paketlerim` (kurye) · `#/siparis`, `#/paketler` (restoran). Sheet/menü açılınca `history.pushState`; **geri → katman kapanır**, yığın boşalınca uygulamadan çıkar. APK'da Capacitor `backButton` → `history.back()` (3.2.2'de eklenecek).

## APK sürümü (10.12.2026)
**3.2.2 · kod 9** — `native-geri.js` (Capacitor `backButton` → `history.back()`), `@capacitor/app@7.1.2`. Dosya: `cf/public/indir/kurye.apk` (boyut 3808318, sha256 `f59f45729a5d821a…`). `/indir` sayfası `surum.json`'dan okur.

## Mobil kabuk tuzağı (v395–v396)
`.rs-altnav` görünürlüğü `@media (max-width:900px)` içine yazılırsa WebView'de eşleşmezse menü **tamamen kaybolur**. Kural: **varsayılan görünür+fixed**, gizleme yalnız `@media (min-width:901px)`. Kaydırma **body** yerine `.p-content` içinde (`body{overflow:hidden;height:100dvh}`).

## Telefon (adb) kuralı (11.12.2026)
- **Kullanıcı açıkça "telefon takılı / taktım" demeden `adb` ile telefona dokunulmaz.** Testler bilgisayarda (headless Chrome, port 9333) yapılır.
- Telefon otomasyonu yalnız kullanıcı söylediğinde ve **tek seferlik** yapılır; `input tap` koordinatları ekran değişirse başka uygulamaya gidebilir (11.12'de WhatsApp'a dokundu) → koordinat yerine `uiautomator dump` ile metinden hedefle, öncesinde foreground paketi doğrula (`dumpsys activity activities | grep topResumedActivity`).

## Kurye ödeme alma (v399)
`Geçmiş ve kazanç → 💸 Ödemeler`: sistem alacağı (kredi, yönetici öder) + restoranlardan elden alacak; restoran seç → paket seç (tek/çoklu) → **Ödeme aldım** → `POST /api/kurye/odeme-al` (`payment_received=1`). İptal hakedişi (≥10 dk) anlık restoranda **restoran borcu** sayılır ve alacağa dahildir.

## Ödeme biçimi (snapshot) tuzağı (v401b)
Paket oluştururken `packages.odeme_bicimi` **yazılmalı** (`forms.ts`); yoksa `='anlik'` filtreleri satırı atlar (kurye tahsilatı, restoran alacağı, dashboard elden bekleyen). Okuma yolları `coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik')` kullanır. Test: `tests-e2e/hakedis.py`.

## Test komutları (12.12.2026)
```
python3 tests-e2e/akis.py            # 601
python3 tests-e2e/hakedis.py         # 32  (para matrisi)
python3 tests-e2e/siparis.py         # 25  (akış + yarış)
python3 tests-e2e/kayit.py           # 17  (kimlik + kilit)
python3 tests-e2e/rapor.py           # 25  (kart=tablo=CSV · filtre · link)
python3 tests-e2e/kredi-coklu.py     # 61
python3 tests-e2e/cron.py            # 15
```

## Hafıza haritası
- **Sistem özeti (roller · modüller · sayfalar/ekranlar · para denklemleri · veri modeli · API)** → `docs/Sistem-Ozeti.md`
- Komutlar/tuzaklar → bu dosya · katman/kararlar → `Mimari.md` · künye → `Project_info.md` · test sayıları → `Test-Raporu.md`

## 12.12.2026 kapanışı
Test matrisi tamamlandı: **kayıt 17** · **sipariş 28** · **hakediş 32** · **rapor 25** (+ akis 603, kredi 61, cron 15, vardiya 13).
Bugün canlıya çıkanlar: kurye **Ödeme al** akışı, iptal hakedişinin restoran kovasına alınması, kurye geçmiş ekranı yoklama/sekme düzeltmesi, **aktarım iptali + havuza atma kilidi + kurye araması**, **kredi rezervasyonu** (ilk paket istisnası yok) ve **bakiye bildirimleri** (%80 bandı + kapatılabilir “bitti” bandı), **paylaşılabilir rapor linki**.
Beklemede (kullanıcı kararı): **mağaza başvuruları**, Meta şablon onayı, `PACKON` SMS başlığı.

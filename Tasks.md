# Görevler

## F4 — TAMAMLANDI (05.12.2026)
- [x] `TELEGRAM_KAPALI=1` canlı · `/webhook` **410** · giriş push-only
- [x] `verifyInitData`/`authenticate` silindi · `vendor/telegram-web-app.js` kaldırıldı
- [x] `Bot.send`/`drainOutbox` Telegram çağrıları kaldırıldı
- [x] `t.me` linkleri → panel; **QR `?atama=` akışı** + **kod ile paket al**
- [x] `WEBHOOK_SECRET`, `BOT_USERNAME` silindi
- [x] **Temizlik turu (v319)**: `src/telegram.ts` silindi · `core.tg` no-op · `vendor/telegram-web-app.js` silindi (mühür 23 dosya) · `pin.ts` `AUTH_SECRET` desteği
- [x] **AUTH_SECRET geçişi** (v320): yeni 256-bit anahtar yazıldı, `BOT_TOKEN` **silindi**, `bot-host` ucu kaldırıldı · kullanıcılar bir kez yeniden giriş yapar (PIN'ler aynı)

## Eski yarın planı (arşiv) — F4 Telegram sökümü
> Bugünkü kapanış: canlı `9dd09107` · asset **v315** · APK 3.0.0 (Capacitor+FCM) · e2e 550/550 · sipariş kartı referans tasarıma eşitlendi.
- [ ] `TELEGRAM_KAPALI=1` canlıda aç → `/webhook` **410**, bildirim yalnız push, giriş/akış çalışıyor
- [ ] Kod sökümü: `/webhook` dalı · `src/telegram.ts` · `verifyInitData` · `t.me` linkleri · `vendor/telegram-web-app.js`
- [ ] Worker secret temizliği: `BOT_TOKEN`, `WEBHOOK_SECRET`, `BOT_USERNAME`
- [ ] e2e + `tsc` + cron + tutarlılık → commit + push
- [ ] (sonra) mağaza başvuruları kararı — Play 25 USD · iOS 99 USD/yıl

## 12.12.2026 kapanışı (v408)
- `docs/Sistem-Ozeti.md` yazıldı: roller · modüller · sayfalar/ekranlar · **para denklemleri** · veri modeli · API · kalite kapısı.
- Canlı **`b1626fe4`** · asset **v408** · **test matrisi tamam** (kayıt 17 · sipariş 28 · hakediş 32 · rapor 25 · akis 603).
- **Beklemede (bilinçli):** mağaza başvuruları · Meta şablon onayı · `PACKON` SMS başlığı.

## 12.12.2026 kapanışı (v401)
- Canlı **`949cf339`** · asset **v401** (32 dosya) · e2e **601/601**.
- Bugün: kurye **Ödeme al** akışı (Rapor|Ödemeler), iptal hakedişi alacağa dahil, kurye geçmiş ekranı yoklama/sekme düzeltmesi, **aktarım iptali + havuza atma kilidi + kurye araması**.

## Açık
- [x] **`tests-e2e/hakedis.py` 32/32 · `siparis.py` 25/25 · `kayit.py` 17/17**
- [x] **v408** Rapor matrisi (`rapor.py` 25/25) + **🔗 Linki kopyala** düğmesi
- [x] **v406** Kredi bakiye bildirimleri: 409’da kapanmayan modal + %80 tüketim bandı (`kredi_ozet`)
- [x] **Kredi rezervasyonu (v401d)**: her gönderimde bakiye kontrolü; açık paket başına taban ücret rezervi; limit 0’da ilk paket de blok
- [x] hakedis özeti (A–G: defter · idempotency · iptal · FIFO · kısmi tahsilat · kart=döküm · aktarım kilidi) + NULL `odeme_bicimi` hatası düzeltildi
- [x] **Hash tabanlı sayfa URL'leri** (v391): `#/raporlar/analiz?durum=teslim&tip=kredi` · geri/ileri · yenilemede aynı ekran · link paylaşımı
- [x] **v392** Kurye/restoran panellerinde hash adresi + **geri tuşu katman kapatır** (menü/sheet)
- [x] **APK 3.2.2 (kod 9)**: `native-geri.js` + `@capacitor/app` · CI derleme · `/indir/kurye.apk` yayınlandı
- [x] **v393** Kurye menüsü: profil/geçmiş açılmıyordu (popstate) · `odeme-gecmis` 500 (kolon) · “Hesabımı sil” kaldırıldı
- [ ] **Cihaz testi (kullanıcı)**: menü aç → geri → menü kapanır · kök ekranda geri → çıkış
- [x] **Kredi matris testi** (4 restoran × 3 kurye) `tests-e2e/kredi-coklu.py` → **61/61**; admin iptal 500 hatası düzeltildi (v355)
- [x] **Kredi (ön ödemeli) cari sistemi** — **CANLI (v352)**: şema + hook + API + arayüz + açılış göçü (880 TL) + smoke ✔
      · şema: `accounts.odeme_bicimi|kredi_limiti`, `packages.odeme_bicimi`, `cari_hareket`, `kurye_odeme`
      · teslim/iptal hook'ları · sipariş limit kontrolü · admin kredi/tahsilat/kurye ödemesi · kurye Ödeme ve Geçmiş filtreleri · açılış göçü · e2e (~40 iddia)
- [ ] **Meta mesaj şablonu ONAYI alınacak** — `packon_giris_sifresi`
      · kategori **AUTHENTICATION** · dil **tr** · ID `1278284067855400` · durum **PENDING** (07.12.2026 gönderildi)
      · onay = Meta’nın denetimi (WhatsApp/Meta); süre 1–15 dk, en fazla 24 saat
      · onaylanınca: `./tools/wa-sablon-kur.sh` → `WA_SABLON_PIN` yazılır (deploy yok) → “şifremi unuttum” 24 saat penceresi şartı kalkar
      · reddedilirse: `rejected_reason` koduna göre metin/kategori düzeltilip yeniden gönderilir
- [ ] **İşletme doğrulaması** (Meta Business verification) — belgeler: vergi levhası/ticaret sicil + adres + telefon (kullanıcı yapar, 1–5 iş günü, ücretsiz)
- [ ] **Gerçek gönderen numara** (Production setup → Add phone number): numara WhatsApp uygulamasından silinmeli + SMS/arama doğrulaması (kullanıcı, ~10 dk)
- [ ] **Ödeme yöntemi (kart)** — Meta Business → Faturalama (kart bilgisi **yalnız Meta’ya** girilir, bize verilmez; mesaj başına ~$0,0009)
- [ ] **Netgsm başlık (originator) başvurusu → `PACKON`** (vergi levhası/ticaret sicil veya marka tescil, 1–3 iş günü) — onaylanınca `SMS_BASLIK=PACKON` + kanal sırası **SMS → WhatsApp** · *şu an gönderen `YOZKRAKSOGL` (otomatik başlık)*
- [ ] **SMS ile doğrulama** (Netgsm, OTP paketi alındı): uç `POST /sms/v3/send/otp` · **0850 abone numarası gönderen olabilir** (marka için `PACKON` başlığı önerilir) · **API’de e-İmza gerekmez** · OTP paketi Türkçe karakter desteklemez (ASCII metin) → `sms.ts` + `SMS_API_KEY` sırrı
- [ ] **Mağaza başvuruları** (kullanıcı kararı): Play Console 25 USD + 12 tester × 14 gün · App Store 99 USD/yıl
- [ ] iOS 6.5"/6.7" ekran görüntüleri (1290×2796, 1242×2208)

## 10.12.2026 kapanışı
- Canlı **`3446929c`** · asset **v392** · e2e **599/599** · kredi **61/61** · tutarlılık TEMİZ.
- Sıradaki: **APK 3.2.2** (geri tuşu) · Meta `packon_giris_sifresi` onayı · `PACKON` SMS başlığı · mağaza.

## Son tamamlananlar (10.12.2026)
- [x] **v388** Seçili filtre etiketleri (×) + analiz arama kutusu
- [x] **v382–v387** Filtreler sağ panel (drawer) · ödeme tipi filtresi · ödeme yönü tam metin
- [x] **v381** Ödeme durumu ikiye ayrıldı (restoran tahsilatı ↔ kurye hakedişi FIFO) + önizleme + hakediş filtresi
- [x] **v380** Dashboard kurye/restoran kartları tek satır (ad · bugünkü paket · durum)
- [x] **v378–v379** Analiz `DURUM` filtresi + kolonu · açık paketler listede · dashboard “Bugün: N paket”
- [x] **v373–v377** Dashboard **3 sütun** (bölge bugün/tüm zamanlar · aktif kuryeler · aktif restoranlar)
- [x] **v372** Raporlar ↔ Ödemeler tutarsızlığı: `range` eşleme hatası düzeltildi; ödeme kartları tüm zamanlar; Analiz varsayılan Tümü
- [x] **v370** Filtre seçenekleri tek satırda eşit genişlikte (4/3/3/4)
- [x] **v369** Analiz: **açılır filtre** (sağda Filtre/CSV) + **ÖDEME YÖNÜ** (R-Kurye / R-Sistem / S-Kurye)
- [x] **v367** Analiz tablosu: talep no · saat · ödeme tipi · kredi bakiyesi + satıra tıklayınca sipariş kartı
- [x] **v366** Analiz → **Kim kime** filtresi (kuryeye borç / sistemden alacak paket listeleri)
- [x] **v361–v365** Raporlar → **Dashboard + Analiz** (kenarlıklı tek satır filtre, anında filtreleme + Temizle, 4 dinamik kart, filtre özeti, paket tablosu, gruplama, CSV)

## Son tamamlananlar (09.12.2026)
- [x] **v360** admin **Analiz sekmeleri** (kurye/restoran · filtre · KPI · CSV) + **hesap profili** (not · log · aç/kapat)
- [x] **v357** restoran satırından **💰 Kredi Yükle** (mod + mevcut bakiye gösterimi)
- [x] **v356** Restoran Ekle/Düzenle → **Çalışma tipi (Bakiyeli/Anlık) + Kredi limiti** (eksikti)
- [x] **v354** restoran header rozetleri + Rapor/Ödeme inline filtre + arama + tablo kolonları
- [x] **v353** web giriş ekranı ortalama
- [x] **v352** kredi/cari sistemi canlı + açılış göçü (880 TL)
- [x] **v351** Netgsm OTP SMS yedeği canlı
- [x] **v357** admin restoran satırında **💰 Kredi Yükle** (çalışma tipi + mevcut bakiye ile)
- [x] **v356** admin **Restoran Ekle/Düzenle → Çalışma tipi (Bakiyeli/Anlık) + Kredi limiti** alanları (eksikti)
- [x] **v355** kredi matris testi 61/61 + admin iptal 500 düzeltmesi
- [x] **v354** restoran header (Kayıt Türü/Bakiye) + Rapor/Ödeme inline filtre + arama + tablo kolonları
- [x] **v353** web giriş ekranı ortalama · **v351** Netgsm SMS yedeği canlı
- [x] **Netgsm OTP SMS canlı**: API anahtarı alındı, alt kullanıcı + API erişimi onaylandı, `sms.ts` entegre edildi
- [x] Kanal önceliği: **WhatsApp birincil → SMS yedek**; fallback canlıda kanıtlandı (`131030` → `jobId`)
- [x] `tools/sms-test.sh` (token + gönderen listesi + OTP testi)
- [x] e2e 576/576 · cron 15/15 · vardiya 13/13 · tutarlılık temiz

## Son tamamlananlar (07.12.2026)
- [x] **v350** rastgele şifre üretimi sertleştirildi (red örnekleme + zayıf PIN filtresi; 200k örnekte sızıntı 0)
- [x] **Arşiv dokümanı**: `docs/WhatsApp-SMS-Dogrulama-Kurulum.md` (+ masaüstü kopyası) — uçtan uca kurulum rehberi
- [x] **v349** yönetici çıkışı ve oturumsuz `/admin` → `/giris` (tek giriş kuralı tamam)
- [x] **v348** WhatsApp auth şablonu `packon_giris_sifresi` + `tools/wa-sablon-kur.sh`
- [x] **v347** `WA_TOKEN` = **System User (süresiz)** · token hatası ayrı kullanıcı mesajı
- [x] **v346** giriş tek adım · OTP/kod uçları ve `otp.ts` kaldırıldı
- [x] **v345** şifre kilit süresi 1 dk · WhatsApp mesaj ayrımı (ŞİFRENİZ / GİRİŞ KODU)
- [x] **v342–v344** WhatsApp canlı (test numarası) · 24 saat penceresi teşhisi · `wamid` günlüğü
- [x] **v339** kurye **profil** sayfası (ad/telefon/şifre) · giriş ekranı logo kartı · vardiya mobil güvenli alan

- [x] **Kurye profil sayfası** (v339): ad/telefon/PIN düzenleme
- [x] **WhatsApp doğrulama altyapısı** (v339): telefon+PIN+4 haneli kod, PIN sıfırlama akışı — **sırlar bekleniyor**
- [x] **WhatsApp sırlarını gir** (v342–v347) — test numarası + yönetici numarası izin listesinde; **WA_TOKEN = System User (süresiz)**; gerçek numara/şablon sonra
- [x] **Giriş ekranı** (v341): referans tasarım + **Şifremi unuttum** (her zaman görünür) → mevcut şifre WhatsApp’a + üstte bildirim · numara doğrulamaları · `/destek` ← Geri
- [x] **Vardiya planı mobil** (v339): güvenli alan + `/giris?next=/vardiya`
- [x] **Mobil düzeltmeler** (v334–v335): yönetici header güvenli alan, sağ-alt hamburger, 2 sütun menü, menü öğeleri **kenarlıklı buton**, kurye+restoran **çıkış → /giris**
- [~] **Kullanıcı sayfa testi** (devam ediyor — A/B/C/D/E bölümleri; A9–A12 ✔): `docs/Test-Kontrol-Listesi.md` — A giriş · B kurye · C restoran · D yönetici · E vardiya
- [ ] **Mağaza başvuruları ertelendi** (kullanıcı testi bitince) — **AAB hazır** (`kurye-3.2.1.aab`)
- [x] **Cloudflare iki hesap düzeltmesi** (v329): canlı proxy Yunus@ hesabında; kök `/` → `/giris` (doküman: `docs/Cloudflare-Iki-Hesap.md`)
- [x] **Tek uygulama kanıtı** (v330): APK 3.2.1 → `/giris` → restoran hesabı → restoran paneli
- [x] **Mağaza paketi** (v330): `magaza/` görseller + `docs/Magaza-Basvuru-Paketi.md` + AAB workflow
- [x] **Mobil restoran paneli** (v331): alt menü + menüde Çıkış + Paketlerim (Açık varsayılan, 5 kolon)
- [x] **Mobil restoran cila** (390 px QA): alt bar, filtre çipleri, 5 kolon tablo (Zaman/Talep/Bölge/Durum/Geçen süre) ✔
- [ ] **Mağaza başvuruları** (hesap açılınca): Play 25 USD (12 tester/14 gün) · iOS 99 USD/yıl
- [ ] **Model B — tek uygulama + rol yönlendirme** (plan: `docs/Tek-Uygulama-Rol-Yonlendirme.md`)
  - [x] `/giris` sayfası (telefon+PIN → role göre `location.replace`) · oturum hatırlama
  - [x] Router rotası `/giris` (kök `/` kenar kuralı nedeniyle `/admin`; Dashboard’dan silinecek)
  - [x] APK `server.url` → `/giris` · **3.2.0 (kod 7)** yayında + cihaza kuruldu
  - [ ] Oturum hatırlama + rol bazlı manifest (`start_url: /giris`)
  - [x] e2e: giriş sayfası, rol haritası, kök yönlendirme · **566/566**
- [x] **APK izinleri** (v322): CAMERA + POST_NOTIFICATIONS (APK 3.1.0) · konum istenmiyor
- [ ] **QR kamera testi**: restoran QR'ı ekrandan okutup “Paketi al” akışını doğrula (yapıştırma yedeği hazır)
- [ ] **QR üretimi**: restoran panelindeki “QR ile çağır” çıktısının **yeni link** (`…/kurye?atama=…`) ile çalıştığını görsel teyit et

- **Kural:** her faz sonunda hafıza + **commit + push**.

### Güvenlik / temizlik (en son aşama — kullanıcı kararı 29.11)
- [x] **Giriş hızı** (v293): `/api/giris` `pin_token` + PIN önbelleği (p95 446 ms) · eski gevşek test girişi hâlâ açık:
- [x] **GEÇİCİ TEST GİRİŞİ KAPATILDI** (v306): `/api/giris/kullanicilar` kaldırıldı (401) · PIN sıfırlama yalnız yönetici (`/api/yonetim/pin-sifirla`) · eski kayıt:
- ~~**GEÇİCİ TEST GİRİŞİ canlıda açık**~~: `GET /api/giris/kullanicilar` tüm hesapların PIN'ini **1234** yapar ve listeyi döner. **Ertelendi (son aşama).**
- [x] **`pin_plain` KALDIRILDI** (v306): kolon canlı+staging'de **DROP**, tüm yazma/okuma temizlendi, `schema`/`types`/`db` güncel.
- [ ] D1'de kalan tenant artıkları (`tenant_id`, `tenants/tenant_*`) — zararsız; yeni projeye geçişte kullanılacak.

### Altyapı / yedek
- [x] **Geri yükleme tatbikatı** (`tools/geri-yukle.sh --tatbikat`): export 4 sn + import 6 sn → **RTO ≈ 18 sn**, satırlar birebir aynı (29.11).
- [x] **Time Travel doğrulandı** (30 gün, bookmark/timestamp) + `docs/Kesinti-Runbook.md`.
- [x] **Yedek tazeliği uyarısı** (`izleme.yml → yedek-tazelik`, >26 saat → Telegram).
- [x] **İkinci GitHub deposu yedeği** (29.11): `packonexpress/Telegram-App--kurye-yedek` (private, ayrı hesap) · **günde 3** (03/11/19 TR) otomatik · Contents API ile yükleme + son 30 dosya saklama · Actions run **yeşil** (dosya yüklendi) · `docs/Yedek-ve-Geri-Yukleme.md`.
- [x] **Admin “Bakım/Yedek” sayfası** (v219): bakım anahtarı + Bilgi sekmesi.
- [x] **Yedek listesi + geri yükleme** (v220) — canlıda listeleme + onay/409/403 doğrulandı.
- [x] **Gerçek geri yükleme provası** — 29.11, run `46255203179` success.
- [x] ~~VPS soğuk yedek~~ → **iptal** (ikinci repo aynı sigortayı veriyor).
- [x] ~~Yedek şifreleme~~ → **kullanıcı kararı: gerek yok** (private depo yeterli).

### Legacy parite (onaylandı 29.11 — sıradaki iş)
- [ ] **Transfer bildirimi**: kurye↔kurye aktarımda hedef kuryeye bildirim + kabul/ret akışı legacy ile birebir (e2e senaryosu eklenecek).
- [ ] **429 / gönderim kuyruğu**: Telegram `retry_after`'a uyma (sabit üstel yerine sunucunun söylediği süre) + test.
- [ ] **Tek kart görünümü**: kurye/restoran/yönetici kart alanları birebir aynı.
- [ ] Gerçek Telegram hesaplarıyla **restoran tarafı** canlı doğrulama (kurye tarafı tamam).
- [ ] Phase-4: iki kurye + 10 paket/limit 6 ile kurye–kurye aktarım ve 10/6/4 havuz senaryosu.

### Roadmap'te (detay: `Roadmaps.md` 16–18)
- [ ] **Yedek sunucu / kesintisiz saha** — Time Travel + restore tatbikatı (RTO ≤ 15 dk) · `MAINTENANCE` modu · `Kesinti-Runbook`. **Proje sonunda.**
- [ ] **Optimizasyonlar** — indeks denetimi · adaptif yoklama · kota raporu · `package_events` budama · minify. **En son.**
- [x] ~~Saha kontrol~~ → **v207'de yapıldı** (geciken paket **bildirimi** bilinçli olarak yok; ekran + manuel gün sonu var).

### Yeni proje
- [ ] **Saha gözlemi (2–3 gün)** — **kullanıcı yapacak**: havuz max, kabul süresi, iptal oranı, ödenmeyen, hata logları → `docs/Saha-Gozlem-1.md`.
- [ ] **PackOn Express Faz 2 — Süper Admin paneli** (`~/Masaüstü/Kurye-Flow-Mobil`; `~/.pi/packone-d1-token` hazır).

## Son tamamlananlar
- [x] **Bot kimliği (29.11)**: görünen ad **“Kurye Paket Servis”** olarak güncellendi (BotFather `/setname`). Username `@YunusKuryePilot_4862_bot` **değiştirilemiyor** (BotFather `Edit Bot` menüsünde username yok; gerekirse @BotSupport veya yeni bot + kullanıcı geçişi).
- [x] **v239-240 — link/UX**: tanıtım mesajına **düz sohbet linki + “Başlat → Kurye düğmesi” yedeği** (Web/Desktop'ta `?startapp=` açmıyor) · `/start` yanıtına **inline `web_app` düğmesi** (tek dokunuşla Mini App). e2e 362/362.
- [x] **v237-238 — kayıt sonrası tanıtım mesajı**: rol bazlı hazır metin — Telegram kurulumu (Android `&hl=tr` / iPhone `?l=tr`) · botu aç/**Başlat** (`startapp=login`) · telefon+PIN (“Menü → Profil → PIN”) · **yetenek rehberli menü** (restoran: Sipariş Ekle/Paketlerim/Rapor + Menü alt kalemleri; kurye: Havuz/Açık Paketler aksiyonları/Geçmiş/Durum kuralı) · yöneticide **önizleme + Mesajı Kopyala** · e2e 361/361.
- [x] **v235-236 — Sipariş Ekle kompakt**: bölge/ödeme satır 34 px, not tek satır dashed, + Paket Ekle 40 px; eklenen paketler **çip satırı** (bölge + renkli ödeme çipi + ✕ + ⚡not) → daha fazla satır görünür. e2e 353/353.
- [x] **v232-234 — 🔴 restoran iptal kartı açılmıyordu**: izleyici `/api/durum` dalına bağlıydı (restoran sekmelerinde çalışmıyor) + `boot()` `startSession()` çağırmıyordu → **`startRestIptalWatch()` bağımsız 25 sn zamanlayıcı** + boot'ta başlatma. e2e 351/351.
- [x] **v230-231 — kurye iptali restorana bildirilir + iptal eden kimliği**: `cancel_notices` hedef kolonları · restoran “Kurye siparişi iptal etti” kartı (uçlar `restoran/iptaller`, `restoran/iptal-tamam`) · DTO'da **savunmalı rol** (kurye kendi iptal ettiyse `kurye`) + kartta **rozet** · e2e 348/348.
- [x] **v229 — parite 3 (tek kart)**: ortak `pkFields()` — kurye/restoran/yönetici aynı alan seti (Sipariş no · Yetkili · Oluşturma · Kabul · Alım · Teslim · İptal · İptal eden · Durum · Hakediş · Konum · iki not). Yönetici kartındaki mükerrer alanlar kaldırıldı. e2e 338/338.
- [x] **v228 — 🔴 canlı hata düzeltmesi**: `yoklamaGecikme` boot() içindeydi → diğer çağrılarda “is not defined” (Mini App açılmıyordu). Modül kapsamına taşındı + e2e **statik kapsam** testi eklendi (334/334).
- [x] **v227 — parite 1-2**: aktarım teklifi HTML bildirimi + kabulde gönderene haber + **cron `expireTransfers`** (süresi geçen teklif silinir, gönderene mesaj) · **Telegram 429 `retry_after`** kuyruk/drain'de öncelikli · e2e **AKTARIM AKIŞI** senaryosu (10 test) + cron 2 test → **333/333 · 15/15**.
- [x] **v225-226 — zamana dönüş (Time Travel)**: panel bloğu (1/3/5/10/15/30 dk + belirli an) · `zaman-yolculugu.yml` · uçlar + onay `ZAMANA-DON` · **gerçek prova run `46259889928` success** (TT öncesi yazılan `last_tt` satırı geri sarmada silindi = kanıt) · yedek saklama **5** (3–30, panelden ayar).
- [x] **Gerçek geri yükleme provası (v224)**: panelden `kurye-20261129-1236.sql` geri yüklendi → Actions **success** (güvenlik yedeği → bakım → FK-güvenli DROP → import → bakım kapat → smoke → Telegram) · `/saglik` normal · sayımlar doğru · tutarlılık TEMİZ. Bakımda giriş/oturum + yedek uçları artık açık (kapatılabilir).
- [x] **v221 — geri yükleme UX düzeltmesi**: bakım **kapalıyken** “Geri yükle”ye basınca artık **“Önce bakım modu açılmalı”** popup'ı (Vazgeç / **Bakımı aç ve devam et**) · onay penceresinde buton, `GERI-YUKLE` yazılana kadar **kapalı** + canlı ipucu (“onay metni hatalı” toast'ı kaldırıldı).
- [x] **v220 — yedekten geri yükleme**: panelden son 6 yedek listesi + seçip geri yükleme (onay metni `GERI-YUKLE`) · `.github/workflows/geri-yukle.yml` (güvenlik yedeği → bakım modu → DROP → import → smoke → Telegram) · Worker uçları + 4 GitHub secret · list/409/403 testleri canlıda doğrulandı.
- [x] **v218-219 — Bilgi + Bakım sayfası**: hamburger menüde **Bakım/Yedek** (Yedekler · Bilgi) ve **Bilgi** (sistem haritası: alan adı, Worker, D1 kimliği, staging, bot, depolar, secret adları, limitler, bağımlılıklar, geri dönüş yolları) · **bakım modu panelden** aç/kapa (D1 `settings.maintenance`, 5 sn önbellek, anahtar ucu istisna) · e2e **317/317**.
- [x] **Sistem raporu** (`docs/Sistem-Raporu.md`): rollerin yetenekleri, iş kuralları, mimari, dayanıklılık, ölçülen performans, kalite araçları, güvenlik, riskler, sıradaki adımlar.
- [x] **v217 — optimizasyon**: indeks denetimi (`EXPLAIN QUERY PLAN`) + `packages_odeme`/`package_events_at` · cron **budama** (90 gün olay/log, 2 gün idempotency, 30 gün dead) · `GET /api/yonetim/kota` + `tools/kota-raporu.py` · **adaptif yoklama** 10/30 sn · minify ölçülüp **ertelendi**.
- [x] **v215-216 — kesintisiz saha**: `tools/geri-yukle.sh` tatbikatı (**RTO ≈ 18 sn**, satırlar birebir) · Time Travel doğrulama · `docs/Kesinti-Runbook.md` · **`MAINTENANCE=1` bakım modu** (API 503 + Mini App bakım ekranı, kuyruk korunur) · izleme **5 dk** + **yedek tazeliği** uyarısı.
- [x] **v214 — toplu “ödendi” işaretleme**: `odemeler.ts → topluOdeme()` · `POST /api/restoran/odeme` (kurye/aralık/seçim/all, owner izolasyonu) · `POST /api/yonetim/odeme` (global) · restoran kurye dökümünde ve yönetici Ödemeler'de tek dokunuş (onaylı) · e2e **TOPLU ÖDEME** 10 test · 299/299.
- [x] **v213 — İptal hakediş kuralları metni**: **Sistem → Kurallar → İptal durumları** alanına paket iptali + 10 dk kuralları (alınmadı 0 · <10 dk 0 · 10+ dk taban · kapıda iptal tam) · `RULE_DEFAULTS` + canlı `settings` migrate · altında “hesap koddan” notu · e2e 4 metin testi (289/289).
- [x] **v212 — iptal hakedişi ödeme tabanı**: iptal olup hakedişi olan paketler restoran ödeme özetine/dökümüne, kurye kazanç toplamına ve `rapor.ciro_tl`'ye dahil · kurye “ödenmeyen” (tüm restoranlar) ile restoran (kendi paketleri) farkı **not olarak eklendi** · e2e **İPTAL HAKEDİŞİ** senaryosu (6 test) · 285/285.
- [x] **v208-211 — hesap tutarlılığı + rapor filtreleri**: ödeme tipi **“Ödendi” → “Online”** (canlıda 9 kayıt migrate) · **Paket/Km = toplam km / toplam paket** · ödeme kartları **Paket(=teslim) · Ödendi · Ödenmedi · Toplam tutar · Kalan** · **⚙ Filtre** çubuğu + sheet (**Bugün · Bu hafta · Bu ay · Tüm zamanlar · Aralık seç**) · kurye **kart** satırı (x/y ödendi · N ödenmedi · TL) + **kurye ödeme döküm sayfası** (Ödenmeyen/Tümü) · e2e **277/277**.
- [x] **v206-207 — Saha ekranı**: **Anasayfa → Saha** (2 sekme) · **Canlı saha** (kurye on/meşgul/off, havuz, geciken, ödenmeyen, bugünkü paket/teslim/iptal/hakediş; geciken+havuz+kurye listeleri; satıra dokun → sipariş kartı) · **Gün sonu** (manuel: tarih → Özet al; kartlar + kurye bazlı tablo + bölge dağılımı + Telegram'a gönder) · e2e **SAHA** senaryosu (20 test).
- [x] **v205 — yayın prosedürü**: **staging** ortamı (Worker + D1 `kurye-db-staging`, cron kapalı) · `tools/yayin.sh` (5 adım: ön kontrol → kalite kapısı → şema uyarısı → staging smoke → canlı smoke) · `--geri-al` + **rollback provası yapıldı** · `docs/Yayin-Proseduru.md` · `CHANGELOG.md`.
- [x] **v204 test turu (2. blok) — 2 saha hatası bulundu ve düzeltildi:**
  - **Havuz 100+ pakette 500**: `statesFor` tek sorguda 100+ parametre → `D1_ERROR: too many SQL variables`. 90'lık parçalara bölündü. (Yoğun saatte havuz büyüyünce kurye ekranı çöküyordu.)
  - **Toplu kabulde boş dönme**: adaylar kesilmeden önce boşta olanlar süzülmüyordu → ilk N paket başkasındaysa kurye "paket yok" görüyordu. `accept.takePackages` düzeltildi.
  - Yeni test: `tests-e2e/yogun.py` (9 kurye eşzamanlı kabul · çift atama yok · kayıp yok · ücret tarifeye birebir — **14/14**).
- [x] **v204 test turu (1. blok)**: `tests-e2e/cron.py` (cron akışları ilk kez test edildi) · `tools/tutarlilik.py` (6 invaryant, yerel+canlı) · **MUTABAKAT** senaryosu (DB = rapor = ödeme) · e2e 429'da sessiz tekrar.
- [x] **GERÇEK HATA (canlıda bulundu)**: süresi geçen `assign_codes` hiç `expired` olmuyordu → partial UNIQUE index kod havuzunu kirletiyordu (canlıda 4, yerelde 598 bayat kayıt). `assign.expireClaims()` + cron `tick` + `openClaim` başı süpürme → canlı D1 temizlendi.
- [x] **v204 — Cacheleme prosedürü**: `_headers` immutable (app/ui/api/theme/kurallar/styles/admin/vendor) · HTML `no-store` doğrulandı · **sürüm sigortası** `tools/surum-kontrol.py` (sha256 + `?v=` eşleşmesi, `--muhurle`) · `docs/Cacheleme.md` · e2e **CACHE** senaryosu (7 kontrol).
- [x] **v200-203**: Rapor resimdeki tasarıma çevrildi — süre kartları kaldırıldı (3 kart), **bölge yatay çubuk grafik**, Genel'de **Son 30 gün / Tüm zamanlar**, ↻ ikon düğmesi.
- [x] **v199**: Yönetici **Profil → Yöneticiler/Şifre** sekmeleri + yönetici ekleme (ad soyad, telefon, kart listesi); restoran/kurye **☎ Destek** sayfası (kartlar + Ara, senkron).
- [x] **v197**: Bölge silmede **onay penceresi** (Hayır / Evet, sil) — yanlış dokunuş koruması.
- [x] **v196**: Bölgeler ekranına “**Değişiklikler otomatik kaydedilir**” notu; bölge senkronu e2e ile doğrulandı (ekle/sil → restoran+kurye).
- [x] **v195**: Bölgeler → yönetici **Sistem** sekmesi; restoran/kurye Sistem'de **salt okunur Bölgeler** (senkron).
- [x] **v194**: Rapor **Paket / Ödeme** sekmeleri; Ödeme'de paket sayısı, ödendi/ödenmedi, kalan, kurye bazlı gruplama, ödenmeyen listesi; **↻ Raporu güncelle** düğmesi.
- [x] **v190-193**: sipariş kartı ortak `pkHeader` (ÖDEME/BÖLGE + **MESAFE/ÜCRET/KURYE** kutuları; mesafe ✎, kurye ☎ Ara) — restoran ve kurye aynı görünüm.
- [x] **v188-189**: restoran Paketlerim kartı yeni tasarım (bölge+durum / ödeme+tarih+süre, talep no yok) · kartta **Kurye çerçeveli + ☎ Ara** (yalnız restoran).
- [x] **v185-187**: yönetici menüsü **sağdan açılan panel** (FAB sağ altta; panel tam boy, 2×2 aksiyonlar en altta, FAB panel açıkken gizli).
- [x] **v182-184**: yönetici menüsü **sağ alt FAB + yüzen kart** (2 sütun sayfalar + 2×2 aksiyon: Sistem·Profil·Yenile·Çıkış).
- [x] **Kart teması turu (v163-181)**: QR geri sayım 5 sn · kurye header (+) → Paket Ekle (QR/Kod + tuş takımı) · bekleyen kodlar **benzersiz** · km sonrası anlık tutar · **sipariş kartı yeni tema** (başlık + çipler, kenarlıklı alt butonlar) · **restoran konumu** (admin alanı + mavi kutulu 📍 link) · `duzenlenebilir` ReferenceError düzeltmesi. e2e 174/174.
- [x] **v181**: restoran paket kartı açılmıyordu (`duzenlenebilir` tanımsız) → düzeltildi; restoran/yönetici kartı yeni tema (başlık + çipler).
- [x] **v180**: kart alt satırındaki 3 butona (Ara · Aktar · İptal) belirgin kenarlık (`rgba(148,163,184,.45)`).
- [x] **v178-179**: sipariş kartı yeni tema (çerçeveli başlık + ÖDEME/BÖLGE çipleri); "Harita aç" butonu kaldırıldı (yalnız 📍 link).
- [x] **v177**: "Restoran konumu" değeri **mavi kesikli kutu** içinde (tasarım).
- [x] **v176**: Harita aç butonu kaldırıldı (ERR_UNKNOWN_URL_SCHEME); konum **saf https link** olarak kartta. 2. satır 3 sütun: Ara · Aktar · İptal.
- [x] **v174**: Harita aç — `maps.google.com/?q=lat,lng` + app-first (geo:/maps://) → 1,2 sn'de açılmazsa https fallback.
- [x] **v173**: admin restoran ekle/düzenle → **konum alanı** (Maps linki veya lat,lng; `parseKonum`); kurye kartında **📍 Haritada aç** (teslim edilene kadar); koordinat yoksa harita araması. e2e 176/176.
- [x] **v170-172**: "Harita aç" gerçek `<a href target=_blank>` (Telegram'da güvenilir) + mavi buton görünümü (`a.pk-map`, alt çizgi yok, 40 px).
- [x] **v169**: "Harita aç" Telegram içinde https evrensel bağlantı kullanıyor (`geo:`/`maps://` şemaları WebView'de engelleniyordu).
- [x] **v168**: sipariş kartı buton yerleşimi (Km gir ¾ + **Harita aç** ¼ · Konum/Ara yan yana · ⇄ Aktar) ve harita aç → cihazın varsayılan harita uygulaması. e2e 168/168.
- [x] **v167**: km gir/güncelle sonrası tutar **anında** güncelleniyor (sayfa yenilemeye gerek yok). e2e 165/165.
- [x] **v165-166**: header (+) butonu küçültüldü ve gerçek daire yapıldı (min-height 44 tuzağı); zil ile aynı hizada.
- [x] **v164**: kurye header (+) → "Paket Ekle" menüsü (QR Okut / Kod Gir) · tuş takımlı 4 hane girişi · **bekleyen kodlar benzersiz** (partial unique index). e2e 162/162.
- [x] **v163**: QR kabul ekranındaki otomatik kapanma geri sayımı **10 sn → 5 sn**.
- [x] **Rapor turu (v160-162)**: yeni Rapor sayfası (Bugün/Genel, 5 kart, bölge chipleri) · 0 adetli bölge gizli · sessiz yoklama kaldırıldı + **↻ Yenile** · Genel=90 gün, tüm zamanlar ayrı. e2e 156/156.
- [x] **v162**: Rapor kotası — sessiz yoklama kaldırıldı (20 sn'de 0 istek), **↻ Yenile** düğmesi, **Genel = son 90 gün** + “Tüm zamanlar” ayrı. e2e 156/156.
- [x] **v161**: Rapor bölge kartlarında **0 adetli bölgeler gösterilmiyor** (boşsa “Bu dönemde paket yok”). e2e 152/152.
- [x] **v160**: restoran Rapor sayfası yenilendi (Bugün/Genel · 5 kart · bölge istatistikleri); `GET /api/restoran/rapor`. e2e 151/151.
- [x] **QR/PIN ile atama (v147-159)**: "QR ile Ekle" sekmesi · kurye QR/kod ile atomik alma · kabulde yeşil mesaj + 10 sn geri sayım · iptal bildirimi + hakediş kuralı · SVG QR ikonu. e2e 140/140.
- [x] **v159**: restoran QR ekranı kurye kabulünü görüyor (yeşil mesaj + 10 sn geri sayım + Tamam/Kapat) · paket açık listeye düşüyor. e2e 140/140.
- [x] **v157**: iptalde kuryeye sabit bildirim (sipariş kartı + süre + hakediş, TAMAM'a kadar) · hakediş kuralı tek yerde (alınmadı 0 · 0–10 dk 0 · 10+ taban · kurye iptali tam) · restoran iptal ekranında hakediş önizlemesi · header QR ikonu SVG. e2e 133/133.
- [x] **v156**: restoran Paketlerim'de atama hareket kartları kaldırıldı (liste temiz); API `atamalar` yalnız açık claim'ler.
- [x] **v155**: "QR ile Ekle" sekmesi (Bölge+Ödeme+Not → QR Oluştur); satır QR anahtarı kaldırıldı, akış tek yerden. e2e 118/118.
- [x] **v154**: iptal QR'lar listeden çıktı · header 📷 QR okut (Telegram native) · açık uygulamada yeni start_param yakalama. e2e 116/116.
- [x] **QR/PIN self-claim (v153)**: kurye seçimi kalktı; restoran satırda anahtar → QR+4 hane; kurye QR okutur veya "Kod ile paket al" der, paket atomik olarak ona geçer; restoran ekranında görünür onay/iptal kartları. e2e 113/113.
- [x] **QR onay (v150)**: restoran QR gösterir, kurye okutup onaylar (startapp token) + 4 haneli PIN yedeği; tek kullanım, 15 dk, başka kurye 403. e2e 120/120.
- [x] **Şema kuralı**: yeni tablo → `schema.sql` + `npm run db:remote` (canlıda `notifications/notif_targets/notif_read` de eklendi).
- [x] **v148**: Sipariş Ekle Bölge/Ödeme/Kurye seçimleri native `<select>` yerine dokunmatik seçim penceresi (Telegram WebView'de liste açılmama sorunu).
- [x] **Atama kodu (v147)**: kurye ataması 4 haneli kod onaylı; kod kuryeye Telegram+zil ile gider, restoran girer; 3 hatalı deneme → kurye 30 dk atama kilidi (normal sipariş serbest). e2e 97/97.
- [x] **Hamburger menü (v144-146)**: profil kartı + DURUM + 2×2 ızgara; meşgul sebepleri Meşgul ile Offline arasında, seçince kapanır (Mola/Arıza/Kaza/**Diğer**); meşgul artık “Offline” görünmüyor.
- [x] **Header (v143)**: sağ üstteki 📦/●/🔔 üst üste binmesi giderildi (absolute kaldırıldı), rozet/segment tek satır.
- [x] **Kritik v141**: yoklama `POST /api/durum` → `GET /api/durum` (`durumOzet`); kurye “Bağlanıyor…” takılması + sessiz çevrimdışı olma giderildi; e2e’ye 4 regresyon testi.
- [x] **Restoran UX (v140)**: Yemek Çeki ödeme tipi · “Kurye Ekle” sekmesi → satır popup'ı (Bölge/Ödeme/Kurye/Not) · Paketlerim Tümü/Açık/Kapalı + yeşil sabit süre.
- [x] **Faz A (performans)**: D1 retry+backoff, istemci 15 sn±jitter + 5xx tekrarı, overload alarmı (`23b47dc4`, v135). 30 paralel → 0 hata.
- [x] **Faz B (v136)**: idempotency + istemci eylem kuyruğu + batch kabul + hız sınırı — test edildi.
- [x] **Faz C (v137)**: tek uç `/api/durum?v=` + `unchanged` yanıtı + `package_events` denetim izi.
- [x] **Faz D (v138)**: `notify_outbox` + cron tekrar (üstel geri çekilme) + `dead` + yönetici uyarısı/elle tekrar.
- [x] **Faz E**: `tools/yuk-testi.py` + 30/60/100 paralel ölçüm + kaos + `docs/Kapasite-Raporu.md` (≈1.290 kurye hatasız).
- [x] **Performans serisi tamam (A–E)** — bkz. `docs/Optimizasyon-ve-Kuyruk-Plani.md`.
- [x] Yönetici menüsünde **Ayarlar → Sistem**; sekmeler tek satır (4); kurye paket limiti Kurallar'da ve **anlık kaydediyor** (`e7c499e`, v134).
- [x] Kurallar senkronu: yönetici paneli boş görünme hatası düzeltildi (`d.settings || d`), varsayılanlar D1'e seed edildi; panelden düzenleme kurye+restoran Sistem ekranına anında yansıyor (`7d0aa3de`, v131).
- [x] Sistem verileri dinamik: yönetici Ayarlar 4 sekme (fiyatlandırma/kurallar/tanılama/logs), kurallar+h saatler düzenlenebilir, `app_logs` tablosu ve log listesi; kurye/restoran Sistem'de yalnız fiyat+kurallar (`d478d7c4`, v130).
- [x] Sipariş kartı tam sayfa + “SİPARİŞ KARTI” başlığı + tek satır butonlar (kurye/restoran/yönetici) — v127-129.
- [x] Km düzenleme: teslim edilene kadar serbest (ücret yeniden hesaplanır), teslim sonrası kilitli; kartta "Km düzenle (x km)". E2E **80/80**.
- [x] Kurye sipariş kartı v2: ✕ kaldırıldı, Restoran notu satırı + kart içi Kurye notu (otomatik kayıt), buton düzeni ve **Çıkış** (`cd0e7ce5`, v120).
- [x] Kurye durum seçici drawer’ın en altına taşındı (3’lü, tek satır; meşgulde sebep penceresi); Profil sadeleşti (`50aef4e9`, v111).
- [x] Kurye satırlarında “Paket N” kaldırıldı; geçen süre **istemci tarafında** (0 istek) gösteriliyor (`f0cc124`, v107). Kota etkisi yok — asıl yük 5 sn'lik yoklama.
- [x] Kurye notu karttan da eklenebiliyor (`POST /api/paket/{id}/not`) (`5a649cd6`, v109).
- [x] Kurye Geçmiş iki sekmeye ayrıldı: **Siparişler** + **Kazanç**; Kazanç menüden kaldırılıp buraya taşındı (`fa599ee8`, v97).
- [x] Km girişinde **Kurye notu** alanı; not tüm kartlarda (kurye/restoran/yönetici/geçmiş) amber kutuda (`290ec9d0`, v96). E2E **75/75**.
- [x] Filtre panelleri: temizle küçük ikon (🧹) + küçük kırmızı ✕; kurye Geçmiş hızlı filtre butonları kaldırıldı.
- [x] Filtre standardı: Canlı Saha ve kurye Geçmiş aynı filtre paneline geçti (Zaman/Durum/Ödeme/Grupla); Geçmiş’te Paketler-Ödeme sekmeleri kaldırıldı (`02bdd167`, v91). `/api/yonetim/siparisler` artık `from/to` kabul ediyor.
- [x] Operasyon kuralları eklendi: Menü → **Kurallar** sayfası (`kurallar.js`), km girişinde 10 km uyarısı, ödeme tipi “Cihaz hatası (ödemesiz)”, 2 yeni iptal gerekçesi (`5525ee3c`, v86).
- [x] Restoran → kuryeye doğrudan gönderim: Sipariş Ekle içinde **Kurye Ekle** sekmesi (Bölge/Ödeme/Kurye/Not → Kuryeye Gönder); paket havuza düşmeden kuryeye "Kabul edildi" işlenir (`1c9c3503`, v85). E2E **73/73**.
- [x] Yönetici paneli yeniden düzenlendi: 2 sütun menü, **Ayarlar** sekme sayfası, **Profil** (ad/telefon/PIN), Canlı Saha (4 KPI + bugünün siparişleri + Filtreler/✕ Temizle + Durum/Ödeme/Grupla), iç sekmeler kaldırıldı (`210e9bfb`, v84).
- [x] Canlı Saha sipariş satırı detayı + boştaki kuryeye atama; `/api/yonetim/siparisler` ucu.
- [x] Ad alanı denetimi kaldırıldı: yönetici kurye/restoran eklerken ad serbest metin (2–80 karakter). Tek kelime, 3+ isim kabul; boş/aşırı uzun reddedilir. E2E **64/64** (`d2a08efd`).
- [x] Kullanıcı açma yöneticiye taşındı: davet/kayıt akışı kaldırıldı; **＋ Kurye Ekle / ＋ Restoran Ekle** formları (ad, telefon, PIN 1234, restoran için yetkili + enlem/boylam), giriş linki kopyala, yapay ID + `tg_chat_id`, ilk girişte zorunlu PIN değişimi (`f5e4f70e`, v73).
- [x] Atama onayı API'si `/api/atama/{id}/kabul|reddet` — Mini App'te "Kabul Et" gerçekten atıyor (testte bulundu).
- [x] E2E testi: `tests-e2e/akis.py` — 4 test kullanıcısı + 62 doğrulama (kullanıcı ekleme bloğu dahil).
- [x] `28c9837` (tenant fazı) geri alındı → `8c55b6c`; `cf/` = `676f01d` ile birebir. SaaS işi `Kurye-Flow-Mobil`'e taşındı.
- [x] Kurye > Açık Paketler satır düzeni: bölge+restoran üstte kalın, talep no·ödeme·km altta (`eecbb85`, v71).
- [x] PIN girişi (24 saat token, yenilemede sorulmaz, hesaba bağlı), profil PIN düzenleme (göz ikonu), yönetici kurye modu PIN.
- [x] Kurye durumu Online/Meşgul/Offline + sebep; meşgulde paket/bildirim kapalı.
- [x] `panel.packonexpress.com` custom domain (proxy Worker, DNS+route) — TLS sorunu çözüldü; menü URL'si taşındı.
- [x] Ödeme takibi + Ödemeler sayfası; geçmişte Paketler/Ödeme sekmeleri.
- [x] Ödeme takibi: teslimde Evet/Hayır, geçmişte toplu "Ödeme Aldım", kazanç listesi+filtre, restoran ödenmemiş filtresi, yönetici **Ödemeler** (restoran/kurye gruplama).
- [x] Yönetici **Kurye Modu** (aynı hesap) + 🛠 ile panele dönüş.
- [x] Davet sekmeleri Kuryeler/Restoranlar içine taşındı; ☰ başında Anasayfa.
- [x] ☰ başına **Anasayfa**; Özet/Havuz/Son Talepler onun alt sekmeleri.
- [x] Kuryeler kartında **Paketler** düğmesi → aktif paket popup'ı (restoran/bölge/durum/km/ücret).
- [x] Yönetici paneli 3 sekme + ☰; kart/arama/yenile; bölge ▲▼; Raporlar 3 sekme + tarih; Mesaj geçmişi; Geciken→boştaki kuryeye atama.
- [x] Mini App global header (Yenile/Sistem/Bildirim/Profil), geçmiş tarih filtresi, kazanç dönem filtresi + 3 kart.
- [x] Davetle zorunlu kayıt; dolu davetle doğrudan giriş; silinmiş hesap reaktivasyonu; `tgWebAppStartParam` yedeği.
- [x] Mini App yönetici paneli tamam: kartlar+arama, hamburger, bölge ▲▼ sıralama, 3 KPI, Geciken Siparişler + boştaki kuryeye atama, sabit ücret tarifesi, davet paylaş/kopyala.
- [x] `initData` doğrulaması düzeltildi (signature dahil) + 24 saat + otomatik yenileme.
- [x] Ücret modeli sabit aralık ücreti (CF+Python, testler güncel).
- [x] Cloudflare yayını: Worker + D1 + webhook (`df60c6bf…`), kurye kaydı ad/telefon, havuz üç gruplama (bölge/restoran/zaman) + ✅ seçim + ayraç/saat başlıkları, otomatik teklif toplama.
- [x] Kurye havuzu **Bölgeye Göre Grupla** (grup altı Tümünü Al / Paket Seç ✅⬜); yönetici havuzunda satır başına Kurye Ata/İptal + Özet. 14 test.
- [x] Sipariş iptali: neden+onay, 10 dk ücret kuralı (altı taban/üstü tam), 🔴 kart, tüm iptaller yöneticiye, **İptal Siparişler** (Tümü/Bugün). 24 test.
- [x] Aktarım bildirimi 🔔 + sayaç; yönetici aktarılmış paketi atarken kurye onayı; durum tutarlılığı. 12 test.
- [x] Hesap yönetimi: Kuryeler/Restoranlar filtre+arama, aktif/pasif, soft delete, Ara. 17 test.
- [x] Restoran profili (yetkili/telefon/konum), Restoranı Ara/Kuryeyi Ara/Yöneticiyi Ara, tarife editörü, bölge/telefon yönetimi, rol komutları.
- [x] Uçtan uca testler (yönetici/restoran/kurye/roller arası) + 382 test, ZIP doğrulama, sürekli canlı servis.

---

## Yedekleme ve Geri Yükleme

> Kural: yedek **alındı** demek yetmez; **geri yükleme denenmiş** olmalı. Her yeni şema değişikliğinden sonra tatbikat tekrarlanır.
> Kanıtlar: `Test-Raporu.md` · Plan: `docs/VPS-Yedek-Plani.md` · Yedekler: `backups/`, GitHub Actions artifact (90 gün), GitHub Releases (son 30).

### Yapıldı
- [x] **Yerel günlük yedek**: `tools/yedek.sh` + systemd user timer `kurye-yedek.timer` (her gün 03:00, kaçırılırsa telafi). Son 30 dosya, `backups/`.
- [x] **Yedek doğrulama**: dosyada `CREATE TABLE` kontrolü; boş/bozuk yedek hata verir.
- [x] **Yerel geri yükleme testi**: `sqlite3 /tmp/geri-yukleme.db < yedek.sql` → 40 tablo, 9 hesap, 40 paket doğrulandı.
- [x] **CI yedeği**: `yedek.yml` (her gün 03:00 TR) → artifact 90 gün + **GitHub Release** (`yedek-YYYYmmdd-HHMM`), son 30 sürüm. Token: Packonexpress hesabı **D1 Write + Workers Scripts Write**.
- [x] **CI izleme**: `izleme.yml` (10 dk'da bir `/saglik`), düşerse Telegram uyarısı.
- [x] **Hata bildirimi**: yedek işi başarısız olursa Telegram'a uyarı.
- [x] **Yedek yolu dışı**: `backups/` git dışı (`.gitignore`), sadece Release asset olarak uzakta.

### 12.12.2026 kapanışı (v408)
- `docs/Sistem-Ozeti.md` yazıldı: roller · modüller · sayfalar/ekranlar · **para denklemleri** · veri modeli · API · kalite kapısı.
- Canlı **`b1626fe4`** · asset **v408** · **test matrisi tamam** (kayıt 17 · sipariş 28 · hakediş 32 · rapor 25 · akis 603).
- **Beklemede (bilinçli):** mağaza başvuruları · Meta şablon onayı · `PACKON` SMS başlığı.

## 12.12.2026 kapanışı (v401)
- Canlı **`949cf339`** · asset **v401** (32 dosya) · e2e **601/601**.
- Bugün: kurye **Ödeme al** akışı (Rapor|Ödemeler), iptal hakedişi alacağa dahil, kurye geçmiş ekranı yoklama/sekme düzeltmesi, **aktarım iptali + havuza atma kilidi + kurye araması**.

## Açık
- [x] **`tests-e2e/hakedis.py` 32/32 · `siparis.py` 25/25 · `kayit.py` 17/17**
- [x] **v408** Rapor matrisi (`rapor.py` 25/25) + **🔗 Linki kopyala** düğmesi
- [x] **v406** Kredi bakiye bildirimleri: 409’da kapanmayan modal + %80 tüketim bandı (`kredi_ozet`)
- [x] **Kredi rezervasyonu (v401d)**: her gönderimde bakiye kontrolü; açık paket başına taban ücret rezervi; limit 0’da ilk paket de blok
- [x] hakedis özeti (A–G: defter · idempotency · iptal · FIFO · kısmi tahsilat · kart=döküm · aktarım kilidi) + NULL `odeme_bicimi` hatası düzeltildi
- [x] **Hash tabanlı sayfa URL'leri** (v391): `#/raporlar/analiz?durum=teslim&tip=kredi` · geri/ileri · yenilemede aynı ekran · link paylaşımı
- [x] **v392** Kurye/restoran panellerinde hash adresi + **geri tuşu katman kapatır** (menü/sheet)
- [x] **APK 3.2.2 (kod 9)**: `native-geri.js` + `@capacitor/app` · CI derleme · `/indir/kurye.apk` yayınlandı
- [x] **v393** Kurye menüsü: profil/geçmiş açılmıyordu (popstate) · `odeme-gecmis` 500 (kolon) · “Hesabımı sil” kaldırıldı
- [ ] **Cihaz testi (kullanıcı)**: menü aç → geri → menü kapanır · kök ekranda geri → çıkış

- **Kural:** her faz sonunda hafıza + **commit + push**. (yapılacak)
- [ ] `tools/geri-yukle.sh`: yedeği **test D1**'e yükleyip tablo/satır sayılarını karşılaştıran otomatik geri yükleme tatbikatı.
- [ ] **Tam tatbikat (test D1)**: Release'teki yedeği test veritabanına yükle → uygulamayı test ortamında ayağa kaldır → giriş + sipariş akışı duman testi.
- [ ] **Yedek tazeliği izleme**: son yedek 36 saatten eskiyse Telegram uyarısı (`backups/` + Release kontrolü).
- [ ] **Şifreleme**: yedek dosyalarını `age`/`gpg` ile şifrele (Release asset erişimi repo iznine bağlı; şifreleme savunma derinliği).
- [ ] **R2 uzak kopya**: `R2_UZAK=1 RCLONE_HEDEF=r2:kurye-yedek` ile ikinci bulut (şu an GitHub Releases kullanılıyor).
- [ ] **VPS soğuk yedek**: Hetzner kurulumu → `Db` SQLite adaptörü → 15 dk senkron timer → DNS geçiş tatbikatı (RTO ≤ 15 dk).
- [ ] **Geri dönüş (VPS→Cloudflare)**: VPS'te biriken kayıtları D1'e taşıyan script + tatbikat.
- [ ] **Aylık yedek raporu**: son 30 günün yedek boyutu/başarı oranı; `yedek.log` özeti.
- [ ] **Yedek saklama politikası**: 30 gün yerel + 90 gün artifact + süresiz Release arşivi kararını yazılı hale getir (KVKK: kişisel veri saklama süresi).

### Yönetim Paneli (web) — P1
- [x] **P1-A tema + kabuk + giriş** (v245): `adm.css` (koyu tema token'ları), `admin.html` kabuk (gruplu sol menü + sticky üst bar + hamburger + scrim), `adm-login.js` (telefon+PIN, yalnız yönetici), üst bar sayaçları, arama süzgeci, mobil çekmece.
- [x] **P1-B tablolar** (v247): Kuryeler/Restoranlar/Ödemeler masaüstünde **tablo** (mobilde kart kalır), sıralama + toplu seçim + satır içi hızlı işlem (☎ / Düzenle / Pasifleştir).
- [x] **P1-C Saha 3 kolon** (v251): Geciken / Havuzda bekleyen / Kurye durumu yan yana (geniş ekran), satıra tıkla → sağ **drawer** sipariş kartı.
- [x] **P1-D Raporlar** (v252): tarih aralığı + bölge grafiği + kurye tablosu + **CSV dışa aktarma**.
- [x] **P1-E klavye kısayolları + panel host yönlendirmesi** (v253): `/`, `g`+harf, `Esc`; `panel.*` → `/admin` 302; `docs/Yonetim-Paneli.md`.
- [x] **Yönetici Mini App salt okunur** (v264): özet ekranı + `Panele git` / `Vardiya sayfası` düğmeleri.
- [ ] **P1-E-2 `panel.` DNS + route**: `AAAA panel 100::` (proxied) + Worker route `panel.packonexpress.com/*` → `kurye-proxy` (yayın adımında).
- [x] **P1-F Sistem/Profil/Bakım düzeni** (v257): tarife 2 kolon, form 34 px, yönetici kartları tema, `.g` butonları, Bilgi satır genişliği.

### Vardiya (yeni — 30.11.2026)
- [x] **V1a şema + domain** : `shift_hours/shift_slots/shift_picks/shift_transfers/shift_pool`; `src/vardiya.ts` (TR zaman, hafta, çalışma saatleri, gece penceresi, hücre üretimi) · `src/vardiyaatama.ts` (slot CRUD, atomik `INSERT…SELECT` seçim, bırak/havuz, gün/hafta kopya, yayın) · `src/vardiyaaktarim.ts` (teklif/karar, durum, hafta devri) · `db.ts` tohumları (`vardiya_aktif=0`).
- [x] **V1b API** (`src/vardiyaapi.ts`: yönetici + kurye uçları, e2e 407/407) ·
- [x] **V6 kısa rezervasyon (hold)** (v263): `shift_holds` + 180 sn TTL, `tut/onayla/hold-birak` uçları, kısmi sonuç, `/vardiya` geri sayımlı onay ekranı, `tests-e2e/vardiya-yaris.py` (13/13).
- [x] **V5 uçtan uca test + doküman** (v262b): e2e 432/432, `docs/Vardiya.md` (kurallar, uçlar, `vardiya_aktif` prosedürü).
- [x] **V4 yumuşak blok + cron** (v262): `vardiyaEngel` (online/paket 409), toparlanma, cron süre dolumu + hafta devri, Mini App bandı/menü.
- [x] **V3 kurye `/vardiya`** (v261): giriş, boş slotlar, slotlarım, aktarımlar (onay ekranı + geri sayım), havuza bırakma.
- [x] **V2 panel Vardiyalar** (v260): `admin-vardiya.js` — hafta gezinme, ızgara, slot ekle/düzenle/sil, çalışma saatleri, gün/hafta kopya, yayın, boş slotlar · **V2 panel Vardiyalar** · **V3 `/vardiya`** · **V4 yumuşak blok + cron** · **V5 e2e + doc**

## 30.11.2026 turu — kapanış

- [x] **Yönetim Paneli P1-A…F**: koyu tema `adm.css`, gruplu kabuk, **telefon/PIN giriş ekranı** (`adm-login.js`), tablolar + toplu Aktif/Pasif + CSV, Saha 3 kolon + sağ drawer, Raporlar (aralık + bölge grafiği + CSV), klavye kısayolları (`/`, `g`+harf, `Esc`), `panel.*` host → `/admin` 302, Sistem/Profil/Bakım düzeni.
- [x] **Vardiya V1–V6**: şema (6 tablo) + domain + 21 uç; panel editörü; `/vardiya` kurye sayfası; yumuşak blok (±30 dk) + cron; uçtan uca test + `docs/Vardiya.md`; **kısa rezervasyon (180 sn hold)** + 20 kurye yarış testi.
- [x] **Yönetici Mini App**: salt okunur özet + “Panele git” / “Vardiya sayfası”.
- [x] **Canlı yayın** (`628e0103` · asset v267): şema canlı+staging, smoke 200.
- [x] **UX düzeltmeleri**: slot ekle seçim vurgusu (amber + ✓), ızgara hücre çerçeveleri, **slot saatleri yalnız tam saat**.

## Yarın — 01.12.2026

- [x] **Vardiya saha testi (canlı, 01.12)**: slot + yayın → Erkan aldı / Soner `dolu`; `vardiya_aktif=1` iken Erkan online **200**, Soner online+paket **409 `vardiya_yok`**; kural kapatıldı, slot silindi, hafta Taslak.
- [x] **Web panel canlı smoke (01.12)**: `panel.packonexpress.com/admin` giriş → Saha + Vardiyalar (17 slot) + mobil 390 px; kurye `/vardiya` yayın kapısı doğrulandı. Derin testler (toplu işlem, CSV, rapor aralıkları) yarın sürüyor.
- [x] `panel.packonexpress.com` DNS + route (01.12) — tamam.
- [x] **Faz 2-A “Gelmedi” işareti** (v268): `shift_picks.gelmedi*`, `POST /yonetim/vardiya/gelmedi` (yalnız başladıktan sonra), panelde kırmızı `1/2 !` + hafta özeti + kurye başına düğme; canlıda.
- [x] **Faz 2-D gelmedi → rapor** (v269): gün sonu `ozet.gelmedi` + kurye satırı, panel kolonu + KPI, Telegram mesajı, kurye “gelmedi” rozeti.
- [x] **Faz 2-B Telegram bildirimleri** (v270): 2 saat önce hatırlatma, boş slot bildirimi, yöneticiye doluluk uyarısı; `shift_notices` tekrar koruması; cron + `POST /yonetim/vardiya/bildirim`.

- [ ] `pin_plain` + test giriş ucunun kaldırılması (en son).

## 01.12.2026 — kapanış
- [x] Canlı saha provası (slot → yayın → seçim → dolu → `vardiya_aktif` aç/kapa).
- [x] `panel.packonexpress.com` DNS + route + proxy `X-Forwarded-Host`.
- [x] **Faz 2-A** gelmedi işareti (v268) · **Faz 2-D** rapora bağlama (v269) · **Faz 2-B** Telegram bildirimleri (v270, canlı).
- [x] **Faz 2-C bekleme listesi** (v271): `shift_waitlist`, dolu saatte 🔔 “yer açılınca haber ver”, cron FIFO dağıtımı (30 dk), “bildir + ilk gelen alır”, panel bekleme listesi.
- [x] **Faz 2 tamam** (A: v268 · D: v269 · B: v270 · C: v271) — hepsi canlı.
- [x] **`/vardiya` dönüş düğmesi** (v273): ← + Telegram geri tuşu → Mini App ana sayfa.

## 02.12.2026 — kapanış
- [x] **Restoran web paneli** (v275): `/restoran` (kurye çağır · QR ile çağır + canlı onay) — canlıda.
- [x] **Uygulama içi onaylar** (v286): panel/restoran/vardiya'da `confirm/alert/prompt` kaldırıldı → `UI.onay` / `RP.onay` / sheet.
- [x] **Tek sayfa Kurye Çağır** (v282): sol form (Havuza At / Kuryeye At QR) + sağ kart ızgarası (canlı izleme, kurye alınca/okutunca kaybolur, iptal, temizle).
- [x] **Kurye Çağır içinde QR/PIN + Sistem tam veri** (v279): QR sekmesi yardımcıları ortak, fiyat tablosu/ödeme tipleri/kurallar `/api/sistem` ile senkron.
- [x] **Mobil parite** (v276): Paketlerim (kart · iptal · iptal bildirimleri) · Rapor (Paket|Ödeme · aralık · kurye dökümü · toplu ödeme) · Sistem/Profil/Destek — 7 menü sayfası.
- [x] Test sağlamlaştırma: TR hafta/gün yardımcıları, gece penceresi slotu, `vardiya_aktif=0` başlangıç güvenliği → e2e **457/457**.

## 03.12.2026 — kapanış
- [x] Restoran paneli **mobil parite** (v276) · **Kurye Çağır içinde QR/PIN + Sistem tam veri** (v279)
- [x] **Tek sayfa Kurye Çağır** (v282–v285): havuza düşen kart anında kalkar, talep no listesi
- [x] **Tarayıcı popup'ı kaldırıldı** (v286): `UI.onay` / `RP.onay` / sheet
- [x] Test sağlamlaştırma: TR hafta/gün, gece penceresi, cron idempotent → e2e **464/464**

## Telegram'dan bağımsızlaştırma (F0–F5)
- [x] **F0 Bildirim katmanı** (v287): `src/bildirim.ts` (`bildir` → push/telegram), `devices` tablosu + `/api/cihaz` uçları; vardiya bildirimleri bu kapıdan.
- [x] **F1 Kurye PWA `/kurye`** (v288): havuz/kabul, KM/teslim, geçmiş+kazanç, vardiyalarım, destek, manifest+SW, cihaz kaydı.
- [x] **F2 Kimlik sertleştirme** (v289–290): refresh 7 gün + rotation/jti iptal + HttpOnly çerez + **erişim 15 dk** + **rotation toleransı 120 sn** + **CSRF Origin** + istemci otomatik yenileme (kalan: initData varsayılan kapalı)
- [x] **F3-web — Web Push** (v291): VAPID + aes128gcm, `Bot.send` push-önce, `/api/yonetim/bildirim-test`, PWA aboneliği (e2e 485/485)
- [x] **Panel URL düzenlemesi eksiksiz** (v298–299): 18 dosya kanonikleştirildi · `canonical` etiketleri + `robots.txt` · proxy senkron & yeniden yayın · bot taşıma scripti · smoke kanonik host
- [x] **Bot menü düğmesi + webhook panel host'a taşındı** (v300): `POST /api/yonetim/bot-host` (Worker kendi `BOT_TOKEN`'ı ile) → menü `panel…/kurye`, webhook `panel…/webhook`
- [x] **Alan adı tutarlılığı** (v298): kanonik host **panel.packonexpress.com** (`/admin`,`/restoran`,`/kurye`,`/indir`), kurye.* sayfaları 301, API/webhook hariç
- [x] **Market dışı Android APK** (v297–298, sürüm **1.1.0** hedefi panel host): Capacitor + imzalı APK, `https://panel.packonexpress.com/indir` → `/indir/kurye.apk`; CI `.github/workflows/android-apk.yml`; `tools/apk-yayinla.sh`
- [x] **iPhone kurulum yolu**: `/indir` sayfasında “Ana Ekrana Ekle” talimatı (dosya kurulumu Apple kısıtı)
- [x] **APK içi bildirim — paket 1** (v303): `@capacitor/local-notifications` + 30 sn yoklama (havuz/atama) · APK **1.2.0** canlıda
- [x] **assetlinks.json** (v304): `/.well-known/assetlinks.json` — TWA/APK doğrulaması (paket + imza)
- [x] **APK içi bildirim — paket 2** (v305): **TWA APK 2.0.0** — Web Push APK içinde (kapalıyken de bildirim), FCM gerekmez · `mobile/twa/` + `android-twa.yml`
- [ ] **F3-native iOS** (Apple Developer 99 USD/yıl + Mac) ⬅ mağaza kararı sonrası — gereksinim/maliyet listesi: `docs/Mobil-Yayin-Gereksinimleri.md`
  - Android: Play 25 USD (tek sefer) + Firebase/FCM (ücretsiz) + keystore + mağaza görselleri + 12 tester/14 gün
  - iOS: Apple Developer 99 USD/yıl + Mac/bulut macOS + APNs .p8 + App Store görselleri + inceleme
  - Ortak: gizlilik politikası (`/gizlilik`), **hesap silme ucu**, destek adresi
- [x] **Mağaza öncesi zorunlular** (v301): `/gizlilik` sayfası + `POST /api/hesap/sil` (PIN onaylı, açık pakette 409) + panel bağlantıları
- [x] **F4 Telegram kapatma bayrağı** (v289): `TELEGRAM_KAPALI=1` → webhook 410, bildirim atlar, initData reddedilir · kalan: kodu silmek + linkler
- [x] **F5** (v289–294): `/admin` + `/restoran` PWA manifest **ve mobil rötuş** (390×844 doğrulandı)

## ⬅ SIRADAKİ — çoklu kullanıcı (saha yük) testi
Ayrıntı: **`docs/Coklu-Kullanici-Testi.md`**

- [ ] Staging hazırlık: şema + **10 restoran + 20 kurye** + 100 paket (`tests-e2e/coklu.py --kur`)
- [ ] **S1** eşzamanlı giriş (30 hesap) — %100 başarı, p95 <400 ms
- [ ] **S2** sipariş trafiği: 10 restoran × 10 paket → 20 kurye kapma yarışı (**çift atama 0**)
- [ ] **S3** vardiya: yönetici slot ekle/kopyala ↔ 20 kurye seçim (**kapasite aşımı 0**)
- [ ] **S4** hold yarışı (20 kurye / kapasite 5 → tam 5 kilit)
- [ ] **S5** yumuşak blok: vardiyasız online/paket **409**, vardiyalı 200, toparlanma
- [ ] **S6** bekleme listesi FIFO + bildirim (cron kapalı → elle tetikleme)
- [ ] **S7** panel eşzamanlı kullanım (Saha/Vardiyalar/tablolar/CSV)
- [ ] Sonuç raporu `docs/Coklu-Kullanici-Sonuc.md` · bulguları düzelt · `./tools/yayin.sh` · hafıza
- [ ] (Sonra) `pin_plain` + test giriş ucu temizliği

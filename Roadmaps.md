# Yol haritası

> **Durum (2026-11-25):** Bu proje **legacy/frozen**. Aktif yol haritası
> `~/Masaüstü/Kurye-Flow-Mobil/Roadmaps.md` (PackOn Express, Faz 2-6).
> Burada yalnız acil düzeltmeler yapılır.
>
> **Durum (29.11 akşam):** Performans (A–E) · arayüz turları · **QR/PIN ile atama** · **Rapor** (filtre sheet + kurye ödeme dökümü + toplu “ödendi”) · **Saha** ekranı · **Destek/Bölgeler** · **sipariş kartı tek tema** · **hesap tutarlılığı** · **iptal hakediş kuralları** · **kesintisiz saha** (Time Travel + GitHub yedeği + geri yükleme **provalı**) · **optimizasyon** · **parite 1-3** (transfer bildirimi, 429 retry_after, tek kart) · **kurye iptali → restoran kartı** · **Sipariş Ekle kompakt** kapandı.
> **Ölçüm:** canlı `cb081f44` / asset **v240** · e2e **362/362** · cron **15/15** · yoğun **15/15** · tutarlılık temiz · staging + rollback + restore **provalı**.
> **Sıradaki adım:** (a) **sahada 2–3 gün gerçek kullanım** (kullanıcı) → geri bildirim; (b) `pin_plain` + test giriş ucunun kaldırılması (**en son aşama** — kullanıcı kararı); (c) PackOn Express Faz 2 (Süper Admin paneli) ayrı depoda.

1. **Tamamlandı — Yerel v2 çekirdek:** kabul/öncelik, aktarım + bildirim + onay, profil/harita/arama, medya yok sayma, durum etiketleri, komut menüleri, bölge/telefon/tarife yönetimi, kendi kendine kayıt, hesap aktif/pasif/sil, iptal akışı, havuz bölge gruplama. Kanıt: `Test-Raporu.md`.
2. **Sürüyor — Canlı pilot (phase-5):** phase-1/2 tamam; phase-3 sipariş→kabul→km→teslim→kilit doğrulandı; phase-5'te yönetici ekranları ve 10 paketlik bölge grubu hazır. Ayrıntı: `Canli-Pilot-Raporu.md`.
3. **Planlanacak — phase-4:** iki kurye + 10 paket/limit 6 ile kurye–kurye aktarım ve 10/6/4 havuz senaryosu.
4. **Sürüyor — Cloudflare (bot + Mini App):** Worker + D1 yayında (`panel.packonexpress.com`), yönetici + kurye + restoran akışları canlı; kalan parite: gönderim kuyruğu/429, transfer bildirimi, restoran tarafı gerçek hesap doğrulaması. Çalıştırma: `cf/README.md`.
5. **Tamamlandı — Performans / kuyruk (Faz A–E):** D1 retry+jitter, idempotency + eylem kuyruğu, tek uç `/api/durum` + delta, `notify_outbox`, `ensureSeeds`/`ensureColumns` optimizasyonu. Ölçüm: p50 1,13 s → 0,14 s; 30/60 eşzamanlı %0 hata, p95 ~170 ms; kapasite ~1.290 kurye. Kanıt: `docs/Kapasite-Raporu.md`.
6. **Tamamlandı — QR/PIN ile kurye atama + iptal hakediş:** kurye seçimi kaldırıldı; restoranda **“QR ile Ekle”** (Bölge+Ödeme → QR) · kurye QR okutur / kodu girer → **atomik** sahiplenme · QR ekranında yeşil “kabul etti” + 5 sn geri sayım · iptalde kuryeye **TAMAM'a kadar sabit bildirim** (0–10 dk 0, 10+ taban, kurye iptali tam) · header'da SVG QR ikonu. Kanıt: `Test-Raporu.md` (v147–v163).
7. **Tamamlandı — Arayüz turu:** restoran UX (Yemek Çeki · satır popup'ı · Paketlerim Tümü/Açık/Kapalı), header ikon düzeni, hamburger menü tasarımı, meşgul sebep akışı; kritik yoklama düzeltmesi (v141). Kanıt: `Test-Raporu.md`.
8. **Tamamlandı — Sipariş kartı teması · konum & harita:** kurye/restoran/yönetici kartı tek tema (çerçeveli başlık + **ÖDEME/BÖLGE** çipleri + **MESAFE/ÜCRET/KURYE** kutuları) · restoran konumu mavi kesikli kutu + `📍 Haritada aç` (saf https) · admin konum alanı (`parseKonum`). Harita “aç” butonu kaldırıldı (`ERR_UNKNOWN_URL_SCHEME`). Kanıt: `Test-Raporu.md` (v163–v193).
9. **Tamamlandı — Rapor (v194–v203, v210–v211 ile yenilendi):** üst sekme **Paket | Ödeme** · **⚙ Filtre çubuğu** (seçili aralık + ✕ + ↻) · filtre sheet: **Bugün · Bu hafta · Bu ay · Tüm zamanlar · Aralık seç** (`range=today|week|month|all|custom&from&to`) · **süre kartları yok** (3 kart) · **bölge yatay çubuk grafiği** (1. sıra yeşil, 0 adet boş çubuk) · Ödeme: **Paket(=teslim) · Ödendi · Ödenmedi · Toplam · Kalan** + kurye kartları → **kurye ödeme dökümü** (Ödenmeyen/Tümü). Otomatik yenileme yok. Kanıt: `Test-Raporu.md`.
10. **Tamamlandı — Bölgeler → Sistem · Destek:** yönetici **Sistem → Bölgeler** (ekle/sil/sırala otomatik kayıt + **silme onayı**), restoran/kurye **Sistem → Bölgeler** salt okunur senkron · yönetici **Profil → Yöneticiler/Şifre** (yönetici ekle: ad soyad + telefon, kart listesi) · restoran/kurye menüsünde **☎ Destek** sayfası (yönetici kartları + **Ara**). Kanıt: `Test-Raporu.md` (v195–v199).
11. **Yedekleme (kısmen bitti; kalanı → 16. maddede):** yerel (systemd 03:00) + CI artifact (90 gün) + GitHub Release (son 30) **çalışıyor**; ilk geri yükleme testi geçti. Kalan işler (otomatik tatbikat, tazelik uyarısı, şifreleme, VPS soğuk yedek) **16. maddeye taşındı** → tek yerde takip.
12. **Tamamlandı — Kapsamlı test turu · 1. blok (27.11):** cron testleri (`__scheduled`) · tutarlılık denetçisi (6 invaryant, canlı dahil) · gün sonu mutabakat senaryosu · **bulunan gerçek hata**: bayat `assign_codes` kodu işgal ediyordu → cron süpürmesi eklendi. Kanıt: `Test-Raporu.md`.
13. **Tamamlandı — Kapsamlı test turu · 2. blok (27.11):** yoğun saat doğruluk testi (`yogun.py`) · **2 saha hatası** bulundu/düzeltildi: (a) 100+ paketli havuzda `too many SQL variables` 500, (b) toplu kabulde boş dönme. Kanıt: `Test-Raporu.md`.
14. **Tamamlandı — Yayın prosedürü (28.11):** staging Worker+D1 · `tools/yayin.sh` tek komut · `--geri-al` rollback (staging'de prova: `21cffbec…` → `/saglik` 200) · `docs/Yayin-Proseduru.md` · `CHANGELOG.md`. Kanıt: `Test-Raporu.md`.
15. **Tamamlandı — Cacheleme prosedürü (27.11):** sürümlü asset `immutable` (`_headers`), HTML `no-store`, API `no-store`; **sürüm sigortası** (`tools/surum-kontrol.py` — içerik değişti/sürüm artmadı ise deploy blokajı) · `docs/Cacheleme.md`. Kanıt: `Test-Raporu.md` (v204).
16. **Kısmen tamamlandı — Kesintisiz saha (29.11, v215-216):** ✅ `tools/geri-yukle.sh` tatbikatı (**RTO ≈ 18 sn**, satır birebir) · ✅ Time Travel doğrulama (30 gün) · ✅ `docs/Kesinti-Runbook.md` · ✅ **`MAINTENANCE=1` bakım modu** (API 503 + Mini App ekranı, kuyruk korunur) · ✅ izleme **5 dk** + **yedek tazeliği** uyarısı.
   **Yedek (29.11, tamamlandı):** ~~VPS~~ ve ~~şifreleme~~ iptal → **`packonexpress/Telegram-App--kurye-yedek`** (ayrı private hesap, günde **3** otomatik, son 30 dosya). `docs/Yedek-ve-Geri-Yukleme.md` · Actions yeşil.
   **Panel tarafı (v218-219):** **Bakım/Yedek** sayfası — bakım modu aç/kapa + **Bilgi** sekmesi · ayrıca hamburger menüde **Bilgi** (sistem haritası: alan adı/D1/Worker/depolar/secret adları/bağımlılıklar/geri dönüş yolları).
   **Geri yükleme (v220):** panelden **son 6 yedek → seç → onay (`GERI-YUKLE`) → Actions** (güvenlik yedeği → bakım modu → DROP/import → smoke → Telegram). Liste/409/403 canlıda doğrulandı.
   **Gerçek prova (29.11):** panelden geri yükleme → Actions `46255203179` **success** · `/saglik` normal · tutarlılık TEMİZ.
   **Zamana dönüş (v225-226):** panelde **⚡ Cloudflare** bloğu (1/3/5/10/15/30 dk + belirli an) → `zaman-yolculugu.yml` → **gerçek prova `46259889928` success**. Saklama **5** (3–30, panelden). Yedek/geri yükleme **kapandı**.
   <details><summary>özgün plan</summary>
   - **RPO ≈ 0:** D1 **Time Travel** doğrula (Paid planda ~30 gün, saniye hassasiyeti) · günlük export + Time Travel iki katman.
   - **RTO ≤ 15 dk:** `tools/geri-yukle.sh` ile **restore tatbikatı** (ayrı test D1'e) · süre ölçülür, runbook'a yazılır.
   - **Bakım/kesinti modu:** `MAINTENANCE=1` → API'ler 503 + Mini App'te "kısa bakım" ekranı · istemci eylem kuyruğu korunur, iş kaybı yok.
   - **İstemci dayanıklılığı:** başarısız eylem kaybolmaz; ekranda "gönderilemedi (N)" görünür + elle tekrar.
   - **`docs/Kesinti-Runbook.md`:** belirti → ilk 5 dk → karar ağacı (rollback / restore / bakım modu) → kullanıcıya mesaj şablonu.
   - **Yedek katmanı (11. maddeden devralındı):** yerel systemd + CI artifact + Release **var**; eklenecek: tazelik uyarısı (yedek yaşı > 26 saat → Telegram), `age`/`gpg` şifreleme, **VPS soğuk yedek**.
   - **Alarm:** izleme 10 dk → kritik anda 1 dk (Telegram) · heartbeat + hata bütçesi.
   - **Karar (v1):** ikinci Worker ile yazma failover'ı **yapılmaz** (veri bölünmesi riski); hedef hızlı geri dönüş + kesintisiz istemci.</details>

17. **Tamamlandı — Optimizasyonlar (29.11, v217):** ✅ indeks denetimi + `packages_odeme`/`package_events_at` · ✅ cron **budama** (90 gün olay/log · 2 gün idempotency · 30 gün dead kuyruk) · ✅ `GET /api/yonetim/kota` + `tools/kota-raporu.py` · ✅ **adaptif yoklama** (10/30 sn) · ⏭ **minify ertelendi** (ölçüm: 153→109 KB; immutable cache'te kazanç küçük, hata ayıklama değerli).
   <details><summary>özgün plan</summary>
   - **İndeks denetimi:** `batches(owner, created_at)` · `packages(batch)` · `packages(courier, delivered_at)` + `EXPLAIN QUERY PLAN` ile doğrulama (günlük 700–1000 paket, yıllık ~300 bin satır).
   - **Adaptif yoklama:** paket varken 10 sn · boşta 30 sn · sekme gizli → dur (şu an sabit 15 sn).
   - **Kota görünümü:** `tools/kota-raporu.py` — haftalık istek/CPU/rows_read özeti.
   - **Budama:** `package_events` ve `app_logs` için 90 gün saklama + cron temizliği.
   - **Kod boyutu:** `app.js` 145 KB → minify değerlendirmesi (build adımı) — önce kazanç ölçülür.
   - **Cron bütçesi:** her dakika `tick` → erken çıkış (aktif teklif/kuyruk yoksa tek hafif sorgu) doğrulanır.</details>

18. **Tamamlandı — Saha kontrol (28.11, v207):** **Anasayfa → Saha** · iki sekme: **Canlı saha** (kurye on/meşgul/off · havuzda bekleyen · geciken · ödenmeyen + günün paket/teslim/iptal/hakediş · geciken/havuz/kurye listeleri · satır → sipariş kartı) ve **Gün sonu** (manuel: tarih → **Özet al** · kartlar · kurye bazlı tablo · bölge dağılımı · **Telegram'a gönder**). Geciken paket **Telegram bildirimi bilinçli olarak yapılmadı** (yönetici sahada kendisi takip ediyor). Kanıt: `Test-Raporu.md` (e2e SAHA 20 test).
   <details><summary>eski plan notu</summary>
   - **Geciken paket uyarısı:** havuzda >10 dk / kuryede >30 dk → Telegram'a tek satır (sahadayken telefon).
   - **Gün sonu özeti (23:00):** günlük paket, km, kurye bazlı hakediş, **ödenmeyen** tutar.
   - **Tek ekran "Saha":** online/meşgul/offline kurye sayısı · havuzda bekleyen · geciken paket · açık ödeme.
   - Ön koşul: 16–17 tamamlandıktan sonra (bildirim altyapısı + ölçüm hazır).</details>

19. **Tamamlandı — Hesap tutarlılığı + rapor filtreleri (28.11, v208–v211):**
   - Ödeme tipi **“Ödendi” → “Online”** (canlıda 9 kayıt migrate).
   - **Paket/Km = toplam km / toplam paket** (eskiden yalnız km girilmiş paketlere bölüyordu).
   - Ödeme kartları tutarlı: **Paket(=teslim) · Ödendi · Ödenmedi** + **Toplam tutar · Kalan**.
   - **Filtre çubuğu + sheet**: Bugün · Bu hafta · Bu ay · Tüm zamanlar · Aralık seç (`range=week|month|custom`).
   - **Kurye ödeme dökümü**: satıra dokun → kartlar + **Ödenmeyen/Tümü** + paket listesi (`/restoran/odemeler/kurye`).
   - **İptal hakedişi ödeme tabanına girdi (v212)**: iptal + hakediş paketleri restoran ödemesinde, kurye kazanç toplamında ve `rapor.ciro_tl`'de sayılır.
   - **İptal hakediş kuralları metni (v213)**: Sistem → Kurallar → “İptal durumları” alanına 10 dk kuralı eklendi (alınmadı 0 · <10 dk 0 · 10+ dk taban · kapıda iptal tam).
   - Kanıt: `Test-Raporu.md` (e2e **289/289**).

20. **Tamamlandı — Cloudflare parite (29.11, v227–v229):** ✅ **transfer bildirimi** (HTML detay + kabulde gönderene haber + cron süre dolumu) · ✅ **429 `retry_after`** · ✅ **tek kart görünümü** (ortak `pkFields`, üç rolde aynı alan seti). Kanıt: `Test-Raporu.md`.
21. **Planlanacak — Cloudflare tam parite (kalan):** gönderim kuyruğu/429, tek kart görünümü, transfer bildirimi düzeltmesi; medya ve kuyruk sözleşmesi korunarak taşıma.
21. **Sürüyor — Yönetim Paneli (web) P1:** P1-A **tamam** (v245): koyu tema `adm.css` + gruplu sol menü kabuğu + **telefon/PIN giriş ekranı** (`adm-login.js`) + üst bar sayaçları; mevcut ekranlar temaya geçti. **P1-B tamam** (v247): Kuryeler/Restoranlar masaüstünde sıralanabilir **tablo** (mobilde kart), toplu Aktif/Pasif, **CSV** (kuryeler/restoranlar/ödemeler), Ödemeler tema tablosu. **P1-C tamam** (v251): Saha geniş ekranda **3 kolon** (Geciken · Havuz · Kurye), satıra tıkla **sağ drawer** sipariş kartı, yeni uç `GET /yonetim/siparis?id=` (eski “yalnız bugün” arama bug'ı düzeldi). **P1-D tamam** (v252): aralık seçici (Bugün/Hafta/Ay/Tümü/Aralık), `range` destekli rapor ucu (+özet/bölge/km), bölge grafiği, kurye/restoran tabloları, CSV. **P1-E tamam** (v253): `/` + `g`+harf kısayolları, `panel.*` host → `/admin` 302, `docs/Yonetim-Paneli.md`. Kalan: DNS/route aktivasyonu (yayın adımı). **P1-F tamam** (v257): Sistem/Profil/Bakım-Yedek/Bilgi masaüstü düzeni + tema. **P1 (panel) tamamlandı** → sırada canlı yayın (staging + smoke), sonra **Vardiya** (askıdan). Tema kaynağı: `files/Saha-Paneli-Tema-Ozellikleri.md`.
22. **Askıda — Vardiya planlama:** kararlar net (yumuşak blok ±30 dk, vardiyasız kurye giriş yapar ama online olamaz, FIFO, aktarım: 1 saat öncesine kadar · süresiz hak · zincir serbest · onay **15 dk** · log). Önce Yönetim Paneli bitirilecek; sonra `shift_slots/shift_picks/shift_transfers` + `/vardiya` sayfası + Mini App "Vardiyalarım".
23. **Sürüyor — Vardiya (demo modeli onaylı):** V1a **tamam** (şema + domain). Kararlar: slot = **1 saatlik hücre**, seçim **Cmt–Paz gelecek hafta + bu hafta açık**, havuz = **boşalt + kayıt**, yönetici **panelde**, kurye **`/vardiya`**. V1b **tamam** (API + e2e 404/404). V2 **tamam** (panel editörü v260). V3 **tamam** (kurye `/vardiya`, v261). V4 **tamam** (yumuşak blok + cron, v262) · V5 **tamam** · V6 **tamam** (kısa rezervasyon + 20 kurye yarış testi). **Vardiya bitti** → yönetici Mini App salt okunur **tamam** (v264). **Yayın tamam** (`04df87ee`, asset v264): panel teması + vardiya canlıda; `vardiya_aktif=0`. → V4 yumuşak blok (kural varsayılan kapalı) + cron → V5 e2e.
24. **Tamamlandı — Panel P1 + Vardiya V1–V6 canlıda (30.11):** canlı sürüm `04df87ee` · asset **v264** · `/vardiya` 200 · şema canlı+staging (6 `shift_*` tablo) · `vardiya_aktif=0`. Smoke: `/`, `/admin`, `/vardiya`, `/saglik`, `/vardiya.js`, `/admin-vardiya.js`. Geri alma `./tools/yayin.sh --geri-al 04df87ee`.

## 30.11.2026 — Panel P1 + Vardiya V1–V6 (canlı)

- **Yönetim Paneli (P1) tamam**: tema + kabuk + giriş ekranı, tablolar/toplu işlem/CSV, Saha 3 kolon + sağ drawer, Raporlar (aralık + bölge grafiği + CSV), kısayollar, `panel.*` host yönlendirmesi, Sistem/Profil/Bakım düzeni.
- **Vardiya tamam**: 1 saatlik hücre + kapasite, gün bazlı çalışma saatleri (gece penceresi), yayın kapısı, atomik seçim, **180 sn kısa rezervasyon**, aktarım (60 dk / 15 dk), havuz, yumuşak blok (±30 dk), cron (süre dolumu + hafta devri).
- **Yayın**: `628e0103` · asset **v267** · smoke 200 · şema canlı+staging (6 `shift_*` tablo).
- **Sırada**: vardiya saha testleri, web panel testleri, Faz 2 (gelmedi işareti, hatırlatma, bekleme listesi). **`panel.` DNS+route tamam (01.12).**

### 01.12.2026 — Faz 2 dalgası
- Canlı saha provası ✔ · `panel.packonexpress.com` ✔ · **Faz 2-A** (gelmedi) ✔ · **Faz 2-D** (rapor) ✔ · **Faz 2-B** (Telegram bildirimleri) ✔ — asset **v270**, canlı `dccc1568`.
- Sıradaki: **Faz 2-C bekleme listesi** → sonra saha gözlemi ve Faz 3 (PackOn Express).

### 02.12.2026 — Restoran web paneli (tamam)
Restoranlar artık kasalarındaki bilgisayardan **`/restoran`** paneliyle kurye çağırıyor (v275, canlı). Kurye çağır + QR (canlı onay) + paketlerim + rapor + destek.

### 03.12.2026 — Restoran paneli tek sayfa + popup'suz onaylar (tamam)
- **Tek sayfa Kurye Çağır** (v282–v285): sol form (Havuza At / Kuryeye At QR), sağ kart ızgarası; **havuza düşen kart anında kalkar**, talep no **“Son gönderilenler”** listesinde (Havuzda → Kurye aldı); QR kartında kod + geri sayım + iptal; `sessionStorage` kalıcılığı, 4 sn canlı izleme.
- **Kurye Çağır içinde QR/PIN** (v279) · **Sistem sayfası tam veri** (fiyat tablosu, ödeme tipleri, kurallar) · **mobil parite** (Paketlerim kart/iptal/bildirim, Rapor Paket|Ödeme + kurye dökümü + toplu ödeme) (v276).
- **Tarayıcı popup'ı kaldırıldı** (v286): `UI.onay` / `RP.onay` / sheet — yönetici, vardiya, restoran, kurye.
- **Test sağlamlaştırma**: TR hafta/gün yardımcıları, gece/erken saat pencereleri, cron testi idempotent, `vardiya_aktif=0` başlangıç güvenliği → e2e **464/464**.

### 03.12.2026 — sıradaki: çoklu kullanıcı yük testi
**Faz 2 tamamlandı** (gelmedi, rapor, bildirimler, bekleme listesi — canlı v271).
Sıradaki görev: **10 restoran + 20 kurye eşzamanlı saha testi** — plan `docs/Coklu-Kullanici-Testi.md` (S1–S7 senaryoları, kabul kriterleri, staging hazırlığı).

### 03.12.2026 — Telegram bağımlılığından kurtulma başladı
- **F0 (v287)**: bildirim katmanı (`bildir` → push/telegram) + `devices` + `/api/cihaz`.
- **F1 (v288)**: **Kurye PWA `/kurye`** canlı (havuz, kabul, KM/teslim, geçmiş/kazanç, vardiya, destek; manifest + SW).
- **F2 (v289)**: `refresh_tokens` + `/api/refresh` **rotation/jti iptal** + **HttpOnly çerez** + istemci 401-retry (access TTL/CSRF kaldı).
- **F4 bayrak (v289)**: `TELEGRAM_KAPALI=1` → webhook 410, bildirim atlar, initData reddedilir. **F5**: `/admin` + `/restoran` PWA manifest.
- **F3-web (v291)**: gerçek **Web Push** (VAPID ES256 + aes128gcm) — PWA bildirimleri Telegram'sız çalışıyor; `Bot.send` ve `drainOutbox` önce push dener.
- **Yük testi (v292)**: 10 restoran + 20 kurye + 100 paket → **çift atama 0, kapasite 60/60, sipariş hatası 0**; `batches.id` yarışı + talep no sızıntısı + D1 retry düzeltildi (sonuç: `docs/Coklu-Kullanici-Sonuc.md`).
- **Market dışı Android (v297)**: Capacitor APK (imzalı) → `/indir` sayfası + `/indir/kurye.apk`; iPhone’da “Ana Ekrana Ekle”.
- **Alan adı (v298–299)**: tek kanonik host `panel.packonexpress.com`; `kurye.*` sayfaları 301 (API/webhook/asset hariç); canonical etiketleri, robots, proxy senkron, bot scripti.
- **KVKK (v301)**: `/gizlilik` metni + kullanıcı kendi hesabını siler (anonimleştirme, 10 yıl finansal saklama).
- **Bildirim ölçümü (v308)**: cihaz sağlığı, kanal raporu, gecikme ölçüm aracı, ölü abonelik temizliği.
- **F4 hazırlık (v307)**: Telegram opsiyonel kanal — mesaj/linkler panel odaklı, bayrakla kapatma doğrulandı, söküm dokümanı.
- **Güvenlik (v306)**: geçici giriş ucu kapatıldı, `pin_plain` kolonu kaldırıldı, yönetici PIN sıfırlama ucu.
- **TWA (v305)**: **APK 2.0.0 yayında** — Chrome motoru sayesinde APK içinde Web Push (kapalıyken bildirim), FCM/hesap gerekmez.
- **Mağaza planı (ileride)**: Android Play 25 USD + 12 tester/14 gün · iOS Apple 99 USD/yıl + Mac → ayrıntı `docs/Mobil-Yayin-Gereksinimleri.md`.
- Sıradaki: **APK içi bildirim (FCM)** → **F4 kod sökümü** → mağaza kararı.

## 04.12.2026 — iOS ve mağaza planı (karar)

| İş | Karar | Ne zaman |
|---|---|---|
| **iOS kullanıcıları** | Şimdilik **Safari → Paylaş → Ana Ekrana Ekle** (PWA). Web Push iOS 16.4+ ile çalışıyor; kurye/restoran paneli aynı adresler | **Şimdi** (ek ücret yok) |
| **iOS native uygulama** | Apple Developer Program (**99 USD/yıl**) + **APNs Auth Key (.p8)** Firebase'e yüklenir + Capacitor iOS derlemesi | Hesap açıldıktan sonra |
| **Google Play** | **25 USD** tek seferlik; kişisel hesapta **12 tester × 14 gün** kapalı test şartı | **Her şey bitince** (kullanıcı kararı) |
| **App Store** | 99 USD/yıl + Mac/bulut macOS + App Privacy/hesap silme (hazır) | **Her şey bitince** (kullanıcı kararı) |
| **Capacitor oturum kalıcılığı** | Refresh token güvenli depoda (`@capacitor/preferences` + native keystore) → 15 dk sonra tekrar giriş istemez | Sıradaki teknik adım |

## 07.12.2026 — Kimlik doğrulama + WhatsApp fazı (TAMAMLANDI · v342–v350)
- **Tek giriş**: `/giris` (telefon + şifre) · tüm çıkışlar ve oturumsuz panel açılışları `/giris`'e bağlandı (v346, v349).
- **Şifremi unuttum**: WhatsApp’a mevcut şifre; PIN AES-GCM kasada (`pin_enc`), 45 sn limit, 1 dk hatalı giriş kilidi.
- **WhatsApp Cloud API canlı**: Meta app + test numarası + **System User (süresiz) jeton**; `wamid`/hata günlüğü D1'de.
- **Meta mesaj şablonu ONAYI (açık iş)**: `packon_giris_sifresi` · AUTHENTICATION · tr · ID `1278284067855400` · **PENDING**
  - Neden: kullanıcı işletmeye yazmadığı anda mesaj gönderilebilmesi için Meta onaylı şablon şart; onaysızken yalnız 24 saat penceresi açıkken gönderim yapılabiliyor.
  - Onay veren: **Meta** (WhatsApp Business Platform). Süre: genelde 1–15 dk, en fazla 24 saat.
  - Adımlar: (1) Meta onayı → (2) `./tools/wa-sablon-kur.sh` (`WA_SABLON_PIN`) → (3) canlı test → (4) kullanıcıya “merhaba” şartı kalkar.
  - Reddedilirse: `rejected_reason` (ör. `INCORRECT_CATEGORY`) → kategori/metin düzelt → yeniden gönder.
  - İlk deneme `packon_sifre_hatirlatma` (UTILITY) **reddedildi** → kimlik bilgisi gönderimi Meta’da **AUTHENTICATION** sayılıyor.
- **Sonraki**: gerçek numara (işletme doğrulaması + kart) → tüm kullanıcılar; ardından **SMS kanalı**.

## 12.12.2026 — Para/saha düzeltmeleri + TEST MATRİSİ (TAMAMLANDI · v393–v408)
- Para & saha: kurye Ödeme al · iptal hakedişi kovası · geçmiş ekranı · aktarım iptali/kilidi/arama · kredi rezervasyonu · bakiye bildirimleri · paylaşılabilir rapor linki.
- **Otomatik test matrisi tamamlandı:** `kayit.py` 17 · `siparis.py` 28 · `hakedis.py` 32 · `rapor.py` 25 (+ `akis.py` 603, `kredi-coklu.py` 61, `cron.py` 15, `vardiya-yaris.py` 13).
- **Beklemede (kullanıcı kararı):** mağaza başvuruları (Play AAB hazır) · Meta `packon_giris_sifresi` onayı · `PACKON` SMS başlığı.

## 12.12.2026 — Para & saha düzeltmeleri (TAMAMLANDI · v393–v401)
- Kurye **Ödeme al**: Geçmiş → `📊 Rapor | 💸 Ödemeler`; restoran seç → paket seç (tek/çoklu) → “Ödeme aldım”; kredi restoranlar yalnız görüntü (yönetici öder).
- **İptal hakedişi** (≥10 dk, anlık) restoran borcu / kurye alacağı olarak alacağa dahil edildi.
- Kurye geçmiş ekranı: gereksiz 15 sn yoklama kaldırıldı (kota), filtre sekmeleri silmiyor.
- Aktarım: **iptal**, **bekleyen aktarımda havuza atma kilidi**, **5 dk** süre metni, kurye listesinde **arama + 📞**.
- Sıradaki: `tests-e2e/hakedis.py` para matrisi; sonra mağaza/Meta-SMS işleri.

## 10.12.2026 — Gün kapanışı (canlı `3446929c` · asset v392 · e2e 599/599)
Bugün çıkanlar: **Raporlar yenilendi** (Dashboard 3 sütun + Analiz sağ panel filtre · seçili etiketler · arama · 11 kolon · satır→sipariş kartı), **ödeme gerçeği ikiye ayrıldı** (restoran tahsilatı ↔ kurye hakedişi FIFO + önizleme), **sayfa adresleri** (admin `#/raporlar/analiz?...`, kurye `#/havuz`, restoran `#/siparis`) ve **geri tuşu katman kapatıyor** (menü/sheet).
APK **3.2.2 (kod 9)** yayınlandı (geri tuşu). Sıradaki işler: (Capacitor backButton) · Meta şablon onayı · `PACKON` SMS başlığı · mağaza başvuruları.

## 10.12.2026 — Admin Raporlar: Dashboard + Analiz (TAMAMLANDI · v361–v388)
- **Dashboard**: 9 kart + 3 sütun (bölge dağılımı bugün/tüm zamanlar · aktif kuryeler · aktif restoranlar; tek satır kartlar).
- **Analiz**: sağdan açılan **filtre paneli** (Tarih · Ödeme tipi · Ödeme durumu · Ödeme yönü · Kurye hakedişi · Paket durumu · Grupla) + **seçili filtre etiketleri (×)** + analiz arama kutusu + 4 dinamik kart + özet şeridi + 11 kolonlu paket listesi (satıra tıkla → sipariş kartı) + CSV.
- **Ödeme gerçeği ikiye ayrıldı**: `restoran_odendi` (kredi → teslimde tahsil; elden → “aldım”) ve `kurye_odendi` (FIFO, cari defterden türetilir) + kurye ödeme önizlemesi.
- **Tamamlandı (v391):** admin panelinde **hash tabanlı sayfa URL'leri** (`#/raporlar/analiz?durum=teslim`) — geri/ileri, yenileme, link paylaşımı.

## 09.12.2026 — Admin analiz + hesap profili (TAMAMLANDI · v360)
- Kurye/Restoran **analiz sekmeleri** (dönem + tip filtresi, KPI, CSV) · **hesap profili** (not, log, durum).
- Sıradaki: analizlere grafik (günlük trend), restoran ek bilgi alanları, tek kurye detay raporu (paket dökümü).

## 09.12.2026 — SMS kanalı CANLI (Netgsm OTP) · kanal önceliği (TAMAMLANDI · v351)
- **Karar (kullanıcı):** Şu an **birincil = WhatsApp**, **yedek = SMS**. *Firma/başlık başvurusu onaylandıktan sonra* **SMS birincil** olacak (tek kanal doğrulama).
- **Netgsm entegrasyonu canlı:** `SMS_API_KEY` + `SMS_BASLIK=YOZKRAKSOGL` sırları yazıldı; `cf/src/sms.ts` (`POST /sms/v3/send/otp`, Bearer token 55 dk önbellek, ASCII metin, `jobId`).
- **Fallback kanıtı (canlı, gerçek telefon):** WhatsApp geçici kapatıldı (`code=100`) → otomatik **SMS** `jobId=1796772303279298185845310` → **SMS telefona ulaştı** ✔ · ardından WhatsApp geri açıldı (kanal yine `whatsapp`) ✔
- **Kredi sistemi (v352–v357) tamam:** şema + hook + API + arayüz + **admin formunda çalışma tipi** + **satırdan kredi yükleme** + matris testi 61/61 + açılış göçü.
- **Bekleyen:** Netgsm **başlık (originator) başvurusu** → `PACKON` (vergi levhası/ticaret sicil veya marka tescil; 1–3 iş günü). `YOZKRAKSOGL` (otomatik başlık) müşteriye gösterilmek istenmiyor.
- **Başlık onaylanınca yapılacak:** 1) `SMS_BASLIK=PACKON` güncelle → 2) kanal sırasını **SMS → WhatsApp** yap (tek satır) → 3) canlı test → 4) WhatsApp yedek konumuna düşer.
- **Bilinen kısıt:** 0850 numara gönderen olarak **kayıtlı değil** (`REJECTED_HEADER/NOT_REGISTERED`); hesapta kayıtlı tek başlık `YOZKRAKSOGL`. OTP paketi: ASCII, tek mesaj, 1.000 adet.

## 09.12.2026 — Kredi (ön ödemeli) cari sistemi — CANLI (v352)
- **Amaç:** restoran ödeme biçimine göre iki para akışı: **kredi** (restoran→admin→kurye) ve **anlık** (restoran→kurye).
- **Kararlar:** limit aşılınca sipariş bloklanır · borç **teslimde** yazılır · anlık tahsilatta **kurye teyidi** yeterli · geçmiş borçlar **açılış** hareketiyle aktarılır · **admin→kurye ödemesi toplam hakediş bazlı** (paket bazlı değil).
- **Model:** `accounts.odeme_bicimi|kredi_limiti` · `packages.odeme_bicimi` (teslimde snapshot) · `cari_hareket` (taraf: restoran/kurye) · `kurye_odeme` (toplu ödeme).
- **Kritik kural:** admin ödemesi **yalnız sistem (kredi) alacağından** düşer; **restorandan alacak (anlık) etkilenmez**. Tutar ≤ sistem alacağı; fazlası 422.
- **Ekranlar:** kurye **Ödeme ve Geçmiş** (tarih + restoran/cari kaynak filtresi, toplam alacak kartı) · restoran **bakiye/borç + ekstre** · admin **Ödemeler** (kurye alacakları + restoran tahsilatları, hızlı ödeme).
- **Durum:** şema + hook'lar + API + arayüz **canlı (v352)**, e2e 586/586.
- **Açılış göçü tamam (09.12):** 880 TL → 3 restoran (7002:-500 · 7001:-190 · 7017:-190).
- **Canlı smoke:** limit blok 409 · kredi yükleme · kredi teslim → sistem alacağı · admin ödeme → sistem 0 / restoran alacağı **değişmedi** ✔
- **Matris testi (v355):** `tests-e2e/kredi-coklu.py` — 4 restoran (2 kredi + 2 anlık) × 3 kurye, 7 paket + iptal → **61/61 PASS**.
  Test ayrıca **admin iptal 500** hatasını yakaladı (var olmayan `cancelled_by_role` kolonu) → düzeltildi.

## Üretim (gerçek numara) için kalan adımlar — sıra ve sorumluluk
| # | Adım | Kim yapar | Ücret | Süre | Bağımlılık |
| --- | --- | --- | --- | --- | --- |
| 1 | **Meta mesaj şablonu onayı** (`packon_giris_sifresi`) | Meta (biz gönderdik) | 0 | 1–15 dk (en fazla 24 sa) | — |
| 2 | **İşletme doğrulaması** (Business verification) | kullanıcı: belge yükler (vergi levhası/ticaret sicil, adres, telefon) | 0 | 1–5 iş günü | portföy |
| 3 | **Gerçek gönderen numara** (Production setup → Add phone number) | kullanıcı: numara WhatsApp uygulamasından silinmiş olmalı + SMS/arama kodu | 0 | 10 dk | 2 (önerilir) |
| 4 | **Ödeme yöntemi (kart)** | kullanıcı: Meta Business → Faturalama → kart | mesaj başına ~$0,0009 (TR auth/utility) | 5 dk | 2 |
| 5 | Canlı doğrulama: OTP/şifre gönderimi | biz | — | 10 dk | 1+3+4 |
| 6 | (opsiyonel) **SMS kanalı** | biz + Netgsm hesabı | ~0,05 TL/SMS | 1–2 gün | 5 |

> **Kart bilgisi bize verilmez**; yalnız Meta’nın kendi faturalama ekranına girilir. Test numarası aşamasında kart **gerekmez**.

## Sonraki faz — SMS ile doğrulama (planlı)
- **Amaç:** WhatsApp’a erişemeyen kullanıcı için ikinci kanal; aynı `otp_codes` tablosu ve akış kullanılır.
- **Sağlayıcı:** Netgsm / İletimerkezi (TR), `SMS_API_KEY` sırrı `Env` tipinde zaten rezerve.
- **Akış:** `/giris` → “SMS ile kod al” → `/api/sifirla/baslat?kanal=sms` → `sms.ts` (whatsapp.ts ile aynı arayüz).
- **Kural:** kanal seçimi kullanıcıya bırakılır, kod her iki kanalda da 4 hane + 5 dk + 5 deneme.
- **Başlangıç:** WhatsApp canlıda 2 hafta sorunsuz çalıştıktan sonra.

## 07.12.2026 — Mobil UX düzeltmeleri (v334–v335)
- Yönetici mobil header güvenli alan + küçültme · **sağ-alt yuvarlak hamburger** (backdrop-filter tuzağı çözüldü) · menü **2 sütun**.
- **Tek giriş kuralı tamam**: kurye/restoran çıkışı ve oturumsuz açılış → **`/giris`**.
- Menü öğeleri üç panelde **kenarlıklı buton**; aktif öğede yeşil kenar/vurgu.

## 07.12.2026 — Mağaza hazırlığı
- `/destek` sayfası yayında (SSS + iletişim + kurulum) · **Play AAB 3.2.1** CI'da üretildi (3,4 MB).
- Cihazda: tek uygulama (restoran+kurye), km girişi MESAFE kutusundan, QR ekranı + yapıştırma yedeği doğrulandı.
- Kalan: Play Console (25 USD, 12 tester/14 gün) · App Store (99 USD/yıl + APNs).

## 05.12.2026 — Tek uygulama (Model B) kararı
- Tek APK/PWA, **tek giriş** (`/giris`), giriş sonrası **rol bazlı yönlendirme** (`/kurye`, `/restoran`, `/admin`).
- A (3 URL, APK=kurye) ve C (3 APK) elendi. Plan: `docs/Tek-Uygulama-Rol-Yonlendirme.md`.

## 04.12.2026 — Oturum özeti (yayınlanan)
| Sürüm | İş |
|---|---|
| v305 | TWA APK 2.0.0 (Web Push) |
| v308 | Bildirim ölçümü (cihaz sağlığı + `push-olcum.py`) |
| v310–311 | Gerçek cihaz turu: JS hatası düzeltildi, push 3/3, TWA URL çubuğu bulgusu |
| **v312** | **Capacitor APK 3.0.0 + FCM** (tam ekran + arka plan bildirimi) |
| v313 | Restoran saha turu (gerçek hesapla uçtan uca) |
| v314–316 | Kurye UX: not/aktar/iptal, alt bar, havuz gruplama, **kart → sipariş kartı** |
| **v317** | **Sipariş kartı referans tasarım** (ÖDEME/BÖLGE kutuları, zaman satırları, Konum+Ara, tek ekrana sığar) |

**Yarın:** F4 Telegram sökümü → mağaza kararı → iOS (Apple Developer sonrası).

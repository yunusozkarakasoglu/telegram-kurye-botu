# CHANGELOG

Sürüm numarası = `cf/public/index.html` içindeki `app.js?v=N`.
Her yayından sonra tek satır eklenir (bkz. `docs/Yayin-Proseduru.md`).

## v408 — 12.12.2026 (Rapor matrisi + paylaşılabilir link düğmesi)
- **`tests-e2e/rapor.py` → 25/25**:
  · R2 kart/tablo tutarlılığı (hakediş, km, satır sayısı) · R3 **tip** filtresi (kredi+anlık=tümü)
  · R4 **durum** filtresi (teslim/iptal/havuz) · R5 **ödeme yönü** (R→Kurye / R→Sistem / S→Kurye)
  · R6 **ödeme durumu** · R7 dashboard ↔ analiz sayı eşitliği · R8 `rapor.odeme` iki kova
  · R9 **paylaşılabilir link + CSV** (istemci kodu) · R10 defter tutarlılığı (defter hakedişi = paket ücreti)
- **Panelde “🔗 Linki kopyala”**: analiz araç çubuğunda; o anki filtrelerle adresi panoya kopyalar (`navigator.clipboard`, yedek `execCommand`).
- Canlı doğrulama: `#/raporlar/analiz?tip=kredi&hakedis=odenecek` → 3 paket · 12.8 km · 510 TL · 270 TL ödenmeyen; kart = tablo.
- Testler: rapor **25/25** · akis **603/603**. Canlı: `b1626fe4-8e2c-41d2-82d2-d0558042164b` · asset **v408**.

## v407 — 12.12.2026 (Bakiye bandı kapatılabilir)
- **Kırmızı “bakiye bitti” bandı da × ile kapatılabilir** (önceden kapatılamıyordu). Bant, restoran kullanıcısı **kapatana kadar açık kalır**.
- Kapatma **imza** ile hatırlanır: `seviye:bakiye:rezerv:limit`. Aynı durumda tekrar açılmaz; **bakiye/limit değişince** (kredi yüklenince veya harcama artınca) bant yeniden görünür.
- Bakiye normale dönünce (`seviye='yok'`) kayıt temizlenir.
- QA (canlı DOM): 1) gösterildi (× var) → 2) × → kapandı + imza yazıldı → 3) aynı durumda kapalı kaldı → 4) bakiye −480→−600 → **yeniden göründü** ✔
- Testler: akis **602/602**. Canlı: `9d9502f4-586b-4ba6-b4a0-9554b184f695` · asset **v407**.

## v406 — 12.12.2026 (Kredi bakiye bildirimleri)
- **Bakiye yetersiz bildirimi**: paket gönderirken `409 bakiye_yetersiz` gelirse kullanıcı **“Tamam”a basmadan kapanmayan** modal açılır (“Bakiye yetersiz — kredi yükleyin”, bakiye/rezerv/limit bilgisiyle).
- **%80 tüketim bandı**: restoran panelinde başlık altında bant:
  · `⚠️ Bakiyenizin %85’i tükendi · Kalan X (rezerv Y). Kredi yüklemeniz önerilir.` (× ile kapatılabilir)
  · `⛔ Bakiye yetersiz — yeni paket gönderilemez · bakiyenizin %100’i tükendi · Bakiye/rezerv/limit` (kapatılamaz, kırmızı)
- **API**: `/api/restoran/cari` → `kredi_ozet {yuklenen, harcanan, oran, uyari, seviye('yok|uyari|bitti'), rezerv, kullanilabilir}`.
  `seviye` = `bitti` → `siparisIzinli` reddediyorsa; `uyari` → harcanan ≥ %80.
- Testler: sipariş **28/28** (+S7.3 bitti, S7.4 %80 bayrağı) · akis **602/602**. Canlı: `555e5b4c-2ef8-46b7-a887-63e34160bbc7` · asset **v406**.

## v401d — 12.12.2026 (Kredi rezervasyonu: her gönderimde bakiye kontrolü)
- **Kural (kullanıcı kararı):** sistem ödemeli (kredi) restoranda **her** paket gönderiminde kredi kontrolü — “ilk paket geçsin” istisnası **yok**.
- **Uygulama — rezervasyon (hold):**
  `kullanılabilir = bakiye − açık paketlerin rezervi` · `izin = kullanılabilir − (yeni paket sayısı × taban ücret) ≥ limit`
  Açık paketin ücreti henüz yoksa **taban ücret** kadar rezerve edilir; km girilince gerçek ücret rezervi büyütür.
- `/restoran/talep` artık paket sayısını da hesaba katıyor; hata mesajı `Bakiye X · rezerv Y · limit Z` gösteriyor. `/restoran/atama-ac` (QR/PIN) de aynı kontrolü kullanıyor.
- Testler: **sipariş 26/26** (S7.1 sıfır bakiyede **ilk paket blok**, S7.2 rezerv dolunca blok) · kredi matrisi 61/61 (R2 beklentisi yeni kurala uyarlandı) · hakediş 32/32 · kayıt 17/17 · akis 601/601.
- Canlı: `dc60dd2d-76c0-4de6-a561-5e1f49f0abb6` · asset **v401**.

## v401c — 12.12.2026 (Sipariş + Kayıt matris testleri)
- **`tests-e2e/siparis.py` → 25/25**: oluşturma (tekli/çoklu, bölge/ödeme), kabul + **atomik yarış** (2 kurye → tek kazanan), kapasite 409, **km zorunlu**, çift teslim reddi, aktarım (kabul/ret → havuza dönüş), iptal, **kredi limiti bloğu**, restoran izolasyonu.
- **`tests-e2e/kayit.py` → 17/17**: telefon normalizasyonu + mükerrer kayıt 409, PIN biçim kuralları, restoran mod/limit kalıcılığı, kurye girişi/rolü, **pasif hesap 401**, **3 hatalı PIN → 1 dk kilit (429 locked)**, PIN değiştirme, kayıtsız “şifremi unuttum” 404, silinen hesap 401.
- Toplam yeni iddia: **74** (hakediş 32 + sipariş 25 + kayıt 17).
- **Açık karar:** kredi limiti 0 iken *ilk* paket geçiyor (bakiye −fee’ye düşüp sonra bloklanıyor). “Bakiye 0’ın altına inemez” kuralı için **rezervasyon (hold)** gerekiyor — ayrı iş olarak önerildi.
- Testler: hakedis **32/32** · siparis **25/25** · kayit **17/17** · akis **601/601** · kredi **61/61**.

## v401b — 12.12.2026 (Hakediş matrisi testi + gerçek hata: NULL ödeme biçimi)
- **Yeni test: `tests-e2e/hakedis.py` → 32/32 PASS** (A–G blokları: defter kaydı, idempotency, iptal matrisi, kurye/ admin/restoran raporları, FIFO, aktarım kilidi).
- **Bulunan GERÇEK HATA:** formdan oluşturulan paketlerde `packages.odeme_bicimi` **NULL** kalıyordu → `odeme_bicimi='anlik'` filtreleri bu paketleri **atlıyordu** (kurye tahsilat listesi, restoran alacağı, dashboard “elden bekleyen”).
  · **Kaynak düzeltme:** `forms.ts` paket oluştururken restoranın modunu **snapshot** olarak yazıyor.
  · **Savunma:** tüm okuma yolları `coalesce(p.odeme_bicimi, r.odeme_bicimi, 'anlik')` kullanıyor (`cari.ts`, `api.ts` tahsilat/odeme-al/geçmiş, `apiadmin.ts` rapor).
- Testler: hakedis **32/32** · akis **601/601** · kredi **61/61**. Canlı: `99c34bca-a383-4396-a300-df6f46324ea0` · asset **v401**.

## v401 — 12.12.2026 (Aktarım: iptal + havuza atma kilidi + kurye arama)
- **Kilit**: kuryeye aktarım teklifi beklerken paket **doğrudan havuza atılamaz** → `409 aktarim_bekliyor`:
  “Paket kurye aktarım onayı bekliyor. Havuza atmak için aktarım iptal edilmelidir.”
- **Aktarmayı iptal et**: yeni `POST /api/paket/:id/aktar-iptal` (gönderen kurye) — teklif silinir, paket kuryede kalır, karşı tarafa bildirim gider.
- **Havuza atarken onay**: bekleyen aktarım varsa “aktarım iptal edilsin mi?” onayı → `aktar {hedef:'havuz', iptal_et:true}` ile iptal + havuza.
- **Süre metni düzeltildi**: teklif **5 dk** (kod zaten 300 sn; arayüzde “15 dk” yazıyordu).
- **Kurye listesinde arama + arama (telefon)**: `Kuryeye gönder` listesinde “Kurye ara…” kutusu ve her satırda 📞 (`tel:`). `/api/aktarim/kuryeler` artık `phone` döner.
- Testler: akis **601/601** (+2 statik iddia). Canlı: `949cf339-e6d0-4d60-a758-ca49fd93d386` · asset **v401**.

## v400 — 12.12.2026 (Kurye geçmiş ekranı: gereksiz yoklama + sekme kaybı)
- **Sürekli yenilenme durdu**: 15 sn'lik yoklama artık **yalnız Havuz/Paketlerim** ekranlarında; Geçmiş/Kazanç, Vardiya, Destek, Profil ve **Ödemeler** ekranlarında istek yok (sheet açıkken de yok).
  · Ölçüm: Geçmiş ekranında **32 sn → 0** `/api/durum?mine=1` isteği (önce 2).
- **Rapor/Ödemeler sekmeleri korunuyor**: filtre tıklaması artık sekme kabuğunu değil **içerik kapsayıcısını** yeniden çiziyor (`#ky-gec-ic`) → sekmeler kaybolmuyor, seçili filtre de korunuyor (“7 gün” seçili kaldı).
- Testler: akis **599/599**. Canlı: `03bc7ab1-5626-471f-8a7e-426275e47d8f` · asset **v400** (32 dosya).

## v399 — 12.12.2026 (Kurye · Ödeme al akışı + iptal hakedişi düzeltmesi)
- **Geçmiş ve kazanç** artık **iki sekmeli**: `📊 Rapor` · `💸 Ödemeler`.
- **Ödemeler** sekmesi (yeni `kurye-odeme.js`):
  - Üstte **SİSTEMDEN ALACAK (kredi)** — yalnız görüntü, “yönetici öder”.
  - Altta **RESTORANLARDAN ALACAK (elden)** — restoran kartları (ad · tutar · paket sayısı).
  - Restoran açılır → paket listesi (teslim/iptal etiketli) → **tek veya çoklu seçim** → “✔ Ödeme aldım · X TL (N paket)” → onay → `POST /api/kurye/odeme-al`.
  - Kısmi tahsilat destekli (8 paketten 6’sını seçip alabilir), kalan tutar listede kalır.
- Yeni uçlar: `GET /api/kurye/tahsilat` · `POST /api/kurye/odeme-al` (yalnız **anlık** paketler; kredi paketleri sistemde kalır).
- **İptal hakedişi kaynağı netleşti**: anlık restoranda iptal hakedişi **restoranın borcu / kuryenin alacağı**; `kuryeRestoranAlacak` ve dashboard “elden bekleyen” artık **iptal hakedişini de** içeriyor.
- Doğrulama (canlı, mobil 412×900): restoran 190 TL seçildi → “Ödeme aldım” → kalan güncellendi, restoran listeden düştü.
- Testler: akis **599/599**. Canlı: `fe96751f-5d40-4854-bfcd-98b974ddcc10` · asset **v399** (32 dosya).

## v398 — 11.12.2026 (Restoran · Paketlerim: mobil kart + açılır filtre)
- **Mobilde tablo → kart görünümü**: her paket kart olarak (talep no · durum rozeti · bölge · kurye/bekliyor · zaman · geçen süre · ücret); karta dokun → sipariş kartı. Masaüstünde 5 kolonlu tablo korunur (`matchMedia 900px`).
- **Filtre çipleri kaldırıldı**: tek `⚙ Filtre ▾` düğmesi → açılır panelde 7 seçenek (Tümü·Açık·Bekleyen·Yolda·Teslim·Ödenmemiş·Kapalı); seçili filtre düğmede yazar, seçim sonrası panel kapanır.
- Cihazda doğrulandı (Android APK, restoran): kart listesi ve açılır filtre çalışıyor.
- Testler: akis **599/599**. Canlı: `10157702-7422-485d-a184-3e31310a6314` · asset **v398**.

## v396 — 11.12.2026 (mobil kabuk: alt menü görünürlüğü + header taşması)
- **Alt menü kayboldu** (APK, restoran): kural `@media (max-width:900px)` içindeydi; WebView'de eşleşmeyince `display:none` kalıyordu.
  **Çözüm:** `.rs-altnav` artık **varsayılan olarak görünür + fixed**; yalnız `@media (min-width:901px)` (masaüstü) gizliyor. `transform:translateZ(0)` ile kendi katmanı.
- **Header taşması**: ≤520 px'de "Kayıt Türü" pili gizlendi, pill/brand küçültüldü → başlık satırı tek satırda sığıyor.
- **Cihaz doğrulaması (Android APK 3.2.2, 1080×2400)**: giriş sonrası alt menü göründü; içerik kaydırıldıktan sonra **header üstte**, **alt menü altta** sabit kaldı (ekran görüntüleri alındı).
- Testler: akis **599/599**. Canlı: `3631d11a-c807-40ec-a085-0f7026ea43a6` · asset **v396**.

## v395 — 11.12.2026 (Mobil: sabit header + sabit alt menü)
**Sorun (Android APK, restoran girişi):** global header ve alt menü sayfa ile birlikte kayıyordu. Kök neden: `.p-shell{min-height:100vh}` + kaydırmanın **body** üzerinde olması; sticky/fixed katmanlar WebView'de gövde kaydırmasında yer değiştiriyordu.
- **Uygulama kabuğu (≤900 px, `body.admin`)**: `html/body` yüksekliği `100dvh` + `overflow:hidden`; yalnız `.p-content` kaydırır (`overflow-y:auto`); `.p-top` sticky kalır; `.rs-altnav` **fixed**.
- Ölçüm (412×860, uzun içerik): `body.scrollY=0`, `contentScroll=700`, **headTop=0**, **navBottom=863**, `docH=winH` ✔
- Testler: akis **599/599**. Canlı: `fecdd279-12d5-40bc-bad6-c336dd865531` · asset **v395**.

## v393 — 11.12.2026 (Kurye paneli: profil/geçmiş düzeltmeleri)
Cihaz testinde çıkan 3 sorun:
1. **Menü → Profil / Geçmiş açılmıyordu**: menüden sekme değişirken `kapat()` `history.back()` çağırıyor, `popstate` eski hash'i (`#/havuz`) uygulayıp ekranı geri alıyordu. **Düzeltme:** menü geçişinde `kapat(true)` + `history.replaceState('#/<hedef>')` (restoran menüsünde de aynı).
2. **Geçmiş ve kazanç → “sunucu hatası”**: `/api/kurye/odeme-gecmis` sorgusu `packages.restaurant` (var olmayan kolon) seçiyordu → 500. **Düzeltme:** `batches`+`accounts` JOIN ile `r.name AS restaurant`.
3. **“Hesabımı sil” kurye menüsünden kaldırıldı** (kullanıcı kararı: hesabı **yönetici** siler); ölü `hesapSil()` fonksiyonu da temizlendi.
- Doğrulama: menüde 9 öğe (sil yok) · `#/gecmis` → alacak kartı + kazanç · `#/profil` → ad/PIN ekranı · `/api/kurye/alacak` 570 TL (3 paket).
- Testler: akis **599/599**. Canlı: `b472b92a-3d8b-4800-8157-ed170ef34269` · asset **v393**.

## v392b — 10.12.2026 (APK 3.2.2 · kod 9 — sistem geri tuşu)
- **`native-geri.js`** (yeni asset, 4 sayfada): Capacitor `App.addListener('backButton')` → `history.length > 1 ? history.back() : exitApp()`.
- **`@capacitor/app@7.1.2`** eklendi (dinleyici için zorunlu; yoksa `Cap.Plugins.App` tanımsız olur ve APK geri tuşu yine uygulamadan çıkar).
- APK **3.2.2 (kod 9)** CI'da derlendi, imzalandı ve `/indir/kurye.apk` olarak yayınlandı.
- Doğrulama: `surum.json` → 3.2.2 · kod 9 · boyut **3808318** · sha256 `f59f45729a5d821a…`; APK içinde `AppPlugin` mevcut; `/kurye` sayfası `native-geri.js?v=392` yüklüyor.
- Canlı: `e5656806-73c7-4663-a484-856014495358` · asset **v392** (31 dosya).
- **Cihaz testi kullanıcıda**: menü aç → geri → menü kapanmalı; kök ekranda geri → uygulamadan çıkmalı.

## v392 — 10.12.2026 (Kurye + Restoran panellerinde sayfa adresi ve geri tuşu)
- **Kurye**: `#/havuz` · `#/paketlerim` · `#/gecmis` · `#/vardiya` · `#/destek` · `#/profil` — derin bağlantı, yenilemede aynı sekme, geri/ileri.
- **Restoran**: `#/siparis` · `#/paketler` · `#/rapor` · `#/sistem` · `#/profil` · `#/destek`.
- **Geri tuşu artık uygulamadan çıkarmıyor**: menü veya sheet açıkken geri → **katman kapanır**, sonra önceki sekmeye döner (yığın boşalınca uygulamadan çıkar — doğru davranış).
- Uygulama: `acSheet`/`menuAc` açılışta `history.pushState`, `popstate` katmanı kapatır; adres `hashYaz()`/`hashUygula()` ile yönetilir.
- Canlı doğrulama (mobil 412×900): kurye `#/havuz → #/paketlerim`, menü aç → **geri → menü kapandı, sayfa `/kurye`'de kaldı**; restoran `#/siparis → #/paketler`, menü aç → **geri → menü kapandı**.
- Testler: akis **599/599**. Canlı: `3446929c-7c94-4597-ab5f-ca3b70cdbdf5` · asset **v392**.

## v391 — 10.12.2026 (Admin panelde sayfa URL'leri — hash routing)
- Her ekranın **adresi** var: `#/raporlar/analiz?durum=teslim&tip=kredi`, `#/kuryeler/list`, `#/rastoranlar/analiz`…
- **Derin bağlantı**: linki aç → doğru ekran + sekmeler + filtreler yüklenir.
- **Geri/ileri** tuşu çalışır (ekran geri gelir), **yenilemede** aynı ekran kalır, **yer imi** konabilir.
- Rapor filtreleri adrese yazılır → **paylaşılabilir rapor linki** (ekran görüntüsü atmak yerine link).
- Uygulama: `hashYaz()` / `hashUygula()` / `hashchange` · URL adları (`raporlar`↔`rapor`, `vardiyalar`↔`vardiya`) · geçersiz hash → varsayılan (Canlı Saha) · sunucu tarafı **değişmedi**.
- Testler: akis **599/599**. Canlı: `04cc2ca5-771c-4b1b-917d-56494c27d1b8` · asset **v391**.

## v388 — 10.12.2026 (seçili filtre etiketleri + analiz arama kutusu)
- Filtre panelinin **en üstünde seçili filtreler etiket** olarak listelenir; her etiketin sağ üstünde **×** ile tek tek kaldırılır (`Tarih / Tip / Ödeme / Yön / Hakediş / Durum / Grupla / Arama`).
- **Arama kutusu** analiz araç çubuğuna taşındı (Filtre’nin solunda): `paket no · restoran · kurye` üzerinde anlık filtre; Raporlar sayfasında global arama gizlenir, diğer sayfalarda geri gelir.
- Testler: akis **598/598**. Canlı: `442ccec9` sonrası **v388**.

## v387 — 10.12.2026 (Filtreler sağdan açılan panel + ödeme tipi filtresi)
- Filtre alanı sayfadan kaldırıldı; **sağdan açılan panel (drawer)** oldu: `Filtre ▾` → panel, `Kapat / × / karartma` → kapanır.
- Panel grupları: **TARİH · ÖDEME TİPİ · ÖDEME DURUMU · ÖDEME YÖNÜ · KURYE HAKEDİŞİ · PAKET DURUMU · GRUPLA**.
- **Ödeme tipi** filtresi eklendi: `Tümü / Sisteme ödeme (kredi) / Kuryeye ödeme (elden)` → `?tip=kredi|anlik`.
- **Ödeme yönü tam metin**: `Restoran → Kurye`, `Restoran → Sistem`, `Sistem → Kurye` (kısaltma yok).
- Panel `body` düzeyinde tutulur → tablo yenilense de açık kalır (`filtrePanelSenkron`).
- Testler: akis **597/597**. Canlı: `442ccec9-3319-42ec-96b2-f23bdba0981d` · asset **v387**.

## v381 — 10.12.2026 (Ödeme durumu ikiye ayrıldı: restoran ↔ kurye hakedişi)
**Kök neden:** tek `payment_received` bayrağı iki farklı borcu temsil ediyordu. Kredili restoranın paketi teslimde bakiyeden **tahsil ediliyor** ama satır “ödenmedi” görünüyordu.
- **İki ayrı durum (türetilmiş, yeni kolon yok):**
  - `restoran_odendi` → kredi: teslimde **Tahsil edildi** · elden: kurye “aldım” dediyse **Ödendi**
  - `kurye_odendi` → yalnız kredi paketlerinde: cari `odeme` toplamı ile **FIFO** eşleşmesinden türetilir (**Ödendi / Ödenecek**)
- **`cari.ts`**: `kuryeHakedisDurum` · `kuryeHakedisDurumToplu` · `kuryeOdemeOnizleme` (en eski paketten başlayan kapama simülasyonu)
- **API**: `GET /yonetim/kurye-odeme-onizleme?kurye&tutar`; `paket-rapor` satırlarına `restoran_odendi`/`kurye_odendi`; `rapor.odeme` iki kovaya ayrıldı (`kuryeye_odenecek`, `elden_bekleyen`, `sistem_kalan`)
- **Arayüz:** Analiz tablosunda **Restoran ödemesi** ve **Kurye hakedişi** kolonları + **HAKEDİŞ** filtresi (Tümü/Ödendi/Ödenecek); kurye ödeme sheet’inde **“bu ödeme N paketi kapatır · kalan alacak”** önizlemesi
- Testler: akis **595/595**. Canlı: `f049bc61-8e68-4280-9cd3-4fe59d197b88` · asset **v381**.

## v380 — 10.12.2026 (Dashboard kartları tek satır)
- Kurye ve restoran kartları **tek satıra** indirildi: `[avatar] Ad … Bugün N paket [Durum]`.
- Kaldırılanlar: kapasite çubuğu, ikinci satır (“X km · Ort. dk · M açık”), sağdaki ayrı paket kolonu.
- Satır yüksekliği **43 px** (tek satır), ad alanı taşarsa üç nokta ile kısalır.
- Testler: akis **594/594**. Canlı: `6708b0b3-316c-4795-a6b1-b65dda261ea9` · asset **v380**.

## v379 — 10.12.2026 (Analiz: DURUM filtresi + kolonu · Dashboard ek bilgiler)
- **Analiz tablosuna `Durum` kolonu**: Havuzda / Kabul Edildi / Yolda / Teslim Edildi / İptal / Aktarıldı (rozetli).
- **Filtreye `DURUM` grubu** (7 seçenek, 2 sütun genişliğinde sarılı). `?durum=` API parametresi.
- Özet şeridine **durum dökümü** eklendi (`Durum: Teslim Edildi 48 · Havuzda 6 · İptal 22 · Kabul Edildi 2`).
- **Açık paketler artık listede** (havuz/kabul/yolda): dönem filtresi teslim/iptal dışında açık paketleri de kapsar; WHERE parantez hatası düzeltildi (durum filtresi etkisizdi).
- Tarih yoksa **paket oluşturma anı** gösterilir (1970 hatası giderildi).
- **Dashboard**: kurye satırlarında “Bugün: **N** paket · X km · M açık”, restoran satırlarında “Bugün: **N** paket · Ort. dk · M açık”.
- Testler: akis **594/594**. Canlı: `0c0a0e7a-153f-4c8a-8791-e25b23c40a9b` · asset **v379**.

## v377 — 10.12.2026 (Dashboard 3 sütun)
- **Raporlar → Dashboard 3 sütuna** bölündü:
  1. **BÖLGE DAĞILIMI** — `Bugün / Tüm Zamanlar` seçeneği (bar grafik + adet · TL, ilk 10 bölge, toplam satırı)
  2. **KURYEler (Aktif)** — avatar, ad, “X paket · Y km bugün”, durum rozeti (Sahada / Restoranda / Molada / Offline), kapasite doluluk çubuğu
  3. **RESTORANLAR (Aktif)** — ad, “X paket bugün · Ort. N dk · M açık”, **Yoğun/Açık** rozeti, paket sayısı
- API `rapor` yanıtına **`kurye_list`**, **`restoran_list`**, **`kapasite`** eklendi (günlük teslim/km/aktif paket, ortalama teslim süresi).
- Düzeltmeler: eksik `.rap-chips{display:flex}` kuralı geri eklendi (chip’ler dikey yığılıyordu); kart başlığı `flex-wrap` + chip `flex:0 0 auto` → **seçenek tek satır**; listelerde “(ilk N)” notu.
- Testler: akis **593/593**. Canlı: `9c01bcd5-90e0-4ac4-8be0-8d30b2a2b647` · asset **v377**.

## v372 — 10.12.2026 (Raporlar ↔ Ödemeler tutarsızlığı giderildi)
**Gerçek hata:** Analiz/Dashboard, `range` parametresini **Türkçe anahtarla** (`bugun`, `tum`) gönderiyordu; sunucu yalnız `today|week|month|all|custom` tanıyor → **her istek “bugün”e düşüyordu** (v365’te girmiş). Bu yüzden Ödemeler sayfasında 10 kalem görünürken Raporlar **0** gösteriyordu.
- **Düzeltme 1:** `bugun→today`, `hafta→week`, `ay→month`, `tum→all` eşlemesi (frontend).
- **Düzeltme 2:** Dashboard’da **Ödenen/Ödenmeyen kartları artık TÜM ZAMANLAR** (Ödemeler sayfasıyla aynı kaynak) + “10 paket bekliyor” dipnotu; diğer kartlar bugüne ait.
- **Düzeltme 3:** Bugün hareket yoksa “bugün hareket yok · son teslim: 09.12.2026” uyarısı.
- **Düzeltme 4:** Analiz varsayılan aralığı **Tümü** (Ödemeler ile aynı listeyi gösterir).
- API: `rapor` yanıtına `odeme {odenen_tl, odenmeyen_tl, odenmeyen_adet, son_teslim}` eklendi (tüm zamanlar).
- Doğrulama: Ödemeler 10 kalem/1.900 TL ↔ Analiz **1.900 TL ödenmeyen · 10 yapılmadı** ✔ · Dashboard ÖDENEN 76.290 / ÖDENMEYEN 1.900 ✔
- Testler: akis **592/592**. Canlı: `30f5d0ea-2c8d-487c-bac6-7f6fcfd05bf0` · asset **v372**.

## v370 — 10.12.2026 (filtre seçenekleri tek satır)
- Filtre gruplarındaki seçenekler **tek satırda, eşit genişlikte**: `grid-auto-flow: column` → 4 seçenek = 4 eşit hücre, 3 seçenek = 3 eşit hücre (TARİH 4 · ÖDEME 3 · GRUPLA 3 · ÖDEME YÖNÜ 4).
- Chip'ler tam genişlik + ortalı metin, min 34 px yükseklik; tarih kutuları 2 eşit sütun.
- Testler: akis **591/591**. Canlı: `c3c25439-dc61-4c2c-b5fc-590e68073908` · asset **v370**.

## v369 — 10.12.2026 (Analiz: açılır filtre + ödeme yönü)
- **Filtre artık açılır/kapanır:** sekme satırının **sağ kenarında** `Filtre ▾ / Filtre ▴` ve `⇩ CSV indir` düğmeleri; panel açılınca 4 kenarlıklı kutu (TARİH · ÖDEME · GRUPLA · ÖDEME YÖNÜ).
- **ÖDEME YÖNÜ** (eski “Kim kime”): `Tümü` · `R - Kurye` (restoran→kurye elden, ödenmemiş) · `R - Sistem` (restoran→sistem, kredili paketler) · `S - Kurye` (sistem→kurye, kredi hakedişi ödenmemiş). Her chip’te açıklama tooltip’i.
- Seçim yapıldığında panel içinde **Temizle** görünür; filtreler yine **anında** uygulanır (Uygula yok).
- API: `paket-rapor?...&taraf=all|restoran_borc|restoran_sistem|sistem_kurye`.
- Düzeltme: `.rap-ust` flex kuralı geri eklendi (düğmeler sağa yaslanıyor); Dashboard’da filtre/CSV görünmez.
- **CDP test kuralı**: testler kullanıcının tarayıcısında değil, **ayrı Chrome penceresinde** (profil `/tmp/cdp-test-profile`, port 9333, `background:true` → arkada açılır) yapılır.
- Testler: akis **591/591**. Canlı: `95765e9a-6ac1-4da3-8084-2a82e93e459d` · asset **v369**.

## v367 — 10.12.2026 (Analiz tablosu: yeni kolonlar + sipariş kartı)
- Tabloya **9 kolon**: Tarih/**Saat** · **Talep no** · Restoran · Kurye · Km · Hakediş · **Ödeme tipi** (Kuryeye ödeme / Sisteme ödeme) · **Kredi bakiyesi** (yalnız kredili satırlarda; değilse “—”) · Ödeme (Yapıldı/Yapılmadı).
- **Satıra tıklayınca sipariş kartı açılır** (`SK.html` · yönetici görünümü; iptal/not/kuryeye atama aynı kartta).
- CSV çıktısına saat + talep no + ödeme tipi + kredi bakiyesi eklendi.
- API: `paket-rapor` artık `number`, `mod` (kredi/anlik) ve kredi modunda restoran **bakiyesi** döner.
- Testler: akis **591/591** · satır tıklaması ve 9 kolon ekranda doğrulandı. Canlı: `7f9153e6-1610-407e-90fb-0b04ec36e7d3` · asset **v367**.

## v366 — 10.12.2026 (Analiz: "Kim kime" filtresi — borç/alacak raporları)
- Analiz filtre satırına **“Kim kime”** grubu eklendi:
  - **Tümü**
  - **Kuryeye borç** → *restoranın kuryeye elden ödeyeceği* paketler (`odeme_bicimi≠kredi` ve `payment_received≠1`)
  - **Sistemden alacak** → *kuryenin sistemden alacağı* kredi hakedişi paketleri (`cari_hareket` kurye bakiyesi > 0 olan kuryeler)
- Seçim yapılınca özet şeridi başlığı açıklamayı gösterir; **kartlar/tablo/CSV** aynı filtreye göre güncellenir.
- **Gruplama + Kim kime** birlikte: “Restorana göre” → restoran bazında borç listesi; “Kuryeye göre” → kurye bazında alacak listesi.
- API: `GET /api/yonetim/paket-rapor?...&taraf=all|restoran_borc|kurye_alacak`.
- Testler: akis **591/591**. Canlı: `0a875513-bc33-435e-9f6e-8daef48fe8bc` · asset **v366**.

## v365 — 10.12.2026 (Raporlar: Dashboard + Analiz)
- **Raporlar iki sekmeye ayrıldı**: **Dashboard** ve **Analiz**.
- **Dashboard**: filtre yok · “Bugün · Önizleme” · 9 kart (Restoran, Kurye, Paket, Teslim, İptal, Km, Hakediş, Ödenen, Ödenmeyen) + **bölge dağılımı** grafiği.
- **Analiz**: tek satırda **kenarlıklı filtre grupları** (Tarih · Ödeme · Grupla) · **anında filtreleme** (Uygula yok) · seçim varsa **Temizle** görünür ·
  4 dinamik kart (Toplam Paket · Km · Hakediş · Ödenmeyen) · **filtrelenen veriler özeti** · paket tablosu (Tarih, Restoran, Kurye, Km, Hakediş, Ödeme) · CSV.
- Kartlar/özet artık **tablodaki filtrelenmiş satırlardan** hesaplanır (her filtrede güncellenir).
- Gruplama: **Kuryeye göre / Restorana göre** → grup başlığı satırı (adet · km · hakediş · ödenmeyen) + altında paketler.
- Yeni uç: `GET /api/yonetim/paket-rapor?range&from&to&odeme` (satır düzeyi + özet).
- Düzeltme: tarih aralığı seçilince `range=custom` gönderilir (öncesinde from/to yok sayılıyordu).
- Testler: akis **591/591** · kredi **61/61**. Canlı: `c3dcf1f5-b340-454a-bc41-3208952b9766` · asset **v365**.

## v360 — 09.12.2026 (admin: analiz sekmeleri + hesap profili)
### Yeni
- **Kuryeler → 📊 Analiz** sekmesi: dönem filtresi (Bugün/7/30/Tümü + tarih aralığı), KPI (teslim·iptal·km·hakediş·ödenen·bakiye), kurye bazında tablo (ort. teslim süresi, kayıt tarihi), **CSV**.
- **Restoranlar → 📊 Analiz** sekmesi: dönem + **tip filtresi (Kredili / Anlık)**, KPI (paket·hakediş·kredi yükleme·bakiye), restoran bazında tablo (teslim/iptal/hakediş/kuryeye ödenen/kredi/tahsilat/bakiye/kurye borcu), **CSV**.
- **Hesap profili** (her iki listede **Profil** düğmesi): kayıt tarihi, çıkış/kapanış, hesap durumu, **hesabı aç/kapat**, **yönetici notu** (kalıcı), **durum kayıtları (log)**, son 10 paket, cari/alacak özeti, düzenle/kredi kısayolları.
- **`hesap_log`** tablosu: oluşturma, aktif/pasif, güncelleme (ad/tel/mod/limit), not, kredi, ödeme, PIN işlemleri otomatik kaydedilir.
### Teknik
- `cf/src/analiz.ts` (dönemsel agregasyon), `cf/src/hesaplog.ts`; `accounts.admin_not|created_at|pasif_at`; `db.ts NEW_COLUMNS/NEW_TABLES` üzerinden otomatik göç.
- API: `GET /api/yonetim/analiz?taraf=kurye|restoran&hazir|from|to`, `GET /api/yonetim/hesap-detay?id=`, `POST /api/yonetim/hesap-not`.
- Yeni asset: `admin-analiz.js`, `admin-profil.js` (30 dosya mühürlü).
- Tuzak: `not` SQL anahtar kelimesi → kolon adı **`admin_not`** (500 hatası veriyordu).
- Testler: akis **590/590** · kredi **61/61** · cron 15/15 · tutarlılık **TEMİZ**.
- Canlı: `bf534163-9a71-41b7-9a75-a71f70a3c773` · asset **v360**.

## v357 — 09.12.2026 (admin: restoran satırından kredi yükleme)
- **Restoranlar listesine `💰 Kredi Yükle`** düğmesi eklendi (mobil kart + masaüstü satır).
  Açılan panelde: restoran adı, **çalışma tipi**, **mevcut bakiye/limit**, tutar ve açıklama → `POST /api/yonetim/kredi`.
- Aynı ekranda **Düzenle** bağlaması düzeltildi (satır→hesap düzenleme sheet'i doğru verilerle açılıyor).
- `Kredi / Cari` sayfasındaki kredi/tahsilat işlemleri de mevcut bakiyeyi göstererek açılıyor.
- Doğrulama (canlı, 1440×900): **Burger House (fikstür) · Çalışma tipi: Anlık · Mevcut bakiye: −500 TL** paneli açıldı ✔
- e2e **587/587** · canlı asset **v355**.

## v356 — 09.12.2026 (admin: restoran çalışma tipi alanı + test sağlamlaştırma)
- **Eksik giderildi:** Yönetici → Restoranlar → **Restoran Ekle** formunda **“Çalışma tipi”** yoktu.
  Eklendi: `Bakiyeli (ön ödemeli)` / `Anlık ödeme` + **Kredi limiti (TL)** alanı (yalnız bakiyeli seçilince).
  Aynı alanlar **Düzenle** ekranına da eklendi (mevcut mod/limit `/api/yonetim/cari`’den yüklenir).
  > Not: backend (`/api/yonetim/kullanici`, `hesap-guncelle`) bu alanları **zaten** kabul ediyordu; eksik olan **arayüz** alanıydı — matris testleri API üzerinden gerçek D1’e yazdığı için geçiyordu.
- **e2e sağlamlaştırma:** aktarım hedef listesi iddiası (aktif paketi olan kurye listelenmez) deterministik hâle getirildi;
  `vardiya-yaris` slot üretimini SQL ile yapıyor (test öncesi `shift_hours` değişmiş olabiliyor).
- Testler: **akis 587/587** · kredi matrisi **61/61** · cron 15/15 · vardiya-yarış 13/13 · JS 3/3.
- Canlı asset **v354**.

## v355 — 09.12.2026 (kredi matris testi + admin iptal düzeltmesi)
- **Yeni test:** `tests-e2e/kredi-coklu.py` — **4 restoran (2 kredi + 2 anlık) × 3 kurye**, 7 paket + iptal senaryosu.
  Doğrulananlar: kurye **sistem/restoran** alacağı ayrımı, kurye ödeme geçmişi, restoran **bakiye/borç + kurye dökümü**,
  admin **kurye alacakları / restoran tahsilatları**, admin ödemesi (sistem düşer, restoran değişmez), fazla ödeme reddi,
  kredi limit bloğu (409 `bakiye_yetersiz`), anlık “ödendi” işaretleme, **iptal hakedişi** (kredi paket).
  **Sonuç: 61/61 PASS.**
- **🔴 Gerçek hata bulundu ve düzeltildi:** `apiadmin-iptal.ts` var olmayan `cancelled_by_role` kolonuna yazıyordu →
  yönetici sipariş iptali **500** veriyordu. Kolon kaldırıldı; iptal hakedişi artık carilere de yazılıyor.
- Kalite: akis **586/586** · cron **15/15** · vardiya **13/13** · kredi matris **61/61** · tutarlılık (canlı) TEMİZ.
- Canlı sürüm `5f4e5136` · asset **v353**.

## v354 — 09.12.2026 (restoran paneli: kayıt türü rozetleri + Rapor filtresi)
- **Global header (restoran):** `Kayıt Türü: Kredili|Anlık` + `Bakiye: X TL` / `Kuryeye borç: X TL` rozetleri (`/api/restoran/cari`).
  Ayrıca başlık alt satırına özet: `Ödeme: Ön ödemeli (Sistem) · Bakiye: …` / `Ödeme: Günlük (Kurye) · Kuryeye borç: …`.
- **Rapor → Ödeme:** aralık düğmeleri (Bugün/Bu hafta/Bu ay/Tümü/Aralık) kaldırıldı → tek **`⚙︎ Filtre · Bugün ▾`** düğmesi.
  Açılan **satır içi panel**: Grupla (Kuryeye göre switch) · Zaman (Bugün/Bu hafta/Bu ay/Tümü) · **Aralık** (başlangıç–bitiş tarih, takvim) · Temizle/Uygula.
- **Arama:** “Paket no veya bölge ara…” (grupları ve detay satırlarını anında filtreler).
- **Grup başlığı:** kurye adı + paket/toplam/ödenen/kalan rozetleri (API alanları `ad`, `paket` ile eşlendi).
- **Detay tablosu kolonları:** Tarih · Paket No · Kurye Adı · Bölge · Tutar · Durum (Bekliyor/Ödendi/İptal).
- e2e **586/586** · canlı asset **v353**.

## v353 — 09.12.2026 (giriş ekranı ortalama)
- Web giriş ekranı geniş ekranda **sol üstte** kalıyordu: `vardiya.css` gövdeyi `column` flex yapıyor, sayfanın kendi
  `row/justify-center` kuralı eziliyordu.
- Çözüm: gövde `display:block!important`; ortalama **`.g-sayfa`** üzerinde (`margin:0 auto`, `min-height:calc(100dvh…)`,
  `justify-content:center`) → body flex ayarından bağımsız. Mobilde (`≤520px`) üstten hizalama korunuyor.
- Doğrulama (1440×900): kart **orta** — `sol 530 + genişlik 380 → merkez 720 = ekran merkezi` ✔

## v352 — 09.12.2026 (Kredi / ön ödemeli cari sistemi — canlı)
- **Şema:** `accounts.odeme_bicimi|kredi_limiti` · `packages.odeme_bicimi` (teslimde snapshot) · `cari_hareket` (taraf: restoran/kurye, `tekil` UNIQUE) · `kurye_odeme`.
- **Çekirdek:** `cf/src/cari.ts` — `hareketYaz` (idempotent), `bakiye`, `kuryeSistemAlacak`, `kuryeRestoranAlacak`, `siparisIzinli`, `paketCariYaz`, `anlikOdemeYaz`, `kuryeOde` (tutar ≤ sistem alacağı).
- **Hook'lar:** teslim → `ucret` (−) + kredi ise kurye `hakedis` (+) · iptal hakedişi → aynı kural · sipariş ve QR oluşturmada kredi modunda **limit kontrolü** (`409 bakiye_yetersiz`).
- **API:** `POST /yonetim/kredi`, `GET /yonetim/cari`, `GET /yonetim/kurye-alacaklar`, `POST /yonetim/kurye-ode`, `GET /yonetim/restoran-tahsilat`, `GET /kurye/alacak`, `GET /kurye/odeme-gecmis?from&to&durum&kaynak`, `GET /restoran/cari`.
- **Arayüz:** kurye **Teslim ettim** akışı (kredi → tahsilat sorusu YOK · anlık → "aldım/almadım"), kurye **Alacaklarım** kartı + tarih/kaynak/durum filtreleri, restoran **cari kartı + ekstre**, admin **Kredi / Cari** ekranı (kurye alacakları + restoran carileri, Öde / Kredi yükle / Ekstre).
- **Kural:** admin ödemesi **yalnız sistem (kredi) alacağından** düşer; restorandan alacak **etkilenmez**.
- **Göç UYGULANDI (kullanıcı onayı):** 3 restoran · **880 TL** açılış borcu (7002: -500, 7001: -190, 7017: -190) · `acilis:<id>` idempotent.
- **Canlı smoke (gerçek hesaplar):** anlık paket → teslim → restoran borcu 190→380 ✔ · kredi modu `-100` limit → **409 bakiye_yetersiz** ✔ · limit `-300` → sipariş ✔ · **kredi yükle 1000** → bakiye 810 ✔ · kredi paket teslim → kurye **sistem 150** ✔ · admin ödeme 150 → sistem 0, **restoran alacağı 570 → 570 (değişmedi)** ✔
- **Ek düzeltme:** `/api/giris` artık `pin_ok_until` tazeliyor (OTP kaldırıldıktan sonra PIN jetonuyla işlem yapan istemciler için şart).
- `tools/tutarlilik.py` → 6 yeni cari kontrolü; **canlı sonuç TEMİZ**.
- e2e **586/586** · cron 15/15 · vardiya 13/13 · tutarlılık temiz · canlı sürüm `ffb8574e` · asset **v348**.

## v351 — 09.12.2026 (Netgsm OTP SMS entegrasyonu · WhatsApp birincil, SMS yedek)
- **Netgsm canlı**: API anahtarı (`SMS_API_KEY`) + `SMS_BASLIK=YOZKRAKSOGL`; `cf/src/sms.ts`
  (`POST /sms/v3/send/otp`, token 55 dk önbellek, ASCII dönüşümü, `jobId` günlüğü).
- **Kanal sırası:** WhatsApp birincil → başarısızsa **SMS** (`/api/sifirla/durum` → `{kanal:"whatsapp", yedek:"sms"}`).
  Canlı kanıt: izin listesi dışı numara → `131030` → SMS `jobId=1796771801387298185899067` ✔
- **0850 gönderen değil**: `REJECTED_HEADER/NOT_REGISTERED` (hesapta kayıtlı başlık: `YOZKRAKSOGL`).
  `PACKON` başlığı başvurusu bekliyor; onaylanınca **SMS birincil** olacak (Roadmaps).
- **Gerçek telefonla uçtan uca kanıt (09.12, 02:25):** WhatsApp geçici kapatıldı (`WA_PHONE_ID=0`)
  → `WA gönderilemedi: code=100` → **SMS yedek** `jobId=1796772303279298185845310` → kullanıcının telefonuna **SMS geldi** ✔
  → WhatsApp geri açıldı, sonraki istek yine `kanal:"whatsapp"` ✔
- `tools/sms-test.sh` (gönderen listesi + OTP testi) · e2e 576/576 · cron 15/15 · vardiya 13/13.

## v350 — 07.12.2026 (rastgele şifre üretimi sertleştirildi)
- `rastgelePin()`: **red örnekleme** (modulo yanlılığı kaldırıldı) + **zayıf PIN filtresi** (0000, 1111, 1234, 4321, 2580 … üretilmez).
- 200.000 örnek testi: 9.980 farklı PIN, beklenen ~20/sayı, zayıf PIN sızıntısı **0**.
- Netleştirme: **kasa doluysa mevcut şifre gönderilir** (`gecici=0`); yeni şifre yalnız kasa boşken üretilip `pin_hash` + `pin_enc` olarak kaydedilir.
- D1 kanıtı (07.12): `sifirla` kayıtlarında **7/7 `gecici=0`** → tekrar gelen 5536 **aynı kayıtlı şifre**, yeniden üretim yok.

## v349 — 07.12.2026 (yönetici çıkışı da tek giriş ekranına)
- **Kök neden:** `/admin` kendi giriş kartını gösteriyordu (`adm-login.js` → `show()` + `logout(): location.reload()`),
  bu yüzden çıkışta “Şifremi unuttum” olmayan eski ekran geliyordu.
- **Düzeltme:** `AdmLogin.ensure()` ve `show()` artık oturum yoksa **`/giris?next=/admin`**'e yönlendiriyor;
  `logout()` → **`/giris`**. `/admin`'in kendi kartı artık hiç gösterilmiyor (tek giriş kuralı üç panelde tamam).
- Doğrulama: oturumsuz `/admin` → `/giris?next=/admin` (screenshot) · giriş sonrası role göre `/admin`.
- e2e **577/577** · asset **v346**.

## v348 — 07.12.2026 (WhatsApp şablonu oluşturuldu)
- Meta’da **`packon_giris_sifresi`** (AUTHENTICATION · tr · ID `1278284067855400`) oluşturuldu → durum **PENDING**.
  Gövde: `{{1}}` + güvenlik önerisi + **COPY_CODE** düğmesi + 15 dk geçerlilik.
- Öğrenilenler: Utility kategorisi **reddediliyor** (`INCORRECT_CATEGORY`); auth şablonunda `BODY.text` yasak
  (`2388042` “beklenmeyen alan”); doğru yapı `add_security_recommendation` + `FOOTER.code_expiration_minutes` + `OTP/COPY_CODE`.
- Yeni araç: **`tools/wa-sablon-kur.sh`** → durum kontrolü + onaylıysa `WA_SABLON_PIN` sırrını yazar.
- Onaya kadar düz metin (24 saat penceresi) kullanılmaya devam ediyor.

## v347 — 07.12.2026 (kalıcı WhatsApp jetonu)
- **`WA_TOKEN` artık System User jetonu**: `type: SYSTEM_USER`, **`expires_at: 0`** (süresiz),
  izinler `whatsapp_business_messaging + whatsapp_business_management`. 24 saatlik geçici jeton sorunu kapandı.
- Saha hatası ve çözümü: `401 code=190 Authentication Error` → kısa ömürlü jeton. Kullanıcıya dönen mesaj
  artık ayrıştırıldı: “WhatsApp bağlantısının süresi doldu. Yöneticinizden şifre isteyin.” (`code: wa_token`).
- Doğrulandı: doğrudan gönderim `wamid` ✔ · Worker `/api/sifirla/baslat` → `{ok:true,gonderildi:true}` ✔.

## v346 — 07.12.2026 (giriş tek adım · WhatsApp yalnız şifre hatırlatmada)
- **Karar uygulandı:** Giriş **telefon + şifre** (tek adım). WhatsApp doğrulaması **yalnızca “Şifremi unuttum”** akışında.
- Kaldırıldı: `/api/giris/kod`, `/api/sifirla/kod`, `/api/sifirla/kaydet`, giriş ekranındaki kod adımı,
  `cf/src/otp.ts`, `otp_codes` tablosu, `kodGonder`, `OTP_ZORUNLU`. (`/api/sifirla/durum` + `/api/sifirla/baslat` kaldı.)
- Giriş ekranı: “Şifre (4 hane)” + “Şifrenizi bilmiyorsanız **Şifremi unuttum** ile WhatsApp’ınıza gönderin.”
- Canlı doğrulama: `POST /api/giris` → `{ok:true, role:"yonetici"}` (otp adımı yok) · görünen kart yalnız `g-adim1`.
- e2e **577/577** · cron 15/15 · vardiya 13/13 · tutarlılık temiz · asset **v344**.

## v345 — 07.12.2026 (şifre ↔ doğrulama kodu ayrımı · kilit 1 dakika)
- **Canlı uçtan uca doğrulandı (07.12)**: Şifremi unuttum → WhatsApp’a **şifre (5536)** → giriş → WhatsApp’a **giriş kodu (0164)** → giriş başarılı.
- **Karışıklık giderildi**: WhatsApp mesajları artık ayrıştırılmış →
  `PackOn Express ŞİFRENİZ: 5536` · `PackOn Express GİRİŞ KODU: 0164 (şifreniz DEĞİLDİR)`.
- Giriş ekranı: alan adı **“Şifre (4 hane)”** + “doğrulama kodunu buraya değil, sonraki ekrana yazın” ipucu;
  kod ekranı “şifren değil” vurgusu.
- **Hatalı giriş kilidi 5 dk → 1 dk** (3 hatalı denemede). Mesajlar: “3 hatalı şifre. 1 dakika kilitlendi.”
- D1 teşhisi: `sifirla` kayıtları `gecici=0` → şifre hiç değişmemiş; hatalar kodun şifre alanına yazılmasından.

## v344 — 07.12.2026 (WhatsApp teslim doğrulandı + kullanıcı ipucu)
- **Canlı doğrulama:** kullanıcı işletme numarasına WhatsApp’tan “merhaba” yazdıktan sonra aynı gönderim
  anında teslim edildi. Pencere kapalıyken API `wamid` dönüyor ama mesaj **gitmiyor** (kök neden bulundu).
- `/giris` → “Şifremi unuttum” sonrası ekranda ipucu: “Mesaj gelmezse sohbete ‘merhaba’ yazıp tekrar deneyin.”
- Doküman: 24 saat penceresi + `wamid` yanılsaması maddesi eklendi.

## v343 — 07.12.2026 (WhatsApp teslim teşhisi)
- Gönderim sonucu artık `app_logs`'a yazılıyor: **wamid** + Meta hata kodu (`sifirla` ve `giris` kaynakları).
  Canlı örnek: `WA gönderildi wamid=wamid.HBgMOTA1NTEwMDk4NTI5…` · izin listesi dışı: `131030 … tek adımlı girişe düşüldü`.
- Doküman: WhatsApp “İleti istekleri” tuzağı + 24 saat penceresi + 131030 notları.

## v342 — 07.12.2026 (WhatsApp kanalı CANLI · pilot güvenliği)
- **Meta WhatsApp Cloud API bağlandı**: uygulama `PackOn Express` (App ID `1404307179443198`), test numarası
  `+1 555 645 0451`, **Phone number ID `1553809384475477`**, alıcı listesinde **0551 009 85 29**.
  Worker sırları: `WA_TOKEN`, `WA_PHONE_ID`, `WA_DIL=tr`. Düz metin gönderim testi **başarılı** (wamid alındı).
- **Pilot güvenliği**: kod gönderilemezse (alıcı izin listesinde yok) giriş **kilitlenmez** → tek adımlı
  girişe düşer + `app_logs` kaydı. Gerçek numaraya geçişte `OTP_ZORUNLU=1` ile katı mod.
- `/api/sifirla/durum` → `{"aktif":true}`; **Şifremi unuttum** artık gerçekten WhatsApp’a gönderiyor.
- Doğrulama: yönetici girişi → `otp:true` + challenge · kurye (listede yok) → **tek adımlı giriş 200**.
- e2e 580/580 · cron 15/15 · vardiya 13/13 · tutarlılık temiz · asset **v341**.

## v341 — 07.12.2026 (Giriş ekranı tasarımı · “Şifremi unuttum” görünür · numara doğrulamaları)
- **Giriş ekranı** referans tasarıma göre: logo kartı → “Giriş yap” → **Telefon (05XXXXXXXXX)** → **Şifre** → Giriş Yap →
  alt satırda **“Şifremi unuttum”** (artık **her zaman görünür ve tıklanabilir**) + **Destek**.
- **Şifremi unuttum sayfası** aynı sayfada kart olarak açılır: **← Geri**, “Şifremi unuttum”, “Kayıtlı telefon numaranı gir,
  şifreni WhatsApp’a gönderelim.”, Telefon, **Gönder**.
- **Gönderim bildirimi**: sayfanın üstünde yeşil onay bildirimi — “Şifreniz WhatsApp’a gönderildi” + maskeli numara; giriş ekranına döner.
- **Numara doğrulamaları** (hem giriş hem sıfırlama):
  - boş/eksik → “Telefon numarası 05553332211 şeklinde olmalıdır.”
  - harf/işaret → “Sadece rakam girişi olmalıdır.” (giriş otomatik olarak rakama temizlenir)
  - kayıtlı değil → “Sistemde bu şekilde kayıt bulunamadı.” (sunucu da aynı metni döner; **önce hesap aranır**, sonra WhatsApp kontrolü)
- “PIN” ifadeleri kullanıcı arayüzünde **“Şifre”** oldu (teknik adlar değişmedi).
- e2e **580/580** · cron 15/15 · vardiya 13/13 · tutarlılık temiz · asset **v341**.

## v340 — 07.12.2026 (Destek geri butonu · basit PIN hatırlatma akışı)
- **`/destek`**: üste **← Geri** düğmesi + sayfa sonunda “Giriş ekranına dön” (tarayıcı geri geçmişi varsa geri, yoksa `/giris`).
- **PIN’imi unuttum basitleştirildi** (kod + yeni PIN adımları kaldırıldı):
  `telefon gir` → **mevcut PIN WhatsApp’a gönderilir** → “PIN gönderildi” bildirimi → **giriş ekranına dön** → mevcut PIN ile giriş.
  - `accounts.pin_enc` (AES-GCM, anahtar `AUTH_SECRET`’tan türetilir) ile PIN şifreli saklanır; kurtarma buradan okur.
  - PIN kasada yoksa (eski kayıt) yeni PIN üretilir, kaydedilir ve gönderilir (`gecici:true`).
  - Spam koruması: aynı numaraya **45 sn**; yanıt `{ok, gonderildi, gecici, phone}`.
  - `pin_enc` yazımı: PIN oluştur/Değiştir, sıfırlama, yönetici PIN sıfırlama, kullanıcı oluşturma.
  - Opsiyonel şablon: `WA_SABLON_PIN` (`packon_pin_hatirlatma`), yoksa düz metin.
- Destek SSS metni yeni akışa göre güncellendi.
- e2e **577/577** · cron 15/15 · vardiya 13/13 · tutarlılık temiz · asset **v340**.

## v339 — 07.12.2026 (Kurye profili · yeni giriş ekranı · WhatsApp doğrulama altyapısı · vardiya düzeltmesi)
- **Kurye → Menü → 📇 Profil** (yeni `kurye-profil.js`): Ad Soyad · Telefon · PIN satırları, her satır **düzenlenebilir**;
  PIN “Mevcut + Yeni + Tekrar” ile değiştirilir (`PATCH /api/profil`, `POST /api/pin/degistir`).
- **Giriş ekranı yenilendi** (`/giris`): üstte **logo kartı** (PackOn Express), altında giriş formu,
  **“PIN’imi unuttum”** + Destek. Rol etiketleri kaldırıldı → “kurye girişi” ifadesi yok.
- **WhatsApp doğrulama katmanı** (`cf/src/whatsapp.ts` + `cf/src/otp.ts` + `cf/src/oturum.ts`):
  - Giriş artık **telefon + PIN + 4 haneli WhatsApp kodu** (Meta Cloud API). Kod PBKDF2 ile D1’de, 5 dk, tek kullanım, 5 deneme.
  - Uçlar: `POST /api/giris/kod` · `GET /api/sifirla/durum` · `POST /api/sifirla/baslat|kod|kaydet`.
  - **PIN sıfırlama**: telefon → WhatsApp kodu → yeni PIN → giriş ekranı (tüm oturumlar kapanır).
  - Sırlar tanımlı değilken giriş **telefon+PIN** olarak çalışmaya devam eder; sıfırlama düğmesi pasif.
  - `otp_codes` tablosu şemaya eklendi (ilk istekte otomatik kurulur).
- **Vardiya planı (mobil)**: `.top` güvenli alan (`env(safe-area-inset-top)`) → bildirim çubuğu altında kalmıyor;
  oturum yoksa `/giris?next=/vardiya` (role özel vardiya girişi kaldırıldı), `ky_login` ile çalışır.
- **kurye-icon-192.png / apple-touch-icon.png** bozuk dosyaydı → 512’den yeniden üretildi (giriş logosu düzgün).
- `docs/WhatsApp-Dogrulama.md` (Meta kurulum + sırlar + tuzaklar) · `tools/whatsapp-kur.sh`.
- e2e **577/577** (OTP senaryosu dahil) · cron 15/15 · vardiya 13/13 · tutarlılık temiz · asset **v339**.

## v335 — 07.12.2026 (Menü öğeleri buton görünümü + restoran girişi tek ekrana bağlandı)
- **Menü öğeleri kenarlıklı buton** (üç panelde):
  - `admin` + `restoran` yan menü: `.p-nav-item` → `background:var(--p-in)`, `border:1px solid var(--p-line2)`, `radius 8`, 3 px dikey boşluk; aktif öğe **yeşil kenar + sol vurgu**.
  - `kurye` sheet menüsü: 42 px, `radius 9`, kenarlık + alt boşluk; aktif öğede sol vurgu.
  - Alt sekmeler: kurye (`.ky-seg`) ve restoran (`.rs-altnav`) butonlarına **kenarlık + zemin**.
- **Restoran girişi**: oturum yoksa `/restoran` artık **`/giris`**'e yönlendiriyor (restorana özel login ekranı hiç gösterilmiyor) — kurye ile aynı davranış.
- Doğrulama (390 px): restoran hamburger menüsü **2 sütun + kenarlıklı butonlar + kırmızı Çıkış**, alt bar kenarlıklı; girişsiz `/restoran` → **`/giris`**.
- e2e 567/567 · cron 15/15 · tutarlılık temiz · asset **v334**.

## v334 — 07.12.2026 (Mobil yönetici başlığı + tek giriş ekranına dönüş)
- **Yönetici mobil header**: durum çubuğu/çentik altında kalma giderildi (`padding-top: env(safe-area-inset-top)`), yükseklik ve çip boyutları küçültüldü, mobilde arama gizlendi.
- **Hamburger sağ-alt köşeye** taşındı (54 px yuvarlak, sabit). **Kök neden**: `.p-top` üzerindeki `backdrop-filter`, `position:fixed` çocuk için kapsayıcı oluşturuyordu → mobilde `backdrop-filter:none` + buton `body`'ye taşındı (`admin.js`).
- **Hamburger menüsü 2 sütun** (bölüm başlıkları tam genişlik), öğeler ikon+etiket dikey, 52 px.
- **Tek giriş ekranı kuralı**: kurye ve restoran **çıkış** yaptığında artık kendi role özel login ekranı **gösterilmiyor** → `/giris`'e dönülüyor. Oturum yoksa `/kurye` ve `/restoran` de `/giris`'e yönlendiriyor.
- Doğrulama: geçersiz token ile `/kurye` → **`/giris`** ✔ · mobil 390 px'te yönetici header + sağ-alt hamburger + 2 sütun menü ✔.
- e2e 567/567 · cron 15/15 · tutarlılık temiz · asset **v332**.

## v333 — 07.12.2026 (Test kontrol listesi + mağaza ertelendi)
- **`docs/Test-Kontrol-Listesi.md`**: sayfa sayfa (A giriş · B kurye /kurye · C restoran /restoran · D yönetici /admin · E vardiya) **kullanıcı test listesi** + test hesapları + bilinen sınırlar.
- **Mağaza başvuruları ertelendi** (kullanıcı önce tüm sayfaları test edecek); Play **AAB 3.2.1** hazır bekletiliyor.
- Kod değişikliği yok · canlı sürüm **514ad8c1** · asset **v329**.

## v332 — 07.12.2026 (Destek sayfası + Play AAB üretildi)
- **`/destek` sayfası** (yeni): iletişim (`destek@packonexpress.com`), **SSS** (giriş, rol, bildirim, QR, hesap silme, ücretler), kurulum ve gizlilik bağlantıları. `/giris` ve `/gizlilik` sayfalarından erişim.
- Router: `/destek` rotası + `run_worker_first` + kanonik sayfa listesi + `HTML_DOSYALARI`.
- **Play AAB üretildi**: `android-aab.yml` → **kurye-3.2.1.aab (3,4 MB, sha256 a8fec884…)** — Play Console’a yüklenebilir (CI artifact, 30 gün).
- e2e **567/567** (+destek testi) · cron 15/15 · tutarlılık temiz · asset **v329**.

## v331 — 05.12.2026 (Mobil restoran paneli: alt menü + 5 kolonlu Paketlerim)
- **Alt navigasyon** (mobil ≤900 px): **🛵 Kurye Çağır · 📦 Paketlerim · ☰ Hamburger Menü** (sabit alt bar, safe-area). Üstteki ☰ ve “Çıkış” kaldırıldı.
- **Hamburger menüye “Çıkış”** eklendi (⏻, kırmızı); menü alt bardan açılıp kapanıyor.
- **Paketlerim**:
  - Varsayılan filtre **Açık** (`open`).
  - Filtreler iki satır: **Tümü · Açık · Bekleyen · Yolda · Teslim** / **Ödenmemiş · Kapalı · ↻ Yenile**.
  - Tablo **5 kolon**: **Zaman · Talep no · Bölge · Durum · Geçen süre** (kısa tarih `gg.aa.yy ss:dd`, süre `12 dk / 3 sa 20 dk / 2 g 4 sa`).
  - Satıra tıkla → **sipariş kartı** (mevcut ortak SK kartı).
- e2e **568/568** · cron 15/15 · tutarlılık temiz · asset **v328**.

## v330 — 05.12.2026 (Tek uygulama kanıtlandı + mağaza başvuru paketi)
- **Tek uygulama (Model B) doğrulandı**: **APK 3.2.1 (kod 8)** açılışta **`/giris`** → **restoran hesabı** (`05071112244`) → **Restoran Paneli** açıldı. Aynı APK kurye hesabıyla kurye ekranını açıyor.
- **APK 3.2.1** yayınlandı (`server.url = /giris`, 3.6 MB, sha256 `4ea17cab…`); 3.2.0 eski hedefle derlendiği için güncellendi.
- **Mağaza paketi**: `magaza/` (ikon 512, feature graphic 1024×500, 4 ekran görüntüsü) + **`docs/Magaza-Basvuru-Paketi.md`** (metinler, Data safety, IARC, App Privacy, demo hesaplar, başvuru sırası, eksikler).
- **Yeni CI**: `.github/workflows/android-aab.yml` → Play için **AAB (`bundleRelease`)** üretimi.
- e2e 566/566 · cron 15/15 · tutarlılık temiz · asset **v327**.

## v329 — 05.12.2026 (🔴 proxy yanlış hesaptaydı: kök `/` artık `/giris`)
- **Kök neden**: canlı trafiği **Yunus@ hesabındaki `kurye-proxy`** karşılıyor; bizim yaptığımız tüm proxy deploy'ları **Packonexpress@ hesabındaki boştaki kopyaya** gidiyordu. Bu yüzden `panel /` → `/admin` yönlendirmesi hiç değişmiyordu (Cloudflare kuralı değildi).
- **Düzeltme**: doğru hesaba (`ccca888b…`) deploy edildi (version `c82b650c`). Sonuç: **`panel /` → `/giris` (302)**, `/index.html` → `/giris`, `/admin` 200, `kurye.*/kurye` → 301 panel, `kurye.*/api/*` yönlendirilmiyor (kurulu APK çalışıyor).
- **Doküman**: `docs/Cloudflare-Iki-Hesap.md` — hesap/token/doğru deploy komutu (D1 bağlaması olmayan geçici config şart, yoksa `code 10181`).
- Yan etki yok: giriş **200**, assetlinks **200**, APK hedefi `/giris`.

## v328 — 05.12.2026 (/admin → /giris devri · kök giriş tek ekrana indi)
- **`adm-login.js`**: oturum yoksa `/admin` sayfası **`/giris?next=…`** adresine devrediyor. Böylece kenar kuralı `panel /` → `/admin` gösterse bile kullanıcı **tek giriş ekranına** düşüyor.
- **`giris.js`**: `?next=` desteği — giriş sonrası rolü uyuyorsa istenen sayfaya (ör. `/admin`), değilse rolün ana ekranına gider.
- Sonuç: `/`, `/admin`, `/giris`, APK — **hepsi aynı giriş deneyimi**; kenar (Cloudflare) kuralı bulunamasa da akış doğru.
- e2e 566/566 · cron 15/15 · tutarlılık temiz · asset **v327**.

## v327 — 05.12.2026 (Kök girişi nötr + kenar yönlendirmesi araştırması)
- `/admin` giriş ekranı **nötrleştirildi**: başlık **“PackOn Express”**, alt metin “rolünüz otomatik belirlenir”, not “giriş sonrası rolünüze uygun ekran açılır”. Böylece `panel /` → `/admin` (kenar kuralı) gelse bile kullanıcı **doğru ekrana** yönleniyor (kurye→/kurye, restoran→/restoran).
- **Araştırma**: Zone **Redirect Rules boş** (kullanıcı doğruladı), Page Rules boş, worker kodu ve proxy `/giris` diyor → kalan olasılık **Bulk Redirects** veya diğer hesap (packonexpress@gmail) tarafındaki kural. İşlevsel engel yok.
- Test: e2e 566/566 · cron 15/15 · tutarlılık temiz · asset **v326**.

## v326 — 05.12.2026 (Model B başladı: tek giriş `/giris` + APK 3.2.0)
- **`/giris` sayfası** (yeni): telefon + 4 haneli PIN → rol otomatik → **`kurye→/kurye`**, **`restoran→/restoran`**, **`yonetici→/admin`**. Token'lar ilgili panelin anahtarlarına yazılır (`ky_*`, `rs_*`, `loginToken`).
- **Oturum hatırlama**: cihazda geçerli token varsa `/giris` formu atlanır, doğrudan role gidilir (`hatirlaVeGit`).
- **Router**: `index.ts` `/giris` rotası, kanonik sayfa listesi, `wrangler.jsonc` `run_worker_first`, `HTML_DOSYALARI`+`SURUMLU` (26 dosya).
- **APK 3.2.0 (kod 7)**: `server.url = panel.packonexpress.com/giris` → tek uygulama açılışta giriş ekranı, rolüne göre arayüz. Cihaza kuruldu.
- **`/admin` girişi rol-duyarlı**: yönetici olmayan hesap girerse kendi paneli açılır (eski “yalnız yönetici” hatası yerine yönlendirme).
- **Bulgu**: `panel /` ve `/index.html` **Cloudflare kenar kuralı** ile `/admin`’e gidiyor (kodumuz `/giris` diyor; proxy de güncellendi). APK/PWA `/giris` kullandığı için akış çalışıyor; **öneri**: dashboard → Rules → Redirect Rules’tan bu kural silinmeli.
- **Test**: e2e **566/566** (+ giriş sayfası/rol haritası/kök yönlendirme testleri; kaldırılan `bot-host` testleri temizlendi, `bildirim-durum` ucu geri getirildi) · cron 15/15 · tutarlılık temiz · asset **v326**.

## v325 — 05.12.2026 (Restoran kartında “Aktar” kaldırıldı)
- Sipariş kartında **Aktar** butonu yalnız **kurye** ve **yönetici** rollerinde gösterilir; **restoran** panelinde yok (iptal + çıkış kalır).
- e2e **560/560** (yeni sözleşme testi: “restoranda Aktar yok”) · cron 15/15 · tutarlılık temiz · asset **v324**.

## v324 — 05.12.2026 (Restoran + yönetici sipariş kartı tasarımı düzeltildi)
- **`siparis-kart.css`** ayrı dosya olarak yayınlandı; **kurye / restoran / yönetici** HTML'lerine bağlandı (`SURUMLU` 25 dosya).
  Önceden stiller yalnız kurye sayfasına enjekte ediliyordu → restoran modalında kart **stilsiz** görünüyordu (satırlar bitişik, kutular kayıp).
- **Panel buton çakışmaları giderildi**: `.sk .sk-aksiyon button.iptal` (kırmızı metin), `.cikis` (somon), `.aktar` (koyu) ve `.mini` (Düzenle) artık panel genel `button` stillerini eziyor; Düzenle butonu kutu genişliğine yayılmıyor.
- **Restoran kartı**: BÖLGE/ÖDEME kutuları, zaman satırları, **Kurye satırı** (Ara), **Restoran satırı yok**, NOT ALANI (Restoran notu **Düzenle**), MESAFE/ÜCRET/HAKEDİŞ, teslimde yalnız **Çıkış**.
- **Yönetici kartı**: ek olarak **Kurye satırı** + **Yönetici notu (Düzenle)** + **Aktar / İptal et / Çıkış**.
- Doğrulama: masaüstü ekran görüntüleri (restoran 420 px, yönetici 460 px) — her iki panel tasarıma uygun.
- e2e **559/559** · cron 15/15 · tutarlılık temiz · asset **v323**.

## v323 — 05.12.2026 (SİPARİŞ KARTI tek yapı · rol bazlı alanlar · yönetici notu · km kutusu)
- **Yeni ortak modül `cf/public/siparis-kart.js`** (`SK.html(paket, rol)` + `SK.baglan(...)`): kurye, restoran ve yönetici **aynı kart yapısını** kullanır.
  - **BÖLGE (yeşil) / ÖDEME (kahve)** kutuları · satırlar: Sipariş no, Yetkili, Oluşturma, Kabul, Alım, Teslim, İptal.
  - **Restoran satırı** (“Restoran <ad>” + 📍 Konum + 📞 Ara) — **restoran rolünde gizli**.
  - **Kurye satırı** (“Kurye <ad>” + 📞 Ara) — **kurye rolünde gizli**.
  - **NOT ALANI**: Restoran notu · Kurye notu · **Yönetici notu (yalnız yönetici, düzenlenebilir)**.
  - **MESAFE / ÜCRET / HAKEDİŞ** kutuları; **kurye MESAFE kutusuna tıklayıp km girer/düzenler** (ayrı “KM gir” butonu kaldırıldı).
  - Aksiyonlar: **Aktar**, **İptal et**, **Çıkış**.
- **Sunucu**: `packages.admin_note` (kolon) · `POST /api/yonetim/paket-not {id, alan, note}` · `POST /api/yonetim/siparis-iptal {id, reason}` · `POST /api/restoran/paket-not {id, note}`.
- **Rol bazlı DTO**: `admin_note` yalnız yönetici yanıtlarında dolu (kurye/restoran `null`) — e2e ile doğrulandı.
- **Oturum sağlamlaştırma**: `yenile()` artık **tek uçuş (single-flight)** — paralel 401'lerde refresh rotation çakışması bitti (APK'da gereksiz çıkışların ana nedeni).
- **Test**: e2e **559/559** (+ yönetici notu/403, rol maskeleme, SK ortak alanlar, km kutusu) · cron 15/15 · tutarlılık temiz · mühür **24 dosya**, asset **v321**.

## v322 — 05.12.2026 (APK izinleri + QR kamera sağlamlaştırma)
- **`CAMERA` izni** Android manifest'e eklendi (`uses-feature camera` opsiyonel) → **APK 3.1.0 (kod 6)** yayında; cihazda izin **granted** doğrulandı.
- **`POST_NOTIFICATIONS`** zaten vardı (push eklentisi) ve giriş sonrası otomatik isteniyor. **Konum izni istenmiyor** (uygulama cihaz GPS'i kullanmıyor; restoran konumu sunucudan geliyor).
- **QR ekranı sağlamlaştırıldı**: “Kamera açılıyor… → QR aranıyor…” durum satırı, `autoplay/playsinline`, `play()` hataları yutulmuyor; kamera açılamazsa **“Bağlantıyı yapıştır”** yedeği (QR linki/kodu ile devam).
- `docs/Bildirim.md`/`docs/Mobil-Kurulum.md` izin matrisiyle güncellendi (bildirim/kamera/konum).
- Test: e2e **558/558** · cron 15/15 · tutarlılık temiz · asset **v319**.

## v321 — 05.12.2026 (Kurye header: ad + (+) QR/Kod · restoran header adı)
- **Kurye header'ında ad**: “Kurye” yerine **hesabın adı** (ör. *Saha Test 01*) gösteriliyor (`adYaz()`; `ky_ad` yoksa oturumdan).
- **Global (+) yuvarlak buton**: header’da; açılan sheet’te **📷 QR ile al** ve **🔢 Kod ile al**. Menüdeki eski “Kod ile paket al” **kaldırıldı**.
- **QR ile al**: `BarcodeDetector + getUserMedia` ile canlı kamera taraması (`?atama=<token>` yakalanır → teklif kartı → “Paketi al”); tarayıcı yoksa **bağlantı/kod yapıştır** alanı gösterilir.
- **Restoran header'ında restoran adı** (`rs-ad`, girişte ve `RP.adYaz()` ile).
- **Test**: e2e **558/558** (yeni: (+) sheet, `BarcodeDetector`, menüde kod yok, `adYaz` tanımlı, iki header’da ad) · cron 15/15 · tutarlılık temiz · mühür **23 dosya**, asset **v318**.
- **Not**: `adYaz` ilk denemede yanlış yere eklenmişti → “adYaz is not defined” hatası düzeltildi (e2e’ye fonksiyon varlığı testi eklendi).

## v320 — 05.12.2026 (AUTH_SECRET geçişi tamam · BOT_TOKEN silindi)
- **`AUTH_SECRET`** yeni rastgele 256-bit değerle Worker secret olarak eklendi (`~/.pi/packone-auth-secret`, 600).
  Token imzası artık bu anahtarla; **PIN'ler değişmedi**, oturumlar bir kez yenilendi (eski token → **401**).
- **`BOT_TOKEN` silindi** (Cloudflare secret). Kalan secret'lar: `AUTH_SECRET`, `GH_YEDEK_REPO`, `GH_YEDEK_TOKEN`, `PANEL_URL`.
- **`/api/yonetim/bot-host` ucu kaldırıldı** (Telegram menü/webhook taşıma artık yok).
- `kanalDurumu.telegram` → **false** (kanal listesi: `push/webpush/fcm`).
- **Canlı doğrulama**: giriş **200** (`pin_token` + `refresh` üretiliyor) · `/admin` `/kurye` **200** · `/webhook` **410** · `kanallar: {push:true, webpush:true, fcm:true, telegram:false}`.
- **Test**: e2e **554/554** · cron **15/15** · tutarlılık **TEMİZ** · mühür **23 dosya**.

## v319 — 05.12.2026 (F4 temizlik turu: ölü Telegram kodu kaldırıldı)
- **`src/telegram.ts` silindi** (30 satırlık Bot API istemcisi). `core.ts` içindeki `tg` artık **no-op taşıyıcı**
  (`call: async () => null`) → yalnız erişilemez eski bot akışları derlenebilsin diye; hiçbir ağ çağrısı yok.
- **`cf/public/vendor/telegram-web-app.js` silindi**, `tools/surum-kontrol.py` `VENDOR` listesinden çıkarıldı → mühür **23 dosya**.
- **`pin.ts`**: token imza anahtarı için **`AUTH_SECRET`** desteği eklendi (`AUTH_SECRET || BOT_TOKEN`) → isim geçişine hazır.
- **Test**: `tsc` temiz · e2e **554/554** · cron **15/15** · tutarlılık **TEMİZ** · sigorta **TEMİZ (23 dosya)**.
- **Kalan tek adım**: `BOT_TOKEN` secret'ının değeri `AUTH_SECRET` olarak yazılıp `BOT_TOKEN` silinmeli
  (değer Cloudflare'da yaz-only; panelden/`wrangler secret put AUTH_SECRET` ile girilmeli).

## v318 — 05.12.2026 (🔻 F4: Telegram söküldü — yalnız telefon+PIN ve push)
- **`/webhook` her zaman 410**; istek işleyici ve `bot.process` bağlantısı kaldırıldı. Canlıda `TELEGRAM_KAPALI=1`.
- **`verifyInitData` + `authenticate` silindi** (`auth.ts`); `/api/giris` içindeki initData eşleştirmesi kaldırıldı → kimlik **telefon + PIN**.
- **`Bot.send()` ve `drainOutbox()`** Telegram çağrıları kaldırıldı → bildirim **yalnız push**; gönderilemezse üstel geri çekilme + `dead` davranışı korundu (cron 15/15).
- **`vendor/telegram-web-app.js`** 4 HTML'den kaldırıldı.
- **`t.me` linkleri kaldırıldı**: kurulum mesajı panel+APK odaklı, davet kodları kod olarak veriliyor, **QR artık `panel.packonexpress.com/kurye?atama=<token>`**.
- **Yeni Telegram'sız QR/PIN akışı**: `?atama=` ile açılan teklif kartı → “Paketi al”; menüde **🔢 Kod ile paket al**. Uçlar: `GET /api/kurye/atama-teklif`, `POST /api/kurye/atama-al`.
- **Secret temizliği**: `WEBHOOK_SECRET`, `BOT_USERNAME` silindi. `BOT_TOKEN` **HMAC anahtarı olarak kaldı** (PIN/oturum imzası) → sonraki adımda `AUTH_SECRET` adı.
- **Test**: e2e **554/554** (+2 QR akışı; 2 test yeni sözleşmeye uyarlandı) · cron **15/15** · tutarlılık temiz · asset **v316**.
- **Canlı doğrulama**: `/webhook` **410**, giriş/panel/kurye **200**.

## v317 — 04.12.2026 (Sipariş kartı referans tasarıma eşitlendi)
- **Kart artık tam ekran sayfa**: “SİPARİŞ KARTI” başlığı → restoran adı + durum çipi → **ÖDEME (turuncu) / BÖLGE (yeşil)** kutuları → ayrıntı kutusu → aksiyonlar → **Çıkış** (somon). Sayfaya sığacak şekilde satır aralıkları sıkılaştırıldı (`padding 3.5px`, font 12.5).
- **Ayrıntı satırları**: Sipariş no · Yetkili · Oluşturma · Kabul · Alım · Teslim · İptal · **Kurye (yalnız ad — kurye kendini aramaz)** · **Restoran (📍 Konum + 📞 Ara)** · Mesafe · Ücret · Hakediş · **Restoran notu** / **Kurye notu** (kesikli kutu + Düzenle).
- **Konum her zaman var**: koordinat varsa yol tarifi, `map_url` varsa o, yoksa **ada+bölgeye göre harita araması** (`maps/search`) → buton boş kalmaz.
- **Aksiyonlar**: 🖊 KM gir (Paket aldım) · ✅ Teslim ettim (km girilmişse) · 🔁 Paketi aktar · ✕ İptal et · Çıkış. İptal edilmiş pakette yalnız Çıkış.
- **Doğrulandı (Xiaomi/Android 15)**: kart tek ekranda sığıyor, Kurye satırında Ara yok, Restoran satırında Konum + Ara.
- e2e **550/550** · cron 15/15 · tutarlılık temiz · asset **v315**.

## v316 — 04.12.2026 (Kurye akışı düzeltildi: kart → sipariş kartı → seçenekler)
- **Yanlış akış düzeltildi**: Paketlerim kartlarında artık **aksiyon butonu yok**; kart yalnız bilgi gösterir + “dokun → sipariş kartı” ipucu.
- **Sipariş kartı (sheet)**: karta dokununca açılır; içinde **durum · ödeme · mesafe · ücret**, restoran notu ve kurye notu, ardından seçenekler:
  **📏 KM gir (paketi aldım)** / **✅ Teslim ettim** (km girilmişse) · **📝 Not ekle/düzenle** · **🔁 Paketi aktar** (havuz / kurye) · **✕ İptal et** (9 gerekçe) · **📞 Restoranı ara** · **📍 Restoran konumu**.
- **Alt navigasyon**: 🏊 Havuz · 📦 Paketlerim · ☰ Menü (üst sekmeler kaldırıldı).
- **Havuz gruplama**: Tümü · Restorana göre · Bölgeye göre.
- **Kart köşesi ikonları kaldırıldı** (aksiyonlar sipariş kartına taşındı); sheet içindeki bağlantılar buton görünümünde.
- **Doğrulandı (Xiaomi/Android 15)**: alt menü ✔ · filtreler ✔ · Paketlerim kartı sade ✔ · sipariş kartı ve seçenekler ✔ (📞 `+90 532 222 11 33`).
- e2e **547/547** (sözleşme testi yeni akışa göre) · cron 15/15 · tutarlılık temiz · asset **v311**.

## v315 — 04.12.2026 (Kurye mobil UX: alt menü, havuz gruplama, kart köşesi arama)
- **Alt navigasyon**: üstteki sekmeler ve hamburger kaldırıldı → **sabit alt bar**: 🏊 Havuz · 📦 Paketlerim · ☰ Menü (46 px, safe-area destekli). Header’da yalnız marka + durum çipi kaldı. Seçim barı ve toast alt barın üstüne taşındı.
- **Havuz gruplama**: **Tümü · Restorana göre · Bölgeye göre** çipleri; seçim `localStorage`’da (`ky_grup`); gruplu görünümde başlık + “N paket” sayacı, Türkçe sıralama.
- **Kart köşesi aksiyonu**: yalnız **kabul edilmiş** paketlerde sağ-altta **📞 Restoranı ara** (ikon+başlık pill, 44 px) ve **📍 Konum**; havuz kartlarında görünmez.
- **Oturum kalıcılığı**: refresh token `localStorage` (`ky_refresh` / `rs_refresh`), `/api/refresh` gövdeden kabul → WebView’de tekrar giriş sorunu giderildi.
- **e2e 547/547** (yeni: havuz filtreleri + alt menü sözleşmesi, kart aksiyon sözleşmesi) · cron 15/15 · tutarlılık temiz · asset **v309**.
- **Doğrulama notu**: cihazda bir kez elle giriş yapılıp alt bar + filtreler + kabul sonrası arama ikonu görsel olarak teyit edilmeli (otomatik tap denemeleri giriş ekranında kaldı).

## v314 — 04.12.2026 (Kurye kartı parite: not · aktar · iptal · ara/konum ikonları)
- **Eksik kurye aksiyonları eklendi** (`kurye-paket.js`): kart altında **📝 Not**, **🔁 Aktar** (havuza / kuryeye teklif), **✕ İptal** (9 gerekçe, “kendi iptalde tam ücret” uyarısı, onay).
- **Kart köşesi ikonları**: sağ-alt **📞 Restoranı ara** (`tel:`) ve **📍 Konum** (`maps/dir`) — 46 px yuvarlak, parmakla basılabilir; satır içi küçük butonlar kaldırıldı. Konum yoksa yalnız telefon gösterilir.
- **Oturum kalıcılığı**: refresh token artık **localStorage**’da (`ky_refresh` / `rs_refresh`) → WebView çerezi kalıcı olmadığı için 15 dk sonra tekrar giriş sorunu giderildi; `/api/refresh` gövdeden token kabul ediyor.
- **e2e**: yeni senaryo **“not · aktar · iptal”** (kurye notu kaydı, havuza bırakma, kurye iptali → tam ücret hakedişi) + kart sözleşme testi → **544/544**.
- cron 15/15 · tutarlılık temiz · asset **v307**.

## v313 — 04.12.2026 (Restoran saha turu: uçtan uca gerçek hesap)
- **Gerçek restoran hesabı** açıldı (`Saha Restoran 01` · 05071112244) ve tur koşuldu:
  restoran paneli → **Talep #900061-1** (Kurtköy · Nakit · 4.2 km) → kurye APK'da havuzda göründü →
  seç + **Kabul et** → **KM 4.2** → **Teslim** → restoran panelinde **“Teslim edildi”** · kurye **Saha Test 01** · kazanç **190 TL**.
- **iOS kararı**: şimdilik **Safari → Ana Ekrana Ekle (PWA)**; native iOS uygulaması Apple Developer (99 USD/yıl) + APNs anahtarı sonrası → `Roadmaps.md`.
- **Mağaza başvuruları** kullanıcı kararıyla **her şey bitince** yapılacak → `Roadmaps.md`.
- **Takip**: Capacitor WebView'de **oturum yenileme** (refresh çerezi) kalıcı değil → 15 dk sonra tekrar giriş istenebiliyor; çözüm sıradaki adımlarda (güvenli depoda refresh token).
- Test: e2e 534/534 · `test_js_yukleme` 3/3 · cron 15/15 · tutarlılık temiz.

## v312 — 04.12.2026 (Capacitor APK 3.0.0 + FCM: tam ekran ve arka plan bildirimi)
- **Firebase kuruldu**: proje **`packonexpress-kurye`** (packonexpress@gmail.com), Android app `com.packonexpress.kurye`, servis hesabı `firebase-adminsdk-fbsvc@…`.
- **`cf/src/fcm.ts`** (yeni): servis hesabı → RS256 JWT → OAuth2 (55 dk önbellek) → `messages:send`; `UNREGISTERED/INVALID_ARGUMENT` → token ölü işaretlenir. `bildirim.ts` `platform='android'|'ios'` için FCM kullanır; `kanallar.fcm`.
- **Worker secret** `FCM_SERVICE_ACCOUNT` eklendi → `/api/yonetim/bildirim-durum` → **`fcm: true`**.
- **Capacitor istemcisi**: `@capacitor/push-notifications`; giriş sonrası **otomatik** izin + `register()` → token `POST /api/cihaz {platform:'android'}`; bildirime dokun → `/kurye`. Menüde bildirim öğesi native'de her zaman görünür; tanı satırı FCM durumunu gösterir.
- **APK 3.0.0 (kod 5)**, 3,6 MB, CI derlemesi; `google-services.json` GitHub secret ile enjekte ediliyor (yoksa derleme yine çalışır).
- **Gerçek cihaz (Xiaomi/Android 15)**: **URL çubuğu yok (tam ekran)** · giriş ✔ · FCM otomatik kayıt ✔ · push **2/2** · **uygulama kapalıyken bildirim geldi** · p50 **751 ms**.
- **Test**: e2e 534/534 · `test_js_yukleme` 3/3 · cron 15/15 · tutarlılık temiz.
- Asset **v304** · APK `/indir` → 3.0.0.

## v311 — 03.12.2026 (Gerçek cihaz: giriş + push doğrulandı; TWA URL çubuğu için kanıt)
- **Giriş**: test kuryesi (`05071112233` / PIN 1234) gerçek cihazda giriş yaptı, havuz ekranı açıldı.
- **Push**: giriş sonrası **2/2** gönderim; cihazda `push_ok=6`, `last_error=null`; uygulama **kapalıyken** de bildirim geliyor.
- **TWA**: Chrome varsayılan yapıldı; buna rağmen URL çubuğu var. Logcat kanıtı:
  `content_relationship_verification/digital_asset_links_handler.cc:198] Statement failure matching fingerprint`.
  assetlinks imzası ile cihazdaki APK imzası **birebir aynı** (5A:CB:B2:E2…5C:2C:B6) ve Google API doğrulaması geçiyor → hata cihaz tarafı doğrulama durumu.
  Denenecek: **APK kaldır → yeniden kur** (temiz doğrulama); olmazsa URL çubuğu kabul edilir (işlevsel engel yok).
- **Emülatör notu**: 3 GB RAM'de bile Chrome açılışı "System UI isn't responding" verdi → emülatör **işlevsel doğrulama** için, hız için gerçek cihaz kullanılmalı.
- Test: e2e 534/534 · `test_js_yukleme` 3/3 · cron 15/15.

## v310 — 03.12.2026 (🔴 gerçek cihaz saha testi: hayati JS hatası düzeltildi, push doğrulandı)
- **🔴 Kritik hata**: `kurye.js` içinde `KY.pushAbone = pushAbone;` satırı **`var KY` tanımından önce** duruyordu → `TypeError: Cannot set properties of undefined` → **tüm script duruyor**, sayfa “Yükleniyor…”da kalıyordu (gerçek Xiaomi'de de emülatörde de). **Düzeltildi** (atama `KY` tanımından sonra).
- **Regresyon testi**: `tests/test_js_yukleme.py` — `kurye.js`, `kurye-paket.js`, `api.js` node ile tarayıcı taklidi üzerinde yüklenir; erken atama/tanımsız değişken hataları CI'da yakalanır.
- **Bildirim tanısı**: kurye menüsüne `Bildirim: izin=… · SW=… · Push=… · abone=…` satırı eklendi (destek için).
- **Gerçek cihaz ölçümü (Xiaomi · Android 15 · Brave)**: push **3/3**, p50 **613 ms**, max 1232 ms; **uygulama kapalıyken** de bildirim geldi; ikon ve metin doğru.
- **TWA not**: `assetlinks.json` Google API ile **doğrulandı**; ancak cihazın varsayılan tarayıcısı **Brave** olduğu için TWA tam ekran olmuyor (URL çubuğu). Çözüm: Chrome'u varsayılan yapmak.
- **Saha raporu**: `docs/Saha-Gozlem-1.md` (ölçüm + 5 bulgu + karar).
- **Test**: e2e **534/534** · cron 15/15 · tutarlılık temiz · `test_js_yukleme` 3/3.
- Asset **v302** · canlı `694c6a73`+.

## v308 — 03.12.2026 (Bildirim ölçümü: cihaz sağlığı + kanal raporu)
- **`devices` ölçüm kolonları**: `last_ok_at`, `push_ok`, `push_fail`, `last_error` (şema + `ensureColumns`).
- **`pushGonder()`**: her cihaz için başarı/hata sayacı, son başarı zamanı, son hata nedeni; **404/410 → abonelik silinir**.
- **`bildir()`**: sonuç `{push, telegram, ms}` (sunucu gecikmesi) + `app_logs`'a `source='push'` tek satır.
- **Yeni uç** `GET /api/yonetim/bildirim-durum`: `kanallar`, `platformlar` (adet/son başarı/hata), `toplam {cihaz, hesap, ok, hata}`, son 10 ölçüm.
- **Cihaz yaşam döngüsü**: hesap başına **en yeni 5** cihaz (budama) · **cron** `push_fail≥10` veya 90 gündür başarısız → `active=0`.
- **Yeni araç** `tools/push-olcum.py`: kanal durumu + hedef hesaba N test → push sayısı, sunucu/uçtan uca ms, p50/max.
- **Yeni doküman** `docs/Bildirim.md` (kanallar, ölçüm, TWA kurulum akışı, sorun giderme tablosu).
- **Test**: e2e **534/534** (+5 ölçüm: kanal ucu, başarı sayacı, günlük, gecikme, cihaz budama) · cron 15/15 · tutarlılık temiz.
- **Canlı**: v308 · asset **v300**.

## v307 — 03.12.2026 (F4 hazırlık: Telegram opsiyonel kanal)
- **Kurulum mesajı Telegram'sız**: yeni hesap mesajı artık **APK (`/indir`)** + **iPhone “Ana Ekrana Ekle”** odaklı; Telegram satırı yalnız kanal açıkken eklenir. `install` alanı `{android: …/indir, iphone: …/kurye, telegram_kapali}`.
- **`login_url` / `chat_url`** panel host'a çevrildi (`t.me` yalnız Telegram açıkken yedek).
- **`TELEGRAM_KAPALI=1` uçtan uca doğrulandı** (`--var` ile yerel): `/webhook` **410**, `initData` reddedilir, bildirim yalnız push, giriş/paket/vardiya çalışmaya devam eder.
- **Yeni doküman** `docs/Telegram-Sokum.md`: bayrak kullanımı, söküm sırası (8 adım), geri dönüş, kalan işler.
- **Test**: e2e **529/529** (+2 onboarding: panel/APK yönlendirmesi, `install` alanı; 3 mesaj testi yeni metne uyarlandı) · cron 15/15 · tutarlılık temiz.
- **Canlı**: v307 · asset **v300**.

## v306 — 03.12.2026 (🔴 Güvenlik temizliği: geçici giriş ucu kapalı, `pin_plain` kaldırıldı)
- **🔴 `GET /api/giris/kullanicilar` KALDIRILDI** — kimlik doğrulaması olmadan **tüm hesapların PIN'ini 1234 yapıyordu** (canlıda açıktı). Artık istek **401**.
- **`pin_plain` (düz metin PIN) tamamen kaldırıldı**:
  - Yazım: kullanıcı ekleme (kurye/restoran/yönetici), PIN oluşturma/değiştirme, PIN sıfırlama → yalnız **PBKDF2 özeti**.
  - Okuma: `GET /api/oturum` artık `pin` alanı **döndürmüyor**; admin Profil “Mevcut PIN” alanı boş (maske yok).
  - **Veritabanı**: canlı + staging'de `UPDATE … SET pin_plain=NULL` (canlı **17**, staging **31** satır) ve **`ALTER TABLE accounts DROP COLUMN pin_plain`** uygulandı (doğrulandı: kolon yok).
  - `schema.sql`, `db.ts` `NEW_COLUMNS`, `types.ts` temizlendi.
- **Yeni yönetici ucu**: `POST /api/yonetim/pin-sifirla {id, pin, zorunlu?}` — destek/test için PIN sıfırlama, `app_logs`'a denetim kaydı; **yalnız yönetici** (403 diğerleri).
- Test araçları (`yogun.py`, `vardiya-yaris.py`) kaldırılan uca bağımlı değil artık.
- **Test**: e2e **529/529** (+4 güvenlik: uç kapalı, oturumda PIN yok, sıfırlama çalışır, yalnız yönetici) · `vardiya-yaris` 13/13 · cron 15/15 · tutarlılık temiz.
- **Canlı**: `4ad0e14b`+ · asset **v300**.

## v305 — 03.12.2026 (TWA APK 2.0.0: APK içinde de Web Push — FCM'siz)
- **Yeni TWA projesi** `mobile/twa/` (Chrome tabanlı, `androidbrowserhelper` 2.5.0 + appcompat). Paket aynı: **`com.packonexpress.kurye`** → mevcut APK'nın **üzerine güncelleme** olarak kurulur (imza aynı).
- **CI**: `.github/workflows/android-twa.yml` → JDK 21 + Android SDK 35 + imzalı release; derleme **1 dk 14 sn** ✔ (ilk denemelerde tema/kotlin çakışması düzeltildi).
- **APK 2.0.0** (kod 4, **2,6 MB**, sha256 `55d4c2ab…`): `minSdk 21`, `targetSdk 35`, `DEFAULT_URL = panel…/kurye`, durum/navigasyon çubuğu `#0F1113`, yön **portrait**, `FALLBACK_STRATEGY=customtabs`.
- **Kazanç**: TWA Chrome motorunu kullandığı için **Web Push (VAPID) APK içinde çalışır** → uygulama **kapalıyken** de bildirim; **Firebase/FCM gerekmez**. `/.well-known/assetlinks.json` imzayla eşleşiyor → URL çubuğu görünmez.
- **Araç**: `tools/apk-yayinla.sh --twa [run-id] [sürüm]` — TWA iş akışından APK indirip `cf/public/indir/`'e yayınlar.
- **`/indir`**: “Chrome motoru → kapalıyken de bildirim; Chrome yoksa normal sekme” notu.
- **Test**: e2e **525/525** (+1 TWA/Chrome + sürüm kodu) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `e0364af5`+ · `/indir/kurye.apk` 200 (**2 675 972 bayt**, sha256 `55d4c2ab…`).

## v304 — 03.12.2026 (FCM zorunlu değil: TWA yolu + assetlinks)
- **Karar**: bildirim altyapısı **Cloudflare üzerinde kalıyor** — Web Push (VAPID) PWA, TWA APK ve iOS 16.4+ PWA'da çalışıyor; **Firebase/FCM zorunlu değil**.
- **`/.well-known/assetlinks.json`** yayınlandı: `com.packonexpress.kurye` + imza `5A:CB:B2:E2…5C:2C:B6` → TWA APK'yı alan adıyla doğrulamak için gerekli (Digital Asset Links).
- `_headers`: `application/json` + 5 dk önbellek. Panel ve kurye host'larında **200**.
- **Test**: e2e **524/524** (+1: assetlinks paket + imza eşleşmesi) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `41e64fb8`+ · asset **v299**.
- **Sıradaki**: TWA APK derleme (Chrome tabanlı, Web Push destekli, hesap gerekmez). FCM yalnız Chrome'suz cihazlar/native iOS için opsiyonel.

## v303 — 03.12.2026 (APK içinde bildirim: yerel bildirim motoru, Firebase'siz)
- **Sorun**: Capacitor WebView **Web Push desteklemez** → APK'da bildirim yoktu.
- **Çözüm (paket 1)**: `@capacitor/local-notifications` + uygulama açıkken **30 sn yoklama** (`/api/durum?mine=1`):
  - **Havuzda yeni paket** → “Havuzda N yeni paket”
  - **Bana yeni atama** → “Yeni paket sende · Restoran · Bölge · #id”
  - Anlık görüntü `localStorage.ky_snap` ile karşılaştırılır (tekrar bildirim yok).
- **Menü**: APK'da **🔔 Bildirimleri aç** → `LocalNotifications.requestPermissions()` (Android 13+ `POST_NOTIFICATIONS`), PWA'da eskisi gibi Web Push.
- **APK 1.2.0** (kod 3, 3,0 MB, sha256 `52aed8c4…`): CI'da derlendi (2 dk 29 sn), `/indir/kurye.apk` güncellendi; `POST_NOTIFICATIONS` izni APK'da doğrulandı.
- **Test**: e2e **523/523** (+1: yerel bildirim motoru kancaları) · cron 15/15 · tutarlılık temiz · asset **v299**.
- **Canlı**: `db055345`+.
- **Sınır (sonraki paket)**: uygulama kapalıyken bildirim için **FCM** (Firebase, ücretsiz) veya TWA gerekir — `docs/Mobil-Kurulum.md` §4 güncel.

## v302 — 03.12.2026 (Kabul yolunda erken 409: boşa D1 yazımı yok)
- `POST /api/kabul` artık yazmadan önce durumu denetler:
  - çevrimdışı/meşgul → **409 `musait_degil`**,
  - kapasite dolu → **409 `kapasite_dolu`**,
  - istenen paketler erişilebilir değil (havuz/rezervasyon/teklif yok) → **409 `havuz_bos`**;
  hepsinde **`Retry-After`** başlığı (3–5 sn).
- İstemci (kurye PWA): 409 kodlarında otomatik geri çekilme (`KY.bekliyor()`), tekrar dokunuşta uyarı.
- **Ölçüm (staging, 10 eşzamanlı)**: kabul denemesi **240 → 32**, çift atama **0**, sipariş hatası **0**.
- **Test**: e2e **522/522** (+2 erken 409; meşgul/iptal senaryoları yeni sözleşmeye uyarlandı) · `vardiya-yaris` 13/13 · cron 15/15 · tutarlılık temiz.
- **Canlı**: `9ec69c49`+ · asset **v298**.

## v301 — 03.12.2026 (KVKK: gizlilik metni + hesabımı sil)
- **Yeni sayfa `/gizlilik`** (`cf/public/gizlilik.html`, canonical + `/gizlilik` rotası): işlenen veriler tablosu (amaç + saklama süresi), paylaşım, silme adımları, güvenlik, KVKK md. 11 hakları; `/indir` sayfasından bağlantı.
- **Yeni uç `POST /api/hesap/sil`** (kurye/restoran, PIN onayı):
  - yanlış PIN → **401**, yönetici hesabı → **403 `yonetici_silinemez`**, **açık paket varsa → 409 `acik_paket`**.
  - silme: `deleted=1`, ad → `Silinmiş #id`, telefon → `silinmis-<id>` (numara serbest kalır), iletişim/konum/PIN/`tg_chat_id` temizlenir; `devices` silinir, `refresh_tokens` sert iptal, vardiya kayıt/hold/bekleme silinir; `app_logs`'a denetim kaydı.
  - finansal kayıtlar (paket/ödeme) **10 yıl** anonim olarak korunur (metinde açık).
- **İstemci**: kurye menüsü **🗑 Hesabımı sil** (sheet + PIN) · restoran **Profil → Hesabımı sil** (`RP.onay` + PIN).
- `robots.txt`: `/gizlilik` ve `/indir` açık; panel/uygulama yolları kapalı.
- **Test**: e2e **520/520** (+6: geçici hesap, yanlış PIN 401, silme, silinen hesapla giriş 401, eski token 403, yönetici 403) · cron 15/15 · tutarlılık temiz.
- **Asset**: sürüm sigortası ilk kez **otomatik artırdı** (v296 → **v297**) — `kurye.js`, `restoran-menu.js` değişti.
- **Canlı**: `30c268ac`+ · `/gizlilik` 200 (kurye.* → 301).

## v300 — 03.12.2026 (Bot kanonik host'a taşındı — token istemciye verilmeden)
- **Yeni uç** `POST /api/yonetim/bot-host` (yalnız yönetici): Worker **kendi `BOT_TOKEN` sırrıyla** Telegram API'yi çağırır →
  `setChatMenuButton` (**`panel.packonexpress.com/kurye`**), `setMyDescription`, opsiyonel `setWebhook` (`{"webhook":true}`, `WEBHOOK_SECRET` ile) + `getChatMenuButton`/`getWebhookInfo` raporu. Yanıtta token **yok**; `hedef` alanı ne taşındığını gösterir.
- **Canlıda çalıştırıldı**: menü düğmesi `https://panel.packonexpress.com/kurye` · webhook `https://panel.packonexpress.com/webhook` (hata yok, `pending_update_count=0`) · bot açıklaması güncel.
- `tools/bot-host-guncelle.sh` başlığı: önce panel ucunu önerir (token elle taşınmasın).
- **Test**: e2e **514/514** (+3: uç çalışır/kanonik host, menü hedefi `/kurye`, yönetici olmayan **403**) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `26ccd1a5`+ · `/webhook` her iki hostta 403 (secret doğrulaması çalışıyor).

## v299 — 03.12.2026 (Panel URL düzenlemesi: eksiksiz kapanış)
- **Tüm referanslar kanonikleştirildi** (18 dosya): `Mimari.md`, `Project_info.md`, `Roadmaps.md`, `Tasks.md`, `Test-Raporu.md`, `docs/*` (Cacheleme, Kapasite, Kesinti-Runbook, Restoran-Paneli, Sistem-Raporu, VPS-Yedek, Yayin-Proseduru, Yedek-ve-Geri-Yukleme, Mobil-Yayin-Gereksinimleri), `tools/yuk-testi.py`, 3 GitHub Actions (`izleme`, `geri-yukle`, `zaman-yolculugu` → `/saglik` panel host), `mobile/www/index.html`.
- **SEO/paylaşım**: 6 HTML'e `<link rel="canonical">` + `robots.txt` (panel/uygulama yolları kapalı).
- **Bot tarafı**: `tools/bot-host-guncelle.sh` — menü düğmesi **`/kurye`**, açıklama, (opsiyonel) webhook taşıma; `getChatMenuButton`/`getWebhookInfo` raporu.
- **Proxy senkron**: `tools/kurye-proxy.js` → `cf/proxy-worker/worker.js` kopyalandı ve **kurye-proxy** yeniden yayınlandı (`132c5574`) — `panel /` → 302 `/admin`, `/app` proxy'de artık yönlendirilmiyor.
- **Worker**: `APP_URL` varsayılanı **`panel.packonexpress.com/kurye`** (bot inline `web_app` düğmesi doğru yere gider); panel kökü yalnız `/` ve `/index.html` için `/admin`'e gider.
- **Kenar notu**: `panel./app` canlıda hâlâ 302 → `/admin` (Cloudflare kenar kuralı; kodda yok). `/app` kullanılmıyor, F4'te kalkacak — `index.md` tuzaklara yazıldı.
- **Test**: e2e **511/511** (+7: panel host'ta `/admin`,`/restoran`,`/kurye`,`/vardiya`,`/indir` 200 · `/app` 200 · canonical etiketi) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `0ca6eb89`+ (proxy `132c5574`) · APK **1.1.0**.

## v298 — 03.12.2026 (Alan adı tutarlılığı: tek kanonik host `panel.packonexpress.com`)
- **Karar**: tüm yüzeyler **`panel.packonexpress.com`** altında — `/admin`, `/restoran`, `/kurye`, `/vardiya`, `/indir`, `/saglik`.
- **301 yönlendirme**: `kurye.packonexpress.com/{/,/admin,/restoran,/kurye,/vardiya,/indir}` → panel karşılığı.
  **`/api/*`, `/webhook`, `/saglik` ve asset istekleri yönlendirilmez** → kurulu APK ve eski PWA bozulmadan çalışır.
- **APK 1.1.0** (kod 2): `server.url` → `https://panel.packonexpress.com/kurye`; yeni sha256 `88a630ec…` (3,0 MB).
- **Smoke + yayın**: `tools/yayin.sh` kanonik host'u kullanır, kök `/` 302→/admin yönlendirmesini takip eder.
- **Metinler**: `APP_URL` varsayılanı, Bilgi kartı, vardiya bildirimleri, `/indir` sayfası → panel host.
- **Test**: e2e **504/504** (+3: kurye./kurye → 301, kurye./admin → 301, kurye./api **yönlendirilmez**) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `0b41eed0` · asset v296 · kurye.* sayfaları 301, panel.* 200.
- ⚠️ **Push**: abonelik origin'e bağlı → panel'de 🔔 **Bildirimleri aç** yeniden yapılmalı (eski origin aboneliği çalışmaya devam eder).

## v297 — 03.12.2026 (Market dışı dağıtım: Android APK + iPhone ana ekranı)
- **Yeni: `mobile/` Capacitor projesi** (`com.packonexpress.kurye`, ad **Kurye Paket Servis**, `server.url` → canlı `/kurye`, tam ekran).
- **İmzalı APK** üretimi: `.github/workflows/android-apk.yml` (JDK 21 + Android SDK 35, `assembleRelease`, keystore repo secret'ları) → ilk çalışma **2 dk 15 sn, success** (3,0 MB).
- **Yeni sayfa `/indir`**: Android **APK indir** + kurulum adımları (bilinmeyen kaynak izni) · iPhone için **Safari → Paylaş → Ana Ekrana Ekle** talimatı · sürüm/sha256 bilgisi.
- **Yeni dosyalar**: `cf/public/indir/kurye.apk` (3 153 175 bayt), `indir/surum.json`, `cf/public/indir.html`; `_headers`'ta `application/vnd.android.package-archive` + `attachment`.
- **Yeni araç**: `tools/apk-yayinla.sh` — CI'dan APK indirir, `cf/public/indir/`'e koyar, sha256/boyut/kod yazar.
- **PWA iyileştirmeleri (v296)**: 192/512 PNG + `apple-touch-icon` (180) + maskable ikonlar · `apple-mobile-web-app-*` meta · safe-area (çentik/home indicator) · service worker `no-cache` + bildirime tıklayınca açık pencereye odaklanma.
- **Test**: e2e **501/501** (+3: `/indir` içerik, `surum.json`, APK gerçekten indirilebiliyor — boyut + `PK` + content-type) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `0c015871` · `/indir` 200 · `/indir/kurye.apk` 200 (3 153 175 bayt).
- **Sınır**: APK içinde arka plan bildirimi Web Push ile **çalışmaz** (Capacitor WebView) → FCM ya da TWA sonraki adım. iPhone'da dosya kurulumu **Apple kısıtı**; ana ekrana ekleme tek ücretsiz yol.

## v295 — 03.12.2026 (🔴 sürüm sigortası hatası: `?v=` artmıyordu)
- **Hata**: `tools/surum-kontrol.py --muhurle` her çağrıda mevcut `?v=` ile **yeniden mühürlüyordu** → v290–v294'te JS/CSS içeriği değiştiği hâlde HTML hâlâ `?v=289` diyordu. Immutable cache yüzünden kullanıcılar **eski dosyaları** alabilirdi (ör. yeni `kurye.js`, `restoran.js`, `api.js`).
- **Düzeltme**: `--muhurle` artık mühürlü `sha256` ile karşılaştırır; içerik değişmişse **`?v=N+1`'e otomatik artırır** (tüm HTML'lerde tek seferde) ve ondan sonra mühürler. `_degisenler()` / `_surum_artir()` eklendi.
- **Bu sürüm**: `?v=289 → 295` toplu düzeltme + mühür; canlıda `admin.html` artık `v=295` servis ediyor.
- **Test**: e2e **489/489** · sürüm sigortası **TEMİZ** · tutarlılık temiz.
- **Canlı**: `0eaf853c` · asset **v295**.

## v294 — 03.12.2026 (F5 rötuş: mobil panel doğrulaması)
-  (390×844) ve  (390×844) mobil görünüm **tarayıcıda doğrulandı**: Saha 2 kolon KPI kartları + geçiken listesi, Kurye Çağır tek kolon form, giriş ekranları taşma yok.
- Restoran boş durum metni mobil için düzeltildi ("soldan" → "yukarıdaki formdan").
- **Canlı**: `?` · asset **v294**.

## v293 — 03.12.2026 (giriş hızı: tek PBKDF2 + PIN önbelleği)
- **`/api/giris` yanıtına `pin_token`** eklendi (PIN zaten orada doğrulanıyor) → istemci `/api/pin/dogrula` çağrısını **atlar**.
- **`checkPinHash` 60 sn önbellek** (isolate belleği, en fazla 200 kayıt): aynı PIN tekrar doğrulanırken PBKDF2 çalışmaz.
- Kurye PWA ve restoran paneli hızlı yolu kullanır (mini app/panel eski yola düşse de çalışır).
- **Ölçüm (staging, 31 eşzamanlı giriş)**: p50 **370 ms**, p95 **446 ms** (önce p95 ~850 ms).
- **Test**: e2e **489/489** · yük testi staging `--es 10`: çift atama 0, sipariş hatası 0.
- **Canlı**: v293 · asset **v293**.

## v292 — 03.12.2026 (Yük testi + eşzamanlılık düzeltmeleri: atomik kimlik, D1 retry)
- **Yeni test aracı** `tests-e2e/coklu.py`: 1 yönetici + 10 restoran + 20 kurye + 100 paket; S1 giriş, S2 sipariş/kabul, S5 vardiya bloğu, S7 panel ölçümü; `--kur`, `--es`, `--json`.
- **🔴 `batches.id` yarışı düzeltildi**: `nextIds()` `SELECT max(id)`+`INSERT` yerine **`counters` tablosu + `UPDATE … RETURNING`** (atomik blok). 10 paralel siparişte 9/10 → **500 UNIQUE** hatası bitti.
- **Talep no sızıntısı düzeltildi**: `/api/restoran/talep` artık `SELECT max(id)` yerine `submit()`'in döndürdüğü **kendi `batchId`**'sini kullanır (eşzamanlı restoranlar birbirinin talebini görmez).
- **D1 dayanıklılığı**: `Db.run/all/first/batch` → `dene()` ile **3 deneme + jitter'lı geri çekilme** (locked/busy/timeout/network).
- **Hata izi**: API 500'lerinde mesaj **`app_logs`**'a yazılır (Sistem → Günlükler).
- **Yeni uç**: `GET/PUT /api/yonetim/vardiya/ayar` — `vardiya_aktif`, tolerans, seçim günleri, hold/aktarım/onay süreleri artık SQL'siz.
- **Test**: e2e **489/489** (+3: eşzamanlı 4 sipariş başarılı/benzersiz/kendi paketi) · cron 15/15 · tutarlılık temiz.
- **Yük testi sonucu** (`docs/Coklu-Kullanici-Sonuc.md`): çift atama **0**, kapasite **60/60**, sipariş hatası **0**, panel p50 **282–355 ms**; ⚠️ giriş p95 **~850 ms** (2× PBKDF2), kabul p95 **950 ms**.
- **Canlı**: `52c4ec24-8ccb-45f2-8198-10821a7a4c08` · asset **v292** · `counters` tablosu canlı+staging.

## v291 — 03.12.2026 (F3-web: gerçek Web Push — VAPID + aes128gcm, sağlayıcı hesabı gerekmez)
- **`src/webpush.ts`**: VAPID **ES256 JWT** + **RFC 8291/8188 `aes128gcm`** şifreleme (WebCrypto, ek bağımlılık yok).
- **`bildirim.ts → pushGonder()`**: `platform='web'` cihazlar için gerçek gönderim; **404/410 → cihaz temizlenir**; `kanalDurumu.webpush`.
- **`Bot.send()`**: önce push, gitti ise Telegram'a **hiç** gitmez (Telegram yükü düşer) · **`drainOutbox()`** de push'u dener.
- **`POST /api/yonetim/bildirim-test`** (yönetici): hesaba test bildirimi → kanal ölçümü (push/telegram sayacı).
- **Kurye PWA**: menüde **🔔 Bildirimleri aç** → izin + `pushManager.subscribe` + abonelik `/api/cihaz`'a kaydı; `GET /api/cihaz` artık **`vapid`** anahtarını verir.
- **Env**: `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (canlıya secret olarak eklendi; yerel `.dev.vars`).
- **Test**: e2e **485/485** (+6: abonelik, VAPID/kanal, sayaç, sahte push servisine ulaşma, `aes128gcm`+`vapid t=` başlığı, **şifre çözülüp payload doğrulandı**) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `fe2e430a-baa5-485f-b598-14a342320e91` · asset **v291**.
- Not: Android Chrome PWA + iOS 16.4+ (ana ekrana eklenmiş) çalışır; **native APK/iOS için F3-native (FCM/APNs)** hâlâ hesap gerektirir.

## v290 — 03.12.2026 (F2 tamam: 15 dk erişim + rotation toleransı + CSRF)
- **Erişim token'ı 15 dk** (`loginToken` ttl), **refresh 7 gün**; istemciler 401'de bir kez `/api/refresh` deneyip isteği tekrarlar, yenileme de başarısızsa **oturum kapatılır + giriş ekranı**.
- **Rotation toleransı (120 sn)**: iptal edilmiş refresh, çoklu sekme yarışında 120 sn içinde kabul edilir; **çıkış** ise **sert iptal** (`revoked=now, expires=0`) — anında geçersiz.
- **CSRF**: `/api/refresh` `Origin` başlığı varsa aynı host olmalı → aksi hâlde **403 `bad_origin`**.
- **Test**: e2e **479/479** (+rotation grace, bozuk token 401) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `5f4f45f7-0352-49ec-bad0-564adbdf5a91` · asset **v290**.

## v289 — 03.12.2026 (F2 auth yenileme · F4 Telegram bayrağı · F5 PWA manifest)
- **F2 — oturum yenileme (rotation + iptal)**:
  - Yeni tablo **`refresh_tokens`** (`account, jti, created, expires, revoked, ua`) — canlı + staging şemasına uygulandı.
  - `POST /api/giris` artık **`refresh` (7 gün)** döndürür ve **`Set-Cookie: rt=…; HttpOnly; Secure; SameSite=Strict; Max-Age=604800`** yazar.
  - **`POST /api/refresh`**: cookie (veya gövdedeki `refresh`) → eski `jti` **iptal (rotation)** → yeni erişim + yeni refresh + yeni cookie. Geçersiz/iptal → **401** (`refresh_invalid` / `refresh_revoked`).
  - **`POST /api/cikis`**: refresh'i iptal eder, çerezi siler.
  - İstemciler (`api.js`, `restoran.js`, `kurye.js`): 401 `login_required` alınca **bir kez** `/api/refresh` deneyip isteği tekrarlar (döngü korumalı).
- **F4 — Telegram kapatma bayrağı**: `TELEGRAM_KAPALI=1` → `/webhook` **410**, `bildir()` Telegram'ı atlar, `initData` kimliği kabul edilmez (yalnız telefon+PIN). Uygulama çalışmaya devam eder.
- **F5 — PWA manifest**: `panel.webmanifest` (`/admin`) ve `restoran.webmanifest` (`/restoran`) + `panel-icon.svg`; “Ana ekrana ekle” desteği.
- **Test**: e2e **478/478** (+5 auth: refresh döner, rotation yeni token, eski refresh 401, çıkış, çıkış sonrası 401) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `706e8f2a-2f3b-4975-8bcc-341609906c57` · asset **v289** · `/`, `/kurye`, `/admin`, `/restoran`, `/vardiya`, `/saglik`, manifestler **200**.

## v288 — 03.12.2026 (F1 · Kurye PWA `/kurye` — Telegram'sız kurye arayüzü)
- **Yeni kurye PWA**: `/kurye` → `kurye.html|css|js|kurye-paket.js`, `kurye.webmanifest`, `kurye-sw.js`, `kurye-icon.svg`.
- **Giriş**: telefon + PIN (`/api/giris` → `/api/pin/dogrula`), oturum `localStorage` (`ky_login`, `ky_pin`); çıkışta temizlenir.
- **Ekranlar**: **Havuz** (kartlar: talep no, restoran, bölge, ödeme, mesafe, not; çoklu seçim → **Kabul et**) · **Paketlerim** (📏 **KM gir** → alım işaretlenir → ✅ **Teslim ettim**) · **Geçmiş + bugünkü kazanç** · **Vardiyalarım** (bu hafta + bekleme listesi + `/vardiya` bağlantısı) · **Destek** (yönetici kartları + Ara).
- **Menü**: Online / Meşgul / Offline (yumuşak blok 409 mesajı aynen gösterilir), çıkış.
- **PWA**: manifest `standalone`, service worker (kabuk önbelleği + `push`/`notificationclick` altyapısı), “Ana ekrana ekle” desteği. Giriş sonrası cihaz `/api/cihaz` ile kaydedilir (Web Push hazırlığı).
- **Test**: e2e **473/473** (+5: sayfa, `kurye.js` uçları, `kurye-paket.js` akışları, SW, manifest) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `c19297a1-6c08-444e-9886-330db0043f10` · asset **v288 (24 asset)** · `/kurye` + tüm PWA dosyaları 200.
- Plan: `docs/Telegram-Bagimsizlik-Plani.md` (F0–F5).

## v287 — 03.12.2026 (F0 · Bildirim katmanı: Telegram'dan bağımsızlaştırma)
- **Yeni `src/bildirim.ts`**: tek kapı `bildir(bot, hesap, metin)` → **push (kayıtlı cihaz) → Telegram (yedek)**. Push sağlayıcı (FCM/APNs) yapılandırılana kadar sessizce Telegram'a düşer (fail-soft, cron durmaz).
- **`devices` tablosu** (`account, platform, token, active`) + uçlar: `POST /api/cihaz` (token kaydet), `DELETE /api/cihaz`, `GET /api/cihaz` (cihazlar + `kanalDurumu`).
- **Vardiya bildirimleri** (hatırlatma · boş slot · yönetici doluluk · bekleme listesi) artık `bildir()` üzerinden → ileride push eklendiğinde kod değişmeyecek.
- **Test**: e2e **468/468** (+4: token kaydı, geçersiz platform 422, liste/kanal durumu, silme) · cron 15/15 · tutarlılık temiz.
- **Canlı**: `2d4d8bf8-62be-4ea2-947f-6a10d7c8ee5a` · canlı şemaya `devices` eklendi (82 sorgu).

## v286 — 03.12.2026 (Panel: tarayıcı popup'ı yok — tüm onaylar uygulama içi)
- **Hiçbir panelde `confirm()` / `alert()` / `prompt()` kalmadı.** Onaylar uygulama içi pencerede:
  - **Yönetici paneli**: `UI.onay(baslik, metin, etiket)` → sheet tabanlı onay (Promise). Toplu hesap durumu, hesap silme, bildirim temizleme.
  - **Vardiya editörü**: hafta yapıştır / haftayı temizle / saati sil / günü kopyala → `UI.onay`.
  - **Restoran paneli**: `RP.onay(...)` modal — paket iptali, listeyi temizle, toplu ödeme.
  - **Kurye `/vardiya`**: sheet tabanlı `onay()` — iptal/havuza bırakma.
- **Test**: e2e **464/464** (+2: tüm panel JS'lerinde popup yasağı, uygulama içi onay yardımcıları).
- **Canlı yayın**: `61bb86f9-0ba4-4003-9f69-4db8f9625067` · asset **v286**.

## v285 — 03.12.2026 (Restoran: havuza düşen kart anında kalkar)
- **Havuza At**: kart sağ panele eklenir (“HAVUZA GÖNDERİLİYOR · Talep #x-y”), **paket havuzda göründüğü an kart kalkar**; talep numarası **“Son gönderilenler”** listesinde kalır (`Havuzda → Kurye aldı`). Kurye bizden önce alırsa kart yine kalkar ve “Kurye aldı: X” bildirimi gelir.
- **QR kartı**: kod + QR + geri sayım + “Talep no: kurye okutunca atanır”; kurye okutunca kart kalkar.
- Sayfa yenilenince bekleyen kartlar korunur (`sessionStorage`); “Son gönderilenler” son 8 kayıt.
- **Canlı yayın**: `8200c87c-fc93-4faa-bb1c-a0b2c5fdd05a` · asset **v285** · e2e 462/462 · cron 15/15 · tutarlılık temiz.

## v282 — 03.12.2026 (Restoran: TEK SAYFA “Kurye Çağır”)
- **“Kurye Çağır” + “QR ile Çağır” tek sayfada birleşti** (menüde QR sekmesi kaldırıldı → 6 sayfa).
- **Sol panel (Yeni Paket)**: Bölge · Ödeme · Not + iki büyük buton → **HAVUZA AT** (yeşil) ve **KURYEYE AT (QR)**. Enter → Havuza At.
- **Sağ panel (Eklenen Paketler)**: kart ızgarası —
  - **Havuza atılan**: “HAVUZA ATILDI” rozeti + *Havuza gidiyor…* animasyonu; kurye alınca **kart kaybolur**.
  - **Kuryeye atılan (QR)**: 4 haneli kod + QR (büyütmek için tıkla) + **geri sayım**; kurye okutunca **kart kaybolur**.
  - Her kartta **İptal** (havuz → paket iptali, QR → claim iptali) + üstte **Temizle**.
- Kartlar `sessionStorage`’da tutulur (sayfa yenilenince kaybolmaz); **4 sn canlı izleme** (`paketlerim?filter=open` + `atama-durum`).
- **API**: `POST /restoran/talep` artık `packages:[{id,number}]` döndürür (paket bazlı takip için).
- `restoran-gorunum.js` yalnız QR yardımcılarına indirgendi; tek sayfa `restoran-cagir.js` (21 sürümlü asset).
- **Canlı yayın**: `9f9c0ed7-2bcf-4bc0-8894-21efd0862b46` · asset **v282** · e2e **462/462** · cron 15/15 · tutarlılık temiz.

## v279 — 02.12.2026 (Restoran: Kurye Çağır içinde QR/PIN + Sistem tam veri)
- **Kurye Çağır sayfasına “🔳 QR / PIN göster”** eklendi: aynı satırlar için 4 haneli kod + QR üretilir; kurye okutur/kodu girer, **kabul edince kart yeşile döner** (canlı izleme 4 sn), kartta **İptal** (`/restoran/atama-iptal`). QR yardımcıları ortaklaştırıldı (`RP.qrBas`, `RP.qrKartlar`, `RP.qrIzle`) — QR sekmesi de aynısını kullanıyor.
- **Sistem sayfası tamamlandı (senkron)**: Çalışma saatleri (açılış/kapanış/limit/öncelik) · Bölgeler · **Fiyatlandırma tablosu** (`tariff` + `tariff_intervals` → 0–3 … >9–10 km ve >10 km ücreti) · **10 km üzeri her km ek ücreti** · **Ödeme tipleri** · **Kurallar tam metni** (mesafeler · teslimat süresi · iptal durumları · cihaz · sabit) — hepsi `/api/sistem` ile yönetici ayarlarından.
- Küçük ekran eşiği 560 px'e çekildi (etiket/değer satırları 800 px'te bozulmuyor).
- **Test**: e2e **462/462** (Kurye Çağır QR/PIN kontrolü) · cron 15/15 · tutarlılık temiz · `tsc` temiz.
- **Canlı yayın**: `79e3d0ee-cb8a-43b2-af37-5b6f8401eb30` · asset **v279**.

## v276 — 02.12.2026 (Restoran paneli = mobil parite)
- **Web restoran paneli mobil Mini App'in tamamını kapsıyor**:
  - **Paketlerim**: 7 filtre (Tümü/Açık/Bekleyen/Yolda/Teslim/Ödenmemiş/Kapalı) + **satıra tıkla → paket kartı** (talep, kurye, bölge, ödeme, km, ücret, tüm zamanlar, notlar) + **İptal** (gerekçe seçimi + `iptal-onizleme` ile hakediş önizleme → onay).
  - **Kurye iptal bildirimleri**: `GET /restoran/iptaller` kartları + **Tamam** (`/restoran/iptal-tamam`).
  - **Rapor**: **Paket | Ödeme** sekmeleri, aralık **Bugün / Bu hafta / Bu ay / Tümü / Aralık (tarih)**, Paket sekmesinde KPI + bölge grafiği; Ödeme sekmesinde `Paket·Ödendi·Ödenmedi·Toplam` + **kurye kartları** → **kurye ödeme dökümü** (`/restoran/odemeler/kurye`) + **Tümünü ödendi** (kurye bazlı ve toplu).
  - **Sistem**: çalışma saatleri, **Bölgeler** (salt okunur), **Kurallar** (mesafeler/iptal/telefon), fiyatlandırma özeti.
  - **Profil**: hesap bilgisi + **PIN değiştir**. **Destek**: yönetici kartları.
- Menü 7 sayfa: Kurye Çağır · QR ile Çağır · Paketlerim · Rapor · Sistem · Profil · Destek (+ Yenile/Çıkış).
- Dosya ayrımı: `restoran.js` (çekirdek) · `restoran-gorunum.js` (sipariş+QR) · `restoran-paket.js` · `restoran-rapor.js` · `restoran-menu.js` (**20 sürümlü asset**).
- **Test**: e2e **461/461** · cron 15/15 · tutarlılık temiz · `tsc` temiz.
- **Canlı yayın**: `bb3bfce0-8af5-4a6f-a6cb-320194dec407` · asset **v276**.

## v275 — 02.12.2026 (Restoran web paneli)
- **Yeni sayfa** `/restoran`: restoranlar kasasındaki bilgisayardan **kurye çağırır** (Mini App ile aynı API).
- Ekranlar: **Kurye Çağır** (bölge/ödeme/not satırları, Enter ile yeni satır), **QR ile Çağır** (4 haneli kod + QR, kurye kabul edince **canlı yeşil**), **Paketlerim** (tümü/bekleyen/yolda/teslim/ödenmemiş/kapalı tablo), **Rapor** (aralık + bölge dağılımı), **Destek** (yönetici kartları + PIN değiştir).
- Giriş: telefon + PIN (yalnız restoran); ilk girişte PIN onayı otomatik; `X-Login-Token` + `X-Pin-Token`.
- Rota `cf/src/index.ts` (`no-store`) + `run_worker_first`; sürüm listesine `restoran.html/css/js/gorunum` eklendi (**17 asset**).
- QR için `vendor/qrcode.min.js` (**qrcode-generator**) kullanıldı — ilk denemede `QRCode` sanıldığı için boş çıkıyordu, düzeltildi.
- **Testler saate bağımsız hale getirildi**: `tr_yarin()` / `_tr_gun_hafta()` yardımcıları (TR hafta+ gün), gece penceresi 01:00 hücresi, `vardiya_aktif=0` başlangıç güvenliği.
- **Test**: e2e **457/457** · cron **15/15** · tutarlılık temiz · `tsc` temiz.
- **Canlı yayın**: `a6def996-48ec-4321-9b22-ac9da7e2966a` · asset **v275** · `/restoran` ve `panel.packonexpress.com/restoran` **200**.

## v273 — 01.12.2026 (`/vardiya` → uygulamaya dönüş)
- `/vardiya` başlığına **← (Uygulamaya dön)** düğmesi eklendi; **Telegram geri tuşu (Android)** de aynı davranışa bağlandı (`tg.BackButton`).
- Dönüş **`location.replace('/')`** ile yapılıyor: Mini App ana sayfası açılır, geçmişte `/vardiya` kalmadığı için geri tuşu döngüsü olmaz (ilk denemede `history.back()` aynı sayfaya dönüyordu).
- **Canlı yayın**: `e3ec1019-292d-492e-8abe-d106a7fe1812` · asset **v273**; canlıda doğrulandı (← → `/`, başlık “Kurye Paket · Kurye”).

## v271 — 01.12.2026 (Faz 2-C · Vardiya bekleme listesi)
- **Yeni tablo** `shift_waitlist(slot, courier, at, state, notified_at)` — `UNIQUE(slot,courier)`, state: `bekliyor → bildirildi → alindi` / `iptal` / `suresi_doldu`.
- **`src/vardiyabekleme.ts`**: `bekle` (yalnız **dolu** saatte, tekrar korumalı), `bekleBirak`, `beklemeDagit` (FIFO: yer açılan saatte sıradaki kuryelere Telegram bildirimi, **30 dk** geçerli, süre dolunca sıra ilerler), `bekleyenler`, `haftaBekleyenler`.
- **Kural**: **bildir + ilk gelen alır** (otomatik atama yok) — `saatSec` başarılı olunca kayıt `alindi` olur.
- **Uçlar**: `POST /api/vardiya/bekle` · `POST /api/vardiya/bekle-birak` · `POST /api/yonetim/vardiya/bekleme-dagit` · `GET /api/yonetim/vardiya/bekleyenler?slot=`. Hafta yanıtında slot başına `bekleyen` / `bekliyorum`; `benim` yanıtında `bekleme` listesi.
- **UI**: kurye `/vardiya` → dolu saatlerde **🔔 “dolu · yer açılınca haber ver”** (bekliyorsa “haber verilecek”), panelde ızgarada 🔔 rozeti ve slot panelinde **bekleme listesi** (sıra no + “haber verildi”).
- **Cron**: `beklemeDagit` dakikalık işe eklendi.
- **Test**: e2e **454/454** (+11 bekleme adımı) · cron 15/15 · tutarlılık temiz · `tsc` temiz.
- **Canlı yayın**: `1813d881-4075-4abd-9cf9-6fc5ab6056f0` · asset **v271** · canlı şemaya `shift_waitlist` eklendi (80 sorgu).

## v270 — 01.12.2026 (Faz 2-B · Telegram vardiya bildirimleri)
- **Yeni tablo** `shift_notices(kind, week_start, slot, courier, at)` — `UNIQUE(kind,week_start,slot,courier)` ile **tekrar gönderim koruması**.
- **`src/vardiyabildirim.ts`** (cron + elle):
  - **Hatırlatma**: vardiya başlangıcından **2 saat önce** kuryeye (“⏰ Vardiya hatırlatma · 01.12.26 · 20:00–21:00 · ~2 saat sonra”) + `/vardiya` bağlantısı.
  - **Boş slot**: gelecek hafta **seçime açık** ve boş saat varsa, o hafta **hiç seçim yapmamış** kuryelere tek mesaj (“📅 Gelecek hafta · N boş vardiya saati”).
  - **Yönetici uyarısı**: gelecek hafta doluluğu **%50’nin altındaysa** yöneticilere tek mesaj.
  - Yalnızca **Telegram’ı bağlı** (`tg_chat_id`) hesaplara gönderir; Telegram hatası cron’u durdurmaz (try/catch).
- **Uç**: `POST /api/yonetim/vardiya/bildirim` (elle/test tetikleme) → `{hatirlatma, bos, yonetici}`.
- **Cron**: dakikalık işe eklendi (`holdSuresiDolan → aktarimSuresiDolan → haftaDevri → vardiyaBildirimleri`).
- **Test**: e2e **443/443** (+5: slot hazır, kuryeye görünür, hatırlatma üretildi, **tekrar gönderilmiyor**, sonuç alanları) · cron 15/15 · tutarlılık temiz.
- **Canlı yayın**: `dccc1568-22c2-4154-b756-195c2463c374` · asset **v270** · canlı şemaya `shift_notices` eklendi (77 sorgu).

## v269 — 01.12.2026 (Faz 2-D · “gelmedi” rapora bağlandı)
- **Gün sonu** (`GET /api/yonetim/gun-sonu`): `ozet.gelmedi` toplamı + her kurye satırında `gelmedi` sayısı (o güne ait slotlardan). Panelde **Gelmedi** kolonu, sıfırdan büyükse ek **KPI kartı**.
- **Telegram gün sonu mesajı**: kurye satırına `⚠ N gelmedi` eki.
- **Kurye `/vardiya` → Slotlarım**: işaretli saatte **“gelmedi”** (kırmızı) rozet; `/api/vardiya/benim` yanıtına `gelmedi` bayrağı.
- **Test sağlamlaştırma**: `senaryo_vardiya` artık **yarın (Çarşamba)** üzerinde çalışıyor — saat 20:00’ye yaklaşınca aktarım penceresi testi kırılmıyor.
- **Test**: e2e **438/438** · cron **15/15** · tutarlılık temiz · `tsc` temiz.
- **Canlı yayın**: `040e6071-ba3c-472f-a6cd-b24c128b757c` · asset **v269**.

## v268 — 01.12.2026 (Faz 2 · “Gelmedi” / no-show işareti)
- **`shift_picks`**: `gelmedi`, `gelmedi_at`, `gelmedi_by` kolonları (yeni kurulumda `schema.sql`, mevcut DB'de `NEW_COLUMNS` ile otomatik).
- **Kural**: işaret yalnız **vardiya başladıktan sonra** ve yalnız **aktif seçim** için konur (`409 erken` / `409 kayit_yok`); geri alınabilir.
- **Uç**: `POST /api/yonetim/vardiya/gelmedi {slot, courier, gelmedi}` — yönetici.
- **Panel**: ızgarada işaretli saat **kırmızı** (`1/2 !`), hafta özetinde **“N gelmedi”**, slot düzenleme panelinde kurye başına **Gelmedi / İşareti kaldır** düğmesi + kırmızı rozet.
- **Test**: e2e **436/436** (+4: gelecek saate işaretlenemez, işaret konur, hafta özeti sayar, işaret kaldırılır).
- **Canlı yayın**: `79c150b2-ea44-468b-a32c-59aa397f7ff8` · asset **v268**; canlı şemada kolonlar eklendi (ensureColumns), uç 409/200 doğrulandı.

## 01.12.2026 — Canlı saha provası (vardiya + panel)
- **Vardiya yumuşak blok canlıda doğrulandı** (kurallar: `vardiya_aktif=1` geçici açıldı):
  - 13:00–14:00 slotu (kapasite 1) oluşturulup **yayınlandı**; **Erkan** aldı, **Soner** aynı saate `dolu` yanıtı aldı.
  - Erkan (vardiyada) → `POST /api/durum online` **200**; Soner (vardiyasız) → **409 `vardiya_yok`** (hem online hem `POST /api/kabul`).
  - Test sonrası **kural kapatıldı** (`vardiya_aktif=0`), test slotu silindi, hafta **Taslak**'a döndürüldü.
- **Panel canlı smoke** (`panel.packonexpress.com/admin`): giriş → Saha (3 kolon + KPI), Vardiyalar (17 slot, ızgara + hücre çerçeveleri + boş slot listesi), mobil 390 px düzen — sorunsuz.
- **Kurye sayfası canlı smoke** (`/vardiya`, 390 px): giriş + “Bu hafta henüz yayınlanmadı” **yayın kapısı** doğru çalışıyor.

## v267 — 01.12.2026 (panel. alan adı + proxy Host iletimi)
- **`panel.packonexpress.com` yayında:** DNS `AAAA panel 100::` (proxied) + Worker route `panel.packonexpress.com/*` → `kurye-proxy`. Kök istek **302 → /admin**.
- **`kurye-proxy` güncellendi** (kaynak artık repoda: `tools/kurye-proxy.js`): `X-Forwarded-Host` + `X-Forwarded-Proto` iletilir; `panel.*` kökü proxy'de de yönlendirilir (çift güvence). Kurye tarafı etkilenmedi (`/`, `/vardiya`, `/saglik` → 200).
- **Worker**: `src/index.ts` panel host kontrolü artık **`X-Forwarded-Host`** okuyor (proxy Host'u workers.dev'e çeviriyor).
- **Canlı sürüm**: `83659a74-58b8-4a83-b6d4-9d4329599fea` · asset v267.

## v267 — 30.11.2026 (Vardiya slot saatleri: yalnız TAM saat)
- **Slot ekle / saati düzenle** seçicileri artık **tam saat** (00:00, 01:00 … 23:00) — `09:15 / 09:30 / 09:45` gibi değerler kaldırıldı. Bitiş için **24:00 (gece yarısı)** seçeneği eklendi.
- **Sunucu doğrulaması**: `POST /yonetim/vardiya/slot` ve `PATCH …/slot` artık tam saat olmayan değeri **422 `tam_saat`** ile reddeder (UI atlansa bile veri kirlenmez).
- **Canlı yayın**: `628e0103-8e23-4937-9799-cd3156ee2780` · asset **v267** · e2e **432/432**.

## v266 — 30.11.2026 (Panel · Vardiya seçim ve ızgara vurgusu)
- **Slot ekle** panelinde seçim artık **belirgin**: `Hafta içi / Hafta sonu / Tümü / Manuel` düğmelerinde **aktif seçim** amber zemin + çerçeve + **✓**; gün çipleri de aynı vurguyu alıyor (manuel dokunuşta mod otomatik “Manuel”).
- **Vardiya ızgarası**: hücreler artık belirgin — boş slot `#1c2229` zemin + `#4d5866` çerçeve, kısmi **amber** (`#b08f33` çerçeve), dolu **yeşil** (`#5aa877` çerçeve); boş saat `–` soluk ama görünür, saat dışı `·` pasif. Hücre yazısı 12 px/500.
- **Canlı yayın**: `210871ac-2ca6-454b-9582-95361baf3ce4` · asset **v266** (staging + canlı smoke 200).

## v264 — YAYIN — 30.11.2026
- **Canlı sürüm**: `04df87ee-455e-4813-b1d8-ac0965efaef8` · asset **v264** · `https://kurye.packonexpress.com`
- Smoke: `/` `/admin` `/vardiya` `/saglik` `/vardiya.js` `/admin-vardiya.js` → **200** · HTML `no-store` · sağlık `{accounts:16}`
- **Şema** canlı + staging D1'e uygulandı: `shift_hours/slots/picks/transfers/holds/pool` (staging'de `cancel_notices.target` kolonu eksikti → ALTER ile düzeltildi, sonra şema geçti).
- **`vardiya_aktif = 0`** (kural kapalı) — plan yayınlanınca açılacak (`docs/Vardiya.md §6`).

## v264 — 30.11.2026 (Yönetici Mini App: salt okunur + panele geçiş)
- Mini App'te yönetici hesabı artık **otomatik yönlendirme yerine** özet ekranı görür: bugünkü paket/teslim/iptal, kurye durumu (online/meşgul/offline), havuzda bekleyen, geciken, ödenmeyen tutar — **salt okunur**.
- İki düğme: **🖥 Yönetim panelini aç** (`/admin`) ve **📅 Vardiya sayfası** (`/vardiya`). Yazma işlemleri Mini App'te yok; panelde.
- Sürüm `v264`.

## v263 — 30.11.2026 (Vardiya · V6: kısa rezervasyon / hold + kapasite yarışı testi)
- **Yeni model (onaylı): hibrit** — seçim serbest, **onay ekranında** `vardiya_hold_dk` (**180 sn**) boyunca saatler kuryeye **ayrılır**; diğer kuryeler o saati **dolu** görür. Süre dolunca kilit kendiliğinden kalkar (hayalet blok yok).
- **Yeni tablo** `shift_holds` (`slot`, `courier`, `expires`, `state`: `aktif/onaylandi/birakildi/doldu`, `UNIQUE(slot,courier)`). Kapasite muhasebesi artık **picks + aktif hold**.
- **Uçlar**: `POST /api/vardiya/tut` (kısmi: `tutulan/dolan/atlanan`, kota `vardiya_hold_max`=6), `POST /api/vardiya/onayla` (hold → kalıcı atama, atomik), `POST /api/vardiya/hold-birak`; `/vardiya/durum` → `hold_dk/hold_max`, `/vardiya/benim` → `holdlar`.
- **UI (`/vardiya`)**: “Seçilenleri ekle” → **rezervasyon ekranı** (geri sayım), **Onayla** / **Vazgeç (bırak)**; dolan saatler listede gösterilir.
- **Cron**: `holdSuresiDolan` (süresi geçen kilitler kapanır) + aktarım süresi + hafta devri.
- **Yeni test** `tests-e2e/vardiya-yaris.py` — **13/13**: 20 kurye eşzamanlı kilit → **tam 5 kilit** (kapasite), 15'i `dolan`; onayda **atama = kapasite**; doğrudan seçim dolu slota giremez; **TTL** dolan kilit kapasiteyi bırakır ve başka kurye alabilir.
- e2e **432/432** · cron **15/15** · yarış **13/13** · tutarlılık temiz · `tsc` temiz · sürüm `v263`.

## v262b — 30.11.2026 (Vardiya · V5: uçtan uca test + doküman)
- **Yeni e2e senaryosu** `VARDİYA · UÇTAN UCA`: slot ekle (2 hücre) → pencere dışı saat **atlanır** → hafta kartı → yayınla → kurye görür → **kapasite yarışı** (`dolu`) → **aktarım + kabul** (sahiplik değişir) → **havuza bırak** (kalan artar, havuz kaydı) → **yeniden seçim** → kapasite artır/ikinci kurye → **kapasite doluluğun altına inmez** (409) → temizlik.
- **`docs/Vardiya.md`**: veri modeli, ayarlar (`vardiya_*`), tüm kurallar (atomik seçim, pencere, aktarım, havuz, **yumuşak blok ±30 dk**), uç listesi, kullanım akışları, **`vardiya_aktif` açma prosedürü**, test/doğrulama ve Faz 2 sınırları.
- **Test**: e2e **432/432** (+17 uçtan uca adım) · cron **15/15** · tutarlılık temiz · `tsc` temiz.

## v262 — 30.11.2026 (Vardiya · V4: yumuşak blok + cron + Mini App)
- **Yumuşak blok** (`vardiyaEngel`): `vardiya_aktif` **kapalıyken kural uygulanmaz**; açıkken kurye **yalnız vardiya saatinde (±30 dk tolerans)** online olabilir ve paket alabilir. Vardiya yeni bittiyse **toparlanma** modu: yeni paket yok, teslim serbest.
- **Zorlanan uçlar**: `POST /api/durum` (`status:"online"` → 409 `vardiya_yok` / `vardiya_toparlanma`), `POST /api/kabul` ve `POST /api/atama/:id/kabul` (aynı kod). `GET /api/durum` yanıtına **`vardiya`** bloğu eklendi (Mini App bandı besler).
- **Cron** (dakikalık iş): **aktarım süresi dolumu** (`suresi_doldu`) + **hafta devri** (gelecek hafta boşsa bu haftanın slot yapısı kopyalanır, `yayin=0`). Panelden elle: `POST /api/yonetim/vardiya/devri`.
- **Mini App (kurye)**: Havuz ekranında **VARDİYA bandı** — “Bu saatte vardiyanız yok …” + **📅 Vardiya sayfası** düğmesi; menüye **Vardiyalarım**; durum değiştirme reddedilirse “Vardiya gerekli” sheet’i (sayfaya götürür).
- **Test**: e2e **415/415** (+6: blok 409, blok kodu, paket alma 409, `/durum` vardiya bloğu, kural kapalıyken serbest, hafta devri) · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v262`.

## v261 — 30.11.2026 (Vardiya · V3: kurye `/vardiya` sayfası)
- **Yeni sayfa** `cf/public/vardiya.html` + `vardiya.css` + `vardiya.js` (mobil öncelikli koyu tema, `?v=261`).
- **Rota**: `/vardiya` Worker'dan servis edilir (`no-store`), `run_worker_first` listesine eklendi (prod + staging). `tools/surum-kontrol.py` artık `vardiya.html` + `vardiya.css/js` dosyalarını da mühürler (14 asset).
- **Giriş**: telefon + 4 hane PIN → `/api/giris`; yalnız `kurye` rolü; token `localStorage.loginToken` (Mini App ile aynı). Oturum düşerse giriş ekranı.
- **Boş Slotlar**: yalnız **yayınlanmış** ve **seçime açık** hafta; gün × saat kartları, `kalan yer` sayısı, çoklu seçim → onay → `POST /vardiya/sec` (doldu/pencere atlananlar bildirilir).
- **Slotlarım**: bu/gelecek hafta onaylı vardiyalar; çoklu seçim → **İptal / Havuza bırak / Kuryeye aktar** (aktarımda uygun kurye listesi, 15 dk bilgisi).
- **Aktarımlar**: gelen talepler (**kapanmayan onay ekranı + geri sayım**, kabul/red), gönderdiklerim (**geri çek**), **havuza bırakılanlar**; sekmede bekleyen talep sayacı; 45 sn otomatik yenileme.
- **Başlık çipi**: `● vardiyada / ● toparlanma / ● vardiya yok`.
- **Test**: e2e **409/409** (+2: sayfa servisi, JS akışları) · cron **15/15** · tutarlılık temiz · `tsc` temiz.

## v260 — 30.11.2026 (Vardiya · V2: panel “Vardiyalar” editörü)
- **Panel menüsü**: OPERASYON → **Vardiyalar**; sayfa `admin-vardiya.js` modülünde (admin.js ~2000 satır sınırında kalsın).
- **Hafta gezinme**: `‹ ›` + **Bu hafta** · hafta etiketi (`30 Kasım–6 Aralık`, ay geçişinde iki ay) · ISO hafta no · **Yayınlandı/Taslak** çipi + tek tuşla yayınla.
- **Saat ızgarası** (gün × saat, hücre = 1 saat): `dolu/kapasite`, renk kodu (boş/kısmi/dolu), çalışma saati dışı `·` pasif. Boş hücreye tıkla → o saate slot ekle; dolu hücreye tıkla → **düzenle** (gün/saat/kapasite + “kim seçti” + sil).
- **Slot ekle**: gün seçimi (Hafta içi / Hafta sonu / Tümü / Manuel), başlangıç–bitiş (15 dk adımlı), saat başına adet (1–20), canlı özet (“N gün × N saat”).
- **Çalışma saatleri**: 7 gün açılış/kapanış + **gece penceresi** etiketi; kaydedince ızgara ekseni yeniden hesaplanır.
- **Hafta kopyala / Yapıştır** (pano `localStorage`, onaylı; kurye atamaları temizlenir) · **Günü kopyala** (çoklu hedef, onaylı) · **Temizle** · **Boş slotlar** listesi (ilk 40).
- **Test**: e2e **407/407** (+3 panel kontrolü) · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v260` (12 sürümlü asset).

## v258b — 30.11.2026 (Vardiya · V1b: API uçları + e2e)
- **Yönetici uçları**: `GET /api/yonetim/vardiya?week=` (hafta ızgarası + çalışma saatleri + ayarlar) · `/vardiya/haftalar` (7 hafta kartı) · `POST /vardiya/slot` (aralık → saat hücreleri) · `PATCH /vardiya/slot` (saat/kapasite, dolu kontrolü) · `DELETE /vardiya/slot` · `/vardiya/gun-kopya` · `/vardiya/hafta-kopya` · `/vardiya/hafta-temizle` · `/vardiya/yayin` · `GET|POST /vardiya/saatler` · `POST /vardiya/devri`.
- **Kurye uçları**: `GET /api/vardiya/durum` (kural, tolerans, seçim penceresi) · `/vardiya/hafta` (yalnız **yayınlanmış** hafta; “kim seçti” gizli, `kalan/benim`) · `/vardiya/benim` (seçimler + aktarımlar + havuz kaydı) · `POST /vardiya/sec` (atomik, çoklu) · `/vardiya/birak` (iptal/havuz) · `/vardiya/aktarim` + `/aktarim/kuryeler` + `/aktarim/karar` + `/aktarim/geri-cek`.
- **Test**: e2e **404/404** (+29 vardiya adımı): saat kaydı, hücre üretimi (20:00–23:00 × 2 → 3 hücre), kapasite güncelleme, **yayın kapısı** (taslak hafta kuryeye gizli), atomik seçim + tekrar koruması, hedef dolu → teklif yok, havuza bırakma (kalan artar), **aktarım kabul/red**, gün/hafta kopya, hafta temizleme, restoran 403. cron **15/15** · tutarlılık temiz · `tsc` temiz.

## v258 — 30.11.2026 (Vardiya · V1a: şema + domain)
- **Yeni tablolar**: `shift_hours` (gün bazlı açılış/kapanış), `shift_slots` (hafta + gün + **1 saatlik hücre** + kapasite + yayın), `shift_picks` (kurye ataması; `UNIQUE(slot,courier)`), `shift_transfers` (teklif/karar/süre), `shift_pool` (havuza bırakma kaydı).
- **`src/vardiya.ts`**: TR (+03:00) zaman, Pazartesi hafta başı, ISO hafta no, `gg.aa.yy`, çalışma saatleri oku/kaydet, **gece penceresi** (kapanış ≤ açılış), hücre üretimi (`07:00–10:00` → 3 hücre).
- **`src/vardiyaatama.ts`**: hafta ızgarası (dolu + kurye adları), slot ekle/düzenle/sil, gün ve hafta kopyalama, hafta temizleme, yayınla, seçim penceresi (bu hafta + gelecek hafta Cmt–Paz), **atomik seçim** (`INSERT … SELECT … WHERE dolu < kapasite`), bırakma (iptal/havuz).
- **`src/vardiyaaktarim.ts`**: aktarım teklifi (1 saat kuralı, hedef dolu kontrolü, tek bekleyen teklif), kabul/red (önce bırak → sonra yaz, hata olursa geri al), geri çekme, süre dolumu, **`vardiyaDurumu`** (yumuşak blok için ±tolerans) ve hafta devri.
- **`db.ts`**: `vardiya_aktif=0` (kural kapalı başlar) · `vardiya_tolerans_dk=30` · `vardiya_secim_gunleri=5,6` · `vardiya_aktarim_dk=60` · `vardiya_onay_dk=15` + `shift_hours` tohumu (hafta içi 07–23, hafta sonu 10–23).
- **Durum**: yalnız şema + domain (API/UI V1b–V3'te). `tsc` temiz.

## v257 — 30.11.2026 (Yönetim Paneli · P1-F: Sistem/Profil/Bakım düzeni)
- **Sistem → Fiyatlandırma** iki kolon: solda taban ücret + 10 km ek ücreti + Kaydet, sağda **km aralıkları 3 kolonluk ızgara** (geniş ekranda satır kaybı bitti).
- **Sistem/Kurallar/Bölgeler/Tanılama/Logs** form alanları 34 px, etiket 11 px, odak kenarlığı tema rengi.
- **Profil**: yönetici kartları tema (avatar `#1e2a22` + yeşil harf, `Ara` düğmesi ince kenarlıklı), “siz/pasif” rozetleri sade.
- **Bakım/Yedek**: bakım anahtarı, zaman dönüşü butonları ve GitHub yedek satırları koyu temada; `.g` (yeşil) butonlar koyu birincil stile bağlandı.
- **Bilgi**: anahtar/değer satırları 1000 px ile sınırlandı (değerler ekranın ucuna kaçmıyor).
- **Test**: e2e **375/375** · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v257`.

## v253 — 30.11.2026 (Yönetim Paneli · P1-E: kısayollar + panel host)
- **Klavye kısayolları**: `/` arama · `g` + `s/k/r/o/m/v/y/b/i/p` sayfa geçişi (Saha, Kuryeler, Restoranlar, Ödemeler, Mesaj, Raporlar, Sistem, Bakım, Bilgi, Profil) · `Esc` çekmece/sheet kapat.
- **`panel.<alan>` host'u**: `panel.*` üzerinden gelen `/`, `/index.html`, `/app` istekleri **302 → `/admin`** (Mini App kapalı, panel açık). Yerel doğrulama: `Host: panel.packonexpress.com` → 302.
- **`docs/Yonetim-Paneli.md`**: panel mimarisi, giriş/token modeli, kabuk, kısayollar, dosya haritası ve `panel.` etkinleştirme adımları (DNS + Worker route → yayın adımında).
- **Test**: e2e **375/375** (+2: kısayol varlığı, panel host yönlendirmesi) · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v253`.

## v252 — 30.11.2026 (Yönetim Paneli · P1-D: Raporlar)
- **Aralık seçici**: `Bugün · Bu hafta · Bu ay · Tümü · Aralık (tarih aralığı)` — TR gün sınırları (`03:00 UTC = 00:00 TR`), hafta **Pazartesi** başlar.
- **`GET /api/yonetim/rapor`** artık `range=today|week|month|all|custom` + `from`/`to` kabul ediyor; yanıt **`ozet`** (paket · teslim · iptal · km · hakediş · ödenen · ödenmeyen), **`bolgeler`** (adet/km/tutar), kurye satırında **km + hakediş** eklendi. `date` parametresi geriye dönük uyumlu.
- **Rapor ekranı (panel)**: 7 KPI şeridi, **bölge yatay çubuk grafiği** (1. sıra yeşil), **Genel/Kurye/Restoran** sekmeleri — kurye tablosu (ilk kabul · son teslim · kabul · teslim · km · hakediş), restoran tablosu; **CSV** (sekmeye göre).
- **Test**: e2e **373/373** (+8: today/week/month/custom/all aralık ve özet kontrolleri) · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v252`.

## v251 — 30.11.2026 (Yönetim Paneli · P1-C: Saha 3 kolon + sağ drawer)
- **Saha** geniş ekranda **3 kolon**: `Geciken · Havuzda bekleyen · Kurye durumu`; her kolon kenarlıklı, kendi içinde kaydırmalı (`max-height:56vh`). 1100 px altında tek kolona döner.
- **Satıra tıkla → sağ drawer**: sipariş kartı masaüstünde sağdan açılan panel (440 px, tam yükseklik); mobilde alt sheet aynı kaldı.
- **Yeni uç** `GET /api/yonetim/siparis?id=` → tek paket DTO (kart bug'ı düzeldi: eski kod yalnız *bugünün* listesinde arıyordu, geçmiş paketler açılmıyordu).
- **Sheet/drawer teması**: butonlar, bölge çipi (`Uskudar`), alan etiketleri ve “Çıkış” koyu palete alındı; `--on` koyu metin (dolu çiplerde okunur).
- **Test**: e2e **365/365** (2 yeni: tek sipariş ucu + yetki) · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm `v251`.

## v247 — 30.11.2026 (Yönetim Paneli · P1-B: masaüstü tablolar + toplu işlem + CSV)
- **Kuryeler** ve **Restoranlar** masaüstünde **tablo** (mobilde kart görünümü korunur, `d-desk`/`d-mob` + 900 px eşiği): sıralanabilir başlıklar (▲▼), durum/haplı rozetler, satır içi işlem (Düzenle · Aktif/Pasif · Paketler · ☎).
- **Toplu işlem**: satır seçimi + `Tümünü seç` → `N seçili` çubuğu → tek onayla Aktif/Pasif (her hesap için `POST /yonetim/hesap`).
- **CSV dışa aktarma** (Excel uyumlu: BOM + noktalı virgül): Kuryeler, Restoranlar, Ödemeler.
- **Ödemeler**: koyu temalı tablo, gruplama (Restorana/Kuryeye göre), “Tümünü ödendi işaretle” butonu tema sınıfına alındı.
- Filtre çubuğu tema dili: 32 px input/select, sağa yaslı CSV, seçili filtre düğmesi vurgulu.
- **Test**: e2e **362/362** · cron **15/15** · tutarlılık temiz · `tsc` temiz · sürüm sigortası `v247`.

## v245 — 30.11.2026 (Yönetim Paneli · P1-A: tema + kabuk + giriş)
- **Yeni tema** `cf/public/adm.css`: koyu palet (`#0f1113` zemin · `#17191c` kart · `#23272b/#2a2f34` kenarlık · vurgu `#8fc79a`), 13 px gövde, **kalın yazı yok (≤500)**, 8 px kart / 6 px buton köşesi, gölge yok. Kaynak: `files/Saha-Paneli-Tema-Ozellikleri.md` + `files/Saha-Yonetim-Paneli.html`.
- **Kabuk**: kalıcı sol menü (220 px / daralt 56 px, gruplu **SAHA · OPERASYON · SİSTEM**), **sticky üst bar** (hamburger · marka · arama · `18 online` · `Havuz N` · mod · kullanıcı). Mobilde menü çekmece + scrim.
- **Giriş ekranı** (`cf/public/adm-login.js`): telefon + 4 haneli PIN → `/api/giris` → yalnız `role=yonetici` kabul; token `localStorage.loginToken` (Mini App ile aynı). Oturum geçersizse otomatik giriş ekranı; **Çıkış** token'ı temizler.
- **Tema uyarlaması**: mevcut ekranlar (Saha, Kuryeler, Ödemeler…) koyu palete geçti — KPI etiket üstte/18 px, segment seçiciler ince kenarlıklı, ikon butonlar 32 px (mobilde 44 px), mobilde KPI 2 sütun, üst bar araması ≤700 px gizli.
- **Sürüm sigortası**: `adm.css` + `adm-login.js` `SURUMLU` listesine eklendi, asset **v245** mühürlü.
- **Test**: e2e **362/362** (menü/FAB beklentileri yeni kabuğa göre güncellendi) · cron **15/15** · tutarlılık temiz · `tsc` temiz.

## Bot kimliği — 29.11.2026 (kod sürümü değişmedi)
- Bot **görünen adı**: “Kurye Paket” → **“Kurye Paket Servis”** (BotFather `/setname`).
- **Username değişmedi**: `@YunusKuryePilot_4862_bot`. Telegram bot username düzenlemesini BotFather'dan kaldırdı (`Edit Bot` menüsünde yalnız Name/About/Description/Botpic/Commands/Privacy var) → değişiklik için @BotSupport ya da yeni bot + kullanıcı geçişi gerekir. Linkler bu yüzden aynı kaldı.

## v240 — 29.11.2026
- Tanıtım mesajına **düz sohbet linki** (`t.me/<bot>`) + “Başlat → sağ alttaki Kurye düğmesi” yedeği (Telegram Web/Desktop `?startapp=` ile Mini App açmıyor — platform sınırı).
- `/start` yanıtı artık **inline `web_app` düğmesi** (“Kurye Paket · Uygulamayı Aç”) gönderiyor → mobil + Web/Desktop'ta tek dokunuşla açılır.

## v238 — 29.11.2026
- Tanıtım mesajına **yetenek rehberi** eklendi: her menü maddesi kısa açıklamayla (restoran: Sipariş Ekle / Paketlerim / Rapor + Menü alt kalemleri; kurye: Havuz / Açık Paketler kart aksiyonları / Geçmiş / Durum kuralı). Başlıklar görsellerdeki gibi Title Case.

## v237 — 29.11.2026
- **Kayıt sonrası tanıtım mesajı**: `POST /yonetim/kullanici` rol bazlı hazır metin döner — 1) Telegram kurulumu (Android `…&hl=tr` / iPhone `…?l=tr`), 2) botu aç + **Başlat** (`t.me/<bot>?startapp=login`), 3) telefon + PIN (“Menü → Profil → PIN”), ardından rolün menü özeti.
- Yönetici panelinde kayıt sonrası **mesaj önizlemesi + “Mesajı Kopyala”** ve bağlantı kopyalama.

## v236 — 29.11.2026
- **Sipariş Ekle kompakt düzen**: bölge/ödeme satırları **34 px** (etiket solda, seçici sağda), not alanı **tek satır dashed** input, **+ Paket Ekle** 40 px.
- Eklenen paketler **çip satırı**: bölge çipi + **renkli ödeme çipi** (Nakit amber · Kart mavi · Online yeşil · Yemek Çeki mor · diğer gri) + **✕ sil** + altında ⚡not → tek ekranda daha çok satır görünür.

## v234 — 29.11.2026
- **Kritik düzeltme:** restoran “Kurye siparişi iptal etti” kartı hiç açılmıyordu — izleyici `/api/durum` yoklamasına bağlıydı (restoran sekmelerinde çalışmaz) ve `boot()` yolu `startSession()` çağırmıyordu. Artık **bağımsız 25 sn izleyici** + boot'ta başlatma; kart Paketlerim/Rapor açılışında ve görünürlük değişiminde de kontrol edilir.

## v231 — 29.11.2026
- **Kurye iptali → restoran bildirimi**: kurye paketi iptal ettiğinde restoran panelinde kart çıkar (“Kurye siparişi iptal etti · geçen süre · kurye hakedişi · neden”), TAMAM'a basılana kadar kalır. `cancel_notices` hedef kolonları (`target`, `target_role`) + `GET /api/restoran/iptaller`, `POST /api/restoran/iptal-tamam`.
- **İptal eden kimliği düzeltmesi**: DTO'da savunmalı türetme — `cancelled_by == courier` ise rol **her zaman `kurye`**, ad kurye adı. Kartta **rozet** (KURYE/RESTORAN/YÖNETİCİ) ile gösterilir.

## v229 — 29.11.2026
- **Tek kart görünümü (parite):** ortak `pkFields()` üreticisi — kurye, restoran ve yönetici aynı alan setini görür: *Sipariş no · Yetkili · Oluşturma · Kabul · Alım · Teslim · İptal · İptal eden · Durum · Hakediş · Restoran konumu · Restoran notu · Kurye notu*.
- Yönetici kartındaki mükerrer alanlar (Restoran · Bölge · Ödeme · Mesafe · Paket ücreti) kaldırıldı — bunlar header'da zaten var.

## v228 — 29.11.2026 (acil)
- **Kritik düzeltme:** `yoklamaGecikme()` `boot()` içinde tanımlıydı; `pinGate` çağırınca **“yoklamaGecikme is not defined”** → Mini App “Bağlantı kurulamadı”. Fonksiyon modül kapsamına alındı.
- e2e'ye **statik kapsam testi**: `^  function yoklamaGecikme(` tam 1 kez bulunmalı.

## v227 — 29.11.2026
- **Aktarım akışı (parite)**: hedef kuryeye **detaylı HTML teklif** (restoran, bölge, ödeme, sipariş no, geçerlilik süresi); kabul edilince **gönderene bildirim**; süresi geçen teklifler cron'da silinir ve gönderene “zaman aşımı” mesajı gider.
- **Telegram 429**: `retry_after` değeri kuyrukta (`notify_outbox.next_at`) ve drain döngüsünde öncelikli — sabit üstel geri çekilme yerine sunucunun söylediği süre.

## v226 — 29.11.2026
- **Zamana dönüş (Time Travel) panelde**: 1/3/5/10/15/30 dk + belirli an → `zaman-yolculugu.yml` (güvenlik yedeği → bakım → `d1 time-travel restore` → smoke → Telegram). Onay: `ZAMANA-DON`. **Gerçek prova başarılı** (TT öncesi yazılan satır geri sarmada silindi).
- **Yedek saklama sayısı**: `settings.yedek_sakla` (3–30, varsayılan **5**) — panelden ayarlanır, yedek workflow'u her çalışmada okur.

## v224 — 29.11.2026
- **Gerçek geri yükleme provası başarılı** (panelden, ~1 dk): güvenlik yedeği → bakım modu → **FK-güvenli DROP sırası** → import → bakım kapat → smoke → Telegram.
- Bakım modunda `/api/giris`, `/api/oturum`, `/api/yonetim/bakim`, `/api/yonetim/yedek*` açık (yönetici kapatabilsin / ilerlemeyi görebilsin).
- `sqlite_sequence` DROP edilmez, `DELETE` ile sıfırlanır.

## v221 — 29.11.2026
- Geri yükleme UX: bakım kapalıyken **“Önce bakım modu açılmalı”** açıklaması + tek dokunuşla bakımı açıp devam etme. Onay butonu, `GERI-YUKLE` yazılana kadar pasif (hatalı onay toast'ı kaldırıldı).

## v220 — 29.11.2026
- **Yedekten geri yükleme (panel)**: Bakım/Yedek → son **6** yedek → **Geri yükle** → onay metni → GitHub Actions (`geri-yukle.yml`): güvenlik yedeği → bakım modu → tabloları DROP → `d1 execute --file` → smoke → Telegram bildirimi.
- Worker uçları: `GET /api/yonetim/yedekler` · `GET /api/yonetim/yedek/durum` · `POST /api/yonetim/yedek/geri-yukle` (bakım modu zorunlu).

## v219 — 29.11.2026
- **Bilgi sayfası** (hamburger menü): sistem haritası — alan adları, Worker/D1 kimlikleri, staging, bot, depolar, secret **adları**, limitler, bağımlılıklar, geri dönüş yolları.
- **Bakım/Yedek sayfası**: iki sekme (Yedekler · Bilgi) + **bakım modu aç/kapa** (D1 `settings.maintenance`, 5 sn önbellek; anahtar ucu bakımda erişilebilir).

## yedek altyapısı — 29.11.2026 (kod sürümü değişmedi)
- **Otomatik yedek günde 3** (03:00 · 11:00 · 19:00 TR): D1 export → **`packonexpress/Telegram-App--kurye-yedek`** (ayrı private GitHub hesabı, son 30 dosya) + artifact (90 gün) + Release.
- `tools/yedek.sh`: ikinci depoya Contents API ile yükleme + saklama temizliği · `docs/Yedek-ve-Geri-Yukleme.md`.
- VPS ve şifreleme **iptal** (kullanıcı kararı).

## v217 — 29.11.2026
- **İndeksler**: `packages_odeme(delivered_at, payment_received)` ve `package_events_at(at)` — ödeme/tahsilat taramaları ve budama artık indeksten.
- **Budama (cron)**: 90 günden eski `package_events` + `app_logs`, 2 günden eski `idempotency`, 30 günden eski `dead` bildirim kuyruğu silinir (saatte 1).
- **Kota raporu**: `GET /api/yonetim/kota` + `tools/kota-raporu.py` (tablo hacimleri, son 7 gün, kuyruk sağlığı, eşik uyarıları).
- **Adaptif yoklama**: iş varken **10 sn**, boşta **30 sn** (jitter ±%20), sekme gizli → dur.
- **Minify**: ölçüldü (153 → 109 KB, %29) ancak **uygulanmadı** — immutable cache + hata ayıklama dengesi.

## v216 — 29.11.2026
- **Bakım modu**: `MAINTENANCE=1` → `/api/*` 503 (`code: maintenance`), HTML/asset açık, `/saglik` `{maintenance:true}`; Mini App “🛠 Kısa bakım” ekranı + “Tekrar dene”. İstemci eylem kuyruğu korunur (iş kaybı yok).
- **İzleme**: 10 dk → **5 dk** · yeni **yedek tazeliği** job'u (son artifact > 26 saat → Telegram).
- **Kesintisiz saha (v215)**: `tools/geri-yukle.sh` (export/import tatbikatı, **RTO ≈ 18 sn**) · Time Travel doğrulama · `docs/Kesinti-Runbook.md`.

## v214 — 28.11.2026
- **Toplu “ödendi” işaretleme**: restoran kurye ödeme dökümünde ve yönetici Ödemeler sayfasında tek dokunuş (onay pencereli). `POST /api/restoran/odeme` (kendi paketleri; kurye/aralık/seçim) · `POST /api/yonetim/odeme` (global). Yalnız ödenmemiş + ödeme konusu (teslim + iptal hakedişi) işaretlenir; tekrar çağrı zararsız.

## v213 — 28.11.2026
- **Kurallar → İptal durumları** metnine **paket iptali + 10 dk hakediş** kuralları eklendi (alınmadı 0 · <10 dk 0 · 10+ dk taban ücret · kurye/müşteri kapıda iptali tam hakediş). Yönetici düzenleyebilir; hakediş yine koddan (`ops.cancelEarning`) hesaplanır.

## v212 — 28.11.2026
- **İptal hakedişi ödeme tabanına girdi**: iptal olup hakedişi olan paketler restoran ödeme özetinde (`iptal_hakedis`, `iptal_hakedis_tl`), kurye ödeme dökümünde (`tur: iptal`) ve kurye kazanç toplamında (`iptal_adet`, `iptal_tl`) sayılıyor; `rapor.ciro_tl` aynı tabanı kullanıyor.
- Kurye **“ödenmeyen”** listesi tüm restoranları kapsar; restoran raporu yalnız kendi paketlerini gösterir → döküm sayfasına bu not eklendi.

## v211 — 28.11.2026
- **Rapor filtreleri**: `⚙ Filtre` çubuğu (seçili aralık + ✕ + ↻) · filtre sheet: **Bugün / Bu hafta / Bu ay / Tüm zamanlar / Aralık seç** · `range=week|month|custom` (`from`/`to`).
- **Ödeme sekmesi**: kurye satırları kart oldu (ad · `x/y ödendi` · `N ödenmedi · TL`) · satıra dokun → **kurye ödeme dökümü** (kartlar + Ödenmeyen/Tümü + paket listesi) · `GET /restoran/odemeler/kurye`.

## v209 — 28.11.2026
- Ödeme tipi **“Ödendi” → “Online”** (canlı veri migrate edildi).
- **Paket/Km** artık **toplam km / toplam paket** (km girilmemiş paketler de paydaya dahil).
- Ödeme raporu: **Paket = Teslim + İptal (+Açık)** ve **Ödendi + Ödenmedi = Teslim**; kurye satırında **kaç paket + toplam tutar + “Alacak X TL”**.
- `/api/restoran/odemeler` → kurye başına `kalan_tutar`, `odenmeyen` alanları.

## v207 — 28.11.2026
- **Saha ekranı**: yönetici menüsünde **Anasayfa → Saha**; **Canlı saha** (kurye on/meşgul/off, havuz, geciken, ödenmeyen, günün paket/teslim/iptal/hakediş, 3 liste) + **Gün sonu** (manuel özet, kurye bazlı tablo, bölge dağılımı, Telegram'a gönder). Uçlar: `/api/yonetim/saha`, `/api/yonetim/gun-sonu`.

## v205 — 28.11.2026
- Yayın prosedürü: **staging ortamı** (`telegram-kurye-botu-staging` + `kurye-db-staging`), `tools/yayin.sh` (kalite kapısı → staging smoke → canlı smoke), rollback provası yapıldı.

## v204 — 27.11.2026
- **Cacheleme**: sürümlü asset'ler `immutable`, HTML/API `no-store`; `tools/surum-kontrol.py` sürüm sigortası; `docs/Cacheleme.md`.
- **Test turu**: `tests-e2e/cron.py` (cron akışları), `tests-e2e/yogun.py` (yoğun saat), `tools/tutarlilik.py` (6 invaryant), MUTABAKAT senaryosu.
- **Düzeltmeler (sahada bulundu)**: (a) süresi geçen `assign_codes` hiç kapanmıyordu → kod havuzu kirleniyordu; (b) havuz 100+ pakette `too many SQL variables` → 500; (c) toplu kabulde boş dönme (paket kaçırma).

## v194–v203 — 27.11.2026
- Rapor: **Paket/Ödeme** sekmeleri; süre kartları kaldırıldı; **bölge çubuk grafiği**; Genel = Son 30 gün / Tüm zamanlar; `↻` yenile.
- **Destek**: yönetici Profil → **Yöneticiler/Şifre** (yönetici ekleme); restoran/kurye menüsünde **☎ Destek** sayfası.
- **Bölgeler**: yönetici **Sistem → Bölgeler** (otomatik kayıt + silme onayı); restoran/kurye salt okunur senkron.

## v188–v193 — 27.11.2026
- Sipariş kartı ortak `pkHeader`: ÖDEME/BÖLGE çipleri + MESAFE/ÜCRET/KURYE kutuları; restoran Paketlerim kartı yenilendi.

## v168–v181 — 27.11.2026
- Konum & harita: `📍 Haritada aç` (saf https), admin restoran konum alanı (`parseKonum`), mavi kesikli kutu; harita "aç" butonu kaldırıldı.

## v147–v163 — 27.11.2026
- QR/PIN ile kurye atama (atomik sahiplenme, benzersiz 4 hane, 30 dk kilit), QR kabul geri bildirimi + 5 sn geri sayım, iptal bildirimi + hakediş.

## v135–v141 — 27.11.2026
- Performans Faz A–E: D1 retry, idempotency, eylem kuyruğu, tek uç `/api/durum`, `notify_outbox`, `ensureSeeds`/`ensureColumns` optimizasyonu (p50 1,13 s → 0,14 s).
- Kritik düzeltme: yoklama `POST /api/durum` olmuştu → kurye çevrimdışı görünüyordu (`GET /api/durum` ayrıldı).
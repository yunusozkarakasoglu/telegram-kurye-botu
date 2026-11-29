# Kurye Paket — Sistem Raporu

> Restoran → kurye paket operasyonunu **tek uygulamada** yürüten sistem.
> Arayüz **Telegram Mini App** (bot yalnız bildirim gönderir), sunucu **Cloudflare Workers + D1**.
> Rapor tarihi: **29.11.2026** · canlı sürüm **`22dea231`** · asset **v217** · `kurye.packonexpress.com`

---

## 1. Kısa künye

| Alan | Değer |
|---|---|
| Ürün | Kurye Paket (telefon + 4 haneli PIN ile giriş) |
| Arayüz | Telegram Mini App — kurulum yok, link ile açılır |
| Sunucu | Cloudflare Workers (TypeScript) + D1 (SQLite) |
| Roller | **Kurye · Restoran · Yönetici** (rol otomatik belirlenir) |
| Bildirim | Telegram bot (kuyruklu, tekrar denemeli) |
| Ölçek | 70 restoran · 30 kurye · **700–1000 paket/gün** (yoğunluk 16:00–20:00) |
| Maliyet | Workers Paid **$5/ay** + D1 kullanımı |

---

## 2. Rollerin yetenekleri

### 2.1 Kurye
| Yetenek | Ayrıntı |
|---|---|
| **Havuz** | Bölgeye göre gruplama, talep/sıra sıralaması, tek dokunuş / toplu kabul (kapasite kadar) |
| Kapasite | Varsayılan 3 paket; dolunca kilit, teslimde açılır |
| **Durum** | Online · Meşgul (Mola/Arıza/Kaza/Diğer — sebep rozet olarak görünür) · Offline. Üzerinde paket varken meşgul/offline seçilemez |
| **Km girişi** | Tutar anında hesaplanır (tarife + 10 km üzeri ek), sayfa yenilemeden görünür |
| **Teslim** | Ödeme alındı/alınmadı işaretlenir; tek teslim (ikinci deneme 409) |
| Aktarım | Paketi havuza veya başka kuryeye devretme (onay akışı) |
| İptal | Neden seçimi + onay; hakediş kuralı otomatik |
| **QR / kod ile paket alma** | Restoranın açtığı QR'ı okutur veya 4 haneli kodu girer → paket **atomik** olarak kendisine geçer |
| Harita | `📍 Haritada aç` (saf https bağlantı — Telegram WebView şema engeline takılmaz) |
| Geçmiş & Kazanç | Günlük/tümü filtresi, paket başına ücret, **iptal hakedişleri** dahil |
| Menü | Sistem (Fiyatlandırma/Kurallar/Bölgeler) · Profil · **☎ Destek** · Yenile · Çıkış |
| Dayanıklılık | Ağ yokken km/teslim/not **kuyruğa** alınır, bağlantı gelince otomatik gider (çift kayıt olmaz) |

### 2.2 Restoran
| Yetenek | Ayrıntı |
|---|---|
| **Sipariş Ekle** | Çoklu satır (tek seferde en fazla 10), bölge, **ödeme tipi** (Nakit · Kart · Online · Yemek Çeki · Cihaz hatası), not |
| **QR ile Ekle** | Bölge + ödeme + not → QR/kod üretilir; kurye okutunca **yeşil “kabul etti” + geri sayım** |
| Paketlerim | Tümü / **Açık** / Kapalı; satıra dokun → düzenleme (bölge/ödeme/not), iptal, kurye telefonu |
| **Rapor · Paket** | Filtre (Bugün · Bu hafta · Bu ay · Tüm zamanlar · **Aralık seç**) · 3 kart (Toplam paket · Toplam Km · **Paket/Km**) · **bölge çubuk grafiği** |
| **Rapor · Ödeme** | Paket(=teslim) · Ödendi · Ödenmedi · Toplam tutar · Kalan · **kurye kartları** (`x/y ödendi · N ödenmedi · TL`) |
| Kurye ödeme dökümü | Kuryeye dokun → kartlar + **Ödenmeyen/Tümü** + paket listesi + **“✔ Tümünü ödendi işaretle”** |
| Destek | Yönetici kartları (ad + telefon) + **📞 Ara** |
| Sistem | Fiyatlandırma · Kurallar · Bölgeler (salt okunur, yöneticiyle senkron) |

### 2.3 Yönetici (`/admin`)
| Yetenek | Ayrıntı |
|---|---|
| **Saha** (açılış ekranı) | **Canlı saha**: kurye on/meşgul/off · havuzda bekleyen · **geciken** · ödenmeyen (adet+TL) · günün paket/teslim/iptal/hakediş + 3 liste (geciken, havuz, kurye durumu) → satıra dokun: sipariş kartı |
| **Gün sonu** | **Manuel**: tarih seç → “Özet al” → kartlar + kurye bazlı tablo + bölge dağılımı · isterse **Telegram'a gönder** |
| Hesaplar | Restoran/Kurye ekle (ilk girişte PIN değiştirme zorunlu), düzenle, aktif/pasif, sil |
| Raporlar | Genel / Kurye / Restoran (tarih bazlı) |
| **Ödemeler** | Tahsil edilmemiş listesi, restorana/kuryeye göre gruplama, **tek dokunuşla tümünü ödendi işaretle** |
| Mesaj | Kurye/restorana duyuru |
| Sistem | **Fiyatlandırma** · **Kurallar** (metinler, 10 dk iptal kuralı) · **Bölgeler** (ekle/sil/sırala, **otomatik kayıt + silme onayı**) · Tanılama (kuyruk sayaçları, ölü bildirimleri tekrar dene) · Logs |
| Profil | **Yöneticiler** (ad soyad + telefon ile ekle, kart listesi, Ara/Sil) · **Şifre** (kendi bilgileri + PIN) |
| Menü | Sağ altta FAB → sağdan panel (sayfalar 2 sütun + Sistem/Profil/Yenile/Çıkış) |

---

## 3. İş kuralları (tek yerden yönetilir)

### 3.1 Ücret — km aralığı başına sabit + 10 km üzeri ek
| Km | Ücret |
|---|---|
| 0–3 | 120 TL |
| >3–4 | 150 TL |
| >4–5 | 190 TL |
| >5–6 | 240 TL |
| >6–7 | 300 TL |
| >7–8 | 370 TL |
| >8–9 | 450 TL |
| >9–10 | 540 TL |
| >10 | 640 TL + her km için **+100 TL** |

**Paket/Km** = toplam km ÷ **toplam paket** · **Paket/Süre** = toplam süre ÷ toplam paket.

### 3.2 İptal hakedişi (`ops.cancelEarning` — tek kaynak)
| Durum | Hakediş |
|---|---|
| Paket kurye tarafından **alınmadı** | 0 |
| Restoran iptali **< 10 dk** | 0 |
| Restoran iptali **≥ 10 dk** | **taban ücret** (120 TL) |
| **Kurye iptal etti** (müşteri kapıda vazgeçti vb.) | **tam ücret** |

İptalde kuryeye **TAMAM'a kadar kapanmayan** sabit bildirim: sipariş kartı + geçen süre + hakediş.
Ödeme tabanı = **teslim edilenler + iptal hakedişleri** (kaybolan para yok).

### 3.3 Atama (QR/kod)
- Kurye seçimi **yok**; restoran claim açar, kurye okutur/girer → **atomik sahiplenme** (iki kurye aynı paketi alamaz)
- Bekleyen kodlar **benzersiz** (partial UNIQUE index + 30 deneme) · kod **30 dk** geçerli
- 3 hatalı kod → kurye **30 dk atama kilidi**
- Süresi geçen kodlar cron'da **expired** yapılır (kod havuzu kirlenmez)

---

## 4. Teknik mimari

```
Telegram ──(Mini App WebView)──┐
                               ▼
                    Cloudflare Worker (TypeScript)
                    ├─ /api/*        iş kuralları + DTO
                    ├─ /webhook      bot güncellemeleri
                    ├─ /saglik       sağlık (+maintenance)
                    └─ Asset'ler     HTML/JS/CSS (sürümlü, immutable)
                               │
                               ▼
                    D1 (SQLite)  · 50+ tablo
                    accounts · packages · batches · assign_codes
                    package_events · notify_outbox · idempotency …
```

- **Mini App birincil arayüz**, bot yalnız bildirim
- **Kimlik**: telefon + 4 haneli PIN → 24 saat HMAC token; ilk girişte PIN değiştirme zorunlu
- **Modüller**: `api.ts` (uçlar) · `ops.ts` (km/teslim/iptal/ücret) · `accept.ts` (kabul/aktarım) · `assign.ts` (QR/kod) · `odemeler.ts` (toplu ödeme) · `apiadmin.ts` · `autooffer.ts` (cron) · `events.ts` (denetim izi)
- **Şema**: yalnız **eklemeli** (`NEW_COLUMNS`) → geri alma her zaman güvenli

---

## 5. Dayanıklılık — "saha durmasın"

| Katman | Ne yapıldı |
|---|---|
| **Tekrar (idempotency)** | km/teslim/iptal/not/ödeme/kabul çağrıları anahtarlı; aynı istek iki kez gelse **tek kayıt** |
| **İstemci kuyruğu** | Ağ yokken eylem `localStorage`'a yazılır, 5 denemede bırakır; ekranda sayaç |
| **D1 dayanıklılığı** | 120/400/900 ms geri çekilmeli 3 tekrar; "overloaded" fırtınasında yöneticiye alarm |
| **Bildirim kuyruğu** | `notify_outbox` — üstel geri çekilme (1dk→…→12sa), **8 denemede `dead`** + uyarı, panelden tekrar |
| **Tek uç + delta** | `GET /api/durum?v=` → değişiklik yoksa `{unchanged:true}`; 3 istek yerine 1 |
| **Cron** | Her dakika: teklif süreleri, bekleyen paket uyarısı, otomatik teklif, kuyruk boşaltma, kod süpürme, **90 gün budama** |
| **Adaptif yoklama** | İş varken **10 sn**, boşta **30 sn**, sekme gizli → **dur** |
| **Bakım modu** | `MAINTENANCE=1` → API 503 + Mini App “🛠 Kısa bakım” ekranı; **kuyruk korunur** |
| **Geri dönüş** | `wrangler rollback` (provalı) · **D1 Time Travel** (30 gün, saniye) · günlük export + CI artifact + Release |
| **Restore tatbikatı** | Ölçüldü: export **4 sn** + import **6 sn** = **RTO ≈ 18 sn**, satırlar birebir |
| **İzleme** | 5 dakikada bir `/saglik` → Telegram uyarısı · **yedek tazeliği** (>26 saat → uyarı) |

---

## 6. Performans (ölçülmüş)

| Metrik | Değer |
|---|---|
| `/api/durum` p50 | **1,13 s → 0,14 s** (Faz E sonrası) |
| 30 / 60 eşzamanlı | **%0 hata**, p95 ~170 ms |
| Hesaplanan kapasite | **~1.290 kurye** hatasız (hedef 200+) |
| Mevcut yük | 30 kurye · 700–1000 paket/gün → sistemin **çok altında** |
| Toplam ilk açılış | ~1 HTML + 6 sürümlü asset (ikinci açılışta **cache'ten**) |

---

## 7. Kalite güvencesi

| Araç | Kapsam | Sonuç |
|---|---|---|
| `tests-e2e/akis.py` | 20+ senaryo: giriş, sipariş→kabul→km→teslim, aktarım, iptal, QR atama, rapor, ödeme, mutabakat, saha, cache | **304/304** |
| `tests-e2e/cron.py` | teklif süresi, kuyruk `dead`, uyarı, otomatik teklif, kod süpürme, **budama**, tekrar tetikleme | **13/13** |
| `tests-e2e/yogun.py` | 9 kurye eşzamanlı kabul: çift atama yok, kayıp yok, **ücret tarifeye birebir** | **15/15** |
| `tools/tutarlilik.py` | 6 invaryant (öksüz paket, çelişki, ücret, bayat kod, kuyruk, atama) | **TEMİZ** (yerel + canlı) |
| `tools/surum-kontrol.py` | Sürüm sigortası: içerik değişti/sürüm artmadı → **deploy blokajı** | Aktif |
| `python3 -m unittest` (legacy) | Çekirdek iş kuralları | 382/382 |
| `tsc --noEmit` · `ruff` | Tip + lint | ✅ |

**Testlerin bulduğu gerçek hatalar** (hepsi canlıya çıkmadan düzeltildi):
1. **Havuz 100+ pakette 500** — D1 100 parametre sınırı (yoğun saatte kurye ekranı çökerdi)
2. **Toplu kabulde boş dönme** — ilk N paket başkasındaysa kurye "paket yok" görüyordu
3. **Bayat `assign_codes`** — kod havuzunu kalıcı işgal ediyordu (canlıda 4, yerelde 598 kayıt)
4. **Yoklama regresyonu** — kurye sessizce çevrimdışı oluyordu
5. **Restoran kartı açılmıyordu** — `duzenlenebilir` kapsam hatası (ReferenceError)

---

## 8. Operasyon (tek kişi yönetimi için)

```bash
./tools/yayin.sh              # kalite kapısı → staging smoke → canlı smoke
./tools/yayin.sh --staging    # riskli işi önce staging'de dene
./tools/yayin.sh --geri-al <id>   # rollback + smoke
./tools/geri-yukle.sh --tatbikat  # restore provası (RTO ölçümü)
python3 tools/tutarlilik.py --canli   # veri sağlığı
python3 tools/kota-raporu.py --canli  # hacim/kota
python3 tests-e2e/{akis,cron,yogun}.py
npx wrangler secret put|delete MAINTENANCE   # bakım modu
```

**Dokümanlar:** `docs/Yayin-Proseduru.md` · `docs/Kesinti-Runbook.md` · `docs/Cacheleme.md` · `docs/Kapasite-Raporu.md` · `CHANGELOG.md`

---

## 9. Güvenlik

- PIN **hash'li** (PBKDF2), token **HMAC + 24 saat**, girişte 3 hatalı denemede 5 dk kilit
- Hız sınırı: kurye başına **30 yazma/dk** → 429
- **Owner izolasyonu**: restoran yalnız kendi paketlerini görür/işaretler (test edilmiş)
- Token/şifre repoda yok (`files/` gitignore); secret'lar `wrangler secret` + `~/.pi/*-token`
- Denetim izi: `package_events` (kim, ne zaman, ne yaptı) · `app_logs`
- **Bilinçli teknik borç:** `pin_plain` (maske gösterimi) ve test giriş ucu — PackOn Express Faz 4'te kaldırılacak

---

## 10. Sınırlar / bilinen riskler

| Risk | Durum |
|---|---|
| Cloudflare genel kesintisi | Bakım modu + istemci kuyruğu + hızlı restore (RTO ≈ 18 sn) ile sınırlandı; gerçek failover yok (bilinçli) |
| Yedek şifreleme / VPS soğuk yedek | **Açık** (roadmap 16 kalanı) |
| `pin_plain` + test girişi | Açık (PackOn Faz 4) |
| Gerçek Telegram hesabıyla restoran tarafı doğrulaması | Kısmen (kurye tarafı tamam) |
| Legacy Python sürümü | Donmuş; yeni geliştirme yalnız `cf/` |

---

## 11. Sıradaki adımlar

1. **Sahada 2–3 gün gerçek kullanım** (16:00–20:00 yoğunluğunda) → geri bildirim
2. **Yedek şifreleme (age/gpg) + VPS soğuk yedek** (roadmap 16 kalanı)
3. Parite kalemleri (transfer bildirimi vb.) · gerçek hesaplarla restoran doğrulaması
4. Ayrı ürün: **PackOn Express** (`~/Masaüstü/Kurye-Flow-Mobil`) — çok kiracılı SaaS, Android/iOS, harita & otomatik ücret, süper admin paneli

---

*Bu rapor `docs/Sistem-Raporu.md` olarak saklanır; sürüm numarası her yayında güncellenir.*
# Kesinti Runbook — saha durmasın

> Hedef: **ilk 5 dakikada doğru kararı vermek.** Panik yok, sıra var.
> Ölçülen değerler (29.11.2026 tatbikatı): export **4 sn** · import **6 sn** · toplam **RTO ≈ 18 sn** · RPO ≈ 0 (Time Travel) / ≤ 24 saat (günlük export).

## 0. Hazırlık — bunlar hep çalışır olmalı

| Katman | Ne | Nerede |
|---|---|---|
| Anlık geri dönüş | **D1 Time Travel** (30 gün, bookmark/timestamp) | `python3 tools/geri-yukle.sh --bookmark` |
| Günlük yedek | yerel systemd 03:00 + CI artifact (90 gün) + GitHub Release (son 30) | `backups/`, GitHub Actions |
| Kod geri alma | `wrangler versions list` / `rollback` | `./tools/yayin.sh --geri-al <id>` |
| Sağlık | `https://kurye.packonexpress.com/saglik` | izleme workflow (10 dk) |
| Tatbikat | `./tools/geri-yukle.sh --tatbikat` | ayda 1 kez çalıştır |

## 1. Belirti → ilk komut (ilk 2 dakika)

| Belirti | İlk komut | Anlamı |
|---|---|---|
| Mini App açılmıyor / "Sunucu hatası" | `curl -s https://kurye.packonexpress.com/saglik` | Worker mı, D1 mi, Cloudflare mi? |
| `/saglik` 200 ama ekran boş | `cd cf && npx wrangler tail --format pretty` | Canlı hata akışı |
| Paketler görünmüyor / sayılar 0 | `python3 tools/tutarlilik.py --canli` | Veri mi bozuldu, sorgu mu? |
| Kuryeler paket alamıyor | Saha ekranı → havuz sayısı + `wrangler tail` | Havuz boş mu, hata mı? |
| Yavaşlık (5+ sn) | `python3 tools/yuk-testi.py --n 20 --sure 15 --base https://kurye.packonexpress.com` | D1 penceresi mi, kota mı? |

## 2. Karar ağacı

```
Sistem çalışmıyor
├─ /saglik 200 dönüyor mu?
│  ├─ HAYIR → Cloudflare/Worker seviyesi
│  │   ├─ Son 30 dk içinde deploy yapıldı mı?
│  │   │   ├─ EVET → 3A: KOD GERİ AL (rollback)                [~1 dk]
│  │   │   └─ HAYIR → Cloudflare durum sayfasına bak
│  │   │        ├─ Genel kesinti → 4: BAKIM MODU + bekle
│  │   │        └─ Hesap sorunu  → 3C: ikinci hesaba geçici deploy
│  └─ EVET → Uygulama seviyesi
│      ├─ wrangler tail'de D1 hatası var mı?
│      │   ├─ EVET ve veri bozuldu → 3B: VERİ GERİ YÜKLE (Time Travel)
│      │   └─ HAYIR → 3D: tek özellik kapalı (feature flag) + not
│      └─ Yalnız yavaşlık → 5: kapasite/kota adımları
```

## 3. Müdahaleler

### 3A. Kod geri alma (en sık, en hızlı)
```bash
cd cf && npx wrangler versions list          # sürümleri gör
./tools/yayin.sh --geri-al <version-id>      # canlıyı o sürüme döndür + smoke
```
- Veri değişmez; yalnız kod döner. **Şema eklemeli olduğu için geri alma güvenli.**
- Doğrula: `/saglik`, `/`, `/admin` = 200.

### 3B. Veri geri yükleme (Time Travel — saniye hassasiyeti)
```bash
cd cf
npx wrangler d1 time-travel info kurye-db --json        # mevcut bookmark
npx wrangler d1 time-travel restore kurye-db --timestamp '2026-11-29T08:00:00Z'
#   veya: --bookmark 00000040-00000000-00005132-...
```
- **ÖNCE export al** (mevcut bozuk hâli sakla): `npx wrangler d1 export kurye-db --remote --output=backups/bozuk-$(date +%s).sql`
- Geri yükleme **tüm DB'yi** o ana çeker → o saatten sonraki gerçek işler kaybolur. Bu yüzden zamanı **en dar** pencerede seç.
- Sonra `python3 tools/tutarlilik.py --canli` ile doğrula.

### 3C. Sıfırdan geri dönüş (Worker silindi/hesap sorunu)
```bash
cd cf
npx wrangler deploy                                        # kodu geri koy
npx wrangler d1 execute kurye-db --remote --file=src/schema.sql   # (yalnız DB de gittiyse)
npx wrangler d1 execute kurye-db --remote --file=backups/son-yedek.sql
```
- Bot webhook'u: Panelden: `POST /api/yonetim/bot-host {"webhook":true}` (yönetici token'ı; token istemciye verilmez) · alternatif: `./tools/bot-host-guncelle.sh --webhook` (BOT_TOKEN env) · kanonik: `https://panel.packonexpress.com/webhook`
- Ölçüm: tam geri dönüş tatbikatı `./tools/geri-yukle.sh --tatbikat` (≈ 20 sn).

### 3D. Tek özelliği kapat (tam kesinti yok)
- Sorun belirli bir akışsa (örn. QR atama), o ucu istemciden gizle → kod düzeltmesi ertesi güne kalır, saha çalışmaya devam eder.
- Kayıt: `package_events` + `app_logs` (Sistem → Tanılama) üzerinden hangi paketlerin etkilendiğini bul.

## 4. Bakım modu — `MAINTENANCE=1`
```bash
# Panelden: Yönetici → Bakım/Yedek → "Bakım modu" Aç
# CLI: cd cf && npx wrangler secret put MAINTENANCE   (değer 1) · kapat: secret delete MAINTENANCE
```
- Tüm `/api/*` → **503** `{code:"maintenance"}` · Mini App "kısa bakım" ekranı gösterir.
- **İstemci eylem kuyruğu korunur** → bakım bitince bekleyen km/teslim/not otomatik gönderilir (iş kaybı yok).
- Kullanım: veri geri yükleme sırasında **yazmayı durdurmak** için (restore ile yarış olmasın).

## 5. Kapasite / kota
```bash
python3 tools/yuk-testi.py --n 20 --sure 15     # yerel
python3 tools/yuk-testi.py --n 20 --sure 15 --kaos
```
- D1 "overloaded" görülürse: yoklama sıklığını artır (istemci), `alertBurst` cron'u zaten yöneticiye haber verir.
- Kota aşımı: `wrangler tail` + Cloudflare panel → asset immutable cache (v204) sayesinde asset istekleri Worker'a uğramaz.

## 6. İletişim şablonları

**Restoranlara (kesinti sırasında):**
> Kısa bir teknik bakım yapıyoruz. Sipariş oluşturmaya devam edebilirsiniz; kurye ataması birkaç dakika içinde normale dönecek. Bilgi: 05xx xxx xx xx

**Kuryelere:**
> Sistem bakımı nedeniyle uygulama birkaç dakika yanıt vermeyebilir. **Bekleyen işlemleriniz kaybolmaz**, bağlantı gelince kendiliğinden gönderilir.

**Düzelince:**
> Bakım tamamlandı, sistem normale döndü. Etkilenen X paket için kontrol yapıldı.

## 7. Olay sonrası (24 saat içinde)

- [ ] `python3 tools/tutarlilik.py --canli` → TEMİZ
- [ ] `package_events` + `app_logs` ile etkilenen paketleri çıkar, gerekirse elle düzelt
- [ ] Kök neden: hangi sürüm/özellik/sorgu
- [ ] Test eklendi mi? (`tests-e2e/` — aynı hata bir daha sessizce geçmesin)
- [ ] `CHANGELOG.md` + `Test-Raporu.md` notu
- [ ] Gerekiyorsa `docs/Cacheleme.md` / `docs/Yayin-Proseduru.md` güncelle
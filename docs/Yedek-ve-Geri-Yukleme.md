# Yedek ve Geri Yükleme

> Hedef: **sunucusuz** yedek. Cloudflare hesabına veya bu depoya erişim kopsa bile veri elinde.
> Karar (29.11.2026): şifreleme **yok**, yerel kopya zorunlu değil, ana yol **ikinci GitHub deposu**.

## 1. Katmanlar

| Katman | Nerede | Sıklık | Saklama | Kime bağlı |
|---|---|---|---|---|
| **Anlık (Time Travel)** | Cloudflare D1 | sürekli | **30 gün** (bookmark/timestamp) | Cloudflare |
| **İkinci depo** ⭐ | `packonexpress/Telegram-App--kurye-yedek` (private) | **günde 3** (03:00 · 11:00 · 19:00 TR) | son **30 dosya** | Bu depodan **bağımsız** (ayrı GitHub hesabı) |
| CI artifact | Bu depo → Actions | günde 3 | 90 gün | Bu depo |
| GitHub Release | Bu depo | günde 3 | son 30 | Bu depo |
| Yerel (elle) | `backups/` | istenirse | son 30 | PC |

**Neden ikinci depo ayrı hesapta:** aynı hesap askıya alınır/ele geçirilirse kod ve yedek birlikte gitmesin.

## 2. Otomatik akış

```
GitHub Actions (günde 3)
   └─ tools/yedek.sh
        1) wrangler d1 export ─────────► backups/kurye-YYYYMMDD-HHMM.sql  (80-500 KB)
        2) bütünlük kontrolü (CREATE TABLE var mı)
        3) artifact + Release (bu depo)
        4) Contents API ile PUT ──────► packonexpress/Telegram-App--kurye-yedek
        5) orada son 30 dosyayı tut (eskileri sil)
   └─ hata olursa Telegram uyarısı
```

**Token'lar (repoda yok):**
| Secret | Nerede | Ne yapar |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | bu depo → Secrets | D1 export |
| `YEDEK_REPO` | bu depo → Secrets | `packonexpress/Telegram-App--kurye-yedek` |
| `YEDEK_REPO_TOKEN` | bu depo → Secrets | yalnız o depoya yazma (classic PAT, `repo`) |

Yerel makinede aynı token: **`~/.pi/packone-yedek-token`** (600). Yenilenirse GitHub → Settings → Developer settings → Tokens.

## 3a. Panelden **zamana dönüş** (Time Travel — en taze)

**Yönetici → Bakım/Yedek → Yedekler → ⚡ Cloudflare · zamana dönüş**

| Seçenek | Anlamı |
|---|---|
| `1 / 3 / 5 / 10 / 15 / 30 dk` | "Az önce yanlış işlem oldu" — saniye hassasiyeti |
| **Belirli an** | Tarih + saat seç (son 30 gün içinde) |

Akış: bakım modu zorunlu → **önce güvenlik yedeği** → `d1 time-travel restore --timestamp` → bakım kapat → smoke → Telegram. Onay metni: **`ZAMANA-DON`** (~1 dk).
**Gerçek prova:** run `46259889928` success · TT öncesi yazılan `settings.last_tt` satırı restore sonrası yok = DB gerçekten geri sardı.

> TT **kopya üretmez** — aynı veritabanını geri sarar. 30 günden eskisi için GitHub yedeği kullanılır.

## 3b. Panelden yedekten geri yükleme (önerilen)

**Yönetici → hamburger → Bakım/Yedek → Yedekler**

1. **Bakım modu**'nu aç (geri yükleme yazmayı durdurur; kuyruk korunur) — kapalıyken “Geri yükle”ye basarsan panel *“Önce bakım modu açılmalı”* der ve tek dokunuşla açar.
2. Son **6 yedek** listesinden birini seç → **Geri yükle**.
3. Onay penceresine `GERI-YUKLE` yaz (buton o zaman etkinleşir).
4. GitHub Actions çalışır (~1 dk):
   `güvenlik yedeği → bakım modu → tabloları FK-güvenli sırada DROP → import → bakım kapat → smoke → Telegram`
5. Panelde **Actions: ✔ başarılı** + log bağlantısı görünür.

> **FK tuzağı:** D1 yabancı anahtar kısıtını uygular; tablolar **çocuktan ebeveyne** sırada silinir (sıra, yedek dosyasındaki `REFERENCES` ifadelerinden otomatik çıkarılır). `sqlite_sequence` DROP edilmez, `DELETE` ile sıfırlanır.

**Gerçek prova (29.11.2026):** `kurye-20261129-1236.sql` → run `46255203179` **success** · tüm adımlar yeşil · `/saglik` → `maintenance:false` · sayımlar `11 hesap · 50 paket · 35 sipariş` · `tutarlilik --canli` **TEMİZ**.

## 3c. Saklama sayısı ayarı
**Bakım/Yedek → GitHub yedekleri → “Saklama: [5] dosya”** · aralık **3–30**, varsayılan **5**.
Değer `settings.yedek_sakla`'da tutulur; yedek workflow'u her çalışmada okur → deploy gerekmez.
Depo, yerel klasör ve GitHub Release temizliği aynı sayıyı kullanır.

## 3d. Elle yedek / geri yükleme

```bash
# Hemen yedek al (ikinci depoya da yükler)
export CLOUDFLARE_API_TOKEN=$(cat ~/.pi/packone-d1-token)
export YEDEK_REPO=packonexpress/Telegram-App--kurye-yedek
export YEDEK_REPO_TOKEN=$(cat ~/.pi/packone-yedek-token)
./tools/yedek.sh

# Son yedekleri listele (depoda)
curl -s -H "Authorization: Bearer $YEDEK_REPO_TOKEN" \
  https://api.github.com/repos/packonexpress/Telegram-App--kurye-yedek/contents/ \
  | python3 -c "import json,sys;[print(x['name'], x['size']) for x in json.load(sys.stdin)]"

# Bir yedeği indir
curl -sL -H "Authorization: Bearer $YEDEK_REPO_TOKEN" \
  -H "Accept: application/vnd.github.raw" \
  https://api.github.com/repos/packonexpress/Telegram-App--kurye-yedek/contents/kurye-20261129-0937.sql \
  -o yedek.sql
```

### Geri yükleme (arıza anı)

```bash
# 0) ÖNCE mevcut hâli sakla (üzerine yazmadan)
cd cf && npx wrangler d1 export kurye-db --remote --output=../backups/bozuk-$(date +%s).sql

# 1) Hedef veritabanına yaz (D1 silindiyse önce şema)
npx wrangler d1 execute kurye-db --remote --file=../yedek.sql
#    (yeni DB ise: npx wrangler d1 execute kurye-db --remote --file=src/schema.sql)

# 2) Kod yerinde mi?
./tools/yayin.sh --hizli

# 3) Doğrula
python3 tools/tutarlilik.py --canli
curl -s https://kurye.packonexpress.com/saglik
```

**Ölçülen süre (tatbikat 29.11.2026):** export 4 sn · import 6 sn → **RTO ≈ 18 sn** (`tools/geri-yukle.sh --tatbikat`).

## 4. Time Travel (en hızlı geri dönüş, aynı gün içi hata)

```bash
cd cf
npx wrangler d1 time-travel info kurye-db --json          # bookmark
npx wrangler d1 time-travel restore kurye-db --timestamp '2026-11-29T08:00:00Z'
#   veya: --bookmark <bookmark>
python3 tools/tutarlilik.py --canli
```
> Yalnız **son 30 gün**, saniye hassasiyeti. Yazma durdurulsun diye önce **bakım modu** açılabilir.

## 5. Bakım modu (restore sırasında yazmayı durdur)

**Panelden (önerilen):** Yönetici → hamburger → **Bakım/Yedek → “Bakım modu” Aç/Kapat** (5 sn içinde etkili, deploy gerekmez).

**Acil/CLI:** `cd cf && npx wrangler secret put MAINTENANCE` (değer `1`) · kapatmak için `wrangler secret delete MAINTENANCE`.
API 503 döner, Mini App “🛠 Kısa bakım” gösterir, **istemci kuyruğu korunur**.

## 6. Doğrulama ve sorumluluk

- [ ] Ayda 1: `./tools/geri-yukle.sh --tatbikat` (RTO ölçümü)
- [ ] Ayda 1: yedek deposunda **son 24 saat içinde** dosya var mı (izleme workflow'u >26 saatte uyarır)
- [ ] `YEDEK_REPO_TOKEN` yılda 1 yenilenir (eski token iptal)
- [ ] Yedek dosyası **düz metin** → depo **private** kalmalı, üçüncü kişiyle paylaşılmamalı

**İlgili:** `docs/Kesinti-Runbook.md` (kriz akışı) · `.github/workflows/yedek.yml` · `tools/yedek.sh` · `tools/geri-yukle.sh`
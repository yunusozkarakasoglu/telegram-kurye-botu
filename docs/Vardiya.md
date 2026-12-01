# Vardiya Planlama

Kurye vardiyaları **1 saatlik hücre** modeliyle yönetilir: her hücrenin kendi kapasitesi
vardır; blok yoktur. Yönetici panelden çalışma saatlerini ve slotları kurar, kurye
`/vardiya` sayfasından boş saatleri seçer veya kendi saatini aktarır.

> Kararlar: yumuşak blok · seçim **Cmt–Paz gelecek hafta + bu hafta açık** · havuz =
> **boşalt + kayıt** · yönetici **panelde**, kurye **`/vardiya`**.

---

## 1. Veri modeli

| Tablo | Alanlar | Not |
|---|---|---|
| `shift_hours` | `day` (0=Pzt…6=Paz), `open`, `close` | Kapanış ≤ açılış → **gece penceresi** (ertesi güne devam) |
| `shift_slots` | `week_start` (Pazartesi), `day`, `start` (`HH:MM`), `kapasite`, `yayin` | `UNIQUE(week_start, day, start)`; bitiş = start + 1 saat |
| `shift_picks` | `slot`, `courier`, `at`, `state` | `UNIQUE(slot, courier)`; `state`: `aktif/iptal/havuza/aktarildi` |
| `shift_transfers` | `slot`, `from_courier`, `to_courier`, `at`, `expires`, `state` | `bekliyor → kabul/red/iptal/suresi_doldu/doldu` |
| `shift_pool` | `slot`, `from_courier`, `at` | Havuza bırakma **kaydı** (slot anında boşalır) |

Kod: `cf/src/vardiya.ts` (zaman/saat/hücre) · `vardiyaatama.ts` (slot + seçim) ·
`vardiyaaktarim.ts` (aktarım/durum/devir) · `vardiyaapi.ts` (uçlar).

---

## 2. Ayarlar (`settings`)

| Anahtar | Varsayılan | Anlam |
|---|---|---|
| `vardiya_aktif` | **0** | Yumuşak blok kuralı. **0 = kural kapalı** (plan yayınlanmadan açılmaz) |
| `vardiya_tolerans_dk` | 30 | Vardiya öncesi giriş + bitiş sonrası toparlanma |
| `vardiya_secim_gunleri` | `5,6` | Gelecek hafta seçimine izin verilen günler (Cmt, Paz) |
| `vardiya_aktarim_dk` | 60 | Aktarım son sınırı (başlangıçtan N dk önce) |
| `vardiya_onay_dk` | 15 | Teklifin geçerlilik süresi |

Çalışma saatleri varsayılan tohumu: hafta içi **07:00–23:00**, hafta sonu **10:00–23:00**.

---

## 3. Kurallar

### 3.1 Slot / ızgara
- `07:00–10:00 × 3` → **üç ayrı hücre** (`07–08`, `08–09`, `09–10`), her biri 3 kapasite.
- Var olan saate ekleme → **kapasite güncellenir** (doluluk üstüne çıkılamaz).
- Kapasite, mevcut doluluğun **altına indirilemez** (`409 dolu_fazla`).
- Saat, günün çalışma penceresi dışındaysa **atlanır**; gece penceresinde `00:00–05:00` ertesi güne yazılır.

### 3.2 Görünürlük / yayın
- **Yayınlanmamış hafta kuryeye görünmez** (API `gizli:true`).
- Kurye “kim seçti” listesini **görmez**; yalnız `kalan` ve kendi seçimi.

### 3.3 Seçim penceresi
- **Bu hafta**: boş saatler her zaman seçilebilir.
- **Gelecek hafta**: yalnız `vardiya_secim_gunleri` (Cmt–Paz) günlerinde.
- Diğer haftalar: seçim yok (`pencere` kodu).

### 3.4 Atomik seçim
`INSERT … SELECT … WHERE (dolu < kapasite)` → iki kurye aynı anda seçerse **tek kazanır**;
diğeri `dolu` kodu alır. Aynı kurye ikinci kez seçerse `zaten`.

### 3.5 Bırakma / havuz
- **İptal et** ve **Havuza bırak**: ikisi de saati anında boşaltır.
- Havuza bırakma `shift_pool` tablosuna **kayıt** düşer (kurye ekranında “Havuza bırakılanlar”).
- Bırakma, o saate ait **bekleyen teklifleri** `iptal` yapar.

### 3.6 Aktarım
| Kural | Değer |
|---|---|
| Son sınır | Vardiya başlangıcından `vardiya_aktarim_dk` (60) dk öncesine kadar |
| Şartlar | Aktaran o saatin sahibi · alıcının o saatte vardiyası **yok** · slotta **bekleyen teklif yok** |
| Onay | Alıcı `vardiya_onay_dk` (15) dk içinde kabul/red |
| Kabul | Önce aktaran bırakır → sonra alıcıya yazılır; hata olursa **geri alınır** |
| Süre dolumu | Cron `suresi_doldu` yapar; saatler aktaranda kalır |
| Zincir | Serbest (A→B→C), haftalık hak sınırı yok |
| İz | `shift_transfers` (kim → kime, saat, sonuç) panelde görünür |

### 3.7 Yumuşak blok (`vardiya_aktif=1` iken)
| Durum | Online | Yeni paket | Teslim |
|---|---|---|---|
| Vardiya saatinde (±30 dk) | ✔ | ✔ | ✔ |
| Vardiya bitti, +30 dk (toparlanma) | ✕ | ✕ | ✔ |
| Vardiya yok | ✕ | ✕ | ✔ (elindekini) |

Zorlanan uçlar: `POST /api/durum` (online), `POST /api/kabul`, `POST /api/atama/:id/kabul`.
Hata kodu: `vardiya_yok` / `vardiya_toparlanma` (HTTP **409**).

### 3.8 “Gelmedi” (no-show) işareti
- Yönetici, **vardiya başladıktan sonra** o saatteki kuryeyi **gelmedi** olarak işaretleyebilir (geri alınabilir).
- Kural: gelecek saate işaret konmaz (`409 erken`); aktif seçimi olmayan kurye için `409 kayit_yok`.
- Panelde: ızgarada `dolu/kapasite !` **kırmızı**, hafta özetinde **“N gelmedi”**, slot panelinde kurye başına **Gelmedi / İşareti kaldır**.
- Veri: `shift_picks.gelmedi`, `gelmedi_at`, `gelmedi_by`.
- **Raporlama**: gün sonu özetinde `gelmedi` toplamı + kurye bazlı sayı; panelde **Gelmedi** kolonu, Telegram gün sonu mesajında `⚠ N gelmedi`; kurye `/vardiya → Slotlarım` ekranında **gelmedi** rozeti.

### 3.9 Telegram bildirimleri
| Bildirim | Kime | Ne zaman | Tekrar |
|---|---|---|---|
| ⏰ Vardiya hatırlatma | O saatte vardiyası olan kurye | Başlangıçtan **2 saat önce** | Vardiya başına 1 |
| 📅 Boş slot | Gelecek hafta seçime açıkken, o hafta **seçim yapmamış** kuryeler | Seçim penceresi açıldığında | Hafta başına 1 |
| ⚠️ Doluluk düşük | Yöneticiler | Gelecek hafta doluluk **%50 altı** | Hafta başına 1 |

Kural: yalnız **`tg_chat_id` bağlı** hesaplara gider; kayıt `shift_notices` (UNIQUE) ile tutulur; Telegram hatası cron’u durdurmaz.
Elle tetikleme: `POST /api/yonetim/vardiya/bildirim` → `{hatirlatma, bos, yonetici}`.

### 3.10 Bekleme listesi (Faz 2-C)
- Dolu saatte kurye **🔔 “yer açılınca haber ver”** der → `shift_waitlist` (FIFO).
- Yer açılınca (iptal/havuz/aktarım/süre dolumu/kapasite artışı) **cron** sıradaki kuryeye Telegram bildirimi gönderir; süre **30 dk**, dolunca sıra ilerler.
- **Otomatik atama yok** — “bildir + ilk gelen alır”; seçim yapılınca kayıt `alindi` olur.
- Panelde ızgarada 🔔 rozeti, slot panelinde sıralı bekleme listesi.

### 3.11 Cron (dakikalık)
- `aktarimSuresiDolan` → süresi geçen teklifler
- `haftaDevri` → gelecek hafta boşsa bu haftanın slot yapısını kopyalar (`yayin=0`)

---

## 4. Uçlar

### Yönetici
| Uç | İş |
|---|---|
| `GET /api/yonetim/vardiya?week=` | Hafta ızgarası + saatler + ayarlar |
| `GET /api/yonetim/vardiya/haftalar` | 7 hafta kartı (doluluk/yayın) |
| `POST /api/yonetim/vardiya/slot` | `{week, days[], bas, bit, kapasite}` |
| `PATCH /api/yonetim/vardiya/slot` | `{id, day, start, kapasite}` |
| `DELETE /api/yonetim/vardiya/slot?id=` | Slot sil |
| `POST /api/yonetim/vardiya/gun-kopya` | `{week, kaynak, hedefler[]}` |
| `POST /api/yonetim/vardiya/hafta-kopya` | `{kaynak, hedef}` |
| `POST /api/yonetim/vardiya/hafta-temizle` | `{week}` |
| `POST /api/yonetim/vardiya/yayin` | `{week, yayin}` |
| `GET/POST /api/yonetim/vardiya/saatler` | Çalışma saatleri |
| `POST /api/yonetim/vardiya/devri` | Hafta devrini elle çalıştır |

### Kurye
| Uç | İş |
|---|---|
| `GET /api/vardiya/durum` | Kural, tolerans, seçim penceresi, kendi durumu |
| `GET /api/vardiya/hafta?week=` | Yayınlı hafta (kalan/benim) |
| `GET /api/vardiya/benim` | Seçimler + aktarımlar + havuz |
| `POST /api/vardiya/sec` | `{slot:[ids]}` → atomik |
| `POST /api/vardiya/birak` | `{slot:[ids], havuz}` |
| `GET /api/vardiya/aktarim/kuryeler?slot=` | Uygun alıcılar |
| `POST /api/vardiya/aktarim` | `{slot:[ids], to}` |
| `POST /api/vardiya/aktarim/karar` | `{id, kabul}` |
| `POST /api/vardiya/aktarim/geri-cek` | `{id}` |

---

## 5. Kullanım

### Yönetici (panel → **Vardiyalar**)
1. **Çalışma saatleri** → gün bazında açılış/kapanış (gece penceresi destekli)
2. **+ Slot ekle** → gün(ler) + aralık + saat başına adet
3. Gerekirse **günü kopyala** / **haftayı kopyala-yapıştır**
4. **Yayınla** → kurye görür
5. **Boş slotlar** listesinden doluluk takibi; hücreye tıkla → “kim seçti” + düzenle

### Kurye (`/vardiya`)
> Sayfa ayrı bir ekrandır (Mini App içine gömülü değil). Sol üstteki **←** veya Telegram **geri tuşu** kullanıcıyı
> Mini App ana sayfasına (`/`) döndürür.
1. Telefon + PIN
2. **Boş Slotlar** → saat seç → **Seçilenleri ekle**
3. **Slotlarım** → çoklu seçim → **İptal / Havuza bırak / Kuryeye aktar**
4. **Aktarımlar** → gelen teklifte **Onayla/Reddet** (15 dk geri sayım), gönderdiklerim → **Geri çek**

---

## 6. Yayına alma (kuralı açma) prosedürü
1. Panel → Vardiyalar → bu hafta + gelecek hafta slotlarını kur, **Yayınla**
2. Kuryelere `/vardiya` linkini duyur (Mini App menüsünde **Vardiyalarım** da var)
3. Kuryeler seçim yaptıktan sonra kuralı aç:
   ```bash
   cd cf
   npx wrangler d1 execute kurye-db --remote --command "UPDATE settings SET value='1' WHERE key='vardiya_aktif'"
   ```
4. Kapatmak için aynı komutta `value='0'`

> `vardiya_aktif=0` iken vardiya sayfası çalışır ama online/paket kısıtı uygulanmaz.

---

## 7. Doğrulama / test
- `tests-e2e/akis.py` → **VARDİYA** (şema/ızgara/seçim/aktarım/blok) + **UÇTAN UCA**
  (slot → yayın → kapasite yarışı → aktarım → havuz → yeniden seçim → kapasite koruması)
- `tests-e2e/cron.py` → dakikalık iş (devir/süre dolumu aynı turda)
- `python3 tools/tutarlilik.py` → veri tutarlılığı

## 8. Bilinen sınırlar (Faz 2)
- “Gelmedi” (no-show) işareti ve raporu
- Telegram hatırlatma (“yarın 07:00 vardiyanız var”, “boş slot var”)
- Bekleme listesi / otomatik doldurma
- Kapasite yarışı dışında eşzamanlılık testi (yük testi) — mevcut `tests-e2e/yogun.py` havuz içindir
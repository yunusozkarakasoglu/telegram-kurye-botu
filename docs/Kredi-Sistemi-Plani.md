# Kredi (Ön Ödemeli) Cari Sistemi — Tasarım Planı

> Durum: **tasarım onaylandı**, uygulama bekliyor · Tarih: 09.12.2026
> Kararlar kullanıcı tarafından verildi (aşağıdaki "Kararlar" bölümü).

## 1. Amaç
Restoranların ödeme biçimine göre iki farklı para akışını tek bir **cari (ledger)** yapısıyla yönetmek:

| Restoran modu | Kurye kime tahsil eder | Para akışı |
| --- | --- | --- |
| **Kredi (ön ödemeli)** | **Yönetici** (sistem) | Restoran → **admin** (kredi yükler) → **admin → kurye** |
| **Anlık** | **Restoran** | Restoran → **kurye** (doğrudan, paket bazlı) |

Kuryenin alacağının **kaynağı** (restoran / sistem) her zaman ayırt edilebilir olmalı; raporlar bu ayrımla filtrelenir.

## 2. Kararlar (kullanıcı)
1. **Bakiye kuralı:** limite kadar eksiye izin, limit aşılınca **yeni sipariş bloklanır**.
2. **Borç zamanı:** ücret **teslimde** (ve iptal hakedişinde) yazılır; teslim alımında yazılmaz.
3. **Anlık mod tahsilatı:** **kurye teyidi yeterli** ("aldım" → ödeme hareketi aynı anda).
4. **Geçmiş:** mevcut ödenmemiş paketler **açılış borcu** olarak aktarılır.
5. **Admin → kurye ödemesi:** **paket bazlı değil, toplam hakediş bazlı** (kurye carisine `−ödeme` yazılır).
6. **Teslim alırken bakiye kontrolü yok** (yalnız sipariş oluştururken).

## 3. Veri modeli
```sql
-- Restoran ödeme biçimi
ALTER TABLE accounts ADD COLUMN odeme_bicimi TEXT NOT NULL DEFAULT 'anlik'; -- 'kredi' | 'anlik'
ALTER TABLE accounts ADD COLUMN kredi_limiti INTEGER NOT NULL DEFAULT 0;     -- negatif alt sınır (TL)

-- Teslim anında snapshot (restoran sonradan mod değiştirse bile geçmiş bozulmaz)
ALTER TABLE packages ADD COLUMN odeme_bicimi TEXT;  -- 'kredi' | 'anlik'

-- Tek cari defteri: restoran ve kurye aynı tabloda, 'taraf' ile ayrılır
CREATE TABLE cari_hareket (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taraf TEXT NOT NULL,          -- 'restoran' | 'kurye'
  hesap INTEGER NOT NULL,       -- accounts.id
  tur TEXT NOT NULL,            -- restoran: kredi|ucret|odeme|duzeltme|acilis
                                -- kurye:    hakedis|odeme|duzeltme|acilis
  tutar INTEGER NOT NULL,       -- + / −  (TL, tam sayı)
  paket INTEGER,                -- ucret/hakedis için
  kaynak TEXT,                  -- 'restoran' | 'sistem'  (kurye hakedişlerinde)
  aciklama TEXT,
  kim INTEGER,                  -- işlemi yapan hesap
  at REAL NOT NULL,
  tekil TEXT UNIQUE             -- idempotans: 'ucret:PKG123', 'hakedis:PKG123', 'kredi:<uuid>'
);
CREATE INDEX cari_hareket_h ON cari_hareket(taraf, hesap, at);

-- Admin → kurye toplu ödeme kaydı
CREATE TABLE kurye_odeme (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kurye INTEGER NOT NULL,
  tutar INTEGER NOT NULL,
  not TEXT,
  kim INTEGER,
  at REAL NOT NULL
);
```
**Bakiye** her zaman `SUM(tutar)` ile hesaplanır (ayrı kolon yok):
- Restoran: `+kredi −ucret +odeme(anlık) ±düzeltme` → negatif = **borç**
- Kurye: `+hakedis(sistem) −odeme(admin) ±düzeltme` → pozitif = **alacak**

## 4. Olaylar → hareketler
| Olay | Restoran cari | Kurye cari |
| --- | --- | --- |
| Admin kredi yükler | `kredi` **+X** | — |
| Paket oluşturma (kredi modu) | limit kontrolü (`bakiye ≥ kredi_limiti`) | — |
| Teslim (kredi modu) | `ucret` **−fee** | `hakedis` **+fee**, `kaynak=sistem` |
| Teslim (anlık mod) | `ucret` **−fee** | — (nakit restorandan alınır) |
| Anlık: kurye "aldım" | `odeme` **+fee** | — |
| İptal (hakediş var) | `ucret` **−hakediş** | kredi modundaysa `hakedis` **+hakediş** |
| Admin → kurye ödeme | — | `odeme` **−tutar** (+ `kurye_odeme` satırı) |
| Admin düzeltme | `duzeltme` **±X** | `duzeltme` **±X** |
| Açılış aktarımı | `acilis` **−ödenmemiş toplam** | — |

Idempotans: `tekil` alanı UNIQUE (`ucret:PKG123`, `hakedis:PKG123`) → aynı paket için ikinci kez yazılamaz.

## 5. Ekranlar
### 5.1 Kurye → Menü → Ödeme ve Geçmiş
```
Filtreler
  Tarih:  (•) Bugün  ( ) Dün  ( ) Özel [gg.aa – gg.aa]
  Ödeme:  ( ) Alındı  ( ) Alınmadı
          ( ) Restoran (restorandan alacaklarım)
          ( ) Cari    (yöneticiden alacaklarım)
```
Özet kart:
```
TOPLAM ALACAK: 2.470 TL
 ├─ Restoranlardan : 1.140 TL (6 paket)
 └─ Yöneticiden    : 1.330 TL (7 paket)
```
Listede her satırda kaynak rozeti: `RESTORAN` / `CARİ`.

### 5.2 Restoran → Cari
- Kredi modu: **Bakiye**, limit, bu ay harcama, ekstre
- Anlık modu: **Borç / ödenen**, ekstre
- "Hangi kuryeye ne kadar ödeme var" listesi (anlık mod)

### 5.3 Admin → Ödemeler (2 sekme)
**a) Kurye alacakları**
| Kurye | Restorandan (anlık) | Sistemden (kredi) | Toplam | [Öde] |
| --- | --- | --- | --- | --- |
Hızlı ödeme: tutar girişi → `kurye_odeme` + kurye carisi `−tutar` → alacak kapanır.

**b) Restoran tahsilatları**
| Restoran | Mod | Bekleyen | Bakiye/Limit | İşlem |
| --- | --- | --- | --- | --- |
| A | anlık | 380 TL | — | Tahsil et |
| B | kredi | — | 810 TL (limit −500) | Kredi yükle |
Ayrıca **"kuryeye ödenmemiş kredi paketleri"** toplamı (admin yükümlülüğü).

## 6. Rapor kuralları
| Soru | Kaynak |
| --- | --- |
| Kurye ne kadar alacak? | kurye cari bakiyesi (`hakedis − odeme`) |
| Restorandan alacak | anlık paketlerde `payment_received=0` toplamı |
| Sistemden alacak | kurye cari bakiyesi (kredi paketlerin hakedişleri) |
| Restoran borcu | restoran cari bakiyesi (negatif) |
| Admin kuryeye ne borçlu | kurye cari pozitif bakiyeler toplamı |

## 7. Geçiş (migration)
Tek seferlik betik (`tools/cari-acilis.py`):
- Her restoran için `Σ(courier_fee)` (`delivered_at` veya iptal hakedişi var **ve** `payment_received=0`) → `acilis` **−X**
- Kurye carileri 0'dan başlar (kredi paketleri bundan sonra hakediş üretir)
- `payment_received` alanı korunur (eski raporlar bozulmaz), yeni sistem onu anlık modda da kullanmaya devam eder

## 8. Uygulama sırası
1. Şema + `cf/src/cari.ts` (hareket yaz/oku, limit kontrolü, atomik `BEGIN IMMEDIATE`)
2. Teslim/iptal hook'ları + `packages.odeme_bicimi` snapshot + sipariş limit kontrolü
3. Admin: restoran modu/limit, kredi yükle, kurye ödemesi (toplu), restoran tahsilatı
4. Restoran paneli: bakiye/borç kartı + ekstre
5. Kurye paneli: Ödeme ve Geçmiş filtreleri + kaynak rozeti
6. Açılış göçü + `tutarlilik.py` yeni kuralları + e2e (~40 iddia)
7. Yayın + canlı smoke

**Tahmini süre:** 3–4 gün (testler dahil, tek dalga).

## 9. Riskler / önlemler
| Risk | Önlem |
| --- | --- |
| Çift yazım | `tekil` UNIQUE + işlem içinde kontrol |
| Bakiye yarışı | Kontrol ve yazım aynı `BEGIN IMMEDIATE` |
| Eski raporların çift sayması | `payment_received` korunur; cari ayrı okunur |
| Kuryeye fazla ödeme | Ödeme tutarı ≤ kurye alacağı (bakiye) doğrulaması |
| Mod değişikliği | `packages.odeme_bicimi` teslimde snapshot |
| Geri alma | Şema geriye uyumlu; veri silinmez, ters kayıt yazılır |

## 10. Kapsam dışı (sonraki fazlar)
- Online kredi yükleme (kart/PSP) ve e-arşiv fatura
- Kurye cüzdanından nakit avans/yükleme
- Restoran ekstresinin PDF/e-posta olarak gönderimi
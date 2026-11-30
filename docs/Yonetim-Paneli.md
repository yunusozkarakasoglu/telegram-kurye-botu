# Yönetim Paneli (web)

Yönetici arayüzü, Mini App ile **aynı Worker + aynı D1 + aynı API** üzerinde çalışır.
Kurye/restoran Mini App'i değişmez; panel yalnız yönetici içindir.

## Adres

| Yol | Ne |
|---|---|
| `kurye.packonexpress.com/admin` | bugünkü giriş (çalışıyor) |
| `panel.packonexpress.com` | planlanan kısa ad → kök `/admin`'e **302** yönlenir (`src/index.ts`) |

`panel.` etkinleştirmek için (yayın adımında yapılır):

1. **DNS** (zone `packonexpress.com`): `AAAA panel 100::` · proxied
2. **Worker route**: `panel.packonexpress.com/*` → `kurye-proxy` (kurye ile aynı proxy)
3. Doğrulama: `curl -sI https://panel.packonexpress.com/ | head -1` → `302`

> Kod tarafı hazır: istek `panel.*` host'una geldiyse `/`, `/index.html`, `/app` yolları `/admin`'e yönlenir.

## Giriş

- **Telefon + 4 haneli PIN** → `POST /api/giris` → token `localStorage.loginToken` (`X-Login-Token`)
- Yalnız `role=yonetici` kabul edilir; kurye/restoran hesabı "Bu panel yönetici hesabıyla açılır." görür
- Oturum düşerse (401/403) giriş ekranı otomatik açılır; **Çıkış** token'ları temizler (`adm-login.js`)
- Mini App ile aynı token modeli → panelde giriş yapan kullanıcı Mini App'te tekrar giriş yapmaz (aynı origin'de)

## Kabuk

- **Sol menü** (220 px, daralt 56 px): `SAHA · OPERASYON · SİSTEM` grupları; mobilde çekmece + scrim
- **Üst bar**: hamburger · marka · arama · `N online` · `Havuz N` · mod (`CANLI`/`MİMİK`) · kullanıcı
- **Tema**: `adm.css` — koyu palet `#0f1113 / #17191c / #23272b`, vurgu `#8fc79a`, 13 px gövde, kalın yazı ≤500
- **Mobil**: aynı HTML; `@media (max-width:900px)` ile kart düzeni, KPI 2 sütun, arama gizli

## Klavye kısayolları

| Tuş | İş |
|---|---|
| `/` | aramaya git |
| `g` + `s/k/r/o/m/v/y/b/i/p` | Saha · Kuryeler · Restoranlar · Ödemeler · Mesaj · Raporlar · Sistem · Bakım · Bilgi · Profil |
| `Esc` | çekmeceyi / sheet'i kapat |

## Masaüstü davranışı

- Kuryeler/Restoranlar: **tablo** (sıralanabilir başlık, satır seçimi, toplu Aktif/Pasif, CSV); mobilde kart
- Saha: ≥1100 px'te **3 kolon** (Geciken · Havuz · Kurye durumu), satıra tıkla → **sağ drawer** sipariş kartı
- Raporlar: aralık (Bugün/Hafta/Ay/Tümü/Aralık) + bölge grafiği + kurye/restoran tabloları + CSV
- Sheet'ler ≥901 px'te sağ panel olarak açılır (440 px)

## Dosyalar

| Dosya | Görev |
|---|---|
| `cf/public/admin.html` | kabuk + giriş ekranı iskeleti |
| `cf/public/adm.css` | tema (yalnız `body.adm2` kapsamında) |
| `cf/public/adm-login.js` | telefon/PIN girişi, oturum kapısı |
| `cf/public/admin.js` | ekranlar, menü (`ICONS`/`navItem`), tablo yardımcıları (`tbl/thSort/bindBulk/csvIndir`), kısayollar |
| `cf/src/apiadmin.ts` | `/yonetim/*` uçları (rapor aralığı, tek sipariş) |

## Sürüm

Asset'ler `?v=N` ile sabitlenir; `adm.css` ve `adm-login.js` **`SURUMLU`** listesindedir.
Değişiklikte: `?v=N` artır → `python3 tools/surum-kontrol.py --muhurle`.

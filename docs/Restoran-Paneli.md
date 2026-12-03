# Restoran Paneli (web)

Restoranların **kasasındaki bilgisayardan / tabletten** kurye çağırdığı web arayüzü.
Mini App'teki restoran akışıyla **aynı API**'yi kullanır; veri tek yerde.

## Adres
| Yol | Ne |
|---|---|
| `https://panel.packonexpress.com/restoran` | Restoran paneli |
| `https://panel.packonexpress.com/restoran` | Aynı sayfa (yönetici host'u) |

Rota `cf/src/index.ts` içinde `no-store` ile servis edilir; `wrangler.jsonc → run_worker_first` listesindedir.

## Giriş
- **Telefon + 4 haneli PIN** → `/api/giris` (yalnız `role=restoran`)
- İlk girişte `pin_must_change` ise panel aynı PIN ile onaylar (`/api/pin/degistir`), ardından `/api/pin/dogrula` ile `pinToken` alır
- Her istek `X-Login-Token` + `X-Pin-Token` ile; oturum `localStorage` (`rs_login`, `rs_pin`, `rs_ad`)
- Çıkış → token temizlenir

## Ekranlar
| Ekran | Ne yapar | Uçlar |
|---|---|---|
| **Kurye Çağır (tek sayfa)** | **Sol:** bölge · ödeme · not + **HAVUZA AT** / **KURYEYE AT (QR)**. **Sağ:** kart ızgarası — havuza atılan “Havuza gönderiliyor…” → **paket havuzda göründüğü an kart kalkar**, talep no “Son gönderilenler”de kalır, QR’lı kartta kod + QR + geri sayım (okutulunca kaybolur), her kartta **İptal**, üstte **Temizle** | `POST /restoran/talep` (→ `packages[]`), `POST /restoran/atama-ac`, `GET /restoran/atama-durum`, `POST /restoran/atama-iptal`, `POST /paket/:id/iptal` |
| **Paketlerim** | 7 filtre · tablo · **satır → paket kartı** (detay) · **İptal** (gerekçe + hakediş önizleme) · **kurye iptal bildirimleri** (Tamam) | `GET /restoran/paketlerim`, `/restoran/iptaller`, `/restoran/iptal-onizleme`, `POST /paket/:id/iptal`, `POST /restoran/iptal-tamam` |
| **Rapor** | **Paket \| Ödeme** sekmeleri · Bugün/Hafta/Ay/Tümü/**Aralık** · Paket: KPI + bölge grafiği · Ödeme: KPI + **kurye kartları** → **kurye dökümü** + **Tümünü ödendi** | `/restoran/rapor`, `/restoran/odemeler`, `/restoran/odemeler/kurye`, `POST /restoran/odeme` |
| **Sistem** | Çalışma saatleri (açılış/kapanış/limit/öncelik) · **Bölgeler** (salt okunur) · **Fiyatlandırma tablosu** (km aralıkları + 10 km üzeri ek) · **Ödeme tipleri** · **Kurallar tam metni** | `/api/sistem` |
| **Profil** | Hesap bilgisi + **PIN değiştir** | `/api/oturum`, `POST /api/pin/degistir` |
| **Destek** | Yönetici kartları + **Ara** | `GET /api/destek` |

## Tasarım
- Koyu tema (`adm.css` + `restoran.css`), masaüstü öncelikli; **≤820 px** mobilde satırlar 2 kolona düşer
- Sol menü 220 px / daralt 56 px; mobilde çekmece
- Tablolar `p-tbl`, durum rozetleri: `Havuzda` (amber) · `Yolda` (mavi) · `Teslim` (yeşil) · `İptal` (kırmızı)

## Dosyalar
| Dosya | Görev |
|---|---|
| `cf/public/restoran.html` | Kabuk + giriş ekranı |
| `cf/public/restoran.css` | Sayfaya özel stiller (satırlar, QR kartları, toast, mobil) |
| `cf/public/restoran.js` | Çekirdek: giriş, menü, istek/kimlik, yönlendirme |
| `cf/public/restoran-gorunum.js` | QR yardımcıları (`qrBas`, `qrKartlar`, `qrIzle`) |
| `cf/public/restoran-cagir.js` | **Tek sayfa Kurye Çağır** (form + kart ızgarası + canlı izleme) |
| `cf/public/restoran-paket.js` | Paketlerim · paket kartı · iptal · kurye iptal bildirimleri |
| `cf/public/restoran-rapor.js` | Rapor (Paket \| Ödeme) · kurye dökümü · toplu ödeme |
| `cf/public/restoran-menu.js` | Sistem · Profil · Destek |

## Notlar
- QR kütüphanesi: `vendor/qrcode.min.js` (**qrcode-generator**, global `qrcode(...)`) — `QRCode` değil.
- QR kartı canlı izleme 4 sn’de bir; kurye kabul edince kart yeşile döner.
- Paket satırı en fazla `settings.max_packages` (10).
- Mobil uygulama ile aynı hakediş/iptal kuralları geçerli (tek API).

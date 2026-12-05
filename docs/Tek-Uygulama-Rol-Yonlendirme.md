# Tek Uygulama + Tek Giriş + Rol Bazlı Arayüz (Model B)

**Karar (05.12.2026):** Tek uygulama (Android APK + iOS PWA/native) · **tek giriş** · giriş sonrası **role göre arayüz**.
A ve C modelleri reddedildi: A'da telefonda restoran/yönetici deneyimi yok; C'de 3× mağaza/izin/imza yükü var.

## Hedef akış
```
APK / PWA açılır
   └─ /giris  (telefon + 4 haneli PIN)
        ├─ rol = kurye    → /kurye     (havuz, paketlerim, vardiya)
        ├─ rol = restoran → /restoran  (Kurye Çağır, Paketlerim, Rapor)
        └─ rol = yonetici → /admin     (Saha, Kuryeler, Raporlar, Sistem)
```
- Oturum cihazda hatırlanır (refresh token) → sonraki açılışta **doğrudan kendi ekranı**.
- Derin linkler korunur: `/kurye?atama=<token>` (QR), `/restoran`, `/admin` doğrudan açılabilir.
- **Rol kontrolü sunucuda** (`/api/*` 403 döner); istemci yalnız yönlendirme yapar.
- Kök `/` → **`/giris`** (eski `/admin` yönlendirmesi kaldırılır).

## Neden bu model
| Ölçüt | A (3 URL, APK=kurye) | **B (tek uygulama + router)** | C (3 APK) |
|---|---|---|---|
| Mağaza yükü | 1 | **1** | 3 |
| Telefonda restoran/yönetici deneyimi | ✗ | **✓** | ✓ |
| Rol değişince yeni kurulum | gerekir | **gerekmez** | gerekir |
| Bakım/kod | düşük | **düşük** | yüksek |

## İş kalemleri
| # | İş | Durum |
|---|---|---|
| 1 | `cf/public/giris.html|js|css` — PIN formu, `/api/giris` → `role` → `location.replace` | ⏳ |
| 2 | Router rotası: `/giris` (`index.ts` + `wrangler.jsonc` run_worker_first + `HTML_DOSYALARI`) | ⏳ |
| 3 | Kök `/` → `/giris` 302 (panel host) | ⏳ |
| 4 | APK `server.url` → `…/giris` · **3.2.0 (kod 7)** CI derlemesi | ⏳ |
| 5 | Oturum hatırlama: `/giris` açılışta token varsa role göre atla | ⏳ |
| 6 | Rol bazlı `manifest` (`start_url: /giris`) | ⏳ |
| 7 | e2e: 3 rol → doğru ekran · yanlış rol 403 · QR derin linki | ⏳ |
| 8 | Yönetici için “Kurye/Restoran ekranını gör” (act-as) düğmesi | ⏳ (opsiyonel) |

## Riskler
| Risk | Önlem |
|---|---|
| Yanlış hesap ile giriş | Sunucu 403 + “Bu ekran rolünüze kapalı” mesajı |
| Eski APK (kurye’ye kilitli) | 3.2.0’a güncelleme; eski sürümler çalışmaya devam eder |
| Kök `/` değişimi | `/admin`, `/restoran`, `/kurye` **aynen** çalışır |

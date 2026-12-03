# Saha Gözlemi #1 — gerçek cihaz + emülatör turu

> Doldurulacak: 03.12.2026 · cihaz: Xiaomi 23124RA7EO (Android 15) + emülatörler

## 1. Ortam
| Bileşen | Değer |
|---|---|
| APK | 2.0.0 (TWA, `com.packonexpress.kurye`) |
| Gerçek cihaz | Xiaomi 23124RA7EO · Android 15 · Chrome ✔ |
| Emülatörler | `kurye1`, `kurye2`, `restoran` (Pixel 6 · Android 15 · Play imajı) |
| Sunucu | `https://panel.packonexpress.com` |

## 2. Push ölçümü (gerçek FCM)
| Deneme | push | Sunucu ms | Uçtan uca ms | Not |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| **p50 / max** | | | | |

Komut: `python3 tools/push-olcum.py --base https://panel.packonexpress.com --hesap <kurye_id> --tekrar 3`

## 3. TWA doğrulaması
- [ ] Uygulama açılışta **tam ekran** (URL çubuğu yok) → `assetlinks` doğrulandı
- [ ] Geri tuşu davranışı doğru (sayfa içi geri, uygulamadan çıkış)
- [ ] Çentik / durum çubuğu ile içerik çakışmıyor (safe-area)

## 4. Akış kontrolü
| Adım | Sonuç | Not |
|---|---|---|
| Giriş (telefon+PIN) | | |
| Havuzdan paket kabul | | |
| KM gir → Teslim et | | |
| Vardiya seçimi (`/vardiya`) | | |
| Uygulama kapalıyken bildirim | | |
| Bildirime dokun → `/kurye` açılışı | | |
| Restoran paneli (emülatör/Chrome) sipariş → kurye görür | | |

## 5. Bulgular
| # | Bulgu | Önem | Aksiyon |
|---|---|---|---|
| 1 | | | |
| 2 | | | |

## 6. Karar
- [ ] Canlı kullanıma hazır
- [ ] Düzeltme gerekli (madde: …)

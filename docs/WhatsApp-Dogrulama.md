# WhatsApp Doğrulama (OTP) Kurulumu

Giriş artık **üç adımlı**: telefon + PIN → **WhatsApp’tan gelen 4 haneli kod** → oturum.
PIN hatırlatma da aynı kanalı kullanır: **telefon → mevcut PIN WhatsApp’a gönderilir** (yöneticiye gerek yok).

Kod üretimi ve doğrulaması Worker içinde (`cf/src/otp.ts`); gönderim Meta **WhatsApp Cloud API** ile (`cf/src/whatsapp.ts`).
Kod D1’de yalnız PBKDF2 özetiyle tutulur, 5 dakika geçerlidir, tek kullanımlıktır, 5 hatalı denemede kapanır.

## 1. Meta tarafı (tek seferlik)

1. <https://business.facebook.com> → işletme hesabı (varsa atla).
2. <https://developers.facebook.com/apps> → **Create app** → tür: **Business** → ad: `PackOn Express`.
3. Uygulama panelinde **WhatsApp → API Setup**:
   - Test numarası hazır gelir (ücretsiz, 5 alıcı numarası eklenebilir) veya kendi numaranızı bağlarsınız.
   - Buradaki **Phone number ID** değerini not edin → `WA_PHONE_ID`.
4. **Kalıcı jeton**: Business Settings → **System users** → yeni sistem kullanıcısı (Admin) →
   **Add assets** → uygulamanız → tam denetim → **Generate token** → izin: `whatsapp_business_messaging`,
   `whatsapp_business_management` → jetonu kopyalayın → `WA_TOKEN` (bir kez gösterilir).
5. **Şablon** (24 saat penceresi dışında da mesaj gidebilmesi için zorunlu):
   - WhatsApp Manager → **Message templates** → **Create template**
   - Kategori: **Utility** · Ad: `packon_dogrulama` · Dil: **Turkish (tr)**
   - Gövde: `PackOn Express doğrulama kodunuz: {{1}}`
   - Onay genelde 1–24 saat sürer. Onaylanınca `WA_SABLON=packon_dogrulama`, `WA_DIL=tr`.

## 2. Worker sırları

```bash
cd cf
npx wrangler secret put WA_TOKEN        # sistem kullanıcısı jetonu
npx wrangler secret put WA_PHONE_ID     # Phone number ID (sayı)
npx wrangler secret put WA_SABLON       # packon_dogrulama
npx wrangler secret put WA_DIL          # tr
npx wrangler secret put WA_SABLON_PIN   # (opsiyonel) PIN hatırlatma şablonu: packon_pin_hatirlatma
```

veya tek komut: `./tools/whatsapp-kur.sh` (soruları yanıtlayın).

> Sırlar tanımlı değilken **giriş telefon+PIN ile eskisi gibi çalışır** (kilitlenme olmaz);
> “PIN’imi unuttum” düğmesi pasif görünür: “yöneticinizden isteyin”.

## 3. Doğrulama

```bash
curl -s https://panel.packonexpress.com/api/sifirla/durum
# {"aktif":true,"kanal":"whatsapp","kod_uzunluk":4}
```

- `/giris` → telefon + PIN → “Doğrulama kodu” ekranı, WhatsApp’tan 4 hane gelir.
- Yanlış kod: kalan deneme sayısı gösterilir; 5 hatalı denemede kod kapanır.
- Aynı hesaba 45 saniyede bir kod istenebilir (spam koruması).
- **PIN’imi unuttum**: `/giris` → telefon → **mevcut PIN** WhatsApp’a gider → “PIN gönderildi” → giriş ekranına dönüş → mevcut PIN ile giriş.
  - PIN kasada (`accounts.pin_enc`, AES-GCM, anahtar `AUTH_SECRET`’tan) yoksa (eski kayıt) **yeni PIN üretilir**, hem kaydedilir hem gönderilir.
  - Aynı numaraya 45 saniyede bir istek (spam koruması).

## 4. Kuru çalışma (test)

Gerçek mesaj atmadan akışı denemek için (yalnız test ortamı):

```bash
# .dev.vars içinde
WA_TOKEN=test
WA_PHONE_ID=1
WA_KURU=1        # ağa çıkmaz; kod yanıtta "test_kod" olarak döner
```

`WA_KURU` **canlıda asla tanımlanmaz** (tanımlıysa kod yanıtta görünür).

## 5. Maliyet

- Meta Cloud API: hizmet (utility) şablon konuşmaları Türkiye için ücretlidir (~$0.005–0.01/konuşma);
  24 saat içinde aynı kullanıcıya ikinci kod ücretsiz sayılır. Test numarası ücretsizdir.
- SMS’e geçiş (sonraki faz): Roadmaps → “SMS ile doğrulama” (sağlayıcı: Netgsm/İletimerkezi, `SMS_API_KEY` sırrı hazır).

## 6. Tuzaklar

- **Şablon onaylanmadan** `WA_SABLON` yazarsanız gönderim `132000` hatası verir → düz metin moduna dönün (`WA_SABLON` boş).
- Test numarası yalnız **doğrulanmış alıcılara** mesaj atar (API Setup → “To” listesi).
- `WA_TOKEN` süreli (24 saat) jeton olursa yarın çalışmaz → **System user** jetonu kullanın.
- Kod yanıtta `test_kod` görünüyorsa `WA_KURU` yanlışlıkla canlıya konmuştur → hemen silin.
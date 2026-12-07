# WhatsApp Doğrulama (OTP) Kurulumu

**Kapsam (07.12.2026 kararı):** WhatsApp doğrulaması **yalnızca “Şifremi unuttum”** akışında kullanılır.
Giriş **telefon + şifre** ile tek adımdır; kullanıcıya girişte kod sorulmaz.
PIN hatırlatma da aynı kanalı kullanır: **telefon → mevcut PIN WhatsApp’a gönderilir** (yöneticiye gerek yok).

Kod üretimi ve doğrulaması Worker içinde (`cf/src/otp.ts`); gönderim Meta **WhatsApp Cloud API** ile (`cf/src/whatsapp.ts`).
Kod D1’de yalnız PBKDF2 özetiyle tutulur, 5 dakika geçerlidir, tek kullanımlıktır, 5 hatalı denemede kapanır.

## 0. Hangi hesapla giriş yapmalı?

**Kişisel hesap (yunusozkarakasoglu@gmail.com) sorun değil.** Uygulamayı hangi Facebook hesabıyla
oluşturduğun, mesaj gönderimini etkilemez; önemli olan **işletme portföyü (Business portfolio)** ve
**gönderen numaranın sahipliği**dir.

Önerilen sıra:
1. Kişisel hesapla gir → **Create app** → *Business*.
2. Uygulamayı **PackOn Express** işletme portföyüne bağla (yoksa oluştur). Portföy adı faturada ve
   şablon onaylarında görünür; kişisel profil adı görünmez.
3. İş bitince **Business settings → People/Users → Add** ile `packonexpress@gmail.com` hesabını
   **Admin** olarak ekle → uygulama tek kişiye bağlı kalmaz.
4. Faturalama/kart bilgisi portföye eklenir (kişisel kart kullanılabilir, fatura portföy adına kesilir).
5. Kişisel hesapta **iki adımlı doğrulamayı** aç (uygulama erişimi kaybedilirse kurtarma gerekir).

Uyarılar:
- Gerçek (test dışı) gönderen numara, normal WhatsApp/WhatsApp Business uygulamasında **aktif olmamalı**;
  önce o uygulamadan numarayı silmen gerekir. Meta test numarası bu adımı gerektirmez.
- Gerçek numaraya geçerken Meta **işletme doğrulaması** (vergi/ticaret belgesi) ister — test numarası istemez.

## 1. Meta tarafı (tek seferlik)

1. <https://business.facebook.com> → işletme hesabı (varsa atla).
2. <https://developers.facebook.com/apps> → **Create app** → tür: **Business** → ad: `PackOn Express`.
3. Uygulama panelinde **WhatsApp → API Setup**:
   - Test numarası hazır gelir (ücretsiz, 5 alıcı numarası eklenebilir) veya kendi numaranızı bağlarsınız.
   - Buradaki **Phone number ID** değerini not edin → `WA_PHONE_ID`.
4. **Kalıcı jeton (ZORUNLU)**: Business Settings → **System users** → yeni sistem kullanıcısı (Admin) →
   **Add assets** → Apps → uygulamanız → tam denetim (+ WhatsApp accounts) → **Generate token** →
   izin: `whatsapp_business_messaging`, `whatsapp_business_management` → **Token expiration: Never** → `WA_TOKEN`.
   - Doğrulama: `curl "https://graph.facebook.com/v21.0/debug_token?input_token=<TOKEN>" -H "Authorization: Bearer <TOKEN>"`
     → `type:"SYSTEM_USER"`, `expires_at:0`, `is_valid:true` olmalı.
   - **API Setup ekranındaki “Generate token” kısa ömürlüdür (24 saat) ve yenisi üretilince eskisi iptal olur**
     → saha hatası `401 code=190 Authentication Error` bundan çıkar. 07.12.2026’da yaşandı, System User jetonuyla çözüldü.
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

## 2.1 Pilot güvenliği (test numarası aşaması)

Meta **test numarası** yalnız önceden eklenmiş **5 alıcıya** mesaj atabilir. Bu yüzden kod gönderimi
başarısız olursa (örn. `131030` alıcı listede yok) sistem **kimseyi kilitlemez**: o hesap tek adımlı
(telefon + şifre) girişe düşer ve durum `app_logs`'a yazılır.

- `OTP_ZORUNLU=1` sırrı tanımlanırsa **kilit** davranışına döner (kod gitmezse giriş 502). Gerçek numaraya
  geçildiğinde bu sır eklenir.
- Pilot sırasında izin listesi: yönetici numarası (0551 009 85 29). Diğer hesaplar şifre ile girer.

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

## 3.1 Şablon (24 saat penceresini beklemeden gönderim)

| Şablon | Kategori | Dil | Durum |
| --- | --- | --- | --- |
| **`packon_giris_sifresi`** | **AUTHENTICATION** | tr | ID `1278284067855400` |

- Gövde Meta standardında: `{{1}}` = şifre + güvenlik önerisi + **“Kodu kopyala”** düğmesi (`OTP/COPY_CODE`), 15 dk geçerlilik alt bilgisi.
- **Utility olarak açmak reddedilir** (`INCORRECT_CATEGORY`) — kimlik bilgisi gönderimi Meta’da **Authentication** sayılır.
- Authentication şablonunda `BODY.text` **gönderilemez**; yalnız `add_security_recommendation` kullanılır (hata `2388042`).
- Onaylanınca tek komut: **`./tools/wa-sablon-kur.sh`** → `WA_SABLON_PIN` sırrını yazar (deploy gerekmez).
- Onay öncesi düz metin yolu çalışmaya devam eder (yalnız 24 saat penceresi açıkken).

## 4. Kuru çalışma (test)

Gerçek mesaj atmadan akışı denemek için (yalnız test ortamı):

```bash
# .dev.vars içinde
WA_TOKEN=test
WA_PHONE_ID=1
WA_KURU=1        # ağa çıkmaz; kod yanıtta "test_kod" olarak döner
```

`WA_KURU` **canlıda asla tanımlanmaz** (tanımlıysa kod yanıtta görünür).

## 5. Maliyet (araştırma — 07.12.2026)

**Model:** 1 Temmuz 2025’ten beri Meta **konuşma başına değil, teslim edilen mesaj başına** ücret alıyor.
Ücret iki değişkene bağlı: **mesaj kategorisi** + **alıcının ülke kodu**. Kullanıcıdan gelen mesajlar ücretsiz,
teslim edilmeyen mesaj ücretlenmez. (Kaynak: Meta “Pricing on the WhatsApp Business Platform”, 1 Ekim 2026 tarifesi.)

**Türkiye (+90) liste fiyatları (1 Ekim 2026):**

| Kategori | Bizde kullanım | Mesaj başına |
| --- | --- | --- |
| **Authentication** | giriş doğrulama kodu | **$0,0009** |
| **Utility** | **PIN hatırlatma** (“şifreniz: 1234”) | **$0,0009** |
| Service | kullanıcı yazdıktan sonraki 24 saat içinde serbest yanıt | $0,0009 (ayda **1.000 ücretsiz**/numara) |
| Marketing | kampanya (kullanmıyoruz) | $0,0109 |

**Bizim hacimde pratik maliyet** (1 USD ≈ 42 TL):

| Aylık şifre hatırlatma | Meta ücreti | ≈ TL |
| --- | --- | --- |
| 100 | $0,09 | ≈ 4 TL |
| 1.000 | $0,90 | ≈ 38 TL |
| 10.000 | $9,00 | ≈ 380 TL |

**Karşılaştırma:** Twilio WhatsApp ≈ $0,005–0,05/mesaj → Meta’nın **5–50 katı**. Netgsm SMS ≈ 0,05–0,15 TL/mesaj.

**Önemli notlar**
- **Ödeme yöntemi zorunlu:** kart tanımlı değilse ücretsiz servis kotası dışında gönderim yapılamaz.
- **Meta test numarası ücretsiz**: yalnız önceden doğrulanmış 5 alıcıya gönderir (pilot test için yeterli).
- **Hacim indirimi** yalnız utility/authentication: TR’de utility 100.000, authentication 300.000 mesajdan sonra indirim başlar.
- **Utility şablonu 24 saat penceresinde de ücretli** (1 Tem 2025–30 Eyl 2026 arası ücretsizdi; 1 Eki 2026’da kaldırıldı).
- Şablon **Authentication** olarak onaylanırsa içine promosyon metni konulamaz; karışık içerik marketing’e sayılır (12 kat pahalı).

**Sonuç:** Aylık birkaç bin şifre hatırlatma için maliyet **~₺40/ay** seviyesinde; SMS’e göre benzer, Twilio’ya göre çok daha ucuz.

## 6. Tuzaklar

- **Mesaj “geldi” görünmüyor ama wamid var:** WhatsApp, tanınmayan işletme numarasından gelen mesajları
  **İleti istekleri (Message requests)** klasörüne koyar. Kullanıcı: Sohbetler → ⋮ → **İleti istekleri** →
  numara (`+1 555 645 0451`) → “Kabul et / Ekle”. Numara kişilere eklenirse doğrudan gelen kutusuna düşer.
- **24 saat penceresi:** kullanıcı işletme numarasına **kendisi** yazarsa 24 saat boyunca şablon olmadan
  serbest metin gönderilebilir. Aksi hâlde onaylı **şablon** gerekir (Test aşamasında da geçerli).
  **Dikkat:** pencere kapalıyken API yine de `wamid` döner (hata vermez) ama mesaj **teslim edilmez** →
  “gönderdim ama gelmedi” durumunun ana nedeni budur. Kullanıcıdan bir kez “merhaba” mesajı alınca düzelir.
  07.12.2026’da canlı doğrulandı: “merhaba” öncesi gelmedi, sonrası aynı istek anında geldi.
- **`131030 Recipient phone number not in allowed list`:** test numarası yalnız izin listesindeki 5 numaraya
  gönderir (Production setup → Add recipient).

- **Şablon onaylanmadan** `WA_SABLON` yazarsanız gönderim `132000` hatası verir → düz metin moduna dönün (`WA_SABLON` boş).
- Test numarası yalnız **doğrulanmış alıcılara** mesaj atar (API Setup → “To” listesi).
- `WA_TOKEN` süreli (24 saat) jeton olursa yarın çalışmaz → **System user** jetonu kullanın.
- Kod yanıtta `test_kod` görünüyorsa `WA_KURU` yanlışlıkla canlıya konmuştur → hemen silin.
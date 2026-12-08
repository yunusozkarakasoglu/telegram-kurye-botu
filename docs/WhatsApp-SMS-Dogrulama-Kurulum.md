# WhatsApp + SMS Doğrulama Sistemi Nasıl Kurulur
### Uçtan uca kurulum kılavuzu (kodsuz hesap açmadan canlıya — adım adım, tuzaklarıyla)

> **Bu doküman kimin için:** Kendi uygulamasına “telefon doğrulama / şifre hatırlatma / OTP” eklemek isteyen geliştirici veya işletme sahibi.
> **Kapsam:** Karar verme → Meta hesabı → şablon onayı → gerçek numara → ödeme → kod (OTP) mimarisi → SMS alternatifi → test → operasyon.
> **Yazıldığı tarih:** 07.12.2026 · **Referans uygulama:** PackOn Express (Cloudflare Workers + D1) — aynı akış başka yığında da (Node/PHP/Laravel) birebir kurulabilir.

---

## 0. Özet: 60 saniyede yol haritası

```
(1) KARAR            Hangi kanal? WhatsApp / SMS / API'siz yönetici onaylı
(2) META HESABI      Business portföyü + developer kaydı + uygulama
(3) TEST NUMARASI    Ücretsiz numara + izin listesi (5 alıcı)  → BUGÜN ÇALIŞIR
(4) ŞABLON           Authentication şablonu → Meta onayı (1-15 dk)
(5) İŞLETME DOĞR.    Vergi/ticaret belgesi (1-5 iş günü)
(6) GERÇEK NUMARA    WhatsApp'tan silinmiş numara + kod doğrulama
(7) ÖDEME            Kart (mesaj başına ~$0,0009 TR)
(8) YAZILIM          OTP üretimi + güvenli saklama + uçlar + arayüz
(9) TEST             İzin listesi + canlı uç testleri + e2e
(10) OPERASYON       Log/izleme, jeton, şablon sürümü, kesinti planı
```

**En kritik 3 bilgi (çünkü en çok burada takılınıyor):**
1. **24 saat penceresi:** Kullanıcı size yazmadıysa **onaylı şablon** şart. Onaysız metin gönderirseniz API **hata vermez, `wamid` döner ama mesaj teslim edilmez.**
2. **Jeton türü:** API ekranındaki “Generate token” **24 saatlik** ve yenisi üretilince **eskisi iptal olur**. Kalıcı çözüm: **System User** jetonu (`expires_at: 0`).
3. **Şifre/kod gönderimi = AUTHENTICATION kategorisi.** “Utility” olarak açarsanız Meta `INCORRECT_CATEGORY` ile reddeder.

---

## 1. Karar: hangi kanal?

| Yöntem | API/anahtar | Ücret | Kurulum | Ne zaman seçilir |
| --- | --- | --- | --- | --- |
| **WhatsApp Cloud API** | Meta app + jeton | TR: auth/utility **~$0,0009/mesaj** | 1–3 gün (şablon hemen, gerçek numara doğrulama sonrası) | Kullanıcı kitlesi WhatsApp ağırlıklı (TR’de %90+) |
| **SMS (Netgsm / İletimerkezi)** | API anahtarı + başlık (originator) onayı | ~0,05–0,15 TL/SMS | 1–2 gün | WhatsApp’a erişemeyen kullanıcı, yedek kanal |
| **E-posta (Resend/SendGrid)** | API anahtarı (+DKIM/SPF) | 3.000 mail/ay ücretsiz (Resend) | 1–2 saat | Yalnız bilgilendirme; **şifre göndermek için zayıf** |
| **API’siz (yönetici onaylı)** | Yok | 0 | 1 gün (kendi paneliniz) | Pilot, düşük hacim, “hemen çalışsın” |

**Öneri:** Ana kanal WhatsApp, yedek SMS. İkisini de **aynı OTP tablosu** ve **aynı uç sözleşmesi** ile kurun; kanal yalnızca “gönderici” katmanında değişsin (bkz. §9).

---

## 2. Meta tarafı: hesap ve uygulama

### 2.1 Hangi hesapla giriş yapmalı?
Kişisel Facebook hesabı **sorun değildir**. Önemli olan **işletme portföyü (Business portfolio)** ve **gönderen numaranın sahipliğidir**.
- Uygulamayı kişisel hesapla açın, **PackOn Express** gibi bir işletme portföyüne bağlayın (faturada portföy adı görünür, kişisel ad görünmez).
- İş bitince `Business settings → Users → Add` ile kurumsal hesabı **Admin** ekleyin (tek kişiye bağlı kalmasın).
- Kişisel hesapta **iki adımlı doğrulamayı** açın.

### 2.2 Developer kaydı
1. <https://developers.facebook.com/> → sağ üst **Get Started / Register**
2. Telefon veya e-posta doğrulaması → **Register as developer**
3. Doğrulama başarısızsa: profil telefonu doğrulanmış olmalı, 2FA açık olmalı.

> **Tuzak:** `developers.facebook.com/docs/...` sayfaları **dokümantasyon indeksidir** (yüzlerce başlık listeler). Uygulama oluşturma ekranı **`/apps/creation/`** adresindedir.

### 2.3 Uygulama oluşturma (ekran ekran)
1. <https://developers.facebook.com/apps/creation/>
2. **App name:** `PackOn Express` · **App contact email:** size ulaşılabilen adres → **Next**
3. **Use case:** **“Connect with customers through WhatsApp”** seçin → **Next**
   *(Bu use case WhatsApp ürününü ve gerekli izinleri otomatik ekler. `Other` seçmek ürünü sonradan elle eklemek demektir.)*
4. **Business:** mevcut portföyü seçin veya **Create a business portfolio**
5. **Requirements:** genelde “No requirements” → **Next**
6. **Overview → Create app**  → Facebook **şifre doğrulaması** isteyebilir (yalnız siz girebilirsiniz)
7. Dashboard’da **Add product → WhatsApp → Set up**

### 2.4 Test numarası (ücretsiz, bugün çalışır)
`WhatsApp → API Setup` ekranı:
| Alan | Örnek (referans uygulama) |
| --- | --- |
| Test numarası | `+1 (555) 645-0451` |
| **Phone number ID** | `1553809384475477` |
| **Messaging (WABA) ID** | `2644269292755629` |
| Access token | `EAAG…` (bu ekran **24 saatlik** jeton verir — bkz. §2.5) |

**Alıcı ekleme (zorunlu):** `Recipient → Select a recipient number → Add recipient phone number` → ülke (**TR +90**) → numarayı **başında 0 olmadan** girin (`5510098529`) → WhatsApp’a gelen 6 haneli kodu girin.
- Test numarası **en fazla 5 alıcıya** mesaj atabilir.
- İzin listesinde olmayan numaraya gönderim → `131030 Recipient phone number not in allowed list`.

### 2.5 Kalıcı jeton (ZORUNLU — yoksa 24 saatte sistem düşer)
1. <https://business.facebook.com/settings/system-users> → **Add**
   - Name: `packon-bot` · Role: **Admin** → Create
2. **Add assets** → **Apps** → uygulamanız → *Full control* · (varsa) **WhatsApp accounts** → *Full control*
3. **Generate new token** → App seç → izinler:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
   - **Token expiration: Never**
4. Doğrulama:
```bash
curl -s "https://graph.facebook.com/v21.0/debug_token?input_token=$TOKEN" -H "Authorization: Bearer $TOKEN"
# Beklenen: {"data":{"type":"SYSTEM_USER","is_valid":true,"expires_at":0,"scopes":[...]}}
```

> **Saha kanıtı:** API Setup’tan alınan 24 saatlik jetonla çalışan sistem ertesi gün
> `401 code=190 Authentication Error` verdi; System User jetonuna geçilince sorun kalıcı olarak çözüldü.

---

## 3. Şablon (template): kategori seçimi ve yapı

Şablon = Meta’nın önceden onayladığı mesaj kalıbı. **Kullanıcı size yazmadığında** yalnız şablon gönderebilirsiniz.

### 3.1 Kategori nasıl seçilir? (en çok hata burada)
| İçerik | Kategori |
| --- | --- |
| **Şifre / OTP / doğrulama kodu / giriş bilgisi** | **AUTHENTICATION** |
| Sipariş kargoda, randevu hatırlatma, fatura bildirimi | UTILITY |
| Kampanya, indirim, duyuru | MARKETING |
| Kullanıcı yazdıktan sonraki 24 saat içinde serbest yanıt | SERVICE |

> **Gerçek vaka:** “PackOn Express şifreniz: {{1}}” metni **UTILITY** olarak gönderildi → `status: REJECTED`, `rejected_reason: INCORRECT_CATEGORY`.
> Aynı içerik **AUTHENTICATION** olarak onay sürecine girdi.

### 3.2 Authentication şablonunun doğru yapısı
Authentication şablonlarında **`BODY.text` yazılamaz** (`2388042 “BODY bileşeninde beklenmeyen alan (text)”`). Doğru yapı:

```json
POST https://graph.facebook.com/v21.0/{WABA_ID}/message_templates
{
  "name": "packon_giris_sifresi",
  "language": "tr",
  "category": "AUTHENTICATION",
  "components": [
    { "type": "BODY", "add_security_recommendation": true },
    { "type": "FOOTER", "code_expiration_minutes": 15 },
    { "type": "BUTTONS", "buttons": [ { "type": "OTP", "otp_type": "COPY_CODE", "text": "Kodu kopyala" } ] }
  ]
}
```

- Gövde metnini Meta standardı belirler: `{{1}}` = kod/şifre + güvenlik önerisi.
- `OTP/COPY_CODE` → kullanıcıda “Kodu kopyala” düğmesi çıkar (mobilde dönüşümü artırır).
- Zorunlu değil ama önerilir: `code_expiration_minutes`.

### 3.3 Onay süreci
```
POST → PENDING → (Meta otomatik + gerekirse insan incelemesi) → APPROVED | REJECTED
```
- Süre: genelde **1–15 dakika**, en fazla **24 saat**.
- Durum sorgulama:
```bash
curl -s "https://graph.facebook.com/v21.0/{WABA_ID}/message_templates?fields=name,status,category,language,rejected_reason" \
  -H "Authorization: Bearer $TOKEN"
```
- Reddedilirse `rejected_reason` ne diyorsa **onunla** düzeltin (kategori, değişken sayısı, promosyon ibaresi, dil).

### 3.4 Şablonu koda bağlama
```json
{
  "messaging_product": "whatsapp",
  "recipient_type": "individual",
  "to": "905510098529",
  "type": "template",
  "template": {
    "name": "packon_giris_sifresi",
    "language": { "code": "tr" },
    "components": [ { "type": "body", "parameters": [ { "type": "text", "text": "5536" } ] } ]
  }
}
```
> Şablon onaylanmadan gönderim: `132001 Template name does not exist in the translation`.

---

## 4. 24 saat penceresi (customer service window) — en sık “mesaj gelmiyor” nedeni

- Kullanıcı işletme numarasına **kendisi** yazdığında 24 saatlik pencere açılır; bu sürede **şablonsuz serbest metin** gönderilebilir.
- Pencere kapalıyken serbest metin gönderilirse **API 200 döner ve `wamid` verir ama WhatsApp mesajı teslim etmez.**
  - Saha kanıtı: aynı istek, kullanıcı numaraya “merhaba” yazmadan **gelmedi**; yazdıktan sonra **anında geldi**.
- Bu yüzden “gönderdim ama gelmedi” şikâyetinde **ilk bakılacak yer** teslim penceresidir.

**Çözüm:** Authentication/Utility şablonu onaylatın → pencere beklemeden gönderim.

### 4.1 “İleti istekleri / arşiv” sorunu
Tanınmayan işletme numarasından gelen ilk mesajlar, WhatsApp’ta gelen kutusu yerine **istek/arşiv** tarafına düşebilir.
- Kullanıcıya söylenecek: WhatsApp aramasına numarayı yaz, sohbete bir kez “merhaba” yaz.
- Kalıcı çözüm: onaylı şablon + **gerçek, doğrulanmış gönderen numara**.

### 4.2 Hata kodları hızlı referans
| Kod | Anlam | Çözüm |
| --- | --- | --- |
| `131030` | Alıcı test izin listesinde değil | API Setup → Add recipient |
| `131047` | 24 saat penceresi kapalı | Şablon kullan / kullanıcıdan mesaj al |
| `132000` | Şablon parametresi/adı hatalı | Şablon adı/dil/parametre sayısını denetle |
| `132001` | Şablon o dilde yok / onaysız | Onay durumunu kontrol et |
| `190` | Jeton geçersiz/süresi dolmuş | System User jetonuna geç |
| `100` | Phone number ID yanlış | API Setup’taki ID’yi kullan |
| `2388042` | Auth şablonunda `BODY.text` | `add_security_recommendation` kullan |
| `INCORRECT_CATEGORY` | Kategori yanlış | Şifre/kod → AUTHENTICATION |

---

## 5. Gerçek gönderen numara (Production setup)

Sıra ve bağımlılıklar:
1. **İşletme doğrulaması** (Business verification) — *en uzun adım*
   - Belgeler: vergi levhası / ticaret sicil gazetesi, işletme adı-adres-telefon eşleşmesi.
   - Süre: 1–5 iş günü. Ücretsiz.
2. **Numara hazırlığı:** Numara **normal WhatsApp / WhatsApp Business uygulamasında kayıtlı olmamalı** (hesabı silin).
   - Numara telefonda kullanılmaya devam ederse API gönderen olarak kaydedilemez.
3. **Add phone number** → görünen ad (display name) + kategori → **SMS veya arama** ile kod doğrulama.
4. **Ödeme yöntemi:** Business → Faturalama → kart. Kart yoksa test listesi dışına gönderim yapılamaz.
5. Yeni `Phone number ID`’yi yazılıma yazın (eski test ID’si geçersiz).

> **Önemli:** Kart bilgisi yalnız Meta’nın faturalama ekranına girilir. Geliştiriciye/ajansa verilmez.

---

## 6. Maliyet (Türkiye, 2026 tarifesi)

Model: **konuşma değil, teslim edilen mesaj başına** ücret (1 Temmuz 2025’ten beri).

| Kategori | TR (+90) mesaj başına | Not |
| --- | --- | --- |
| **Authentication** (OTP/şifre) | **~$0,0009** | Bizim ana kullanım |
| **Utility** (bildirim) | ~$0,0009 | Sipariş/randevu |
| Service (24 saat içinde serbest yanıt) | ~$0,0009 | Ayda **1.000 ücretsiz**/numara |
| Marketing | ~$0,0109 | Kullanmıyoruz — 12 kat pahalı |

Örnek: 1.000 şifre hatırlatma ≈ **$0,90** (≈₺38) · 10.000 ≈ **$9** (≈₺380).
Kullanıcıdan gelen mesajlar **ücretsiz**; teslim edilmeyen mesaj **ücretlenmez**.
Hacim indirimi: utility 100.000, authentication 300.000 mesajdan sonra.

**SMS karşılaştırma:** ~0,05–0,15 TL/SMS → 1.000 SMS ≈ 50–150 TL. WhatsApp daha ucuz.
**Twilio WhatsApp:** ~$0,005–0,05/mesaj → Meta’nın 5–50 katı.

---

## 7. Yazılım mimarisi: OTP / şifre hatırlatma

### 7.1 Akış seçenekleri
| Akış | Adımlar | Ne zaman |
| --- | --- | --- |
| **A. Kod ile doğrulama (OTP)** | telefon → kod gönder → kod doğrula → oturum | Yüksek güvenlik, 2FA |
| **B. Şifre hatırlatma** | telefon → **mevcut şifre** WhatsApp’a → kullanıcı girer | Basit, kullanıcı dostu (önerilen pilot) |
| **C. Kodsuz, yönetici onaylı** | talep → panelde görünür → yönetici manuel iletir | API yokken / pilot |

**Kritik ürün kararı:** 2FA’yı **her girişte** istemek kullanıcıyı yorar. Pilot için en dengeli kurulum:
**Giriş = telefon + şifre (tek adım)** · **WhatsApp yalnız “şifremi unuttum”da**.

### 7.2 Veri modeli (D1/SQLite örneği)
```sql
-- Doğrulama kodları (kullanılıyorsa)
CREATE TABLE otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account INTEGER NOT NULL,
  phone TEXT,
  amac TEXT NOT NULL,              -- 'giris' | 'sifir'
  kod_hash TEXT NOT NULL,          -- PBKDF2 özeti (düz metin YOK)
  challenge TEXT NOT NULL UNIQUE,  -- istemciye verilen rastgele kimlik
  deneme INTEGER NOT NULL DEFAULT 0,
  exp REAL NOT NULL,
  kullanildi_at REAL,
  created_at REAL NOT NULL
);

-- Şifre kasası (şifre hatırlatma için)
ALTER TABLE accounts ADD COLUMN pin_hash TEXT;   -- PBKDF2 (doğrulama)
ALTER TABLE accounts ADD COLUMN pin_enc  TEXT;   -- AES-GCM (kurtarma)
ALTER TABLE accounts ADD COLUMN pin_kurtarma_at REAL; -- spam limiti
ALTER TABLE accounts ADD COLUMN pin_fail INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN pin_lock REAL NOT NULL DEFAULT 0;
```

### 7.3 Güvenli saklama
- **Doğrulama:** `PBKDF2-SHA256`, 100.000 iterasyon, 16 bayt rastgele salt → `v1$iter$salt$hash`.
- **Kurtarma (şifre hatırlatma):** `AES-GCM`, anahtar = `SHA256(AUTH_SECRET + "|pin-kasa-v1")`, nonce 12 bayt, çıktı `v1$base64(iv|ct)`.
  - Böylece “mevcut şifre” WhatsApp’a gönderilebilir; düz metin veritabanına yazılmaz.
- **Yeni şifre üretimi (kasada kayıt yoksa):** `crypto.getRandomValues` + **red örnekleme** (`% 10000` yanlılığı yok)
  + zayıf PIN filtresi (0000, 1111, 1234, 4321, 2580 …). Üretilen şifre `pin_hash` + `pin_enc` olarak kaydedilir.
- **Akış kuralı:** kasa doluysa **mevcut şifre** gönderilir (gecici=0), yeni şifre **yalnız** kasa boşsa üretilir (gecici=1).
- **Kod/şifre asla log’a yazılmaz**; yalnız `wamid` ve hata kodu yazılır.

### 7.4 Uçlar (API sözleşmesi)
| Uç | Girdi | Çıktı | Not |
| --- | --- | --- | --- |
| `POST /api/sifirla/baslat` | `{phone}` | `{ok:true, gonderildi:true, gecici:false, phone:"•••29 29"}` | 404 kayıtsız, 429 spam, 503 kanal kapalı, 502 gönderim hatası |
| `GET /api/sifirla/durum` | — | `{aktif:true, kanal:"whatsapp"}` | Arayüz butonu buna göre pasif/aktif |
| `POST /api/giris` | `{phone,pin}` | `{ok:true, role, token, refresh, pin_token}` | Tek adım |
| (OTP akışı) `POST /api/giris/kod` | `{challenge,kod}` | oturum | Tek kullanım, 5 dk, 5 deneme |

**Kurallar (hepsi zorunlu):**
- Aynı numaraya **45 saniyede bir** istek (spam).
- Kod/şifre **tek kullanım**, **5 dakika** ömür.
- Hatalı denemede sayaç; **3 hatalı şifrede 1 dakika kilit** (5 dakika çok uzun, saha geri bildirimi).
- Gönderim sonucunu `app_logs`’a yaz: `wamid` veya hata kodu (teşhis için altın değerinde).

### 7.5 Gönderici katmanı (kanal bağımsız)
```ts
// whatsapp.ts (özet)
export async function mesajGonder(env, phone, metin, sablon?) {
  const to = e164(phone);                        // +90… → 905…
  const govde = sablon
    ? { type: "template", template: { name: sablon.ad, language: { code: sablon.dil || "tr" },
        components: [{ type: "body", parameters: [{ type: "text", text: metin }] }] } }
    : { type: "text", text: { body: metin } };
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...govde }),
  });
  if (!r.ok) return { ok: false, hata: await r.text() };
  const j = await r.json();
  return { ok: true, wamid: j?.messages?.[0]?.id };
}
```
**SMS’e geçiş** için aynı `mesajGonder` imzasıyla `sms.ts` yazın; çağıran kod değişmez.

---

## 8. Arayüz (UX) kuralları — saha geri bildiriminden

1. **Giriş ekranı tek ve sade:** Logo kartı → Telefon → Şifre → “Giriş Yap” → altta **“Şifremi unuttum”** + “Destek”.
2. **“Şifremi unuttum” her zaman görünür ve tıklanabilir** olmalı. “Yöneticinizden isteyin” yazıp **pasifleştirmek** kullanıcıyı çıkmaza sokar (saha şikâyeti).
3. Hatırlatma gönderildikten sonra **sayfanın üstünde yeşil bildirim**: “Şifreniz WhatsApp’a gönderildi · ••• 29 29” → otomatik giriş ekranına dön.
4. **Hata mesajları ayrıştırılmış olmalı:**
   - Eksik/yanlış biçim → “Telefon numarası 05553332211 şeklinde olmalıdır.”
   - Harf/işaret → “Sadece rakam girişi olmalıdır.” (girdi otomatik temizlenir)
   - Kayıtsız → “Sistemde bu şekilde kayıt bulunamadı.”
   - Kanal kapalı → “WhatsApp gönderimi şu an kapalı. Yöneticinize başvurun.”
   - Jeton/jeton hatası → “WhatsApp bağlantısının süresi doldu. Yöneticinizden şifre isteyin.”
5. **Kod ile şifre karışmasın:** Mesaj metinlerini ayırın →
   `PackOn Express ŞİFRENİZ: 5536` · `PackOn Express GİRİŞ KODU: 0164 (şifreniz DEĞİLDİR)`.
6. **Teslim ipucu:** “Mesaj gelmezse sohbete ‘merhaba’ yazıp tekrar deneyin.” (24 saat penceresi)
7. Çıkış yapan kullanıcı **her zaman varsayılan giriş ekranına** dönmeli (panele özel giriş kartı yok).

---

## 9. SMS ile doğrulama (yedek/alternatif kanal)

Aynı tablo ve uçlar; yalnız gönderici farklı. Kanal seçimi istemciden `kanal` parametresiyle veya hesap ayarından gelir.

**Netgsm (TR) örnek akış:**
1. Hesap aç → **başlık (originator)** başvurusu (marka adı onayı, 1–3 gün).
2. API bilgileri: `usercode`, `password`, `msgheader`.
3. Gönderim:
```bash
curl -s "https://api.netgsm.com.tr/sms/rest/v2/send" \
  -H "Content-Type: application/json" \
  -d '{"msgheader":"PACKON","messages":[{"msg":"PackOn Express şifreniz: 5536","no":"905510098529"}],"encoding":"TR","iysfilter":"0"}'
```
4. Yanıt kodu `00` = kabul. Hata kodlarını tabloya ekleyin (`20` mesaj metni, `30` yetki, `40` başlık…).
5. Maliyet ~0,05 TL/SMS → OTP için WhatsApp’tan pahalı ama **kanal bağımsızlığı** sağlar.

### 9.0 Sahadan düzeltme (09.12.2026) — gönderen **kayıtlı başlık** olmalı
Netgsm hesabında gönderen, `GET /sms/v3/senders` ile dönen **kayıtlı başlık** olmak zorunda.
- 0850 numarası **kayıtlı değilse** gönderim: `422 REJECTED_HEADER / NOT_REGISTERED`.
- Hesaba otomatik atanan başlık kişi adından türetilir (ör. `YOZKRAKSOGL`) — müşteriye gösterilmez.
- Marka başlığı (`PACKON`) için **başlık talebi** + vergi levhası/ticaret sicil (veya marka tescil) gerekir (1–3 iş günü).

### 9.1 0850 numaramı SMS gönderen olarak kullanabilir miyim? — kayıtlıysa
**Düzeltme (08.12.2026):** Önceki sürümde “0850 SMS gönderen olamaz” yazmıştım; **Netgsm için bu yanlış**.
Netgsm SMS API’sinde gönderen iki türlü olabilir:
1. **Alfanümerik başlık** (ör. `PACKON`) — marka görünür, en yaygın.
2. **Hesabın kendi abone numarası** — Netgsm “size özel abone numaranız ile SMS gönderin” diyor; **0850 hattınız da bu kapsamda kullanılabilir**.
   Kayıtlı gönderenleri doğrulamak için: `GET /sms/v3/senders`.

**Karar:** Marka görünürlüğü ve teslim edilebilirlik için **alfanümerik başlık** (`PACKON`) önerilir;
0850 numarası yedek/ikincil gönderen olarak kalır (numara olarak görünür, marka adı görünmez).

### 9.2 Netgsm OTP SMS — teknik gerçekler (08.12.2026)
| Konu | Değer |
| --- | --- |
| Uç | `POST https://ext-api.netgsm.com.tr/sms/v3/send/otp` |
| Kimlik | `Authorization: Bearer <token>`; token `POST https://ext-api.netgsm.com.tr/auth/v3/token/refresh` + `{refresh_token: <API anahtarı>}` |
| Gövde | `{ "sender": "PACKON" \| "0850…", "recipient": "+905XXXXXXXXX", "text": "..." }` |
| Alıcı biçimi | **Yalnız E.164 `+905XXXXXXXXX`** (başka yazım 400) |
| Yanıt | `202` = operatöre iletildi (teslim sonradan) |
| Limit | Hesap başına **30.000 istek/dk**; 429 + `Retry-After` |
| OTP paketi | 1.000 SMS · **yalnız API** · tek mesaj/tek alıcı (toplu yok) · **Türkçe karakter yok** · ileri tarihli yok (maks 3 dk) · yurt içi · 1 yıl geçerli |
| Raporlama | OTP raporları ayrı; `jobId` ile `/report` sorgulanmaz |

> **Metin kuralı:** OTP paketinde Türkçe karakter desteği yok → mesajı ASCII yazın:
> `PackOn Express sifreniz: 5536` (ş/ı/ğ kullanmayın) veya karakter çevrimi yapan katmanı kullanın.

### 9.3 e-İmza gerekli mi? — **API için HAYIR**
- BTK kararı (01.04.2026) **SMS gönderim arayüzlerine (web panel)** e-İmza zorunluluğu getirdi.
- Netgsm açıkça yazıyor: **“API üzerinden gerçekleştirilen SMS gönderimlerinde e-İmza zorunluluğu bulunmamaktadır.”**
- Yani bizim kullanımımız (API) için **3 yıllık ~3.000 TL e-İmza dongle gerekmez**. Yalnız panelden elle SMS atacaksanız gerekir.
- İsterseniz e-İmza yine de alınabilir (panel erişimi + kurumsal imza ihtiyaçları için), ama **OTP entegrasyonu için şart değil**.

### 9.4 Önerilen entegrasyon (kod tarafı)
```ts
// sms.ts — whatsapp.ts ile aynı arayüz
export async function smsGonder(env, telefon, metin) {
  const token = await netgsmToken(env);            // API anahtarı → Bearer (55 dk önbellek)
  const r = await fetch("https://ext-api.netgsm.com.tr/sms/v3/send/otp", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sender: env.SMS_BASLIK || "PACKON", recipient: e164(telefon), text: metin }),
  });
  if (r.status === 202) return { ok: true };
  return { ok: false, hata: `http_${r.status}:${(await r.text()).slice(0, 200)}` };
}
```
**Yedek kanal mantığı:** `mesajGonder()` önce WhatsApp → `ok:false` ise **otomatik SMS** → ikisi de başarısızsa kullanıcıya “yöneticinize başvurun”.

**SMS’te kritik:** başlık onayı olmadan gönderim yapılamaz; ayrıca **İYS (İleti Yönetim Sistemi)** filtresi ticari iletiler için zorunlu, bilgilendirme (OTP) iletileri kapsam dışı.

---

## 10. Test planı (kopyala-uygula)

### 10.1 Test numarası aşaması
```bash
# 1) Kanal durumu
curl -s https://SITE/api/sifirla/durum
# → {"aktif":true,"kanal":"whatsapp"}

# 2) Kayıtsız numara → 404
curl -s -X POST https://SITE/api/sifirla/baslat -H 'Content-Type: application/json' -d '{"phone":"05000000000"}'

# 3) Kayıtlı numara → gönderim
curl -s -X POST https://SITE/api/sifirla/baslat -H 'Content-Type: application/json' -d '{"phone":"05510098529"}'
# → {"ok":true,"gonderildi":true,"gecici":false,"phone":"••• ••• 29 29"}

# 4) 45 sn spam limiti
#    aynı isteği hemen tekrarla → 429 {"code":"bekle"}

# 5) Doğrudan Graph gönderim testi (kod yazmadan kanal testi)
curl -s -X POST "https://graph.facebook.com/v21.0/$PHONE_ID/messages" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"messaging_product":"whatsapp","to":"905510098529","type":"text","text":{"body":"test"}}'
```

### 10.2 Kabul kriterleri
- [ ] Kayıtsız numara **404**, eksik numara **422**, spam **429**
- [ ] İzin listesindeki numaraya **şifre** WhatsApp’tan geldi
- [ ] Şifreyle giriş **başarılı**, hatalı şifre **401** + kalan deneme mesajı
- [ ] İzin listesi dışındaki kullanıcı **kilitlenmiyor** (tek adımlı girişe düşüyor)
- [ ] `app_logs`’ta `wamid` veya hata kodu görünüyor
- [ ] Şablon onaylıysa: kullanıcı numaraya yazmadan mesaj **gidiyor** (24 saat penceresi şart değil)

### 10.3 Pilot güvenlik kuralı (çok önemli)
Test numarası yalnız 5 alıcıya gider. Bu yüzden **kod/şifre gönderimi başarısız olursa girişi kilitlemeyin**;
o kullanıcıyı **tek adımlı girişe** düşürün ve loglayın. Aksi hâlde tüm kullanıcılar sisteme giremez.
Kilit davranışını (`OTP_ZORUNLU=1` benzeri bayrak) yalnız gerçek numaraya geçince açın.

---

## 11. Operasyon ve izleme

| Konu | Yapılacak |
| --- | --- |
| **Jeton** | System User, `expires_at:0`; 3 ayda bir `debug_token` ile doğrula |
| **Şablon** | Onaylı şablonun **adı/dili** koda sabit; metin değişecekse yeni şablon + yeni onay |
| **Günlük** | Her gönderimi `wamid` + hata kodu ile logla; haftalık hata oranına bak |
| **Kalite** | WABA `quality_rating` düşerse (sarı/kırmızı) gönderim hızı kısılır → spam şikâyeti olan içerik göndermeyin |
| **Kesinti** | Kanal kapanırsa (401/190/502) kullanıcıya “yöneticinize başvurun” mesajı; yönetici panelinden manuel şifre |
| **Gizlilik** | Kod/şifre log’a yazılmaz; telefon maskeli gösterilir (`••• ••• 29 29`); KVKK aydınlatma metni |

---

## 12. Maliyet/zaman özeti (gerçekçi takvim)

| Gün | İş |
| --- | --- |
| 0 (2 saat) | Meta hesabı, uygulama, test numarası, izin listesi, ilk gönderim testi |
| 0 (1 saat) | Şablon gönderimi (Authentication) → 1–15 dk içinde onay genelde |
| 1–5 gün | İşletme doğrulaması (belgeler hazırsa) |
| Doğrulama sonrası 10 dk | Gerçek numara ekleme + kod doğrulama |
| +5 dk | Kart/faturalama |
| +10 dk | Canlı test + izleme |

---

## 13. Sık yapılan hatalar (kontrol listesi)

- [ ] Şablonu **Utility** açmak (şifre/kod → AUTHENTICATION olmalı)
- [ ] Auth şablonuna `BODY.text` yazmak (`2388042`)
- [ ] API Setup’taki **kısa ömürlü jetonu** üretimde kullanmak (`190`)
- [ ] Alıcıyı izin listesine eklemeyi unutmak (`131030`)
- [ ] 24 saat penceresini hesaba katmamak (“gönderdim, gelmedi”)
- [ ] Numara hâlâ telefondaki WhatsApp’ta kayıtlıyken API gönderen yapmaya çalışmak
- [ ] Kart eklemeden test listesi dışına göndermeye çalışmak
- [ ] Girişte **her seferinde** 2FA istemek (kullanıcı terk eder)
- [ ] “Şifremi unuttum”u pasif göstermek
- [ ] Kod ile şifreyi aynı mesaj dilinde göndermek (kullanıcı karıştırıyor)
- [ ] Hatalı girişte 5 dakika kilitlemek (1 dakika yeterli)
- [ ] Gönderim sonucunu loglamamak (teşhis imkânsız olur)

---

## 14. Ek: ortam değişkenleri

| Değişken | Örnek | Açıklama |
| --- | --- | --- |
| `WA_TOKEN` | `EAAG…` | **System User** jetonu (süresiz) |
| `WA_PHONE_ID` | `1553809384475477` | Gönderen numaranın ID’si |
| `WA_DIL` | `tr` | Şablon dili |
| `WA_SABLON_PIN` | `packon_giris_sifresi` | Şifre hatırlatma şablonu (varsa) |
| `AUTH_SECRET` | 256-bit rastgele | Token imzası + PIN kasası anahtarı |
| `SMS_API_KEY` | — | (SMS fazında) Netgsm/İletimerkezi |
| `SITE_URL` | `https://panel.example.com` | Panel adresi (şablon örnekleri/mesaj linkleri) |

Sırlar **repoya yazılmaz**: `wrangler secret put`, `.env` (gitignore), CI secret’ları.

---

## 15. Referans uygulama (bu proje)

| Öğe | Değer |
| --- | --- |
| Meta uygulaması | `PackOn Express` · App ID `1404307179443198` |
| WABA | `2644269292755629` · `account_review_status: APPROVED` · `business_verification_status: not_verified` |
| Test numarası | `+1 555 645 0451` · Phone ID `1553809384475477` · LIVE · CLOUD_API |
| Şablon | `packon_giris_sifresi` · AUTHENTICATION · tr · ID `1278284067855400` |
| Jeton | System User · `expires_at: 0` |
| Akış | `/giris` → telefon+şifre · “Şifremi unuttum” → WhatsApp’a mevcut şifre |
| Kod | `cf/src/whatsapp.ts` · `cf/src/pinkasa.ts` (AES-GCM) · `cf/src/oturum.ts` · `POST /api/sifirla/baslat` |
| Araçlar | `tools/wa-test.sh` (kanal testi) · `tools/wa-sablon-kur.sh` (onay kontrolü + sır yazımı) |

---

*Bu doküman saha deneyimiyle yazıldı: 07.12.2026’da test numarası → 24 saat penceresi → System User jetonu → Authentication şablonu sırasıyla canlıda doğrulandı. Kopyalayıp kendi projenize uyarlayabilirsiniz.*
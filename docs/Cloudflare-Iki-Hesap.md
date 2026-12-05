# Cloudflare: İki Hesap Yapısı (kritik)

Sistem **iki ayrı Cloudflare hesabına** yayılmıştır:

| Hesap | Account ID | Ne var |
|---|---|---|
| **Yunusozkarakasoglu@gmail.com** | `ccca888b8a8de54cd14a250079dd5087` | **Zone** (`packonexpress.com`, DNS, SSL) + **canlı `kurye-proxy`** (routes: `panel.*`, `kurye.*`) + `packon-form` |
| **Packonexpress@gmail.com** | `6d2d9040551626daabb38511b20a779f` | **Ana Worker** `telegram-kurye-botu` + `kurye-db` (+staging) + **ikinci (kullanılmayan) `kurye-proxy` kopyası** |

## Sonuç: proxy'yi DOĞRU hesaba deploy etmek gerekir
Canlı trafiği **Yunus@ hesabındaki `kurye-proxy`** karşılar. Packonexpress hesabındaki kopya **boşta** durur (yanıltıcı).

```bash
# DOĞRU (canlı proxy) — Yunus hesabı, D1 bağlaması olmayan geçici config ile
mkdir -p /tmp/proxy-y && cp cf/proxy-worker/worker.js /tmp/proxy-y/worker.js
cat > /tmp/proxy-y/wrangler.jsonc <<'JSON'
{ "name": "kurye-proxy", "main": "worker.js", "compatibility_date": "2025-09-01" }
JSON
CLOUDFLARE_API_TOKEN=$(cat ~/.pi/packone-token) \
CLOUDFLARE_ACCOUNT_ID=ccca888b8a8de54cd14a250079dd5087 \
  npx wrangler deploy --config /tmp/proxy-y/wrangler.jsonc
```

> Neden geçici config? `cf/wrangler.jsonc` içindeki `DB` (D1) bağlaması Yunus hesabında bulunmadığı için deploy `code 10181` ile düşer.

## Token'lar
| Dosya | Hesap | Ne için |
|---|---|---|
| `~/.pi/packone-token` | Yunus@ (`ccca888b…`) | zone, proxy, DNS, rules |
| `~/.pi/packone-d1-token` | Packonexpress@ (`6d2d90…`) | ana Worker deploy + D1 (canlı/staging) |

## Düzeltilen yanlış kanı
`panel /` → `/admin` yönlendirmesinin kaynağı **Cloudflare kuralı değil**, Yunus hesabındaki **eski `kurye-proxy` kodu**ydu. Yeni kod deploy edilince kök `/` → **`/giris`** oldu (05.12.2026, version `c82b650c`).

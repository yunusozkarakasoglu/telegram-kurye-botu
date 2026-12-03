# kurye-proxy (packonexpress.com hesabı)

`kurye.packonexpress.com` ve `panel.packonexpress.com` → mevcut Worker (`telegram-kurye-botu.packonexpress.workers.dev`) arasında ince ters vekil.

- Zone/Worker farklı Cloudflare hesaplarında olduğu için custom domain doğrudan bağlanamıyor; bu proxy aynı zone hesabında çalışır.
- DNS: `kurye` AAAA `100::` proxied + Worker route `kurye.packonexpress.com/*` → `kurye-proxy`.
- Token: `~/.pi/packone-token` (Workers Scripts/Routes + DNS Edit; repo dışında).

Deploy:
```bash
TOKEN=$(cat ~/.pi/packone-token)
ACC=ccca888b8a8de54cd14a250079dd5087
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACC/workers/scripts/kurye-proxy" \
  -H "Authorization: Bearer $TOKEN" \
  -F "metadata=@metadata.json;type=application/json" \
  -F "worker.js=@worker.js;type=application/javascript+module"
```

## Kanonik alan adı (03.12.2026)
- **Tüm yüzeyler `panel.packonexpress.com` altında** (`/admin`, `/restoran`, `/kurye`, `/vardiya`, `/indir`).
- `kurye.packonexpress.com` yalnız **geriye uyumluluk** için duruyor: sayfa istekleri **301 → panel**,
  `kurye.*` üzerindeki `/api/*`, `/webhook`, `/saglik` ve asset istekleri **yönlendirilmez**
  (kurulu APK ve eski PWA çalışmaya devam eder).
- Bot menü düğmesi/webhook taşıma: `tools/bot-host-guncelle.sh`

#!/usr/bin/env bash
# Telegram botunu kanonik alan adına taşır: menü düğmesi + webhook.
#
# ÖNERİLEN (token gerekmez — Worker kendi BOT_TOKEN sırrıyla çağırır):
#   curl -X POST https://panel.packonexpress.com/api/yonetim/bot-host \
#        -H "X-Login-Token: <yönetici token>" -H 'Content-Type: application/json' \
#        -d '{"webhook":true}'
#
# Bu script ise token'ı doğrudan kullanır (yerel/CI):
#   BOT_TOKEN=123:abc ./tools/bot-host-guncelle.sh              # sadece menü düğmesi
#   BOT_TOKEN=123:abc WEBHOOK_SECRET=xyz ./tools/bot-host-guncelle.sh --webhook
set -euo pipefail
HOST="https://panel.packonexpress.com"
TOKEN="${BOT_TOKEN:-}"
WEBHOOK_SECRET="${WEBHOOK_SECRET:-}"
[[ -n "$TOKEN" ]] || { echo "BOT_TOKEN gerekli (env)"; exit 1; }

echo "→ menü düğmesi: $HOST"
curl -sS "https://api.telegram.org/bot$TOKEN/setChatMenuButton" \
  -H 'Content-Type: application/json' \
  -d "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Kurye\",\"web_app\":{\"url\":\"$HOST/kurye\"}}}" | head -c 300; echo

echo "→ bot açıklaması"
curl -sS "https://api.telegram.org/bot$TOKEN/setMyDescription" \
  -H 'Content-Type: application/json' \
  -d "{\"description\":\"Kurye paket takibi. Uygulama: $HOST/kurye · Panel: $HOST/admin\"}" | head -c 200; echo

if [[ "${1:-}" == "--webhook" ]]; then
  [[ -n "$WEBHOOK_SECRET" ]] || { echo "WEBHOOK_SECRET gerekli (--webhook için)"; exit 1; }
  echo "→ webhook: $HOST/webhook"
  curl -sS "https://api.telegram.org/bot$TOKEN/setWebhook" \
    -H 'Content-Type: application/json' \
    -d "{\"url\":\"$HOST/webhook\",\"secret_token\":\"$WEBHOOK_SECRET\",\"allowed_updates\":[\"message\",\"callback_query\"]}" | head -c 300; echo
fi

echo "→ mevcut durum"
curl -sS "https://api.telegram.org/bot$TOKEN/getChatMenuButton" | head -c 300; echo
curl -sS "https://api.telegram.org/bot$TOKEN/getWebhookInfo" | head -c 400; echo

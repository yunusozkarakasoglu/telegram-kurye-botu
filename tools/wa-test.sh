#!/usr/bin/env bash
# WhatsApp Cloud API gönderim testi — sırları Worker'a yazmadan önce doğrular.
# Kullanım:
#   ./tools/wa-test.sh <PHONE_ID> <TOKEN> <ALICI_TELEFON> ["mesaj"]
# Örnek:
#   ./tools/wa-test.sh 1098xxxxxxxxxxxxx EAAG... 905510098529 "PackOn test mesajı"
set -euo pipefail

PHONE_ID="${1:-}"; TOKEN="${2:-}"; ALICI="${3:-}"; MESAJ="${4:-PackOn Express test mesajı — doğrulama kanalı çalışıyor.}"

if [[ -z "$PHONE_ID" || -z "$TOKEN" || -z "$ALICI" ]]; then
  echo "Kullanım: $0 <PHONE_ID> <TOKEN> <ALICI_TELEFON> [\"mesaj\"]" >&2
  exit 1
fi

# 0551... / +90 551... → 90551...
RAKAM=$(printf '%s' "$ALICI" | tr -cd '0-9')
case "$RAKAM" in
  0*) RAKAM="90${RAKAM:1}" ;;
  5*) RAKAM="90${RAKAM}" ;;
esac

echo "→ gönderim: $PHONE_ID · alıcı: +$RAKAM"
YANIT=$(curl -sS -X POST "https://graph.facebook.com/v21.0/${PHONE_ID}/messages" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"messaging_product\":\"whatsapp\",\"recipient_type\":\"individual\",\"to\":\"${RAKAM}\",\"type\":\"text\",\"text\":{\"preview_url\":false,\"body\":$(printf '%s' "$MESAJ" | python3 -c 'import json,sys;print(json.dumps(sys.stdin.read()))')}}")

echo "$YANIT" | python3 -m json.tool 2>/dev/null || echo "$YANIT"

if grep -q '"messages"' <<<"$YANIT"; then
  echo "✔ Gönderildi. Şimdi: ./tools/whatsapp-kur.sh  (sırları Worker'a yaz)"
else
  echo "✘ Gönderilmedi — yukarıdaki hata koduna bak:"
  echo "   131047 → 24 saat penceresi kapalı, şablon (template) gerekir"
  echo "   132000 → şablon adı/dil hatalı"
  echo "   190    → token geçersiz/süresi dolmuş (yeni token al)"
  echo "   100    → Phone number ID yanlış"
  echo "   131030 → alıcı numarası test listesinde yok (API Setup → To)"
fi
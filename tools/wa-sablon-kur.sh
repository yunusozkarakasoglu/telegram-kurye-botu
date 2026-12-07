#!/usr/bin/env bash
# WhatsApp şifre şablonu durumunu kontrol eder; ONAYLANDIysa Worker sırrını yazar.
# Kullanım: ./tools/wa-sablon-kur.sh [SABLON_ADI] [DIL]
set -euo pipefail
cd "$(dirname "$0")/.."
TOK="${WA_TOKEN:-$(cat "$HOME/.pi/packone-wa-token" 2>/dev/null || true)}"
[[ -z "$TOK" ]] && { echo "WA_TOKEN yok (~/.pi/packone-wa-token)"; exit 1; }
WABA="${WABA_ID:-2644269292755629}"
SABLON="${1:-packon_giris_sifresi}"
DIL="${2:-tr}"

DURUM=$(curl -s -m 20 "https://graph.facebook.com/v21.0/${WABA}/message_templates?name=${SABLON}&fields=name,status,language,category,rejected_reason" \
  -H "Authorization: Bearer ${TOK}" | python3 -c "
import sys,json
d=json.load(sys.stdin).get('data',[])
for t in d:
    if t.get('language')=='${DIL}':
        print(t.get('status'), t.get('rejected_reason',''), sep='|')
        break
else:
    print('YOK|')
")
echo "şablon: ${SABLON} (${DIL}) → ${DURUM}"
case "${DURUM%%|*}" in
  APPROVED)
    printf '%s' "$SABLON" | (cd cf && npx wrangler secret put WA_SABLON_PIN) >/dev/null
    printf '%s' "$DIL"    | (cd cf && npx wrangler secret put WA_DIL)      >/dev/null
    echo "✔ WA_SABLON_PIN=${SABLON} yazıldı — şifre hatırlatma artık şablonla gidiyor."
    ;;
  PENDING)  echo "… Meta onayı bekleniyor (genelde 1-15 dk, en fazla 24 saat)." ;;
  REJECTED) echo "✘ REDDEDİLDİ: ${DURUM#*|} — kategori/metin düzeltilmeli." ;;
  *)        echo "? Şablon bulunamadı." ;;
esac

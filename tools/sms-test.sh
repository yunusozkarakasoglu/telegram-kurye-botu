#!/usr/bin/env bash
# Netgsm OTP SMS testi (v3) — kanalı Worker'a yazmadan doğrular.
# Kullanım: ./tools/sms-test.sh <API_ANAHTARI> <ALICI_0551...> [BASLIK] ["mesaj"]
set -euo pipefail
ANAHTAR="${1:-}"; ALICI="${2:-}"; BASLIK="${3:-YOZKRAKSOGL}"; MESAJ="${4:-PackOn Express sifreniz: 1234}"
[[ -z "$ANAHTAR" || -z "$ALICI" ]] && { echo "Kullanım: $0 <API_ANAHTARI> <ALICI> [BASLIK] [mesaj]" >&2; exit 1; }

RAKAM=$(printf '%s' "$ALICI" | tr -cd '0-9'); case "$RAKAM" in 0*) RAKAM="90${RAKAM:1}";; 5*) RAKAM="90${RAKAM}";; esac
TOKEN=$(curl -sS -m 20 -X POST "https://ext-api.netgsm.com.tr/auth/v3/token/refresh" -H 'Content-Type: application/json' \
  -d "{\"refresh_token\":\"${ANAHTAR}\"}" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('access_token') or d.get('token') or '')")
[[ -z "$TOKEN" ]] && { echo "✘ Token alınamadı (API anahtarı)"; exit 1; }

echo "→ kayıtlı gönderenler:"; curl -s -m 20 "https://ext-api.netgsm.com.tr/sms/v3/senders" -H "Authorization: Bearer $TOKEN"; echo
YANIT=$(curl -sS -m 25 -w "\n%{http_code}" -X POST "https://ext-api.netgsm.com.tr/sms/v3/send/otp" \
  -H "Authorization: Bearer ${TOKEN}" -H 'Content-Type: application/json' \
  -d "$(python3 -c "import json,sys;print(json.dumps({'sender':sys.argv[1],'recipient':'+${RAKAM}','text':sys.argv[2]}))" "$BASLIK" "$MESAJ")")
KOD=$(printf '%s' "$YANIT" | tail -1); GOVDE=$(printf '%s' "$YANIT" | sed '$d')
echo "$GOVDE"
[[ "$KOD" == "202" ]] && echo "✔ 202 — operatöre iletildi (jobId yukarıda)" || { echo "✘ HTTP $KOD"; echo "  REJECTED_HEADER/NOT_REGISTERED → başlık hesaba kayıtlı değil (senders listesine bak)"; }

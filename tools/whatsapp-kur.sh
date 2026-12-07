#!/usr/bin/env bash
# WhatsApp Cloud API sırlarını Worker'a yazar (giriş doğrulama kodu + PIN sıfırlama).
# Kullanım: ./tools/whatsapp-kur.sh            → soruları sorar
#           ./tools/whatsapp-kur.sh --sil      → sırları siler (telefon+PIN moduna döner)
set -euo pipefail
cd "$(dirname "$0")/../cf"

if [[ "${1:-}" == "--sil" ]]; then
  for s in WA_TOKEN WA_PHONE_ID WA_SABLON WA_DIL WA_KURU; do
    npx wrangler secret delete "$s" --force >/dev/null 2>&1 || true
    echo "silindi: $s"
  done
  echo "→ Giriş yeniden telefon+PIN ile çalışır (kod istenmez)."
  exit 0
fi

echo "Meta WhatsApp Cloud API bilgileri"
read -r -p "WA_TOKEN (sistem kullanıcısı jetonu): " WA_TOKEN
read -r -p "WA_PHONE_ID (Phone number ID): " WA_PHONE_ID
read -r -p "WA_SABLON (şablon adı, boş = düz metin): " WA_SABLON
read -r -p "WA_DIL [tr]: " WA_DIL
WA_DIL="${WA_DIL:-tr}"

[[ -z "$WA_TOKEN" || -z "$WA_PHONE_ID" ]] && { echo "WA_TOKEN ve WA_PHONE_ID zorunlu."; exit 1; }

printf '%s' "$WA_TOKEN"     | npx wrangler secret put WA_TOKEN
printf '%s' "$WA_PHONE_ID"  | npx wrangler secret put WA_PHONE_ID
printf '%s' "$WA_DIL"       | npx wrangler secret put WA_DIL
if [[ -n "$WA_SABLON" ]]; then
  printf '%s' "$WA_SABLON" | npx wrangler secret put WA_SABLON
fi

echo
echo "Kontrol:"
sleep 2
curl -s https://panel.packonexpress.com/api/sifirla/durum || true
echo
echo "→ aktif:true ise girişte WhatsApp kodu istenir. Ayrıntı: docs/WhatsApp-Dogrulama.md"
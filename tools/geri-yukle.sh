#!/usr/bin/env bash
# Geri yükleme tatbikatı — "veri kaybı olursa ne kadar sürede döneriz?" sorusunu ölçer.
#
#   ./tools/geri-yukle.sh                 # canlı D1 → yerel dosyaya export → süre + satır sayıları
#   ./tools/geri-yukle.sh --tatbikat      # export → GEÇİCİ D1'e import → sayılar karşılaştır (tam tatbikat)
#   ./tools/geri-yukle.sh --bookmark      # Time Travel bookmark'ını göster (runbook için)
#
# Gereksinim: CLOUDFLARE_API_TOKEN (yoksa ~/.pi/packone-d1-token), npx wrangler
# Ayrıntı: docs/Kesinti-Runbook.md
set -euo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CF="$KOK/cf"
DB_CANLI="kurye-db"
DB_TEST="${DB_TEST:-kurye-db-restore-test}"
YEDEK_DIZIN="$KOK/backups"
MOD="export"

for a in "$@"; do
  case "$a" in
    --tatbikat) MOD="tatbikat" ;;
    --bookmark) MOD="bookmark" ;;
    *) echo "Bilinmeyen parametre: $a"; exit 2 ;;
  esac
done

renk() { printf "\n\033[1;36m== %s ==\033[0m\n" "$1"; }
ok()   { printf "  \033[32m✔\033[0m %s\n" "$1"; }
uyar() { printf "  \033[33m!\033[0m %s\n" "$1"; }
dur()  { printf "  \033[31m✘ %s\033[0m\n" "$1" >&2; exit 1; }

export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-6d2d9040551626daabb38511b20a779f}"
if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  [[ -f "$HOME/.pi/packone-d1-token" ]] || dur "CLOUDFLARE_API_TOKEN yok"
  export CLOUDFLARE_API_TOKEN="$(cat "$HOME/.pi/packone-d1-token")"
fi

cd "$CF"
mkdir -p "$YEDEK_DIZIN"

# ---------------------------------------------------------------- bookmark
if [[ "$MOD" == "bookmark" ]]; then
  renk "TIME TRAVEL BOOKMARK"
  npx wrangler d1 time-travel info "$DB_CANLI" --json 2>&1 | tail -5
  echo
  echo "  Geri dönmek için:"
  echo "    cd cf && npx wrangler d1 time-travel restore $DB_CANLI --bookmark <BOOKMARK>"
  echo "  veya zaman damgasıyla:"
  echo "    npx wrangler d1 time-travel restore $DB_CANLI --timestamp '2026-11-29T08:00:00Z'"
  exit 0
fi

# ---------------------------------------------------------------- export
DAMGA="$(date -u '+%Y%m%d-%H%M%S')"
DOSYA="$YEDEK_DIZIN/restore-$DAMGA.sql"
renk "1/4 · CANLI D1 EXPORT"
T0=$(date +%s)
npx wrangler d1 export "$DB_CANLI" --remote --output="$DOSYA" >/dev/null 2>&1 || dur "export başarısız"
T1=$(date +%s)
BOYUT=$(du -h "$DOSYA" | cut -f1)
ok "export tamam · $BOYUT · $((T1 - T0)) sn · $(basename "$DOSYA")"

say() { # $1 = db adı, --remote eklenir
  npx wrangler d1 execute "$1" --remote --json \
    --command "SELECT (SELECT count(*) FROM accounts) AS hesap, (SELECT count(*) FROM packages) AS paket, (SELECT count(*) FROM batches) AS siparis" \
    2>/dev/null | python3 -c "import json,sys; d=json.load(sys.stdin)[0]['results'][0]; print(d)"
}

CANLI_SAYI=$(say "$DB_CANLI")
ok "canlı: $CANLI_SAYI"

# ---------------------------------------------------------------- tatbikat
if [[ "$MOD" != "tatbikat" ]]; then
  renk "2/4 · TATBİKAT ATLANDI"
  echo "  Tam tatbikat için: ./tools/geri-yukle.sh --tatbikat  (geçici D1'e import edip sayıları karşılaştırır)"
  renk "ÖZET · RPO/RTO"
  echo "  Export süresi: $((T1 - T0)) sn · dosya: $DOSYA"
  echo "  Not: gerçek geri dönüş süresi = export + import + Worker doğrulama (tatbikatla ölçülür)."
  exit 0
fi

renk "2/4 · TEST D1 HAZIRLIĞI ($DB_TEST)"
if ! npx wrangler d1 info "$DB_TEST" >/dev/null 2>&1; then
  uyar "test D1 yok → oluşturuluyor"
  npx wrangler d1 create "$DB_TEST" >/dev/null 2>&1 || uyar "oluşturulamadı (zaten var olabilir)"
fi
ok "test D1 hazır"

renk "3/4 · IMPORT (geri yükleme provası)"
T2=$(date +%s)
npx wrangler d1 execute "$DB_TEST" --remote --file="$DOSYA" >/dev/null 2>&1 || dur "import başarısız"
T3=$(date +%s)
ok "import tamam · $((T3 - T2)) sn"

renk "4/4 · DOĞRULAMA"
TEST_SAYI=$(say "$DB_TEST")
ok "test D1: $TEST_SAYI"
if [[ "$CANLI_SAYI" == "$TEST_SAYI" ]]; then
  ok "satır sayıları BİREBİR AYNI"
else
  uyar "sayılar farklı (canlı bu arada değişmiş olabilir): $CANLI_SAYI vs $TEST_SAYI"
fi

TOPLAM=$((T3 - T0))
renk "TATBİKAT SONUCU"
echo "  Export: $((T1 - T0)) sn · Import: $((T3 - T2)) sn · TOPLAM RTO: ${TOPLAM} sn"
if (( TOPLAM <= 900 )); then
  ok "RTO hedefi (≤ 900 sn / 15 dk) TUTTU"
else
  uyar "RTO hedefi (≤ 900 sn) AŞILDI — runbook'a not düş"
fi
echo "  Sonraki adım (gerçek kesinti): docs/Kesinti-Runbook.md → karar ağacı"
echo "  Tatbikat dosyası: $DOSYA"
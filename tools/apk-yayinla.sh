#!/usr/bin/env bash
# APK'yı CI'dan indirir, cf/public/indir/ altına koyar, sürüm bilgisini yazar.
#   ./tools/apk-yayinla.sh                 # son başarılı "Android APK" çalışmasını al
#   ./tools/apk-yayinla.sh <run-id>        # belirli çalışma
#   ./tools/apk-yayinla.sh <run-id> 1.1.0  # sürüm adı
set -euo pipefail
KOK="$(cd "$(dirname "$0")/.." && pwd)"
REPO="yunusozkarakasoglu/telegram-kurye-botu"
TWA=0
[[ "${1:-}" == "--twa" ]] && { TWA=1; shift; }
WF="android-apk.yml"
[[ "$TWA" == "1" ]] && WF="android-twa.yml"
RUN_ID="${1:-}"
SURUM="${2:-}"

if [[ -z "$RUN_ID" ]]; then
  RUN_ID=$(gh run list --repo "$REPO" --workflow "$WF" --status success --limit 1 --json databaseId --jq '.[0].databaseId')
fi
[[ -n "$RUN_ID" && "$RUN_ID" != "null" ]] || { echo "başarılı APK çalışması yok"; exit 1; }
[[ -z "$SURUM" ]] && SURUM=$(gh run view "$RUN_ID" --repo "$REPO" --json displayTitle --jq '.displayTitle' >/dev/null 2>&1 && echo "1.0.0" || echo "1.0.0")

TMP=$(mktemp -d)
gh run download "$RUN_ID" --repo "$REPO" -D "$TMP"
APK=$(find "$TMP" -name '*.apk' | head -1)
[[ -n "$APK" ]] || { echo "APK bulunamadı"; exit 1; }

mkdir -p "$KOK/cf/public/indir"
cp "$APK" "$KOK/cf/public/indir/kurye.apk"
python3 - "$KOK/cf/public/indir" "$SURUM" <<'PY'
import hashlib, json, pathlib, sys
dizin, surum = pathlib.Path(sys.argv[1]), sys.argv[2]
apk = dizin / "kurye.apk"
h = hashlib.sha256(apk.read_bytes()).hexdigest()
eski = {}
try:
    eski = json.loads((dizin / "surum.json").read_text())
except Exception:
    pass
kod = int(eski.get("kod") or 0) + 1
veri = {"surum": surum, "kod": kod, "boyut": apk.stat().st_size, "sha256": h,
        "dosya": "kurye.apk", "paket": "com.packonexpress.kurye",
        "guncelleme": __import__("datetime").date.today().isoformat()}
(dizin / "surum.json").write_text(json.dumps(veri, indent=2) + "\n")
print(f"APK hazır · {surum} (kod {kod}) · {veri['boyut']/1048576:.1f} MB · {h[:16]}…")
PY
rm -rf "$TMP"
echo "Sonraki: python3 tools/surum-kontrol.py --muhurle && ./tools/yayin.sh --hizli"

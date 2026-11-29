#!/usr/bin/env bash
# D1 yedeği — günlük otomatik çalışır (GitHub Actions) veya elle:
#   tools/yedek.sh            → backups/ altına .sql yazar, son 30 dosyayı tutar
#   R2_UZAK=1 tools/yedek.sh  → ek olarak rclone ile uzak kopya (RCLONE_HEDEF dolu olmalı)
set -euo pipefail

KOK="$(cd "$(dirname "$0")/.." && pwd)"
KLASOR="$KOK/backups"
DAMGA="$(date +%Y%m%d-%H%M)"
DOSYA="$KLASOR/kurye-$DAMGA.sql"

mkdir -p "$KLASOR"

cd "$KOK/cf"
npx wrangler d1 export kurye-db --remote --output "$DOSYA" >/dev/null

BOYUT=$(du -h "$DOSYA" | cut -f1)
echo "✔ yedek alındı: $DOSYA ($BOYUT)"

# bütünlük: dosya boş değil ve tablo içeriyor
if ! grep -q "CREATE TABLE" "$DOSYA"; then
  echo "✘ yedek şüpheli (CREATE TABLE yok)" >&2
  exit 1
fi

# yerel klasörde son N yedeği tut (varsayılan 5)
SAKLA="${YEDEK_SAKLA:-5}"
case "$SAKLA" in ''|*[!0-9]*) SAKLA=5 ;; esac
ls -1t "$KLASOR"/kurye-*.sql 2>/dev/null | tail -n +$((SAKLA + 1)) | xargs -r rm -f

# isteğe bağlı: rclone ile uzak kopya
if [ "${R2_UZAK:-0}" = "1" ] && [ -n "${RCLONE_HEDEF:-}" ]; then
  rclone copy "$DOSYA" "$RCLONE_HEDEF" >/dev/null
  echo "✔ uzak kopya: $RCLONE_HEDEF"
fi

# uzak kopya: GitHub Releases (özel depo) — gh oturumu varsa
REPO="${GH_YEDEK_REPO:-yunusozkarakasoglu/telegram-kurye-botu}"
if [ "${GH_UZAK:-1}" = "1" ] && command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  ETIKET="yedek-$DAMGA"
  if gh release create "$ETIKET" "$DOSYA" --repo "$REPO"       --title "D1 yedeği $DAMGA" --notes "Boyut: $BOYUT · otomatik yedek" >/dev/null 2>&1; then
    echo "✔ uzak kopya (GitHub Releases): $ETIKET"
  else
    echo "⚠ GitHub Releases yüklemesi başarısız (devam ediliyor)" >&2
  fi
  # son N yedek sürümünü tut
  gh release list --repo "$REPO" --limit 100 --json tagName -q '.[].tagName' 2>/dev/null \
    | grep '^yedek-' | tail -n +$((SAKLA + 1)) \
    | while read -r eski; do gh release delete "$eski" --repo "$REPO" --yes --cleanup-tag >/dev/null 2>&1 || true; done
fi

# ---------------------------------------------------------------------------
# İkinci depo (ör. packonexpress/kurye-yedek) — Contents API ile yükleme.
# Amaç: Cloudflare hesabından ve bu depodan BAĞIMSIZ bir kopya.
# Token yalnız o depoya yazabilir (YEDEK_REPO_TOKEN). Dosya düz metin SQL'dir.
if [ -n "${YEDEK_REPO:-}" ] && [ -n "${YEDEK_REPO_TOKEN:-}" ]; then
  YEDEK_SAKLA="$SAKLA" python3 - "$DOSYA" "$YEDEK_REPO" "$YEDEK_REPO_TOKEN" <<'PYEOF'
import base64, json, sys, urllib.error, urllib.parse, urllib.request

dosya, repo, token = sys.argv[1], sys.argv[2], sys.argv[3]
import os as _os
try:
    SAKLA = max(3, min(30, int(_os.environ.get("YEDEK_SAKLA", "5"))))
except ValueError:
    SAKLA = 5
ad = dosya.split("/")[-1]
taban = f"https://api.github.com/repos/{repo}/contents"

def istek(yol="", yontem="GET", govde=None):
    veri = json.dumps(govde).encode() if govde is not None else None
    r = urllib.request.Request(taban + yol, data=veri, method=yontem)
    r.add_header("Authorization", f"Bearer {token}")
    r.add_header("Accept", "application/vnd.github+json")
    if veri:
        r.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(r, timeout=60) as y:
            return json.loads(y.read().decode() or "[]")
    except urllib.error.HTTPError as e:
        if e.code != 404:            # 404 = dosya henüz yok (ilk yedek)
            print(f"  api hata {e.code}: {e.read().decode()[:160]}", file=sys.stderr)
        return None

icerik = base64.b64encode(open(dosya, "rb").read()).decode()
mevcut = istek(f"/{ad}")
govde = {"message": f"yedek {ad}", "content": icerik}
if isinstance(mevcut, dict) and mevcut.get("sha"):
    govde["sha"] = mevcut["sha"]
if istek(f"/{ad}", "PUT", govde):
    print(f"✔ ikinci depo: {repo}/{ad}")
else:
    print("⚠ ikinci depo yüklemesi başarısız", file=sys.stderr)

# Bu depoda son SAKLA yedeği tut
liste = istek("") or []
adlar = sorted([x["name"] for x in liste
                if isinstance(x, dict) and x.get("type") == "file" and x.get("name", "").startswith("kurye-")])
for eski in adlar[:-SAKLA]:
    kayit = istek(f"/{eski}")
    if isinstance(kayit, dict) and kayit.get("sha"):
        if istek(f"/{eski}", "DELETE",
                 {"message": f"eski yedek silindi: {eski}", "sha": kayit["sha"]}) is not None:
            print(f"  eski yedek silindi: {eski}")
PYEOF
fi

#!/usr/bin/env bash
# Rask iterasjon: bygg, start en lokal server, ta skjermbilder av nøkkelvisninger i to bredder
# og vis JavaScript-feil. Bruk: npm run shots [rute ...]   (f.eks. n-omrade-helse p-prosjekt-fornebubanen)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${SHOTS_DIR:-/tmp/shots}; mkdir -p "$OUT"; rm -f "$OUT"/*.png
npm run build --silent >/dev/null
PORT=4321
(cd dist && python3 -m http.server $PORT >/dev/null 2>&1 &) ; trap 'pkill -f "http.server $PORT" || true' EXIT
sleep 0.5
CHROME=$(command -v google-chrome || command -v chromium || command -v chromium-browser)
ROUTES=("${@:-n-statskassen n-omrade-helse p-prosjekt-fornebubanen}")
for r in ${ROUTES[@]}; do
  for w in 1280 390; do
    "$CHROME" --headless=new --no-sandbox --disable-gpu --hide-scrollbars --virtual-time-budget=3000 \
      --window-size=$w,2200 --screenshot="$OUT/$r-$w.png" "http://localhost:$PORT/#$r" 2>/dev/null
  done
  "$CHROME" --headless=new --no-sandbox --disable-gpu --virtual-time-budget=3000 --enable-logging=stderr --v=0 \
    --dump-dom "http://localhost:$PORT/#$r" 2>&1 >/dev/null | grep -E "CONSOLE|Uncaught" | grep -v dbus || true
done
ls "$OUT"

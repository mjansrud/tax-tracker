#!/usr/bin/env bash
# Røyktest: åpner den bygde siden i headless Chrome på noen ruter og feiler hvis siden krasjer.
set -euo pipefail
PORT=4399
CHROME=$(command -v google-chrome || command -v chromium || command -v chromium-browser)
python3 -m http.server $PORT --directory dist >/dev/null 2>&1 & SERVER=$!
trap "kill $SERVER 2>/dev/null || true" EXIT
sleep 1
for r in "" "#n-omrade-folketrygden" "#n-post-320-55" "#n-post-1150-74" "#n-kap-1320" "#o-948061937"; do
  html=$("$CHROME" --headless=new --no-sandbox --disable-gpu --virtual-time-budget=8000 --dump-dom "http://localhost:$PORT/$r" 2>/dev/null)
  if grep -q "Noe gikk galt" <<<"$html"; then echo "Krasj på /$r: $(grep -o 'Noe gikk galt[^<]*' <<<"$html")"; exit 1; fi
  if ! grep -q 'class="amount"' <<<"$html"; then echo "Panelet ble ikke tegnet på /$r"; exit 1; fi
  echo "ok /$r"
done
# Sidene: riktig side vises, og gamle ankerlenker sendes til siden sin
for r in "#/effektivitet:effektivitet" "#/data:data" "#/funn:effektivitet" "#/lederlonn:data" "#lederlonn:data" "#/prosjekter:data" "#/effektivitet/konsulenter:effektivitet" "#/effektivitet/leverandorer:effektivitet" "#/effektivitet/ubrukt:effektivitet" "#/effektivitet/bevilget:effektivitet" "#/effektivitet/lonnsvekst:effektivitet" "#/effektivitet/direkte:effektivitet" "#/effektivitet/flere:effektivitet" "#/effektivitet/etat/forsvarsbygg:effektivitet" "#/effektivitet/helseforetak:effektivitet" "#/effektivitet/universiteter:effektivitet" "#/effektivitet/politi:effektivitet" "#/effektivitet/tingretter:effektivitet" "#/effektivitet/skoler:effektivitet" "#/effektivitet/sykehjem:effektivitet" "#/effektivitet/barnehage:effektivitet" "#n-kommune-4617:budsjett" "#/effektivitet/kommune:effektivitet" "#/effektivitet/kommune/eigersund:effektivitet" "#/effektivitet/mottakere/hoy-lonn:effektivitet" "#innsikt/x:effektivitet" "#n-kap-1320:budsjett" ":budsjett"; do
  h=${r%%:*}; want=${r##*:}
  html=$("$CHROME" --headless=new --no-sandbox --disable-gpu --virtual-time-budget=8000 --dump-dom "http://localhost:$PORT/$h" 2>/dev/null)
  if ! grep -q "data-side=\"$want\"" <<<"$html"; then echo "Feil side på /$h, ventet $want"; exit 1; fi
  echo "ok side /$h -> $want"
done
# Innhold som bygger på detaljene (KOSTRA, ytelser): panelet skal ha avsnittet
for r in "#n-fylke-4600|Kommunene i Vestland" "#n-kap-2670|Hvem får alderspensjon" "#n-kommune-3110|Uføretrygd og AAP i Hvaler" "#n-kommune-3110|husstander"; do
  h=${r%%|*}; want=${r##*|}
  html=$("$CHROME" --headless=new --no-sandbox --disable-gpu --virtual-time-budget=10000 --dump-dom "http://localhost:$PORT/$h" 2>/dev/null)
  if ! grep -q "$want" <<<"$html"; then echo "Mangler «$want» på /$h"; exit 1; fi
  echo "ok innhold /$h: $want"
done

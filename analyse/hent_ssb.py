"""Henter konsumprisindeksen (årsgjennomsnitt, 2015=100) fra SSB tabell 03014 til data/innsikt/grunnlag/ssb-kpi.csv."""
import json
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
Q = {'query': [{'code': 'Konsumgrp', 'selection': {'filter': 'item', 'values': ['TOTAL']}},
               {'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': ['KpiAar']}},
               {'code': 'Tid', 'selection': {'filter': 'item', 'values': [str(y) for y in range(2015, 2026)]}}],
     'response': {'format': 'json-stat2'}}
req = urllib.request.Request('https://data.ssb.no/api/v0/no/table/03014/', data=json.dumps(Q).encode(),
                             headers={'content-type': 'application/json'})
d = json.load(urllib.request.urlopen(req, timeout=60))
tid = d['dimension']['Tid']['category']['index']
linjer = ['aar;kpi'] + [f'{å};{d["value"][i]}' for å, i in sorted(tid.items(), key=lambda x: x[1])]
(ROT / 'data/innsikt/grunnlag/ssb-kpi.csv').write_text('\n'.join(linjer) + '\n')
print(linjer)

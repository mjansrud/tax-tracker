"""Henter indekser fra SSB til data/innsikt/grunnlag/:
  ssb-kpi.csv     konsumprisindeksen, årsgjennomsnitt (tabell 03014)
  ssb-lonn.csv    årslønn for alle lønnstakere, indeks 2010=100 (tabell 09786)
"""
import json
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
ÅR = [str(y) for y in range(2015, 2026)]


def hent(tabell: str, query: list, fil: str, kol: str):
    req = urllib.request.Request(f'https://data.ssb.no/api/v0/no/table/{tabell}/',
                                 data=json.dumps({'query': query, 'response': {'format': 'json-stat2'}}).encode(),
                                 headers={'content-type': 'application/json'})
    d = json.load(urllib.request.urlopen(req, timeout=60))
    tid = d['dimension']['Tid']['category']['index']
    linjer = [f'aar;{kol}'] + [f'{å};{d["value"][i]}' for å, i in sorted(tid.items(), key=lambda x: x[1])]
    (ROT / 'data/innsikt/grunnlag' / fil).write_text('\n'.join(linjer) + '\n')
    print(fil, linjer[1:])


hent('03014', [{'code': 'Konsumgrp', 'selection': {'filter': 'item', 'values': ['TOTAL']}},
               {'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': ['KpiAar']}},
               {'code': 'Tid', 'selection': {'filter': 'item', 'values': ÅR}}], 'ssb-kpi.csv', 'kpi')
hent('09786', [{'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': ['ArslonnIndeks']}},
               {'code': 'Tid', 'selection': {'filter': 'item', 'values': ÅR}}], 'ssb-lonn.csv', 'indeks')

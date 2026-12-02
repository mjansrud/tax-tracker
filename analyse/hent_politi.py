"""Henter det som trengs for å sammenligne politidistriktene, til data/innsikt/grunnlag/:

  ssb-politi.csv              anmeldte lovbrudd (SSB tabell 08485, etter gjerningssted) og etterforskede lovbrudd med
                              oppklaringsprosent (SSB tabell 09408), per politidistrikt og lovbruddsgruppe, de to siste årene

Denne filen er skrevet av for hånd fra Politidirektoratets rapporter, fordi tallene bare finnes som figurer og tabeller i PDF:

  pod-politidistrikter.csv    driftskostnader per politidistrikt i faste 2025-kroner (Politiets ressursanalyse 2025,
                              POD-rapport 2/2026, figur B.2), årsverk ved utgangen av året (samme rapport, tabell 3.4) og
                              gjennomsnittlig saksbehandlingstid for påtaleavgjorte saker i 2025, alle og oppklarte
                              (Politiets straffesaksbehandling, POD-rapport 1/2026, figur 3.3.3). Se
                              docs/etterprovning-effektivitet.md for hvordan avskriften er kontrollert.

Kjør: python3 -I analyse/hent_politi.py
"""
import json
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
ÅR = ['2024', '2025']
GRUPPER = ['1AAAAA-9ZZZZz', '1AAAAA-1ZZZZz', '2AAAAA-2ZZZZz', '3AAAAA-3ZZZZz', '4AAAAA-4ZZZZz', '5AAAAA-5ZZZZz',
           '6AAAAA-6ZZZZz', '7AAAAA-7ZZZZz', '8AAAAA-8ZZZZz', '9AAAAA-9ZZZZz']


def tabell(t: str) -> dict:
    q = {'query': [{'code': 'Region', 'selection': {'filter': 'item', 'values': [f'p{i:02d}' for i in range(1, 13)]}},
                   {'code': 'LovbruddKrim', 'selection': {'filter': 'item', 'values': GRUPPER}},
                   {'code': 'Tid', 'selection': {'filter': 'item', 'values': ÅR}}], 'response': {'format': 'json-stat2'}}
    req = urllib.request.Request(f'https://data.ssb.no/api/v0/no/table/{t}/', json.dumps(q).encode(), {'content-type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=120))


def rader(d: dict):
    ids = d['id']
    keys = [sorted(d['dimension'][i]['category']['index'], key=d['dimension'][i]['category']['index'].get) for i in ids]
    labels = [d['dimension'][i]['category']['label'] for i in ids]
    stride = [1] * len(ids)
    for j in range(len(ids) - 2, -1, -1):
        stride[j] = stride[j + 1] * len(keys[j + 1])
    import itertools
    for idx in itertools.product(*[range(len(k)) for k in keys]):
        v = d['value'][sum(i * s for i, s in zip(idx, stride))]
        yield {ids[j]: (keys[j][i], labels[j][keys[j][i]]) for j, i in enumerate(idx)}, v


def main():
    ut = {}
    for t in ('08485', '09408'):
        for k, v in rader(tabell(t)):
            nøkkel = (k['Tid'][0], k['Region'][1], k['LovbruddKrim'][1].replace('¬ ', ''))
            ut.setdefault(nøkkel, {})[k['ContentsCode'][0]] = v
    kol = ['AnmeldteLovbrudd', 'AnmLovbrPer1000', 'LovbruddEtterforsket', 'Oppklaringsprosent']
    linjer = ['aar;distrikt;lovbruddsgruppe;anmeldt;anmeldt_per_1000_innbyggere;etterforsket;oppklaringsprosent']
    for (å, dist, gr), x in sorted(ut.items()):
        linjer.append(f'{å};{dist};{gr};' + ';'.join('' if x.get(c) is None else str(x[c]) for c in kol))
    (G / 'ssb-politi.csv').write_text('\n'.join(linjer) + '\n')
    print('ssb-politi.csv', len(linjer) - 1, 'rader')


if __name__ == '__main__':
    main()

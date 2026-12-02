"""Henter det som trengs for å sammenligne kommuner med like kommuner, til data/innsikt/grunnlag/:
  ssb-kostragrupper.csv   hvilken KOSTRA-gruppe hver kommune hører til (SSB KLASS 112, kommunegruppering 2020,
                          korrespondanse mot kommuneinndelingen 2024)
  ssb-folkemengde.csv     folkemengde per kommune 1. januar året etter regnskapsåret, i aldersgruppene SSB bruker
                          som målgruppe i KOSTRA (tabell 07459), for de to siste regnskapsårene
  ssb-kostra-12362.csv    netto driftsutgifter per innbygger per tjenesteområde, de to siste årene (tabell 12362,
                          kommunekonsern, art AGD2), de samme 14 områdene som i data/seed/kostra.json
"""
import json
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
KLASS = 'https://data.ssb.no/api/klass/v1'
KORRESPONDANSE = 1358  # KOSTRA - kommunegruppering 2020 - Kommuneinndeling 2024
# Målgrupper slik SSB bruker dem i KOSTRA-nøkkeltallene
GRUPPER = {'1-5': (1, 5), '6-15': (6, 15), '0-22': (0, 22), '20-66': (20, 66), '67+': (67, 200), '80+': (80, 200), 'alle': (0, 200)}


def hent_json(url: str, data: dict | None = None):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None,
                                 headers={'content-type': 'application/json', 'accept': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=120))


def grupper():
    v = hent_json(f'{KLASS}/versions/1450')
    navn = {i['code']: (i.get('notes') or i['name']).strip() for i in v['classificationItems']}
    k = hent_json(f'{KLASS}/correspondencetables/{KORRESPONDANSE}')
    linjer = ['kommunenr;kommune;gruppe;gruppenavn;beskrivelse']
    for m in sorted(k['correspondenceMaps'], key=lambda m: m['targetCode']):
        linjer.append(f"{m['targetCode']};{m['targetName']};{m['sourceCode']};{m['sourceName']};{navn[m['sourceCode']]}")
    (G / 'ssb-kostragrupper.csv').write_text('\n'.join(linjer) + '\n')
    print('ssb-kostragrupper.csv', len(linjer) - 1, 'kommuner')


def tabell(t: str, query: list):
    d = hent_json(f'https://data.ssb.no/api/v0/no/table/{t}/', {'query': query, 'response': {'format': 'json-stat2'}})
    ids = d['id']
    keys = [sorted(d['dimension'][i]['category']['index'], key=d['dimension'][i]['category']['index'].get) for i in ids]
    stride = [1] * len(ids)
    for j in range(len(ids) - 2, -1, -1):
        stride[j] = stride[j + 1] * len(keys[j + 1])
    return d, ids, keys, stride


def utgifter(aar: list[int]):
    seed = json.loads((ROT / 'data/seed/kostra.json').read_text())
    omr = [o['id'] for o in seed['omrader']]
    d, ids, keys, stride = tabell('12362', [
        {'code': 'KOKkommuneregion0000', 'selection': {'filter': 'all', 'values': ['*']}},
        {'code': 'KOKfunksjon0000', 'selection': {'filter': 'item', 'values': omr}},
        {'code': 'KOKart0000', 'selection': {'filter': 'item', 'values': ['AGD2']}},
        {'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': ['KOSbelopinnbygge0000']}},
        {'code': 'Tid', 'selection': {'filter': 'item', 'values': [str(a) for a in aar]}}])
    ri, fi, ti = ids.index('KOKkommuneregion0000'), ids.index('KOKfunksjon0000'), ids.index('Tid')
    linjer = ['aar;kommunenr;' + ';'.join(omr)]
    for t, å in enumerate(keys[ti]):
        for r, reg in enumerate(keys[ri]):
            if len(reg) != 4 or not reg.isdigit():
                continue
            v = [d['value'][r * stride[ri] + f * stride[fi] + t * stride[ti]] for f in range(len(keys[fi]))]
            if all(x is None for x in v):
                continue
            # Samme rekkefølge som i seed
            per = dict(zip(keys[fi], v))
            linjer.append(f'{å};{reg};' + ';'.join('' if per[o] is None else str(per[o]) for o in omr))
    (G / 'ssb-kostra-12362.csv').write_text('\n'.join(linjer) + '\n')
    print('ssb-kostra-12362.csv', len(linjer) - 1, 'rader', aar)


def folkemengde(aarene: list[int]):
    linjer = ['aar;kommunenr;' + ';'.join(GRUPPER)]
    for aar in aarene:
        linjer += _folkemengde(aar)
    (G / 'ssb-folkemengde.csv').write_text('\n'.join(linjer) + '\n')
    print('ssb-folkemengde.csv', len(linjer) - 1, 'rader, 1. januar', aarene)


def _folkemengde(aar: int):
    d = hent_json('https://data.ssb.no/api/v0/no/table/07459/', {'query': [
        {'code': 'Region', 'selection': {'filter': 'all', 'values': ['*']}},
        {'code': 'Alder', 'selection': {'filter': 'all', 'values': ['*']}},
        {'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': ['Personer1']}},
        {'code': 'Tid', 'selection': {'filter': 'item', 'values': [str(aar)]}}], 'response': {'format': 'json-stat2'}})
    ids = d['id']
    keys = [sorted(d['dimension'][i]['category']['index'], key=d['dimension'][i]['category']['index'].get) for i in ids]
    ri, ai = ids.index('Region'), ids.index('Alder')
    stride = [1] * len(ids)
    for j in range(len(ids) - 2, -1, -1):
        stride[j] = stride[j + 1] * len(keys[j + 1])
    sum_: dict[str, dict[str, int]] = {}
    for r, reg in enumerate(keys[ri]):
        if len(reg) != 4 or not reg.isdigit():
            continue
        for a, alder in enumerate(keys[ai]):
            v = d['value'][r * stride[ri] + a * stride[ai]]
            if not v:
                continue
            x = int(alder.rstrip('+'))
            g = sum_.setdefault(reg, {k: 0 for k in GRUPPER})
            for k, (lo, hi) in GRUPPER.items():
                if lo <= x <= hi:
                    g[k] += v
    return [f'{aar};{k};' + ';'.join(str(v[g]) for g in GRUPPER) for k, v in sorted(sum_.items()) if v['alle']]


if __name__ == '__main__':
    grupper()
    kostra_aar = json.loads((ROT / 'data/seed/kostra.json').read_text())['aar']
    utgifter([kostra_aar - 1, kostra_aar])
    folkemengde([kostra_aar, kostra_aar + 1])

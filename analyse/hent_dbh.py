"""Henter det som trengs for å sammenligne universiteter og høyskoler, til data/innsikt/grunnlag/dbh-uh.csv.

DBH (HK-dir), åpent API https://dbh-data.dataporten-api.no:
  tabell 902  økonomi per institusjon (driftskostnader, lønnskostnad, statstilskudd), i 1000 kr
  tabell 900  studiepoengproduksjon, «Ny produksjon totalt» i 60-studiepoengsenheter
  tabell 373  publiseringspoeng per institusjon

Kjør: python3 -I analyse/hent_dbh.py
"""
import json
import urllib.request
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
API = 'https://dbh-data.dataporten-api.no/Tabeller/hentJSONTabellData'
ÅR = [2022, 2023, 2024, 2025]


def hent(tabell: int, group: list[str] | None = None, variabler: list[str] | None = None) -> list[dict]:
    body = {'tabell_id': tabell, 'api_versjon': 1, 'statuslinje': 'N', 'kodetekst': 'J', 'desimal_separator': '.', 'sortBy': [],
            'filter': [{'variabel': 'Årstall', 'selection': {'filter': 'item', 'values': [str(a) for a in ÅR]}}]}
    if group:
        body['groupBy'] = group
    else:
        body['variabler'] = variabler or ['*']
    req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={'content-type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=300))


def main():
    rad = defaultdict(dict)
    for r in hent(902):
        k = (int(r['Årstall']), r['Institusjonskode'])
        rad[k]['navn'] = r['Institusjonsnavn']
        for kol, ut in (('Driftskostnader', 'driftskostnader_kr'), ('Lønnskostnad', 'lonnskostnad_kr'), ('Statstilskudd', 'statstilskudd_kr')):
            if r.get(kol) not in (None, ''):
                rad[k][ut] = round(float(r[kol]) * 1000)
    for r in hent(900, ['Institusjonskode', 'Årstall']):
        k = (int(r['Årstall']), r['Institusjonskode'])
        rad[k].setdefault('navn', r['Institusjonsnavn'])
        rad[k]['studiepoeng_60'] = round(float(r['Ny produksjon totalt']), 1)
    for r in hent(373, ['Institusjonskode', 'Årstall']):
        k = (int(r['Årstall']), r['Institusjonskode'])
        rad[k].setdefault('navn', r['Institusjonsnavn'])
        rad[k]['publiseringspoeng'] = round(float(r['Publiseringspoeng']), 1)
    kol = ['driftskostnader_kr', 'lonnskostnad_kr', 'statstilskudd_kr', 'studiepoeng_60', 'publiseringspoeng']
    linjer = ['aar;institusjonskode;institusjon;' + ';'.join(kol)]
    for (å, kode) in sorted(rad):
        x = rad[(å, kode)]
        linjer.append(f"{å};{kode};{x['navn']};" + ';'.join(str(x.get(c, '')) for c in kol))
    (G / 'dbh-uh.csv').write_text('\n'.join(linjer) + '\n')
    print('dbh-uh.csv', len(linjer) - 1, 'rader')


if __name__ == '__main__':
    main()

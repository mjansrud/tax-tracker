"""Henter alle norske tildelingskunngjøringer i TED (EUs kunngjøringsdatabase) for valgte år.

Kunngjøringer over EØS-terskelverdiene publiseres i TED via Doffin. For hver kunngjøring lagres
oppdragsgiver (navn og orgnr), prosedyre, hovedkategori (CPV), samlet verdi, vinnere og
antall mottatte tilbud per delkontrakt. Resultat: data/innsikt/grunnlag/ted-tildelinger-<år>.csv.

Kilde: TED Search API v3 (åpent, ingen nøkkel), https://docs.ted.europa.eu/api/latest/search.html
Kjør:  python3 -I analyse/hent_ted.py [år ...]   (standard 2024 2025)
"""
import csv
import json
import sys
import time
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
UT = ROT / 'data/innsikt/grunnlag'
API = 'https://api.ted.europa.eu/v3/notices/search'
FELT = ['publication-number', 'publication-date', 'notice-type', 'buyer-name', 'organisation-identifier-buyer',
        'received-submissions-type-code', 'received-submissions-type-val', 'procedure-type', 'total-value',
        'total-value-cur', 'winner-name', 'winner-identifier', 'main-classification-proc', 'winner-selection-status']


def post(body: dict) -> dict:
    for i in range(5):
        try:
            req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={
                'content-type': 'application/json', 'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)'})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if i == 4:
                raise
            time.sleep(2 ** (i + 1))
            print('  prøver igjen:', e, file=sys.stderr)


def første(v):
    if isinstance(v, dict):
        for språk in ('nor', 'nob', 'nno', 'eng'):
            if v.get(språk):
                return første(v[språk])
        return første(next(iter(v.values()), None))
    if isinstance(v, list):
        return v[0] if v else None
    return v


def liste(v):
    if v is None:
        return []
    if isinstance(v, dict):
        v = next((v[s] for s in ('nor', 'nob', 'eng') if v.get(s)), next(iter(v.values()), []))
    return v if isinstance(v, list) else [v]


def tilbud_per_lot(n: dict) -> list[int]:
    koder, verdier = liste(n.get('received-submissions-type-code')), liste(n.get('received-submissions-type-val'))
    par = list(zip(koder, verdier))
    for kode in ('tenders', 't-esubm'):
        v = [int(float(x)) for k, x in par if k == kode and str(x).replace('.', '', 1).isdigit()]
        if v:
            return v
    return []


def hent_år(år: int) -> list[list]:
    q = (f'buyer-country IN (NOR) AND notice-type IN (can-standard can-social can-desg veat) '
         f'AND publication-date>={år}0101 AND publication-date<={år}1231')
    body = {'query': q, 'fields': FELT, 'limit': 250, 'scope': 'ALL', 'paginationMode': 'ITERATION'}
    rader, total = [], None
    while True:
        side = post(body)
        total = side.get('totalNoticeCount', total)
        for n in side.get('notices', []):
            lots = tilbud_per_lot(n)
            valuta = første(n.get('total-value-cur'))
            rader.append([
                n.get('publication-number'), str(n.get('publication-date', ''))[:10], n.get('notice-type'),
                (første(n.get('buyer-name')) or '').replace(';', ','), '|'.join(liste(n.get('organisation-identifier-buyer'))),
                n.get('procedure-type') or '', '|'.join(liste(n.get('main-classification-proc'))),
                n.get('total-value') if valuta in (None, 'NOK') else '', valuta or '',
                '|'.join(str(x) for x in lots), '|'.join(liste(n.get('winner-selection-status'))),
                '|'.join(x.replace(';', ',').replace('|', '/') for x in liste(n.get('winner-name'))),
                '|'.join(liste(n.get('winner-identifier'))),
            ])
        tok = side.get('iterationNextToken')
        if not tok or not side.get('notices'):
            break
        body['iterationNextToken'] = tok
        print(f'  {år}: {len(rader)}/{total}', file=sys.stderr)
    return rader


def main():
    år_liste = [int(a) for a in sys.argv[1:]] or [2024, 2025]
    UT.mkdir(parents=True, exist_ok=True)
    for år in år_liste:
        rader = hent_år(år)
        rader.sort(key=lambda r: (r[1], r[0]))
        with open(UT / f'ted-tildelinger-{år}.csv', 'w', newline='', encoding='utf8') as f:
            w = csv.writer(f, delimiter=';', lineterminator='\n')
            w.writerow(['publikasjon', 'dato', 'type', 'oppdragsgiver', 'oppdragsgiver_orgnr', 'prosedyre', 'cpv',
                        'verdi', 'valuta', 'tilbud_per_delkontrakt', 'status_per_delkontrakt', 'vinnere', 'vinnere_id'])
            w.writerows(rader)
        print(f'{år}: {len(rader)} kunngjøringer')


if __name__ == '__main__':
    main()

"""Slår opp oppdragsgiverne i TED-dataene i Enhetsregisteret (Brønnøysund) for å få organisasjonsform og sektor.

Resultat: data/innsikt/grunnlag/brreg-oppdragsgivere.csv
Kilde: https://data.brreg.no/enhetsregisteret/api (NLOD)
"""
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
API = 'https://data.brreg.no/enhetsregisteret/api/enheter/'


def slå_opp(orgnr: str):
    for i in range(4):
        try:
            req = urllib.request.Request(API + orgnr, headers={'accept': 'application/json', 'user-agent': 'skatteflyt-datasjekk'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return None
            time.sleep(2 ** i)
        except Exception:  # noqa: BLE001
            time.sleep(2 ** i)
    return None


def main():
    orgnr = set()
    for f in sorted(G.glob('ted-tildelinger-*.csv')):
        for r in csv.DictReader(open(f, encoding='utf8'), delimiter=';'):
            for o in r['oppdragsgiver_orgnr'].split('|'):
                o = o.replace(' ', '')
                if o.isdigit() and len(o) == 9:
                    orgnr.add(o)
    fil = G / 'brreg-oppdragsgivere.csv'
    kjent = {r['orgnr']: r for r in csv.DictReader(open(fil, encoding='utf8'), delimiter=';')} if fil.exists() else {}
    rader = []
    for i, o in enumerate(sorted(orgnr)):
        if o in kjent:
            rader.append(kjent[o]); continue
        d = slå_opp(o) or {}
        rader.append({'orgnr': o, 'navn': (d.get('navn') or '').replace(';', ','),
                      'orgform': (d.get('organisasjonsform') or {}).get('kode', ''),
                      'sektorkode': (d.get('institusjonellSektorkode') or {}).get('kode', ''),
                      'sektor': (d.get('institusjonellSektorkode') or {}).get('beskrivelse', ''),
                      'kommune': (d.get('forretningsadresse') or {}).get('kommune', '')})
        if i % 200 == 0:
            print(f'  {i}/{len(orgnr)}', file=sys.stderr)
    with open(fil, 'w', newline='', encoding='utf8') as f:
        w = csv.DictWriter(f, fieldnames=['orgnr', 'navn', 'orgform', 'sektorkode', 'sektor', 'kommune'], delimiter=';', lineterminator='\n')
        w.writeheader(); w.writerows(rader)
    print(f'{len(rader)} oppdragsgivere')


if __name__ == '__main__':
    main()

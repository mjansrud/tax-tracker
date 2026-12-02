"""Slår opp oppdragsgivere og leverandører fra TED-dataene i Enhetsregisteret (Brønnøysund).

Navn i TED-kunngjøringene kan ikke kobles sikkert til organisasjonsnumrene (listene har ulik
rekkefølge og lengde), så navn, organisasjonsform og sektor hentes fra Enhetsregisteret.
Numre som ikke finnes som enhet, slås opp som underenhet.

Resultat: data/innsikt/grunnlag/brreg-oppdragsgivere.csv og brreg-leverandorer.csv
Kilde: https://data.brreg.no/enhetsregisteret/api (NLOD)
"""
import csv
import json
import time
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
API = 'https://data.brreg.no/enhetsregisteret/api/'
FELT = ['orgnr', 'navn', 'orgform', 'sektorkode', 'sektor', 'kommune', 'type']


def hent(url: str) -> dict:
    for i in range(5):
        try:
            req = urllib.request.Request(url, headers={'accept': 'application/json', 'user-agent': 'skatteflyt-datasjekk'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001
            time.sleep(2 ** i)
    raise SystemExit(f'Enhetsregisteret svarer ikke: {url}')


def slå_opp(numre: list[str]) -> dict[str, dict]:
    ut = {}
    for type_ in ('enheter', 'underenheter'):
        mangler = [n for n in numre if n not in ut]
        for i in range(0, len(mangler), 100):
            bit = mangler[i:i + 100]
            d = hent(f'{API}{type_}?organisasjonsnummer={",".join(bit)}&size=100')
            for e in d.get('_embedded', {}).get(type_, []):
                ut[e['organisasjonsnummer']] = {
                    'orgnr': e['organisasjonsnummer'], 'navn': (e.get('navn') or '').replace(';', ','),
                    'orgform': (e.get('organisasjonsform') or {}).get('kode', ''),
                    'sektorkode': (e.get('institusjonellSektorkode') or {}).get('kode', ''),
                    'sektor': (e.get('institusjonellSektorkode') or {}).get('beskrivelse', ''),
                    'kommune': (e.get('forretningsadresse') or e.get('beliggenhetsadresse') or {}).get('kommune', ''),
                    'type': 'enhet' if type_ == 'enheter' else 'underenhet'}
    for n in numre:
        ut.setdefault(n, {'orgnr': n, 'navn': '', 'orgform': '', 'sektorkode': '', 'sektor': '', 'kommune': '', 'type': 'ukjent'})
    return ut


def numre(kolonne: str) -> list[str]:
    s = set()
    for f in sorted(G.glob('ted-tildelinger-*.csv')):
        for r in csv.DictReader(open(f, encoding='utf8'), delimiter=';'):
            for o in r[kolonne].split('|'):
                o = o.replace(' ', '')
                if o.isdigit() and len(o) == 9:
                    s.add(o)
    return sorted(s)


def skriv(navn: str, rader: dict):
    with open(G / navn, 'w', newline='', encoding='utf8') as f:
        w = csv.DictWriter(f, fieldnames=FELT, delimiter=';', lineterminator='\n')
        w.writeheader()
        w.writerows(rader[k] for k in sorted(rader))
    print(f'{navn}: {len(rader)}, {sum(1 for r in rader.values() if r["type"] == "ukjent")} ikke funnet')


if __name__ == '__main__':
    skriv('brreg-oppdragsgivere.csv', slå_opp(numre('oppdragsgiver_orgnr')))
    skriv('brreg-leverandorer.csv', slå_opp(numre('vinnere_id')))

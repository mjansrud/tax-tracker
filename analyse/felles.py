"""Felles hjelpefunksjoner for innsiktsanalysene.

Hvert funn skrives som data/innsikt/<id>.json (tekst, tall, metode, kilder, forbehold) og
data/innsikt/<id>.csv (radene bak tallet), slik at forsiden, pressen og alle andre kan
etterprøve det. Alle beløp i grunnlaget fra DFØ er i 1000 kr.
"""
import csv
import json
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
GRUNNLAG = ROT / 'data/innsikt/grunnlag'
UT = ROT / 'data/innsikt'
ÅR = list(range(2021, 2026))
REPO = 'https://github.com/mjansrud/tax-tracker/blob/main/'

DFO_SIDE = 'https://www.dfo.no/fagomrader/statlig-regnskap/rapportering-til-statsregnskapet/manedlige-rapporter-fra-statsregnskapet'


def datagrunnlag_dato() -> str:
    """Siste hentedato i grunnlaget. Brukes som «generert», så samme grunnlag alltid gir byte-like filer."""
    meta = json.loads((GRUNNLAG / 'dfo-kilder.json').read_text())
    return max(m['hentet'] for m in meta.values())


def les(navn: str) -> list[dict]:
    with open(GRUNNLAG / navn, encoding='utf8') as f:
        return list(csv.DictReader(f, delimiter=';'))


def dfo_kilder(typer: tuple[str, ...]) -> list[dict]:
    meta = json.loads((GRUNNLAG / 'dfo-kilder.json').read_text())
    navn = {'utgifter': 'Utgifter (uformatert)', 'historikk': 'Bevilgningshistorikk', 'raadata': 'Rådata etter artskonto', 'inntekter': 'Inntekter (uformatert)'}
    ut = []
    for år in sorted(meta):
        m = meta[år]
        for t in typer:
            ut.append({'tittel': f'DFØ, statsregnskapet desember {år}: {navn[t]}', 'url': m[t], 'side': m['side'],
                       'hentet': m['hentet'], 'lisens': 'NLOD'})
    return ut


def kpi() -> dict[int, float]:
    return {int(r['aar']): float(r['kpi']) for r in les('ssb-kpi.csv')}


def nok(v: float, des: int = 1) -> str:
    """Kroner (hele kr) til lesbar norsk tekst: 12,7 mrd kr / 380 mill. kr."""
    a = abs(v)
    if a >= 1e9:
        s = f'{v / 1e9:.{des}f}'.replace('.', ',') + ' mrd. kr'
    elif a >= 1e6:
        s = f'{v / 1e6:.0f} mill. kr'
    else:
        s = f'{v:,.0f}'.replace(',', ' ') + ' kr'
    return s.replace('-', '−')


def prosent(v: float, des: int = 0) -> str:
    return (f'{v * 100:.{des}f}'.replace('.', ',') + ' %').replace('-', '−')


def skriv_funn(funn: dict, rader: list[dict]):
    """Skriver <id>.json og <id>.csv. rader er radene bak tallet (alle, ikke bare topplisten)."""
    UT.mkdir(parents=True, exist_ok=True)
    fid = funn['id']
    if rader:
        with open(UT / f'{fid}.csv', 'w', newline='', encoding='utf8') as f:
            w = csv.DictWriter(f, fieldnames=list(rader[0].keys()), delimiter=';', lineterminator='\n')
            w.writeheader()
            w.writerows(rader)
    påkrevd = ['id', 'tittel', 'tall', 'ingress', 'metode', 'kilder', 'forbehold', 'legitime_forklaringer', 'vinkler_for_presse', 'skript']
    mangler = [k for k in påkrevd if not funn.get(k)]
    if mangler:
        raise SystemExit(f'{fid}: mangler {mangler}')
    funn = {**funn, 'csv': f'data/innsikt/{fid}.csv' if rader else None, 'grunnlag_hentet': datagrunnlag_dato()}
    (UT / f'{fid}.json').write_text(json.dumps(funn, ensure_ascii=False, indent=1) + '\n')
    print(f'{fid}: {funn["tittel"]}')

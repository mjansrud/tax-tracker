"""Henter saksstatistikken for tingrettene fra Domstoladministrasjonen, til data/innsikt/grunnlag/da-tingrettene.csv.

Kilde: «Tingrettene 2020–2024» (PDF) på domstol.no, med innkomne, avgjorte og restanse og gjennomsnittlig
saksbehandlingstid i måneder per tingrett og sakstype. Domstoladministrasjonen publiserer ikke kostnader per domstol.

Kjør: python3 -I analyse/hent_domstol.py   (krever pdftotext fra poppler-utils)
"""
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
URL = 'https://www.domstol.no/contentassets/b6c751a96c724cfdad1d2b6c671eff7f/tingrettene-2020-2024.pdf'


def tall(t: str) -> str:
    return t.replace(' ', '').replace(' ', '').replace(',', '.')


def main():
    req = urllib.request.Request(URL, headers={'user-agent': 'Mozilla/5.0 (skatteflyt)'})
    with tempfile.TemporaryDirectory() as d:
        pdf = Path(d) / 't.pdf'
        pdf.write_bytes(urllib.request.urlopen(req, timeout=120).read())
        tekst = subprocess.run(['pdftotext', '-layout', str(pdf), '-'], capture_output=True, text=True, check=True).stdout
    linjer = ['tabell;domstol;aar;verdi']
    tabell, år = None, []
    for l in tekst.splitlines():
        s = l.strip()
        # Tabelltitlene står midtstilt og uten tall («Tvistesaker - saksbehandlingstid», «Innkomne saker etter barnelov»)
        if l.startswith(' ' * 10) and s and (not re.search(r'\d', s) or '§' in s) and not s.startswith(('Domstol', 'Datagrunnlaget', 'Tingrettene')) and len(s) < 90:
            tabell, år = s.replace('–', '-'), []
            continue
        if s.startswith('Domstol'):
            år = re.findall(r'(20\d\d)', s)
            continue
        if tabell and år:
            deler = re.split(r'\s{2,}', s)
            if len(deler) >= len(år) + 1 and not re.search(r'\d', deler[0]):
                verdier = deler[1:len(år) + 1]
                if all(re.fullmatch(r'-?[\d\u00a0 ]+(?:,\d+)?', v) for v in verdier):
                    for å, v in zip(år, verdier):
                        linjer.append(f'{tabell};{deler[0]};{å};{tall(v)}')
    (G / 'da-tingrettene.csv').write_text('\n'.join(linjer) + '\n')
    print('da-tingrettene.csv', len(linjer) - 1, 'rader', sorted({l.split(';')[0] for l in linjer[1:]}))


if __name__ == '__main__':
    main()

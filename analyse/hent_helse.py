"""Henter det som trengs for å sammenligne helseforetakene, til data/innsikt/grunnlag/:

  npr-ventetider-hf.csv          gjennomsnittlig ventetid (dager) til påbegynt helsehjelp per behandlingssted og år,
                                 somatikk og alle sektorer. Kilde: Norsk pasientregister (FHI), årsfilen
                                 «Ventetider, henvisninger og fristbrudd» på
                                 https://www.fhi.no/he/npr/statistikk-npr/nedlasting-av-data/

Disse to filene finnes ikke som nedlastbare filer, bare i offentlige Power BI-rapporter. De er lest av fra
tabellvisningen i rapportene, slik en leser ser dem, og lagret som de er (se docs/etterprovning-effektivitet.md):

  samdata-produktivitet-hf.csv   SAMDATA spesialisthelsetjenesten (Helsedirektoratet), «Produktivitet i somatisk
                                 spesialisthelsetjeneste», fanen Grunnlagstall: kostnader til pasientbehandling
                                 ekskl. pensjon (1000 kr) og DRG-poeng per helseforetak og privat ideelt sykehus
  hdir-fristbrudd-hf.csv         Nasjonal kvalitetsindikator «Fristbrudd for pasienter som har påbegynt helsehjelp
                                 i somatisk helsetjeneste» (Helsedirektoratet), fanen Tabell: andel og antall per
                                 behandlingssted

Kjør: python3 -I analyse/hent_helse.py   (krever openpyxl)
"""
import io
import urllib.request
from pathlib import Path

import openpyxl

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
NPR = ('https://www.fhi.no/globalassets/dokumenterfiler/helseregistre/npr-kpr/ventetider-for-nedlasting/'
       'ar_{aar}_ventetider_henvisninger.xlsx')
ÅR = 2025
FAG = ('Somatikk', 'Alle sektorer')


def main():
    req = urllib.request.Request(NPR.format(aar=ÅR), headers={'user-agent': 'Mozilla/5.0 (skatteflyt)'})
    data = urllib.request.urlopen(req, timeout=120).read()
    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True)
    linjer = ['aar;rhf;behandlingssted;fagomrade;ventetid_dager']
    for r in wb['Ventetider_År HF'].iter_rows(values_only=True, min_row=2):
        å, rhf, sted, fag, v = r[:5]
        if å and å >= ÅR - 3 and fag in FAG and v is not None:
            linjer.append(f'{å};{rhf};{sted};{fag};{round(float(v), 2)}')
    (G / 'npr-ventetider-hf.csv').write_text('\n'.join(linjer) + '\n')
    print('npr-ventetider-hf.csv', len(linjer) - 1, 'rader')


if __name__ == '__main__':
    main()

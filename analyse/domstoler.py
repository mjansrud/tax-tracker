"""Tingrettene sammenlignet: saksbehandlingstid for tvistesaker, straffesaker med meddommere og saker etter barneloven.

Kilde: Domstoladministrasjonen, «Tingrettene 2020–2024» (data/innsikt/grunnlag/da-tingrettene.csv, se analyse/hent_domstol.py).
Domstoladministrasjonen publiserer ikke kostnader per tingrett, så kostnad per sak kan ikke regnes ut per domstol.

Funn:
  tingretter   Tingretter der sakene tar mye lengre eller kortere tid enn i de andre, to år på rad

Kjør: python3 -I analyse/domstoler.py
"""
import statistics
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/domstoler.py'
HENTET = '2026-12-02'
GRENSE = 0.30
# Sakstypene vi sammenligner: tabellen i kilden, kort navn og antall saker (for å se hvor mye en domstol har)
TYPER = {
    'tvist': ('Tvistesaker - saksbehandlingstid', 'tvistesaker', 'Tvistesaker - avgjorte saker'),
    'meddom': ('Meddomsrettsaker - saksbehandlingstid (mnd)', 'straffesaker med meddommere', 'Meddomsrettsaker - avgjorte saker'),
    'barnelov': ('Saker etter barneloven - saksbehandlingstid (mnd)', 'saker etter barneloven', 'Innkomne saker etter barnelov'),
}
KILDER = [{'tittel': 'Domstoladministrasjonen: Tingrettene 2020–2024, saksavvikling og saksbehandlingstid per tingrett',
           'url': 'https://www.domstol.no/contentassets/b6c751a96c724cfdad1d2b6c671eff7f/tingrettene-2020-2024.pdf', 'lisens': 'NLOD'}]


def main():
    v = defaultdict(dict)
    for r in les('da-tingrettene.csv'):
        if r['domstol'] != 'Totalt':
            v[(r['tabell'], int(r['aar']))][r['domstol']] = float(r['verdi'])
    år = sorted({å for (_, å) in v})[-2:]
    a0, a1 = år
    domstoler = sorted(v[(TYPER['tvist'][0], a1)])
    totalt = {(r['tabell'], int(r['aar'])): float(r['verdi']) for r in les('da-tingrettene.csv') if r['domstol'] == 'Totalt'}
    rader, liste = [], []
    for d in domstoler:
        rad = {'tingrett': d}
        avvik = {}
        for k, (tab, navn, antall) in TYPER.items():
            for å in år:
                x = v[(tab, å)].get(d)
                andre = [y for n, y in v[(tab, å)].items() if n != d]
                m = statistics.median(andre)
                rad[f'{k}_{å}_mnd'] = x
                rad[f'{k}_median_andre_{å}_mnd'] = round(m, 1)
            rad[f'{k}_saker_{a1}'] = round(v[(antall, a1)].get(d, 0))
            f1 = rad[f'{k}_{a1}_mnd'] / rad[f'{k}_median_andre_{a1}_mnd'] - 1
            f0 = rad[f'{k}_{a0}_mnd'] / rad[f'{k}_median_andre_{a0}_mnd'] - 1
            if abs(f1) >= GRENSE and abs(f0) >= GRENSE and (f1 > 0) == (f0 > 0):
                avvik[k] = 'lengre' if f1 > 0 else 'kortere'
            rad[f'avvik_{k}'] = avvik.get(k, '')
        rader.append(rad)
        if avvik:
            liste.append((d, rad, avvik))
    lengre = [p for p in liste if 'lengre' in p[2].values()]
    nav = {k: TYPER[k][1] for k in TYPER}
    tab = lambda r: {'Tingrett': r['tingrett'], f'Tvistesaker {a1} (mnd)': str(r[f'tvist_{a1}_mnd']).replace('.', ','),
                     f'Meddomsrett {a1} (mnd)': str(r[f'meddom_{a1}_mnd']).replace('.', ','), f'Barneloven {a1} (mnd)': str(r[f'barnelov_{a1}_mnd']).replace('.', ',')}
    topp = max(lengre, key=lambda p: max(p[1][f'{k}_{a1}_mnd'] / p[1][f'{k}_median_andre_{a1}_mnd'] for k in p[2] if p[2][k] == 'lengre')) if lengre else None
    tk = [k for k in topp[2] if topp[2][k] == 'lengre'][0] if topp else None
    skriv_funn({
        'id': 'tingretter',
        'tema': 'Domstoler',
        'tittel': (f"{len(lengre)} tingretter bruker minst {prosent(GRENSE)} lengre tid enn de andre på samme type saker, to år på rad"
                   + (f". I {topp[0]} tok {nav[tk]} {str(topp[1][f'{tk}_{a1}_mnd']).replace('.', ',')} måneder, mot {str(topp[1][f'{tk}_median_andre_{a1}_mnd']).replace('.', ',')} i midten" if topp else '')),
        'tall': {'verdi': totalt[(TYPER['tvist'][0], a1)], 'enhet': 'måneder', 'tekst': f"{str(totalt[(TYPER['tvist'][0], a1)]).replace('.', ',')} måneder i snitt for en tvistesak i {a1}"},
        'ingress': (f"Domstoladministrasjonen publiserer hvor lang tid sakene tar i hver av de 23 tingrettene. Vi har sammenlignet hver tingrett med "
                    f"midten av de 22 andre for tvistesaker, straffesaker med meddommere og saker etter barneloven. {len(liste)} tingretter ligger "
                    f"minst {prosent(GRENSE)} over eller under for minst én sakstype både i {a0} og {a1}. Kostnad per sak kan ikke regnes ut per tingrett, "
                    "fordi Domstoladministrasjonen ikke publiserer kostnader per domstol."),
        'hvorfor_viktig': ("Lang saksbehandlingstid betyr at folk venter lenger på å få avgjort en tvist, en straffesak eller hvor barna skal bo. "
                           "Tingrettene har samme oppgaver, så store forskjeller er verdt å spørre om."),
        'metode': (f"Gjennomsnittlig saksbehandlingstid i måneder per tingrett og sakstype fra Domstoladministrasjonens statistikk for {a0} og {a1}. "
                   f"Hver tingrett sammenlignes med midten (medianen) av de 22 andre. Et avvik er når tiden er minst {prosent(GRENSE)} lengre eller "
                   f"kortere både i {a0} og {a1}. Enedommersaker (tilståelsessaker) er ikke med, fordi de tar noen dager og små forskjeller gir store prosenter."),
        'tabell': [tab(r) for r in rader], 'tabell_tittel': f'Saksbehandlingstid i tingrettene {a1}, måneder',
        'kilder': KILDER,
        'forbehold': [
            "Tingretter med få saker kan få store utslag av noen få lange saker. Antall saker står i CSV-en.",
            "Saksbehandlingstiden sier ikke noe om kostnad eller kvalitet. Domstoladministrasjonen publiserer ikke kostnader eller årsverk per tingrett.",
            "Sakene er ikke like tunge overalt. En tingrett med mange store straffesaker (for eksempel narkotika eller økonomi) får lengre tid.",
            f"Siste publiserte tall per tingrett er for {a1}.",
        ],
        'legitime_forklaringer': [
            "Ledige dommerstillinger, sykefravær eller en stor enkeltsak kan gi lang saksbehandlingstid i en periode.",
            "Domstolsreformen i 2021 slo sammen tingretter, og omstillingen kan ha påvirket tidene.",
            "Kort tid kan bety effektiv drift, men også at sakene er enklere.",
        ],
        'vinkler_for_presse': [
            (f"{topp[0]}: hva er grunnen til at {nav[tk]} tar lengre tid enn i andre tingretter?" if topp else "Hvilke tingretter bruker lengst tid?"),
            "Hvilke tingretter har kort saksbehandlingstid på alle sakstyper, og hva gjør de?",
            "Hvor lenge venter familier på avgjørelse i saker etter barneloven der du bor?",
        ],
        'etterprov': "Åpne PDF-en fra Domstoladministrasjonen og finn tabellene for saksbehandlingstid. Tallene i CSV-en er de samme.",
        'skript': SKRIPT, 'hentet': HENTET, 'aar': a1, 'regel': {'grense': GRENSE},
    }, rader)
    for d, r, a in liste:
        print(' ', d, a, {k: (r[f'{k}_{a1}_mnd'], r[f'{k}_median_andre_{a1}_mnd']) for k in a})


if __name__ == '__main__':
    main()

"""Politidistriktene sammenlignet: kostnad per anmeldt lovbrudd, oppklaringsprosent og saksbehandlingstid.

Kilder (data/innsikt/grunnlag/, se analyse/hent_politi.py):
  pod-politidistrikter.csv   driftskostnader (Politiets ressursanalyse 2025) og saksbehandlingstid (Politiets
                             straffesaksbehandling 2025), Politidirektoratet
  ssb-politi.csv             anmeldte og etterforskede lovbrudd med oppklaringsprosent, SSB tabell 08485 og 09408

Funn:
  politidistrikter   Politidistrikter som skiller seg ut fra de andre

Kjør: python3 -I analyse/politi.py
"""
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/politi.py'
HENTET = '2026-12-02'
ÅR = '2025'
GRENSE = {'kostnad': 0.25, 'oppklaring': 0.20, 'saksbehandlingstid': 0.20}
# Lovbrudd politiet i stor grad avdekker selv (trafikk og rus) er nesten alltid oppklart. De trekkes ut i en kontrollberegning.
UTEN = ('Trafikkovertredelse', 'Rusmiddellovbrudd', 'Alle lovbruddsgrupper')
KILDER = [
    {'tittel': 'Politidirektoratet: Politiets ressursanalyse 2025 (POD-rapport 2/2026), figur B.2 og tabell 3.4',
     'url': 'https://www.politiet.no/globalassets/tall-og-fakta/bemanning-ressurser-og-dekningsgrad/ressursanalyser/politiets-ressursanalyse-2025.pdf', 'lisens': 'NLOD'},
    {'tittel': 'SSB tabell 09408: Lovbrudd etterforsket, etter politidistrikt. Oppklaringsprosent', 'url': 'https://www.ssb.no/statbank/table/09408', 'lisens': 'CC BY 4.0'},
    {'tittel': 'Politidirektoratet: Politiets straffesaksbehandling 2025 (POD-rapport 1/2026), figur 3.3.3',
     'url': 'https://politiet.no/globalassets/dokumenter-strategier-og-horinger/pod/arsrapport-2025/vedlegg-1-politiets-straffesaksbehandling.-politiet-og-riksadvokaten.pdf', 'lisens': 'NLOD'},
    {'tittel': 'SSB tabell 08485: Anmeldte lovbrudd, etter politidistrikt', 'url': 'https://www.ssb.no/statbank/table/08485', 'lisens': 'CC BY 4.0'},
]


def main():
    pod = {r['distrikt']: r for r in les('pod-politidistrikter.csv')}
    ssb = {(r['aar'], r['distrikt'], r['lovbruddsgruppe']): r for r in les('ssb-politi.csv')}
    d = []
    for navn, p in pod.items():
        a = ssb[(ÅR, navn, 'Alle lovbruddsgrupper')]
        f = ssb[(str(int(ÅR) - 1), navn, 'Alle lovbruddsgrupper')]
        kost = float(p[f'driftskostnader_{ÅR}_mill']) * 1e6
        andre = [ssb[(ÅR, navn, g)] for (å, n, g) in ssb if å == ÅR and n == navn and g not in UTEN]
        et = sum(float(x['etterforsket']) for x in andre)
        d.append({
            'navn': navn, 'kost': kost, 'anmeldt': float(a['anmeldt']),
            'innbyggere': float(a['anmeldt']) / float(a['anmeldt_per_1000_innbyggere']) * 1000,
            'kostnad': kost / float(a['anmeldt']),
            'kostnad_for': float(p[f'driftskostnader_{int(ÅR) - 1}_mill']) * 1e6 / float(f['anmeldt']),
            'oppklaring': float(a['oppklaringsprosent']), 'oppklaring_for': float(f['oppklaringsprosent']),
            'oppklaring_uten': sum(float(x['etterforsket']) * float(x['oppklaringsprosent']) for x in andre) / et,
            'saksbehandlingstid': float(p[f'saksbehandlingstid_oppklarte_{ÅR}_dager']), 'sbt_alle': float(p[f'saksbehandlingstid_alle_{ÅR}_dager']),
            'arsverk': float(p[f'arsverk_{ÅR}']),
        })
    rader, liste = [], []
    for x in d:
        o = [y for y in d if y is not x]
        m = {k: statistics.median(y[k] for y in o) for k in GRENSE}
        m['oppklaring_uten'] = statistics.median(y['oppklaring_uten'] for y in o)
        av = {}
        for k, g in GRENSE.items():
            f = x[k] / m[k] - 1
            if abs(f) >= g:
                av[k] = 'høyere' if f > 0 else 'lavere'
        rader.append({
            'politidistrikt': x['navn'], 'innbyggere': round(x['innbyggere']), f'driftskostnader_{ÅR}_kr': round(x['kost']),
            f'arsverk_{ÅR}': round(x['arsverk']), f'anmeldte_lovbrudd_{ÅR}': round(x['anmeldt']),
            f'kr_per_anmeldt_lovbrudd_{ÅR}': round(x['kostnad']), 'median_andre_kr_per_anmeldt': round(m['kostnad']),
            f'kr_per_anmeldt_lovbrudd_{int(ÅR) - 1}': round(x['kostnad_for']), f'kr_per_innbygger_{ÅR}': round(x['kost'] / x['innbyggere']),
            f'oppklaringsprosent_{ÅR}': x['oppklaring'], 'median_andre_oppklaringsprosent': m['oppklaring'],
            f'oppklaringsprosent_{int(ÅR) - 1}': x['oppklaring_for'],
            f'oppklaringsprosent_uten_trafikk_og_rus_{ÅR}': round(x['oppklaring_uten'], 1), 'median_andre_uten_trafikk_og_rus': round(m['oppklaring_uten'], 1),
            f'saksbehandlingstid_oppklarte_{ÅR}_dager': x['saksbehandlingstid'], 'median_andre_saksbehandlingstid_dager': m['saksbehandlingstid'],
            f'saksbehandlingstid_alle_{ÅR}_dager': x['sbt_alle'],
            'avvik_kostnad': av.get('kostnad', ''), 'avvik_oppklaring': av.get('oppklaring', ''), 'avvik_saksbehandlingstid': av.get('saksbehandlingstid', ''),
        })
        if av:
            liste.append((x, m, av))
    rader.sort(key=lambda r: -r[f'kr_per_anmeldt_lovbrudd_{ÅR}'])
    tot = sum(x['kost'] for x in d)
    dyr = max(liste, key=lambda p: p[0]['kostnad'] / p[1]['kostnad'])
    treg = max((p for p in liste if p[2].get('saksbehandlingstid') == 'høyere'), key=lambda p: p[0]['saksbehandlingstid'], default=None)
    kr = lambda v: f"{round(v / 1000) * 1000:,}".replace(',', ' ') + ' kr'
    tab = lambda r: {'Politidistrikt': r['politidistrikt'], 'Kr per anmeldt lovbrudd': kr(r[f'kr_per_anmeldt_lovbrudd_{ÅR}']),
                     'Oppklart': prosent(r[f'oppklaringsprosent_{ÅR}'] / 100), 'Saksbehandlingstid, oppklarte (dager)': str(round(r[f'saksbehandlingstid_oppklarte_{ÅR}_dager']))}
    skriv_funn({
        'id': 'politidistrikter',
        'tema': 'Politi',
        'tittel': ((f"Oppklarte saker tok {round(treg[0]['saksbehandlingstid'])} dager i {treg[0]['navn']} politidistrikt, mot {round(treg[1]['saksbehandlingstid'])} i midten av distriktene. "
                    if treg else '') + f"{dyr[0]['navn']} bruker mest per anmeldt lovbrudd, men oppklarer også mest"
                   if dyr[0]['oppklaring'] == max(x['oppklaring'] for x in d) else f"{dyr[0]['navn']} bruker mest per anmeldt lovbrudd"),
        'tall': {'verdi': round(tot), 'enhet': 'kr', 'tekst': f"{nok(tot)} i driftskostnader i de 12 politidistriktene i {ÅR}"},
        'ingress': (f"De tolv politidistriktene brukte {nok(tot)} i {ÅR}. Vi har sammenlignet hvert distrikt med midten av de elleve andre på tre mål: "
                    f"kostnad per anmeldt lovbrudd, hvor stor andel av de etterforskede lovbruddene som ble oppklart, og hvor lang tid oppklarte saker tok. "
                    f"{len(liste)} distrikter skiller seg tydelig ut på minst ett av dem."
                    + (f" {treg[0]['navn']} brukte lengst tid: {round(treg[0]['saksbehandlingstid'])} dager i snitt for oppklarte saker, mot {round(treg[1]['saksbehandlingstid'])} dager i midten." if treg else '')),
        'hvorfor_viktig': ("Politiet er organisert i tolv distrikter med samme oppdrag. Store forskjeller i kostnad, oppklaring og tid er et "
                           "naturlig sted å spørre hvorfor."),
        'metode': (f"Driftskostnader per politidistrikt i faste {ÅR}-kroner fra Politiets ressursanalyse, delt på anmeldte lovbrudd med gjerningssted i "
                   f"distriktet (SSB tabell 08485). Oppklaringsprosent for etterforskede lovbrudd fra SSB tabell 09408. Saksbehandlingstid er "
                   f"gjennomsnittlig tid for oppklarte saker som ble påtaleavgjort i {ÅR}, fra Politiets straffesaksrapport. Hvert distrikt sammenlignes "
                   f"med midten (medianen) av de elleve andre. Avvik: kostnaden minst {round(GRENSE['kostnad'] * 100)} % over eller under, oppklaringsprosenten "
                   f"minst {round(GRENSE['oppklaring'] * 100)} % høyere eller lavere, eller saksbehandlingstiden minst {round(GRENSE['saksbehandlingstid'] * 100)} % "
                   "lengre eller kortere. Driftskostnader og saksbehandlingstid er skrevet av fra figurer i Politidirektoratets rapporter."),
        'tabell': [tab(r) for r in rader], 'tabell_tittel': f'Alle politidistriktene {ÅR}, dyrest per anmeldt lovbrudd først',
        'kilder': KILDER,
        'forbehold': [
            "Få anmeldelser gir høy kostnad per anmeldelse. I distrikter med lange avstander og få innbyggere må politiet likevel ha vakter og "
            "patruljer, så kostnaden per anmeldelse blir høy uten at driften er dårligere. Kostnad per innbygger står i CSV-en.",
            "Oslo politidistrikt har oppgaver for hele landet (beredskap, ambassader, statsbesøk, grensekontroll på Gardermoen ligger i Øst) som ikke "
            "henger sammen med anmeldelser i distriktet.",
            "Oppklaringsprosenten avhenger av hva som anmeldes. Trafikk- og narkotikasaker avdekkes ofte av politiet selv og blir nesten alltid oppklart. "
            "CSV-en har også oppklaringsprosenten uten trafikk og rus, som gir de samme distriktene på topp og bunn.",
            "Saksbehandlingstid og driftskostnader er lest av fra figurer i Politidirektoratets PDF-rapporter, fordi tallene ikke finnes som data. Avlesningen er kontrollert (se etterprøvingen).",
            f"Saksbehandlingstiden finnes bare for {ÅR} per distrikt. Kostnad og oppklaring er også vist for året før i CSV-en.",
        ],
        'legitime_forklaringer': [
            "Spredt bosetting gir mange små lensmannskontorer og lange utrykninger, og det koster mer per sak.",
            "Et distrikt som prioriterer de tunge sakene (vold, overgrep, økonomi) får lengre saksbehandlingstid og lavere oppklaring, men kan gjøre det riktige.",
            "Høy oppklaring kan komme av mange saker politiet avdekker selv, som fartskontroller.",
        ],
        'vinkler_for_presse': [
            f"{treg[0]['navn']}: hvorfor tar oppklarte saker lengre tid enn i andre distrikter?" if treg else "Hvem bruker lengst tid?",
            "Hvilke distrikter har både lav kostnad og høy oppklaring, og hva gjør de annerledes?",
            "Henger saksbehandlingstiden sammen med antall etterforskere per sak?",
        ],
        'etterprov': ("Oppklaringsprosent og anmeldelser kan hentes direkte fra SSB-tabellene. Driftskostnader: Politiets ressursanalyse 2025, figur B.2. "
                      "Saksbehandlingstid: Politiets straffesaksbehandling 2025, figur 3.3.3."),
        'skript': SKRIPT, 'hentet': HENTET, 'aar': int(ÅR), 'regel': GRENSE,
    }, rader)
    for x, m, a in liste:
        print(' ', x['navn'], a)


if __name__ == '__main__':
    main()

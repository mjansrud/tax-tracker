"""Hvor har staten vokst? Lønnskostnader per virksomhet 2021–2025, justert for lønnsveksten.

Lønnskostnadene (artskonto 500–516) per virksomhet fra DFØ rådata, delt på SSBs indeks for
gjennomsnittlig årslønn (tabell 09786). Det som er igjen er vekst i «lønnsvolum»: flere årsverk,
høyere stillingsnivå eller mer overtid, ut over den generelle lønnsveksten.

Funn:
  staten-vokser   Vekst i lønnsvolum i statlige virksomheter, og hvilke departementsområder som står for den

Kjør: python3 -I analyse/lonnsvekst.py
"""
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ÅR, dfo_kilder, les, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/lonnsvekst.py'
FORSVARET = '986105174'  # Forsvarets regnskapsadministrasjon, fører lønn for kap. 1720 Forsvaret


def main():
    lønnsindeks = {int(r['aar']): float(r['indeks']) for r in les('ssb-lonn.csv')}
    faktor = lønnsindeks[ÅR[-1]] / lønnsindeks[ÅR[0]]
    lønn = defaultdict(lambda: defaultdict(float))
    navn, dep = {}, {}
    for å in ÅR:
        for r in les(f'dfo-artskonto-{å}.csv'):
            if r['artskonto'][:2] in ('50', '51'):
                lønn[r['orgnr']][å] += float(r['kroner'])
                navn[r['orgnr']] = r['virksomhet']
        for r in les(f'dfo-virksomheter-{å}.csv'):
            dep[r['orgnr']] = r['fagdepartement']
    navn[FORSVARET] = 'Forsvaret (ført under Forsvarets regnskapsadministrasjon)'
    felles = [o for o in lønn if all(lønn[o][å] > 0 for å in ÅR)]
    sum_start = sum(lønn[o][ÅR[0]] for o in felles)
    sum_slutt = sum(lønn[o][ÅR[-1]] for o in felles)
    volum = sum_slutt / (sum_start * faktor) - 1
    økning = sum_slutt - sum_start * faktor  # i 2025-lønnsnivå
    rader = []
    for o in felles:
        a, b = lønn[o][ÅR[0]], lønn[o][ÅR[-1]]
        rad = {'orgnr': o, 'virksomhet': navn[o], 'departement': dep.get(o, '')}
        for å in ÅR:
            rad[f'lonn_{å}_kr'] = round(lønn[o][å])
        rad['volumvekst_pst'] = round((b / (a * faktor) - 1) * 100, 1)
        rad['volumokning_2025_kr'] = round(b - a * faktor)
        rader.append(rad)
    rader.sort(key=lambda r: (-r['volumokning_2025_kr'], r['orgnr']))
    per_dep = defaultdict(float)
    for r in rader:
        per_dep[r['departement']] += r['volumokning_2025_kr']
    dep_sortert = sorted(per_dep.items(), key=lambda kv: -kv[1])
    fd = per_dep.get('Forsvarsdepartementet', 0)
    tabell = [{'Departementsområde': d, 'Økning ut over lønnsvekst (2025-kr)': nok(v), 'Andel av økningen': prosent(v / økning)}
              for d, v in dep_sortert[:6]]
    tabell_v = [{'Virksomhet': r['virksomhet'], 'Lønn 2021': nok(r['lonn_2021_kr']), 'Lønn 2025': nok(r['lonn_2025_kr']),
                 'Vekst ut over lønnsvekst': prosent(r['volumvekst_pst'] / 100)} for r in rader[:8]]
    skriv_funn({
        'id': 'staten-vokser',
        'tema': 'Statens drift',
        'tittel': (f"Lønnskostnadene i staten har vokst {prosent(volum)} mer enn lønnsveksten siden 2021, "
                   f"og {prosent(fd / økning)} av økningen er i forsvarssektoren"),
        'tall': {'verdi': round(volum * 100, 1), 'enhet': '%', 'tekst': f"{prosent(volum)} vekst i lønnsvolum 2021–2025, {nok(økning)} i 2025-kroner"},
        'ingress': (f"De {len(felles)} statlige virksomhetene som fører regnskap direkte mot statsbudsjettet, betalte {nok(sum_slutt)} i lønn i 2025, "
                    f"mot {nok(sum_start)} i 2021. Den gjennomsnittlige årslønnen i Norge steg {prosent(faktor - 1)} i samme periode. "
                    f"Resten, {nok(økning)} eller {prosent(volum)}, er vekst i antall årsverk, stillingsnivå eller overtid. "
                    f"Forsvarsdepartementets område står for {nok(fd)} av dette, {prosent(fd / økning)}. "
                    f"Forsvaret alene økte lønnskostnadene fra {nok(lønn[FORSVARET][ÅR[0]])} til {nok(lønn[FORSVARET][ÅR[-1]])}."),
        'hvorfor_viktig': ("Lønn er den største driftsutgiften i staten. Når veksten er konsentrert, viser det hvor prioriteringene "
                           "faktisk har slått inn, og hvor det er bygget opp varige kostnader som må finansieres i årene framover."),
        'metode': ("Lønnskostnader er summen av artskontoene 500–516 (lønn og overtid for faste og midlertidige) per organisasjonsnummer "
                   "i DFØ sine rådata for bevilgningsregnskapet, alle poster. Arbeidsgiveravgift og pensjon er ikke med. Vi bruker bare "
                   "virksomheter som har lønnskostnader alle fem årene, og deler veksten på SSBs indeks for gjennomsnittlig årslønn "
                   f"for alle lønnstakere (tabell 09786, +{prosent(faktor - 1)} 2021–2025). Departementsområdet er fagdepartementet for "
                   "kapitlet der virksomheten har mest driftsutgifter. Forsvarets lønn føres under organisasjonsnummeret til "
                   "Forsvarets regnskapsadministrasjon (kap. 1720 Forsvaret)."),
        'tabell': tabell, 'tabell_tittel': 'Hvor veksten kom (departementsområde)',
        'tabell_under': tabell_v, 'tabell_under_tittel': 'Virksomhetene med størst økning',
        'serie': {'aar': ÅR, 'lonn_kr': [round(sum(lønn[o][å] for o in felles)) for å in ÅR],
                  'lonnsindeks': [lønnsindeks[å] for å in ÅR]},
        'kilder': dfo_kilder(('raadata',)) + [{'tittel': 'SSB tabell 09786: Årslønn, indeks', 'url': 'https://www.ssb.no/statbank/table/09786', 'lisens': 'CC BY 4.0'}],
        'forbehold': [
            "Lønnsveksten i staten kan avvike fra gjennomsnittet for alle lønnstakere. Er statens lønnsvekst lavere, er volumveksten "
            "større enn vist, og motsatt.",
            "Universiteter, høyskoler og andre nettobudsjetterte virksomheter er ikke med, heller ikke helseforetakene.",
            "Omorganiseringer flytter lønn mellom virksomheter. Virksomheter som ble opprettet eller lagt ned i perioden er ikke med "
            "(for eksempel Departementenes digitaliseringsorganisasjon fra 2025).",
            "Lønnskostnader er ikke det samme som antall ansatte. Høyere stillingsnivå og mer overtid gir også økning.",
        ],
        'legitime_forklaringer': [
            "Stortinget har vedtatt en kraftig opptrapping av forsvaret etter 2022, med flere vernepliktige og ansatte.",
            "Nye oppgaver og regelverk (for eksempel sanksjoner, beredskap og digital sikkerhet) krever flere ansatte.",
            "Innhenting av ansatte som tidligere ble leid inn som konsulenter, gir høyere lønn, men lavere konsulentkjøp.",
        ],
        'vinkler_for_presse': [
            "Hvor mange flere årsverk har Forsvaret fått, og hvor stor del er vernepliktige?",
            "Hvilke sivile virksomheter vokser raskest, og hva er begrunnelsen i tildelingsbrevene?",
            "Se veksten i sammenheng med regjeringens mål om avbyråkratisering og effektivisering.",
        ],
        'etterprov': ("CSV-en har lønn per virksomhet og år. Kontroller i DFØ sin rådatafil ved å filtrere på organisasjonsnummer og "
                      "artskonto 500–516. Lønnsindeksen finnes i data/innsikt/grunnlag/ssb-lonn.csv."),
        'skript': SKRIPT,
    }, rader)


if __name__ == '__main__':
    main()

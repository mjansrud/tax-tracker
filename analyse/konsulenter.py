"""Konsulentkjøp i staten 2021–2025 per virksomhet, i løpende og faste kroner.

Kilde: DFØ rådata etter artskonto (bevilgningsregnskapet). Konsulenttjenester er artskontoene
670 (økonomi, revisjon, juss), 671 (IKT-utvikling), 672 (organisasjon, kommunikasjon) og 673 (andre).
Faste kroner: SSBs konsumprisindeks (tabell 03014), 2025-kroner.

Funn:
  konsulenter-staten   Hva staten samlet kjøper av konsulenter, og hvilke virksomheter som har økt mest

Kjør: python3 -I analyse/konsulenter.py
"""
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ÅR, dfo_kilder, kpi, les, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/konsulenter.py'
KONS = {'670': 'okonomi_juss', '671': 'ikt', '672': 'organisasjon_kommunikasjon', '673': 'andre'}


def ganger(f: float) -> str:
    for grense, ord_ in ((4, 'mer enn firedoblet'), (3, 'mer enn tredoblet'), (2, 'mer enn doblet')):
        if f >= grense:
            return ord_
    return f'økt med {prosent(f - 1)}'


def main():
    k = kpi()
    lonnsindeks = {int(r['aar']): float(r['indeks']) for r in les('ssb-lonn.csv')}
    fast = {å: k[ÅR[-1]] / k[å] for å in ÅR}
    kons = defaultdict(lambda: defaultdict(float))
    typ = defaultdict(lambda: defaultdict(float))
    lonn = defaultdict(lambda: defaultdict(float))
    andre = defaultdict(lambda: defaultdict(float))  # 675–679: kjøp av andre fremmede tjenester
    navn, finnes = {}, defaultdict(set)
    for å in ÅR:
        for r in les(f'dfo-artskonto-{å}.csv'):
            o, a, v = r['orgnr'], r['artskonto'], float(r['kroner'])
            navn[o] = r['virksomhet']
            finnes[å].add(o)
            if a in KONS:
                kons[o][å] += v
                typ[KONS[a]][å] += v
            elif a in ('675', '676', '677', '678', '679'):
                andre[o][å] += v
            elif a[:2] in ('50', '51'):
                lonn[o][å] += v
    alle = set.intersection(*finnes.values())
    tot = {å: sum(kons[o][å] for o in kons) for å in ÅR}
    tot_felles = {å: sum(kons[o][å] for o in sorted(alle) if o in kons) for å in ÅR}
    lonn_felles = {å: sum(lonn[o][å] for o in sorted(alle) if o in lonn) for å in ÅR}
    real = tot_felles[ÅR[-1]] / (tot_felles[ÅR[0]] * fast[ÅR[0]]) - 1
    nom = tot_felles[ÅR[-1]] / tot_felles[ÅR[0]] - 1
    lonn_vekst = lonn_felles[ÅR[-1]] / lonn_felles[ÅR[0]] - 1
    rader = []
    for o in sorted(kons, key=lambda o: (-kons[o][ÅR[-1]], o)):
        rad = {'orgnr': o, 'virksomhet': navn[o], 'med_alle_ar': o in alle}
        for å in ÅR:
            rad[f'konsulent_{å}_kr'] = round(kons[o][å])
        for å in ÅR:
            rad[f'lonn_{å}_kr'] = round(lonn[o][å])
        b, s = kons[o][ÅR[0]] * fast[ÅR[0]], kons[o][ÅR[-1]]
        rad['realvekst_pst'] = round((s / b - 1) * 100, 1) if b > 0 else None
        rad['endring_faste_kr'] = round(s - b)
        rad['konsulent_andel_av_lonn_2025_pst'] = round(s / lonn[o][ÅR[-1]] * 100, 1) if lonn[o][ÅR[-1]] > 0 else None
        rader.append(rad)
    store = [r for r in rader if r['med_alle_ar'] and r[f'konsulent_{ÅR[0]}_kr'] * fast[ÅR[0]] >= 50e6]
    opp = sorted(store, key=lambda r: -r['endring_faste_kr'])[:8]
    ned = sorted(store, key=lambda r: r['endring_faste_kr'])[:5]
    topp = opp[0]
    andre_tot = {å: sum(andre[o][å] for o in sorted(alle) if o in andre) for å in ÅR}  # samme virksomheter som konsulentveksten
    andre_real = andre_tot[ÅR[-1]] / (andre_tot[ÅR[0]] * fast[ÅR[0]]) - 1
    andre_drivere = sorted((o for o in andre if o in alle), key=lambda o: (-(andre[o][ÅR[-1]] - andre[o][ÅR[0]] * fast[ÅR[0]]), o))[:3]
    ikt_andel = typ['ikt'][ÅR[-1]] / tot[ÅR[-1]]
    tab = lambda r: {'Virksomhet': r['virksomhet'], '2021': nok(r['konsulent_2021_kr']), '2025': nok(r['konsulent_2025_kr']),
                     'Endring i faste kroner': prosent(r['realvekst_pst'] / 100), 'Konsulenter i % av lønn, 2025': prosent((r['konsulent_andel_av_lonn_2025_pst'] or 0) / 100)}
    skriv_funn({
        'id': 'konsulenter-staten',
        'tema': 'Konsulenter',
        'tittel': (f"Statens konsulentkjøp har {'falt' if real < 0 else 'økt'} {prosent(abs(real))} i faste kroner siden 2021, mens "
                   f"{topp['virksomhet']} har {ganger(topp['konsulent_2025_kr'] / topp['konsulent_2021_kr'])} sine"),
        'tall': {'verdi': round(tot[ÅR[-1]]), 'enhet': 'kr', 'tekst': f"{nok(tot[ÅR[-1]])} til konsulenter i 2025"},
        'ingress': (f"Statlige virksomheter i bevilgningsregnskapet kjøpte konsulenttjenester for {nok(tot[ÅR[-1]])} i 2025. "
                    f"For de {len(alle)} virksomhetene som er med alle fem årene, økte kjøpene med {prosent(nom)} fra 2021, "
                    f"men prisene steg {prosent(fast[ÅR[0]] - 1)}, så i faste kroner er det en endring på {prosent(real)}. Lønnskostnadene i de samme "
                    f"virksomhetene økte {prosent(lonn_vekst)} i samme periode. Bak gjennomsnittet skjuler det seg store forskjeller: "
                    f"{topp['virksomhet']} kjøpte for {nok(topp['konsulent_2025_kr'])} i 2025 mot {nok(topp['konsulent_2021_kr'])} i 2021. "
                    f"{prosent(ikt_andel)} av alle konsulentkjøp i 2025 var IKT-utvikling. I de samme virksomhetene økte kjøp av andre tjenester, som ikke regnes som "
                    f"konsulenter, {prosent(andre_real)} i faste kroner, til {nok(andre_tot[ÅR[-1]])}."),
        'hvorfor_viktig': ("Konsulentbruk er et av de mest omtalte effektiviseringsspørsmålene i staten. Totalen alene skjuler at "
                           "noen få virksomheter står for mye av veksten."),
        'metode': ("Summen av artskontoene 670–673 per organisasjonsnummer i DFØ sine rådata for bevilgningsregnskapet, desember "
                   "hvert år, alle poster. Lønn er artskontoene 50x–51x. Faste kroner er regnet om med konsumprisindeksen "
                   "(årsgjennomsnitt). Vekst sammenlignes bare for virksomheter som finnes alle fem årene. Topplistene viser "
                   "virksomheter som kjøpte for minst 50 mill. kr (2025-kroner) i 2021."),
        'tabell': [tab(r) for r in opp], 'tabell_tittel': 'Største økning i faste kroner',
        'tabell_under': [tab(r) for r in ned], 'tabell_under_tittel': 'Største nedgang i faste kroner',
        'serie': {'aar': ÅR, 'konsulenter_kr': [round(tot[å]) for å in ÅR],
                  'konsulenter_faste_2025_kr': [round(tot[å] * fast[å]) for å in ÅR],
                  'per_type_kr': {t: [round(typ[t][å]) for å in ÅR] for t in KONS.values()},
                  'andre_fremmede_tjenester_kr': [round(andre_tot[å]) for å in ÅR]},
        'kilder': dfo_kilder(('raadata',)) + [{'tittel': 'SSB tabell 03014: Konsumprisindeks, årsgjennomsnitt',
                                                'url': 'https://www.ssb.no/statbank/table/03014', 'lisens': 'CC BY 4.0'}],
        'forbehold': [
            # Konsulentpriser følger lønningene mer enn konsumprisene. Vis at valget av indeks ikke snur konklusjonen.
            f"Faste kroner er regnet med konsumprisindeksen. Konsulentpriser følger ofte lønnsveksten, som var høyere. Med SSBs "
            f"årslønnsindeks i stedet blir endringen for de {len(alle)} virksomhetene {prosent(tot_felles[ÅR[-1]] / (tot_felles[ÅR[0]] * lonnsindeks[ÅR[-1]] / lonnsindeks[ÅR[0]]) - 1)} "
            f"i stedet for {prosent(real)}, altså samme retning.",
            "Bare virksomheter som fører regnskap direkte mot bevilgningen (bruttobudsjetterte) er med. Universiteter, "
            "høyskoler og andre nettobudsjetterte virksomheter, helseforetak og statlige selskaper er ikke med.",
            "Hvordan kjøp føres (konsulent eller annen fremmed tjeneste, art 675–679) varierer mellom virksomheter. I de samme "
            f"virksomhetene økte kjøp av andre fremmede tjenester fra {nok(andre_tot[ÅR[0]])} i 2021 til {nok(andre_tot[ÅR[-1]])} i 2025 "
            f"({prosent(andre_real)} i faste kroner). Mest økte {', '.join(navn[o] for o in andre_drivere[:-1])} og "
            f"{navn[andre_drivere[-1]]}. Dette er i hovedsak tjenester kjøpt inn til selve driften, ikke rådgivning, men det viser "
            "at fallet i konsulentkjøp ikke betyr at staten kjøper mindre tjenester utenfra.",
            "Omorganiseringer flytter tall mellom virksomheter, for eksempel da Direktoratet for e-helse ble lagt inn i Helsedirektoratet i 2024.",
        ],
        'legitime_forklaringer': [
            "Store investerings- og digitaliseringsprosjekter (for eksempel i forsvarssektoren) krever spesialkompetanse i en periode.",
            "Det kan være billigere å leie inn kompetanse til en avgrenset oppgave enn å ansette.",
            "Økt forsvarsbudsjett etter 2022 gir flere anskaffelser som må planlegges og følges opp.",
        ],
        'vinkler_for_presse': [
            f"{topp['virksomhet']}: hva kjøpes, og er det en plan for å bygge egen kompetanse?",
            "Hvilke virksomheter har klart å redusere konsulentbruken, og hvordan?",
            "Sammenlign med regjeringens mål om redusert konsulentbruk i staten.",
        ],
        'etterprov': ("CSV-en har konsulentkjøp og lønn per virksomhet og år. Åpne DFØ sin rådatafil for desember, filtrer på "
                      "organisasjonsnummer og artskonto 670–673 og summer kolonnen «Regnskap HIÅ»."),
        'skript': SKRIPT,
    }, rader)


if __name__ == '__main__':
    main()

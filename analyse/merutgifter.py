"""Hvor brukte staten mer enn Stortinget bevilget, også etter de fullmaktene som står i regnskapet?

Sammenligner regnskapet per utgiftspost med samlet bevilgning (vedtak gjennom året pluss overført fra året før),
fra DFØ sine desemberrapporter 2021–2025. Overskridelser som kan forklares med fullmakter vi kan se i dataene,
trekkes fra:
  - poster som etter stikkordet «kan nyttes under post …» kan dekke denne posten (det som er ubrukt der)
  - merinntekter på inntektspostene som Stortinget har gitt merinntektsfullmakt mot (stortinget-fullmakter.csv)
  - inntil 5 % av bevilgningen på investeringspostene 30–49 (den faste fullmakten til å overskride mot innsparing året etter)
Overslagsbevilgninger, statsbankene og forvaltningsbedriftene (kap. 2400–2499), Statens pensjonsfond utland,
SDØE og postene 89 og høyere (agio, renter, avdrag) er ikke med.

Funn:
  brukt-mer-enn-bevilget   Utgiftsposter som brukte mer enn bevilget i minst to av årene

Kjør: python3 -I analyse/merutgifter.py
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ÅR, dfo_kilder, les, nok, skriv_funn  # noqa: E402

SKRIPT = 'analyse/merutgifter.py'
MIN_KR = 10e6      # en overskridelse må være minst 10 mill. kr for å telle
MIN_AR = 2         # og skje i minst to av årene
RR_2024 = {'tittel': 'Riksrevisjonen: Revisjon av statsregnskapet for 2024 (Dokument 1 (2025–2026)), kapittel 6.2',
           'url': 'https://www.riksrevisjonen.no/globalassets/rapporter/no-2025-2026/revisjon-av-statsregnskapet-for-2024.pdf'}
STORTINGET = {'tittel': 'Stortinget: budsjettinnstillingene 2021–2025 (Innst. 5–16 S), merinntektsfullmakter',
              'url': 'https://www.stortinget.no/no/Saker-og-publikasjoner/Publikasjoner/Innstillinger/'}
NYTTES = re.compile(r'kan nyttes under (?:kap\. (\d+),? )?post(?:ene)? ([\d ,og]+)')


def utelatt(k: int, p: int, postnavn: str) -> bool:
    return 'overslagsbevilgning' in postnavn.lower() or 2400 <= k < 2500 or k in (2440, 2800) or p >= 89


def ett_år(å: int) -> list[dict]:
    utg = les(f'dfo-utgifter-{å}.csv')
    inntekt = {(int(r['kapittel']), int(r['post'])): int(r['regnskap_1000']) - int(r['bevilgning_1000'])
               for r in les(f'dfo-inntekter-{å}.csv')}
    # Merinntektsfullmakter fra Stortingets budsjettvedtak: utgiftspost -> inntektsposter den kan overskrides mot
    fullmakt = defaultdict(set)
    for r in les('stortinget-fullmakter.csv'):
        if int(r['aar']) == å and r['type'] == 'merinntekt':
            for mp in r['mot_poster'].split():
                fullmakt[(int(r['kapittel']), int(r['post']))].add((int(r['mot_kapittel']), int(mp)))
    merinnt = {k: max(0, v) for k, v in inntekt.items()}  # merinntekt per inntektspost, brukes bare én gang
    rest = {(int(r['kapittel']), int(r['post'])): int(r['samlet_1000']) - int(r['regnskap_1000']) for r in utg}
    kilder = defaultdict(list)  # post B -> postene A som kan nyttes under B
    for r in utg:
        k = int(r['kapittel'])
        for m in NYTTES.finditer(r['postnavn'].lower()):
            kk = int(m.group(1)) if m.group(1) else k
            for pp in re.findall(r'\d+', m.group(2)):
                kilder[(kk, int(pp))].append((k, int(r['post'])))
    ut = []
    for r in sorted(utg, key=lambda r: (int(r['kapittel']), int(r['post']))):
        k, p = int(r['kapittel']), int(r['post'])
        over = int(r['regnskap_1000']) - int(r['samlet_1000'])
        if over <= 0 or utelatt(k, p, r['postnavn']):
            continue
        igjen, andre, inn, fem = over, 0, 0, 0
        for kilde in kilder.get((k, p), []):
            t = min(max(0, rest.get(kilde, 0)), igjen)
            igjen -= t; andre += t; rest[kilde] = rest.get(kilde, 0) - t
        if 30 <= p < 50:
            fem = min(igjen, round(0.05 * int(r['bevilgning_1000'])))
            igjen -= fem
        if (k, p) in fullmakt:
            for ip in sorted(fullmakt[(k, p)]):
                t = min(merinnt.get(ip, 0), igjen)
                igjen -= t; inn += t; merinnt[ip] = merinnt.get(ip, 0) - t
        ut.append({'aar': å, 'kapittel': k, 'post': p, 'kapittelnavn': r['kapittelnavn'], 'postnavn': r['postnavn'],
                   'samlet_bevilgning_kr': int(r['samlet_1000']) * 1000, 'regnskap_kr': int(r['regnskap_1000']) * 1000,
                   'over_kr': over * 1000, 'dekket_av_andre_poster_kr': andre * 1000, 'dekket_av_merinntekt_kr': inn * 1000,
                   'dekket_av_5_prosent_kr': fem * 1000, 'mer_enn_bevilget_kr': igjen * 1000})
    return ut


def main():
    rader = [x for å in ÅR for x in ett_år(å)]
    per_post = defaultdict(dict)
    for x in rader:
        if x['mer_enn_bevilget_kr'] > 0:
            per_post[(x['kapittel'], x['post'])][x['aar']] = x
    treff = []
    for (k, p), år in per_post.items():
        store = [å for å, x in år.items() if x['mer_enn_bevilget_kr'] >= MIN_KR]
        if len(store) >= MIN_AR:
            siste = år[max(år)]
            treff.append({'kapittel': k, 'post': p, 'kapittelnavn': siste['kapittelnavn'], 'postnavn': siste['postnavn'],
                          'ar': sorted(store), 'sum_kr': sum(år[å]['mer_enn_bevilget_kr'] for å in store),
                          'per_ar': {å: år[å]['mer_enn_bevilget_kr'] for å in sorted(store)}})
    treff.sort(key=lambda t: (-t['sum_kr'], t['kapittel'], t['post']))
    for x in rader:
        x['med_i_listen'] = 'ja' if any(t['kapittel'] == x['kapittel'] and t['post'] == x['post'] and x['aar'] in t['ar'] for t in treff) else 'nei'
    per_år = {å: sum(x['mer_enn_bevilget_kr'] for x in rader if x['aar'] == å) for å in ÅR}
    ftrygd = sum(1 for t in treff if 2500 <= t['kapittel'] < 2800)
    sum_t = sum(t['sum_kr'] for t in treff)
    topp = treff[0]
    mill_2024 = f'{round(per_år[2024] / 1e6):,}'.replace(',', ' ')
    skriv_funn({
        'id': 'brukt-mer-enn-bevilget',
        'tema': 'Budsjett mot regnskap',
        'tittel': f"{len(treff)} utgiftsposter brukte mer enn Stortinget bevilget i minst to av årene 2021–2025",
        'tall': {'verdi': len(treff), 'enhet': 'poster', 'tekst': f"{len(treff)} poster over bevilgningen i minst to år, til sammen {nok(sum_t)}"},
        'ingress': (f"Etter bevilgningsreglementet kan staten ikke bruke mer enn Stortinget har bevilget, med mindre Stortinget har gitt en fullmakt. Vi har sammenlignet regnskapet med samlet "
                    f"bevilgning for hver utgiftspost i 2021–2025, og trukket fra overskridelser som kan forklares med fullmakter som "
                    f"står i dataene. {len(treff)} poster brukte likevel minst 10 mill. kr mer enn bevilget i minst to av årene, til "
                    f"sammen {nok(sum_t)}. {ftrygd} av dem er ytelser i folketrygden som mangler stikkordet «overslagsbevilgning». "
                    f"Størst er {topp['postnavn'].lower()} (kap. {topp['kapittel']} post {topp['post']:02d}), med {nok(topp['sum_kr'])} over bevilgningen."),
        'hvorfor_viktig': ("Stortinget bestemmer hvor mye hver post kan bruke. Når en post går over år etter år, uten at bevilgningen "
                           "justeres eller posten får stikkordet «overslagsbevilgning», har Stortinget i praksis mindre kontroll med "
                           "pengene. Riksrevisjonen fant uhjemlede merutgifter for over 960 mill. kr i 2024."),
        'metode': ("Regnskap og samlet bevilgning (vedtak gjennom året pluss overført fra året før) per utgiftspost fra DFØ sine "
                   "desemberrapporter. Fra overskridelsen trekker vi det som kan dekkes av fullmakter vi ser i dataene: ubrukte midler "
                   "på poster som etter stikkordet kan nyttes under posten, merinntekter på inntektspostene Stortinget har gitt "
                   "merinntektsfullmakt mot i budsjettvedtaket (fra budsjettinnstillingene på stortinget.no), og inntil 5 % av bevilgningen på investeringspostene 30–49. Overslagsbevilgninger, "
                   "kap. 2400–2499 (statsbanker og forvaltningsbedrifter), Statens pensjonsfond utland, SDØE og postene 89–99 er ikke med. "
                   f"En post kommer på listen når den brukte minst {nok(MIN_KR)} mer enn bevilget i minst {MIN_AR} av de fem årene. "
                   f"Kontroll: for 2024 gir metoden {mill_2024} mill. kr til sammen, mot Riksrevisjonens «over 960 millioner kroner» "
                   "uhjemlede merutgifter."),
        'tabell': [{'Post': f"{t['kapittel']}.{t['post']:02d} {t['kapittelnavn']}: {t['postnavn']}",
                    'År over bevilgningen': ', '.join(str(å) for å in t['ar']), 'Til sammen': nok(t['sum_kr'])} for t in treff],
        'kilder': dfo_kilder(('utgifter', 'inntekter')) + [STORTINGET, RR_2024],
        'forbehold': [
            "Noen fullmakter står i budsjettvedtakene (romertallsvedtak) og ikke i postnavnet. En post på listen kan derfor ha hatt hjemmel vi ikke ser. Departementets forklaring i statsregnskapet avgjør.",
            "Merinntektsfullmaktene er lest fra budsjettinnstillingene. Fullmakter gitt senere i året (revidert budsjett, nysaldering) er ikke med.",
            "Folketrygdpostene uten stikkordet «overslagsbevilgning» er regelstyrte, så overskridelsen skyldes ofte flere mottakere enn ventet.",
        ],
        'legitime_forklaringer': [
            "Rettighetsbaserte ytelser (hjelpemidler, helsetjenester i utlandet, egenandelstak) må betales selv om bevilgningen er brukt opp.",
            "Aktiviteten kan bli høyere enn ventet sent på året, etter at Stortinget har gjort sitt siste vedtak (nysalderingen).",
            "Departementet kan ha fått samtykke til overskridelse i et eget vedtak.",
        ],
        'vinkler_for_presse': [
            "Hvorfor får ikke postene som går over år etter år, stikkordet «overslagsbevilgning» eller en høyere bevilgning?",
            "Hvilke forklaringer gir departementet i statsregnskapet (Meld. St. 3) for postene på listen?",
            "Riksrevisjonen fant over 960 mill. kr i uhjemlede merutgifter i 2024. Hvilke departementer gjelder det, og hva er gjort?",
        ],
        'etterprov': ("CSV-en har én rad per post og år med overskridelse, og viser hvor mye som er dekket av andre poster, "
                      "merinntekter og 5-prosentregelen. Sjekk regnskap og samlet bevilgning i DFØ sin utgiftsrapport for desember "
                      "(kolonnene «Samlet bevilgning» og «Regnskap HIÅ»), og merinntektene i inntektsrapporten."),
        'skript': SKRIPT,
        'lenker': {'poster': [f"{t['kapittel']}-{t['post']}" for t in treff]},
    }, rader)
    for å in ÅR:
        print(f'  {å}: {nok(per_år[å])} over bevilget etter synlige fullmakter')


if __name__ == '__main__':
    main()

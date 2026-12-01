"""Hvor treffer Stortingets budsjettvedtak dårlig, i samme retning, år etter år?

Sammenligner saldert budsjett (det Stortinget vedtar i desember) med regnskapet (det som faktisk
ble brukt) for 2021–2025, fra DFØ sin bevilgningshistorikk og statsregnskap.

Funn:
  overslag-samme-retning   Regelstyrte ordninger (overslagsbevilgninger) som bommet i samme retning alle fem år
  brukt-mindre-enn-vedtatt Budsjettkapitler som brukte minst 10 % mindre enn vedtatt alle fem år

Kjør: python3 -I analyse/treffsikkerhet.py
"""
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ÅR, dfo_kilder, les, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/treffsikkerhet.py'


def navn(k: str, p: str) -> str:
    p = p.replace(', overslagsbevilgning', '')
    return p if p.lower() == k.lower() else f'{k}: {p}'


def pst(v: float) -> str:
    return prosent(v / 100, 1 if abs(v) < 10 else 0)


def last():
    hist, regn = {}, {}
    for å in ÅR:
        for r in les(f'dfo-historikk-{å}.csv'):
            hist[(å, int(r['kapittel']), int(r['post']))] = r
        for r in les(f'dfo-utgifter-{å}.csv'):
            regn[(å, int(r['kapittel']), int(r['post']))] = r
    return hist, regn


def overslag(hist, regn):
    poster = defaultdict(dict)
    for (å, k, p), h in hist.items():
        if 'overslagsbevilgning' not in h['postnavn'].lower() or (å, k, p) not in regn:
            continue
        s, r = float(h['saldert_1000']) * 1000, float(regn[(å, k, p)]['regnskap_1000']) * 1000
        if s > 0:
            e = (float(h['endringer_1000']) + float(h['lonnsoppgjor_1000'])) * 1000
            poster[(k, p)][å] = (s, r, h['kapittelnavn'], h['postnavn'], e)
    rader = []
    for (k, p), v in poster.items():
        if len(v) < len(ÅR):
            continue
        avvik = [v[å][1] - v[å][0] for å in ÅR]
        over = sum(a > 0 for a in avvik)
        rad = {'kapittel': k, 'post': p, 'kapittelnavn': v[ÅR[-1]][2], 'postnavn': v[ÅR[-1]][3],
               'ar_over_vedtatt': over, 'ar_under_vedtatt': len(ÅR) - over}
        for å in ÅR:
            rad[f'saldert_{å}_kr'] = round(v[å][0])
            rad[f'regnskap_{å}_kr'] = round(v[å][1])
            rad[f'endret_i_lopet_av_{å}_kr'] = round(v[å][4])
        rad['sum_avvik_kr'] = round(sum(avvik))
        rad['sum_endret_i_lopet_av_aret_kr'] = round(sum(v[å][4] for å in ÅR))
        rad['minste_avvik_pst'] = round(min(a / v[å][0] for a, å in zip(avvik, ÅR)) * 100, 1)
        rad['storste_avvik_pst'] = round(max(a / v[å][0] for a, å in zip(avvik, ÅR)) * 100, 1)
        rader.append(rad)
    rader.sort(key=lambda r: (-max(r['ar_over_vedtatt'], r['ar_under_vedtatt']), -abs(r['sum_avvik_kr'])))
    alltid_over = [r for r in rader if r['ar_over_vedtatt'] == len(ÅR)]
    alltid_under = [r for r in rader if r['ar_under_vedtatt'] == len(ÅR)]
    alltid_over.sort(key=lambda r: -r['sum_avvik_kr'])
    alltid_under.sort(key=lambda r: r['sum_avvik_kr'])
    sum_over = sum(r['sum_avvik_kr'] for r in alltid_over)
    sum_under = sum(r['sum_avvik_kr'] for r in alltid_under)
    topp = alltid_over[0]
    justert = sum(1 for r in alltid_over if r['sum_endret_i_lopet_av_aret_kr'] > 0.5 * r['sum_avvik_kr'])
    forventet = len(rader) * 2 / 2 ** len(ÅR)
    tabell = [{'Ordning': navn(r['kapittelnavn'], r['postnavn']),
               'Kap./post': f"{r['kapittel']}.{r['post']:02d}", 'Mer enn vedtatt, 2021–2025': nok(r['sum_avvik_kr']),
               'Avvik per år': f"{pst(r['minste_avvik_pst'])} til {pst(r['storste_avvik_pst'])}"}
              for r in alltid_over[:8]]
    tabell_under = [{'Ordning': navn(r['kapittelnavn'], r['postnavn']),
                     'Kap./post': f"{r['kapittel']}.{r['post']:02d}", 'Mindre enn vedtatt, 2021–2025': nok(-r['sum_avvik_kr']),
                     'Avvik per år': f"{pst(r['minste_avvik_pst'])} til {pst(r['storste_avvik_pst'])}"}
                    for r in alltid_under[:8]]
    skriv_funn({
        'id': 'overslag-samme-retning',
        'tema': 'Budsjett mot regnskap',
        'tittel': f"{len(alltid_over)} regelstyrte ordninger kostet mer enn Stortinget vedtok i desember, hvert eneste år 2021–2025",
        'tall': {'verdi': len(alltid_over), 'enhet': 'ordninger',
                 'tekst': f"{len(alltid_over)} av {len(rader)} ordninger over vedtatt alle fem år, {len(alltid_under)} under alle fem år"},
        'ingress': (f"For regelstyrte ordninger som trygd og stønader vedtar Stortinget et anslag (overslagsbevilgning). "
                    f"Av {len(rader)} slike poster som fantes alle fem årene, endte {len(alltid_over)} over anslaget hvert år og "
                    f"{len(alltid_under)} under hvert år. Hvis bommene var tilfeldige, ville vi ventet rundt {forventet:.0f} i hver gruppe. "
                    f"Størst er {topp['kapittelnavn'].lower()}: {nok(topp['sum_avvik_kr'])} mer enn vedtatt over fem år. "
                    f"Til sammen ble de {len(alltid_over)} ordningene {nok(sum_over)} dyrere enn vedtatt, mens de {len(alltid_under)} som "
                    f"alltid lå under brukte {nok(-sum_under)} mindre. {'For alle' if justert == len(alltid_over) else f'For {justert} av'} de {len(alltid_over)} ordningene la Stortinget "
                    f"til minst halvparten av merbehovet underveis i året, i revidert budsjett eller nysalderingen."),
        'hvorfor_viktig': ("Når et anslag bommer i samme retning år etter år, er det et tegn på at forutsetningene bak det kan "
                           "ha en skjevhet. Det påvirker hvor mye handlingsrom Stortinget tror det har når budsjettet vedtas."),
        'metode': ("Saldert budsjett per post er hentet fra DFØ sin bevilgningshistorikk (linjen «Saldert budsjett»). Regnskapet "
                   "er kolonnen «Regnskap HIÅ» i DFØ sin desemberrapport for samme år. Vi tar med alle utgiftsposter med "
                   "«overslagsbevilgning» i navnet som fantes med positivt saldert beløp i alle årene 2021–2025, og teller hvor mange "
                   "år regnskapet var over og under. Beløp er løpende kroner. «Forventet ved tilfeldighet» er antall poster × 2/32, "
                   "altså sannsynligheten for fem like utfall på rad hvis over og under var like sannsynlig."),
        'tabell': tabell, 'tabell_under': tabell_under,
        'tabell_tittel': 'Over vedtatt alle fem år (største)', 'tabell_under_tittel': 'Under vedtatt alle fem år (største)',
        'kilder': dfo_kilder(('historikk', 'utgifter')),
        'forbehold': [
            "Sammenligningen er mot saldert budsjett fra desember. Stortinget justerer de fleste av disse postene i revidert "
            "budsjett og nysalderingen, og en overslagsbevilgning kan lovlig overskrides. Det er altså ikke snakk om brudd på vedtak.",
            "Beløpene er løpende kroner. Prisvekst og regulering av grunnbeløpet (G) som ble høyere enn antatt, spesielt i 2022 "
            "og 2023, forklarer en del av avviket for ytelser som følger G.",
            "Poster som har skiftet nummer eller navn i perioden er ikke med.",
        ],
        'legitime_forklaringer': [
            "Regelstyrte ordninger skal betale ut til alle som har rett, uansett hva som ble anslått.",
            "Uventede endringer i sysselsetting, sykefravær og priser slår direkte inn.",
            "Regelendringer vedtatt etter budsjettet (for eksempel utvidelser av pleiepenger) gir høyere utgifter enn anslått.",
        ],
        'vinkler_for_presse': [
            f"Hvorfor bommer anslaget for {topp['kapittelnavn'].lower()} i samme retning hvert år? Spør departementet hvilke forutsetninger som ligger bak.",
            "Hva betyr skjevheten for handlingsrommet: blir andre formål saldert ned i revidert budsjett for å dekke dette?",
            "Sammenlign med Finansdepartementets egne avviksforklaringer i Prop. 1 S og statsregnskapet (Meld. St. 3).",
        ],
        'etterprov': ("Last ned CSV-en: én rad per post med saldert og regnskap for hvert år. Kontroller ett tall ved å åpne "
                      "DFØ sin bevilgningshistorikk for året, finne posten (f.eks. 265170) og lese linjen «Saldert budsjett», "
                      "og deretter samme post i utgiftsrapporten for desember."),
        'skript': SKRIPT,
        'lenker': {'kapitler': sorted({r['kapittel'] for r in alltid_over + alltid_under})},
    }, rader)


def brukt_mindre(hist, regn):
    s, r, navn = defaultdict(float), defaultdict(float), {}
    for (å, k, p), h in hist.items():
        if p < 90:
            s[(k, å)] += float(h['saldert_1000']) * 1000
            navn[k] = h['kapittelnavn']
    for (å, k, p), x in regn.items():
        if p < 90:
            r[(k, å)] += float(x['regnskap_1000']) * 1000
            navn.setdefault(k, x['kapittelnavn'])
    kap = {k for (k, å) in s}
    rader = []
    for k in sorted(kap):
        if not all(s[(k, å)] > 0 for å in ÅR):
            continue
        andel = [(r[(k, å)] - s[(k, å)]) / s[(k, å)] for å in ÅR]
        rad = {'kapittel': k, 'kapittelnavn': navn[k]}
        for å in ÅR:
            rad[f'saldert_{å}_kr'] = round(s[(k, å)])
            rad[f'regnskap_{å}_kr'] = round(r[(k, å)])
        rad['sum_avvik_kr'] = round(sum(r[(k, å)] - s[(k, å)] for å in ÅR))
        rad['storste_andel_pst'] = round(max(andel) * 100, 1)
        rad['minste_andel_pst'] = round(min(andel) * 100, 1)
        rad['under_10pst_alle_ar'] = max(andel) < -0.10
        rad['reserve'] = k == 2309
        rader.append(rad)
    store = [x for x in rader if x['saldert_2025_kr'] >= 100e6]
    treff = sorted([x for x in store if x['under_10pst_alle_ar'] and not x['reserve']], key=lambda x: x['sum_avvik_kr'])
    sum_t = -sum(x['sum_avvik_kr'] for x in treff)
    innen5 = sum(1 for x in store if x['storste_andel_pst'] <= 5 and x['minste_andel_pst'] >= -5)
    tabell = [{'Kapittel': f"{x['kapittel']} {x['kapittelnavn']}", 'Vedtatt 2025': nok(x['saldert_2025_kr']),
               'Brukt 2025': nok(x['regnskap_2025_kr']), 'Mindre enn vedtatt, 2021–2025': nok(-x['sum_avvik_kr']),
               'Avvik per år': f"{pst(x['minste_andel_pst'])} til {pst(x['storste_andel_pst'])}"} for x in treff]
    skriv_funn({
        'id': 'brukt-mindre-enn-vedtatt',
        'tema': 'Budsjett mot regnskap',
        'tittel': f"{len(treff)} budsjettkapitler brukte minst 10 % mindre enn Stortinget vedtok, fem år på rad",
        'tall': {'verdi': round(sum_t), 'enhet': 'kr', 'tekst': f"{nok(sum_t)} mindre enn vedtatt i {len(treff)} kapitler, 2021–2025"},
        'ingress': (f"Av {len(store)} kapitler med over 100 mill. kr i budsjettet for 2025 og tall for alle fem årene, traff "
                    f"{innen5} innenfor ±5 % av vedtaket hvert år. {len(treff)} kapitler brukte derimot minst 10 % mindre enn vedtatt "
                    f"hvert eneste år 2021–2025, til sammen {nok(sum_t)}. Størst er {treff[0]['kapittelnavn'].lower()} "
                    f"({nok(-treff[0]['sum_avvik_kr'])})."),
        'hvorfor_viktig': ("Penger som vedtas, men ikke brukes, er bundet opp og kunne vært prioritert til noe annet det året. "
                           "Når det skjer fem år på rad, er det et spørsmål om bevilgningen er riktig dimensjonert."),
        'metode': ("Saldert budsjett og regnskap summeres per kapittel for postene 01–89 (utlån og kapitalposter 90–99 er utelatt). "
                   "Bare kapitler som hadde saldert budsjett alle fem årene, og minst 100 mill. kr i 2025, er med. Kapittel 2309 "
                   "Tilfeldige utgifter er tatt ut fordi det er en reserve som etter formålet sjelden brukes. Vi summerer per "
                   "kapittel og ikke per post, fordi mange poster kan brukes under hverandre («kan nyttes under post …»)."),
        'tabell': tabell,
        'kilder': dfo_kilder(('historikk', 'utgifter')),
        'forbehold': [
            "Ubrukte midler på poster merket «kan overføres» kan tas med til neste år. De er derfor utsatt, ikke nødvendigvis spart.",
            "Sammenligningen er mot saldert budsjett. Stortinget har i flere tilfeller selv redusert bevilgningen i løpet av året.",
            "Midler som etter vedtak kan brukes under et annet kapittel, blir regnskapsført der og vises her som mindreforbruk.",
        ],
        'legitime_forklaringer': [
            "Store anskaffelser (som nye redningshelikoptre) blir forsinket hos leverandøren, og betalingene flyttes.",
            "Rettighetsbaserte ordninger (som fri rettshjelp og naturskadeerstatning) avhenger av hvor mange som søker.",
            "Langsiktige prosjekter (som nukleær opprydding og IT-utvikling i Nav) har usikker framdrift.",
        ],
        'vinkler_for_presse': [
            "Redningshelikoptrene: hvor langt er leveransene, og hva har forsinkelsene kostet?",
            "Fri rettshjelp: brukes mindre enn vedtatt hvert år, samtidig som inntektsgrensene er omdiskutert. Hvorfor?",
            "Hvorfor justeres ikke bevilgningen ned når mindreforbruket gjentar seg?",
        ],
        'etterprov': ("Last ned CSV-en med saldert og regnskap per kapittel og år. Velg et kapittel og sjekk postene i DFØ sin "
                      "bevilgningshistorikk (linjen «Saldert budsjett») og utgiftsrapporten for desember (kolonnen «Regnskap HIÅ»)."),
        'skript': SKRIPT,
        'lenker': {'kapitler': [x['kapittel'] for x in treff]},
    }, rader)


if __name__ == '__main__':
    h, r = last()
    overslag(h, r)
    brukt_mindre(h, r)

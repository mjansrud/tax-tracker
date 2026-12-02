"""Én tidsserie per avvikstype, så man ser om det går opp eller ned fra år til år.

Leser de samme grunnlagsfilene som analysene og skriver data/innsikt/tidsserier.json. Hver serie har
år og verdi, enhet, hvilken analyse den hører til, og en forklaring av hva tallet er.

Kjør: python3 -I analyse/tidsserier.py   (kjøres også av bygg.py)
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ÅR, UT, datagrunnlag_dato, les  # noqa: E402
import konkurranse  # noqa: E402


def funn_csv(fid: str) -> list[dict]:
    with open(UT / f'{fid}.csv', encoding='utf8') as f:
        return list(csv.DictReader(f, delimiter=';'))


def json_funn(fid: str) -> dict:
    return json.loads((UT / f'{fid}.json').read_text())


def main():
    serier = []

    # Riksrevisjonen: årsregnskap med forbehold eller uten uttalelse, per regnskapsår
    mod = Counter(int(r['regnskapsaar']) for r in les('riksrevisjonen-modifiserte-beretninger.csv'))
    rev = {int(r['regnskapsaar']): int(r['reviderte_arsregnskap']) for r in les('riksrevisjonen-reviderte-regnskap.csv')}
    år = sorted(rev)
    serier.append({'type': 'revisjon', 'analyse': 'riksrevisjonen-forbehold', 'enhet': 'antall',
                   'tittel': 'Årsregnskap Riksrevisjonen ikke kunne godkjenne fullt ut',
                   'forklaring': 'Antall statlige årsregnskap med forbehold eller uten uttalelse fra Riksrevisjonen, per regnskapsår.',
                   'punkter': [{'ar': å, 'verdi': mod.get(å, 0), 'av': rev[å]} for å in år]})

    # Konsulenter: statens samlede kjøp i faste 2025-kroner
    s = json_funn('konsulenter-staten')['serie']
    serier.append({'type': 'konsulenter', 'analyse': 'konsulenter-staten', 'enhet': 'kr',
                   'tittel': 'Statens konsulentkjøp, i 2025-kroner',
                   'forklaring': 'Alle statlige virksomheter i bevilgningsregnskapet, artskonto 670–673, justert med konsumprisindeksen.',
                   'punkter': [{'ar': å, 'verdi': v} for å, v in zip(s['aar'], s['konsulenter_faste_2025_kr'])]})

    # Lønnskostnader: sum, regnet om til 2025-lønnsnivå (volum)
    s = json_funn('staten-vokser')['serie']
    li = dict(zip(s['aar'], s['lonnsindeks']))
    serier.append({'type': 'lonnsvekst', 'analyse': 'staten-vokser', 'enhet': 'kr',
                   'tittel': 'Statens lønnskostnader, i 2025-lønnsnivå',
                   'forklaring': 'Virksomheter med lønnskostnader alle fem årene, artskonto 500–516, justert med SSBs årslønnsindeks. Økningen er altså mer enn vanlig lønnsvekst.',
                   'punkter': [{'ar': å, 'verdi': round(v * li[s['aar'][-1]] / li[å])} for å, v in zip(s['aar'], s['lonn_kr'])]})

    # Konkurranse: andel delkontrakter med ett tilbud, og direkte kjøp (VEAT), per år
    lots, kunngj = konkurranse.last()
    per = defaultdict(lambda: [0, 0])
    for r, t in lots:
        per[r['aar']][0] += 1
        per[r['aar']][1] += t == 1
    serier.append({'type': 'konkurranse', 'analyse': 'ett-tilbud', 'enhet': '%',
                   'tittel': 'Andel kontrakter med bare ett tilbud',
                   'forklaring': 'Delkontrakter over EØS-terskelen kunngjort i TED, med norsk oppdragsgiver. TED har tall for antall tilbud fra 2024.',
                   'punkter': [{'ar': å, 'verdi': round(e / n * 100, 1), 'av': n} for å, (n, e) in sorted(per.items())]})
    veat = Counter(r['aar'] for r in kunngj if r['type'] == 'veat' and r['prosedyre'] == 'neg-wo-call')
    serier.append({'type': 'direkte', 'analyse': 'uten-konkurranse', 'enhet': 'antall',
                   'tittel': 'Varslede kjøp uten konkurranse',
                   'forklaring': 'Intensjonskunngjøringer (VEAT) om direkte tildeling i TED, norske oppdragsgivere.',
                   'punkter': [{'ar': å, 'verdi': veat[å]} for å in sorted(veat)]})

    # Over budsjett: overslagsbevilgninger, sum regnskap over saldert budsjett
    over = defaultdict(int)
    for å in ÅR:
        sald = {(int(r['kapittel']), int(r['post'])): int(r['saldert_1000']) for r in les(f'dfo-historikk-{å}.csv')}
        for r in les(f'dfo-utgifter-{å}.csv'):
            if 'overslagsbevilgning' in r['postnavn'].lower():
                k = (int(r['kapittel']), int(r['post']))
                if k in sald:
                    over[å] += (int(r['regnskap_1000']) - sald[k]) * 1000
    serier.append({'type': 'budsjett', 'analyse': 'overslag-samme-retning', 'enhet': 'kr',
                   'tittel': 'Regelstyrte ordninger: brukt mer (+) eller mindre (−) enn vedtatt i desember',
                   'forklaring': 'Alle overslagsbevilgninger, regnskap minus saldert budsjett, summert per år. Ikke justert for prisstigning.',
                   'punkter': [{'ar': å, 'verdi': over[å]} for å in ÅR]})

    # Mer enn bevilget: sum etter fullmaktene
    mb = defaultdict(int)
    for r in funn_csv('brukt-mer-enn-bevilget'):
        mb[int(r['aar'])] += int(r['mer_enn_bevilget_kr'])
    serier.append({'type': 'bevilget', 'analyse': 'brukt-mer-enn-bevilget', 'enhet': 'kr',
                   'tittel': 'Brukt mer enn bevilget, alle poster',
                   'forklaring': 'Summen for alle utgiftsposter som gikk over samlet bevilgning etter fullmaktene vi ser, ikke bare postene på listen.',
                   'punkter': [{'ar': å, 'verdi': mb[å]} for å in ÅR]})

    # Under budsjett: ubrukte midler overført til neste år
    ov = {}
    for å in ÅR[1:]:
        ov[å - 1] = sum(int(r['overfort_1000']) for r in les(f'dfo-utgifter-{å}.csv')) * 1000
    ov[ÅR[-1]] = sum(int(r['overfort_kr']) for r in funn_csv('ubrukt-overfort'))
    serier.append({'type': 'ubrukt', 'analyse': 'ubrukt-overfort', 'enhet': 'kr',
                   'tittel': 'Ubrukte bevilgninger overført til året etter',
                   'forklaring': 'Summen av «overført fra i fjor» i DFØs utgiftsrapport for året etter. Ikke justert for prisstigning.',
                   'punkter': [{'ar': å, 'verdi': ov[å]} for å in sorted(ov)]})

    ut = {'generert': datagrunnlag_dato(), 'skript': 'analyse/tidsserier.py', 'serier': serier}
    (UT / 'tidsserier.json').write_text(json.dumps(ut, ensure_ascii=False, indent=1) + '\n')
    for s in serier:
        print(s['type'], [(p['ar'], p['verdi']) for p in s['punkter']])


if __name__ == '__main__':
    main()

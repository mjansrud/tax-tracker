"""Barnehagene i kommunene: hva en plass i kommunal barnehage koster, mot hvor mange voksne barna har rundt seg.

Kostnad: korrigerte brutto driftsutgifter til barnehager per barn i kommunal barnehage (KOSTRA, SSB tabell 12379),
sammenlignet med midten av de andre kommunene i samme KOSTRA-gruppe, slik som i analyse/kommuner.py.

Bemanning: barn per årsverk i grunnbemanningen i kommunale barnehager per 15. desember (Udirs barnehagestatistikk, BASIL).
Barn under tre år teller som to, så tallet kan sammenlignes med bemanningsnormen (høyst seks barn per voksen). Lønn er
det meste av kostnaden i en barnehage, så flere voksne per barn er den vanligste grunnen til høy kostnad. Andelen årsverk
med barnehagelærerutdanning står ved siden av, men er ikke med i regelen, fordi pedagognormen setter et gulv for den.

En kommune er et avvik når en plass koster minst 20 % mer enn midten av like kommuner både i nest siste og siste
regnskapsår, og barna likevel ikke har flere voksne rundt seg (like mange eller flere barn per årsverk enn midten av like
kommuner det siste året). Motsatt: minst 20 % billigere begge årene, og minst 15 % flere barn per årsverk.

Leser grunnlag/ssb-kostra-barnehage.csv, udir-barnehage.csv, ssb-kostragrupper.csv og kommunetjenester-kilder.json
(se analyse/hent_kommunetjenester.py). Skriver data/innsikt/barnehage.json og .csv.

Kjør: python3 -I analyse/barnehage.py
"""
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import GRUNNLAG, les, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/barnehage.py'
GRENSE = 0.20        # kostnad per barn, over eller under midten
FAERRE_VOKSNE = 0.15  # for billige kommuner: minst 15 % flere barn per årsverk
OSLO_MOT = 'EKG12'
BASIL_URL = 'https://statistikkportalen.udir.no/bhg/'


def kr(v: float) -> str:
    return f'{round(v / 1000) * 1000:,.0f}'.replace(',', ' ') + ' kr'


def main():
    meta = json.loads((GRUNNLAG / 'kommunetjenester-kilder.json').read_text())
    grp = {r['kommunenr']: r for r in les('ssb-kostragrupper.csv')}
    kost, navn = {}, {}
    for r in les('ssb-kostra-barnehage.csv'):
        navn[r['kommunenr']] = r['kommune']
        if r['kr_per_barn']:
            kost[(int(r['aar']), r['kommunenr'])] = float(r['kr_per_barn'])
    bem, utd = {}, {}
    for r in les('udir-barnehage.csv'):
        if r['barn_per_arsverk']:
            bem[(int(r['aar']), r['kommunenr'])] = float(r['barn_per_arsverk'])
        if r['andel_barnehagelaerer']:
            utd[(int(r['aar']), r['kommunenr'])] = float(r['andel_barnehagelaerer'])
    a1 = max(å for å, _ in kost)
    a0 = a1 - 1

    def median(d: dict, å: int, nr: str):
        g = grp[nr]['gruppe']
        mot = OSLO_MOT if g == 'EKG13' else g
        xs = [d[(å, x)] for x in grp if grp[x]['gruppe'] == mot and x != nr and (å, x) in d]
        return (statistics.median(xs), len(xs)) if len(xs) >= 4 else (None, len(xs))

    rader, avvik = [], []
    for nr in sorted(grp, key=lambda n: navn.get(n, '')):
        if (a1, nr) not in kost or (a0, nr) not in kost:
            continue
        m1, n1 = median(kost, a1, nr)
        m0, _ = median(kost, a0, nr)
        if not m1 or not m0:
            continue
        r1, r0 = kost[(a1, nr)] / m1 - 1, kost[(a0, nr)] / m0 - 1
        b, bm = bem.get((a1, nr)), median(bem, a1, nr)[0]
        u, um = utd.get((a1, nr)), median(utd, a1, nr)[0]
        a = ''
        if b is not None and bm is not None:
            if r0 >= GRENSE and r1 >= GRENSE and b >= bm:
                a = 'dyrere uten flere voksne'
            elif r0 <= -GRENSE and r1 <= -GRENSE and b >= bm * (1 + FAERRE_VOKSNE):
                a = 'billigere med færre voksne'
        rad = {
            'kommunenr': nr, 'kommune': navn[nr], 'kostragruppe': grp[nr]['gruppe'],
            'sammenlignet_med': OSLO_MOT if grp[nr]['gruppe'] == 'EKG13' else grp[nr]['gruppe'], 'antall_i_sammenligningen': n1,
            f'kr_per_barn_{a1}': round(kost[(a1, nr)]), f'median_like_kommuner_{a1}': round(m1), f'forskjell_{a1}_pst': round(r1 * 100, 1),
            f'kr_per_barn_{a0}': round(kost[(a0, nr)]), f'median_like_kommuner_{a0}': round(m0), f'forskjell_{a0}_pst': round(r0 * 100, 1),
            f'barn_per_arsverk_{a1}': b, 'barn_per_arsverk_median_like_kommuner': None if bm is None else round(bm, 2),
            f'andel_barnehagelaerer_{a1}_pst': u, 'andel_barnehagelaerer_median_like_kommuner': None if um is None else round(um, 2),
            'avvik': a,
        }
        rader.append(rad)
        if a:
            avvik.append(rad)
    alle_dyre = [r for r in rader if r[f'forskjell_{a0}_pst'] >= GRENSE * 100 and r[f'forskjell_{a1}_pst'] >= GRENSE * 100
                 and r[f'barn_per_arsverk_{a1}'] is not None and r['barn_per_arsverk_median_like_kommuner'] is not None]
    flere_voksne = [r for r in alle_dyre if r[f'barn_per_arsverk_{a1}'] < r['barn_per_arsverk_median_like_kommuner']]
    dyre = sorted((r for r in avvik if r['avvik'] == 'dyrere uten flere voksne'), key=lambda r: -r[f'forskjell_{a1}_pst'])
    billige = [r for r in avvik if r['avvik'] == 'billigere med færre voksne']
    tot_med = statistics.median(r[f'kr_per_barn_{a1}'] for r in rader)
    t = lambda x: '–' if x is None else f'{x:.1f}'.replace('.', ',')
    tab = lambda r: {'Kommune': r['kommune'], f'Kr per barn, {a1}': kr(r[f'kr_per_barn_{a1}']), 'Like kommuner': kr(r[f'median_like_kommuner_{a1}']),
                     'Forskjell': prosent(r[f'forskjell_{a1}_pst'] / 100),
                     'Barn per årsverk (like)': f"{t(r[f'barn_per_arsverk_{a1}'])} ({t(r['barn_per_arsverk_median_like_kommuner'])})"}
    topp = dyre[0] if dyre else None
    skriv_funn({
        'id': 'barnehage',
        'tema': 'Kommuner',
        'tittel': (f"I {len(flere_voksne)} av {len(alle_dyre)} kommuner der en plass i kommunal barnehage koster minst {round(GRENSE * 100)} % mer enn i like kommuner, "
                   f"har barna flere voksne rundt seg. I {len(dyre)} har de ikke det"),
        'tall': {'verdi': len(avvik), 'enhet': 'kommuner', 'tekst': f"{len(avvik)} kommuner skiller seg ut på kostnad og bemanning i barnehagen"},
        'ingress': (f"En plass i kommunal barnehage kostet {kr(tot_med)} i midten av kommunene i {a1}. Vi har sammenlignet hver kommune med like kommuner i "
                    f"samme KOSTRA-gruppe, og sett kostnaden opp mot hvor mange barn det er per voksen. {len(alle_dyre)} kommuner betalte minst "
                    f"{round(GRENSE * 100)} % mer per barn både i {a0} og {a1}. I {len(flere_voksne)} av dem hadde barna flere voksne rundt seg enn i like kommuner, "
                    f"så pengene ser ut til å gå til bemanning."
                    + (f" {topp['kommune']} betalte {prosent(topp[f'forskjell_{a1}_pst'] / 100)} mer enn like kommuner uten flere voksne per barn." if topp else '')),
        'hvorfor_viktig': ("Barnehagen er en av de største utgiftene i kommunene. Lønn er det meste av kostnaden, så en dyr barnehage uten flere "
                           "voksne per barn er et naturlig sted å spørre hva pengene går til."),
        'metode': (f"Korrigerte brutto driftsutgifter til barnehager (funksjon 201, 211 og 221) per barn i kommunal barnehage fra KOSTRA (SSB tabell 12379), "
                   f"{a0} og {a1}. Hver kommune sammenlignes med midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). "
                   f"Bemanning er barn per årsverk i grunnbemanningen i kommunale barnehager per 15. desember {a1}, fra Udirs barnehagestatistikk. Barn under "
                   f"tre år teller som to. Avvik: plassen koster minst {round(GRENSE * 100)} % mer enn i like kommuner begge årene, og det er like mange eller "
                   f"flere barn per årsverk enn i midten av like kommuner. Eller: minst {round(GRENSE * 100)} % billigere begge årene, og minst "
                   f"{round(FAERRE_VOKSNE * 100)} % flere barn per årsverk."),
        'tabell': [tab(r) for r in dyre], 'tabell_tittel': 'Dyrere per barn, uten flere voksne',
        'tabell_under': [tab(r) for r in billige], 'tabell_under_tittel': 'Billigere per barn, med færre voksne',
        'kilder': [
            {'tittel': 'SSB tabell 12379: Utgifter til barnehager, nøkkeltall (KOSTRA)', 'url': 'https://www.ssb.no/statbank/table/12379',
             'hentet': meta['12379'], 'lisens': 'NLOD'},
            {'tittel': 'Udir: Barnehagestatistikk (BASIL), barn per årsverk i grunnbemanningen og årsverk etter utdanning, kommunale barnehager',
             'url': BASIL_URL, 'hentet': meta['udir_hentet'], 'lisens': 'NLOD'},
            {'tittel': 'SSB KLASS 112: KOSTRA-kommunegruppering', 'url': 'https://www.ssb.no/klass/klassifikasjoner/112', 'lisens': 'NLOD'},
        ],
        'forbehold': [
            "Kostnaden gjelder bare kommunale barnehager. I mange kommuner går de fleste barna i private barnehager, som ikke er med her.",
            "Små kommuner med få barn og én eller to barnehager får høy kostnad per barn av faste utgifter som styrer, lokaler og åpningstid.",
            "Kostnaden omfatter også styrket tilbud til barn med særskilte behov og lokaler og skyss. Mange barn med ekstra hjelp gir høyere "
            "kostnad uten at grunnbemanningen blir bedre.",
            "Bemanningen er målt én dag i året (15. desember), mens kostnaden gjelder hele året.",
            "Andelen barnehagelærere står i CSV-en, men er ikke med i regelen. Pedagognormen setter et gulv, og de fleste kommuner ligger nær det.",
        ],
        'legitime_forklaringer': [
            "Mange barn med ekstra hjelp (styrket tilbud) gir høyere kostnad per barn.",
            "Nye barnehagebygg gir høye husleie- og avskrivningskostnader i noen år.",
            "Høy ansiennitet blant de ansatte gir høyere lønn uten flere voksne.",
        ],
        'vinkler_for_presse': [
            (f"{topp['kommune']}: hva gjør plassene dyre når barna ikke har flere voksne rundt seg?" if topp else "Hva gjør plassene dyre?"),
            "Hvor mye av kostnaden går til lokaler, og hvor mye til styrket tilbud?",
            "Hvordan holder kommunene med lav kostnad og god bemanning det nede?",
        ],
        'etterprov': ("SSB tabell 12379: «Korrigerte brutto driftsutgifter til barnehager samlet (f201, f211, f221) per barn i kommunal barnehage». "
                      "Bemanning: Udirs statistikkportal, barnehage, «Barn per årsverk i grunnbemanningen», eierform kommunal."),
        'skript': SKRIPT, 'aar': a1, 'kostra_oppdatert': meta['12379'], 'hentet': meta['udir_hentet'],
        'regel': {'grense': GRENSE, 'faerre_voksne': FAERRE_VOKSNE},
    }, rader)
    for r in avvik:
        print(' ', r['kommune'], r['avvik'], r[f'forskjell_{a1}_pst'], r[f'barn_per_arsverk_{a1}'], r['barn_per_arsverk_median_like_kommuner'])
    print('  alle dyre', len(alle_dyre), 'med flere voksne', len(flere_voksne))


if __name__ == '__main__':
    main()

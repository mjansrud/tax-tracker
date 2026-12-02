"""Grunnskolen i kommunene: hva skolen koster per elev, mot hva elevene lærer ut over det de har med seg hjemmefra.

Kostnad: netto driftsutgifter til grunnskolesektoren per innbygger 6–15 år (KOSTRA, SSB tabell 12255), sammenlignet med
midten av de andre kommunene i samme KOSTRA-gruppe, slik som i analyse/kommuner.py.

Resultat: Udirs skolebidragsindikator for ungdomstrinnet. Udir regner ut hvilke karakterpoeng elevene i kommunen ville
fått ut fra foreldrenes utdanning, inntekt og andre bakgrunnsforhold, og trekker det fra karakterpoengene de faktisk fikk.
Et positivt skolebidrag betyr at skolene løfter elevene mer enn forventet. Udir oppgir en nedre og øvre grense (95 %
konfidensintervall). Vi regner bare et skolebidrag som klart under (over) null når hele intervallet er under (over) null.

En kommune er et avvik når den bruker minst 10 % mer enn midten av like kommuner både i nest siste og siste regnskapsår,
og skolebidraget er klart under null i begge de to siste periodene. Motsatt: minst 10 % mindre og klart over null begge
gangene. Grensene ble satt før vi så hvilke kommuner som kom med.

Leser grunnlag/ssb-kostra-grunnskole.csv, udir-skolebidrag.csv, ssb-kostragrupper.csv og kommunetjenester-kilder.json
(se analyse/hent_kommunetjenester.py). Skriver data/innsikt/grunnskole.json og .csv.

Kjør: python3 -I analyse/skoler.py
"""
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import GRUNNLAG, les, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/skoler.py'
GRENSE = 0.10
OSLO_MOT = 'EKG12'
UDIR_URL = 'https://www.udir.no/tall-og-forskning/statistikk/statistikk-grunnskole/skolebidrag-ungdomstrinnet/'


def kr(v: float) -> str:
    return f'{round(v / 1000) * 1000:,.0f}'.replace(',', ' ') + ' kr'


def main():
    meta = json.loads((GRUNNLAG / 'kommunetjenester-kilder.json').read_text())
    grp = {r['kommunenr']: r for r in les('ssb-kostragrupper.csv')}
    kost, poeng, navn = {}, {}, {}
    for r in les('ssb-kostra-grunnskole.csv'):
        navn[r['kommunenr']] = r['kommune']
        if r['kr_per_innbygger_6_15']:
            kost[(int(r['aar']), r['kommunenr'])] = float(r['kr_per_innbygger_6_15'])
        if r['grunnskolepoeng']:
            poeng[(int(r['aar']), r['kommunenr'])] = float(r['grunnskolepoeng'])
    a1 = max(å for å, _ in kost)
    a0 = a1 - 1
    sb = {}
    for r in les('udir-skolebidrag.csv'):
        sb.setdefault(r['kommunenr'], {})[r['periode']] = r
    perioder = sorted({p for x in sb.values() for p in x})
    p0, p1 = perioder[-2], perioder[-1]

    def median(å: int, nr: str):
        g = grp[nr]['gruppe']
        mot = OSLO_MOT if g == 'EKG13' else g
        xs = [kost[(å, x)] for x in grp if grp[x]['gruppe'] == mot and x != nr and (å, x) in kost]
        return (statistics.median(xs), len(xs)) if len(xs) >= 4 else (None, len(xs))

    rader, avvik = [], []
    for nr in sorted(grp, key=lambda n: navn.get(n, '')):
        if (a1, nr) not in kost or (a0, nr) not in kost:
            continue
        m1, n1 = median(a1, nr)
        m0, _ = median(a0, nr)
        if m1 is None or m0 is None:
            continue
        r1, r0 = kost[(a1, nr)] / m1 - 1, kost[(a0, nr)] / m0 - 1
        s = sb.get(nr, {})
        b1, b0 = s.get(p1), s.get(p0)
        klart = lambda b, tegn: b is not None and (float(b['ovre_grense']) < 0 if tegn < 0 else float(b['nedre_grense']) > 0)
        a = ''
        if r0 >= GRENSE and r1 >= GRENSE and klart(b0, -1) and klart(b1, -1):
            a = 'dyrere og svakere'
        elif r0 <= -GRENSE and r1 <= -GRENSE and klart(b0, 1) and klart(b1, 1):
            a = 'billigere og sterkere'
        f = lambda b, k: float(b[k]) if b else None
        rad = {
            'kommunenr': nr, 'kommune': navn[nr], 'kostragruppe': grp[nr]['gruppe'],
            'sammenlignet_med': OSLO_MOT if grp[nr]['gruppe'] == 'EKG13' else grp[nr]['gruppe'], 'antall_i_sammenligningen': n1,
            f'kr_per_innbygger_6_15_{a1}': round(kost[(a1, nr)]), f'median_like_kommuner_{a1}': round(m1), f'forskjell_{a1}_pst': round(r1 * 100, 1),
            f'kr_per_innbygger_6_15_{a0}': round(kost[(a0, nr)]), f'median_like_kommuner_{a0}': round(m0), f'forskjell_{a0}_pst': round(r0 * 100, 1),
            f'skolebidrag_{p1}': f(b1, 'skolebidrag'), f'skolebidrag_{p1}_nedre': f(b1, 'nedre_grense'), f'skolebidrag_{p1}_ovre': f(b1, 'ovre_grense'),
            f'elever_{p1}': int(b1['antall_elever']) if b1 else None, f'faktiske_poeng_{p1}': f(b1, 'faktiske_poeng'), f'forventede_poeng_{p1}': f(b1, 'forventede_poeng'),
            f'skolebidrag_{p0}': f(b0, 'skolebidrag'), f'skolebidrag_{p0}_nedre': f(b0, 'nedre_grense'), f'skolebidrag_{p0}_ovre': f(b0, 'ovre_grense'),
            f'grunnskolepoeng_kostra_{a1}': poeng.get((a1, nr)),
            'avvik': a,
        }
        rader.append(rad)
        if a:
            avvik.append(rad)
    med_sb = [r for r in rader if r[f'skolebidrag_{p1}'] is not None]
    r_kor = statistics.correlation([r[f'forskjell_{a1}_pst'] for r in med_sb], [r[f'skolebidrag_{p1}'] for r in med_sb])
    dyre = [r for r in med_sb if r[f'forskjell_{a1}_pst'] >= GRENSE * 100]
    dyre_pos = [r for r in dyre if r[f'skolebidrag_{p1}_nedre'] > 0]
    dyre_neg = [r for r in dyre if r[f'skolebidrag_{p1}_ovre'] < 0]
    billige = [r for r in med_sb if r[f'forskjell_{a1}_pst'] <= -GRENSE * 100]
    billige_pos = [r for r in billige if r[f'skolebidrag_{p1}_nedre'] > 0]
    svak = [r for r in avvik if r['avvik'] == 'dyrere og svakere']
    svak.sort(key=lambda r: -r[f'forskjell_{a1}_pst'])
    tab = lambda r: {'Kommune': r['kommune'], f'Kr per innbygger 6–15 år, {a1}': kr(r[f'kr_per_innbygger_6_15_{a1}']),
                     'Like kommuner': kr(r[f'median_like_kommuner_{a1}']), 'Forskjell': prosent(r[f'forskjell_{a1}_pst'] / 100),
                     f'Skolebidrag {p1}': f"{r[f'skolebidrag_{p1}']:+.1f}".replace('.', ',').replace('-', '−')}
    topp = svak[0] if svak else None
    kor = f'{r_kor:.2f}'.replace('.', ',').replace('-', '−')
    skriv_funn({
        'id': 'grunnskole',
        'tema': 'Kommuner',
        'tittel': (f"Kommuner som bruker mer på skolen, løfter ikke elevene mer. I {len(svak)} kommuner som bruker minst {round(GRENSE * 100)} % mer enn like kommuner, "
                   f"får elevene lavere karakterer enn bakgrunnen tilsier, to perioder på rad"),
        'tall': {'verdi': len(avvik), 'enhet': 'kommuner', 'tekst': f"{len(avvik)} kommuner skiller seg ut på kostnad og skolebidrag"},
        'ingress': (f"Vi har sammenlignet hva {len(med_sb)} kommuner bruker på grunnskolen per innbygger 6–15 år med Udirs skolebidrag for ungdomstrinnet, "
                    f"som viser om elevene får bedre eller dårligere karakterer enn foreldrenes utdanning og andre bakgrunnsforhold tilsier. "
                    f"Det er nesten ingen sammenheng mellom de to (korrelasjon {kor}, der 0 er ingen sammenheng). Av de {len(dyre)} kommunene som brukte minst {round(GRENSE * 100)} % mer enn like kommuner i {a1}, "
                    f"hadde {len(dyre_pos)} et skolebidrag klart over null og {len(dyre_neg)} klart under null. "
                    + (f"{topp['kommune']} brukte {prosent(topp[f'forskjell_{a1}_pst'] / 100)} mer enn like kommuner, og elevene fikk "
                       f"{abs(topp[f'skolebidrag_{p1}']):.1f} karakterpoeng mindre enn forventet.".replace('.', ',', 1) if topp else '')),
        'hvorfor_viktig': ("Grunnskolen er kommunenes største tjenesteområde etter helse og omsorg. Skolebidraget er det beste offentlige målet på "
                           "hva skolen tilfører, fordi det tar hensyn til elevenes bakgrunn."),
        'metode': (f"Netto driftsutgifter til grunnskolesektoren (funksjon 202, 215, 222 og 223) per innbygger 6–15 år fra KOSTRA, {a0} og {a1}. "
                   f"Hver kommune sammenlignes med midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). "
                   f"Skolebidraget for ungdomstrinnet er fra Udir, offentlige skoler, periodene {p0} og {p1}. Udir regner ut forventede "
                   f"karakterpoeng ut fra foreldrenes utdanning og inntekt, innvandringsbakgrunn og om eleven bor med begge foreldrene, og "
                   f"skolebidraget er faktiske minus forventede poeng. Et skolebidrag er klart under (over) null når Udirs øvre (nedre) grense er under "
                   f"(over) null. Avvik: minst {round(GRENSE * 100)} % mer enn like kommuner begge årene og skolebidrag klart under null begge "
                   f"periodene, eller minst {round(GRENSE * 100)} % mindre og klart over null."),
        'tabell': [tab(r) for r in svak], 'tabell_tittel': 'Dyrere enn like kommuner, og lavere skolebidrag enn forventet',
        'tabell_under': [tab(r) for r in avvik if r['avvik'] == 'billigere og sterkere'], 'tabell_under_tittel': 'Billigere enn like kommuner, og høyere skolebidrag',
        'kilder': [
            {'tittel': f'SSB tabell 12255: Utvalgte nøkkeltall for grunnskole (KOSTRA)', 'url': 'https://www.ssb.no/statbank/table/12255',
             'hentet': meta['12255'], 'lisens': 'NLOD'},
            {'tittel': 'Udir: Skolebidrag ungdomstrinnet, per kommune, offentlige skoler', 'url': UDIR_URL, 'hentet': meta['udir_hentet'], 'lisens': 'NLOD'},
            {'tittel': 'SSB KLASS 112: KOSTRA-kommunegruppering', 'url': 'https://www.ssb.no/klass/klassifikasjoner/112', 'lisens': 'NLOD'},
        ],
        'forbehold': [
            "Kostnaden gjelder hele grunnskolen (1.–10. trinn), skoleskyss og skolelokaler, mens skolebidraget bare gjelder ungdomstrinnet.",
            "Kostnaden er per innbygger 6–15 år, ikke per elev. Kommuner med mange elever i private skoler får lavere kostnad per innbygger, "
            "men skolebidraget her gjelder bare offentlige skoler.",
            "Små kommuner har få elever, så skolebidraget svinger mye fra år til år. Derfor må det være klart under (over) null i to perioder på rad. "
            "Udir publiserer ikke tall for kommuner med færre enn 20 elever.",
            "Spredt bosetting gir mange små skoler, og det koster mer per elev uten at driften er dårligere. KOSTRA-gruppen tar hensyn til størrelse "
            "og økonomi, ikke til avstander.",
            "Skolebidraget måler karakterer. Det sier ikke noe om trivsel, læringsmiljø eller hvor godt skolen tar vare på elever med store behov.",
        ],
        'legitime_forklaringer': [
            "Mange elever med spesialundervisning eller forsterket norskopplæring gir høyere kostnad. Andelene står i KOSTRA (tabell 12255).",
            "Små skoler med få elever per lærer er dyrere, og kan være et bevisst valg for å ha skole nær der folk bor.",
            "Et lavt skolebidrag ett år kan komme av et lite og spesielt kull.",
        ],
        'vinkler_for_presse': [
            (f"{topp['kommune']}: hva går pengene til, og hvorfor gir det ikke bedre resultater?" if topp else "Hva gjør de dyre kommunene med pengene?"),
            "Hva gjør kommunene som bruker lite og likevel løfter elevene mer enn forventet?",
            "Sammenlign skolebidraget på barnetrinnet (nasjonale prøver) med ungdomstrinnet i samme kommune.",
        ],
        'etterprov': (f"Kostnad: SSB tabell 12255, «Netto driftsutgifter til grunnskolesektor per innbygger 6-15 år». Skolebidrag: Udirs statistikkportal, "
                      f"rapporten «Skolebidrag ungdomstrinnet», enhetsnivå kommune, eierform offentlig, periodene {p0} og {p1}."),
        'skript': SKRIPT, 'aar': a1, 'perioder': [p0, p1], 'kostra_oppdatert': meta['12255'], 'hentet': meta['udir_hentet'],
        'regel': {'grense': GRENSE},
    }, rader)
    for r in avvik:
        print(' ', r['kommune'], r['avvik'], r[f'forskjell_{a1}_pst'], r[f'skolebidrag_{p1}'])
    print(f'  korrelasjon {r_kor:.2f}, dyre {len(dyre)} (+{len(dyre_pos)} −{len(dyre_neg)}), billige {len(billige)} (+{len(billige_pos)})')


if __name__ == '__main__':
    main()

"""Sykehjemmene i kommunene: hva en plass koster, mot hvor mye lege og fysioterapeut beboerne får.

Kostnad: korrigerte brutto driftsutgifter per kommunal institusjonsplass (KOSTRA, SSB tabell 12293), sammenlignet med
midten av de andre kommunene i samme KOSTRA-gruppe, slik som i analyse/kommuner.py.

Kvalitet: legetimer og fysioterapitimer per uke per beboer i sykehjem, og andelen langtidsbeboere som er vurdert av lege
det siste året (SSB tabell 12293), og andelen brukertilpassede enerom med eget bad (SSB tabell 12209). Lege- og
fysioterapitimer per beboer er også Helsedirektoratets nasjonale kvalitetsindikatorer for sykehjem, og bygger på de samme
KOSTRA-tallene.

En kommune er et avvik når en plass koster minst 25 % mer enn midten av like kommuner både i nest siste og siste
regnskapsår, og beboerne likevel får like mange eller færre lege- og fysioterapitimer enn i midten av like kommuner det
siste året. Altså: det er dyrere, uten at det synes i de to målene vi har på helsehjelpen beboerne får. Motsatt: minst
25 % billigere begge årene, og minst 30 % færre timer både med lege og fysioterapeut. Grensene ble satt før vi så hvilke
kommuner som kom med.

Leser grunnlag/ssb-kostra-sykehjem.csv, ssb-kostragrupper.csv og kommunetjenester-kilder.json
(se analyse/hent_kommunetjenester.py). Skriver data/innsikt/sykehjem.json og .csv.

Kjør: python3 -I analyse/sykehjem.py
"""
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import GRUNNLAG, les, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/sykehjem.py'
GRENSE = 0.25       # kostnad per plass, over eller under midten
LAV_KVALITET = 0.30  # for billige kommuner: minst 30 % færre lege- og fysioterapitimer
OSLO_MOT = 'EKG12'
MAAL = ['kr_per_plass', 'legetimer_per_beboer_uke', 'fysioterapitimer_per_beboer_uke', 'andel_vurdert_av_lege', 'andel_enerom_med_bad']


def kr(v: float) -> str:
    return f'{round(v / 1000) * 1000:,.0f}'.replace(',', ' ') + ' kr'


def main():
    meta = json.loads((GRUNNLAG / 'kommunetjenester-kilder.json').read_text())
    grp = {r['kommunenr']: r for r in les('ssb-kostragrupper.csv')}
    v, navn = {}, {}
    for r in les('ssb-kostra-sykehjem.csv'):
        navn[r['kommunenr']] = r['kommune']
        for m in MAAL:
            if r[m] != '':
                v[(int(r['aar']), r['kommunenr'], m)] = float(r[m])
    a1 = max(k[0] for k in v)
    a0 = a1 - 1

    def median(å: int, nr: str, m: str):
        g = grp[nr]['gruppe']
        mot = OSLO_MOT if g == 'EKG13' else g
        xs = [v[(å, x, m)] for x in grp if grp[x]['gruppe'] == mot and x != nr and (å, x, m) in v]
        return (statistics.median(xs), len(xs)) if len(xs) >= 4 else (None, len(xs))

    rader, avvik = [], []
    for nr in sorted(grp, key=lambda n: navn.get(n, '')):
        if (a1, nr, 'kr_per_plass') not in v or (a0, nr, 'kr_per_plass') not in v:
            continue
        m1, n1 = median(a1, nr, 'kr_per_plass')
        m0, _ = median(a0, nr, 'kr_per_plass')
        if not m1 or not m0:
            continue
        r1, r0 = v[(a1, nr, 'kr_per_plass')] / m1 - 1, v[(a0, nr, 'kr_per_plass')] / m0 - 1
        q = {m: (v.get((a1, nr, m)), median(a1, nr, m)[0]) for m in MAAL[1:]}
        lege, fysio = q['legetimer_per_beboer_uke'], q['fysioterapitimer_per_beboer_uke']
        har = all(x is not None for x in (*lege, *fysio))
        a = ''
        if har and r0 >= GRENSE and r1 >= GRENSE and lege[0] <= lege[1] and fysio[0] <= fysio[1]:
            a = 'dyrere uten mer helsehjelp'
        elif har and r0 <= -GRENSE and r1 <= -GRENSE and lege[1] and fysio[1] and \
                lege[0] <= lege[1] * (1 - LAV_KVALITET) and fysio[0] <= fysio[1] * (1 - LAV_KVALITET):
            a = 'billigere og mindre helsehjelp'
        rad = {
            'kommunenr': nr, 'kommune': navn[nr], 'kostragruppe': grp[nr]['gruppe'],
            'sammenlignet_med': OSLO_MOT if grp[nr]['gruppe'] == 'EKG13' else grp[nr]['gruppe'], 'antall_i_sammenligningen': n1,
            f'kr_per_plass_{a1}': round(v[(a1, nr, 'kr_per_plass')]), f'median_like_kommuner_{a1}': round(m1), f'forskjell_{a1}_pst': round(r1 * 100, 1),
            f'kr_per_plass_{a0}': round(v[(a0, nr, 'kr_per_plass')]), f'median_like_kommuner_{a0}': round(m0), f'forskjell_{a0}_pst': round(r0 * 100, 1),
        }
        for m, (x, med) in q.items():
            rad[f'{m}_{a1}'] = x
            rad[f'{m}_median_like_kommuner'] = None if med is None else round(med, 2)
        rad['avvik'] = a
        rader.append(rad)
        if a:
            avvik.append(rad)
    dyre = sorted((r for r in avvik if r['avvik'] == 'dyrere uten mer helsehjelp'), key=lambda r: -r[f'forskjell_{a1}_pst'])
    billige = [r for r in avvik if r['avvik'] == 'billigere og mindre helsehjelp']
    alle_dyre = [r for r in rader if r[f'forskjell_{a0}_pst'] >= GRENSE * 100 and r[f'forskjell_{a1}_pst'] >= GRENSE * 100]
    tot_med = statistics.median(r[f'kr_per_plass_{a1}'] for r in rader)
    t = lambda x: '–' if x is None else f'{x:.2f}'.replace('.', ',')
    tab = lambda r: {'Kommune': r['kommune'], f'Kr per plass, {a1}': kr(r[f'kr_per_plass_{a1}']), 'Like kommuner': kr(r[f'median_like_kommuner_{a1}']),
                     'Forskjell': prosent(r[f'forskjell_{a1}_pst'] / 100),
                     'Legetimer per beboer/uke (like)': f"{t(r[f'legetimer_per_beboer_uke_{a1}'])} ({t(r['legetimer_per_beboer_uke_median_like_kommuner'])})",
                     'Fysioterapitimer (like)': f"{t(r[f'fysioterapitimer_per_beboer_uke_{a1}'])} ({t(r['fysioterapitimer_per_beboer_uke_median_like_kommuner'])})"}
    topp = dyre[0] if dyre else None
    skriv_funn({
        'id': 'sykehjem',
        'tema': 'Kommuner',
        'tittel': (f"{len(alle_dyre)} kommuner betaler minst {round(GRENSE * 100)} % mer per sykehjemsplass enn like kommuner. "
                   f"I {len(dyre)} av dem får beboerne likevel ikke mer tid med lege eller fysioterapeut"),
        'tall': {'verdi': len(avvik), 'enhet': 'kommuner', 'tekst': f"{len(avvik)} kommuner skiller seg ut på kostnad og helsehjelp i sykehjem"},
        'ingress': (f"En sykehjemsplass kostet {kr(tot_med)} i midten av kommunene i {a1}. Vi har sammenlignet hver kommune med like kommuner i samme "
                    f"KOSTRA-gruppe, og sett kostnaden opp mot hvor mange timer med lege og fysioterapeut beboerne får hver uke. "
                    f"{len(alle_dyre)} kommuner betalte minst {round(GRENSE * 100)} % mer per plass både i {a0} og {a1}. I {len(dyre)} av dem fikk beboerne "
                    f"like mye eller mindre tid med både lege og fysioterapeut som i like kommuner."
                    + (f" {topp['kommune']} betalte {kr(topp[f'kr_per_plass_{a1}'])} per plass, {prosent(topp[f'forskjell_{a1}_pst'] / 100)} mer enn like kommuner." if topp else '')),
        'hvorfor_viktig': ("Sykehjem er en av de største utgiftene i kommunene, og behovet vokser når befolkningen blir eldre. Hvis en dyr plass ikke "
                           "gir mer helsehjelp, er det verdt å spørre hva pengene går til."),
        'metode': (f"Korrigerte brutto driftsutgifter per kommunal institusjonsplass fra KOSTRA (SSB tabell 12293), {a0} og {a1}. Hver kommune sammenlignes med "
                   f"midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). Kvalitetsmålene er legetimer og fysioterapitimer per "
                   f"uke per beboer i sykehjem, andelen langtidsbeboere vurdert av lege siste år (tabell 12293) og andelen brukertilpassede enerom med eget bad "
                   f"(tabell 12209), alle for {a1}. Avvik: plassen koster minst {round(GRENSE * 100)} % mer enn i like kommuner begge årene, og både lege- og "
                   f"fysioterapitimene per beboer er på eller under midten av like kommuner. Eller: minst {round(GRENSE * 100)} % billigere begge årene, og "
                   f"minst {round(LAV_KVALITET * 100)} % færre timer med både lege og fysioterapeut."),
        'tabell': [tab(r) for r in dyre], 'tabell_tittel': 'Dyrere per plass, uten mer tid med lege og fysioterapeut',
        'tabell_under': [tab(r) for r in billige], 'tabell_under_tittel': 'Billigere per plass, og mye mindre tid med lege og fysioterapeut',
        'kilder': [
            {'tittel': 'SSB tabell 12293: Omsorgstjenester, supplerende nøkkeltall (KOSTRA)', 'url': 'https://www.ssb.no/statbank/table/12293',
             'hentet': meta['12293'], 'lisens': 'NLOD'},
            {'tittel': 'SSB tabell 12209: Utvalgte nøkkeltall for helse og omsorg (KOSTRA)', 'url': 'https://www.ssb.no/statbank/table/12209',
             'hentet': meta['12209'], 'lisens': 'NLOD'},
            {'tittel': 'Helsedirektoratet: Nasjonale kvalitetsindikatorer, legetimer og fysioterapitimer i sykehjem',
             'url': 'https://www.helsedirektoratet.no/statistikk/kvalitetsindikatorer', 'lisens': 'NLOD'},
            {'tittel': 'SSB KLASS 112: KOSTRA-kommunegruppering', 'url': 'https://www.ssb.no/klass/klassifikasjoner/112', 'lisens': 'NLOD'},
        ],
        'forbehold': [
            "Små kommuner har få plasser, og da gir faste kostnader (nattevakt, ledelse, lokaler) høy kostnad per plass. KOSTRA-gruppen tar hensyn "
            "til størrelse og økonomi, men ikke til hvor mange plasser kommunen har.",
            "Kostnaden gjelder alle kommunale institusjonsplasser, også korttids-, rehabiliterings- og avlastningsplasser, som krever mer bemanning enn "
            "langtidsplasser. En kommune med mange slike plasser får høyere kostnad per plass.",
            "Lege- og fysioterapitimer er de eneste målene på helsehjelp per beboer som finnes for alle kommuner. De sier ikke noe om pleie, mat, "
            "aktiviteter eller hvordan beboerne har det. Helsedirektoratet bruker de samme tallene i sine kvalitetsindikatorer.",
            "Noen små kommuner har rapportert 0 timer med fysioterapeut. Det kan bety at timene ikke er registrert, ikke at beboerne ikke får fysioterapi.",
            "Andelen enerom med eget bad er nesten 100 % i de fleste kommuner, så den skiller lite. Den står i CSV-en, men er ikke med i regelen.",
            "Private plasser som kommunen kjøper, er ikke med i kostnaden per kommunal plass.",
        ],
        'legitime_forklaringer': [
            "Mange korttids- og rehabiliteringsplasser gir høyere kostnad, men kan spare sykehusplasser og gjøre at folk kan bo hjemme lenger.",
            "Små sykehjem i spredtbygde kommuner gir høy kostnad per plass, men lar de eldre bo nær familien.",
            "Høyt lønnsnivå eller vansker med å rekruttere kan gi dyre vikarer uten at beboerne får mer tid med lege.",
        ],
        'vinkler_for_presse': [
            (f"{topp['kommune']}: hva gjør plassene så dyre, og hva får beboerne for pengene?" if topp else "Hva gjør plassene dyre?"),
            "Hvor mange av plassene er korttids- og rehabiliteringsplasser, og hvor mye vikarer brukes?",
            "Hvordan har kommuner med lav kostnad og mye legetid organisert seg?",
        ],
        'etterprov': ("SSB tabell 12293: «Korrigerte brutto driftsutgifter, institusjon, pr. kommunal plass», «Legetimer per uke per beboer i sykehjem» og "
                      "«Fysioterapitimer pr. uke pr. beboer i sykehjem». Like kommuner er de i samme KOSTRA-gruppe (kolonnen kostragruppe)."),
        'skript': SKRIPT, 'aar': a1, 'kostra_oppdatert': meta['12293'], 'hentet': meta['12293'],
        'regel': {'grense': GRENSE, 'lav_kvalitet': LAV_KVALITET},
    }, rader)
    for r in avvik:
        print(' ', r['kommune'], r['avvik'], r[f'forskjell_{a1}_pst'], r[f'legetimer_per_beboer_uke_{a1}'], r[f'fysioterapitimer_per_beboer_uke_{a1}'])
    print('  alle dyre', len(alle_dyre))


if __name__ == '__main__':
    main()

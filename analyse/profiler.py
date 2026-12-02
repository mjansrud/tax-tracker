"""Virksomheter som går igjen i flere av analysene.

Leser CSV-ene fra de andre funnene (kjøres derfor sist) og markerer virksomheter som når en fast
terskel i minst to av disse indikatorene:
  - konsulentkjøp økt minst 50 % i faste kroner 2021–2025 (fra minst 50 mill. kr)
  - minst 30 % av delkontraktene fikk bare ett tilbud (minst 25 delkontrakter)
  - lønnskostnader økt minst 20 % ut over lønnsveksten (fra minst 200 mill. kr)
  - minst 10 intensjonskunngjøringer om direkte tildeling 2024–2025

Funn:
  flere-signaler

Kjør: python3 -I analyse/profiler.py  (etter de andre analysene)
"""
import csv
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import UT, dfo_kilder, kpi, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/profiler.py'


def les_funn(navn: str) -> list[dict]:
    with open(UT / f'{navn}.csv', encoding='utf8') as f:
        return list(csv.DictReader(f, delimiter=';'))


def main():
    k = kpi()
    fast = k[2025] / k[2021]
    sig, navn, detalj = defaultdict(list), {}, defaultdict(dict)
    for r in les_funn('konsulenter-staten'):
        if r['med_alle_ar'] == 'True' and r['realvekst_pst'] and float(r['konsulent_2021_kr']) * fast >= 50e6 and float(r['realvekst_pst']) >= 50:
            sig[r['orgnr']].append('Konsulentkjøp')
            navn[r['orgnr']] = r['virksomhet']
            detalj[r['orgnr']]['konsulent'] = f"{nok(float(r['konsulent_2021_kr']))} til {nok(float(r['konsulent_2025_kr']))}"
    for r in les_funn('ett-tilbud'):
        if r['orgnr'] and int(r['delkontrakter']) >= 25 and float(r['andel_ett_tilbud_pst']) >= 30:
            sig[r['orgnr']].append('Ett tilbud')
            navn.setdefault(r['orgnr'], r['oppdragsgiver'])
            detalj[r['orgnr']]['ett'] = f"{r['med_ett_tilbud']} av {r['delkontrakter']}"
    for r in les_funn('staten-vokser'):
        if float(r['lonn_2021_kr']) >= 200e6 and float(r['volumvekst_pst']) >= 20:
            sig[r['orgnr']].append('Lønnsvekst')
            navn.setdefault(r['orgnr'], r['virksomhet'])
            detalj[r['orgnr']]['lonn'] = prosent(float(r['volumvekst_pst']) / 100)
    veat = Counter(r['orgnr'] for r in les_funn('uten-konkurranse') if r['type'] == 'veat' and r['orgnr'])
    navn_veat = {r['orgnr']: r['oppdragsgiver'] for r in les_funn('uten-konkurranse')}
    for o, n in veat.items():
        if n >= 10:
            sig[o].append('Direkte tildeling')
            navn.setdefault(o, navn_veat[o])
            detalj[o]['veat'] = str(n)
    rader = [{'orgnr': o, 'virksomhet': navn[o], 'antall_signaler': len(s), 'signaler': ', '.join(s),
              'konsulentkjop_2021_2025': detalj[o].get('konsulent', ''), 'ett_tilbud': detalj[o].get('ett', ''),
              'lonnsvekst_utover_lonnsvekst': detalj[o].get('lonn', ''), 'direkte_tildelinger': detalj[o].get('veat', '')}
             for o, s in sig.items()]
    rader.sort(key=lambda r: (-r['antall_signaler'], r['virksomhet']))
    flere = [r for r in rader if r['antall_signaler'] >= 2]
    t = flere[0]
    skriv_funn({
        'id': 'flere-signaler',
        'tema': 'Samlet bilde',
        'tittel': (f"{t['virksomhet']} når terskelen i alle fire indikatorene: konsulentvekst, ett tilbud, lønnsvekst og direkte kjøp"
                   if t['antall_signaler'] == 4 else f"{t['virksomhet']} når terskelen i {t['antall_signaler']} av fire indikatorer"),
        'tall': {'verdi': t['antall_signaler'], 'enhet': 'signaler', 'tekst': f"{len(flere)} virksomheter med minst to signaler"},
        'ingress': (f"Hver analyse for seg viser en liste. Når vi legger dem oppå hverandre, skiller {t['virksomhet']} seg ut: "
                    f"konsulentkjøpene gikk fra {t['konsulentkjop_2021_2025']}, {t['ett_tilbud']} delkontrakter fikk bare ett tilbud, "
                    f"lønnskostnadene økte {t['lonnsvekst_utover_lonnsvekst']} ut over lønnsveksten, og virksomheten varslet "
                    f"{t['direkte_tildelinger']} direkte tildelinger. I alt {len(flere)} virksomheter når terskelen i minst to av de fire analysene."
                    + (" Uavhengig av dette fikk Forsvarsmateriell revisjonsberetning med forbehold fra Riksrevisjonen for 2025, fordi "
                       "Riksrevisjonen ikke kunne konkludere på at leverandørgjeld (1,4 mrd. kr) og annen kortsiktig gjeld (1,3 mrd. kr) "
                       "var uten feil." if t['orgnr'] == '916075855' else '')),
        'hvorfor_viktig': ("Ett signal kan ha mange forklaringer. Når flere peker på samme virksomhet, er det et naturlig sted for "
                           "Stortinget, Riksrevisjonen og pressen å stille spørsmål om styring og kapasitet."),
        'metode': ("Virksomheter markeres når de når en fast terskel i minst to av fire indikatorer: konsulentkjøp økt minst 50 % i faste "
                   "kroner 2021–2025 (fra minst 50 mill. kr), minst 30 % av delkontraktene med ett tilbud (minst 25 delkontrakter), "
                   "lønnskostnader økt minst 20 % ut over lønnsveksten (fra minst 200 mill. kr) og minst 10 intensjonskunngjøringer "
                   "om direkte tildeling. Koblingen er på organisasjonsnummer. Tersklene er satt før vi så resultatet og er like for alle."),
        'tabell': [{'Virksomhet': r['virksomhet'], 'Signaler': r['signaler'], 'Konsulentkjøp 2021 til 2025': r['konsulentkjop_2021_2025'] or '–',
                    'Ett tilbud': r['ett_tilbud'] or '–', 'Lønn ut over lønnsvekst': r['lonnsvekst_utover_lonnsvekst'] or '–',
                    'Direkte tildelinger': r['direkte_tildelinger'] or '–'} for r in flere],
        'tabell_tittel': 'Virksomheter med minst to signaler',
        'kilder': dfo_kilder(('raadata',)) + [
            {'tittel': 'TED (Tenders Electronic Daily), Search API v3', 'url': 'https://docs.ted.europa.eu/api/latest/search.html'},
            {'tittel': 'SSB tabell 03014 og 09786 (konsumpris- og lønnsindeks)', 'url': 'https://www.ssb.no/statbank/table/09786'},
            {'tittel': 'Riksrevisjonen: Årlig rapport til Stortinget om regnskapsrevisjon 2025 (Dokument 1, 2026–2027)',
             'url': 'https://www.riksrevisjonen.no/rapporter-mappe/no-2026-2027/arlig-rapport-til-stortinget-om-regnskapsrevisjon-2025/'}],
        'forbehold': [
            "Indikatorene måler ulike ting og er ikke en samlet vurdering av hvor godt virksomheten drives.",
            "Mange forsvarsanskaffelser er unntatt EØS-reglene og kunngjøres ikke i TED, så konkurranseindikatorene dekker bare en del av innkjøpene.",
            "Helseforetak, universiteter og andre som ikke fører regnskap direkte mot bevilgningen, er bare med i konkurranseindikatorene.",
        ],
        'legitime_forklaringer': [
            "Stortinget har vedtatt en rask opptrapping av forsvaret. Forsvarsmateriell skal anskaffe langt mer enn før, i et marked med få leverandører.",
            "Spesialisert utstyr og forsvarsmateriell har ofte bare én eller noen få mulige leverandører i verden.",
            "Midlertidig innleie av kompetanse kan være nødvendig mens egen organisasjon bygges opp.",
        ],
        'vinkler_for_presse': [
            "Hva er planen for å bygge egen kapasitet i Forsvarsmateriell, og hvor mye av konsulentbruken er knyttet til opptrappingen?",
            "Hvilke konkurranser fikk bare ett tilbud, og hvorfor? Filtrer grunnlaget på oppdragsgiverens organisasjonsnummer.",
            "Sammenlign med Riksrevisjonens tidligere undersøkelser av materiellinvesteringer i forsvarssektoren.",
        ],
        'etterprov': ("CSV-en har én rad per virksomhet med minst ett signal og tallene bak. Hvert tall kan følges tilbake til CSV-en "
                      "for funnet det kommer fra (konsulenter-staten, ett-tilbud, staten-vokser og uten-konkurranse)."),
        'skript': SKRIPT,
    }, rader)


if __name__ == '__main__':
    main()

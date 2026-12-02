"""Kommuner som bruker tydelig mer eller mindre enn like kommuner på et tjenesteområde (KOSTRA).

Sammenligner hver kommune med de andre kommunene i samme KOSTRA-gruppe. SSB setter sammen gruppene etter
folkemengde, bundne kostnader og frie disponible inntekter per innbygger, så kommunene i en gruppe har omtrent
like store og like rike budsjetter å bruke.

Tallet er netto driftsutgifter (kommunekonsern) for 14 tjenesteområder som i hovedsak betales med frie inntekter,
altså skatt og rammetilskudd fra staten (SSB tabell 12362). For områder der behovet følger én aldersgruppe, deles
utgiften på innbyggerne i den aldersgruppen, slik SSB gjør i KOSTRA-nøkkeltallene: grunnskole per innbygger 6–15 år,
barnehage per innbygger 1–5 år, barnevern per innbygger 0–22 år og sosialtjenesten per innbygger 20–66 år.
De andre områdene er per innbygger.

Et område regnes som et avvik når kommunen ligger minst 30 % over (eller under) midten (medianen) av de andre
kommunene i gruppen, er høyere (lavere) enn minst ni av ti av dem, og forskjellen er minst 1 000 kr per innbygger.
Alt dette må gjelde både i siste og nest siste regnskapsår, så en engangssak ett år ikke gir et avvik.

Leser data/seed/kostra.json, grunnlag/ssb-kostragrupper.csv og grunnlag/ssb-folkemengde.csv.
Skriver data/innsikt/kommuner-kostra.json og .csv (én rad per kommune og tjenesteområde).

Kjør: python3 -I analyse/kommuner.py   (kjøres også av bygg.py)
"""
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import ROT, les, prosent, skriv_funn  # noqa: E402

GRENSE = 0.3           # minst 30 % fra midten av gruppen
ANDEL = 0.9            # høyere (lavere) enn minst 90 % av de andre i gruppen
MIN_KR = 1000          # og minst 1 000 kr per innbygger i forskjell
# Målgruppe per tjenesteområde (SSBs KOSTRA-nøkkeltall). Mangler et område her, er det per innbygger.
MAAL = {'FGK8b': ('6-15', 'innbygger 6–15 år'), 'FGK7': ('1-5', 'innbygger 1–5 år'),
        'FGK13': ('0-22', 'innbygger 0–22 år'), 'FGK12': ('20-66', 'innbygger 20–66 år')}
NAVN = {'FGK8b': 'Grunnskole', 'FGK7': 'Barnehage', 'FGK13': 'Barnevern', 'FGK12': 'Sosialsektoren samlet'}
OSLO_MOT = 'EKG12'     # Oslo er alene i gruppe 13 og sammenlignes med de største kommunene


def slug(t: str) -> str:
    import re
    import unicodedata
    t = t.lower().replace('æ', 'ae').replace('ø', 'o').replace('å', 'a')
    t = ''.join(c for c in unicodedata.normalize('NFKD', t) if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def beregn(aar: int, omr: list[dict], grp: dict, ut: dict, bef: dict):
    """Verdi per målgruppe og plassering i gruppen for hver kommune og hvert område, for ett år."""
    verdi: dict[str, list[float | None]] = {}
    for (å, nr), r in ut.items():
        if å != aar or nr not in grp or (å + 1, nr) not in bef:
            continue
        b = bef[(å + 1, nr)]
        alle = int(b['alle'])
        rad = []
        for o in omr:
            v = r[o['id']]
            if v == '':
                rad.append(None)
            elif o['id'] in MAAL:
                m = int(b[MAAL[o['id']][0]])
                rad.append(float(v) * alle / m if m else None)
            else:
                rad.append(float(v))
        verdi[nr] = rad
    medlem: dict[str, list[str]] = {}
    for nr in verdi:
        medlem.setdefault(grp[nr]['gruppe'], []).append(nr)
    res = {}
    for nr in verdi:
        g = grp[nr]['gruppe']
        mot = OSLO_MOT if g == 'EKG13' else g
        andre = [x for x in medlem[mot] if x != nr]
        b = bef[(aar + 1, nr)]
        for i, o in enumerate(omr):
            v = verdi[nr][i]
            xs = [verdi[x][i] for x in andre if verdi[x][i] is not None]
            if v is None or len(xs) < 4:
                continue
            med = statistics.median(xs)
            # Forskjellen regnet om til kroner per innbygger, så små områder ikke gir avvik på små beløp
            faktor = int(b[MAAL[o['id']][0]]) / int(b['alle']) if o['id'] in MAAL else 1
            diff = (v - med) * faktor
            over = sum(x < v for x in xs) / len(xs)   # andel av de andre som ligger lavere
            under = sum(x > v for x in xs) / len(xs)
            retning = ''
            if med > 0 and v >= med * (1 + GRENSE) and over >= ANDEL and diff >= MIN_KR:
                retning = 'høyere'
            # Negative netto utgifter (salgsinntekter, refusjoner) er en føringssak, ikke lave utgifter
            elif med > 0 and v > 0 and v <= med * (1 - GRENSE) and under >= ANDEL and -diff >= MIN_KR:
                retning = 'lavere'
            res[(nr, i)] = {'v': v, 'med': med, 'n': len(xs), 'plass': 1 + sum(x > v for x in xs), 'over': over,
                            'diff': diff, 'retning': retning, 'mot': mot}
    return res


def main():
    K = json.loads((ROT / 'data/seed/kostra.json').read_text())
    aar = K['aar']
    omr = K['omrader']
    for o in omr:
        assert o['id'] not in NAVN or o['navn'] == NAVN[o['id']], f"{o['id']} er {o['navn']}, ikke {NAVN[o['id']]}"
    grp = {r['kommunenr']: r for r in les('ssb-kostragrupper.csv')}
    ut = {(int(r['aar']), r['kommunenr']): r for r in les('ssb-kostra-12362.csv')}
    bef = {(int(r['aar']), r['kommunenr']): r for r in les('ssb-folkemengde.csv')}
    nå, før = beregn(aar, omr, grp, ut, bef), beregn(aar - 1, omr, grp, ut, bef)

    rader, kommuner, avvik_n = [], {}, 0
    for nr in sorted({nr for nr, _ in nå}):
        g = grp[nr]['gruppe']
        k_rad, k_avvik = [], 0
        for i, o in enumerate(omr):
            x, y = nå.get((nr, i)), før.get((nr, i))
            if not x:
                k_rad.append(None)
                continue
            # Avvik bare når kommunen lå like langt ut i samme retning året før også: ett år kan være en engangssak
            retning = x['retning'] if y and x['retning'] and y['retning'] == x['retning'] else ''
            k_avvik += bool(retning)
            k_rad.append([round(x['v']), round(x['med']), x['plass'], retning[:1], round(y['v']) if y else None, round(y['med']) if y else None])
            rader.append({
                'aar': aar, 'kommunenr': nr, 'kommune': K['kommuner'][nr]['navn'], 'kostragruppe': g,
                'sammenlignet_med': x['mot'], 'antall_i_sammenligningen': x['n'],
                'tjenesteomrade': o['navn'], 'enhet': f"kr per {MAAL[o['id']][1] if o['id'] in MAAL else 'innbygger'}",
                'kommunen_kr': round(x['v']), 'median_like_kommuner_kr': round(x['med']),
                'forskjell_prosent': round((x['v'] / x['med'] - 1) * 100, 1) if x['med'] else '',
                'forskjell_kr_per_innbygger': round(x['diff']), 'plass_hoyest_forst': x['plass'],
                'hoyere_enn_andel_av_like': round(x['over'], 3),
                f'kommunen_kr_{aar - 1}': round(y['v']) if y else '', f'median_like_kommuner_kr_{aar - 1}': round(y['med']) if y else '',
                'avvik': retning,
            })
        avvik_n += bool(k_avvik)
        mot = OSLO_MOT if g == 'EKG13' else g
        # Andelen 80 år og over forklarer mye av helse og omsorg, som er per innbygger: vis den ved siden av
        b80 = lambda x: int(bef[(aar + 1, x)]['80+']) / int(bef[(aar + 1, x)]['alle'])  # noqa: E731
        like = [x for x in grp if grp[x]['gruppe'] == mot and x != nr and (aar + 1, x) in bef]
        kommuner[nr] = {'eldre': [round(b80(nr), 4), round(statistics.median(b80(x) for x in like), 4)],'navn': K['kommuner'][nr]['navn'], 'slug': slug(K['kommuner'][nr]['navn']), 'gruppe': g, 'mot': mot,
                        'n': sum(1 for k in grp.values() if k['gruppe'] == mot) - (mot == g),
                        'innb': int(bef[(aar + 1, nr)]['alle']), 'r': k_rad}

    # Lik slug for to kommuner (Herøy, Våler, Os …): legg til kommunenummeret
    sett: dict[str, int] = {}
    for k in kommuner.values():
        sett[k['slug']] = sett.get(k['slug'], 0) + 1
    for nr, k in kommuner.items():
        if sett[k['slug']] > 1:
            k['slug'] = f"{k['slug']}-{nr}"

    n_h = sum(r['avvik'] == 'høyere' for r in rader)
    n_l = sum(r['avvik'] == 'lavere' for r in rader)
    grupper = {r['gruppe']: {'navn': r['gruppenavn'], 'beskrivelse': r['beskrivelse']} for r in grp.values()}
    tabell = sorted((r for r in rader if r['avvik'] == 'høyere'), key=lambda r: -r['forskjell_kr_per_innbygger'])[:10]
    funn = {
        'id': 'kommuner-kostra', 'tema': 'kommuner',
        'tittel': f'{avvik_n} av {len(kommuner)} kommuner skiller seg tydelig ut fra like kommuner på minst ett tjenesteområde',
        'tall': {'verdi': avvik_n, 'enhet': 'kommuner', 'tekst': f'{n_h} områder der en kommune bruker tydelig mer enn like kommuner, og {n_l} der den bruker tydelig mindre'},
        'ingress': (f'KOSTRA {aar}: Hver kommune er sammenlignet med de andre kommunene i samme KOSTRA-gruppe, altså kommuner av '
                    f'omtrent samme størrelse og med omtrent like store frie inntekter. På {n_h} tjenesteområder bruker en kommune minst '
                    f'30 % mer enn midten av gruppen, og på {n_l} minst 30 % mindre, både i {aar - 1} og {aar}.'),
        'hvorfor_viktig': ('Skatt og rammetilskudd fra staten er kommunenes frie inntekter, og kommunestyret bestemmer selv hvordan de brukes. '
                           'Når en kommune bruker mye mer eller mindre enn kommuner som ligner, er det et naturlig spørsmål hvorfor.'),
        'metode': (f'Netto driftsutgifter per tjenesteområde i {aar - 1} og {aar} (SSB tabell 12362, kommunekonsern, art AGD2), for de 14 områdene '
                   'som i hovedsak betales med frie inntekter. Grunnskole er delt på innbyggere 6–15 år, barnehage på 1–5 år, barnevern på '
                   '0–22 år og sosialtjenesten på 20–66 år, slik SSB gjør i nøkkeltallene. De andre er per innbygger. Folkemengden er per '
                   f'1. januar året etter regnskapsåret (SSB tabell 07459). Hver kommune sammenlignes med de andre kommunene i sin KOSTRA-gruppe (SSB, '
                   'kommunegruppering 2020). Oslo er alene i gruppe 13 og sammenlignes med gruppe 12, de største kommunene. Et område er et avvik '
                   'når kommunen ligger minst 30 % over eller under medianen i gruppen, er høyere (lavere) enn minst ni av ti av de andre, og '
                   f'forskjellen er minst 1 000 kr per innbygger, og alt dette gjelder både i {aar - 1} og {aar}. Negative netto utgifter '
                   '(for eksempel når salg eller refusjoner er større enn utgiftene) regnes ikke som lave utgifter.'),
        'tabell_tittel': f'Største forskjeller over like kommuner i {aar}, i kroner per innbygger',
        'tabell': [{'Kommune': r['kommune'], 'Tjenesteområde': r['tjenesteomrade'], 'Kommunen': f"{r['kommunen_kr']:,} kr".replace(',', ' '),
                    'Like kommuner (median)': f"{r['median_like_kommuner_kr']:,} kr".replace(',', ' '), 'Enhet': r['enhet'],
                    'Forskjell': prosent(r['forskjell_prosent'] / 100)} for r in tabell],
        'kilder': [K['kilde'] | {'hentet': K['oppdatert'][:10], 'lisens': 'NLOD'},
                   {'tittel': 'SSB KLASS 112: KOSTRA-kommunegruppering 2020, kommuneinndeling 2024',
                    'url': 'https://www.ssb.no/klass/klassifikasjoner/112', 'lisens': 'NLOD'},
                   {'tittel': 'SSB tabell 07459: Folkemengde etter region og alder', 'url': 'https://www.ssb.no/statbank/table/07459', 'lisens': 'NLOD'}],
        'forbehold': [
            'KOSTRA-gruppene tar hensyn til størrelse og økonomi, ikke til alle forskjeller i behov. Lange avstander, mange eldre eller mange '
            'med store hjelpebehov gir høyere utgifter uten at tjenesten er dyrere å drive.',
            'Netto driftsutgifter er utgifter minus egne inntekter som gebyrer og refusjoner. En kommune som får mye refusjon fra staten, '
            'for eksempel for ressurskrevende tjenester, får lavere netto utgifter.',
            'Kommuner fører utgifter litt ulikt, særlig mellom helse og omsorg, sosialtjenesten og administrasjon. Se på flere år før du trekker en konklusjon.',
            'Lavere utgifter kan bety effektiv drift, men også et dårligere tilbud. Tallet sier ikke noe om kvaliteten.',
            'Helse og omsorg er per innbygger. Andelen eldre forklarer mye av forskjellene, så sjekk aldersprofilen før du sammenligner.',
        ],
        'legitime_forklaringer': ['Bosettingsmønster og avstander', 'Mange eldre eller barn', 'Store enkeltbrukere med ressurskrevende tjenester',
                                  'Bevisste politiske prioriteringer', 'Ulik regnskapsføring mellom tjenesteområder'],
        'vinkler_for_presse': ['Hvorfor bruker kommunen mer enn naboer av samme størrelse på dette området?',
                               'Hva får innbyggerne igjen: dekningsgrad, kvalitet og ventetid i samme område (KOSTRA har også disse tallene)?',
                               'Er avviket nytt i år, eller har det vært slik lenge?'],
        'etterprov': ('Finn kommunen i SSB tabell 12362 (eller Kommunefakta på ssb.no). Tallet per innbygger skal være det samme. '
                      'Barnehage per innbygger 1–5 år er likt SSBs nøkkeltall i tabell 13502 (sjekket for sju kommuner, avvik under 10 kr). '
                      'Grunnskole per innbygger 6–15 år ligger opptil 4 % over nøkkeltallet i tabell 12255, fordi tjenesteområdet i 12362 '
                      'tar med mer enn de fire funksjonene (202, 215, 222 og 223) nøkkeltallet bygger på. Rekkefølgen i gruppen endres lite av dette.'),
        'skript': 'analyse/kommuner.py',
        'lenker': {'kommuner': [f'kommune-{r["kommunenr"]}' for r in tabell]},
        'omrader': [{'id': o['id'], 'navn': o['navn'], 'enhet': MAAL[o['id']][1] if o['id'] in MAAL else 'innbygger'} for o in omr],
        'grupper': grupper, 'kommuner': kommuner, 'aar': aar, 'kostra_oppdatert': K['oppdatert'][:10],
        'regel': {'grense': GRENSE, 'andel': ANDEL, 'min_kr': MIN_KR},
    }
    skriv_funn(funn, rader)


if __name__ == '__main__':
    main()

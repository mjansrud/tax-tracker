"""Henter det som trengs for å sammenligne grunnskolene og sykehjemmene i kommunene, til data/innsikt/grunnlag/:

  udir-skolebidrag.csv        Udirs skolebidragsindikator for ungdomstrinnet per kommune, offentlige skoler, for de to
                              siste toårsperiodene: skolebidrag med nedre og øvre grense, antall elever, faktiske og
                              forventede grunnskolepoeng. Forventede poeng er regnet ut fra foreldrenes utdanning og
                              andre bakgrunnsforhold, så skolebidraget er det skolene i kommunen legger til ut over
                              det elevene har med seg hjemmefra. Bare kommuner med minst 20 elever er publisert.
                              Kilde: Udirs statistikkportal (åpent API), rapporten «Skolebidrag ungdomstrinnet». Svalbard er
                              ikke med, fordi Longyearbyen ikke er en kommune i KOSTRA.
  ssb-kostra-grunnskole.csv   netto driftsutgifter til grunnskolesektoren per innbygger 6–15 år og gjennomsnittlige
                              grunnskolepoeng (SSB tabell 12255, KOSTRA), de to siste årene
  ssb-kostra-barnehage.csv    korrigerte brutto driftsutgifter til barnehager per barn i kommunal barnehage (SSB tabell 12379)
  udir-barnehage.csv          barn per årsverk i grunnbemanningen og andel årsverk med barnehagelærerutdanning i kommunale
                              barnehager, per 15. desember (Udirs barnehagestatistikk, BASIL-rapport 1 og 16)
  kommunetjenester-kilder.json  når SSB sist oppdaterte tabellene, og når Udir-tallene ble hentet
  ssb-kostra-sykehjem.csv     korrigerte brutto driftsutgifter per kommunal institusjonsplass, legetimer og
                              fysioterapitimer per uke per beboer, andel langtidsbeboere vurdert av lege siste år
                              (SSB tabell 12293) og andel brukertilpassede enerom med eget bad (SSB tabell 12209)

Kjør: python3 -I analyse/hent_kommunetjenester.py
"""
import json
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
G = ROT / 'data/innsikt/grunnlag'
ÅR = ['2024', '2025']
UDIR = ('https://statistikkportalen.udir.no/api/rapportering/rest/v1/Statistikk/GSK/SkolebidragG/2/3/data'
        '?radSti=*.*.*&filter=EnhetID(-12)_TidID(202506_202406)_EierformID(8)')
BASIL = 'https://statistikkportalen.udir.no/api/rapportering/rest/v1/Statistikk/BHG/Basil/{r}/{v}/data?radSti=*.*.*&filter=BarnehageenhetID(-12)_TidID(202512_202412)_KommunalitetID(1)'
BARNEHAGE = {'KOSkbdbarn0000': 'kr_per_barn'}
SKOLE = {'KOSregnind20000': 'kr_per_innbygger_6_15', 'KOSgrunnskolepoe0000': 'grunnskolepoeng'}
SYKEHJEM = {'12293': {'KOSKBDUplass0000': 'kr_per_plass', 'KOSlegetimperbeb0000': 'legetimer_per_beboer_uke',
                      'KOSfysiotimperbe0000': 'fysioterapitimer_per_beboer_uke', 'KOSandellangtidv0000': 'andel_vurdert_av_lege'},
            '12209': {'KOSandbrtpenerom0000': 'andel_enerom_med_bad'}}


OPPDATERT: dict[str, str] = {}


def kommuner() -> list[str]:
    return [l.split(';')[0] for l in (G / 'ssb-kostragrupper.csv').read_text().splitlines()[1:]]


def ssb(t: str, koder: list[str], nr: list[str]) -> dict:
    q = {'query': [{'code': 'KOKkommuneregion0000', 'selection': {'filter': 'all', 'values': ['*']}},
                   {'code': 'ContentsCode', 'selection': {'filter': 'item', 'values': koder}},
                   {'code': 'Tid', 'selection': {'filter': 'item', 'values': ÅR}}], 'response': {'format': 'json-stat2'}}
    req = urllib.request.Request(f'https://data.ssb.no/api/v0/no/table/{t}/', json.dumps(q).encode(), {'content-type': 'application/json'})
    d = json.load(urllib.request.urlopen(req, timeout=120))
    OPPDATERT[t] = d.get('updated', '')[:10]
    ids = d['id']
    keys = [sorted(d['dimension'][i]['category']['index'], key=d['dimension'][i]['category']['index'].get) for i in ids]
    navn = d['dimension']['KOKkommuneregion0000']['category']['label']
    stride = [1] * len(ids)
    for j in range(len(ids) - 2, -1, -1):
        stride[j] = stride[j + 1] * len(keys[j + 1])
    import itertools
    ut = {}
    for idx in itertools.product(*[range(len(k)) for k in keys]):
        k = {ids[j]: keys[j][i] for j, i in enumerate(idx)}
        v = d['value'][sum(i * s for i, s in zip(idx, stride))]
        if k['KOKkommuneregion0000'] not in nr:
            continue
        ut.setdefault((k['Tid'], k['KOKkommuneregion0000']), {'kommune': navn[k['KOKkommuneregion0000']]})[k['ContentsCode']] = v
    return ut


def skriv(fil: str, ut: dict, kol: dict):
    linjer = ['aar;kommunenr;kommune;' + ';'.join(kol.values())]
    for (å, nr), x in sorted(ut.items()):
        if all(x.get(c) is None for c in kol):
            continue
        linjer.append(f"{å};{nr};{x['kommune']};" + ';'.join('' if x.get(c) is None else str(x[c]) for c in kol))
    (G / fil).write_text('\n'.join(linjer) + '\n')
    print(fil, len(linjer) - 1, 'rader')


def tall(s: str) -> str:
    s = s.replace(' ', ' ').strip()
    neg = s.startswith('-')
    s = s.lstrip('- ').replace(' ', '').replace(',', '.')
    if not s or not any(c.isdigit() for c in s):
        return ''
    return ('-' if neg and float(s) != 0 else '') + s


def udir(url: str) -> dict:
    req = urllib.request.Request(url, headers={'accept': 'application/json', 'user-agent': 'skatteflyt'})
    return json.load(urllib.request.urlopen(req, timeout=120))


def main():
    nr = set(kommuner())
    skriv('ssb-kostra-grunnskole.csv', ssb('12255', list(SKOLE), nr), SKOLE)
    ut = {}
    for t, kol in SYKEHJEM.items():
        for k, x in ssb(t, list(kol), nr).items():
            ut.setdefault(k, {}).update(x)
    skriv('ssb-kostra-sykehjem.csv', ut, {k: v for kol in SYKEHJEM.values() for k, v in kol.items()})

    d = udir(UDIR)
    # Udir bruker egne id-er for kommunene, ikke kommunenummer. Navnene er de samme som hos SSB («Herøy (Nordland)»),
    # bortsett fra at noen samiske navn står i en annen rekkefølge, så vi kobler på hvert av navnene.
    nr_for = {}
    for l in (G / 'ssb-kostra-grunnskole.csv').read_text().splitlines()[1:]:
        _, knr, navn = l.split(';')[:3]
        for n in [navn, *navn.split(' - ')]:
            nr_for[n.lower()] = knr
    perioder = [c['name'] for c in d['metadata']['columns'][0]]
    linjer = ['periode;kommunenr;kommune;skolebidrag;nedre_grense;ovre_grense;antall_elever;faktiske_poeng;forventede_poeng']
    for r in d['rows']:
        if r['id'].count('.') != 2:
            continue
        knr = next((nr_for[n.lower()] for n in [r['navn'], *r['navn'].split(' - ')] if n.lower() in nr_for), None)
        if knr is None:
            print('  uten kommunenummer:', r['navn'])
            continue
        for i, p in enumerate(perioder):
            x = [tall(v) for v in r['data'][i * 6:(i + 1) * 6]]
            if x[0] == '':
                continue
            linjer.append(f"{p};{knr};{r['navn']};" + ';'.join(x))
    (G / 'udir-skolebidrag.csv').write_text('\n'.join(linjer) + '\n')
    print('udir-skolebidrag.csv', len(linjer) - 1, 'rader')

    # Barnehagene: kostnad per barn i kommunale barnehager (KOSTRA), og bemanning og barnehagelærere fra Udirs
    # barnehagestatistikk (BASIL), kommunale barnehager, per 15. desember
    skriv('ssb-kostra-barnehage.csv', ssb('12379', list(BARNEHAGE), nr), BARNEHAGE)
    bem = udir(BASIL.format(r=1, v=2))   # barn per årsverk i grunnbemanningen
    utd = udir(BASIL.format(r=16, v=3))  # andel årsverk etter utdanning
    år_b = [c['name'] for c in bem['metadata']['columns'][0]]
    # Utdanningstabellen har seks kolonner per barnehagetype og år; første gruppe for hvert år er «Alle barnehagetyper»
    start, pos = {}, 0
    for c in utd['metadata']['columns'][0]:
        start[c['name']] = pos
        pos += c['columnCount']
    u = {r['id']: r for r in utd['rows']}
    linjer = ['aar;kommunenr;kommune;barn_per_arsverk;andel_barnehagelaerer']
    for r in bem['rows']:
        # Oslo er både fylke og kommune. Her står Oslo på fylkesnivå, og bydelene på kommunenivå.
        oslo = r['id'].count('.') == 1 and r['navn'] == 'Oslo'
        if (r['id'].count('.') != 2 or r['id'].startswith('1.3.')) and not oslo:
            continue
        knr = '0301' if oslo else next((nr_for[n.lower()] for n in [r['navn'], *r['navn'].split(' - ')] if n.lower() in nr_for), None)
        if knr is None:
            print('  uten kommunenummer:', r['navn'])
            continue
        for i, å in enumerate(år_b):
            b = tall(r['data'][i])
            a = tall(u[r['id']]['data'][start[å]].rstrip('%')) if r['id'] in u else ''
            if b or a:
                linjer.append(f"{å};{knr};{r['navn']};{b};{a}")
    (G / 'udir-barnehage.csv').write_text('\n'.join(linjer) + '\n')
    print('udir-barnehage.csv', len(linjer) - 1, 'rader')
    import datetime
    OPPDATERT['udir_hentet'] = datetime.date.today().isoformat()
    (G / 'kommunetjenester-kilder.json').write_text(json.dumps(OPPDATERT, indent=1) + '\n')


if __name__ == '__main__':
    main()

"""Hvor mye konkurranse får det offentlige når det kjøper inn? Alle norske tildelinger i TED 2024–2025.

Grunnlag: data/innsikt/grunnlag/ted-tildelinger-<år>.csv (hent_ted.py) og brreg-oppdragsgivere.csv (hent_brreg.py).

Funn:
  ett-tilbud          Andel delkontrakter der bare én leverandør leverte tilbud, per sektor, oppdragsgiver og marked
  uten-konkurranse    Kontrakter tildelt uten forutgående kunngjøring (direkte anskaffelse)
  eneste-tilbyder     Leverandører som ofte vinner som eneste tilbyder, hos flere oppdragsgivere

Enheten er delkontrakt (lot): en kunngjøring kan dekke flere delkontrakter med hvert sitt antall tilbud.
Vi teller bare delkontrakter der en vinner ble valgt (status «selec-w»), og bare kunngjøringer der antall
tilbud og status kan kobles én-til-én.

Kjør: python3 -I analyse/konkurranse.py
"""
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, nok, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/konkurranse.py'
ÅRENE = (2024, 2025)
TED = {'tittel': 'TED (Tenders Electronic Daily), Search API v3: norske tildelingskunngjøringer',
       'url': 'https://docs.ted.europa.eu/api/latest/search.html', 'lisens': 'Gjenbruk tillatt (EU-kommisjonens beslutning 2011/833/EU)'}
BRREG = {'tittel': 'Enhetsregisteret (Brønnøysundregistrene): organisasjonsform og sektor for oppdragsgiverne',
         'url': 'https://data.brreg.no/enhetsregisteret/api/docs/index.html', 'lisens': 'NLOD'}
CPV = {'03': 'Landbruk, fiske og skogbruk', '09': 'Drivstoff og energi', '15': 'Mat og drikke', '18': 'Klær og utstyr',
       '22': 'Trykksaker', '30': 'Kontormaskiner og datautstyr', '31': 'Elektrisk utstyr', '32': 'Radio, tv og telekom',
       '33': 'Medisinsk utstyr og legemidler', '34': 'Kjøretøy og transportutstyr', '35': 'Sikkerhets- og forsvarsutstyr',
       '38': 'Laboratorie- og måleutstyr', '39': 'Møbler og husholdningsartikler', '42': 'Industrimaskiner', '43': 'Gruve- og anleggsmaskiner',
       '44': 'Byggematerialer', '45': 'Bygg og anlegg', '48': 'Programvare', '50': 'Reparasjon og vedlikehold',
       '51': 'Installasjon', '55': 'Hotell og servering', '60': 'Transporttjenester', '63': 'Støttetjenester for transport',
       '64': 'Post og telekom', '65': 'Forsyningstjenester', '66': 'Finans og forsikring', '70': 'Eiendomstjenester',
       '71': 'Arkitekt- og ingeniørtjenester', '72': 'IT-tjenester', '73': 'Forskning og utvikling', '75': 'Offentlig forvaltning',
       '76': 'Olje- og gasstjenester', '77': 'Landbruk, skog og hagetjenester', '79': 'Forretningstjenester og rådgivning',
       '80': 'Opplæring', '85': 'Helse- og sosialtjenester', '90': 'Avløp, avfall, renhold og miljø', '92': 'Kultur og sport',
       '98': 'Andre tjenester'}


def sektor(b: dict | None, navn: str) -> str:
    of = (b or {}).get('orgform', '')
    sk = (b or {}).get('sektorkode', '')
    n = navn.lower()
    if of == 'KOMM':
        return 'Kommuner'
    if of == 'FYLK':
        return 'Fylkeskommuner'
    if of in ('IKS', 'KF') or sk == '6500':
        return 'Kommunale foretak og samarbeid'
    if of == 'HF' or n.endswith(' hf') or ' hf ' in n or 'helseforetak' in n:
        return 'Helseforetak'
    if of in ('STAT', 'ORGL', 'SF') or sk == '6100':
        return 'Staten'
    return 'Selskaper og andre'


def orgnr(felt: str) -> str:
    """Første gyldige organisasjonsnummer (9 sifre) i feltet. TED har av og til navnet i stedet for nummeret."""
    for x in felt.split('|'):
        x = x.replace(' ', '')
        if len(x) == 9 and x.isdigit():
            return x
    return ''


def last():
    brreg = {r['orgnr']: r for r in les('brreg-oppdragsgivere.csv')}
    lots, kunngj = [], []
    rå = {å: les(f'ted-tildelinger-{å}.csv') for å in ÅRENE}
    # Kunngjøringer uten orgnr knyttes til det orgnr som brukes i minst 90 % av kunngjøringene med nøyaktig samme navn
    navn_org = defaultdict(Counter)
    for å in ÅRENE:
        for r in rå[å]:
            org = orgnr(r['oppdragsgiver_orgnr'])
            if org:
                navn_org[r['oppdragsgiver'].strip().lower()][org] += 1
    for å in ÅRENE:
        for r in rå[å]:
            org = orgnr(r['oppdragsgiver_orgnr'])
            kandidater = navn_org.get(r['oppdragsgiver'].strip().lower())
            if not org and kandidater:
                beste, antall = min(kandidater.items(), key=lambda x: (-x[1], x[0]))
                if antall >= 0.9 * sum(kandidater.values()):
                    org = beste
            b = brreg.get(org)
            # Sektor settes ut fra Brønnøysund-navnet når vi har det, så samme oppdragsgiver alltid får samme sektor
            r['sektor'] = sektor(b, b['navn'] if b else r['oppdragsgiver'])
            r['nøkkel'] = org or r['oppdragsgiver']
            r['aar'] = å
            kunngj.append(r)
            t = [x for x in r['tilbud_per_delkontrakt'].split('|') if x]
            s = [x for x in r['status_per_delkontrakt'].split('|') if x]
            if r['type'] == 'veat' or not t or len(t) != len(s):
                continue
            for antall, status in zip(t, s):
                if status == 'selec-w' and int(antall) > 0:
                    lots.append((r, int(antall)))
    return lots, kunngj


def ett_tilbud(lots, kunngj):
    n = len(lots)
    en = sum(1 for _, t in lots if t == 1)
    per = lambda f: _grupper(lots, f)
    sek = per(lambda r: r['sektor'])
    marked = per(lambda r: r['cpv'][:2])
    kjøper = per(lambda r: r['nøkkel'])
    tell = defaultdict(Counter)
    for r, _ in lots:
        tell[r['nøkkel']][r['oppdragsgiver']] += 1
    navn = {k: c.most_common(1)[0][0] for k, c in tell.items()}
    rader = []
    for k, (a, e) in sorted(kjøper.items(), key=lambda kv: (-kv[1][0], kv[0])):
        rader.append({'oppdragsgiver': navn[k], 'orgnr': k if k.isdigit() else '', 'sektor': next(r['sektor'] for r, _ in lots if r['nøkkel'] == k),
                      'delkontrakter': a, 'med_ett_tilbud': e, 'andel_ett_tilbud_pst': round(e / a * 100, 1)})
    store = [r for r in rader if r['delkontrakter'] >= 25]
    store.sort(key=lambda r: (-r['andel_ett_tilbud_pst'], -r['delkontrakter'], r['oppdragsgiver']))
    mk = sorted([(k, a, e) for k, (a, e) in marked.items() if a >= 50], key=lambda x: (-x[2] / x[1], x[0]))
    tabell = [{'Sektor': k, 'Delkontrakter': a, 'Med ett tilbud': e, 'Andel': prosent(e / a)}
              for k, (a, e) in sorted(sek.items(), key=lambda kv: (-kv[1][1] / kv[1][0], kv[0]))]
    tabell_k = [{'Oppdragsgiver': r['oppdragsgiver'], 'Delkontrakter': r['delkontrakter'], 'Med ett tilbud': r['med_ett_tilbud'],
                 'Andel': prosent(r['andel_ett_tilbud_pst'] / 100)} for r in store[:10]]
    tabell_m = [{'Marked (CPV)': f"{CPV.get(k, k)} ({k})", 'Delkontrakter': a, 'Med ett tilbud': e, 'Andel': prosent(e / a)} for k, a, e in mk[:8]]
    utelatt = sum(1 for r in kunngj if r['type'] != 'veat') 
    skriv_funn({
        'id': 'ett-tilbud',
        'tema': 'Konkurranse',
        'tittel': f"Nesten hver femte offentlige kontrakt over EØS-terskelen fikk bare ett tilbud" if 0.17 <= en / n < 0.2
                  else f"{prosent(en / n)} av offentlige kontrakter over EØS-terskelen fikk bare ett tilbud",
        'tall': {'verdi': round(en / n * 100, 1), 'enhet': '%', 'tekst': f"{en} av {n} delkontrakter i 2024–2025 fikk ett tilbud"},
        'ingress': (f"I 2024 og 2025 ble {n} delkontrakter over EØS-terskelverdiene tildelt etter konkurranse og kunngjort i TED. "
                    f"I {en} av dem ({prosent(en / n)}) kom det bare ett tilbud. Da har oppdragsgiveren ingen å sammenligne prisen med. "
                    f"Andelen varierer fra {prosent(min(e / a for a, e in sek.values()))} til {prosent(max(e / a for a, e in sek.values()))} "
                    f"mellom sektorene, og er høyest i markeder som {CPV.get(mk[0][0], mk[0][0]).lower()} og {CPV.get(mk[1][0], mk[1][0]).lower()}."),
        'hvorfor_viktig': ("Ett tilbud er en av EUs standardindikatorer for svak konkurranse (Single Market Scoreboard). Forskning "
                           "viser at kontrakter med én tilbyder i snitt blir dyrere. Indikatoren sier hvor det er verdt å se nærmere "
                           "på hvordan konkurransen er lagt opp."),
        'metode': ("Alle tildelingskunngjøringer (can-standard, can-social, can-desg) med norsk oppdragsgiver publisert i TED "
                   "1.1.2024–31.12.2025, hentet med TEDs søke-API. Enheten er delkontrakt. Antall tilbud er feltet «received "
                   "submissions» av typen «tenders» (eller elektroniske tilbud når det er det eneste). Vi tar med delkontrakter der "
                   "en vinner ble valgt, og utelater kunngjøringer der antall tilbud og status ikke kan kobles én-til-én. Sektor er "
                   "bestemt fra organisasjonsform og sektorkode i Enhetsregisteret. Listen over oppdragsgivere viser bare de med minst 25 delkontrakter."),
        'tabell': tabell, 'tabell_tittel': 'Per sektor',
        'tabell_under': tabell_k, 'tabell_under_tittel': 'Oppdragsgivere med høyest andel (minst 25 delkontrakter)',
        'tabell_marked': tabell_m, 'tabell_marked_tittel': 'Markeder med høyest andel (minst 50 delkontrakter)',
        'kilder': [TED, BRREG],
        'forbehold': [
            "Bare kontrakter over EØS-terskelverdiene kunngjøres i TED. Mindre anskaffelser (bare i Doffin) er ikke med.",
            "Rammeavtaler med flere delkontrakter kan gi mange delkontrakter fra én konkurranse.",
            "Når flere oppdragsgivere kjøper sammen, teller vi den første norske oppdragsgiveren med organisasjonsnummer. Nordiske fellesanskaffelser av legemidler, der danske Amgros står oppført først, teller derfor hos Sykehusinnkjøp.",
            f"Feltene fylles ut av oppdragsgiveren selv. Kunngjøringer der antall tilbud mangler eller ikke kan kobles til delkontraktene, er utelatt "
            f"({len(kunngj) - len({id(r) for r, _ in lots})} av {len(kunngj)} kunngjøringer bidrar ikke til tellingen, medregnet direkte anskaffelser).",
        ],
        'legitime_forklaringer': [
            "Noen markeder har få leverandører i Norge (for eksempel spesialisert medisinsk utstyr og forsvarsmateriell).",
            "Små kommuner i distriktene kan ha få aktuelle tilbydere innen rimelig avstand.",
            "Ett tilbud kan likevel gi en god pris hvis leverandøren tror det kommer flere tilbud.",
        ],
        'vinkler_for_presse': [
            "Hvilke kontrakter i din kommune fikk bare ett tilbud? Filtrer CSV-en på oppdragsgiver.",
            "Hva gjør oppdragsgiverne med høy andel for å få flere tilbydere (dialog med markedet, mindre delkontrakter)?",
            "Sammenlign med EUs Single Market Scoreboard for offentlige anskaffelser.",
        ],
        'etterprov': ("Last ned CSV-en (én rad per oppdragsgiver) eller grunnlaget data/innsikt/grunnlag/ted-tildelinger-2025.csv "
                      "(én rad per kunngjøring). Søk opp publikasjonsnummeret på ted.europa.eu og se «Number of tenders received» under resultatet."),
        'skript': SKRIPT,
    }, rader)
    return rader


def _grupper(lots, f):
    g = defaultdict(lambda: [0, 0])
    for r, t in lots:
        x = g[f(r)]
        x[0] += 1
        x[1] += t == 1
    return {k: tuple(v) for k, v in g.items()}


def uten_konkurranse(kunngj):
    alle_direkte = [r for r in kunngj if r['prosedyre'] == 'neg-wo-call']
    # Intensjonskunngjøringer (VEAT) telles, fordi samme kjøp ofte kunngjøres to ganger (VEAT og senere tildeling).
    direkte = [r for r in alle_direkte if r['type'] == 'veat']
    n = len(direkte)
    navn_tell = defaultdict(Counter)
    for r in kunngj:
        navn_tell[r['nøkkel']][r['oppdragsgiver']] += 1
    navn = {k: c.most_common(1)[0][0] for k, c in navn_tell.items()}
    per = Counter(r['nøkkel'] for r in direkte)
    sek = Counter(r['sektor'] for r in direkte)
    alle_sek = Counter(r['sektor'] for r in kunngj if r['type'] == 'veat' or r['type'].startswith('can'))
    topp = per.most_common(10)
    rader = [{'publikasjon': r['publikasjon'], 'dato': r['dato'], 'type': r['type'], 'oppdragsgiver': navn[r['nøkkel']],
              'orgnr': r['nøkkel'] if r['nøkkel'].isdigit() else '', 'sektor': r['sektor'], 'cpv': r['cpv'],
              'marked': CPV.get(r['cpv'][:2], ''), 'verdi_kr': r['verdi'], 'vinnere': r['vinnere'],
              'lenke': f"https://ted.europa.eu/no/notice/-/detail/{r['publikasjon']}"} for r in alle_direkte]
    sh = per.most_common(1)[0]
    cpv_sh = Counter(r['cpv'][:2] for r in direkte if r['nøkkel'] == sh[0]).most_common(1)[0]
    hf_uten_sh = [r for r in direkte if r['sektor'] == 'Helseforetak' and r['nøkkel'] != sh[0]]
    størst = sorted([r for r in direkte if r['verdi']], key=lambda r: (-float(r['verdi']), r['publikasjon']))[:3]
    størst_tekst = ', '.join(f"{navn[r['nøkkel']]} ({nok(float(r['verdi']))}, {CPV.get(r['cpv'][:2], 'annet').lower()})" for r in størst)
    skriv_funn({
        'id': 'uten-konkurranse',
        'tema': 'Konkurranse',
        'tittel': f"Offentlige oppdragsgivere varslet {n} kjøp uten konkurranse over EØS-terskelen i 2024–2025",
        'tall': {'verdi': n, 'enhet': 'kunngjøringer', 'tekst': f"{n} intensjonskunngjøringer om direkte tildeling, 2024–2025"},
        'ingress': (f"Når en offentlig oppdragsgiver vil kjøpe noe over EØS-terskelen uten konkurranse, kan den varsle det i en "
                    f"intensjonskunngjøring. I 2024 og 2025 kom det {n} slike fra norske oppdragsgivere. {navn[sh[0]]} står alene for "
                    f"{sh[1]}, de fleste innen {CPV.get(cpv_sh[0], cpv_sh[0]).lower()}. Resten av helseforetakene har {len(hf_uten_sh)}. "
                    f"De største oppgitte verdiene er {størst_tekst}."),
        'hvorfor_viktig': ("Direkte anskaffelser er lovlige i bestemte tilfeller (enerett, patent, hastesituasjoner), men de gir "
                           "ingen priskonkurranse. Det er derfor nyttig å vite hvem som bruker unntaket, og til hva."),
        'metode': ("Intensjonskunngjøringer (VEAT) i TED med prosedyretype «negotiated without prior call for competition» "
                   "(neg-wo-call), publisert 2024–2025 med norsk oppdragsgiver. Tildelingskunngjøringer med samme prosedyre er med "
                   "i CSV-en (kolonnen type), men telles ikke, fordi de ofte gjelder samme kjøp som en VEAT. Sektor fra Enhetsregisteret. "
                   "Andelen per sektor er VEAT delt på alle tildelings- og intensjonskunngjøringer fra sektoren."),
        'tabell': [{'Oppdragsgiver': navn[k], 'Direkte tildelinger': v} for k, v in topp], 'tabell_tittel': 'Flest direkte tildelinger',
        'tabell_under': [{'Sektor': k, 'Direkte tildelinger': v, 'Andel av sektorens kunngjøringer': prosent(v / alle_sek[k])}
                         for k, v in sek.most_common()], 'tabell_under_tittel': 'Per sektor',
        'kilder': [TED, BRREG],
        'forbehold': [
            "Verdien mangler i mange kunngjøringer, og samme kjøp kan være kunngjort mer enn én gang. Vi summerer derfor ikke beløpene.",
            "Kunngjøringene viser intensjon eller tildeling, ikke hva som faktisk er utbetalt.",
            "Direkte anskaffelser under EØS-terskelen og ulovlige direkte anskaffelser som aldri ble kunngjort, er ikke med.",
        ],
        'legitime_forklaringer': [
            "Legemidler og utstyr med patent eller enerett kan bare kjøpes fra én leverandør (vanlig for Sykehusinnkjøp).",
            "Forlengelse av eksisterende systemer der bytte av leverandør ville gitt uforholdsmessige kostnader.",
            "Akutte situasjoner, for eksempel beredskap og asylmottak i 2022–2023.",
            "Store vegkontrakter kan være fase 2 av en samhandlingskontrakt der leverandøren ble valgt i konkurranse i fase 1. "
            "Overgangen kunngjøres da som en direkte tildeling. Les kunngjøringen før du konkluderer.",
        ],
        'vinkler_for_presse': [
            "Les begrunnelsen i den enkelte kunngjøringen (lenke i CSV-en): holder den mål etter anskaffelsesforskriften?",
            "Hvilke leverandører får flest direkte tildelinger på tvers av oppdragsgivere?",
            "Klagenemnda for offentlige anskaffelser (KOFA) har avgjørelser om ulovlige direkte anskaffelser å sammenligne med.",
        ],
        'etterprov': "CSV-en har én rad per kunngjøring med lenke til TED, der begrunnelsen for unntaket står.",
        'skript': SKRIPT,
    }, rader)




CPV4 = {'7971': 'Vakttjenester', '7100': 'Arkitekt-, ingeniør- og inspeksjonstjenester (generelt)',
        '7962': 'Bemanning og vikartjenester', '9050': 'Avfallstjenester', '9831': 'Vaskeri og rens',
        '7124': 'Prosjektering og design', '7130': 'Ingeniørtjenester', '7132': 'Prosjektering av anlegg'}


def leverandører(kunngj):
    """Hvem vinner, på tvers av oppdragsgivere og innen hvert marked (CPV, fire første sifre)."""
    tildelt = [r for r in kunngj if r['type'] != 'veat' and r['vinnere_id']]
    brreg = {r['orgnr']: r['navn'] for r in les('brreg-leverandorer.csv') if r['navn']}
    navn, kjøpere, antall = {}, defaultdict(set), Counter()
    marked, marked_tot = defaultdict(Counter), Counter()
    for r in tildelt:
        ids = [x for x in dict.fromkeys(r['vinnere_id'].split('|')) if x]
        # Navnelisten i TED kan ikke kobles sikkert til numrene, så vi bruker Enhetsregisteret, og TED-navnet bare når det er én vinner.
        for i in ids:
            if i in brreg:
                navn[i] = brreg[i]
            elif len(ids) == 1 and len(r['vinnere'].split('|')) == 1:
                navn.setdefault(i, r['vinnere'])
        c = r['cpv'][:4]
        marked_tot[c] += 1
        for i in ids:
            kjøpere[i].add(r['nøkkel'])
            antall[i] += 1
            marked[c][i] += 1
    MIN = 30
    rader = []
    for c, t in sorted(marked_tot.items()):
        i, n = marked[c].most_common(1)[0]
        rader.append({'cpv4': c, 'marked': CPV4.get(c, CPV.get(c[:2], '')), 'kunngjoringer': t, 'storste_leverandor': navn.get(i, i),
                      'leverandor_id': i, 'vunnet': n, 'andel_pst': round(n / t * 100, 1),
                      'antall_ulike_vinnere': len(marked[c])})
    store = sorted([r for r in rader if r['kunngjoringer'] >= MIN], key=lambda r: (-r['andel_pst'], -r['kunngjoringer'], r['cpv4']))
    bred = sorted(kjøpere, key=lambda i: (-len(kjøpere[i]), -antall[i], i))[:10]
    topp = store[0]
    skriv_funn({
        'id': 'dominerende-leverandorer',
        'tema': 'Konkurranse',
        'tittel': f"I enkelte markeder vinner én leverandør nesten halvparten av de offentlige konkurransene",
        'tall': {'verdi': topp['andel_pst'], 'enhet': '%', 'tekst': f"{topp['storste_leverandor']} vant {topp['vunnet']} av {topp['kunngjoringer']} tildelinger av {topp['marked'].lower()}"},
        'ingress': (f"Av {len(tildelt)} tildelingskunngjøringer over EØS-terskelen i 2024–2025 har vi sett på hvem som vinner innen hvert marked. "
                    f"I markeder med minst {MIN} tildelinger er det størst konsentrasjon innen {topp['marked'].lower()}, der {topp['storste_leverandor']} "
                    f"vant {topp['vunnet']} av {topp['kunngjoringer']} ({prosent(topp['andel_pst'] / 100)}). På tvers av markeder er det de store "
                    f"rådgivings- og IT-selskapene som vinner hos flest ulike oppdragsgivere: {navn.get(bred[0], bred[0])} hos {len(kjøpere[bred[0]])} "
                    f"og {navn.get(bred[1], bred[1])} hos {len(kjøpere[bred[1]])}."),
        'hvorfor_viktig': ("Når én leverandør vinner en stor del av konkurransene i et marked, kan det bety at leverandøren er best og billigst, "
                           "men også at markedet har få aktører. Over tid kan det gi høyere priser for det offentlige."),
        'metode': ("Tildelingskunngjøringer i TED 2024–2025 med norsk oppdragsgiver og oppgitt vinner. Marked er de fire første sifrene i "
                   "hovedkategorien (CPV). En leverandør telles én gang per kunngjøring, også når den vinner flere delkontrakter. "
                   "Leverandører identifiseres med organisasjonsnummeret oppgitt i kunngjøringen, og navnet hentes fra Enhetsregisteret. Rammeavtaler med flere leverandører "
                   f"gir flere vinnere på samme kunngjøring. Tabellen viser markeder med minst {MIN} kunngjøringer."),
        'tabell': [{'Marked (CPV)': f"{r['marked']} ({r['cpv4']})", 'Største leverandør': r['storste_leverandor'],
                    'Vunnet': f"{r['vunnet']} av {r['kunngjoringer']}", 'Andel': prosent(r['andel_pst'] / 100)} for r in store[:8]],
        'tabell_tittel': f'Markeder med høyest andel til én leverandør (minst {MIN} tildelinger)',
        'tabell_under': [{'Leverandør': navn.get(i, i), 'Ulike oppdragsgivere': len(kjøpere[i]), 'Tildelinger': antall[i]} for i in bred],
        'tabell_under_tittel': 'Leverandører som vinner hos flest ulike oppdragsgivere',
        'kilder': [TED, BRREG],
        'forbehold': [
            "Bare kontrakter over EØS-terskelen er med. Markedsandel her er andel av kunngjøringer, ikke av kroner.",
            "CPV-kodene velges av oppdragsgiveren og kan være upresise, så markedene er grove.",
            "Samme selskap kan ha flere organisasjonsnumre (for eksempel hovedenhet og datterselskap) og telles da hver for seg.",
        ],
        'legitime_forklaringer': [
            "Noen leverandører har landsdekkende kapasitet som få andre kan tilby (for eksempel vakt og vaskeri for sykehus).",
            "Rammeavtaler gjennom innkjøpssamarbeid gjør at samme leverandør vinner hos mange.",
            "En leverandør kan vinne mye fordi den faktisk er billigst og best.",
        ],
        'vinkler_for_presse': [
            "Hvor mange tilbydere var det i konkurransene den største leverandøren vant? Koble med funnet om ett tilbud.",
            "Har prisene i markedet utviklet seg annerledes enn i markeder med flere aktører?",
            "Konkurransetilsynet kan ha vurdert enkelte av markedene.",
        ],
        'etterprov': "CSV-en har ett marked per rad med største leverandør og andel. Grunnlaget (ted-tildelinger-*.csv) har vinnerne per kunngjøring.",
        'skript': SKRIPT,
    }, rader)


MIN_ENESTE, MIN_KJØPERE = 5, 3


def eneste_tilbyder(kunngj):
    """Leverandører som ofte vinner som eneste tilbyder, hos flere ulike oppdragsgivere."""
    brreg = {r['orgnr']: r['navn'] for r in les('brreg-leverandorer.csv') if r['navn']}
    navn, vunnet, eneste, kjøpere, kunngj_eneste = {}, Counter(), Counter(), defaultdict(set), defaultdict(list)
    for r in kunngj:
        if r['type'] == 'veat' or not r['vinnere_id']:
            continue
        ids = [x for x in dict.fromkeys(r['vinnere_id'].split('|')) if x]
        # Bare kunngjøringer med én vinner: da vet vi sikkert hvem som vant alle delkontraktene
        if len(ids) != 1:
            continue
        t = [x for x in r['tilbud_per_delkontrakt'].split('|') if x]
        s = [x for x in r['status_per_delkontrakt'].split('|') if x]
        if not t or len(t) != len(s):
            continue
        tilbud = [int(a) for a, st in zip(t, s) if st == 'selec-w' and int(a) > 0]
        if not tilbud:
            continue
        i = ids[0]
        navn[i] = brreg.get(i) or (r['vinnere'] if len(r['vinnere'].split('|')) == 1 else i)
        vunnet[i] += 1
        if all(a == 1 for a in tilbud):
            eneste[i] += 1
            kjøpere[i].add(r['nøkkel'])
            kunngj_eneste[i].append(r['publikasjon'])
    alle = sorted(eneste, key=lambda i: (-eneste[i], -len(kjøpere[i]), navn[i]))
    rader = [{'leverandor': navn[i], 'orgnr': i, 'kunngjoringer_vunnet': vunnet[i], 'som_eneste_tilbyder': eneste[i],
              'andel_pst': round(eneste[i] / vunnet[i] * 100, 1), 'ulike_oppdragsgivere': len(kjøpere[i]),
              'med_i_listen': 'ja' if eneste[i] >= MIN_ENESTE and len(kjøpere[i]) >= MIN_KJØPERE else 'nei',
              'kunngjoringer': ' '.join(kunngj_eneste[i])} for i in alle]
    liste = [r for r in rader if r['med_i_listen'] == 'ja']
    tot_v, tot_e = sum(vunnet.values()), sum(eneste.values())
    topp = liste[0]
    skriv_funn({
        'id': 'eneste-tilbyder',
        'tema': 'Konkurranse',
        'tittel': f"{len(liste)} leverandører vant minst {MIN_ENESTE} offentlige kontrakter som eneste tilbyder i 2024–2025, hos minst {MIN_KJØPERE} ulike oppdragsgivere",
        'tall': {'verdi': len(liste), 'enhet': 'leverandører', 'tekst': f"{topp['leverandor']} vant {topp['som_eneste_tilbyder']} av {topp['kunngjoringer_vunnet']} som eneste tilbyder"},
        'ingress': (f"Av {tot_v} kunngjorte kontrakter over EØS-terskelen i 2024–2025 med én vinner, fikk {tot_e} ({prosent(tot_e / tot_v)}) bare ett tilbud. "
                    f"De fleste leverandørene som vinner slik, gjør det én eller to ganger. {len(liste)} leverandører gjorde det minst {MIN_ENESTE} ganger, "
                    f"hos minst {MIN_KJØPERE} ulike oppdragsgivere. Flest har {topp['leverandor']}: {topp['som_eneste_tilbyder']} av {topp['kunngjoringer_vunnet']} "
                    f"kontrakter, hos {topp['ulike_oppdragsgivere']} oppdragsgivere."),
        'hvorfor_viktig': ("Når samme leverandør gang på gang er eneste tilbyder hos forskjellige oppdragsgivere, er det et tegn på at "
                           "markedet har få aktører, eller at kravene i konkurransene passer best for én leverandør. Det er verdt å spørre "
                           "om det finnes alternativer."),
        'metode': ("Tildelingskunngjøringer i TED 2024–2025 med norsk oppdragsgiver. Vi tar bare med kunngjøringer med én vinner "
                   "(organisasjonsnummer), der antall tilbud kan kobles til hver delkontrakt. En kontrakt telles som vunnet som eneste "
                   f"tilbyder når alle delkontraktene leverandøren vant, fikk bare ett tilbud. Listen viser leverandører med minst {MIN_ENESTE} "
                   f"slike kontrakter hos minst {MIN_KJØPERE} ulike oppdragsgivere, rangert etter antall. Rammeavtaler med flere vinnere er utelatt, "
                   "fordi TED ikke sier hvilken vinner som fikk hvilken delkontrakt."),
        'tabell': [{'Leverandør': r['leverandor'], 'Som eneste tilbyder': f"{r['som_eneste_tilbyder']} av {r['kunngjoringer_vunnet']}",
                    'Ulike oppdragsgivere': r['ulike_oppdragsgivere']} for r in liste],
        'tabell_tittel': f'Leverandører med minst {MIN_ENESTE} kontrakter som eneste tilbyder',
        'kilder': [TED],
        'forbehold': [
            "Bare kontrakter over EØS-terskelverdiene kunngjøres i TED. Mindre anskaffelser er ikke med.",
            "Antall tilbud fylles ut av oppdragsgiveren. Kunngjøringer der feltet mangler, er utelatt.",
            "Kontrakter med flere vinnere (de fleste rammeavtaler) er ikke med, så tallene er et nedre anslag.",
            "Navnet er dagens navn i Enhetsregisteret. I kunngjøringen kan selskapet stå med et eldre navn "
            "(for eksempel Crayon AS, som nå heter SoftwareOne AS, og BS Undervisning AS, som nå heter Lære AS).",
            "Når flere oppdragsgivere kjøper sammen, teller vi den første norske oppdragsgiveren med organisasjonsnummer.",
        ],
        'legitime_forklaringer': [
            "Lisenser og videreutvikling av egne systemer kan i praksis bare kjøpes fra den som eier produktet.",
            "Noen varer og tjenester har få leverandører i Norge.",
            "Oppdragsgiveren kan ha kunngjort åpent og gjort alt riktig, uten at flere leverte tilbud.",
        ],
        'vinkler_for_presse': [
            "Les kunngjøringene (publikasjonsnumrene står i CSV-en): er det samme type kjøp hver gang?",
            "Har oppdragsgiverne spurt markedet hvorfor ingen andre leverte tilbud?",
        ],
        'etterprov': ("CSV-en har publikasjonsnumrene for kontraktene der leverandøren var eneste tilbyder. Søk opp et nummer på "
                      "ted.europa.eu og se «Number of tenders received» og vinneren under resultatet."),
        'skript': SKRIPT,
    }, rader)


if __name__ == '__main__':
    lots, kunngj = last()
    ett_tilbud(lots, kunngj)
    uten_konkurranse(kunngj)
    leverandører(kunngj)
    eneste_tilbyder(kunngj)

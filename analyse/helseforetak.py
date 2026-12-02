"""Helseforetakene sammenlignet: kostnad per DRG-poeng, ventetid og fristbrudd.

Kilder (data/innsikt/grunnlag/, se analyse/hent_helse.py):
  samdata-produktivitet-hf.csv   SAMDATA spesialisthelsetjenesten (Helsedirektoratet), 2025
  npr-ventetider-hf.csv          Norsk pasientregister (FHI), ventetid til påbegynt helsehjelp, somatikk
  hdir-fristbrudd-hf.csv         Nasjonal kvalitetsindikator for fristbrudd, somatikk (Helsedirektoratet)

Funn:
  helseforetak   Helseforetak som skiller seg ut fra de andre på kostnad, ventetid eller fristbrudd

Kjør: python3 -I analyse/helseforetak.py
"""
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, nok, prosent, skriv_funn  # noqa: E402

HENTET = '2026-12-02'  # da grunnlaget ble hentet (analyse/hent_*.py)
SKRIPT = 'analyse/helseforetak.py'
# De 20 helseforetakene som driver sykehus, med navnet slik hver kilde skriver det: (SAMDATA, NPR, kvalitetsindikatoren)
HF = [
    ('Sykehuset Østfold HF', 'Sykehuset Østfold', 'Sykehuset Østfold HF'),
    ('Akershus universitetssykehus HF', 'Akershus universitetssykehus', 'Akershus universitetssykehus HF'),
    ('Oslo universitetssykehus HF', 'Oslo universitetssykehus', 'Oslo universitetssykehus HF'),
    ('Sunnaas sykehus HF', 'Sunnaas sykehus', 'Sunnaas sykehus HF'),
    ('Sykehuset Innlandet HF', 'Sykehuset Innlandet', 'Sykehuset Innlandet HF'),
    ('Vestre Viken HF', 'Vestre Viken', 'Vestre Viken HF'),
    ('Sykehuset i Vestfold HF', 'Sykehuset i Vestfold', 'Sykehuset i Vestfold HF'),
    ('Sykehuset Telemark HF', 'Sykehuset Telemark', 'Sykehuset Telemark HF'),
    ('Sørlandet sykehus HF', 'Sørlandet Sykehus', 'Sørlandet sykehus HF'),
    ('Helse Stavanger HF', 'Helse Stavanger', 'Helse Stavanger HF'),
    ('Helse Fonna HF', 'Helse Fonna', 'Helse Fonna HF'),
    ('Helse Bergen HF', 'Helse Bergen', 'Helse Bergen HF'),
    ('Helse Førde HF', 'Helse Førde', 'Helse Førde HF'),
    ('Helse Møre og Romsdal HF', 'Helse Møre og Romsdal', 'Helse Møre og Romsdal HF'),
    ('St. Olavs hospital HF', 'St. Olavs Hospital', 'St. Olavs Hospital HF'),
    ('Helse Nord-Trøndelag HF', 'Helse Nord Trøndelag', 'Helse Nord-Trøndelag HF'),
    ('Helgelandssykehuset HF', 'Helgelandssykehuset', 'Helgelandssykehuset HF'),
    ('Nordlandssykehuset HF', 'Nordlandssykehuset', 'Nordlandssykehuset HF'),
    ('Universitetssykehuset i Nord-Norge HF', 'Universitetssykehuset Nord-Norge', 'Universitetssykehuset Nord-Norge HF'),
    ('Finnmarkssykehuset HF', 'Finnmarkssykehuset', 'Finnmarkssykehuset HF'),
]
# Sunnaas er et spesialsykehus for rehabilitering. DRG-systemet og ventetidene passer dårlig, så det er med i tabellen,
# men ikke i sammenligningen.
UTENFOR = {'Sunnaas sykehus HF'}
# Regelen: et mål er et avvik når foretaket ligger minst så langt fra midten (medianen) av de andre foretakene
GRENSE = {'kostnad': 0.15, 'ventetid': 0.20, 'fristbrudd': 0.50}
NAVN = {'kostnad': 'kostnad per DRG-poeng', 'ventetid': 'ventetid', 'fristbrudd': 'andel fristbrudd'}
KILDER = [
    {'tittel': 'SAMDATA spesialisthelsetjenesten: Produktivitet i somatisk spesialisthelsetjeneste (Helsedirektoratet), grunnlagstall 2025',
     'url': 'https://www.helsedirektoratet.no/statistikk/samdata-spesialisthelsetjenesten/produktivitet-i-somatisk-spesialisthelsetjeneste', 'lisens': 'NLOD'},
    {'tittel': 'Norsk pasientregister (FHI): Ventetider, henvisninger og fristbrudd, årsfil 2025',
     'url': 'https://www.fhi.no/he/npr/statistikk-npr/nedlasting-av-data/', 'lisens': 'NLOD'},
    {'tittel': 'Nasjonal kvalitetsindikator: Fristbrudd for pasienter som har påbegynt helsehjelp i somatisk helsetjeneste (Helsedirektoratet), 2024',
     'url': 'https://www.helsedirektoratet.no/statistikk/kvalitetsindikatorer/sykehusopphold/fristbrudd-for-pasienter-som-har-startet-helsehjelp-i-somatisk-helsetjeneste', 'lisens': 'NLOD'},
]


def kort(navn: str) -> str:
    return navn.replace(' HF', '')


def main():
    sam = {r['foretak']: r for r in les('samdata-produktivitet-hf.csv')}
    vent = {}
    for r in les('npr-ventetider-hf.csv'):
        if r['fagomrade'] == 'Somatikk':
            vent[(int(r['aar']), r['behandlingssted'])] = float(r['ventetid_dager'])
    frist = {r['behandlingssted']: r for r in les('hdir-fristbrudd-hf.csv')}
    år_kost = int(next(iter(sam.values()))['aar'])
    år_vent = max(å for å, _ in vent)
    år_frist = int(next(iter(frist.values()))['aar'])
    norge_kost = sum(float(r['kostnad_pasientbehandling_ekskl_pensjon_1000kr']) for r in sam.values()) * 1000 / sum(float(r['drg_poeng']) for r in sam.values())

    hf = []
    for s, n, f in HF:
        r = sam[s]
        hf.append({
            'navn': s, 'region': r['region'],
            'kostnad': float(r['kostnad_pasientbehandling_ekskl_pensjon_1000kr']) * 1000 / float(r['drg_poeng']),
            'drg': float(r['drg_poeng']),
            'ventetid': vent[(år_vent, n)], 'ventetid_for': vent.get((år_vent - 1, n)),
            'fristbrudd': float(frist[f]['andel_fristbrudd']), 'fristbrudd_antall': int(frist[f]['antall_fristbrudd']),
        })
    med = {}
    for h in hf:
        andre = [x for x in hf if x['navn'] != h['navn'] and x['navn'] not in UTENFOR]
        med[h['navn']] = {m: statistics.median(x[m] for x in andre) for m in GRENSE}
    rader, liste = [], []
    for h in hf:
        m = med[h['navn']]
        avvik = {}
        if h['navn'] not in UTENFOR:
            for k, g in GRENSE.items():
                f = h[k] / m[k] - 1
                if k == 'fristbrudd':
                    if h[k] >= m[k] * (1 + g):
                        avvik[k] = 'høyere'
                    elif h[k] <= m[k] * (1 - g):
                        avvik[k] = 'lavere'
                elif abs(f) >= g:
                    avvik[k] = 'høyere' if f > 0 else 'lavere'
        rad = {
            'helseforetak': h['navn'], 'region': h['region'], 'med_i_sammenligningen': h['navn'] not in UTENFOR,
            f'kostnad_per_drg_poeng_{år_kost}_kr': round(h['kostnad']), 'median_andre_kostnad_kr': round(m['kostnad']),
            'kostnad_forskjell_pst': round((h['kostnad'] / m['kostnad'] - 1) * 100, 1), f'drg_poeng_{år_kost}': round(h['drg']),
            f'ventetid_somatikk_{år_vent}_dager': round(h['ventetid'], 1), 'median_andre_ventetid_dager': round(m['ventetid'], 1),
            'ventetid_forskjell_pst': round((h['ventetid'] / m['ventetid'] - 1) * 100, 1),
            f'ventetid_somatikk_{år_vent - 1}_dager': round(h['ventetid_for'], 1) if h['ventetid_for'] else '',
            f'andel_fristbrudd_{år_frist}_pst': round(h['fristbrudd'] * 100, 1), 'median_andre_fristbrudd_pst': round(m['fristbrudd'] * 100, 1),
            f'antall_fristbrudd_{år_frist}': h['fristbrudd_antall'],
            'avvik_kostnad': avvik.get('kostnad', ''), 'avvik_ventetid': avvik.get('ventetid', ''), 'avvik_fristbrudd': avvik.get('fristbrudd', ''),
        }
        rader.append(rad)
        if avvik:
            liste.append((h, m, avvik))
    rader.sort(key=lambda r: -r[f'kostnad_per_drg_poeng_{år_kost}_kr'])
    dyre_lang = [h for h, m, a in liste if a.get('kostnad') == 'høyere' and (a.get('ventetid') == 'høyere' or a.get('fristbrudd') == 'høyere')]
    hoy = sorted((x for x in liste if x[2].get('kostnad') == 'høyere'), key=lambda x: -x[0]['kostnad'] / x[1]['kostnad'])
    lang = sorted((x for x in liste if x[2].get('ventetid') == 'høyere'), key=lambda x: -x[0]['ventetid'] / x[1]['ventetid'])
    tab = lambda r: {'Helseforetak': kort(r['helseforetak']), f'Kr per DRG-poeng {år_kost}': f"{r[f'kostnad_per_drg_poeng_{år_kost}_kr']:,}".replace(',', ' '),
                     f'Ventetid {år_vent} (dager)': str(r[f'ventetid_somatikk_{år_vent}_dager']).replace('.', ','),
                     f'Fristbrudd {år_frist}': prosent(r[f'andel_fristbrudd_{år_frist}_pst'] / 100, 1)}
    topp_k, topp_v = hoy[0], lang[0]
    skriv_funn({
        'id': 'helseforetak',
        'tema': 'Sykehus',
        'tittel': (f"{kort(topp_k[0]['navn'])} bruker {prosent(topp_k[0]['kostnad'] / topp_k[1]['kostnad'] - 1)} mer per gjennomsnittlige sykehusbehandling enn midten av "
                   f"helseforetakene, og pasientene i {kort(topp_v[0]['navn'])} venter {prosent(topp_v[0]['ventetid'] / topp_v[1]['ventetid'] - 1)} lenger"),
        'tall': {'verdi': round(norge_kost), 'enhet': 'kr', 'tekst': f"{round(norge_kost):,} kr per DRG-poeng i landet i {år_kost}".replace(',', ' ')},
        'ingress': (f"En gjennomsnittlig sykehusbehandling (ett DRG-poeng) kostet {round(norge_kost):,} kr i {år_kost}. ".replace(',', ' ') +
                    f"Mellom de {len(HF) - len(UTENFOR)} helseforetakene vi sammenligner, går kostnaden fra {round(min(h['kostnad'] for h in hf if h['navn'] not in UTENFOR)):,} kr i ".replace(',', ' ') +
                    f"{kort(min((h for h in hf if h['navn'] not in UTENFOR), key=lambda h: h['kostnad'])['navn'])} til {round(max(h['kostnad'] for h in hf)):,} kr i ".replace(',', ' ') +
                    f"{kort(max(hf, key=lambda h: h['kostnad'])['navn'])}. {len(liste)} foretak skiller seg tydelig ut på kostnad, ventetid eller fristbrudd. "
                    + (f"{', '.join(kort(h['navn']) for h in dyre_lang[:-1])}{' og ' if len(dyre_lang) > 1 else ''}{kort(dyre_lang[-1]['navn'])} er både dyrere og har lengre ventetid eller flere fristbrudd enn de andre."
                       if dyre_lang else "Ingen av dem er både dyrere og har lengre ventetid.")),
        'hvorfor_viktig': ("Sykehusene er den største enkeltposten i statsbudsjettet. Om et foretak bruker mer per behandling uten at pasientene "
                           "får raskere hjelp, er det et spørsmål om hvordan pengene brukes."),
        'metode': (f"Kostnad per DRG-poeng er SAMDATAs kostnader til pasientbehandling uten pensjon, delt på DRG-poengene for døgn, dag og poliklinikk "
                   f"i {år_kost}, slik Helsedirektoratet regner produktivitet. Ventetid er gjennomsnittlig ventetid til påbegynt helsehjelp i somatikk "
                   f"i {år_vent} fra Norsk pasientregister, for pasienter behandlet av foretaket. Fristbrudd er andelen pasienter i somatikk som startet "
                   f"behandling etter fristen, fra Helsedirektoratets kvalitetsindikator for {år_frist} (siste år publisert). Hvert foretak sammenlignes "
                   f"med midten (medianen) av de {len(HF) - len(UTENFOR) - 1} andre. Avvik: kostnaden minst {round(GRENSE['kostnad'] * 100)} % over eller "
                   f"under, ventetiden minst {round(GRENSE['ventetid'] * 100)} % lengre eller kortere, eller andelen fristbrudd minst {round(GRENSE['fristbrudd'] * 100)} % høyere eller lavere. "
                   "Private ideelle sykehus med avtale er ikke med, fordi de ikke har samme oppgaver."),
        'tabell': [tab(r) for r in rader if r['med_i_sammenligningen']], 'tabell_tittel': 'Alle helseforetakene, dyreste først',
        'kilder': KILDER,
        'forbehold': [
            "DRG-poeng fanger opp hvor tung behandlingen er, men ikke alt. Foretak med lange avstander, mange små sykehus eller mange akutte "
            "pasienter har høyere kostnad uten at de driver dårligere. Helsedirektoratet justerer ikke for dette i tallet vi bruker.",
            "Universitetssykehusene har de tyngste pasientene og mer forskning og utdanning. Forskning er trukket fra kostnadene, men ikke alt "
            "ekstraarbeid med utdanning og beredskap.",
            f"Tallene er ikke fra samme år: kostnad og ventetid er fra {år_kost} og {år_vent}, fristbrudd fra {år_frist}, som er det siste året "
            "Helsedirektoratet har publisert for hvert foretak.",
            "Ventetiden gjelder pasienter som fikk behandling hos foretaket, ikke pasienter som bor der. Pasienter som venter lenge kan velge et annet sykehus.",
            "SAMDATA og fristbruddene er lest av fra Helsedirektoratets offentlige rapporter, som ikke har nedlastbare filer. Tallene vi brukte ligger i CSV-en.",
            "Sunnaas sykehus er et spesialsykehus for rehabilitering. Det er med i tabellen, men ikke i sammenligningen.",
        ],
        'legitime_forklaringer': [
            "Spredt bosetting gir mange små sykehus og vaktlag, og det koster mer per pasient (særlig i Nord-Norge).",
            "Helse Midt-Norge tok i bruk ny pasientjournal (Helseplattformen) i 2022–2023, og det påvirket ventetider og fristbrudd i Helse Møre og Romsdal og St. Olavs hospital.",
            "Foretak som bygger nytt sykehus eller har høye kapitalkostnader får høyere kostnad per behandling i noen år.",
            "Høy kostnad kan gi kortere ventetid. Vi viser alle tre tallene sammen, så man ser om pengene gir raskere hjelp.",
        ],
        'vinkler_for_presse': [
            f"{kort(topp_k[0]['navn'])}: hva forklarer kostnadsnivået, og hva er planen?",
            f"{kort(topp_v[0]['navn'])}: hvorfor venter pasientene lenger enn i andre foretak?",
            "Hvilke foretak har både lav kostnad og kort ventetid, og hva gjør de annerledes?",
        ],
        'etterprov': ("CSV-en har alle tre tallene for hvert foretak. Kostnad per DRG-poeng: åpne SAMDATA-rapporten om produktivitet, fanen "
                      "Grunnlagstall, og del «Kostnader til pasientbehandling ekskl. pensjon» på «DRG-poeng, totalt». Ventetid: årsfilen fra NPR, "
                      "arket «Ventetider_År HF», fagområde Somatikk. Fristbrudd: kvalitetsindikatoren, fanen Tabell."),
        'skript': SKRIPT,
        'hentet': HENTET,
        'aar': {'kostnad': år_kost, 'ventetid': år_vent, 'fristbrudd': år_frist},
        'regel': GRENSE,
    }, rader)
    for h, m, a in liste:
        print(' ', kort(h['navn']), a, round(h['kostnad']), round(m['kostnad']), round(h['ventetid'], 1), round(m['ventetid'], 1), round(h['fristbrudd'] * 100, 1), round(m['fristbrudd'] * 100, 1))


if __name__ == '__main__':
    main()

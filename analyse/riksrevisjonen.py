"""Årsregnskap i staten som Riksrevisjonen ikke har kunnet godkjenne uten merknad, 2019–2025.

Kilde: Riksrevisjonens årlige rapport til Stortinget om regnskapsrevisjon (Dokument 1). Listen over
virksomheter er skrevet av for hånd fra rapportene til data/innsikt/grunnlag/riksrevisjonen-*.csv,
med henvisning til kapittel eller avsnitt for hver rad.

Funn:
  riksrevisjonen-forbehold   Hvor mange årsregnskap som får modifisert revisjonsberetning, og hvem som går igjen

Kjør: python3 -I analyse/riksrevisjonen.py
"""
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, prosent, skriv_funn  # noqa: E402

SKRIPT = 'analyse/riksrevisjonen.py'
DEP = {'AID': 'Arbeids- og inkluderingsdepartementet', 'FD': 'Forsvarsdepartementet', 'FIN': 'Finansdepartementet',
       'HOD': 'Helse- og omsorgsdepartementet', 'JD': 'Justis- og beredskapsdepartementet',
       'KLD': 'Klima- og miljødepartementet', 'KDD': 'Kommunal- og distriktsdepartementet',
       'KUD': 'Kultur- og likestillingsdepartementet', 'KD': 'Kunnskapsdepartementet',
       'LMD': 'Landbruks- og matdepartementet', 'NFD': 'Nærings- og fiskeridepartementet',
       'SD': 'Samferdselsdepartementet'}
KILDER = [
    {'tittel': 'Riksrevisjonen: Dokument 1 (2020–2021), revisjonen av 2019', 'url': 'https://stortinget.no/globalassets/pdf/dokumentserien/2020-2021/dok1-202021.pdf'},
    {'tittel': 'Riksrevisjonen: Dokument 1 (2021–2022), revisjonen av 2020', 'url': 'https://stortinget.no/globalassets/pdf/dokumentserien/2021-2022/dok1-202122.pdf'},
    {'tittel': 'Riksrevisjonen: Dokument 1 (2022–2023), revisjonen av 2021', 'url': 'https://stortinget.no/globalassets/pdf/dokumentserien/2022-2023/dok1-202223.pdf'},
    {'tittel': 'Riksrevisjonen: Dokument 1 (2023–2024), revisjonen av 2022', 'url': 'https://stortinget.no/globalassets/pdf/dokumentserien/2023-2024/dok1-202324.pdf'},
    {'tittel': 'Riksrevisjonen: Dokument 1 (2024–2025), revisjonen av 2023 (tabell 11 viser 2019–2023 per departement)', 'url': 'https://stortinget.no/globalassets/pdf/dokumentserien/2024-2025/dok1-202425.pdf'},
    {'tittel': 'Riksrevisjonen: Årlig rapport til Stortinget om regnskapsrevisjon 2024 (11.11.2025)', 'url': 'https://www.riksrevisjonen.no/rapporter-mappe/no-2025-2026/arlig-rapport-til-stortinget-om-regnskapsrevisjon-2024/'},
    {'tittel': 'Riksrevisjonen: Årlig rapport til Stortinget om regnskapsrevisjon 2025 (10.11.2026)', 'url': 'https://www.riksrevisjonen.no/rapporter-mappe/no-2026-2027/arlig-rapport-til-stortinget-om-regnskapsrevisjon-2025/'},
]


def komma(v: float) -> str:
    return f'{v:.1f}'.replace('.', ',')


def main():
    rader = les('riksrevisjonen-modifiserte-beretninger.csv')
    totalt = {int(r['regnskapsaar']): int(r['reviderte_arsregnskap']) for r in les('riksrevisjonen-reviderte-regnskap.csv')}
    år = sorted(totalt)
    per_år = Counter(int(r['regnskapsaar']) for r in rader)
    fd = Counter(int(r['regnskapsaar']) for r in rader if r['departement'] == 'FD')
    ikke_uttale = Counter(int(r['regnskapsaar']) for r in rader if r['type'] == 'kan ikke uttale seg')
    år_per_virk = defaultdict(list)
    dep_per_virk = {}
    for r in rader:
        år_per_virk[r['virksomhet']].append(int(r['regnskapsaar']))
        dep_per_virk[r['virksomhet']] = r['departement']
    igjen = sorted(((v, sorted(å)) for v, å in år_per_virk.items() if len(å) >= 2), key=lambda x: (-len(x[1]), x[0]))
    første, siste = år[0], år[-1]
    snitt_før = sum(per_år[å] for å in år[:3]) / 3
    snitt_etter = sum(per_år[å] for å in år[-3:]) / 3
    forsvaret = len(år_per_virk['Forsvaret'])
    tre_på_rad = [v for v, å in igjen if all(x in å for x in år[-3:])]
    assert per_år[siste] == 9 and per_år[siste - 1] == 10, 'Tallene for 2024 og 2025 er sjekket mot Riksrevisjonens sider'

    tab = [{'Regnskapsår': str(å), 'Reviderte årsregnskap': str(totalt[å]), 'Med forbehold eller uten konklusjon': str(per_år[å]),
            'Andel': prosent(per_år[å] / totalt[å], 1), 'Herav Forsvarsdepartementets område': str(fd[å])} for å in år]
    tab_igjen = [{'Virksomhet': v, 'Departement': DEP[dep_per_virk[v]], 'Antall år': str(len(å)), 'År': ', '.join(map(str, å))} for v, å in igjen]
    skriv_funn({
        'id': 'riksrevisjonen-forbehold',
        'tema': 'Kontroll',
        'tittel': (f"Riksrevisjonen godkjente ikke {per_år[siste]} statlige årsregnskap uten forbehold for {siste}, mot {per_år[første]} for {første}. "
                   f"{fd[siste]} av dem er under Forsvarsdepartementet"),
        'tall': {'verdi': per_år[siste], 'enhet': 'årsregnskap', 'tekst': f"{per_år[siste]} av {totalt[siste]} årsregnskap for {siste}"},
        'ingress': (f"Riksrevisjonen reviderer hvert år rundt {min(totalt.values())}–{max(totalt.values())} årsregnskap i staten. Nesten alle "
                    f"er uten vesentlige feil. Men antallet som får revisjonsberetning med forbehold, eller der Riksrevisjonen ikke kan "
                    f"uttale seg i det hele tatt, har økt: fra {per_år[første]} for både {første} og {første + 1} til {per_år[siste - 1]} for {siste - 1} "
                    f"og {per_år[siste]} for {siste}. I snitt var det {komma(snitt_før)} i året for {år[0]}–{år[2]} og {komma(snitt_etter)} for "
                    f"{år[-3]}–{år[-1]}." +
                    f" Forsvaret har fått forbehold for {forsvaret} av de {len(år)} regnskapsårene. For {siste} gjelder {fd[siste]} av "
                    f"{per_år[siste]} saker Forsvarsdepartementets område: Forsvaret, Forsvarsbygg, Forsvarsmateriell og Forsvarets "
                    f"forskningsinstitutt. {len(tre_på_rad)} virksomheter har fått merknad tre år på rad: {', '.join(tre_på_rad[:-1])} og {tre_på_rad[-1]}."),
        'hvorfor_viktig': ("Regnskapene er grunnlaget for at Stortinget kan kontrollere at pengene brukes slik det er vedtatt. Når samme "
                           "virksomhet får forbehold flere år på rad, kan det tyde på at problemene ikke er løst. For {0} skriver "
                           "Riksrevisjonen også at det er usikkerhet om vesentlige beløp i statsregnskapet, knyttet til Nav, Forsvarsbygg "
                           "og Skatteetaten.").format(siste),
        'metode': ("For 2019–2023 har vi talt virksomhetene som er navngitt i kapitlet om finansiell revisjon i hvert års Dokument 1, "
                   "og kontrollert mot Riksrevisjonens tabell over årsregnskap med vesentlige feil og mangler (tabell 11 i "
                   "Dokument 1 (2024–2025)). I tillegg teller vi "
                   "forbeholdet om Forsvarets regnskap for 2021, som Riksrevisjonen tok fordi revisjonen ikke kunne gjennomføres fullt "
                   "ut under pandemien. For 2024 og 2025 bruker vi listene i de årlige rapportene. Både «revisjonsberetning med "
                   "forbehold» og «kan ikke uttale oss» er talt med. Hver rad i grunnlaget har kilde og kapittel."),
        'tabell': tab, 'tabell_tittel': 'Årsregnskap med forbehold eller uten konklusjon per år',
        'tabell_under': tab_igjen, 'tabell_under_tittel': 'Virksomheter som har fått forbehold to år eller mer',
        'serie': {'aar': år, 'modifiserte': [per_år[å] for å in år], 'herav_forsvar': [fd[å] for å in år],
                  'herav_kan_ikke_uttale_seg': [ikke_uttale[å] for å in år], 'reviderte': [totalt[å] for å in år]},
        'kilder': KILDER,
        'forbehold': [
            "Et forbehold gjelder bestemte poster i regnskapet, ikke hele regnskapet. Det betyr ikke at penger er borte eller misbrukt.",
            "Tallene er hentet for hånd fra rapporter med ulikt format. Tabell 11 i Dokument 1 (2024–2025) har en summerad for 2022 "
            "som viser 5, mens departementstallene i samme tabell summerer til 6. Vi har talt virksomhetene som er navngitt i Dokument 1 (2023–2024), som er 5.",
            "Vi har ikke undersøkt om Riksrevisjonens revisjonsmetode er endret i perioden. Legger revisjonen mer vekt på for "
            "eksempel kontroll av IT-systemer enn før, kan noe av økningen skyldes strengere revisjon og ikke dårligere regnskap.",
            "Antallet er lite, så ett eller to regnskap fra eller til gir store prosentvise utslag.",
        ],
        'legitime_forklaringer': [
            "Forsvarssektoren har fått mye større budsjetter og flere store anskaffelser på kort tid, noe som gir mer press på økonomifunksjonen.",
            "Omorganiseringer og nye IT-systemer (for eksempel nye lager- og økonomisystemer) gir ofte feil i overgangsåret.",
            "Pandemien gjorde det umulig å revidere graderte opplysninger i Forsvaret fullt ut i 2020 og 2021.",
            "Flere forbehold gjelder statlige regnskapsstandarder (periodisering, varelager, avsetninger) som ikke påvirker hva som er brukt av bevilgningen.",
        ],
        'vinkler_for_presse': [
            "Forsvaret har fått forbehold nesten hvert år siden 2019. Hva har departementet gjort, og hva sier de om når det blir løst?",
            "Fire av ni saker for 2025 er under Forsvarsdepartementet samtidig som forsvarsbudsjettet vokser kraftig. Har økonomistyringen holdt tritt?",
            "Nav og Skatteetaten: Riksrevisjonen kan ikke bekrefte store utbetalinger og innbetalinger på grunn av svak kontroll i IT-systemene. Hvem har ansvaret?",
            "Forsvarsbygg og Havforskningsinstituttet har fått forbehold tre år på rad, Folkehelseinstituttet tre av de fire siste årene. Hva er gjort?",
        ],
        'etterprov': ("CSV-en har én rad per årsregnskap med kilde og kapittel. Åpne Dokument 1 for året (lenkene under) og les "
                      "kapitlet om finansiell revisjon, eller sidene om regnskapsrevisjon 2024 og 2025 på riksrevisjonen.no."),
        'lenker': [{'tittel': 'Riksrevisjonens rapporter', 'url': 'https://www.riksrevisjonen.no/rapporter/'}],
        'skript': SKRIPT,
    }, [{**r, 'reviderte_arsregnskap_samme_aar': totalt[int(r['regnskapsaar'])]} for r in sorted(rader, key=lambda r: (r['regnskapsaar'], r['departement'], r['virksomhet']))])


if __name__ == '__main__':
    main()

# Mottakerregisteret

Én profil per organisasjonsnummer, med alt mottakeren får fra det offentlige, årsregnskapet og nøkkeltall sammenlignet med like aktører. Profilen er nederste nivå i pengestrømmen (`#o-<orgnr>`), og oversikten ligger på siden «Effektivitet og avvik» (`#mottakere`).

## Pipeline

| Steg | Fil | Hva |
|---|---|---|
| Hent | `scripts/fetch-brreg-mottakere.ts` (`npm run data:brreg`, etter `data:build`) | Kommunenummer → org.nr., org.nr. for mottakere i strømmen (eksakt navnetreff, `data/seed/mottaker-orgnr.csv`), enhetsopplysninger og årsregnskap fra Brønnøysund, næringsnavn fra SSB. Lagres i `data/seed/brreg/`. |
| Samle | `scripts/mottakere-strommer.ts` | Alle pengestrømmer per org.nr. |
| Bygg | `scripts/build-mottakere.ts` (del av `data:build`) | Profiler, nøkkeltall, avvik og kontroller. Skriver `public/data/mottakere/indeks.json` og 100 profilfiler (`00.json`–`99.json`, etter de to siste sifrene i org.nr.). |

## Strømmer

Beløp av ulik art summeres aldri sammen:

- **aar**: penger for ett år. Bevilgninger og beregnede andeler av poster i budsjettstrømmen (2026), tilskudd fra tilskudd.no, Kulturdirektoratet og Landbruksdirektoratet, og støtte fra Støtteregisteret.
- **aar, navngitte tilskudd**: teatre, orkestre, museer, festivaler, organisasjoner og skoler som har eget beløp i Prop. 1 S (2025–2026) fra Kultur- og likestillingsdepartementet (vedlegg 2) og Kunnskapsdepartementet (kap. 224, 225, 227 og 228). Tatt inn i `data/seed/navngitte-tilskudd-2026.csv` og lagt inn i budsjettstrømmen som ledd under posten (`scripts/build-graph.ts`, steg 5n). Bare poster der de navngitte dekker minst halvparten av posten er med. Er summen større enn postens saldert beløp, skaleres beløpene ned. Navn uten eksakt treff i Enhetsregisteret er koblet for hånd og merket «manuelt kontrollert» i `mottaker-orgnr.csv`; korte navn som kan bety flere enheter står uten org.nr.
- **aar, egne kapitler**: statlige virksomheter i statsregnskapet (DFØ) som har et eget kapittel, får postene 01–49 i kapitlet (drift og investeringer) som bevilgning. Tilskuddsposter (50 og over) går videre til andre og er ikke med. Kapitler som deles av flere virksomheter (for eksempel statsforvalterne) er hoppet over, og virksomheter som allerede får en bevilgning i strømmen, beholder den. Forsvarsmateriell står med kap. 1633 i rådataene og er koblet til kap. 1760 for hånd.
- **kontrakt**: tildelt kontraktsverdi fra TED siden november 2023, per innkjøper. 367 kommuner og fylkeskommuner er med (Herøy og Våler mangler fordi to kommuner har samme navn), og 71 statlige innkjøpere, også statlige selskaper som Vy, Avinor, NRK og Enova. Felles anskaffelser der flere kommuner står som innkjøper telles som delte. Totalen per leverandør teller felles anskaffelser én gang. Ikke utbetalt.
- **skatt**: skattefordeler i Støtteregisteret. Vises, men telles ikke med.

Fordelinger i strømmen som er laget fra en mottakerliste (`kultur`, `tilskudd-fordeling`, `landbruk-fordeling`) erstattes av selve listen, så de samme pengene ikke telles to ganger. Prosjektkontrakter vises som lenker, ikke i summene.

## Treet videre ned

`indeks.under` har mottakerne under hver node som ikke er ledd i budsjettstrømmen: leverandørene til en innkjøper (kontrakter) og mottakerne av tilskudd og støtte fra en giver (årlige beløp). Er giveren selv en mottaker i strømmen (Enova, en fylkeskommune), henger mottakerne også under den noden. I strømmen vises de til høyre for en node uten flere ledd, og en drifts- eller investeringspost viser kapitlets leverandører. Når kontraktsverdiene til sammen er mer enn nodens beløp, viser bredden bare fordelingen, mens beløpene som står er de faktiske.

## Nøkkeltall og sammenligning

Metode for hvert nøkkeltall står i `meta.metode` i indeksen og vises på siden. Selskapsregnskapet brukes (ikke konsern), fordi antall ansatte gjelder den juridiske enheten. Sammenligningsgruppen er de andre mottakerne i samme næring (to sifre i SN2007), med minst 8 i gruppen. Gruppen er bare virksomheter som får offentlige penger.

I `indeks.json` sier `aarBeregnet` at minst halvparten av `aarSum` er en beregnet andel (en post fordelt etter en nøkkel, for eksempel kjøp av persontog fordelt på togoperatørene), ikke et oppgitt beløp. `offSum` og `offAar` er beløpet og året som `offAndel` bygger på (regnskapsåret, eller nærmeste år med strømmer). Nye felt legges til bakerst i `felt`.

### Private skoler og høyskoler

Kap. 228 post 70 (private grunnskoler) fordeles på skoleeierne etter elevtallet i Nasjonalt skoleregister (`scripts/fetch-privatskoler.ts`, `data/seed/privatskoler.json`). Tilskuddet per elev er høyere for små skoler og varierer med kommunen, så beløpet per skoleeier er et anslag og merkes som beregnet. NSR har ikke elevtall for de fleste private videregående skolene, så post 71 er ikke fordelt. Kap. 260 post 70 (private høyskoler) fordeles etter statstilskuddet fra KD til drift som hver høyskole har ført i note 1 i årsregnskapet (DBH tabell 703, `scripts/fetch-private-hoyskoler.ts`). De 15 høyskolene som rapporterer, fikk til sammen 2,32 mrd. kr i 2025, nesten hele posten.

### Pristilskudd og integreringstilskudd

Kap. 1150 post 73 (pristilskudd) fordeles etter Landbruksdirektoratets åpne data om pristilskudd til industriforetak (`scripts/fetch-pristilskudd.ts`, `data/seed/pristilskudd-YYYY.json`): frakttilskudd, matkorntilskudd og prisnedskriving av korn per foretak. Det er om lag en tredjedel av posten i statsregnskapet. Resten er distrikts-, grunn- og kvalitetstilskudd som går gjennom meieriene og slakteriene til produsentene, og som ikke er publisert per mottaker. Den står som en egen node.

Kap. 671 post 60 og 61 og kap. 672 post 60 (integreringstilskudd, tilskudd for enslige mindreårige og tilskudd til opplæring i norsk og samfunnskunnskap) fordeles på kommunene etter hva IMDi oppgir at hver kommune fikk utbetalt (`data/seed/imdi-tilskudd-YYYY.json`). IMDi har ikke et åpent API for tallene. De er lest av statistikksiden «Tilskudd fra IMDi, per tilskuddsordning» for hver kommune, i tabellvisning, og en ny fil lages på samme måte.

Kap. 760 post 63 (investeringstilskudd til heldøgns omsorgsplasser) fordeles på kommunene etter hva Husbanken utbetalte til hver kommune i 2025 (`data/seed/husbanken-investeringstilskudd-2025.json`, 76 kommuner, 1,32 mrd. kr). Tallene kommer fra Husbankens statistikkbank (Qlik), med samme utvalg som de åpne datasettene: `VirkemiddelKode = INVTILSKUDD`, `TypeTilstand = Utbetaling`, `ErINVUtbetaling = 1` og `År = 2025`, summert per `KommuneNr`. Tilskuddet betales ut når et prosjekt er ferdig, så fordelingen skifter mye fra år til år. Statsregnskapet viser 2,67 mrd. kr på posten i 2025, mer enn statistikkbanken teller som utbetalt. Bare fordelingen brukes, ikke beløpene.

Kap. 1420 post 74 (CO2-kompensasjon) fordeles på foretakene etter Miljødirektoratets regneark «Tidligere mottakere av CO2-kompensasjon» (`scripts/fetch-co2-kompensasjon.ts`, `data/seed/co2-kompensasjon.json`). Regnearket har kompensasjon per anlegg og støtteår, og støtteåret betales ut året etter, så budsjettet for 2026 tilsvarer støtteår 2025 (7 252 mill. kr, samme som posten). Anleggene står ofte med org.nr. til underenheten. Skriptet slår opp foretaket som eier anlegget i Enhetsregisteret, og byggingen summerer per foretak.

Kap. 1150 post 50 (tilskudd til Landbrukets utviklingsfond) fordeles på ordningene i fondet etter tabell 3.4 i fondets årsrapport for 2025 (`data/seed/luf-2025.json`, lest av PDF-en). Hver ordning står med forvalteren (Innovasjon Norge, Landbruksdirektoratet, fylkeskommunene, statsforvalterne), som fordeler pengene videre til søkerne. Stiftelsen Norsk Mat er selv mottaker og har org.nr.

Kap. 732 post 82 (investeringslån til sykehusbygg) deles på prosjektene slik oppdragsdokumentene for 2026 til de fire regionale helseforetakene lister dem (`data/seed/sykehuslan-2026.json`). Beløpene er de faktiske tildelingene for budsjettåret, ikke beregnet. Summen er lik posten, og byggingen feiler hvis den ikke er det. Prosjektene har ikke egen profil, fordi lånet gis til det regionale helseforetaket og skal betales tilbake.

Kap. 919 post 60 (Havbruksfondet) fordeles på kommunene og fylkeskommunene etter Fiskeridirektoratets utbetalingsoversikt for 2025 (`scripts/fetch-havbruksfondet.ts`, `data/seed/havbruksfondet-2025.json`): 143 kommuner og 8 fylkeskommuner, 1 409,9 mill. kr, samme som posten i statsregnskapet for 2025. Skriptet finner det nyeste regnearket på Havbruksfondet-siden og sjekker at summen av radene er lik totalen.

### Lederlønn fra årsregnskapet

Regnskapsloven krever at noten om lønnskostnader oppgir godtgjørelsen til daglig leder. Brønnøysundregistrene gir ut en kopi av hvert innsendt årsregnskap som PDF (`https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{år}`). `innhenter/lederlonn_regnskap.py` tar mottakerne som får mest offentlige penger, henter siste årsregnskap og finner lønnslinjen under overskriften om daglig leder. Skannede PDF-er leses med tesseract (norsk). Pensjon og annen godtgjørelse tas med når de står i samme tabell. Hvert tall lagres med linjen og sidetallet det er lest fra, og vises under «Slik er det regnet», så det kan sjekkes mot PDF-en. Linjer som ikke kan tolkes sikkert, lagres som «ikke funnet». Et tall forkastes når det ligner hele lønnskostnaden (over halvparten av den, eller omtrent lik den målt i 1 000 kr), og når det er under 450 000 kr, fordi så lave tall oftest er feillest tekst, deltid eller del av året. Bare toppledere som satt hele året, brukes i nøkkeltallene. `innhenter/tests/test_lederlonn_regnskap.py` tester tolkningen. Tall fra lederlønnsdataene i `data/lederlonn/lederlonn.json` (primærkilder) går foran.

```
python3 -I innhenter/lederlonn_regnskap.py --antall 600   # krever poppler og tesseract-ocr-nor
```

### Ideelle organisasjoner: hva pengene brukes til

Ideelle organisasjoner (Røde Kors, Norsk Folkehjelp, Flyktninghjelpen osv.) fører et aktivitetsregnskap etter regnskapsstandarden for ideelle organisasjoner. Regnskapsregisterets API gir ikke ut disse tallene, men kopien av årsregnskapet har en standard oppstilling fra Brønnøysundregistrene på de første sidene. `innhenter/ideelt_regnskap.py` leser den med OCR og ordenes plassering (tesseract tsv), så tallene havner i riktig årskolonne, og lagrer anskaffede midler (offentlige tilskudd, innsamlede midler, medlemsinntekter osv.) og forbrukte midler (formålet, anskaffelse av midler, administrasjon) i `data/seed/ideelt-regnskap.json`. Et regnskap lagres bare når delene går opp i «Sum forbrukte midler»; en linje som ikke har eget felt i oppstillingen, kan være opptil 5 % og lagres som «annet». Profilen viser andelene, med plassering blant de andre ideelle organisasjonene, og lenke til PDF-en og siden tallene er lest fra. Organisasjonene fordeler selv kostnadene mellom formål og administrasjon, så tallene er ikke helt sammenlignbare.

Har organisasjonen ingen egen linje for kostnader til å skaffe midler, regnes den som null i kontrollen og vises ikke. Noen organisasjoner (Nasjonalforeningen, Right To Play) har sin egen oppstilling med inntekter og kostnader i stedet for Brønnøysunds skjema. Da leses hver kostnadslinje mellom «Sum inntekter» og «Sum kostnader» som en post (`egen_oppstilling`). Linjene må gå opp i summen. Linjer om innsamling eller anskaffelse regnes som kostnad til å skaffe midler, linjer om administrasjon som administrasjon, og resten som formålet. Postene vises i profilen og til høyre i flytdiagrammet med navnet de har i årsregnskapet.

```
python3 -I innhenter/ideelt_regnskap.py --antall 200   # krever poppler og tesseract-ocr-nor
```

### Flytdiagrammet på mottakersiden

Til venstre står hvor pengene kom fra. Til høyre står hvor de går videre: mottakerne av tilskudd og støtte eller leverandørene når mottakeren selv gir eller kjøper (Enova, Nav), ellers aktivitetsregnskapet (ideelle organisasjoner) eller lønn, andre kostnader og driftsresultat fra selskapsregnskapet. Statlige virksomheter uten årsregnskap viser driftsutgiftene siste år etter art i statsregnskapet fra DFØ: lønn, konsulenter (artskonto 670, 672 og 673), IKT-konsulenter (671), innleid arbeidskraft og resten av driften. Bredden til høyre er fordelingen av mottakerens egne penger lagt på det offentlige beløpet til venstre; beløpene som står, er de faktiske (`pengeneUt` i `src/mottakere.ts`).

Begge sider kan deles opp på flere måter, valgt med knapper over diagrammet og lagret i adressen. Til venstre (`?fordelt=`): giver (standard), type (tilskudd, bevilgning, kontrakter med staten eller kommuner og så videre), stat eller kommune, og år, der kontrakter står samlet fordi de gjelder flere år. Til høyre (`?videre=`): mottakere videre, leverandører og regnskapsposter, når mottakeren har mer enn én av dem. En knapp vises bare når den gir en annen oppdeling enn de andre (`fraDims` og `videreDims`). Summen til venstre er den samme uansett oppdeling.

## Avviksregler

Seks faste regler (`REGLER` i `build-mottakere.ts`), hver med terskel og mulige forklaringer. Andeler over 150 % av inntektene (penger som videreformidles eller forvaltes, som Petoro) brukes ikke i reglene. Et avvik er et utgangspunkt for spørsmål, ikke en konklusjon.

## Kjente begrensninger

- Regnskapsregisteret gir de tre siste årene. Kommuner, fylkeskommuner og statlige etater leverer ikke årsregnskap dit; statlige etater har tall fra statsregnskapet (DFØ) i stedet.
- Antall ansatte i Enhetsregisteret er et øyeblikksbilde og kan avvike fra årsverk.
- Mottakerlistene har topplister per ordning (60–300 mottakere), ikke alle små mottakere.
- 19 mottakere i strømmen fant ikke ett sikkert treff i Enhetsregisteret (se `metode` i `mottaker-orgnr.csv`).
- Lesbare adresser: hver mottaker har `slug` (navnet uten selskapsform, med org.nr. lagt til ved navnelikhet) i indeksen og i profilen.

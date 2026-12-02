# Innsikt: mønstre i offentlig pengebruk

Denne siden lages automatisk av `analyse/bygg.py` fra filene i `data/innsikt/`. Ikke rediger den for hånd.

Hvert funn er et spørsmål verdt å stille, ikke en konklusjon. Alle funn har metode, kilder, forbehold og mulige
legitime forklaringer, og radene bak hvert tall kan lastes ned som CSV. Analysene leser bare filer i
`data/innsikt/grunnlag/`, som er hentet fra offentlige kilder med skriptene `analyse/hent_*.py`.

## Slik etterprøver du

```bash
npm run innsikt:fetch   # henter grunnlaget på nytt fra DFØ, SSB, TED og Enhetsregisteret
npm run innsikt         # kjører analysene og skriver data/innsikt/*.json, *.csv og denne siden
npm test                # kontrollerer at hvert funn har kilder, metode, forbehold og CSV
```

Stabile adresser på nettsiden: `data/innsikt/index.json`, `data/innsikt/<id>.json` og `data/innsikt/<id>.csv`.

## Funn

- [Forsvarsmateriell når terskelen i alle fire indikatorene: konsulentvekst, ett tilbud, lønnsvekst og direkte kjøp](#flere-signaler)
- [12 regelstyrte ordninger kostet mer enn Stortinget vedtok i desember, hvert eneste år 2021–2025](#overslag-samme-retning)
- [14 utgiftsposter brukte mer enn Stortinget bevilget i minst to av årene 2021–2025](#brukt-mer-enn-bevilget)
- [34,4 mrd kr av bevilgningene for 2025 ble ikke brukt og er overført til 2026, det høyeste på minst seks år](#ubrukt-overfort)
- [5 budsjettkapitler brukte minst 10 % mindre enn Stortinget vedtok, fem år på rad](#brukt-mindre-enn-vedtatt)
- [Nesten hver femte offentlige kontrakt over EØS-terskelen fikk bare ett tilbud](#ett-tilbud)
- [Offentlige oppdragsgivere varslet 860 kjøp uten konkurranse over EØS-terskelen i 2024–2025](#uten-konkurranse)
- [I enkelte markeder vinner én leverandør nesten halvparten av de offentlige konkurransene](#dominerende-leverandorer)
- [9 leverandører vant minst 5 offentlige kontrakter som eneste tilbyder i 2024–2025, hos minst 3 ulike oppdragsgivere](#eneste-tilbyder)
- [Lønnskostnadene i staten har vokst 9 % mer enn lønnsveksten siden 2021, og 58 % av økningen er i forsvarssektoren](#staten-vokser)
- [Statens konsulentkjøp har falt 5 % i faste kroner siden 2021, mens Forsvarsmateriell har mer enn tredoblet sine](#konsulenter-staten)
- [Riksrevisjonen godkjente ikke 9 statlige årsregnskap uten forbehold for 2025, mot 1 for 2019. 4 av dem er under Forsvarsdepartementet](#riksrevisjonen-forbehold)
- [195 av 357 kommuner skiller seg tydelig ut fra like kommuner på minst ett tjenesteområde](#kommuner-kostra)
- [Finnmarkssykehuset bruker 55 % mer per gjennomsnittlige sykehusbehandling enn midten av helseforetakene, og pasientene i Helse Møre og Romsdal venter 34 % lenger](#helseforetak)
- [Universitetet i Tromsø - Norges arktiske universitet og Norges miljø- og biovitenskapelige universitet koster minst 36 % mer enn studiepoengene og forskningen deres tilsier, før det er tatt hensyn til fagene](#universiteter)
- [Oppklarte saker tok 128 dager i Agder politidistrikt, mot 94 i midten av distriktene. Finnmark bruker mest per anmeldt lovbrudd, men oppklarer også mest](#politidistrikter)
- [2 tingretter bruker minst 30 % lengre tid enn de andre på samme type saker, to år på rad. I Hordaland tok straffesaker med meddommere 5,3 måneder, mot 2,8 i midten](#tingretter)
- [Kommuner som bruker mer på skolen, løfter ikke elevene mer. I 5 kommuner som bruker minst 10 % mer enn like kommuner, får elevene lavere karakterer enn bakgrunnen tilsier, to perioder på rad](#grunnskole)
- [28 kommuner betaler minst 25 % mer per sykehjemsplass enn like kommuner. I 5 av dem får beboerne likevel ikke mer tid med lege eller fysioterapeut](#sykehjem)
- [I 15 av 19 kommuner der en plass i kommunal barnehage koster minst 20 % mer enn i like kommuner, har barna flere voksne rundt seg. I 4 har de ikke det](#barnehage)

<a id="flere-signaler"></a>
### Forsvarsmateriell når terskelen i alle fire indikatorene: konsulentvekst, ett tilbud, lønnsvekst og direkte kjøp

**5 virksomheter med minst to signaler**

Hver analyse for seg viser en liste. Når vi legger dem oppå hverandre, skiller Forsvarsmateriell seg ut: konsulentkjøpene gikk fra 388 mill kr til 1,3 mrd kr, 23 av 43 delkontrakter fikk bare ett tilbud, lønnskostnadene økte 20 % ut over lønnsveksten, og virksomheten varslet 12 direkte tildelinger. I alt 5 virksomheter når terskelen i minst to av de fire analysene. Uavhengig av dette fikk Forsvarsmateriell revisjonsberetning med forbehold fra Riksrevisjonen for 2025, fordi Riksrevisjonen ikke kunne konkludere på at leverandørgjeld (1,4 mrd. kr) og annen kortsiktig gjeld (1,3 mrd. kr) var uten feil.

*Hvorfor det betyr noe:* Ett signal kan ha mange forklaringer. Når flere peker på samme virksomhet, er det et naturlig sted for Stortinget, Riksrevisjonen og pressen å stille spørsmål om styring og kapasitet.

**Virksomheter med minst to signaler**

| Virksomhet | Signaler | Konsulentkjøp 2021 til 2025 | Ett tilbud | Lønn ut over lønnsvekst | Direkte tildelinger |
|---|---|---|---|---|---|
| Forsvarsmateriell | Konsulentkjøp, Ett tilbud, Lønnsvekst, Direkte tildeling | 388 mill kr til 1,3 mrd kr | 23 av 43 | 20 % | 12 |
| Miljødirektoratet | Ett tilbud, Direkte tildeling | – | 13 av 34 | – | 16 |
| NTNU | Ett tilbud, Direkte tildeling | – | 24 av 78 | – | 10 |
| Norges vassdrags- og energidirektorat (NVE) | Konsulentkjøp, Lønnsvekst | 164 mill kr til 316 mill kr | – | 27 % | – |
| Oslo Universitetssykehus HF (hovedenhet) | Ett tilbud, Direkte tildeling | – | 16 av 31 | – | 38 |

**Metode.** Virksomheter markeres når de når en fast terskel i minst to av fire indikatorer: konsulentkjøp økt minst 50 % i faste kroner 2021–2025 (fra minst 50 mill. kr), minst 30 % av delkontraktene med ett tilbud (minst 25 delkontrakter), lønnskostnader økt minst 20 % ut over lønnsveksten (fra minst 200 mill. kr) og minst 10 intensjonskunngjøringer om direkte tildeling. Koblingen er på organisasjonsnummer. Tersklene er satt før vi så resultatet og er like for alle.

**Forbehold.**

- Indikatorene måler ulike ting og er ikke en samlet vurdering av hvor godt virksomheten drives.
- Mange forsvarsanskaffelser er unntatt EØS-reglene og kunngjøres ikke i TED, så konkurranseindikatorene dekker bare en del av innkjøpene.
- Helseforetak, universiteter og andre som ikke fører regnskap direkte mot bevilgningen, er bare med i konkurranseindikatorene.

**Mulige legitime forklaringer.**

- Stortinget har vedtatt en rask opptrapping av forsvaret. Forsvarsmateriell skal anskaffe langt mer enn før, i et marked med få leverandører.
- Spesialisert utstyr og forsvarsmateriell har ofte bare én eller noen få mulige leverandører i verden.
- Midlertidig innleie av kompetanse kan være nødvendig mens egen organisasjon bygges opp.

**Tips til journalister.**

- Hva er planen for å bygge egen kapasitet i Forsvarsmateriell, og hvor mye av konsulentbruken er knyttet til opptrappingen?
- Hvilke konkurranser fikk bare ett tilbud, og hvorfor? Filtrer grunnlaget på oppdragsgiverens organisasjonsnummer.
- Sammenlign med Riksrevisjonens tidligere undersøkelser av materiellinvesteringer i forsvarssektoren.

**Slik etterprøver du.** CSV-en har én rad per virksomhet med minst ett signal og tallene bak. Hvert tall kan følges tilbake til CSV-en for funnet det kommer fra (konsulenter-staten, ett-tilbud, staten-vokser og uten-konkurranse).

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2022-04/Raadata%20202112%20bevilgningsregnskap.xlsx)
- [DFØ, statsregnskapet desember 2022: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2023-02/Raadata%20202212%20bevilgningsregnskap.xlsx)
- … og 6 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/flere-signaler.csv`](../data/innsikt/flere-signaler.csv) · Skript: [`analyse/profiler.py`](../analyse/profiler.py) · Grunnlag hentet 2026-12-01

<a id="overslag-samme-retning"></a>
### 12 regelstyrte ordninger kostet mer enn Stortinget vedtok i desember, hvert eneste år 2021–2025

**12 av 87 ordninger over vedtatt alle fem år, 10 under alle fem år**

For regelstyrte ordninger som trygd og stønader vedtar Stortinget et anslag (overslagsbevilgning). Av 87 slike poster som fantes alle fem årene, endte 12 over anslaget hvert år og 10 under hvert år. Hvis bommene var tilfeldige, ville vi ventet rundt 3 i hver gruppe. Størst er arbeidsavklaringspenger: 12,7 mrd kr mer enn vedtatt over fem år. Til sammen ble de 12 ordningene 25,5 mrd kr dyrere enn vedtatt, mens de 10 som alltid lå under brukte 1,2 mrd kr mindre. For alle de 12 ordningene la Stortinget til minst halvparten av merbehovet underveis i året, i revidert budsjett eller nysalderingen.

*Hvorfor det betyr noe:* Når et anslag bommer i samme retning år etter år, er det et tegn på at forutsetningene bak det kan ha en skjevhet. Det påvirker hvor mye handlingsrom Stortinget tror det har når budsjettet vedtas.

**Over vedtatt alle fem år (største)**

| Ordning | Kap./post | Mer enn vedtatt, 2021–2025 | Avvik per år |
|---|---|---|---|
| Arbeidsavklaringspenger | 2651.70 | 12,7 mrd kr | 2,8 % til 13 % |
| Regionale helseforetak: Laboratorie- og radiologiske undersøkelser | 732.77 | 3,2 mrd kr | 9,9 % til 36 % |
| Bolig- og bomiljøtiltak: Bostøtte | 581.70 | 2,9 mrd kr | 0,9 % til 45 % |
| Sykepenger: Pleie-, opplærings- og omsorgspenger mv. | 2650.72 | 2,4 mrd kr | 10 % til 48 % |
| Regionale helseforetak: Kompensasjon for merverdiavgift | 732.80 | 2,2 mrd kr | 1,8 % til 10 % |
| Tilskudd til private skoler mv.: Private grunnskoler | 228.70 | 785 mill kr | 1,3 % til 7,2 % |
| Grunn- og hjelpestønad, hjelpemidler mv.: Hjelpestønad | 2661.71 | 350 mill kr | 0,3 % til 7,9 % |
| Tilskudd til private skoler mv.: Private videregående skoler | 228.71 | 304 mill kr | 1,3 % til 7,0 % |

**Under vedtatt alle fem år (største)**

| Ordning | Kap./post | Mindre enn vedtatt, 2021–2025 | Avvik per år |
|---|---|---|---|
| Miljødirektoratet: Utbetaling for vrakpant til kjøretøy og tilskudd til kassering av fritidsbåter | 1420.75 | 330 mill kr | −22 % til −2,7 % |
| Naturskade - erstatninger | 1148.71 | 319 mill kr | −79 % til −10 % |
| Historiske pensjonskostnader: Tilskudd | 737.70 | 259 mill kr | −82 % til −7,7 % |
| Tilskudd til trossamfunn m.m.: Tilskudd til tros- og livssynssamfunn | 881.70 | 160 mill kr | −9,3 % til −0,6 % |
| Stønad under arbeidsledighet til fiskere og fangstmenn: Tilskudd | 2540.70 | 69 mill kr | −30 % til 0,0 % |
| Adopsjonsstøtte: Tilskudd til foreldre som adopterer barn fra utlandet | 843.70 | 21 mill kr | −74 % til −18 % |
| Kulturdirektoratet og Kulturrådet m.m.: Garantiinntekter og langvarige stipend | 320.73 | 21 mill kr | −3,2 % til −0,5 % |
| Samliv og konfliktløsning: Refusjon av utgifter til DNA-analyser | 841.23 | 6 mill kr | −42 % til −11 % |

**Metode.** Saldert budsjett per post er hentet fra DFØ sin bevilgningshistorikk (linjen «Saldert budsjett»). Regnskapet er kolonnen «Regnskap HIÅ» i DFØ sin desemberrapport for samme år. Vi tar med alle utgiftsposter med «overslagsbevilgning» i navnet som fantes med positivt saldert beløp i alle årene 2021–2025, og teller hvor mange år regnskapet var over og under. Beløp er løpende kroner. «Forventet ved tilfeldighet» er antall poster × 1/32 i hver gruppe, altså sannsynligheten for fem over (eller fem under) på rad hvis over og under var like sannsynlig.

**Forbehold.**

- Sammenligningen er mot saldert budsjett fra desember. Stortinget justerer de fleste av disse postene i revidert budsjett og nysalderingen, og en overslagsbevilgning kan lovlig overskrides. Det er altså ikke snakk om brudd på vedtak.
- Beløpene er løpende kroner. Prisvekst og regulering av grunnbeløpet (G) som ble høyere enn antatt, spesielt i 2022 og 2023, forklarer en del av avviket for ytelser som følger G.
- Poster som har skiftet nummer eller navn i perioden er ikke med.
- «Forventet ved tilfeldighet» forutsetter at årene er uavhengige. Det er de ikke: et anslag som bygger på feil forutsetning, bommer gjerne i samme retning flere år. Tallet er derfor et grovt sammenligningsgrunnlag, ikke en statistisk test.

**Mulige legitime forklaringer.**

- Regelstyrte ordninger skal betale ut til alle som har rett, uansett hva som ble anslått.
- Uventede endringer i sysselsetting, sykefravær og priser slår direkte inn.
- Regelendringer vedtatt etter budsjettet (for eksempel utvidelser av pleiepenger) gir høyere utgifter enn anslått.

**Tips til journalister.**

- Hvorfor bommer anslaget for arbeidsavklaringspenger i samme retning hvert år? Spør departementet hvilke forutsetninger som ligger bak.
- Hva betyr skjevheten for handlingsrommet: blir andre formål saldert ned i revidert budsjett for å dekke dette?
- Sammenlign med Finansdepartementets egne avviksforklaringer i Prop. 1 S og statsregnskapet (Meld. St. 3).

**Slik etterprøver du.** Last ned CSV-en: én rad per post med saldert og regnskap for hvert år. Kontroller ett tall ved å åpne DFØ sin bevilgningshistorikk for året, finne posten (f.eks. 265170) og lese linjen «Saldert budsjett», og deretter samme post i utgiftsrapporten for desember.

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Bevilgningshistorikk](https://www.dfo.no/sites/default/files/2022-03/Bevilgningshistorikk%20desember%202021.xlsx)
- [DFØ, statsregnskapet desember 2021: Utgifter (uformatert)](https://www.dfo.no/sites/default/files/2022-03/Utgifter%20desember%202021%20uredigert.xlsx)
- … og 9 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/overslag-samme-retning.csv`](../data/innsikt/overslag-samme-retning.csv) · Skript: [`analyse/treffsikkerhet.py`](../analyse/treffsikkerhet.py) · Grunnlag hentet 2026-12-01

<a id="brukt-mer-enn-bevilget"></a>
### 14 utgiftsposter brukte mer enn Stortinget bevilget i minst to av årene 2021–2025

**14 poster over bevilgningen i minst to år, til sammen 2,4 mrd kr**

Etter bevilgningsreglementet kan staten ikke bruke mer enn Stortinget har bevilget, med mindre Stortinget har gitt en fullmakt. Vi har sammenlignet regnskapet med samlet bevilgning for hver utgiftspost i 2021–2025, og trukket fra overskridelser som kan forklares med fullmakter som står i dataene. 14 poster brukte likevel minst 10 mill. kr mer enn bevilget i minst to av årene, til sammen 2,4 mrd kr. 9 av dem er ytelser i folketrygden som mangler stikkordet «overslagsbevilgning». Størst er legemidler (kap. 2751 post 70), med 374 mill kr over bevilgningen.

*Hvorfor det betyr noe:* Stortinget bestemmer hvor mye hver post kan bruke. Når en post går over år etter år, uten at bevilgningen justeres eller posten får stikkordet «overslagsbevilgning», har Stortinget i praksis mindre kontroll med pengene. Riksrevisjonen fant uhjemlede merutgifter for over 960 mill. kr i 2024.

| Post | År over bevilgningen | Til sammen |
|---|---|---|
| 2751.70 Legemidler mv.: Legemidler | 2021, 2023 | 374 mill kr |
| 2756.71 Andre helsetjenester: Helsetjenester i utlandet mv. | 2021, 2023, 2025 | 366 mill kr |
| 2752.72 Refusjon av egenbetaling: Egenandelstak | 2021, 2023 | 289 mill kr |
| 2661.75 Grunn- og hjelpestønad, hjelpemidler mv.: Bedring av funksjonsevnen, hjelpemidler | 2022, 2023, 2024 | 277 mill kr |
| 2661.77 Grunn- og hjelpestønad, hjelpemidler mv.: Ortopediske hjelpemidler | 2021, 2022, 2023 | 197 mill kr |
| 2661.74 Grunn- og hjelpestønad, hjelpemidler mv.: Tilskudd til biler | 2022, 2024 | 172 mill kr |
| 466.01 Særskilte straffesaksutgifter m.m.: Driftsutgifter | 2023, 2024 | 134 mill kr |
| 2711.76 Spesialisthelsetjeneste mv.: Private laboratorier og røntgeninstitutt | 2021, 2023, 2024 | 118 mill kr |
| 451.01 Direktoratet for samfunnssikkerhet og beredskap: Driftsutgifter | 2021, 2022 | 106 mill kr |
| 1791.01 Redningshelikoptertjenesten: Driftsutgifter | 2021, 2022, 2023, 2024 | 90 mill kr |
| 855.22 Statlig forvaltning av barnevernet: Kjøp av private barnevernstjenester, kan nyttes under post 1 | 2023, 2024 | 89 mill kr |
| 2756.72 Andre helsetjenester: Helsetjenester til utenlandsboende mv. | 2023, 2025 | 81 mill kr |
| 1428.50 Enova SF: Overføring til Klima- og energifondet | 2021, 2024 | 65 mill kr |
| 2661.76 Grunn- og hjelpestønad, hjelpemidler mv.: Bedring av funksjonsevnen, hjelpemidler som tjenester | 2021, 2023 | 30 mill kr |

**Metode.** Regnskap og samlet bevilgning (vedtak gjennom året pluss overført fra året før) per utgiftspost fra DFØ sine desemberrapporter. Fra overskridelsen trekker vi det som kan dekkes av fullmakter vi ser i dataene: ubrukte midler på poster som etter stikkordet kan nyttes under posten, merinntekter på inntektspostene Stortinget har gitt merinntektsfullmakt mot i budsjettvedtaket (fra budsjettinnstillingene på stortinget.no), og inntil 5 % av bevilgningen på investeringspostene 30–49. Overslagsbevilgninger, kap. 2400–2499 (statsbanker og forvaltningsbedrifter), Statens pensjonsfond utland, SDØE og postene 89–99 er ikke med. En post kommer på listen når den brukte minst 10 mill kr mer enn bevilget i minst 2 av de fem årene. Kontroll: for 2024 gir metoden 1 050 mill. kr til sammen, mot Riksrevisjonens «over 960 millioner kroner» uhjemlede merutgifter.

**Forbehold.**

- Noen fullmakter står i budsjettvedtakene (romertallsvedtak) og ikke i postnavnet. En post på listen kan derfor ha hatt hjemmel vi ikke ser. Departementets forklaring i statsregnskapet avgjør.
- Merinntektsfullmaktene er lest fra budsjettinnstillingene. Fullmakter gitt senere i året (revidert budsjett, nysaldering) er ikke med.
- Folketrygdpostene uten stikkordet «overslagsbevilgning» er regelstyrte, så overskridelsen skyldes ofte flere mottakere enn ventet.

**Mulige legitime forklaringer.**

- Rettighetsbaserte ytelser (hjelpemidler, helsetjenester i utlandet, egenandelstak) må betales selv om bevilgningen er brukt opp.
- Aktiviteten kan bli høyere enn ventet sent på året, etter at Stortinget har gjort sitt siste vedtak (nysalderingen).
- Departementet kan ha fått samtykke til overskridelse i et eget vedtak.

**Tips til journalister.**

- Hvorfor får ikke postene som går over år etter år, stikkordet «overslagsbevilgning» eller en høyere bevilgning?
- Hvilke forklaringer gir departementet i statsregnskapet (Meld. St. 3) for postene på listen?
- Riksrevisjonen fant over 960 mill. kr i uhjemlede merutgifter i 2024. Hvilke departementer gjelder det, og hva er gjort?

**Slik etterprøver du.** CSV-en har én rad per post og år med overskridelse, og viser hvor mye som er dekket av andre poster, merinntekter og 5-prosentregelen. Sjekk regnskap og samlet bevilgning i DFØ sin utgiftsrapport for desember (kolonnene «Samlet bevilgning» og «Regnskap HIÅ»), og merinntektene i inntektsrapporten.

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Utgifter (uformatert)](https://www.dfo.no/sites/default/files/2022-03/Utgifter%20desember%202021%20uredigert.xlsx)
- [DFØ, statsregnskapet desember 2021: Inntekter (uformatert)](https://www.dfo.no/sites/default/files/2022-03/Inntekter%20desember%202021%20uredigert.xlsx)
- … og 10 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/brukt-mer-enn-bevilget.csv`](../data/innsikt/brukt-mer-enn-bevilget.csv) · Skript: [`analyse/merutgifter.py`](../analyse/merutgifter.py) · Grunnlag hentet 2026-12-01

<a id="ubrukt-overfort"></a>
### 34,4 mrd kr av bevilgningene for 2025 ble ikke brukt og er overført til 2026, det høyeste på minst seks år

**34,4 mrd kr overført fra 2025 til 2026**

Når en bevilgning ikke blir brukt opp, kan resten på mange poster tas med til neste år. Fra 2025 til 2026 ble 34,4 mrd kr overført på denne måten, 51 % mer enn året før. De fem foregående årene lå beløpet mellom 20,8 mrd kr og 26,9 mrd kr. 12,1 mrd kr av det som ble overført til 2026, 35 %, er på Forsvarsdepartementets kapitler, mest til materiellinvesteringer. Riksrevisjonen har pekt på at tilleggsbevilgningene har økt etter 2019, og at store beløp vedtatt sent i året blir overført.

*Hvorfor det betyr noe:* Overførte midler er penger Stortinget har bevilget, men som ennå ikke er omsatt i det de var ment til. En kraftig økning tyder på at det er vanskelig å gjennomføre opptrappingen i det tempoet budsjettet forutsetter.

**Overført fra året før**

| Overført til | Totalt | Forsvarsdepartementets kapitler |
|---|---|---|
| 2021 | 25,9 mrd kr | 2,6 mrd kr |
| 2022 | 26,9 mrd kr | 1,4 mrd kr |
| 2023 | 21,6 mrd kr | 3,1 mrd kr |
| 2024 | 20,8 mrd kr | 2,9 mrd kr |
| 2025 | 22,8 mrd kr | 4,2 mrd kr |
| 2026 | 34,4 mrd kr | 12,1 mrd kr |

**Største overføringer til 2026**

| Post | Overført |
|---|---|
| 1760.45 Forsvarsmateriell og større anskaffelser og vedlikehold: Større utstyrsanskaffelser og vedlikehold | 3,6 mrd kr |
| 1750.21 Militær støtte til Ukraina: Spesielle driftsutgifter | 3,4 mrd kr |
| 1720.01 Forsvaret: Driftsutgifter | 1,6 mrd kr |
| 916.30 Kystverket: Nyanlegg og større vedlikehold | 1,3 mrd kr |
| 1750.79 Militær støtte til Ukraina: Tilskudd til militær støtte for Ukraina | 1,0 mrd kr |
| 1710.01 Forsvarsbygg og nybygg og nyanlegg: Driftsutgifter | 928 mill kr |
| 1420.32 Miljødirektoratet: Statlige erverv | 903 mill kr |
| 1760.48 Forsvarsmateriell og større anskaffelser og vedlikehold: Fellesfinansierte investeringer | 796 mill kr |

**Metode.** Summen av kolonnen «Overført fra i fjor» over alle utgiftsposter i DFØ sin rapport fra statsregnskapet for hvert år. For 2026 er tallet hentet fra rapporten for 10. måned (beløpet settes ved årets start og endres ikke). Forsvar er kapitlene 1700–1799.

**Forbehold.**

- Overførte midler er ikke spart. De er som regel bundet til kontrakter og prosjekter som er forsinket eller betales senere.
- Driftsposter kan overføre inntil 5 % uten særskilt vedtak, så noe overføring er normalt og ønsket for å unngå «desemberhandel».
- 2025 var et år med store tilleggsbevilgninger gjennom året, særlig til forsvar og Ukraina, som gir mindre tid til å bruke pengene.

**Mulige legitime forklaringer.**

- Store forsvarskjøp betales etter leveranse. Forsinket levering hos leverandøren flytter betalingen til neste år.
- Bevilgninger gitt sent på året (nysalderingen i november/desember) rekker ikke å bli brukt samme år.
- Det er bedre å overføre enn å bruke pengene raskt på noe annet.

**Tips til journalister.**

- Hvilke forsvarsanskaffelser er forsinket, og hva betyr det for opptrappingsplanen?
- Hvor mye av økningen gjelder penger bevilget i nysalderingen sent i året?
- Sammenlign overføringene med departementenes egne forklaringer i statsregnskapet (Meld. St. 3).

**Slik etterprøver du.** CSV-en har hver post med overført beløp til 2026. Åpne DFØ sin månedsrapport for 2026 (lenke under kilder) og summer kolonnen «Overført fra i fjor».

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Utgifter (uformatert)](https://www.dfo.no/sites/default/files/2022-03/Utgifter%20desember%202021%20uredigert.xlsx)
- [DFØ, statsregnskapet desember 2022: Utgifter (uformatert)](https://www.dfo.no/sites/default/files/2023-02/Utgifter%20desember%202022%20uredigert.xlsx)
- … og 5 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/ubrukt-overfort.csv`](../data/innsikt/ubrukt-overfort.csv) · Skript: [`analyse/treffsikkerhet.py`](../analyse/treffsikkerhet.py) · Grunnlag hentet 2026-12-01

<a id="brukt-mindre-enn-vedtatt"></a>
### 5 budsjettkapitler brukte minst 10 % mindre enn Stortinget vedtok, fem år på rad

**6,3 mrd kr mindre enn vedtatt i 5 kapitler, 2021–2025**

Av 240 kapitler med over 100 mill. kr i budsjettet for 2025 og tall for alle fem årene, traff 38 innenfor ±5 % av vedtaket hvert år. 5 kapitler brukte derimot minst 10 % mindre enn vedtatt hvert eneste år 2021–2025, til sammen 6,3 mrd kr. Størst er redningshelikoptertjenesten (3,9 mrd kr).

*Hvorfor det betyr noe:* Penger som vedtas, men ikke brukes, er bundet opp og kunne vært prioritert til noe annet det året. Når det skjer fem år på rad, er det et spørsmål om bevilgningen er riktig dimensjonert.

| Kapittel | Vedtatt 2025 | Brukt 2025 | Mindre enn vedtatt, 2021–2025 | Avvik per år |
|---|---|---|---|---|
| 454 Redningshelikoptertjenesten | 2,2 mrd kr | 1,9 mrd kr | 3,9 mrd kr | −42 % til −14 % |
| 470 Fri rettshjelp | 974 mill kr | 771 mill kr | 810 mill kr | −25 % til −14 % |
| 907 Norsk nukleær dekommisjonering | 730 mill kr | 657 mill kr | 710 mill kr | −37 % til −10 % |
| 604 Utviklingstiltak i arbeids- og velferdsforvaltningen | 445 mill kr | 300 mill kr | 567 mill kr | −37 % til −13 % |
| 1148 Naturskade - erstatninger | 136 mill kr | 123 mill kr | 318 mill kr | −79 % til −10 % |

**Metode.** Saldert budsjett og regnskap summeres per kapittel for postene 01–89 (utlån og kapitalposter 90–99 er utelatt). Bare kapitler som hadde saldert budsjett alle fem årene, og minst 100 mill. kr i 2025, er med. Kapittel 2309 Tilfeldige utgifter er tatt ut fordi det er en reserve som etter formålet sjelden brukes. Vi summerer per kapittel og ikke per post, fordi mange poster kan brukes under hverandre («kan nyttes under post …»).

**Forbehold.**

- Ubrukte midler på poster merket «kan overføres» kan tas med til neste år. De er derfor utsatt, ikke nødvendigvis spart.
- Sammenligningen er mot saldert budsjett. Stortinget har i flere tilfeller selv redusert bevilgningen i løpet av året.
- Midler som etter vedtak kan brukes under et annet kapittel, blir regnskapsført der og vises her som mindreforbruk.

**Mulige legitime forklaringer.**

- Store anskaffelser (som nye redningshelikoptre) blir forsinket hos leverandøren, og betalingene flyttes.
- Rettighetsbaserte ordninger (som fri rettshjelp og naturskadeerstatning) avhenger av hvor mange som søker.
- Langsiktige prosjekter (som nukleær opprydding og IT-utvikling i Nav) har usikker framdrift.

**Tips til journalister.**

- Redningshelikoptrene: hvor langt er leveransene, og hva har forsinkelsene kostet?
- Fri rettshjelp: brukes mindre enn vedtatt hvert år, samtidig som inntektsgrensene er omdiskutert. Hvorfor?
- Hvorfor justeres ikke bevilgningen ned når mindreforbruket gjentar seg?

**Slik etterprøver du.** Last ned CSV-en med saldert og regnskap per kapittel og år. Velg et kapittel og sjekk postene i DFØ sin bevilgningshistorikk (linjen «Saldert budsjett») og utgiftsrapporten for desember (kolonnen «Regnskap HIÅ»).

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Bevilgningshistorikk](https://www.dfo.no/sites/default/files/2022-03/Bevilgningshistorikk%20desember%202021.xlsx)
- [DFØ, statsregnskapet desember 2021: Utgifter (uformatert)](https://www.dfo.no/sites/default/files/2022-03/Utgifter%20desember%202021%20uredigert.xlsx)
- … og 8 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/brukt-mindre-enn-vedtatt.csv`](../data/innsikt/brukt-mindre-enn-vedtatt.csv) · Skript: [`analyse/treffsikkerhet.py`](../analyse/treffsikkerhet.py) · Grunnlag hentet 2026-12-01

<a id="ett-tilbud"></a>
### Nesten hver femte offentlige kontrakt over EØS-terskelen fikk bare ett tilbud

**1067 av 5795 delkontrakter i 2024–2025 fikk ett tilbud**

I 2024 og 2025 ble 5795 delkontrakter over EØS-terskelverdiene tildelt etter konkurranse og kunngjort i TED. I 1067 av dem (18 %) kom det bare ett tilbud. Da har oppdragsgiveren ingen å sammenligne prisen med. Andelen varierer fra 14 % til 29 % mellom sektorene, og er høyest i markeder som laboratorie- og måleutstyr og programvare.

*Hvorfor det betyr noe:* Ett tilbud er en av EUs standardindikatorer for svak konkurranse (Single Market Scoreboard). Forskning viser at kontrakter med én tilbyder i snitt blir dyrere. Indikatoren sier hvor det er verdt å se nærmere på hvordan konkurransen er lagt opp.

**Per sektor**

| Sektor | Delkontrakter | Med ett tilbud | Andel |
|---|---|---|---|
| Helseforetak | 473 | 136 | 29 % |
| Kommuner | 1723 | 340 | 20 % |
| Staten | 2207 | 384 | 17 % |
| Selskaper og andre | 570 | 87 | 15 % |
| Kommunale foretak og samarbeid | 581 | 87 | 15 % |
| Fylkeskommuner | 241 | 33 | 14 % |

**Oppdragsgivere med høyest andel (minst 25 delkontrakter)**

| Oppdragsgiver | Delkontrakter | Med ett tilbud | Andel |
|---|---|---|---|
| FORSVARSMATERIELL | 43 | 23 | 54 % |
| Oslo Universitetssykehus HF (hovedenhet) | 31 | 16 | 52 % |
| Miljødirektoratet | 34 | 13 | 38 % |
| Politiets fellestjenester | 120 | 45 | 38 % |
| Skatteetaten | 37 | 13 | 35 % |
| Oslo kommune v/ Utdanningsetaten | 25 | 8 | 32 % |
| NTNU | 78 | 24 | 31 % |
| Lillestrøm Kommune | 75 | 23 | 31 % |
| SYKEHUSINNKJØP HF | 363 | 99 | 27 % |
| UiT Norges arktiske universitet | 30 | 8 | 27 % |

**Markeder med høyest andel (minst 50 delkontrakter)**

| Marked (CPV) | Delkontrakter | Med ett tilbud | Andel |
|---|---|---|---|
| Laboratorie- og måleutstyr (38) | 136 | 45 | 33 % |
| Programvare (48) | 81 | 25 | 31 % |
| Mat og drikke (15) | 99 | 29 | 29 % |
| Transporttjenester (60) | 179 | 51 | 28 % |
| Kjøretøy og transportutstyr (34) | 238 | 65 | 27 % |
| Avløp, avfall, renhold og miljø (90) | 591 | 154 | 26 % |
| Andre tjenester (98) | 54 | 14 | 26 % |
| Opplæring (80) | 92 | 22 | 24 % |

**Metode.** Alle tildelingskunngjøringer (can-standard, can-social, can-desg) med norsk oppdragsgiver publisert i TED 1.1.2024–31.12.2025, hentet med TEDs søke-API. Enheten er delkontrakt. Antall tilbud er feltet «received submissions» av typen «tenders» (eller elektroniske tilbud når det er det eneste). Vi tar med delkontrakter der en vinner ble valgt, og utelater kunngjøringer der antall tilbud og status ikke kan kobles én-til-én. Sektor er bestemt fra organisasjonsform og sektorkode i Enhetsregisteret. Listen over oppdragsgivere viser bare de med minst 25 delkontrakter.

**Forbehold.**

- Bare kontrakter over EØS-terskelverdiene kunngjøres i TED. Mindre anskaffelser (bare i Doffin) er ikke med.
- Rammeavtaler med flere delkontrakter kan gi mange delkontrakter fra én konkurranse.
- Når flere oppdragsgivere kjøper sammen, teller vi den første norske oppdragsgiveren med organisasjonsnummer. Nordiske fellesanskaffelser av legemidler, der danske Amgros står oppført først, teller derfor hos Sykehusinnkjøp.
- Feltene fylles ut av oppdragsgiveren selv. Kunngjøringer der antall tilbud mangler eller ikke kan kobles til delkontraktene, er utelatt (2900 av 7524 kunngjøringer bidrar ikke til tellingen, medregnet direkte anskaffelser).

**Mulige legitime forklaringer.**

- Noen markeder har få leverandører i Norge (for eksempel spesialisert medisinsk utstyr og forsvarsmateriell).
- Små kommuner i distriktene kan ha få aktuelle tilbydere innen rimelig avstand.
- Ett tilbud kan likevel gi en god pris hvis leverandøren tror det kommer flere tilbud.

**Tips til journalister.**

- Hvilke kontrakter i din kommune fikk bare ett tilbud? Filtrer CSV-en på oppdragsgiver.
- Hva gjør oppdragsgiverne med høy andel for å få flere tilbydere (dialog med markedet, mindre delkontrakter)?
- Sammenlign med EUs Single Market Scoreboard for offentlige anskaffelser.

**Slik etterprøver du.** Last ned CSV-en (én rad per oppdragsgiver) eller grunnlaget data/innsikt/grunnlag/ted-tildelinger-2025.csv (én rad per kunngjøring). Søk opp publikasjonsnummeret på ted.europa.eu og se «Number of tenders received» under resultatet.

**Kilder.**

- [TED (Tenders Electronic Daily), Search API v3: norske tildelingskunngjøringer](https://docs.ted.europa.eu/api/latest/search.html)
- [Enhetsregisteret (Brønnøysundregistrene): organisasjonsform og sektor for oppdragsgiverne](https://data.brreg.no/enhetsregisteret/api/docs/index.html)

Data: [`data/innsikt/ett-tilbud.csv`](../data/innsikt/ett-tilbud.csv) · Skript: [`analyse/konkurranse.py`](../analyse/konkurranse.py) · Grunnlag hentet 2026-12-01

<a id="uten-konkurranse"></a>
### Offentlige oppdragsgivere varslet 860 kjøp uten konkurranse over EØS-terskelen i 2024–2025

**860 intensjonskunngjøringer om direkte tildeling, 2024–2025**

Når en offentlig oppdragsgiver vil kjøpe noe over EØS-terskelen uten konkurranse, kan den varsle det i en intensjonskunngjøring. I 2024 og 2025 kom det 860 slike fra norske oppdragsgivere. SYKEHUSINNKJØP HF står alene for 229, de fleste innen medisinsk utstyr og legemidler. Resten av helseforetakene har 83. De største oppgitte verdiene er Nye Veier (6,3 mrd kr, bygg og anlegg), Nye Veier (4,0 mrd kr, bygg og anlegg), VOIS - Vestfold Offentlige Innkjøpssamarbeid (550 mill kr, helse- og sosialtjenester).

*Hvorfor det betyr noe:* Direkte anskaffelser er lovlige i bestemte tilfeller (enerett, patent, hastesituasjoner), men de gir ingen priskonkurranse. Det er derfor nyttig å vite hvem som bruker unntaket, og til hva.

**Flest direkte tildelinger**

| Oppdragsgiver | Direkte tildelinger |
|---|---|
| SYKEHUSINNKJØP HF | 229 |
| Oslo Universitetssykehus HF (hovedenhet) | 38 |
| Sykehusbygg HF | 29 |
| Stiftelsen Grid-Arendal | 18 |
| Miljødirektoratet | 16 |
| Barne-, ungdoms- og familiedirektoratet | 13 |
| UiT Norges arktiske universitet | 12 |
| FORSVARSMATERIELL | 12 |
| Universitetet i Oslo | 11 |
| Statens vegvesen | 10 |

**Per sektor**

| Sektor | Direkte tildelinger | Andel av sektorens kunngjøringer |
|---|---|---|
| Helseforetak | 312 | 39 % |
| Staten | 210 | 8 % |
| Kommuner | 207 | 10 % |
| Selskaper og andre | 72 | 8 % |
| Kommunale foretak og samarbeid | 35 | 5 % |
| Fylkeskommuner | 24 | 7 % |

**Metode.** Intensjonskunngjøringer (VEAT) i TED med prosedyretype «negotiated without prior call for competition» (neg-wo-call), publisert 2024–2025 med norsk oppdragsgiver. Tildelingskunngjøringer med samme prosedyre er med i CSV-en (kolonnen type), men telles ikke, fordi de ofte gjelder samme kjøp som en VEAT. Sektor fra Enhetsregisteret. Andelen per sektor er VEAT delt på alle tildelings- og intensjonskunngjøringer fra sektoren.

**Forbehold.**

- Verdien mangler i mange kunngjøringer, og samme kjøp kan være kunngjort mer enn én gang. Vi summerer derfor ikke beløpene.
- Kunngjøringene viser intensjon eller tildeling, ikke hva som faktisk er utbetalt.
- Direkte anskaffelser under EØS-terskelen og ulovlige direkte anskaffelser som aldri ble kunngjort, er ikke med.

**Mulige legitime forklaringer.**

- Legemidler og utstyr med patent eller enerett kan bare kjøpes fra én leverandør (vanlig for Sykehusinnkjøp).
- Forlengelse av eksisterende systemer der bytte av leverandør ville gitt uforholdsmessige kostnader.
- Akutte situasjoner, for eksempel beredskap og asylmottak i 2022–2023.
- Store vegkontrakter kan være fase 2 av en samhandlingskontrakt der leverandøren ble valgt i konkurranse i fase 1. Overgangen kunngjøres da som en direkte tildeling. Les kunngjøringen før du konkluderer.

**Tips til journalister.**

- Les begrunnelsen i den enkelte kunngjøringen (lenke i CSV-en): holder den mål etter anskaffelsesforskriften?
- Hvilke leverandører får flest direkte tildelinger på tvers av oppdragsgivere?
- Klagenemnda for offentlige anskaffelser (KOFA) har avgjørelser om ulovlige direkte anskaffelser å sammenligne med.

**Slik etterprøver du.** CSV-en har én rad per kunngjøring med lenke til TED, der begrunnelsen for unntaket står.

**Kilder.**

- [TED (Tenders Electronic Daily), Search API v3: norske tildelingskunngjøringer](https://docs.ted.europa.eu/api/latest/search.html)
- [Enhetsregisteret (Brønnøysundregistrene): organisasjonsform og sektor for oppdragsgiverne](https://data.brreg.no/enhetsregisteret/api/docs/index.html)

Data: [`data/innsikt/uten-konkurranse.csv`](../data/innsikt/uten-konkurranse.csv) · Skript: [`analyse/konkurranse.py`](../analyse/konkurranse.py) · Grunnlag hentet 2026-12-01

<a id="dominerende-leverandorer"></a>
### I enkelte markeder vinner én leverandør nesten halvparten av de offentlige konkurransene

**AVARN SECURITY AS vant 18 av 35 tildelinger av vakttjenester**

Av 5572 tildelingskunngjøringer over EØS-terskelen i 2024–2025 har vi sett på hvem som vinner innen hvert marked. I markeder med minst 30 tildelinger er det størst konsentrasjon innen vakttjenester, der AVARN SECURITY AS vant 18 av 35 (51 %). På tvers av markeder er det de store rådgivings- og IT-selskapene som vinner hos flest ulike oppdragsgivere: NORCONSULT NORGE AS hos 65 og HRP AS hos 64.

*Hvorfor det betyr noe:* Når én leverandør vinner en stor del av konkurransene i et marked, kan det bety at leverandøren er best og billigst, men også at markedet har få aktører. Over tid kan det gi høyere priser for det offentlige.

**Markeder med høyest andel til én leverandør (minst 30 tildelinger)**

| Marked (CPV) | Største leverandør | Vunnet | Andel |
|---|---|---|---|
| Vakttjenester (7971) | AVARN SECURITY AS | 18 av 35 | 51 % |
| Arkitekt-, ingeniør- og inspeksjonstjenester (generelt) (7100) | ASPLAN VIAK AS | 39 av 93 | 42 % |
| Bemanning og vikartjenester (7962) | BONLIVA AS | 19 av 49 | 39 % |
| Kjøretøy og transportutstyr (3410) | AYVENS NORGE AS | 11 av 30 | 37 % |
| Avfallstjenester (9050) | NORSK GJENVINNING AS | 14 av 43 | 33 % |
| Medisinsk utstyr og legemidler (3314) | MEDIPLAST AS | 9 av 30 | 30 % |
| Forretningstjenester og rådgivning (7960) | ADECCO NORGE AS | 11 av 37 | 30 % |
| Avløp, avfall, renhold og miljø (9091) | 4SERVICE EIR RENHOLD AS | 22 av 76 | 29 % |

**Leverandører som vinner hos flest ulike oppdragsgivere**

| Leverandør | Ulike oppdragsgivere | Tildelinger |
|---|---|---|
| NORCONSULT NORGE AS | 65 | 114 |
| HRP AS | 64 | 98 |
| ASPLAN VIAK AS | 62 | 93 |
| ATEA AS | 57 | 83 |
| MULTICONSULT NORGE AS | 47 | 68 |
| SWECO NORGE AS | 41 | 76 |
| SOFTWAREONE AS | 40 | 57 |
| BRAVIDA NORGE AS | 39 | 54 |
| PRICEWATERHOUSECOOPERS AS | 38 | 51 |
| AFRY NORWAY ADVISORY AS | 37 | 66 |

**Metode.** Tildelingskunngjøringer i TED 2024–2025 med norsk oppdragsgiver og oppgitt vinner. Marked er de fire første sifrene i hovedkategorien (CPV). En leverandør telles én gang per kunngjøring, også når den vinner flere delkontrakter. Leverandører identifiseres med organisasjonsnummeret oppgitt i kunngjøringen, og navnet hentes fra Enhetsregisteret. Rammeavtaler med flere leverandører gir flere vinnere på samme kunngjøring. Tabellen viser markeder med minst 30 kunngjøringer.

**Forbehold.**

- Bare kontrakter over EØS-terskelen er med. Markedsandel her er andel av kunngjøringer, ikke av kroner.
- CPV-kodene velges av oppdragsgiveren og kan være upresise, så markedene er grove.
- Samme selskap kan ha flere organisasjonsnumre (for eksempel hovedenhet og datterselskap) og telles da hver for seg.

**Mulige legitime forklaringer.**

- Noen leverandører har landsdekkende kapasitet som få andre kan tilby (for eksempel vakt og vaskeri for sykehus).
- Rammeavtaler gjennom innkjøpssamarbeid gjør at samme leverandør vinner hos mange.
- En leverandør kan vinne mye fordi den faktisk er billigst og best.

**Tips til journalister.**

- Hvor mange tilbydere var det i konkurransene den største leverandøren vant? Koble med funnet om ett tilbud.
- Har prisene i markedet utviklet seg annerledes enn i markeder med flere aktører?
- Konkurransetilsynet kan ha vurdert enkelte av markedene.

**Slik etterprøver du.** CSV-en har ett marked per rad med største leverandør og andel. Grunnlaget (ted-tildelinger-*.csv) har vinnerne per kunngjøring.

**Kilder.**

- [TED (Tenders Electronic Daily), Search API v3: norske tildelingskunngjøringer](https://docs.ted.europa.eu/api/latest/search.html)
- [Enhetsregisteret (Brønnøysundregistrene): organisasjonsform og sektor for oppdragsgiverne](https://data.brreg.no/enhetsregisteret/api/docs/index.html)

Data: [`data/innsikt/dominerende-leverandorer.csv`](../data/innsikt/dominerende-leverandorer.csv) · Skript: [`analyse/konkurranse.py`](../analyse/konkurranse.py) · Grunnlag hentet 2026-12-01

<a id="eneste-tilbyder"></a>
### 9 leverandører vant minst 5 offentlige kontrakter som eneste tilbyder i 2024–2025, hos minst 3 ulike oppdragsgivere

**VISMA ENTERPRISE AS vant 13 av 14 som eneste tilbyder**

Av 2714 kunngjorte kontrakter over EØS-terskelen i 2024–2025 med én vinner, fikk 789 (29 %) bare ett tilbud. De fleste leverandørene som vinner slik, gjør det én eller to ganger. 9 leverandører gjorde det minst 5 ganger, hos minst 3 ulike oppdragsgivere. Flest har VISMA ENTERPRISE AS: 13 av 14 kontrakter, hos 13 oppdragsgivere.

*Hvorfor det betyr noe:* Når samme leverandør gang på gang er eneste tilbyder hos forskjellige oppdragsgivere, er det et tegn på at markedet har få aktører, eller at kravene i konkurransene passer best for én leverandør. Det er verdt å spørre om det finnes alternativer.

**Leverandører med minst 5 kontrakter som eneste tilbyder**

| Leverandør | Som eneste tilbyder | Ulike oppdragsgivere |
|---|---|---|
| VISMA ENTERPRISE AS | 13 av 14 | 13 |
| ELKJØP NORGE AS | 10 av 12 | 8 |
| ATEA AS | 9 av 24 | 9 |
| GARTNER NORGE AS | 9 av 9 | 9 |
| LÆRE AS | 8 av 8 | 8 |
| EGENES BRANNTEKNIKK AS | 8 av 10 | 7 |
| SOFTWAREONE AS | 7 av 21 | 7 |
| NORSK SCANIA AS | 6 av 8 | 6 |
| TINE SA | 6 av 6 | 6 |

**Metode.** Tildelingskunngjøringer i TED 2024–2025 med norsk oppdragsgiver. Vi tar bare med kunngjøringer med én vinner (organisasjonsnummer), der antall tilbud kan kobles til hver delkontrakt. En kontrakt telles som vunnet som eneste tilbyder når alle delkontraktene leverandøren vant, fikk bare ett tilbud. Listen viser leverandører med minst 5 slike kontrakter hos minst 3 ulike oppdragsgivere, rangert etter antall. Rammeavtaler med flere vinnere er utelatt, fordi TED ikke sier hvilken vinner som fikk hvilken delkontrakt.

**Forbehold.**

- Bare kontrakter over EØS-terskelverdiene kunngjøres i TED. Mindre anskaffelser er ikke med.
- Antall tilbud fylles ut av oppdragsgiveren. Kunngjøringer der feltet mangler, er utelatt.
- Kontrakter med flere vinnere (de fleste rammeavtaler) er ikke med, så tallene er et nedre anslag.
- Navnet er dagens navn i Enhetsregisteret. I kunngjøringen kan selskapet stå med et eldre navn (for eksempel Crayon AS, som nå heter SoftwareOne AS, og BS Undervisning AS, som nå heter Lære AS).
- Når flere oppdragsgivere kjøper sammen, teller vi den første norske oppdragsgiveren med organisasjonsnummer.

**Mulige legitime forklaringer.**

- Lisenser og videreutvikling av egne systemer kan i praksis bare kjøpes fra den som eier produktet.
- Noen varer og tjenester har få leverandører i Norge.
- Oppdragsgiveren kan ha kunngjort åpent og gjort alt riktig, uten at flere leverte tilbud.

**Tips til journalister.**

- Les kunngjøringene (publikasjonsnumrene står i CSV-en): er det samme type kjøp hver gang?
- Har oppdragsgiverne spurt markedet hvorfor ingen andre leverte tilbud?

**Slik etterprøver du.** CSV-en har publikasjonsnumrene for kontraktene der leverandøren var eneste tilbyder. Søk opp et nummer på ted.europa.eu og se «Number of tenders received» og vinneren under resultatet.

**Kilder.**

- [TED (Tenders Electronic Daily), Search API v3: norske tildelingskunngjøringer](https://docs.ted.europa.eu/api/latest/search.html)

Data: [`data/innsikt/eneste-tilbyder.csv`](../data/innsikt/eneste-tilbyder.csv) · Skript: [`analyse/konkurranse.py`](../analyse/konkurranse.py) · Grunnlag hentet 2026-12-01

<a id="staten-vokser"></a>
### Lønnskostnadene i staten har vokst 9 % mer enn lønnsveksten siden 2021, og 58 % av økningen er i forsvarssektoren

**9 % vekst i lønnsvolum 2021–2025, 8,8 mrd kr i 2025-kroner**

De 149 statlige virksomhetene som fører regnskap direkte mot statsbudsjettet, betalte 102,6 mrd kr i lønn i 2025, mot 77,1 mrd kr i 2021. Den gjennomsnittlige årslønnen i Norge steg 22 % i samme periode. Resten, 8,8 mrd kr eller 9 %, er vekst i antall årsverk, stillingsnivå eller overtid. Forsvarsdepartementets område står for 5,1 mrd kr av dette, 58 %. Forsvaret alene økte lønnskostnadene fra 12,2 mrd kr til 19,1 mrd kr.

*Hvorfor det betyr noe:* Lønn er den største driftsutgiften i staten. Når veksten er konsentrert, viser det hvor prioriteringene faktisk har slått inn, og hvor det er bygget opp varige kostnader som må finansieres i årene framover.

**Hvor veksten kom (departementsområde)**

| Departementsområde | Økning ut over lønnsvekst (2025-kr) | Andel av økningen |
|---|---|---|
| Forsvarsdepartementet | 5,1 mrd kr | 58 % |
| Justis- og beredskapsdepartementet | 1,7 mrd kr | 19 % |
| Barne- og familiedepartementet | 398 mill kr | 4 % |
| Nærings- og fiskeridepartementet | 339 mill kr | 4 % |
| Helse- og omsorgsdepartementet | 279 mill kr | 3 % |
| Samferdselsdepartementet | 276 mill kr | 3 % |

**Virksomhetene med størst økning**

| Virksomhet | Lønn 2021 | Lønn 2025 | Vekst ut over lønnsvekst |
|---|---|---|---|
| Forsvaret (ført under Forsvarets regnskapsadministrasjon) | 12,2 mrd kr | 19,1 mrd kr | 30 % |
| Politi- og lensmannsetaten | 12,6 mrd kr | 16,4 mrd kr | 7 % |
| Forsvarsbygg | 1,0 mrd kr | 1,8 mrd kr | 43 % |
| Barne-, ungdoms- og familiedirektoratet | 2,9 mrd kr | 3,9 mrd kr | 11 % |
| Statens vegvesen | 3,4 mrd kr | 4,4 mrd kr | 7 % |
| Forsvarsmateriell | 1,0 mrd kr | 1,5 mrd kr | 20 % |
| Politiets sikkerhetstjeneste | 548 mill kr | 916 mill kr | 38 % |
| Direktoratet for høyere utdanning og kompetanse | 130 mill kr | 402 mill kr | 154 % |

**Metode.** Lønnskostnader er summen av artskontoene 500–516 (lønn og overtid for faste og midlertidige) per organisasjonsnummer i DFØ sine rådata for bevilgningsregnskapet, alle poster. Arbeidsgiveravgift og pensjon er ikke med. Vi bruker bare virksomheter som har lønnskostnader alle fem årene, og deler veksten på SSBs indeks for gjennomsnittlig årslønn for alle lønnstakere (tabell 09786, +22 % 2021–2025). Departementsområdet er fagdepartementet for kapitlet der virksomheten har mest driftsutgifter. Forsvarets lønn føres under organisasjonsnummeret til Forsvarets regnskapsadministrasjon (kap. 1720 Forsvaret).

**Forbehold.**

- Lønnsveksten i staten kan avvike fra gjennomsnittet for alle lønnstakere. Er statens lønnsvekst lavere, er volumveksten større enn vist, og motsatt.
- Universiteter, høyskoler og andre nettobudsjetterte virksomheter er ikke med, heller ikke helseforetakene.
- Omorganiseringer flytter lønn mellom virksomheter. Virksomheter som ble opprettet eller lagt ned i perioden er ikke med (for eksempel Departementenes digitaliseringsorganisasjon fra 2025).
- Lønnskostnader er ikke det samme som antall ansatte. Høyere stillingsnivå og mer overtid gir også økning.

**Mulige legitime forklaringer.**

- Stortinget har vedtatt en kraftig opptrapping av forsvaret etter 2022, med flere vernepliktige og ansatte.
- Nye oppgaver og regelverk (for eksempel sanksjoner, beredskap og digital sikkerhet) krever flere ansatte.
- Innhenting av ansatte som tidligere ble leid inn som konsulenter, gir høyere lønn, men lavere konsulentkjøp.

**Tips til journalister.**

- Hvor mange flere årsverk har Forsvaret fått, og hvor stor del er vernepliktige?
- Hvilke sivile virksomheter vokser raskest, og hva er begrunnelsen i tildelingsbrevene?
- Se veksten i sammenheng med regjeringens mål om avbyråkratisering og effektivisering.

**Slik etterprøver du.** CSV-en har lønn per virksomhet og år. Kontroller i DFØ sin rådatafil ved å filtrere på organisasjonsnummer og artskonto 500–516. Lønnsindeksen finnes i data/innsikt/grunnlag/ssb-lonn.csv.

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2022-04/Raadata%20202112%20bevilgningsregnskap.xlsx)
- [DFØ, statsregnskapet desember 2022: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2023-02/Raadata%20202212%20bevilgningsregnskap.xlsx)
- … og 4 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/staten-vokser.csv`](../data/innsikt/staten-vokser.csv) · Skript: [`analyse/lonnsvekst.py`](../analyse/lonnsvekst.py) · Grunnlag hentet 2026-12-01

<a id="konsulenter-staten"></a>
### Statens konsulentkjøp har falt 5 % i faste kroner siden 2021, mens Forsvarsmateriell har mer enn tredoblet sine

**12,9 mrd kr til konsulenter i 2025**

Statlige virksomheter i bevilgningsregnskapet kjøpte konsulenttjenester for 12,9 mrd kr i 2025. For de 162 virksomhetene som er med alle fem årene, økte kjøpene med 13 % fra 2021, men prisene steg 19 %, så i faste kroner er det en endring på −5 %. Lønnskostnadene i de samme virksomhetene økte 33 % i samme periode. Bak gjennomsnittet skjuler det seg store forskjeller: Forsvarsmateriell kjøpte for 1,3 mrd kr i 2025 mot 388 mill kr i 2021. 43 % av alle konsulentkjøp i 2025 var IKT-utvikling. I de samme virksomhetene økte kjøp av andre tjenester, som ikke regnes som konsulenter, 34 % i faste kroner, til 26,0 mrd kr.

*Hvorfor det betyr noe:* Konsulentbruk er et av de mest omtalte effektiviseringsspørsmålene i staten. Totalen alene skjuler at noen få virksomheter står for mye av veksten.

**Største økning i faste kroner**

| Virksomhet | 2021 | 2025 | Endring i faste kroner | Konsulenter i % av lønn, 2025 |
|---|---|---|---|---|
| Forsvarsmateriell | 388 mill kr | 1,3 mrd kr | 178 % | 84 % |
| Politi- og lensmannsetaten | 317 mill kr | 702 mill kr | 87 % | 4 % |
| Forsvarsdepartementet | 460 mill kr | 811 mill kr | 48 % | 202 % |
| Statens kartverk | 86 mill kr | 270 mill kr | 164 % | 45 % |
| Utlendingsdirektoratet | 149 mill kr | 311 mill kr | 76 % | 36 % |
| Norges vassdrags- og energidirektorat (NVE) | 164 mill kr | 316 mill kr | 62 % | 45 % |
| Kriminalomsorgsdirektoratet | 49 mill kr | 129 mill kr | 123 % | 3 % |
| Norsk nukleær dekommisjonering | 151 mill kr | 246 mill kr | 38 % | 173 % |

**Største nedgang i faste kroner**

| Virksomhet | 2021 | 2025 | Endring i faste kroner | Konsulenter i % av lønn, 2025 |
|---|---|---|---|---|
| Statens vegvesen | 2,8 mrd kr | 2,3 mrd kr | −32 % | 52 % |
| Skatteetaten | 908 mill kr | 470 mill kr | −56 % | 9 % |
| Helsedirektoratet | 410 mill kr | 295 mill kr | −39 % | 35 % |
| Utdanningsdirektoratet | 277 mill kr | 209 mill kr | −36 % | 67 % |
| Direktoratet for forvaltning og økonomistyring (DFØ) | 122 mill kr | 36 mill kr | −75 % | 5 % |

**Metode.** Summen av artskontoene 670–673 per organisasjonsnummer i DFØ sine rådata for bevilgningsregnskapet, desember hvert år, alle poster. Lønn er artskontoene 50x–51x. Faste kroner er regnet om med konsumprisindeksen (årsgjennomsnitt). Vekst sammenlignes bare for virksomheter som finnes alle fem årene. Topplistene viser virksomheter som kjøpte for minst 50 mill. kr (2025-kroner) i 2021.

**Forbehold.**

- Faste kroner er regnet med konsumprisindeksen. Konsulentpriser følger ofte lønnsveksten, som var høyere. Med SSBs årslønnsindeks i stedet blir endringen for de 162 virksomhetene −7 % i stedet for −5 %, altså samme retning.
- Bare virksomheter som fører regnskap direkte mot bevilgningen (bruttobudsjetterte) er med. Universiteter, høyskoler og andre nettobudsjetterte virksomheter, helseforetak og statlige selskaper er ikke med.
- Hvordan kjøp føres (konsulent eller annen fremmed tjeneste, art 675–679) varierer mellom virksomheter. I de samme virksomhetene økte kjøp av andre fremmede tjenester fra 16,4 mrd kr i 2021 til 26,0 mrd kr i 2025 (34 % i faste kroner). Mest økte Forsvarets regnskapsadministrasjon, Barne-, ungdoms- og familiedirektoratet og Utlendingsdirektoratet. Dette er i hovedsak tjenester kjøpt inn til selve driften, ikke rådgivning, men det viser at fallet i konsulentkjøp ikke betyr at staten kjøper mindre tjenester utenfra.
- Omorganiseringer flytter tall mellom virksomheter, for eksempel da Direktoratet for e-helse ble lagt inn i Helsedirektoratet i 2024.

**Mulige legitime forklaringer.**

- Store investerings- og digitaliseringsprosjekter (for eksempel i forsvarssektoren) krever spesialkompetanse i en periode.
- Det kan være billigere å leie inn kompetanse til en avgrenset oppgave enn å ansette.
- Økt forsvarsbudsjett etter 2022 gir flere anskaffelser som må planlegges og følges opp.

**Tips til journalister.**

- Forsvarsmateriell: hva kjøpes, og er det en plan for å bygge egen kompetanse?
- Hvilke virksomheter har klart å redusere konsulentbruken, og hvordan?
- Sammenlign med regjeringens mål om redusert konsulentbruk i staten.

**Slik etterprøver du.** CSV-en har konsulentkjøp og lønn per virksomhet og år. Åpne DFØ sin rådatafil for desember, filtrer på organisasjonsnummer og artskonto 670–673 og summer kolonnen «Regnskap HIÅ».

**Kilder.**

- [DFØ, statsregnskapet desember 2021: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2022-04/Raadata%20202112%20bevilgningsregnskap.xlsx)
- [DFØ, statsregnskapet desember 2022: Rådata etter artskonto](https://www.dfo.no/sites/default/files/2023-02/Raadata%20202212%20bevilgningsregnskap.xlsx)
- … og 4 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/konsulenter-staten.csv`](../data/innsikt/konsulenter-staten.csv) · Skript: [`analyse/konsulenter.py`](../analyse/konsulenter.py) · Grunnlag hentet 2026-12-01

<a id="riksrevisjonen-forbehold"></a>
### Riksrevisjonen godkjente ikke 9 statlige årsregnskap uten forbehold for 2025, mot 1 for 2019. 4 av dem er under Forsvarsdepartementet

**9 av 233 årsregnskap for 2025**

Riksrevisjonen reviderer hvert år rundt 230–236 årsregnskap i staten. Nesten alle er uten vesentlige feil. Men antallet som får revisjonsberetning med forbehold, eller der Riksrevisjonen ikke kan uttale seg i det hele tatt, har økt: fra 1 for både 2019 og 2020 til 10 for 2024 og 9 for 2025. I snitt var det 2,3 i året for 2019–2021 og 8,7 for 2023–2025. Forsvaret har fått forbehold for 6 av de 7 regnskapsårene. For 2025 gjelder 4 av 9 saker Forsvarsdepartementets område: Forsvaret, Forsvarsbygg, Forsvarsmateriell og Forsvarets forskningsinstitutt. 3 virksomheter har fått merknad tre år på rad: Forsvaret, Forsvarsbygg og Havforskningsinstituttet.

*Hvorfor det betyr noe:* Regnskapene er grunnlaget for at Stortinget kan kontrollere at pengene brukes slik det er vedtatt. Når samme virksomhet får forbehold flere år på rad, kan det tyde på at problemene ikke er løst. For 2025 skriver Riksrevisjonen også at det er usikkerhet om vesentlige beløp i statsregnskapet, knyttet til Nav, Forsvarsbygg og Skatteetaten.

**Årsregnskap med forbehold eller uten konklusjon per år**

| Regnskapsår | Reviderte årsregnskap | Med forbehold eller uten konklusjon | Andel | Herav Forsvarsdepartementets område |
|---|---|---|---|---|
| 2019 | 230 | 1 | 0,4 % | 1 |
| 2020 | 233 | 1 | 0,4 % | 1 |
| 2021 | 235 | 5 | 2,1 % | 1 |
| 2022 | 236 | 5 | 2,1 % | 0 |
| 2023 | 235 | 7 | 3,0 % | 2 |
| 2024 | 230 | 10 | 4,3 % | 2 |
| 2025 | 233 | 9 | 3,9 % | 4 |

**Virksomheter som har fått forbehold to år eller mer**

| Virksomhet | Departement | Antall år | År |
|---|---|---|---|
| Forsvaret | Forsvarsdepartementet | 6 | 2019, 2020, 2021, 2023, 2024, 2025 |
| Folkehelseinstituttet | Helse- og omsorgsdepartementet | 3 | 2022, 2024, 2025 |
| Forsvarsbygg | Forsvarsdepartementet | 3 | 2023, 2024, 2025 |
| Havforskningsinstituttet | Nærings- og fiskeridepartementet | 3 | 2023, 2024, 2025 |
| Arbeids- og velferdsetaten (Nav) | Arbeids- og inkluderingsdepartementet | 2 | 2024, 2025 |
| Kriminalomsorgsdirektoratet | Justis- og beredskapsdepartementet | 2 | 2023, 2024 |
| Statens vegvesen | Samferdselsdepartementet | 2 | 2021, 2024 |

**Metode.** For 2019–2023 har vi talt virksomhetene som er navngitt i kapitlet om finansiell revisjon i hvert års Dokument 1, og kontrollert mot Riksrevisjonens tabell over årsregnskap med vesentlige feil og mangler (tabell 11 i Dokument 1 (2024–2025)). I tillegg teller vi forbeholdet om Forsvarets regnskap for 2021, som Riksrevisjonen tok fordi revisjonen ikke kunne gjennomføres fullt ut under pandemien. For 2024 og 2025 bruker vi listene i de årlige rapportene. Både «revisjonsberetning med forbehold» og «kan ikke uttale oss» er talt med. Hver rad i grunnlaget har kilde og kapittel.

**Forbehold.**

- Et forbehold gjelder bestemte poster i regnskapet, ikke hele regnskapet. Det betyr ikke at penger er borte eller misbrukt.
- Tallene er hentet for hånd fra rapporter med ulikt format. Tabell 11 i Dokument 1 (2024–2025) har en summerad for 2022 som viser 5, mens departementstallene i samme tabell summerer til 6. Vi har talt virksomhetene som er navngitt i Dokument 1 (2023–2024), som er 5.
- Vi har ikke undersøkt om Riksrevisjonens revisjonsmetode er endret i perioden. Legger revisjonen mer vekt på for eksempel kontroll av IT-systemer enn før, kan noe av økningen skyldes strengere revisjon og ikke dårligere regnskap.
- Antallet er lite, så ett eller to regnskap fra eller til gir store prosentvise utslag.

**Mulige legitime forklaringer.**

- Forsvarssektoren har fått mye større budsjetter og flere store anskaffelser på kort tid, noe som gir mer press på økonomifunksjonen.
- Omorganiseringer og nye IT-systemer (for eksempel nye lager- og økonomisystemer) gir ofte feil i overgangsåret.
- Pandemien gjorde det umulig å revidere graderte opplysninger i Forsvaret fullt ut i 2020 og 2021.
- Flere forbehold gjelder statlige regnskapsstandarder (periodisering, varelager, avsetninger) som ikke påvirker hva som er brukt av bevilgningen.

**Tips til journalister.**

- Forsvaret har fått forbehold nesten hvert år siden 2019. Hva har departementet gjort, og hva sier de om når det blir løst?
- Fire av ni saker for 2025 er under Forsvarsdepartementet samtidig som forsvarsbudsjettet vokser kraftig. Har økonomistyringen holdt tritt?
- Nav og Skatteetaten: Riksrevisjonen kan ikke bekrefte store utbetalinger og innbetalinger på grunn av svak kontroll i IT-systemene. Hvem har ansvaret?
- Forsvarsbygg og Havforskningsinstituttet har fått forbehold tre år på rad, Folkehelseinstituttet tre av de fire siste årene. Hva er gjort?

**Slik etterprøver du.** CSV-en har én rad per årsregnskap med kilde og kapittel. Åpne Dokument 1 for året (lenkene under) og les kapitlet om finansiell revisjon, eller sidene om regnskapsrevisjon 2024 og 2025 på riksrevisjonen.no.

**Kilder.**

- [Riksrevisjonen: Dokument 1 (2020–2021), revisjonen av 2019](https://stortinget.no/globalassets/pdf/dokumentserien/2020-2021/dok1-202021.pdf)
- [Riksrevisjonen: Dokument 1 (2021–2022), revisjonen av 2020](https://stortinget.no/globalassets/pdf/dokumentserien/2021-2022/dok1-202122.pdf)
- … og 5 filer til fra samme kilde (se JSON)

Data: [`data/innsikt/riksrevisjonen-forbehold.csv`](../data/innsikt/riksrevisjonen-forbehold.csv) · Skript: [`analyse/riksrevisjonen.py`](../analyse/riksrevisjonen.py) · Grunnlag hentet 2026-12-01

<a id="kommuner-kostra"></a>
### 195 av 357 kommuner skiller seg tydelig ut fra like kommuner på minst ett tjenesteområde

**223 områder der en kommune bruker tydelig mer enn like kommuner, og 95 der den bruker tydelig mindre**

KOSTRA 2025: Hver kommune er sammenlignet med de andre kommunene i samme KOSTRA-gruppe, altså kommuner av omtrent samme størrelse og med omtrent like store frie inntekter. På 223 tjenesteområder bruker en kommune minst 30 % mer enn midten av gruppen, og på 95 minst 30 % mindre, både i 2024 og 2025.

*Hvorfor det betyr noe:* Skatt og rammetilskudd fra staten er kommunenes frie inntekter, og kommunestyret bestemmer selv hvordan de brukes. Når en kommune bruker mye mer eller mindre enn kommuner som ligner, er det et naturlig spørsmål hvorfor.

**Største forskjeller over like kommuner i 2025, i kroner per innbygger**

| Kommune | Tjenesteområde | Kommunen | Like kommuner (median) | Enhet | Forskjell |
|---|---|---|---|---|---|
| Kvæfjord | Helse- og omsorg | 83 043 kr | 50 778 kr | kr per innbygger | 64 % |
| Loppa | Helse- og omsorg | 88 564 kr | 57 619 kr | kr per innbygger | 54 % |
| Utsira | Administrasjon | 54 626 kr | 26 983 kr | kr per innbygger | 102 % |
| Modalen | Helse- og omsorg | 91 179 kr | 64 660 kr | kr per innbygger | 41 % |
| Ullensvang | Helse- og omsorg | 60 454 kr | 39 736 kr | kr per innbygger | 52 % |
| Bykle | Eiendomsforvaltning | 40 436 kr | 21 753 kr | kr per innbygger | 86 % |
| Bykle | Kultursektoren | 29 077 kr | 11 592 kr | kr per innbygger | 151 % |
| Bremanger | Helse- og omsorg | 63 553 kr | 47 142 kr | kr per innbygger | 35 % |
| Åseral | Eiendomsforvaltning | 29 504 kr | 13 234 kr | kr per innbygger | 123 % |
| Hol | Helse- og omsorg | 57 311 kr | 41 052 kr | kr per innbygger | 40 % |

**Metode.** Netto driftsutgifter per tjenesteområde i 2024 og 2025 (SSB tabell 12362, kommunekonsern, art AGD2), for de 14 områdene som i hovedsak betales med frie inntekter. Grunnskole er delt på innbyggere 6–15 år, barnehage på 1–5 år, barnevern på 0–22 år og sosialtjenesten på 20–66 år, slik SSB gjør i nøkkeltallene. De andre er per innbygger. Folkemengden er per 1. januar året etter regnskapsåret (SSB tabell 07459). Hver kommune sammenlignes med de andre kommunene i sin KOSTRA-gruppe (SSB, kommunegruppering 2020). Oslo er alene i gruppe 13 og sammenlignes med gruppe 12, de største kommunene. Et område er et avvik når kommunen ligger minst 30 % over eller under medianen i gruppen, er høyere (lavere) enn minst ni av ti av de andre, og forskjellen er minst 1 000 kr per innbygger, og alt dette gjelder både i 2024 og 2025. Negative netto utgifter (for eksempel når salg eller refusjoner er større enn utgiftene) regnes ikke som lave utgifter.

**Forbehold.**

- KOSTRA-gruppene tar hensyn til størrelse og økonomi, ikke til alle forskjeller i behov. Lange avstander, mange eldre eller mange med store hjelpebehov gir høyere utgifter uten at tjenesten er dyrere å drive.
- Netto driftsutgifter er utgifter minus egne inntekter som gebyrer og refusjoner. En kommune som får mye refusjon fra staten, for eksempel for ressurskrevende tjenester, får lavere netto utgifter.
- Kommuner fører utgifter litt ulikt, særlig mellom helse og omsorg, sosialtjenesten og administrasjon. Se på flere år før du trekker en konklusjon.
- Lavere utgifter kan bety effektiv drift, men også et dårligere tilbud. Tallet sier ikke noe om kvaliteten.
- Helse og omsorg er per innbygger. Andelen eldre forklarer mye av forskjellene, så sjekk aldersprofilen før du sammenligner.

**Mulige legitime forklaringer.**

- Bosettingsmønster og avstander
- Mange eldre eller barn
- Store enkeltbrukere med ressurskrevende tjenester
- Bevisste politiske prioriteringer
- Ulik regnskapsføring mellom tjenesteområder

**Tips til journalister.**

- Hvorfor bruker kommunen mer enn naboer av samme størrelse på dette området?
- Hva får innbyggerne igjen: dekningsgrad, kvalitet og ventetid i samme område (KOSTRA har også disse tallene)?
- Er avviket nytt i år, eller har det vært slik lenge?

**Slik etterprøver du.** Finn kommunen i SSB tabell 12362 (eller Kommunefakta på ssb.no). Tallet per innbygger skal være det samme. Barnehage per innbygger 1–5 år er likt SSBs nøkkeltall i tabell 13502 (sjekket for sju kommuner, avvik under 10 kr). Grunnskole per innbygger 6–15 år ligger opptil 4 % over nøkkeltallet i tabell 12255, fordi tjenesteområdet i 12362 tar med mer enn de fire funksjonene (202, 215, 222 og 223) nøkkeltallet bygger på. Rekkefølgen i gruppen endres lite av dette.

**Kilder.**

- [SSB: KOSTRA tabell 12362, utgifter til tjenesteområdene, kommunekonsern](https://www.ssb.no/statbank/table/12362)
- [SSB KLASS 112: KOSTRA-kommunegruppering 2020, kommuneinndeling 2024](https://www.ssb.no/klass/klassifikasjoner/112)
- [SSB tabell 07459: Folkemengde etter region og alder](https://www.ssb.no/statbank/table/07459)

Data: [`data/innsikt/kommuner-kostra.csv`](../data/innsikt/kommuner-kostra.csv) · Skript: [`analyse/kommuner.py`](../analyse/kommuner.py) · Grunnlag hentet 2026-12-01

<a id="helseforetak"></a>
### Finnmarkssykehuset bruker 55 % mer per gjennomsnittlige sykehusbehandling enn midten av helseforetakene, og pasientene i Helse Møre og Romsdal venter 34 % lenger

**62 691 kr per DRG-poeng i landet i 2025**

En gjennomsnittlig sykehusbehandling (ett DRG-poeng) kostet 62 691 kr i 2025. Mellom de 19 helseforetakene vi sammenligner  går kostnaden fra 52 132 kr i Sykehuset i Vestfold til 95 685 kr i Finnmarkssykehuset. 9 foretak skiller seg tydelig ut på kostnad, ventetid eller fristbrudd. Helse Nord-Trøndelag er både dyrere og har lengre ventetid eller flere fristbrudd enn de andre.

*Hvorfor det betyr noe:* Sykehusene er den største enkeltposten i statsbudsjettet. Om et foretak bruker mer per behandling uten at pasientene får raskere hjelp, er det et spørsmål om hvordan pengene brukes.

**Alle helseforetakene, dyreste først**

| Helseforetak | Kr per DRG-poeng 2025 | Ventetid 2025 (dager) | Fristbrudd 2024 |
|---|---|---|---|
| Finnmarkssykehuset | 95 685 | 58,2 | 7,7 % |
| Universitetssykehuset i Nord-Norge | 74 113 | 74,0 | 11,1 % |
| Helgelandssykehuset | 74 015 | 72,3 | 12,4 % |
| Helse Nord-Trøndelag | 72 606 | 77,8 | 7,7 % |
| Nordlandssykehuset | 69 891 | 64,8 | 10,5 % |
| Helse Møre og Romsdal | 68 463 | 86,7 | 20,4 % |
| Helse Førde | 67 299 | 67,5 | 9,6 % |
| St. Olavs hospital | 66 531 | 56,8 | 9,1 % |
| Oslo universitetssykehus | 65 100 | 61,6 | 3,6 % |
| Akershus universitetssykehus | 62 429 | 62,5 | 15,6 % |
| Sørlandet sykehus | 60 731 | 74,8 | 10,4 % |
| Helse Stavanger | 60 264 | 64,4 | 9,8 % |
| Helse Bergen | 59 165 | 65,0 | 7,2 % |
| Helse Fonna | 58 960 | 62,9 | 11,6 % |
| Vestre Viken | 58 568 | 66,0 | 9,4 % |
| Sykehuset Innlandet | 57 440 | 69,1 | 9,0 % |
| Sykehuset Østfold | 56 838 | 63,3 | 21,3 % |
| Sykehuset Telemark | 54 952 | 64,5 | 7,6 % |
| Sykehuset i Vestfold | 52 132 | 60,9 | 11,0 % |

**Metode.** Kostnad per DRG-poeng er SAMDATAs kostnader til pasientbehandling uten pensjon, delt på DRG-poengene for døgn, dag og poliklinikk i 2025, slik Helsedirektoratet regner produktivitet. Ventetid er gjennomsnittlig ventetid til påbegynt helsehjelp i somatikk i 2025 fra Norsk pasientregister, for pasienter behandlet av foretaket. Fristbrudd er andelen pasienter i somatikk som startet behandling etter fristen, fra Helsedirektoratets kvalitetsindikator for 2024 (siste år publisert). Hvert foretak sammenlignes med midten (medianen) av de 18 andre. Avvik: kostnaden minst 15 % over eller under, ventetiden minst 20 % lengre eller kortere, eller andelen fristbrudd minst 50 % høyere eller lavere. Private ideelle sykehus med avtale er ikke med, fordi de ikke har samme oppgaver.

**Forbehold.**

- DRG-poeng fanger opp hvor tung behandlingen er, men ikke alt. Foretak med lange avstander, mange små sykehus eller mange akutte pasienter har høyere kostnad uten at de driver dårligere. Helsedirektoratet justerer ikke for dette i tallet vi bruker.
- Universitetssykehusene har de tyngste pasientene og mer forskning og utdanning. Forskning er trukket fra kostnadene, men ikke alt ekstraarbeid med utdanning og beredskap.
- Tallene er ikke fra samme år: kostnad og ventetid er fra 2025 og 2025, fristbrudd fra 2024, som er det siste året Helsedirektoratet har publisert for hvert foretak.
- Ventetiden gjelder pasienter som fikk behandling hos foretaket, ikke pasienter som bor der. Pasienter som venter lenge kan velge et annet sykehus.
- SAMDATA og fristbruddene er lest av fra Helsedirektoratets offentlige rapporter, som ikke har nedlastbare filer. Tallene vi brukte ligger i CSV-en.
- Sunnaas sykehus er et spesialsykehus for rehabilitering. Det er med i tabellen, men ikke i sammenligningen.

**Mulige legitime forklaringer.**

- Spredt bosetting gir mange små sykehus og vaktlag, og det koster mer per pasient (særlig i Nord-Norge).
- Helse Midt-Norge tok i bruk ny pasientjournal (Helseplattformen) i 2022–2023, og det påvirket ventetider og fristbrudd i Helse Møre og Romsdal og St. Olavs hospital.
- Foretak som bygger nytt sykehus eller har høye kapitalkostnader får høyere kostnad per behandling i noen år.
- Høy kostnad kan gi kortere ventetid. Vi viser alle tre tallene sammen, så man ser om pengene gir raskere hjelp.

**Tips til journalister.**

- Finnmarkssykehuset: hva forklarer kostnadsnivået, og hva er planen?
- Helse Møre og Romsdal: hvorfor venter pasientene lenger enn i andre foretak?
- Hvilke foretak har både lav kostnad og kort ventetid, og hva gjør de annerledes?

**Slik etterprøver du.** CSV-en har alle tre tallene for hvert foretak. Kostnad per DRG-poeng: åpne SAMDATA-rapporten om produktivitet, fanen Grunnlagstall, og del «Kostnader til pasientbehandling ekskl. pensjon» på «DRG-poeng, totalt». Ventetid: årsfilen fra NPR, arket «Ventetider_År HF», fagområde Somatikk. Fristbrudd: kvalitetsindikatoren, fanen Tabell.

**Kilder.**

- [SAMDATA spesialisthelsetjenesten: Produktivitet i somatisk spesialisthelsetjeneste (Helsedirektoratet), grunnlagstall 2025](https://www.helsedirektoratet.no/statistikk/samdata-spesialisthelsetjenesten/produktivitet-i-somatisk-spesialisthelsetjeneste)
- [Norsk pasientregister (FHI): Ventetider, henvisninger og fristbrudd, årsfil 2025](https://www.fhi.no/he/npr/statistikk-npr/nedlasting-av-data/)
- [Nasjonal kvalitetsindikator: Fristbrudd for pasienter som har påbegynt helsehjelp i somatisk helsetjeneste (Helsedirektoratet), 2024](https://www.helsedirektoratet.no/statistikk/kvalitetsindikatorer/sykehusopphold/fristbrudd-for-pasienter-som-har-startet-helsehjelp-i-somatisk-helsetjeneste)

Data: [`data/innsikt/helseforetak.csv`](../data/innsikt/helseforetak.csv) · Skript: [`analyse/helseforetak.py`](../analyse/helseforetak.py) · Grunnlag hentet 2026-12-01

<a id="universiteter"></a>
### Universitetet i Tromsø - Norges arktiske universitet og Norges miljø- og biovitenskapelige universitet koster minst 36 % mer enn studiepoengene og forskningen deres tilsier, før det er tatt hensyn til fagene

**55,7 mrd kr i driftskostnader i 2025**

De statlige universitetene og høyskolene brukte 55,7 mrd kr i 2025. De produserer to ting: studiepoeng og forskning. Ser vi på dem samlet, koster 60 studiepoeng (ett års studier) i gjennomsnitt 145 000 kr og ett publiseringspoeng 526 000 kr. Med de prisene regner vi ut hva hver institusjon «burde» koste. 6 institusjoner ligger minst 15 % over eller under både i 2024 og 2025.

*Hvorfor det betyr noe:* Universitetene og høyskolene får nesten alle pengene sine fra staten. Kostnad per studiepoeng alene straffer dem som forsker mye, og kostnad per publikasjon straffer dem som underviser mye. Derfor ser vi på begge samtidig.

**Statlige universiteter og høyskoler 2025, mest over forventet først**

| Institusjon | Kr per 60 studiepoeng | Kr per publiseringspoeng | Mot forventet |
|---|---|---|---|
| Universitetet i Tromsø - Norges arktiske universitet | 461 000 kr | 1 265 000 kr | 37 % |
| Norges miljø- og biovitenskapelige universitet | 458 000 kr | 1 262 000 kr | 36 % |
| Nord universitet | 298 000 kr | 1 431 000 kr | 17 % |
| Universitetet i Bergen | 418 000 kr | 969 000 kr | 12 % |
| Høgskulen på Vestlandet | 235 000 kr | 1 792 000 kr | 10 % |
| Norges handelshøyskole | 266 000 kr | 1 315 000 kr | 6 % |
| Høgskolen i Østfold | 225 000 kr | 1 608 000 kr | 3 % |
| Universitetet i Sørøst-Norge | 232 000 kr | 1 459 000 kr | 1 % |
| Høgskulen i Volda | 204 000 kr | 1 750 000 kr | −1 % |
| Universitetet i Oslo | 480 000 kr | 722 000 kr | −3 % |
| Norges teknisk-naturvitenskapelige universitet | 322 000 kr | 890 000 kr | −4 % |
| OsloMet – storbyuniversitetet | 221 000 kr | 1 290 000 kr | −6 % |
| Universitetet i Stavanger | 278 000 kr | 915 000 kr | −9 % |
| Universitetet i Innlandet | 192 000 kr | 1 192 000 kr | −16 % |
| Universitetet i Agder | 211 000 kr | 1 007 000 kr | −17 % |
| Norges idrettshøgskole | 311 000 kr | 689 000 kr | −19 % |
| Høgskolen i Molde, vitenskapelig høgskole i logistikk | 186 000 kr | 1 013 000 kr | −23 % |

**Metode.** Driftskostnader (DBH tabell 902), studiepoeng i 60-studiepoengsenheter (tabell 900, all ny produksjon) og publiseringspoeng (tabell 373) per institusjon. Kostnad per studiepoeng og per publiseringspoeng sammenlignes med midten av institusjoner av samme type (universiteter for seg, høyskoler for seg). For regelen bruker vi en enkel modell: driftskostnad = a × studiepoeng + b × publiseringspoeng, tilpasset med minste kvadraters metode på alle de 17 statlige institusjonene hvert år. Forskjellen mellom faktisk og forventet kostnad er avviket. En institusjon er med på listen når avviket er minst 15 % i samme retning både i 2024 og 2025. Private høyskoler er ikke med.

**Forbehold.**

- Fagene koster ulikt. Medisin, veterinærfag, odontologi, lab- og kunstfag koster mye mer per student enn samfunnsfag. Institusjoner med mange slike fag (for eksempel NMBU med veterinærutdanningen og UiT med medisin) vil ligge over i en modell som ikke skiller mellom fag.
- Publiseringspoeng måler bare vitenskapelige artikler og bøker, ikke formidling, innovasjon, oppdrag eller kunstnerisk arbeid.
- Driftskostnadene omfatter også oppdrag og eksternt finansiert forskning, museer, bygg og drift av campus. Institusjoner med mange campuser eller store museer får høyere kostnad.
- Modellen er en enkel tilpasning til tallene, ikke en norm for hva institusjonene skal koste. Den viser hvem som skiller seg ut, ikke hvorfor.
- Norges musikkhøgskole, Arkitektur- og designhøgskolen og Samisk høgskole er ikke med i sammenligningen (kunstfag, publiserer ikke vitenskapelig; eget samfunnsoppdrag med svært få studenter).

**Mulige legitime forklaringer.**

- Dyre fag som medisin, veterinærfag og laboratoriefag krever mer utstyr og tettere oppfølging.
- Desentraliserte studiesteder og campuser i distriktene er et politisk mål som koster mer per student.
- Lav kostnad kan bety effektiv drift, men også store kull og lite oppfølging av hver student.

**Tips til journalister.**

- Universitetet i Tromsø - Norges arktiske universitet: hvor mye av forskjellen skyldes fagene, og hvor mye er drift?
- Hvilke institusjoner får mye ut av pengene, og hva gjør de annerledes?
- Sammenlign med regjeringens krav om effektivisering (ABE-reformen) i sektoren.

**Slik etterprøver du.** CSV-en har kostnad, studiepoeng og publiseringspoeng for hver institusjon. Hent de samme tallene fra DBH (tabell 902, 900 og 373) for institusjonskoden, og del kostnaden på studiepoengene og publiseringspoengene.

**Kilder.**

- [DBH (HK-dir) tabell 902: Økonomi per institusjon](https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/okonomi)
- [DBH (HK-dir) tabell 900: Studiepoengproduksjon](https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/studenter)
- [DBH (HK-dir) tabell 373: Publiseringspoeng](https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/forskning)

Data: [`data/innsikt/universiteter.csv`](../data/innsikt/universiteter.csv) · Skript: [`analyse/universiteter.py`](../analyse/universiteter.py) · Grunnlag hentet 2026-12-01

<a id="politidistrikter"></a>
### Oppklarte saker tok 128 dager i Agder politidistrikt, mot 94 i midten av distriktene. Finnmark bruker mest per anmeldt lovbrudd, men oppklarer også mest

**20,0 mrd kr i driftskostnader i de 12 politidistriktene i 2025**

De tolv politidistriktene brukte 20,0 mrd kr i 2025. Vi har sammenlignet hvert distrikt med midten av de elleve andre på tre mål: kostnad per anmeldt lovbrudd, hvor stor andel av de etterforskede lovbruddene som ble oppklart, og hvor lang tid oppklarte saker tok. 7 distrikter skiller seg tydelig ut på minst ett av dem. Agder brukte lengst tid: 128 dager i snitt for oppklarte saker, mot 94 dager i midten.

*Hvorfor det betyr noe:* Politiet er organisert i tolv distrikter med samme oppdrag. Store forskjeller i kostnad, oppklaring og tid er et naturlig sted å spørre hvorfor.

**Alle politidistriktene 2025, dyrest per anmeldt lovbrudd først**

| Politidistrikt | Kr per anmeldt lovbrudd | Oppklart | Saksbehandlingstid, oppklarte (dager) |
|---|---|---|---|
| Finnmark | 146 000 kr | 60 % | 86 |
| Nordland | 87 000 kr | 43 % | 108 |
| Troms | 85 000 kr | 48 % | 108 |
| Møre og Romsdal | 66 000 kr | 55 % | 76 |
| Innlandet | 60 000 kr | 46 % | 89 |
| Vest | 59 000 kr | 40 % | 94 |
| Sør-Vest | 54 000 kr | 34 % | 101 |
| Oslo | 54 000 kr | 30 % | 84 |
| Trøndelag | 54 000 kr | 33 % | 101 |
| Øst | 54 000 kr | 39 % | 72 |
| Agder | 51 000 kr | 34 % | 128 |
| Sør-Øst | 50 000 kr | 37 % | 105 |

**Metode.** Driftskostnader per politidistrikt i faste 2025-kroner fra Politiets ressursanalyse, delt på anmeldte lovbrudd med gjerningssted i distriktet (SSB tabell 08485). Oppklaringsprosent for etterforskede lovbrudd fra SSB tabell 09408. Saksbehandlingstid er gjennomsnittlig tid for oppklarte saker som ble påtaleavgjort i 2025, fra Politiets straffesaksrapport. Hvert distrikt sammenlignes med midten (medianen) av de elleve andre. Avvik: kostnaden minst 25 % over eller under, oppklaringsprosenten minst 20 % høyere eller lavere, eller saksbehandlingstiden minst 20 % lengre eller kortere. Driftskostnader og saksbehandlingstid er skrevet av fra figurer i Politidirektoratets rapporter.

**Forbehold.**

- Få anmeldelser gir høy kostnad per anmeldelse. I distrikter med lange avstander og få innbyggere må politiet likevel ha vakter og patruljer, så kostnaden per anmeldelse blir høy uten at driften er dårligere. Kostnad per innbygger står i CSV-en.
- Oslo politidistrikt har oppgaver for hele landet (beredskap, ambassader, statsbesøk, grensekontroll på Gardermoen ligger i Øst) som ikke henger sammen med anmeldelser i distriktet.
- Oppklaringsprosenten avhenger av hva som anmeldes. Trafikk- og narkotikasaker avdekkes ofte av politiet selv og blir nesten alltid oppklart. CSV-en har også oppklaringsprosenten uten trafikk og rus, som gir de samme distriktene på topp og bunn.
- Saksbehandlingstid og driftskostnader er lest av fra figurer i Politidirektoratets PDF-rapporter, fordi tallene ikke finnes som data. Avlesningen er kontrollert (se etterprøvingen).
- Saksbehandlingstiden finnes bare for 2025 per distrikt. Kostnad og oppklaring er også vist for året før i CSV-en.

**Mulige legitime forklaringer.**

- Spredt bosetting gir mange små lensmannskontorer og lange utrykninger, og det koster mer per sak.
- Et distrikt som prioriterer de tunge sakene (vold, overgrep, økonomi) får lengre saksbehandlingstid og lavere oppklaring, men kan gjøre det riktige.
- Høy oppklaring kan komme av mange saker politiet avdekker selv, som fartskontroller.

**Tips til journalister.**

- Agder: hvorfor tar oppklarte saker lengre tid enn i andre distrikter?
- Hvilke distrikter har både lav kostnad og høy oppklaring, og hva gjør de annerledes?
- Henger saksbehandlingstiden sammen med antall etterforskere per sak?

**Slik etterprøver du.** Oppklaringsprosent og anmeldelser kan hentes direkte fra SSB-tabellene. Driftskostnader: Politiets ressursanalyse 2025, figur B.2. Saksbehandlingstid: Politiets straffesaksbehandling 2025, figur 3.3.3.

**Kilder.**

- [Politidirektoratet: Politiets ressursanalyse 2025 (POD-rapport 2/2026), figur B.2 og tabell 3.4](https://www.politiet.no/globalassets/tall-og-fakta/bemanning-ressurser-og-dekningsgrad/ressursanalyser/politiets-ressursanalyse-2025.pdf)
- [SSB tabell 09408: Lovbrudd etterforsket, etter politidistrikt. Oppklaringsprosent](https://www.ssb.no/statbank/table/09408)
- [Politidirektoratet: Politiets straffesaksbehandling 2025 (POD-rapport 1/2026), figur 3.3.3](https://politiet.no/globalassets/dokumenter-strategier-og-horinger/pod/arsrapport-2025/vedlegg-1-politiets-straffesaksbehandling.-politiet-og-riksadvokaten.pdf)
- [SSB tabell 08485: Anmeldte lovbrudd, etter politidistrikt](https://www.ssb.no/statbank/table/08485)

Data: [`data/innsikt/politidistrikter.csv`](../data/innsikt/politidistrikter.csv) · Skript: [`analyse/politi.py`](../analyse/politi.py) · Grunnlag hentet 2026-12-01

<a id="tingretter"></a>
### 2 tingretter bruker minst 30 % lengre tid enn de andre på samme type saker, to år på rad. I Hordaland tok straffesaker med meddommere 5,3 måneder, mot 2,8 i midten

**5,3 måneder i snitt for en tvistesak i 2024**

Domstoladministrasjonen publiserer hvor lang tid sakene tar i hver av de 23 tingrettene. Vi har sammenlignet hver tingrett med midten av de 22 andre for tvistesaker, straffesaker med meddommere og saker etter barneloven. 3 tingretter ligger minst 30 % over eller under for minst én sakstype både i 2023 og 2024. Kostnad per sak kan ikke regnes ut per tingrett, fordi Domstoladministrasjonen ikke publiserer kostnader per domstol.

*Hvorfor det betyr noe:* Lang saksbehandlingstid betyr at folk venter lenger på å få avgjort en tvist, en straffesak eller hvor barna skal bo. Tingrettene har samme oppgaver, så store forskjeller er verdt å spørre om.

**Saksbehandlingstid i tingrettene 2024, måneder**

| Tingrett | Tvistesaker 2024 (mnd) | Meddomsrett 2024 (mnd) | Barneloven 2024 (mnd) |
|---|---|---|---|
| Agder | 5,3 | 2,5 | 8,5 |
| Buskerud | 4,9 | 2,3 | 8,1 |
| Follo og Nordre Østfold | 4,9 | 2,7 | 7,1 |
| Haugaland og Sunnhordland | 5,6 | 2,4 | 7,6 |
| Helgeland | 4,9 | 2,8 | 7,6 |
| Hordaland | 8,1 | 5,3 | 13,1 |
| Indre- og Østre Finnmark | 4,4 | 2,8 | 8,6 |
| Midtre Hålogaland | 5,1 | 2,6 | 8,0 |
| Møre og Romsdal | 5,1 | 2,8 | 7,3 |
| Nord-Troms og Senja | 5,1 | 1,9 | 7,6 |
| Oslo | 4,5 | 3,0 | 9,0 |
| Ringerike, Asker og Bærum | 5,9 | 4,2 | 8,8 |
| Romerike og Glåmdal | 5,9 | 4,3 | 8,3 |
| Salten og Lofoten | 6,0 | 3,1 | 9,2 |
| Sogn og Fjordane | 6,6 | 3,3 | 11,3 |
| Søndre Østfold | 5,2 | 2,5 | 10,0 |
| Sør-Rogaland | 4,7 | 1,6 | 6,6 |
| Telemark | 6,6 | 2,5 | 10,1 |
| Trøndelag | 3,7 | 1,4 | 4,4 |
| Vestfold | 6,1 | 3,3 | 9,5 |
| Vestre Finnmark | 5,2 | 2,4 | 6,5 |
| Vestre Innlandet | 6,0 | 3,1 | 9,4 |
| Østre Innlandet | 5,5 | 3,3 | 8,6 |

**Metode.** Gjennomsnittlig saksbehandlingstid i måneder per tingrett og sakstype fra Domstoladministrasjonens statistikk for 2023 og 2024. Hver tingrett sammenlignes med midten (medianen) av de 22 andre. Et avvik er når tiden er minst 30 % lengre eller kortere både i 2023 og 2024. Enedommersaker (tilståelsessaker) er ikke med, fordi de tar noen dager og små forskjeller gir store prosenter.

**Forbehold.**

- Tingretter med få saker kan få store utslag av noen få lange saker. Antall saker står i CSV-en.
- Saksbehandlingstiden sier ikke noe om kostnad eller kvalitet. Domstoladministrasjonen publiserer ikke kostnader eller årsverk per tingrett.
- Sakene er ikke like tunge overalt. En tingrett med mange store straffesaker (for eksempel narkotika eller økonomi) får lengre tid.
- Siste publiserte tall per tingrett er for 2024.

**Mulige legitime forklaringer.**

- Ledige dommerstillinger, sykefravær eller en stor enkeltsak kan gi lang saksbehandlingstid i en periode.
- Domstolsreformen i 2021 slo sammen tingretter, og omstillingen kan ha påvirket tidene.
- Kort tid kan bety effektiv drift, men også at sakene er enklere.

**Tips til journalister.**

- Hordaland: hva er grunnen til at straffesaker med meddommere tar lengre tid enn i andre tingretter?
- Hvilke tingretter har kort saksbehandlingstid på alle sakstyper, og hva gjør de?
- Hvor lenge venter familier på avgjørelse i saker etter barneloven der du bor?

**Slik etterprøver du.** Åpne PDF-en fra Domstoladministrasjonen og finn tabellene for saksbehandlingstid. Tallene i CSV-en er de samme.

**Kilder.**

- [Domstoladministrasjonen: Tingrettene 2020–2024, saksavvikling og saksbehandlingstid per tingrett](https://www.domstol.no/contentassets/b6c751a96c724cfdad1d2b6c671eff7f/tingrettene-2020-2024.pdf)

Data: [`data/innsikt/tingretter.csv`](../data/innsikt/tingretter.csv) · Skript: [`analyse/domstoler.py`](../analyse/domstoler.py) · Grunnlag hentet 2026-12-01

<a id="grunnskole"></a>
### Kommuner som bruker mer på skolen, løfter ikke elevene mer. I 5 kommuner som bruker minst 10 % mer enn like kommuner, får elevene lavere karakterer enn bakgrunnen tilsier, to perioder på rad

**6 kommuner skiller seg ut på kostnad og skolebidrag**

Vi har sammenlignet hva 320 kommuner bruker på grunnskolen per innbygger 6–15 år med Udirs skolebidrag for ungdomstrinnet, som viser om elevene får bedre eller dårligere karakterer enn foreldrenes utdanning og andre bakgrunnsforhold tilsier. Det er nesten ingen sammenheng mellom de to (korrelasjon −0,05, der 0 er ingen sammenheng). Av de 69 kommunene som brukte minst 10 % mer enn like kommuner i 2025, hadde 8 et skolebidrag klart over null og 17 klart under null. Kvinnherad brukte 20 % mer enn like kommuner, og elevene fikk 1,1 karakterpoeng mindre enn forventet.

*Hvorfor det betyr noe:* Grunnskolen er kommunenes største tjenesteområde etter helse og omsorg. Skolebidraget er det beste offentlige målet på hva skolen tilfører, fordi det tar hensyn til elevenes bakgrunn.

**Dyrere enn like kommuner, og lavere skolebidrag enn forventet**

| Kommune | Kr per innbygger 6–15 år, 2025 | Like kommuner | Forskjell | Skolebidrag 2024+2025 |
|---|---|---|---|---|
| Kvinnherad | 210 000 kr | 174 000 kr | 20 % | −1,1 |
| Hjelmeland | 259 000 kr | 219 000 kr | 18 % | −2,5 |
| Bø | 229 000 kr | 199 000 kr | 15 % | −4,3 |
| Voss | 185 000 kr | 162 000 kr | 15 % | −2,0 |
| Tvedestrand | 200 000 kr | 175 000 kr | 14 % | −2,4 |

**Billigere enn like kommuner, og høyere skolebidrag**

| Kommune | Kr per innbygger 6–15 år, 2025 | Like kommuner | Forskjell | Skolebidrag 2024+2025 |
|---|---|---|---|---|
| Sula | 146 000 kr | 175 000 kr | −17 % | +2,1 |

**Metode.** Netto driftsutgifter til grunnskolesektoren (funksjon 202, 215, 222 og 223) per innbygger 6–15 år fra KOSTRA, 2024 og 2025. Hver kommune sammenlignes med midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). Skolebidraget for ungdomstrinnet er fra Udir, offentlige skoler, periodene 2023+2024 og 2024+2025. Udir regner ut forventede karakterpoeng ut fra foreldrenes utdanning og inntekt, innvandringsbakgrunn og om eleven bor med begge foreldrene, og skolebidraget er faktiske minus forventede poeng. Et skolebidrag er klart under (over) null når Udirs øvre (nedre) grense er under (over) null. Avvik: minst 10 % mer enn like kommuner begge årene og skolebidrag klart under null begge periodene, eller minst 10 % mindre og klart over null.

**Forbehold.**

- Kostnaden gjelder hele grunnskolen (1.–10. trinn), skoleskyss og skolelokaler, mens skolebidraget bare gjelder ungdomstrinnet.
- Kostnaden er per innbygger 6–15 år, ikke per elev. Kommuner med mange elever i private skoler får lavere kostnad per innbygger, men skolebidraget her gjelder bare offentlige skoler.
- Små kommuner har få elever, så skolebidraget svinger mye fra år til år. Derfor må det være klart under (over) null i to perioder på rad. Udir publiserer ikke tall for kommuner med færre enn 20 elever.
- Spredt bosetting gir mange små skoler, og det koster mer per elev uten at driften er dårligere. KOSTRA-gruppen tar hensyn til størrelse og økonomi, ikke til avstander.
- Skolebidraget måler karakterer. Det sier ikke noe om trivsel, læringsmiljø eller hvor godt skolen tar vare på elever med store behov.

**Mulige legitime forklaringer.**

- Mange elever med spesialundervisning eller forsterket norskopplæring gir høyere kostnad. Andelene står i KOSTRA (tabell 12255).
- Små skoler med få elever per lærer er dyrere, og kan være et bevisst valg for å ha skole nær der folk bor.
- Et lavt skolebidrag ett år kan komme av et lite og spesielt kull.

**Tips til journalister.**

- Kvinnherad: hva går pengene til, og hvorfor gir det ikke bedre resultater?
- Hva gjør kommunene som bruker lite og likevel løfter elevene mer enn forventet?
- Sammenlign skolebidraget på barnetrinnet (nasjonale prøver) med ungdomstrinnet i samme kommune.

**Slik etterprøver du.** Kostnad: SSB tabell 12255, «Netto driftsutgifter til grunnskolesektor per innbygger 6-15 år». Skolebidrag: Udirs statistikkportal, rapporten «Skolebidrag ungdomstrinnet», enhetsnivå kommune, eierform offentlig, periodene 2023+2024 og 2024+2025.

**Kilder.**

- [SSB tabell 12255: Utvalgte nøkkeltall for grunnskole (KOSTRA)](https://www.ssb.no/statbank/table/12255)
- [Udir: Skolebidrag ungdomstrinnet, per kommune, offentlige skoler](https://www.udir.no/tall-og-forskning/statistikk/statistikk-grunnskole/skolebidrag-ungdomstrinnet/)
- [SSB KLASS 112: KOSTRA-kommunegruppering](https://www.ssb.no/klass/klassifikasjoner/112)

Data: [`data/innsikt/grunnskole.csv`](../data/innsikt/grunnskole.csv) · Skript: [`analyse/skoler.py`](../analyse/skoler.py) · Grunnlag hentet 2026-12-01

<a id="sykehjem"></a>
### 28 kommuner betaler minst 25 % mer per sykehjemsplass enn like kommuner. I 5 av dem får beboerne likevel ikke mer tid med lege eller fysioterapeut

**10 kommuner skiller seg ut på kostnad og helsehjelp i sykehjem**

En sykehjemsplass kostet 1 735 000 kr i midten av kommunene i 2025. Vi har sammenlignet hver kommune med like kommuner i samme KOSTRA-gruppe, og sett kostnaden opp mot hvor mange timer med lege og fysioterapeut beboerne får hver uke. 28 kommuner betalte minst 25 % mer per plass både i 2024 og 2025. I 5 av dem fikk beboerne like mye eller mindre tid med både lege og fysioterapeut som i like kommuner. Rindal betalte 2 346 000 kr per plass, 36 % mer enn like kommuner.

*Hvorfor det betyr noe:* Sykehjem er en av de største utgiftene i kommunene, og behovet vokser når befolkningen blir eldre. Hvis en dyr plass ikke gir mer helsehjelp, er det verdt å spørre hva pengene går til.

**Dyrere per plass, uten mer tid med lege og fysioterapeut**

| Kommune | Kr per plass, 2025 | Like kommuner | Forskjell | Legetimer per beboer/uke (like) | Fysioterapitimer (like) |
|---|---|---|---|---|---|
| Rindal | 2 346 000 kr | 1 730 000 kr | 36 % | 0,39 (0,51) | 0,19 (0,40) |
| Brønnøy | 2 241 000 kr | 1 677 000 kr | 34 % | 0,52 (0,55) | 0,17 (0,38) |
| Sunndal | 2 088 000 kr | 1 618 000 kr | 29 % | 0,46 (0,49) | 0,25 (0,41) |
| Gamvik | 2 329 000 kr | 1 807 000 kr | 29 % | 0,31 (0,54) | 0,00 (0,37) |
| Loppa | 2 259 000 kr | 1 807 000 kr | 25 % | 0,47 (0,54) | 0,23 (0,37) |

**Billigere per plass, og mye mindre tid med lege og fysioterapeut**

| Kommune | Kr per plass, 2025 | Like kommuner | Forskjell | Legetimer per beboer/uke (like) | Fysioterapitimer (like) |
|---|---|---|---|---|---|
| Dielddanuorri - Tjeldsund | 1 315 000 kr | 1 780 000 kr | −26 % | 0,23 (0,49) | 0,17 (0,42) |
| Evenes - Evenássi | 1 165 000 kr | 1 674 000 kr | −30 % | 0,25 (0,59) | 0,24 (0,48) |
| Røros - Rosse | 1 076 000 kr | 1 706 000 kr | −37 % | 0,32 (0,55) | 0,08 (0,38) |
| Sirdal | 1 218 000 kr | 1 998 000 kr | −39 % | 0,16 (0,75) | 0,16 (0,55) |
| Steinkjer - Stïentje | 1 268 000 kr | 1 784 000 kr | −29 % | 0,35 (0,77) | 0,21 (0,35) |

**Metode.** Korrigerte brutto driftsutgifter per kommunal institusjonsplass fra KOSTRA (SSB tabell 12293), 2024 og 2025. Hver kommune sammenlignes med midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). Kvalitetsmålene er legetimer og fysioterapitimer per uke per beboer i sykehjem, andelen langtidsbeboere vurdert av lege siste år (tabell 12293) og andelen brukertilpassede enerom med eget bad (tabell 12209), alle for 2025. Avvik: plassen koster minst 25 % mer enn i like kommuner begge årene, og både lege- og fysioterapitimene per beboer er på eller under midten av like kommuner. Eller: minst 25 % billigere begge årene, og minst 30 % færre timer med både lege og fysioterapeut.

**Forbehold.**

- Små kommuner har få plasser, og da gir faste kostnader (nattevakt, ledelse, lokaler) høy kostnad per plass. KOSTRA-gruppen tar hensyn til størrelse og økonomi, men ikke til hvor mange plasser kommunen har.
- Kostnaden gjelder alle kommunale institusjonsplasser, også korttids-, rehabiliterings- og avlastningsplasser, som krever mer bemanning enn langtidsplasser. En kommune med mange slike plasser får høyere kostnad per plass.
- Lege- og fysioterapitimer er de eneste målene på helsehjelp per beboer som finnes for alle kommuner. De sier ikke noe om pleie, mat, aktiviteter eller hvordan beboerne har det. Helsedirektoratet bruker de samme tallene i sine kvalitetsindikatorer.
- Noen små kommuner har rapportert 0 timer med fysioterapeut. Det kan bety at timene ikke er registrert, ikke at beboerne ikke får fysioterapi.
- Andelen enerom med eget bad er nesten 100 % i de fleste kommuner, så den skiller lite. Den står i CSV-en, men er ikke med i regelen.
- Private plasser som kommunen kjøper, er ikke med i kostnaden per kommunal plass.

**Mulige legitime forklaringer.**

- Mange korttids- og rehabiliteringsplasser gir høyere kostnad, men kan spare sykehusplasser og gjøre at folk kan bo hjemme lenger.
- Små sykehjem i spredtbygde kommuner gir høy kostnad per plass, men lar de eldre bo nær familien.
- Høyt lønnsnivå eller vansker med å rekruttere kan gi dyre vikarer uten at beboerne får mer tid med lege.

**Tips til journalister.**

- Rindal: hva gjør plassene så dyre, og hva får beboerne for pengene?
- Hvor mange av plassene er korttids- og rehabiliteringsplasser, og hvor mye vikarer brukes?
- Hvordan har kommuner med lav kostnad og mye legetid organisert seg?

**Slik etterprøver du.** SSB tabell 12293: «Korrigerte brutto driftsutgifter, institusjon, pr. kommunal plass», «Legetimer per uke per beboer i sykehjem» og «Fysioterapitimer pr. uke pr. beboer i sykehjem». Like kommuner er de i samme KOSTRA-gruppe (kolonnen kostragruppe).

**Kilder.**

- [SSB tabell 12293: Omsorgstjenester, supplerende nøkkeltall (KOSTRA)](https://www.ssb.no/statbank/table/12293)
- [SSB tabell 12209: Utvalgte nøkkeltall for helse og omsorg (KOSTRA)](https://www.ssb.no/statbank/table/12209)
- [Helsedirektoratet: Nasjonale kvalitetsindikatorer, legetimer og fysioterapitimer i sykehjem](https://www.helsedirektoratet.no/statistikk/kvalitetsindikatorer)
- [SSB KLASS 112: KOSTRA-kommunegruppering](https://www.ssb.no/klass/klassifikasjoner/112)

Data: [`data/innsikt/sykehjem.csv`](../data/innsikt/sykehjem.csv) · Skript: [`analyse/sykehjem.py`](../analyse/sykehjem.py) · Grunnlag hentet 2026-12-01

<a id="barnehage"></a>
### I 15 av 19 kommuner der en plass i kommunal barnehage koster minst 20 % mer enn i like kommuner, har barna flere voksne rundt seg. I 4 har de ikke det

**6 kommuner skiller seg ut på kostnad og bemanning i barnehagen**

En plass i kommunal barnehage kostet 308 000 kr i midten av kommunene i 2025. Vi har sammenlignet hver kommune med like kommuner i samme KOSTRA-gruppe, og sett kostnaden opp mot hvor mange barn det er per voksen. 19 kommuner betalte minst 20 % mer per barn både i 2024 og 2025. I 15 av dem hadde barna flere voksne rundt seg enn i like kommuner, så pengene ser ut til å gå til bemanning. Haugesund betalte 32 % mer enn like kommuner uten flere voksne per barn.

*Hvorfor det betyr noe:* Barnehagen er en av de største utgiftene i kommunene. Lønn er det meste av kostnaden, så en dyr barnehage uten flere voksne per barn er et naturlig sted å spørre hva pengene går til.

**Dyrere per barn, uten flere voksne**

| Kommune | Kr per barn, 2025 | Like kommuner | Forskjell | Barn per årsverk (like) |
|---|---|---|---|---|
| Haugesund | 402 000 kr | 306 000 kr | 32 % | 5,9 (5,7) |
| Iveland | 409 000 kr | 317 000 kr | 29 % | 5,4 (4,9) |
| Sykkylven | 366 000 kr | 293 000 kr | 25 % | 5,7 (5,7) |
| Karmøy | 367 000 kr | 306 000 kr | 20 % | 5,9 (5,7) |

**Billigere per barn, med færre voksne**

| Kommune | Kr per barn, 2025 | Like kommuner | Forskjell | Barn per årsverk (like) |
|---|---|---|---|---|
| Flakstad | 261 000 kr | 328 000 kr | −20 % | 5,6 (4,5) |
| Flå | 225 000 kr | 328 000 kr | −31 % | 5,4 (4,5) |

**Metode.** Korrigerte brutto driftsutgifter til barnehager (funksjon 201, 211 og 221) per barn i kommunal barnehage fra KOSTRA (SSB tabell 12379), 2024 og 2025. Hver kommune sammenlignes med midten (medianen) av de andre kommunene i samme KOSTRA-gruppe (Oslo med gruppe 12). Bemanning er barn per årsverk i grunnbemanningen i kommunale barnehager per 15. desember 2025, fra Udirs barnehagestatistikk. Barn under tre år teller som to. Avvik: plassen koster minst 20 % mer enn i like kommuner begge årene, og det er like mange eller flere barn per årsverk enn i midten av like kommuner. Eller: minst 20 % billigere begge årene, og minst 15 % flere barn per årsverk.

**Forbehold.**

- Kostnaden gjelder bare kommunale barnehager. I mange kommuner går de fleste barna i private barnehager, som ikke er med her.
- Små kommuner med få barn og én eller to barnehager får høy kostnad per barn av faste utgifter som styrer, lokaler og åpningstid.
- Kostnaden omfatter også styrket tilbud til barn med særskilte behov og lokaler og skyss. Mange barn med ekstra hjelp gir høyere kostnad uten at grunnbemanningen blir bedre.
- Bemanningen er målt én dag i året (15. desember), mens kostnaden gjelder hele året.
- Andelen barnehagelærere står i CSV-en, men er ikke med i regelen. Pedagognormen setter et gulv, og de fleste kommuner ligger nær det.

**Mulige legitime forklaringer.**

- Mange barn med ekstra hjelp (styrket tilbud) gir høyere kostnad per barn.
- Nye barnehagebygg gir høye husleie- og avskrivningskostnader i noen år.
- Høy ansiennitet blant de ansatte gir høyere lønn uten flere voksne.

**Tips til journalister.**

- Haugesund: hva gjør plassene dyre når barna ikke har flere voksne rundt seg?
- Hvor mye av kostnaden går til lokaler, og hvor mye til styrket tilbud?
- Hvordan holder kommunene med lav kostnad og god bemanning det nede?

**Slik etterprøver du.** SSB tabell 12379: «Korrigerte brutto driftsutgifter til barnehager samlet (f201, f211, f221) per barn i kommunal barnehage». Bemanning: Udirs statistikkportal, barnehage, «Barn per årsverk i grunnbemanningen», eierform kommunal.

**Kilder.**

- [SSB tabell 12379: Utgifter til barnehager, nøkkeltall (KOSTRA)](https://www.ssb.no/statbank/table/12379)
- [Udir: Barnehagestatistikk (BASIL), barn per årsverk i grunnbemanningen og årsverk etter utdanning, kommunale barnehager](https://statistikkportalen.udir.no/bhg/)
- [SSB KLASS 112: KOSTRA-kommunegruppering](https://www.ssb.no/klass/klassifikasjoner/112)

Data: [`data/innsikt/barnehage.csv`](../data/innsikt/barnehage.csv) · Skript: [`analyse/barnehage.py`](../analyse/barnehage.py) · Grunnlag hentet 2026-12-01

# Etterprøving av avvikslisten

Stikkprøve av ti rader på `/effektivitet`, kontrollert mot primærkilden 2. desember 2026. Radene er trukket tilfeldig, med fast frø 20261202 der listen er lang (mottakere), og ellers med én eller to rader per type.

| # | Rad | Tall på siden | Primærkilde | Funn |
|---|---|---|---|---|
| 1 | Filmkraft Rogaland AS (mottakere, underskudd) | Driftsmargin −15,9 %, underskudd 2023–2025, lønnskostnad 1,35 mill kr per ansatt | Regnskapsregisteret (API), Enhetsregisteret (5 ansatte) | Stemmer: −4,06 / 25,50 mill = −15,9 %, 6,77 mill / 5 = 1,354 mill |
| 2 | Bluzenit AS (mottakere, underskudd) | Driftsmargin −145 % | Regnskapsregisteret | Stemmer: −7,72 / 5,33 mill. Underskudd alle tre år |
| 3 | Helse Nord-Trøndelag HF (mottakere, underskudd) | Driftsmargin −3,9 %, 828 125 kr per ansatt | Regnskapsregisteret, Enhetsregisteret (4 119 ansatte) | Stemmer. Merk: Regnskapsregisteret oppgir 2023-tallene i feil enhet (1 000 ganger for høye). Marginen påvirkes ikke, men vekstindikatoren kan gjøre det |
| 4 | Statnett SF (lederlønn) | 5,5 mill kr | Statnetts godtgjørelsesrapport 2025 | Stemmer: total belønning inkl. pensjon 5 469 000 kr |
| 5 | Havforskningsinstituttet (Riksrevisjonen) | Forbehold for 2025 | Riksrevisjonens årlige rapport om regnskapsrevisjon 2025 | Stemmer: forbehold om inntekter fra eksternfinansierte prosjekter |
| 6 | Fornebubanen (prosjekter) | Siste ramme 31,2 mrd kr | Akershus fylkeskommune, orientering 12.11.2025 | Stemmer: «kostnadsrammen (P85) … 31,2 mrd. kr (inkludert lønns- og prisstigning)» |
| 7 | Forsvarsmateriell (konsulenter) | 1,3 mrd kr i 2025 | DFØ, rådata desember 2025, art 670–673 | Stemmer: 1 280,4 mill kr |
| 8 | Statens kartverk (konsulenter) | 270 mill kr i 2025 | DFØ, rådata desember 2025 | Stemmer: 269,9 mill kr |
| 9 | Arbeidsavklaringspenger (over budsjett) | Saldert 2025 50,16 mrd, regnskap 51,54 mrd, endret underveis 1,45 mrd | DFØ, bevilgningshistorikk og utgifter desember 2025 | Stemmer: 50 160 000 + 1 130 000 + 320 000 (i 1 000 kr), regnskap 51 540 801 |
| 10 | Forsvarsmateriell (ett tilbud) | 23 av 43 delkontrakter | TED, tildelinger 2024–2025 | 23 stemmer. Vi telte 42 delkontrakter på organisasjonsnummer; analysen kobler også én kunngjøring uten organisasjonsnummer på navnet, og kommer da til 43 |

Alle ti tallene kan føres tilbake til kilden. Ingen tall på siden var feil. Ett avvik i kilden er meldt videre (punkt 3).

Slik gjentar du: hent kilden fra lenken i raden (eller «Slik er det beregnet»), og regn ut tallet slik regelen for typen sier.

## Ny type: eneste tilbyder (2. desember 2026)

Typen «Eneste tilbyder» (`/effektivitet/leverandorer`) ble kontrollert før publisering. Seks kunngjøringer ble trukket tilfeldig (én per leverandør, frø 7) fra `data/innsikt/eneste-tilbyder.csv` og slått opp i TEDs søke-API på publikasjonsnummer.

| Leverandør | Kunngjøring | Oppdragsgiver i TED | Tilbud | Vinner i TED |
|---|---|---|---|---|
| Tine SA | 280463-2024 | Stange, Ringsaker, Hamar, Løten og Elverum kommune | 1 | Tine SA (947942638) |
| Gartner Norge AS | 285590-2024 | Innovasjon Norge | 1 | Gartner Norge AS (951456306) |
| Visma Enterprise AS | 627249-2024 | Drangedal kommune | 1 | Visma Enterprise AS (982410339) |
| SoftwareOne AS | 690770-2024 | Jernbanedirektoratet | 1 | Crayon AS (991124810) |
| Norsk Scania AS | 654815-2025 | Hvaler kommune | 1 | Norsk Scania AS (879263662) |
| Lære AS | 242378-2024 | Agder fylkeskommune | 1 | BS Undervisning AS (989639722) |

Alle seks stemmer: ett tilbud, og vinneren har organisasjonsnummeret i listen. To selskaper står med eldre navn i TED (Crayon AS og BS Undervisning AS). Listen bruker dagens navn i Enhetsregisteret, og det står som forbehold under «Slik er det beregnet». Fellesinnkjøp (Tine-kunngjøringen) telles hos den første oppdragsgiveren.

## Ny type: under budsjett (2. desember 2026)

Typen «Under budsjett» (`/effektivitet/ubrukt`) bruker analysen `brukt-mindre-enn-vedtatt`. Tallene for 2025 er kontrollert mot DFØs originalfiler (utgifter og bevilgningshistorikk for desember 2025), og 2021-tallene mot grunnlaget i `data/innsikt/grunnlag/`.

| Kapittel | År | Vedtatt (saldert) | Brukt | Avvik | Kilde | Resultat |
|---|---|---|---|---|---|---|
| 454 Redningshelikoptertjenesten | 2025 | 2 180 860 | 1 864 939 | −14,5 % | DFØ: post 01 (saldert 1 216 626, brukt 1 366 024) og post 45 (saldert 964 234, brukt 498 915) | Stemmer |
| 470 Fri rettshjelp | 2025 | 974 395 | 770 694 | −20,9 % | DFØ: post 01 (893 543 / 689 843) og 72 (80 852 / 80 851) | Stemmer |
| 454 Redningshelikoptertjenesten | 2021 | 2 659 692 | 2 180 024 | −18,0 % | Grunnlag 2021 | Stemmer med analysen |
| 1148 Naturskade – erstatninger | 2021 | 159 000 | 33 382 | −79,0 % | Grunnlag 2021 | Stemmer med analysen (største avvik i raden) |

Tall i 1 000 kr. Stortinget endret flere av bevilgningene i løpet av året (for kap. 454 i 2025: +434 594 i revidert og −398 890 i nysalderingen på post 45). Sammenligningen er mot saldert budsjett, og det står som forbehold.

## Ny type: lønnskostnader (2. desember 2026)

Typen «Lønnskostnader» (`/effektivitet/lonnsvekst`) bruker analysen `staten-vokser`. Lønnskostnadene for 2025 (artskonto 500–516) er summert på nytt fra DFØs originale rådatafil for desember 2025.

| Virksomhet | Orgnr | Analysen | DFØ rådata 2025 | Resultat |
|---|---|---|---|---|
| Forsvarsbygg | 975950662 | 1 778 755 536 kr | 1 778 755 535 kr | Stemmer (avrunding) |
| Politiets sikkerhetstjeneste | 974769484 | 916 191 782 kr | 916 191 783 kr | Stemmer (avrunding) |
| Helsedirektoratet | 983544622 | 836 935 994 kr | 836 935 994 kr | Stemmer |

Veksten ut over lønnsveksten er også regnet om for Forsvarsbygg: 1 778,8 mill / 1 021,1 mill / (171,4 / 141,0) = 1,433, altså 43 %, som i listen. Indeksen er SSBs årslønnsindeks (tabell 09786) i `data/innsikt/grunnlag/ssb-lonn.csv`.

## Ny type: uten konkurranse (2. desember 2026)

Typen «Uten konkurranse» (`/effektivitet/direkte`) teller intensjonskunngjøringer (VEAT) med prosedyren «negotiated without prior call for competition» per oppdragsgiver, fra analysen `uten-konkurranse`. Antallet er sjekket mot TEDs søke-API (oppdragsgiverens organisasjonsnummer, kunngjøringstype VEAT, 2024–2025).

| Oppdragsgiver | Listen | TED (neg-wo-call) | Resultat |
|---|---|---|---|
| Miljødirektoratet | 16 | 16 | Stemmer |
| Statens vegvesen | 10 | 10 (pluss 1 med annen prosedyre) | Stemmer |
| Barne-, ungdoms- og familiedirektoratet | 13 | 13 (pluss 2 med annen prosedyre) | Stemmer |
| Oslo universitetssykehus | 38 | 39 | Én kunngjøring mer i TED i dag. Den er enten publisert etter at grunnlaget ble hentet, eller har en annen oppdragsgiver oppført først (fellesinnkjøp). Rangeringen endres ikke |

## Ny type: mer enn bevilget (2. desember 2026)

Typen «Mer enn bevilget» (`/effektivitet/bevilget`) bruker analysen `brukt-mer-enn-bevilget` (`analyse/merutgifter.py`). Den trengte to nye kilder: DFØs inntektsrapporter for desember 2021–2025 (`data/innsikt/grunnlag/dfo-inntekter-*.csv`) og Stortingets merinntektsfullmakter fra budsjettinnstillingene (`stortinget-fullmakter.csv`, hentet med `analyse/hent_stortinget.py` fordi regjeringen.no stenger for automatisk henting). En overskridelse kan bare dekkes av merinntekter på de inntektspostene Stortinget har gitt fullmakt mot. Det er strengere enn en enkel regel om «kapittel pluss 3000», som for eksempel ville regnet DSBs salg av eiendom i 2021 (110 mill kr) som dekning for driftsutgiftene.

**Kontroll mot Riksrevisjonen.** Riksrevisjonen fant uhjemlede merutgifter på «over 960 millioner kroner» i 2024 ([Revisjon av statsregnskapet for 2024](https://www.riksrevisjonen.no/globalassets/rapporter/no-2025-2026/revisjon-av-statsregnskapet-for-2024.pdf), figur 3). Metoden vår gir 1 050 mill kr for samme år. Per departement (mill kr; departement er lagt på etter kapittelnummer):

| Departement | Riksrevisjonen | Metoden |
|---|---|---|
| Arbeids- og inkluderingsdepartementet | 507,9 | 585,6 |
| Barne- og familiedepartementet | 146,8 | 125,8 |
| Justis- og beredskapsdepartementet | 124,4 | 121,0 |
| Helse- og omsorgsdepartementet | 88,3 | 97,2 |
| Klima- og miljødepartementet | 37,7 | 37,7 |
| Digitaliserings- og forvaltningsdepartementet | 40,4 | 21,1 |
| Forsvarsdepartementet | 2,7 | 43,2 |

Riksrevisjonen nevner selv kap. 634 post 76 (tiltak for arbeidssøkere) og folketrygdpostene for hjelpemidler, spesialisthelsetjenesten og helsetjenester i kommunene, som vi også finner. Største forskjell er kap. 1791 Redningshelikoptertjenesten (Forsvarsdepartementet), som ser ut til å ha hatt en hjemmel som ikke står i postnavnet. Det står som forbehold.

**Stikkprøve mot DFØs originalfiler** (utgifter og inntekter, uformatert):

| Post | År | Samlet bevilgning | Regnskap | Over | Merinntekt å trekke fra | Resultat |
|---|---|---|---|---|---|---|
| 466.01 Særskilte straffesaksutgifter | 2024 | 1 533 162 | 1 642 680 | 109 518 | Ingen (kap. 3466 finnes ikke) | Stemmer |
| 2661.74 Tilskudd til biler | 2024 | 875 000 | 1 007 513 | 132 513 | Ingen (folketrygdpost) | Stemmer |
| 2711.76 Private laboratorier og røntgeninstitutt | 2024 | 1 450 000 | 1 481 871 | 31 871 | Ingen | Stemmer |
| 2756.71 Helsetjenester i utlandet | 2025 | 625 000 | 788 149 | 163 149 | Ingen | Stemmer |
| 2756.72 Helsetjenester til utenlandsboende | 2025 | 425 000 | 478 032 | 53 032 | Ingen | Stemmer |

Tall i 1 000 kr. Postene har ikke stikkordet «overslagsbevilgning» i DFØs filer. `scripts/avvik.test.ts` sjekker at hver rad i CSV-en går opp (over = regnskap − bevilgning, og det som står igjen = over − det som er dekket).

**Andre fullmakter, sjekket for hånd.** Fullmakter til å overskride eller omdisponere står i løpende tekst i to spalter og kan ikke leses sikkert maskinelt. For hver post og hvert år på listen har vi derfor søkt i budsjettinnstillingen for året etter «kap. X … post Y» nær ordene «overskride», «omdisponere» eller «merinntekt». Ingen av folketrygdpostene, kap. 466 post 01, kap. 1428 post 50 eller kap. 1791 post 01 har en slik fullmakt i budsjettvedtaket. Kap. 634 post 76 (2024, 315,3 mill kr, ikke på listen fordi det bare var ett år) hadde fullmakter til å omdisponere hit fra post 01 og 77, men finanskomiteen skriver i [Innst. 499 S (2024–2025)](https://www.stortinget.no/globalassets/pdf/innstillinger/stortinget/2024-2025/inns-202425-499s.pdf) at posten «er overskredet med 315,3 mill. kroner uten at Stortinget har gitt fullmakt». Det er samme tall som metoden gir.

## Vurdert, men ikke tatt med (2. desember 2026)

Disse typene ble prøvd på dataene og holdt ikke mål. De kan tas opp igjen hvis grunnlaget blir bedre.

| Type | Hvorfor ikke |
|---|---|
| Tilskudd per innbygger mellom kommuner | Forskjellene er villet i inntektssystemet (avstand, alder, bosetting), og KOSTRA-tallene vi har, mangler for mange kommuner. |
| Dominerende leverandør i et marked | Med alle tildelinger ser enkelte markeder konsentrerte ut (AVARN Security vant 18 av 35 vaktkunngjøringer), men det skyldes rammeavtaler med mange vinnere. Med bare kunngjøringer med én vinner er det ingen markeder med minst 20 kunngjøringer der én leverandør har mer enn 30 %, bortsett fra ett marked med én oppdragsgiver. |
| Representasjon og gaver | Summen er liten (120 mill kr i 2025) og føres ulikt. 2021 var et koronaår, så veksten fra 2021 sier lite. |
| Innleie av vikarer | Statens samlede kjøp gikk ned fra 413 mill kr i 2021 til 299 mill kr i 2025, og økningen hos enkeltvirksomheter er små beløp. |

## Ny stikkprøve: ti tilfeldige rader (2. desember 2026)

Ti nye rader trukket tilfeldig fra alle listene på `/effektivitet` (frø 20261203). Rader som var kontrollert før, ble holdt utenfor. Hver rad er kontrollert mot primærkilden.

| # | Rad | Tall på siden | Primærkilde | Funn |
|---|---|---|---|---|
| 1 | Barnepensjon, kap. 2680 post 71 (over budsjett) | +198 mill kr over vedtatt 2021–2025, 1,4–4,4 % per år, økt underveis 184 mill kr | DFØ, utgifter og bevilgningshistorikk desember 2025 (originalfilene), grunnlaget for 2021–2024 | Stemmer. 2025: saldert 1 690 000, regnskap 1 764 712, endringer +80 000 og −10 000 (i 1 000 kr) |
| 2 | Den tysk-norske skolen i Oslo, kap. 228 post 77 (over budsjett) | +25 mill kr, 0,7–46,5 % per år | Samme | Stemmer. 2024 er året med 46,5 % (saldert 34,6 mill, regnskap 50,7 mill) |
| 3 | Statens lånekasse, kap. 2410 post 90 (over budsjett) | +4,0 mrd kr, over 4 av 5 år, økt underveis 2,6 mrd kr | Samme | Stemmer. 2025: saldert 44 322 610, endringer −106 684 og +559 363, regnskap 44 911 607 |
| 4 | Forsvaret (lønnskostnader) | 19,1 mrd kr i 2025 | DFØ rådata desember 2025, artskonto 500–516, orgnr 986105174 | Stemmer: 19 141 299 818 kr |
| 5 | Egenes Brannteknikk AS (eneste tilbyder) | 8 av 10, 7 oppdragsgivere | TED (grunnlaget og søke-API for 774211-2024 og 143622-2025) | Stemmer. 10 kunngjøringer med selskapet som eneste vinner, 8 med ett tilbud, hos 7 ulike oppdragsgivere (Ålesund brannvesen to ganger) |
| 6 | SJ Norge AS (mottakere, høy lønn) | 1,2 mill kr per ansatt, 1,4 mrd kr (2026) | Regnskapsregisteret 2025, Enhetsregisteret | Lønn stemmer: 483,1 mill / 417 = 1,16 mill. **Merk:** 1,4 mrd kr er beregnet (post 1352.70 fordelt på togoperatørene), ikke en utbetaling vi har sett. Det står i mottakerprofilen, men ikke i raden |
| 7 | Alva Industries AS (mottakere, underskudd) | Driftsmargin −132 % | Regnskapsregisteret | Stemmer: −32,9 / 25,0 mill. Underskudd alle tre år |
| 8 | Skuespiller- og Danseralliansen AS (mottakere, høy margin) | Driftsmargin 19 % | Regnskapsregisteret | Stemmer: 7,2 / 37,7 mill |
| 9 | Bacon Pictures Oslo AS (mottakere, høy margin) | Driftsmargin 17 %, 185 000 kr (2026) | Regnskapsregisteret, Norsk filminstitutt (støtte 2025) | Margin stemmer: 0,77 / 4,48 mill. **Merk:** raden viser beløpet for 2026, mens regelen «mye offentlige penger» bygger på 5,7 mill kr fra Filminstituttet i 2025 |
| 10 | Central Jamaat-E Ahl-E Sunnat Norge (mottakere, høy margin) | Driftsmargin 42 %, 9,5 mill kr (2025) | Regnskapsregisteret, tilskudd til tros- og livssynssamfunn (kap. 881 post 70) | Margin stemmer: 5,76 / 13,57 mill. Tilskuddet er ikke kontrollert mot statsforvalterens utbetalingsliste |

Alle ti tallene kan føres tilbake til kilden. To rader i mottakerlisten viser et beløp som er riktig, men som kan misforstås: et beregnet beløp (SJ Norge) og et annet år enn det regelen bygger på (Bacon Pictures).

## Faglig gjennomgang: leser som analytiker i Riksrevisjonen (2. desember 2026)

Spørsmålet var om metodene holder faglig, slik en analytiker i Riksrevisjonen ville lest dem: er tallene riktige, er
sammenligningen rimelig, og er forbeholdene de rette? Gjennomgangen gikk gjennom regel, kilde og forbehold for hver liste.

| Liste | Vurdering | Endret |
|---|---|---|
| Mer enn bevilget | Holder. Metoden gir 1 050 mill. kr for 2024 mot Riksrevisjonens «over 960 millioner», og KLD stemmer på kronen. Svakheten er fullmakter i romertallsvedtak vi ikke leser, og den står som forbehold. Ordet «uhjemlet» brukes ikke på siden, fordi vi ikke kan se alle fullmakter. | Nei |
| Over budsjett | Holder, men «forventet ved tilfeldighet» (1/32) forutsetter uavhengige år. Feil i anslag henger sammen fra år til år, så tallet er ikke en statistisk test. | Forbehold lagt til |
| Under budsjett | Holder. Summert per kapittel fordi poster kan nyttes under hverandre. | Nei |
| Konsulenter | Holder. Faste kroner med KPI kan diskuteres, fordi konsulentpriser følger lønnsveksten. Med årslønnsindeksen blir endringen −7 % i stedet for −5 %, samme retning. | Forbehold med begge tall |
| Lønnskostnader | Holder. Deflatert med SSBs årslønnsindeks for alle lønnstakere, ikke staten. Står som forbehold. | Nei |
| Ett tilbud, uten konkurranse, eneste tilbyder | Holder for det TED dekker. Den største svakheten er frafallet: 2 900 av 7 524 kunngjøringer mangler antall tilbud eller kan ikke kobles. Det står i forbeholdet med tall. | Nei |
| Revisjon | Holder. Talt for hånd mot Dokument 1 og de årlige rapportene, med kilde per rad. | Nei |
| Mottakere | Holder. Bransjesammenligning per næringskode. Beløp som er beregnet andel av en større post, er nå merket «anslagsvis». | Ja, i PR #108 |
| Lederlønn | Holder som spørsmål. Teller og nevner er ikke helt like: lønnskostnaden har med arbeidsgiveravgift, godtgjørelsen ikke, og ansatte er personer, ikke årsverk. Effektene trekker hver sin vei. | Forbehold lagt til |
| Kommuner (ny) | Holder. Sammenligning innen SSBs KOSTRA-gruppe, målgruppe for grunnskole, barnehage, barnevern og sosial, og avvik må gjelde to år på rad. Helse og omsorg er per innbygger, så andelen 80 år og over vises ved siden av. | Ny |

Alle listene viser nå også datagrunnlaget rett under regelen: periode, kilde og når grunnlaget ble hentet (for TED
datoene for første og siste kunngjøring). Det samme står i CSV-en.

### Ny type: avvik i kommunen (KOSTRA)

Kontroll mot SSBs egne nøkkeltall, sju kommuner trukket med frø 20261202 (Hadsel, Hitra, Stor-Elvdal, Sokndal, Rana, Alver, Oslo):

- **Barnehage per innbygger 1–5 år** (tabell 13502): likt for alle sju, avvik under 10 kr.
- **Grunnskole per innbygger 6–15 år** (tabell 12255): opptil 4 % høyere hos oss. Tjenesteområdet i 12362 tar med flere
  funksjoner enn de fire (202, 215, 222, 223) nøkkeltallet bygger på. Det står i «Slik etterprøver du».
- Kontrollen avslørte en feil underveis: målgruppene var koblet til feil områdekode (kultur ble delt på 6–15 år). Feilen ble
  rettet før publisering, og analysen sjekker nå at områdekoden har det navnet vi venter.
- **Per innbygger** er de samme tallene som i data/seed/kostra.json (tabell 12362), kontrollert for alle 357 kommuner.

Regelen ble strammet inn etter første kjøring. Med 25 % og 200 kr i ett år hadde 324 av 357 kommuner et avvik, så ordet
mistet mening. Med 30 %, 1 000 kr per innbygger, blant de ti prosent mest ytterliggående i gruppen og samme retning to år
på rad har 195 kommuner minst ett avvik, og de fleste har ett eller to.

## Nye typer: sykehus og universiteter (2. desember 2026)

**Sykehus** (`/effektivitet/helseforetak`) sammenligner de 19 helseforetakene som driver vanlige sykehus (Sunnaas er med i
tabellen, men ikke i sammenligningen) på tre mål, hvert mot midten av de 18 andre:

| Mål | Kilde | År | Grense |
|---|---|---|---|
| Kostnad per DRG-poeng | SAMDATA, «Produktivitet i somatisk spesialisthelsetjeneste», fanen Grunnlagstall | 2025 | 15 % |
| Ventetid til påbegynt helsehjelp, somatikk | Norsk pasientregister (FHI), årsfilen for nedlasting | 2025 | 20 % |
| Andel fristbrudd, somatikk | Helsedirektoratets kvalitetsindikator, fanen Tabell | 2024 | 50 % |

Fristbrudd per helseforetak finnes ikke i NPR-filene (der er fristbrudd bare per region), så vi bruker kvalitetsindikatoren,
som har 2024 som siste år. SAMDATA og kvalitetsindikatoren finnes bare som Power BI-rapporter. Tallene er lest av fra
tabellvisningen slik en leser ser den, og lagret uendret i `data/innsikt/grunnlag/samdata-produktivitet-hf.csv` og
`hdir-fristbrudd-hf.csv`. Kostnaden for hele landet (62 691 kr per DRG-poeng) er den samme som Helsedirektoratet oppgir.

**Universiteter** (`/effektivitet/universiteter`) bruker DBH (tabell 902, 900 og 373) for de statlige institusjonene. Kostnad per
studiepoeng alene straffer dem som forsker mye, og kostnad per publiseringspoeng straffer dem som underviser mye. Regelen ser
derfor på begge samtidig: driftskostnad = a × studiepoeng + b × publiseringspoeng, tilpasset på alle institusjonene hvert år
(2025: 145 017 kr per 60 studiepoeng og 526 376 kr per publiseringspoeng). En institusjon er med når den ligger minst 15 % over
eller under både i 2024 og 2025. Modellen skiller ikke mellom fag, og det står først i forbeholdene: UiT og NMBU, som ligger
øverst, har medisin og veterinærfag.

### Stikkprøve: ti tilfeldige rader i de nye listene

Trukket med frø 20261202 blant de 15 radene: Sykehuset Østfold, UiT, Finnmarkssykehuset, Helse Møre og Romsdal, Høgskolen i
Molde, Sykehuset i Vestfold, Ahus, Norges idrettshøgskole, Universitetet i Innlandet og NMBU.

- **Kostnad per DRG-poeng** (5 helseforetak): SAMDATA-rapporten ble åpnet på nytt og tabellen lest av en gang til. Alle fem
  stemmer med listen på kronen (Østfold 56 838, Finnmark 95 685, Møre og Romsdal 68 463, Vestfold 52 132, Ahus 62 429).
- **Fristbrudd** (5 helseforetak): ny avlesning av kvalitetsindikatoren gir samme andel og antall for alle fem.
- **Ventetid** (5 helseforetak): kontrollert mot en annen fil fra NPR, tertialfilen for 2. tertial 2026, der vi veide de tre
  tertialene i 2025 med antall som startet behandling. Gir samme snitt som årsfilen for alle fem (for eksempel Møre og Romsdal
  86,7 dager, med 98, 78 og 81 dager i de tre tertialene).
- **DBH** (5 institusjoner, begge år): ny spørring direkte mot DBH-API-et, filtrert på institusjonskode, gir de samme
  driftskostnadene, studiepoengene og publiseringspoengene. Statstilskuddet i tabell 902 er innenfor 3 % av bevilgningen fra
  Kunnskapsdepartementet i saldobalansen (tabell 700) som pengestrømmen bruker, så tallene henger sammen med resten av siden.
- **Kroner per studiepoeng og publiseringspoeng** og forventet kostnad er regnet på nytt fra grunnlaget i testene
  (`scripts/avvik.test.ts`), og testene sjekker at hvert avvik følger regelen.

Ingen feil funnet. Én ting å vite: Høgskolen i Innlandet ble Universitetet i Innlandet i 2025 og fikk ny kode i DBH (0264 til 1177).
Analysen slår de to sammen, ellers ville institusjonen falt ut av regelen som krever to år.

## Nye typer: politidistrikter og tingretter (2. desember 2026)

**Politi** (`/effektivitet/politi`) sammenligner de tolv politidistriktene med midten av de elleve andre på kostnad per anmeldt
lovbrudd (grense 25 %), oppklaringsprosent (20 %) og saksbehandlingstid for oppklarte saker (20 %), alt for 2025.
Driftskostnader per distrikt (Politiets ressursanalyse 2025, figur B.2) og saksbehandlingstid (Politiets straffesaksbehandling
2025, figur 3.3.3) finnes bare som figurer i PDF. Tallene er skrevet av til `data/innsikt/grunnlag/pod-politidistrikter.csv`.
Anmeldelser og oppklaringsprosent hentes fra SSB (tabell 08485 og 09408).

**Tingretter** (`/effektivitet/tingretter`) sammenligner de 23 tingrettene på saksbehandlingstid for tvistesaker, straffesaker
med meddommere og saker etter barneloven, mot midten av de 22 andre. Et avvik må gjelde både 2023 og 2024 (grense 30 %). Siste
publiserte tall per tingrett er for 2024. Domstoladministrasjonen publiserer ikke kostnader eller årsverk per tingrett, så
«kostnad per sak» kan ikke regnes ut per domstol. Det står på siden.

**Nav** er ikke med. Nav publiserer antall mottakere per fylke, men ikke kostnader eller saksbehandlingstid per fylke eller
Nav-kontor. Uten et mål på ressursbruk eller tid blir en sammenligning bare et bilde av hvem som bor der. Sosialhjelp per
kommune ligger allerede i kommunesammenligningen (KOSTRA).

### Stikkprøve: alle ti radene i de nye listene

De to listene har til sammen ti rader (sju politidistrikter, tre tingretter), så alle er kontrollert.

- **Driftskostnader per politidistrikt** ble lest av to ganger, først fra hele siden og så fra et forstørret utsnitt av figuren.
  Summen av de tolv distriktene (19 989 mill. kr i 2025 mot 19 265 mill. kr i 2024) gir en realvekst på 3,8 %. Det er det samme
  som rapporten skriver i sammendraget. Årsverkene summerer til 15 320, som er «Sum politidistrikt» i tabell 3.4.
- **Saksbehandlingstid** er lest av figur 3.3.3. Rapportens egen tekst sier det samme som tallene: Agder har klart lengst tid,
  og Øst, Oslo og Møre og Romsdal har kort tid.
- **Oppklaringsprosent og anmeldelser** for de sju distriktene er hentet på nytt fra SSB som CSV og er like. Politiets egen
  rapport bruker påtaleavgjorte saker og får litt andre tall (for eksempel 59 % oppklaring av vold i Finnmark), så vi bruker SSB.
- **Tingrettene** (Hordaland, Sogn og Fjordane, Trøndelag) er kontrollert mot tabellene i PDF-en for begge årene. Alle stemmer.
  Hordaland hadde også 13,1 måneder i barnelovsaker i 2024, men bare 9,6 i 2023, så den regnes ikke som avvik der (regelen krever to år).

Ingen feil funnet.

## Nye typer: skoler og sykehjem

**Skoler** (`/effektivitet/skoler`) sammenligner hva kommunen bruker på grunnskolen per innbygger 6–15 år (KOSTRA, SSB tabell
12255) med midten av de andre kommunene i samme KOSTRA-gruppe, og ser det opp mot Udirs skolebidrag for ungdomstrinnet.
Skolebidraget er faktiske minus forventede karakterpoeng, der det forventede er regnet ut fra foreldrenes utdanning og andre
bakgrunnsforhold. Et avvik er en kommune som bruker minst 10 % mer enn like kommuner både i 2024 og 2025 og har et skolebidrag
klart under null (hele Udirs usikkerhetsintervall under null) i begge periodene 2023+2024 og 2024+2025, eller det motsatte.
Udir-tallene hentes fra statistikkportalens åpne API (`analyse/hent_kommunetjenester.py`). Udir bruker egne id-er for
kommunene, så de kobles på navn. Alle 330 kommuner med publisert skolebidrag ble koblet, bortsett fra Svalbard.

**Sykehjem** (`/effektivitet/sykehjem`) sammenligner korrigerte brutto driftsutgifter per kommunal institusjonsplass (SSB tabell
12293) med midten av like kommuner, og ser det opp mot legetimer og fysioterapitimer per uke per beboer i sykehjem. De to timetallene
er også Helsedirektoratets nasjonale kvalitetsindikatorer for sykehjem, og bygger på de samme KOSTRA-tallene. Et avvik er en plass
som koster minst 25 % mer begge årene uten at beboerne får mer tid med verken lege eller fysioterapeut, eller en plass som koster
minst 25 % mindre der beboerne får minst 30 % mindre av begge. Andelen langtidsbeboere vurdert av lege og andelen enerom med bad
står i CSV-en, men er ikke med i regelen. Enerom er nesten 100 % overalt og skiller ikke.

Begge listene lenker hver kommune til kommunen i pengestrømmen (`#n-kommune-<nr>`). Der vises raden over strømmen, med lenke til
listen og til alle tjenesteområdene for kommunen mot like kommuner. Politidistriktene og tingrettene har ikke egne noder, så de
lenker til Politiet (kap. 440) og Domstolene (kap. 410). Der vises nå alle radene fra listen, ikke bare den første.

### Stikkprøve: ti tilfeldige rader

Fem tilfeldige kommuner fra hver av de to CSV-filene (alle kommuner, ikke bare avvikene), trukket med fast frø (20261202). Tallene
er hentet på nytt fra SSB som CSV, og skolebidraget på nytt fra Udir for bare perioden 2024+2025.

| Kommune | Liste | I CSV-en | Hentet på nytt | Stemmer |
|---|---|---|---|---|
| Gran | Skoler | 176 773 kr, skolebidrag −1,3 (286 elever) | 176 773,0 kr, −1,3 (286) | Ja |
| Vadsø | Skoler | 191 843 kr, skolebidrag 2,7 (109 elever) | 191 843,0 kr, 2,7 (109) | Ja |
| Lillestrøm | Skoler | 154 430 kr, skolebidrag 0,3 (2 126 elever) | 154 430,2 kr, 0,3 (2 126) | Ja |
| Aremark | Skoler | 201 909 kr, skolebidrag 3,3 (27 elever) | 201 909,1 kr, 3,3 (27) | Ja |
| Fredrikstad | Skoler | 148 526 kr, skolebidrag 0,1 (1 704 elever) | 148 526,3 kr, 0,1 (1 704) | Ja |
| Sogndal | Sykehjem | 1 720 581 kr, 0,55 legetimer, 0,38 fysio | 1 720 581, 0,55, 0,38 | Ja |
| Hå | Sykehjem | 1 671 012 kr, 1,01 legetimer, 0,5 fysio | 1 671 012, 1,01, 0,50 | Ja |
| Sunnfjord | Sykehjem | 1 700 940 kr, 0,74 legetimer, 0,33 fysio | 1 700 940, 0,74, 0,33 | Ja |
| Hyllestad | Sykehjem | 1 813 636 kr, 0,66 legetimer, 0,85 fysio | 1 813 636, 0,66, 0,85 | Ja |
| Andøy | Sykehjem | 1 754 634 kr, 0,42 legetimer, 0,4 fysio | 1 754 634, 0,42, 0,40 | Ja |

Henting av bare perioden 2024+2025 fra Udir bekrefter også at kolonnen Udir kaller «2024+2025» er den nyeste perioden. Gran er
et eksempel på regelen: skolebidraget er klart under null begge periodene, men kommunen brukte 9 % mer enn like kommuner i 2025, under
grensen på 10 %, så den er ikke på listen. Testene (`scripts/avvik.test.ts`) sjekker i tillegg at hver rad i begge CSV-ene har
samme kostnad som grunnlaget og at avviksmerket følger regelen.

Ingen feil funnet.

## Brukertest for en leser uten forkunnskap, og barnehage

Vi gikk gjennom /effektivitet på mobil og desktop som en politiker som ikke kjenner fagordene. Dette stoppet lesingen:

- **Oversikten hadde 20 lister etter hverandre uten sammenheng.** Den er nå delt i fire grupper med én setning om hva gruppen
  handler om: budsjett og regnskap, innkjøp og drift i staten, sammenlignet med like, og mottakere av offentlige penger.
  «Din kommune» er et eget kort i gruppen med like kommuner.
- **Kortene forklarte ikke hva listen var.** Første setning i forklaringen var ofte en bakgrunnssetning («De tolv
  politidistriktene har samme oppdrag»). Hvert kort har nå én setning i klart språk som sier hva du ser.
- **Tallene sto alene.** «Helse Møre og Romsdal +110 %» sa ikke hva som var 110 % høyere. Hver rad i oversikten viser nå hva
  tallet betyr («flere som venter for lenge enn de andre»).
- **Fagord i hovedfunnene:** «over EØS-terskelen» er byttet med «store kontrakter», «regelstyrte ordninger» med «trygde- og
  stønadsordninger» og «i faste kroner» med «justert for prisstigning». Sykehuslisten sier «per gjennomsnittlige behandling
  (DRG-poeng)», «pasienter med fysisk sykdom (somatikk)» og «fikk behandling senere enn fristen».
- **Ingen hovedfunn handlet om kommunene.** Funnet om skolene er lagt til som det sjette.

**Barnehage** (`/effektivitet/barnehage`) sammenligner korrigerte brutto driftsutgifter per barn i kommunal barnehage (SSB tabell
12379) med midten av like kommuner, og ser det opp mot barn per årsverk i grunnbemanningen i kommunale barnehager (Udirs
barnehagestatistikk, BASIL-rapport 1). Lønn er det meste av kostnaden, og i 15 av de 19 kommunene som er minst 20 % dyrere begge
årene, har barna også flere voksne rundt seg. Listen viser de fire der det ikke er slik, og to som er mye billigere med færre
voksne. Andelen barnehagelærere (BASIL-rapport 16) står ved siden av. Oslo står på fylkesnivå i Udirs tall (bydelene er på
kommunenivå), så Oslo hentes derfra.

**Barnevern** er ikke med. SSB publiserer kostnad per barn per kommune, men saksbehandlingstid og fristbrudd bare per fylke. Uten
et mål på hva barna får, blir en sammenligning bare et bilde av hvor mange barn som trenger hjelp. Barnevernsutgiftene per
kommune står allerede i kommunesammenligningen.

### Stikkprøve: ti rader fra barnehagelisten

Seks tilfeldige kommuner uten avvik og fire av de seks med avvik (frø 202612021). Kostnaden er hentet på nytt fra SSB som CSV, og
bemanningen på nytt fra Udir for bare 2025.

| Kommune | Avvik | I CSV-en | Hentet på nytt | Stemmer |
|---|---|---|---|---|
| Levanger | – | 311 872 kr, 5,7 barn per årsverk | 311 872 kr, 5,7 | Ja |
| Jevnaker | – | 307 836 kr, 5,5 | 307 836 kr, 5,5 | Ja |
| Tønsberg | – | 293 437 kr, 5,7 | 293 437 kr, 5,7 | Ja |
| Grong | – | 314 307 kr, 5,1 | 314 307 kr, 5,1 | Ja |
| Verdal | – | 279 614 kr, 5,9 | 279 614 kr, 5,9 | Ja |
| Ringebu | – | 298 131 kr, 5,7 | 298 131 kr, 5,7 | Ja |
| Haugesund | dyrere uten flere voksne | 402 073 kr, 5,9 | 402 073 kr, 5,9 | Ja |
| Karmøy | dyrere uten flere voksne | 366 928 kr, 5,9 | 366 928 kr, 5,9 | Ja |
| Flakstad | billigere med færre voksne | 260 613 kr, 5,6 | 260 613 kr, 5,6 | Ja |
| Flå | billigere med færre voksne | 224 589 kr, 5,4 | 224 589 kr, 5,4 | Ja |

Ingen feil funnet.

## Hver rad ned i strømmen

Vi gikk gjennom alle radene på alle listene og så hvor lenken går. Fire rader hadde ingen lenke, og noen gikk høyere opp i treet
enn nødvendig. Nå:

- **Innkjøperne** (ett tilbud og uten konkurranse) går til helseforetaket, universitetet eller kommunen i strømmen (`hf-`, `uh-`,
  `kommune-`) i stedet for mottakerprofilen. Politiets fellestjenester går til Politiet (kap. 440), og Sykehusinnkjøp HF og
  Sykehusbygg HF til Regionale helseforetak (kap. 732), som er der pengene deres kommer fra.
- **Politidistriktene og tingrettene** går til driftsposten (kap. 440 post 1 og kap. 410 post 1), der pengene til distriktene og
  domstolene ligger. Det finnes ingen node per distrikt eller domstol.
- **Riksrevisjonens undersøkelser** går til det mest presise leddet funnet er knyttet til: en post før et kapittel, et kapittel før
  et område. Undersøkelsen av materiellinvesteringene i forsvaret er nå knyttet til Forsvarsmateriell (kap. 1760).

Konsulentlisten viser også kjøpene år for år for hver virksomhet.

## Tredje lesetest på mobil

Hele «Alle avvik» ble lest på en iPhone-skjerm (390 px), rad for rad, med spørsmålet «skjønner en politiker uten forkunnskap hva tallet betyr?». Det som stoppet leseren, og hva som ble endret:

| Hvor | Hva stoppet | Endring |
|---|---|---|
| Sykehjem | «0,39 legetimer i uka» er vanskelig å se for seg | Vises som minutter: «23 minutter med lege» |
| Skoler | «1,1 karakterpoeng» sa ikke hvor mye det er | Kalles grunnskolepoeng, og raden sier at 1,1 poeng er som 0,11 karakter lavere i alle fag |
| Mottakere | Raden viste bare beløpet, ikke hvorfor mottakeren er på listen | Grunnen står foran beløpet, for eksempel «høy margin · offentlige penger» |
| Sykehus | Foretak med to avvik ble rangert over et med større avvik, uten at det syntes | Raden nevner begge avvikene, for eksempel «flere som venter for lenge, og lengre ventetid (+34 %)» |
| På flere lister | Øverste rad het «Bare 6 av 38 forsvarsinvesteringer …», som er et revisjonssignal og ikke en virksomhet | Navnet hentes fra en liste der raden er virksomheten (Forsvarsmateriell) |
| Over budsjett | «Sykepenger for arbeidstakere mv. (Sykepenger)» | Kapitlet gjentas ikke når postnavnet allerede begynner med det |
| Lederlønn | «lønnskostnaden per ansatt 11,1 ganger» | «lederens lønn mot det en ansatt koster: 11,1 ganger» |

## Sykehusene mot andre i samme helseregion

Kostnad per DRG-poeng henger mye sammen med bosettingen. Alle de tre foretakene i Helse Nord som var flagget som dyre, er dyre mot landet, men bare Finnmarkssykehuset er dyrt mot de andre i Helse Nord. Raden viser nå begge tallene, og når forskjellen mot egen region er under grensen på 15 %, står det «men ikke mot de andre i Helse Nord». Sunnaas er ikke med i midten, slik som i resten av sammenligningen.

Kontroll mot CSV-en (kostnad per DRG-poeng 2025):

| Foretak | Kostnad | Andre i regionen (midten) | Forskjell |
|---|---|---|---|
| Finnmarkssykehuset | 95 685 | UNN, Helgeland, Nordland: 74 015 | +29 % |
| Universitetssykehuset i Nord-Norge | 74 113 | Finnmark, Helgeland, Nordland: 74 015 | 0 % |
| Helgelandssykehuset | 74 015 | Finnmark, UNN, Nordland: 74 113 | 0 % |
| Helse Nord-Trøndelag | 72 606 | Møre og Romsdal, St. Olav: 67 497 | +8 % |
| Sykehuset i Vestfold | 52 132 | seks andre i Sør-Øst: 58 568 | −11 % |

## Universitetene med medisinstudium mot hverandre

Medisin er det dyreste faget, og modellen skiller ikke mellom fag. Derfor sammenlignes de fire universitetene med medisinstudium (UiO, UiB, NTNU og UiT) også med hverandre: forholdet mellom faktisk og forventet kostnad i 2025 deles på midten av de tre andre. For UiT er forholdet 1,369, og midten av UiO (0,969), NTNU (0,960) og UiB (1,124) er 0,969. 1,369 / 0,969 − 1 = +41 %. UiT er altså dyr også mot de andre universitetene med medisin, så medisin forklarer ikke hele forskjellen. Raden sier det. Mange campuser og store museer, som står i forbeholdene, kan forklare noe av resten.

## Politidistriktene per innbygger

Kostnad per anmeldt lovbrudd blir høy der det er få anmeldelser, selv om distriktet ikke bruker mye. Hver politirad viser derfor også driftskostnad per innbygger mot midten av de elleve andre distriktene (kolonnen `kr_per_innbygger_<år>` i politidistrikter.csv). Finnmark er dyrest på begge målene: 8 930 kr per innbygger i 2025, mot 3 173 kr i midten av de andre (+181 %). Nordland (+26 %) og Troms (+49 %) ligger også over per innbygger. Oslo ligger på midten per anmeldelse, men 56 % over per innbygger, som henger sammen med nasjonale oppgaver og mange anmeldelser.

## «Din kommune»: pengene og hva innbyggerne får

Siden for hver kommune (`#/effektivitet/kommune/<navn>`) viste bare kroner per tjenesteområde. Nå står også skole, sykehjem og barnehage med et mål på hva innbyggerne får, for alle kommuner og ikke bare de som står på listene: skolebidraget, minutter med lege og fysioterapeut per sykehjemsbeboer, og barn per voksen i barnehagen. Tallene er de samme radene som i grunnskole.csv, sykehjem.csv og barnehage.csv.

Kontroll for Eigersund (1101) mot CSV-ene: grunnskole 161 553 kr mot 161 521 kr (0,0 %), skolebidrag −2,2 med grenser −3,1 og −1,3 (klart under). Sykehjem 1 932 775 kr per plass (+13,7 %), legetimer 0,57 (34 minutter) mot 0,62 (37), fysioterapi 0,22 (13) mot 0,40 (24). Barnehage 342 380 kr per barn (+18,3 %), 5,8 barn per årsverk mot 5,9.

## Boksen der en rad lander i pengestrømmen

Lest på mobil for en kommune, Politiet (post 440.1), Forsvarsmateriell (kap. 1760) og et helseforetak. Tre ting er rettet:

- Siden «Alle avvik samlet» for Forsvarsmateriell het «Bare 6 av 38 forsvarsinvesteringer …», fordi navnet ble tatt fra første rad, som var et revisjonssignal. Nå hentes navnet og adressen helst fra en liste der raden er virksomheten: `#/effektivitet/etat/forsvarsmateriell`.
- Når raden ikke selv nevner hvem den gjelder («23 av 43 kontrakter …»), står navnet først.
- En liste som har samme virksomhet flere ganger, nevnes én gang: «revisjon (nr. 4 og 11)» i stedet for «revisjon (nr. 4), …, revisjon (nr. 11)».

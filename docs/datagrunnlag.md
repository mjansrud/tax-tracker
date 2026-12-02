# Datagrunnlag og kontroll

Tallene ligger i `data/seed/`, og `scripts/build-graph.ts` kontrollerer alle summene under hver gang dataene bygges.

## Kilder
| Nivå | Kilde | Enhet |
|---|---|---|
| Utgifter per departement/område (26 rader) og inntekter (22 rader) | Stortinget, *Statsbudsjettet 2026* («Blå bok»), del I: https://stortinget.no/globalassets/pdf/budsjettsiden/blaabok_2026.pdf | 1000 kr |
| Kapittelsummer, 14 departementer (kap. 1–1161) | Stortinget, *Saldert budsjett 2026*: https://www.stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-2026/saldert-budsjett-2026.pdf | kr |
| Alle utgiftskapitler og -poster (inkl. folketrygden) | Saldert budsjett 2026, lest med `scripts/parse-saldert.ts` | kr |
| Utvikling 2024 og 2025 per kapittel og post | Stortinget, *Bevilgningsvedtak i saldert budsjett 2024/2025*, samme parser, lagret i `data/seed/historikk/`. Poster som har fått nytt kapittelnummer kobles i `flyttet.csv` (for eksempel militær støtte til Ukraina: kap. 1700 post 79 i 2024–2025, kap. 1750 fra 2026) og trekkes fra det gamle kapittelet, så de ikke telles to ganger | kr |
| Kostnad per km for veiprosjekter (Statens vegvesen og Nye Veier) | Prosjektsidene på vegvesen.no («Fakta og nøkkeltall») og nyeveier.no («Fakta om veien»), lagret for hånd i `data/seed/veikostnad.csv` med kildeteksten ordrett. Bare prosjekter der samme side oppgir både lengde og kostnad er med. Intervaller (som «350–400 mill») og sider uten tall er utelatt. Nye Veier oppgir bare kontraktsverdi eks. mva., og det står i tabellen | mill kr per km |
| Regjeringens forslag og partienes forslag til rammevedtak for neste år | Stortinget, *Innst. 2 S (2026–2027)*, kap. 3.2 «Oversikt over partienes forslag til rammevedtak». Hentes med `node scripts/fetch-rammevedtak.ts 2027` til `data/seed/rammevedtak.json`. Skriptet stopper hvis summen av rammeområdene ikke stemmer med summeringslinjen i innstillingen. Skriptet henter også saksstatus (dato innstillingen ble avgitt og planlagt behandling i Stortinget) fra `data.stortinget.no/eksport/sak` og lagrer den som `behandling`. Kjøres for hånd når finansinnstillingen kommer i november | kr (oppgitt i 1 000 kr), netto per rammeområde |
| Hva som faktisk ble brukt per kapittel og post (2025 hele året, 2026 hittil i år) | DFØ, månedlige rapporter fra statsregnskapet (Excel, NLOD), hentet med `scripts/fetch-statsregnskap.ts` til `data/seed/regnskap/` | 1000 kr |
| Navngitte mottakere av statsstøtte (Enova, Innovasjon Norge, Forskningsrådet m.fl.) | Brønnøysundregistrene, Støtteregisteret (åpent API), hentet med `scripts/fetch-stotte.ts` til `data/seed/stotte-YYYY.json`. Giver kobles til budsjettnode i `data/seed/stottegivere.csv` | kr |
| Helseforetakenes regnskap (kostnader etter type og tjeneste, årsresultat) | SSB tabell 14022, hentet med `scripts/fetch-helse.ts` til `data/seed/helse.json`. Hvilket RHF hvert foretak hører til står i `data/seed/helseforetak.csv` | kr |
| Hvem som fikk Forskningsrådets midler (sektor og institusjon) | Forskningsrådets Prosjektbanken (REST-tjenesten bak nettsiden), hentet med `scripts/fetch-forskning.ts` til `data/seed/forskning-YYYY.json` | kr |
| Hvem som fikk tilskudd fra Kulturrådet (Norsk kulturfond), Fond for lyd og bilde, Statens kunstnerstipend og Kulturdirektoratet | Kulturdirektoratets vedtaksliste (kulturdirektoratet.no/vedtak, «Last ned vedtakene som CSV»), hentet med `scripts/fetch-kultur.ts` til `data/seed/kultur-YYYY.json` | kr |
| Hvor mange som får hver trygd og stønad, og snittet per person | SSB 07778 (inntektsregnskap for personer), hentet med `scripts/fetch-ytelser.ts` til `data/seed/ytelser.json` | personer, kr |
| Største leverandører per statlig innkjøper, kommune og fylkeskommune | Kontraktskunngjøringer i TED, samlet i `data/kjopere/` og `data/kommunale-kjopere/` av innhenteren (se innhenter.md). Kommunale innkjøpere kobles til kommune- eller fylkesnoden med kommune- eller fylkesnummeret | kr (kontraktsverdi) |
| Hvem som får produksjons- og avløsertilskudd i jordbruket | Landbruksdirektoratets åpne data på GitHub (ett beløp per foretak), hentet med `scripts/fetch-landbruk.ts` til `data/seed/landbruk-YYYY.json` | kr |
| Universiteter og høyskoler: bevilgning fra KD per institusjon | DBH (HK-dir) tabell 700, saldobalanse, hentet med `scripts/fetch-uh.ts` til `data/seed/uh-YYYY.json` | kr |
| Hva fylkeskommunene bruker pengene på | SSB KOSTRA 12163, hentet med `scripts/fetch-fylker.ts` til `data/seed/fylker.json` | kr per innbygger |
| Momskompensasjon per kommune og fylkeskommune | SSB KOSTRA 12367, 12368, 13552 og 13548 (art 729), hentet med `scripts/fetch-moms.ts` til `data/seed/moms.json` | kr |
| Tilskudd til frivillige og ideelle organisasjoner, per ordning, budsjettpost og organisasjon | Tilskudd.no (Lotteri- og stiftelsestilsynet): Excel-nedlasting av alle tildelinger i budsjettåret, og kap./post fra hver ordnings side. Hentet med `scripts/fetch-tilskudd.ts` til `data/seed/tilskudd-YYYY.json` | kr |
| Togoperatørene: vederlag per trafikkavtale (kap. 1352.70) | Jernbanedirektoratets årsrapport 2025, tabell 17 (s. 68), skrevet av til `data/seed/persontog-2025.json` | 1000 kr |
| Byvekst- og belønningsavtalene (kap. 1332.66) per byområde | Statens vegvesens årsrapport 2025, vedlegg 3 (tabell 3–23), skrevet av til `data/seed/byomrader-2025.json` | mill. kr |
| Hva kommunene bruker penger på, per kommune og tjeneste | SSB, KOSTRA tabell 12362 (netto driftsutgifter, kommunekonsern), hentet med `scripts/fetch-kostra.ts` til `data/seed/kostra.json` | 1000 kr og kr per innbygger |
| Utviklingen i kommunenes utgifter og frie inntekter, de siste seks årene | SSB, KOSTRA tabell 12362 (netto driftsutgifter, samme tjenesteområder) og 12134 (frie inntekter per innbygger, altså skatt og rammetilskudd), hentet med `scripts/fetch-kostra-historikk.ts` til `data/seed/kostra-historikk.json`. Kommuner som fikk nytt nummer i 2020 og 2024, føres videre under dagens nummer når navnet er det samme (Våler i Østfold er koblet for hånd). Bygget stopper hvis siste år ikke er likt `kostra.json`. | kr per innbygger, løpende kroner |
| Økonomisk sosialhjelp per kommune: husstander, barn i familiene og utbetalt beløp | SSB, KOSTRA tabell 14019, hentet med `scripts/fetch-sosialhjelp.ts` til `data/seed/sosialhjelp.json`. Sosialhjelp betales av kommunen selv og står derfor ikke i statens strøm. Per innbygger regnes med folketallet i `kostra.json`. Bygget stopper hvis kommunene ikke summerer til landet (minst 98 %, SSB skjuler små tall). | antall, kr og per 1 000 innbyggere |

## Kontrollsummer (alle stemmer til kronen)
- Hvert ledd i pengestrømmen som sender penger videre, sender nøyaktig det det får inn. Negative poster (for eksempel driftsresultat i forvaltningsbedriftene) trekkes fra kapitlet og forklares i panelet. Antallet kontroller vises på siden under «Slik er tallene laget».
- Sum av 26 utgiftsrader = 2 965 172 156 (1000 kr) = dokumentets «Sum utgifter».
- Sum av 22 inntektsrader = 2 869 456 650 (1000 kr) = dokumentets «Sum inntekter».
- For hvert av de 14 departementene med kapitler: sum kapitler = departementets «Sum …».
- Differansen 95 715 506 (1000 kr) vises som «Lån og kontantbeholdning».

## Hvor langt kan pengene følges?
Hvert sted strømmen slutter, klassifiseres i build-graph.ts (`dekning`):
- **Navngitt mottaker**: en mottakernode med navn (virksomhet, kommune, helseforetak, selskap, organisasjon, jordbruksforetak).
- **Samlet gruppe**: «andre», «enkeltpersoner» og mottakere av typen gruppe (for eksempel lønnsmottakere i en samlet ordning).
- **Lån og avdrag**: poster 90–99 (utlån, avdrag på statsgjelden, kapitalinnskudd). Dette er lånetransaksjoner som staten får tilbake eller finansierer med nye lån, og de skilles ut slik budsjettet selv gjør med «utgifter utenom lånetransaksjoner».
- **Personer gjennom trygd**: poster under folketrygden og under kapitlene som har tall for antall mottakere (SSB 07778).
- **Statens egen drift**: driftsposter (01–29), som vises med artskonto per virksomhet.
- **Ikke fulgt ennå**: alt annet, også «ikke fordelt»-restene der en kilde dekker bare en del av en post. De største postene her vises på siden og er arbeidslisten for neste kilder.
Oljefondet og statsbankenes utlån holdes utenfor. Klassifiseringen summerer til utgiftene, og det er en egen kontroll.

## Forbehold
- Kapitler og poster leses automatisk fra PDF-en med `scripts/parse-saldert.ts` (365 kapitler og 1 185 poster). Parseren stopper hvis postene i et kapittel ikke summerer til kapittelsummen, eller kapitlene i et område ikke summerer til områdets sum. De manuelt hentede tallene fra første versjon stemte med parseren for alle 254 kapitler.
- Negative poster (fratrekk, f.eks. sluttoppgjør) vises i panelet, men ikke som strømmer.
- Hvem som får pengene avledes av postnummeret etter statsbudsjettets faste inndeling: 01–29 drift, 30–49 investeringer, 50–59 andre statlige regnskaper, 60–69 kommuner og fylker, 70–89 private, 90–99 utlån og kapital.
- Noen kapittelnavn er forkortet eller presisert (f.eks. kap. 43 «Sivilombudet», kap. 44 «EOS-utvalget»).
- Endringer etter salderingen (revidert nasjonalbudsjett, nysaldering) er ikke med.

## Statsregnskapet
- DFØ publiserer hver måned et regneark med overført fra året før, bevilgning, samlet bevilgning og regnskap hittil i år per kapittel og post. Desember-tallene er bekreftet av departementene og publiseres normalt i februar eller mars.
- Postene summeres og sjekkes mot arkets totalrad før de lagres. Kapitler kobles på nummer og navn, så et kapittel som har fått nytt innhold under samme nummer ikke blandes.
- «Samlet bevilgning» inkluderer endringer Stortinget gjør gjennom året og penger overført fra året før. Den er derfor ofte høyere enn saldert budsjett.
- Mer brukt enn bevilget skjer på overslagsbevilgninger (regelstyrte ordninger som trygd og renter). Ubrukte penger på poster merket «kan overføres» kan tas med til neste år, så de er ikke nødvendigvis spart.
- Lese-scriptet `scripts/xlsx.ts` bruker `unzip` og har ingen avhengigheter.

## Helseforetakene
- RHF-enes bevilgning i saldert budsjett fordeles på foretakene i regionen etter hvert foretaks andel av driftskostnadene i siste regnskapsår (SSB 14022). Fordelingen er merket «beregnet».
- Foretakene kjøper tjenester av hverandre (f.eks. IKT fra Sykehuspartner), så summen av driftskostnadene er høyere enn regionens netto kostnader. Andelene er likevel den beste åpne indikatoren på hvor pengene ender.
- Private ideelle sykehus med driftsavtale (Lovisenberg, Diakonhjemmet, Haraldsplass m.fl.) er med under sitt RHF. Felleseide foretak (Sykehusinnkjøp, Luftambulansetjenesten, Pasientreiser, Sykehusbygg) er ikke fordelt.

- Innsatsstyrt finansiering (post 732.76) og momskompensasjon (post 732.80) fordeles på RHF-ene etter regionens kostnader til somatikk og totale driftskostnader (SSB 14022), merket «beregnet». Derfra følger de basisbevilgningen ned til helseforetakene.

## Forskningsrådet
- Prosjektbanken gir bevilget beløp per år fordelt på sektor, type institusjon og institusjon. Vi henter fjoråret og kontrollerer at sektorene summerer til totalen.
- Forskningsrådets driftsposter går til noden «Forskningsrådets egen drift». Resten fordeles på sektorene og institusjonene etter andelene i Prosjektbanken, og er merket «beregnet».
- For næringslivet viser Prosjektbanken de største mottakerne; resten samles i «Andre mottakere».

## Kulturrådet og Fond for lyd og bilde
- Vedtakslisten har hvert innvilget vedtak med søker, org.nr. (for organisasjoner), ordning, bevilgningsår og innvilget beløp. Vi henter vedtak fra de fire siste årene og tar med beløpene som har bevilgningsår lik budsjettåret, så flerårige tilsagn telles i riktig år.
- Bare verditypene «Beløp» og «Innkjøp» er kroner. «Stipendår» (arbeidsstipend og garantiinntekter) er utelatt, så Statens kunstnerstipend er bare delvis med.
- Norsk kulturfond (kap. 320 post 55) og Fond for lyd og bilde (post 51) følges med faktiske beløp, ikke beregnet: de 40 største organisasjonene som egne noder, enkeltpersoner samlet, resten av organisasjonene samlet, og forskjellen mot bevilgningen som «Ikke fordelt i vedtakene (ennå)». Kontrollsummen mot posten stemmer til kronen.
- Vedtak fattes gjennom året. For inneværende år er summen derfor det som er vedtatt så langt.
- Vedtakslisten er offentlig og har navn på personer som har fått stipend og tilskudd. Personer vises bare i listene, ikke som egne noder i pengestrømmen.
- Spillemidler i listen kommer fra Norsk Tipping og går ikke gjennom statsbudsjettet. De vises i listen over mottakere, men ikke i pengestrømmen.

## Trygd og stønader
- SSB 07778 gir antall bosatte personer som fikk hver ytelse i løpet av året, og samlet beløp. Snittet er sum delt på antall personer.
- Tallene gjelder bosatte personer, så pensjon til personer bosatt i utlandet er ikke med. Én person kan få flere ytelser.
- Sykepenger hos SSB tar med det arbeidsgiveren betaler de første 16 dagene, mens budsjettet bare har folketrygdens del.
- Foreldrepenger finnes ikke i tabellen og mangler foreløpig.

### Hvem får stønaden (valgbare dimensjoner)
`scripts/fetch-ytelse-dimensjoner.ts` henter aggregert statistikk til `data/seed/ytelse-dimensjoner.json`. Ingenting er på personnivå. Hver dimensjon lagrer tabell, uttrekk (hvilke verdier som er holdt fast) og lenke til rådata.

| Ytelse (post) | Dimensjon | Kilde | Mål |
|---|---|---|---|
| Uføretrygd (2655.70) | kjønn, alder, utdanning | SSB 11714 | antall og prosent av befolkningen 18–67 år i gruppen |
| | landbakgrunn | SSB 11733 | samme |
| | innvandringsgrunn | SSB 11827 | samme |
| | fylke, kommune | Nav PST220 (Tabell 20, xlsx), per september | antall og andel av befolkningen 18–67 år |
| | uføregrad | SSB 11696 | antall |
| | fødeland (innvandrere) | Nav, tabell over landene flest kommer fra | antall (ikke andel, se forbehold) |
| | diagnose | Nav, hoveddiagnose for 18–29 år (Tabell 1) | antall. Nav publiserer ikke diagnose for alle aldre. |
| Arbeidsavklaringspenger (2651.70) | kjønn, alder, utdanning | SSB 13064 | antall og prosent av befolkningen |
| | landbakgrunn, innvandringsgrunn | SSB 13066, 13068 | samme |
| | fylke, kommune | SSB 13061 | samme |
| Alderspensjon (kap. 2670) | kjønn, alder, utdanning | SSB 11725 | antall og prosent av befolkningen 62 år og eldre, bare bosatte i Norge |
| | fylke | SSB 11724 | samme |
| | bor i Norge eller utlandet | SSB 11722 | antall |
| | landbakgrunn, pensjonsgrad | SSB 11744, 11730 | antall, bare 62–74 år (SSB fordeler ikke eldre) |
| | kommune | Nav, alderspensjonister per kommune (PST011, regneark på Navs statistikkside) | antall; andelen er regnet mot folketallet 62 år og eldre (SSB 07459), merket som beregnet |
| | snitt per år (kjønn, fylke, bosatt i utlandet) | Nav, gjennomsnittlig utbetalt alderspensjon (PST020) | kroner per pensjonist og år, før skatt |

- **Fylke og alder (kryss)**: dimensjonen `fylke-alder` har `rader` (begge kjønn, navn «Fylke, alder») og `kryss.rader` med `{ fylke, alder, kjonn, antall, prosent }` for alle kombinasjoner av fylke, aldersgruppe og kjønn (Begge kjønn, Kvinner, Menn). AAP fra SSB 13058 (antall og prosent av befolkningen). Uføretrygd fra SSB 11696 (antall); andelen er beregnet med folketallet 1. januar året etter (SSB 07459, `kildeBef`) og kontrollert mot SSB sin landsandel. Bygget sjekker at kvinner + menn = begge kjønn i hver celle og at cellene summerer til landet.
- Alderspensjon har `fordel: false`: dimensjonene vises i panelet, men beløpet i strømmen fordeles ikke etter antall personer, fordi pensjonen per person varierer mye med tidligere inntekt og botid (`fordelGrunn` vises i panelet).
- Kontroll: kjønn, alder, utdanning, landbakgrunn og uføregrad summerer til totalen (SSB avrunder små tall, så det tillates et lite avvik).
- «(prosent)» i SSB 11696 og 11720 er fordelingen av mottakerne, ikke andel av befolkningen. Derfor brukes Navs tabell for fylke og kommune.
- Fødeland viser antall personer. Land med mange innvandrere i Norge får høye tall også når andelen er vanlig. Andel av befolkningen finnes bare for SSB sine to landgrupper og for innvandringsgrunn.
- **Fylke (aldersjustert)** beregnes i `scripts/build-graph.ts` fra «Fylke og alder» (direkte standardisering): fylkets andel i hver aldersgruppe vektes med folketallet i aldersgruppen i hele landet. Folketallet per aldersgruppe er antall mottakere delt på andelen i dimensjonen «alder» (samme kilde og år). Bygget stopper hvis aldersgruppene ikke dekker hverandre. Antallet er det faktiske antallet mottakere.
- **Kommune (aldersjustert)** beregnes også i `scripts/build-graph.ts`. For AAP er det direkte standardisering som for fylke, med SSB 13061 (kommune × tre aldersgrupper, lagret som `kommuneAlder` og ikke sendt til appen). For uføretrygd finnes ikke tall per kommune og alder, så det er indirekte standardisering: forventet antall er landets andel i hver aldersgruppe (SSB 11714) ganget med kommunens folketall i gruppen (SSB 07459, lagret som `kommuneBef`). Forventet skaleres så summen over kommunene blir lik faktisk antall, og den justerte andelen er faktisk delt på forventet, ganget med landsandelen. SSB oppgir andelene med én desimal, så i små kommuner er den justerte andelen usikker.
- De andre dimensjonene er ikke justert for alder. Grupper med eldre befolkning har flere uføre.

## Statlige innkjøpere
- `data/kjopere/` har tildelte kontrakter fra TED for 15 store statlige innkjøpere siden november 2023, summert per leverandør med org.nr. fra Enhetsregisteret.
- Hver innkjøper kobles til budsjettkapitlet som finansierer den (`budsjett.kapittel`), eller til helseforetaket når det finnes som egen node. Panelet viser de største leverandørene og signalene om konkurranse.
- Beløpene er tildelt kontraktsverdi, ofte maksimal ramme for rammeavtaler, og over flere år. De er ikke utbetalinger og legges ikke inn i pengestrømmen, men vises i panelet og på selskapssidene.

## Jordbruket
- Landbruksdirektoratet publiserer produksjons- og avløsertilskudd per jordbruksforetak med org.nr., kommune og beløp per ordning. Utbetalte søknader har godkjente verdier, søknader under behandling har omsøkte verdier.
- Post 1150.74 (Direkte tilskudd) fordeles på fylkene og deretter på de 20 største foretakene i hvert fylke etter andelene i søknadsåret. Strømmen er merket «beregnet», mens panelet viser de faktiske beløpene.
- Pristilskudd (post 73) og velferdsordninger (post 78) er ikke fordelt ennå.

## Universiteter og høyskoler
- DBH-tabell 700 har saldobalansen til de statlige institusjonene. Konto 3900, 3901, 3902 og 3905 er inntekt fra bevilgning fra Kunnskapsdepartementet. Videreformidling (3903, 3908) er holdt utenfor.
- Post 260.50 fordeles på universitetene og høyskolene etter denne andelen, merket «beregnet». Direktorater i samme tabell (HK-dir, Sikt, NOKUT og andre) er holdt utenfor.
- Den faktiske fordelingen står i Prop. 1 S og tildelingsbrevene, men regjeringen.no stenger for automatiske kall.

## Tilskudd.no
- Lotteri- og stiftelsestilsynet samler statlige tilskuddsordninger til frivillige og ideelle organisasjoner på tilskudd.no, med tildelinger per organisasjon (org.nr.) og hvilket kapittel og hvilken post ordningen finansieres fra.
- Vi bruker bare ordninger som finansieres fra én post i statsbudsjettet. Spillemidler (Norsk Tipping) går ikke gjennom statsbudsjettet og er utelatt, det samme er ordninger med flere poster.
- Organisasjonens beløp = postens beløp i år × organisasjonens tildeling i fjor / det største av postens beløp og summen av tildelingene. Dekker tildelingene bare en del av posten, står resten som «ikke fordelt». Poster der tildelingene er over 30 % større enn posten, er utelatt fordi ordningen trolig har byttet post.
- De 60 største mottakerne per post vises med navn. Resten er samlet i «andre organisasjoner». Momskompensasjonen (kap. 315.70) går til nær 25 000 organisasjoner, så det meste ligger i den samlede gruppen.
- Nettstedet svarer av og til med en tom side; hentingen prøver igjen, men noen få ordninger kan mangle i en kjøring. Hvilke som ikke ble plassert, står i `ikkePlassert` i datafilen.

## Togoperatørene og byområdene
- Kap. 1352.70 fordeles på Vygruppen (Østlandet 1 og 2), SJ Norge, Go-Ahead Norge, Vy Tog og SJ AB etter faktisk utbetalt vederlag i 2025. Summen i tabellen stemmer med regnskapet for posten (5 157 mill. kr).
- Kap. 1332.66 fordeles på de tolv byområdene etter det de faktisk fikk i 2025 (belønningsmidler, bedre kollektivtilbud, tilskudd til byvekstavtaler, reduserte billettpriser og bompenger, og mindre investeringstiltak). Pengene går til fylkeskommunene og kommunene i hver avtale.

## Momskompensasjon
- Kommunene og fylkeskommunene får tilbake merverdiavgift gjennom kap. 1632 post 61. KOSTRA art 729 viser hvor mye hver mottaker fikk i drift (tabell 12367 og 12368) og investering (13552 og 13548).
- Posten fordeles etter denne andelen og er merket «beregnet». Oslo kommune og Oslo fylke er slått sammen.

## Støtteregisteret
- Alle tildelinger med tildelingsdato i fjoråret hentes (rundt 6 000) og summeres per giver og mottaker (org.nr.). De 150 største mottakerne per giver lagres med navn; resten summeres.
- Beløpene er tildelt, ikke nødvendigvis utbetalt samme år, og de vises derfor ikke som strømmer i budsjettet, bare i panelet og i egen seksjon.
- Registeret har bare støtte som er statsstøtte etter EØS-reglene. Tilskudd til kommuner, privatpersoner, frivillige organisasjoner og ordinær forskning er ikke med.
- Skatteetaten står som giver av skatte- og avgiftsfordeler (blant annet SkatteFUNN). Det er inntekter staten gir avkall på, ikke utgifter.

## KOSTRA
- Netto driftsutgifter er det kommunene betaler med frie inntekter, altså skatt og rammetilskudd. Derfor brukes netto, ikke brutto.
- Vann, avløp og renovasjon og næringsforvaltning er utelatt fordi de i hovedsak dekkes av gebyrer og salg. Fellesutgifter er utelatt fordi de er negative på grunn av pensjonsføringer.
- «Typisk kommune» er medianen av alle kommunene. Mange kommuner er små, så medianen ligger over landssnittet. Begge vises.
- En kommune markeres oransje på en tjeneste når den bruker minst 50 % mer per innbygger enn medianen. Det er et spørsmål, ikke en dom: små kommuner, spredt bosetting og alderssammensetning gir store forskjeller.
- Mottakeren «Kommunene» får postene 60–67 i kap. 571. Post 21 er statens egne driftsutgifter og går ikke til kommunene.

## Neste nivåer
1. KOSTRA for fylkeskommunene (kap. 572).
2. DFØ sitt rådatauttrekk etter artskonto (lønn, konsulenter, husleie per virksomhet).
3. Doffin/TED for offentlige kontrakter (utlysninger og tildelinger, ikke utbetalinger).
5. Tilskuddsmottakere der det finnes åpne data (Forskningsrådets prosjektbank, Norads bistandsstatistikk, Landbruksdirektoratet).

## Signaler
Kuraterte signaler ligger i `data/seed/signaler.json`. Hvert signal har kilde, dato og et felt for mulige legitime forklaringer. Noen signaler bygger på pressens gjengivelse av offentlige svar til Stortinget (konsulentbruk). Det står i kildeteksten, og de bør erstattes med primærkilden når den er hentet.

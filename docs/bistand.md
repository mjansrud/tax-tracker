# Bistand: fra budsjettpost til den som fikk pengene

Bistandsdelen (`#b`) lar deg følge norsk bistand fra budsjettkapittel og post, til avtalepartneren, landet, selve avtalen og videre der det finnes åpne data. Der sporet slutter, står det hvorfor.

## Kilder

| Ledd | Kilde | Hva vi henter |
|---|---|---|
| Avtaler | Norad, *Norsk bistand i tall*, detaljert datauttrekk ([resultater.norad.no/detaljert-data](https://resultater.norad.no/detaljert-data), NLOD) | Alle utbetalinger siste ferdige år per avtale, land, avtalepartner, gjennomførende partner, sektor og budsjettpost |
| Avtaledetaljer | Norads avtale-API (samme portal) | Avtaletype, periode, avtalt beløp, utbetalt og planlagt per år |
| FNs humanitære landfond | UN OCHA Country-Based Pooled Funds ([cbpf.data.unocha.org](https://cbpf.data.unocha.org/)) | Norges innbetaling per fond, fondets tildelinger per organisasjon, fondets egne driftskostnader |
| Neste ledd hos FN og Verdensbanken | IATI-data via [d-portal.org](https://d-portal.org/) | Aktiviteter der Norge står som giver, med gjennomførende organisasjoner og mottakerland |
| Tidligere år | Samme Norad-uttrekk for de ti foregående årene (2015–2024), summert per kapittel, post, partner, land og formål | Utvikling over tid for hvert utvalg |
| Norfund | [Investment overview](https://www.norfund.no/investment-overview/) (regneark) | Nye investeringer siste år og hele porteføljen, med land og sektor |
| Signaler | Riksrevisjonen (Dokument 3:4 (2024–2025) om misligheter, 3:4 og 3:12 (2025–2026)), vises også under «Funn fra Riksrevisjonen» på bistandsforsiden | Se `data/seed/bistand/signaler.json` |

`npm run data:fetch` kjører `scripts/fetch-bistand.ts`, som lagrer alt i `data/seed/bistand/`. Enkeltdeler kan hentes med f.eks. `node scripts/fetch-bistand.ts ocha iati`. Avtaledetaljene tar om lag 20 minutter, fordi Norads API svarer på én avtale om gangen.

`npm run data:build` kjører `scripts/build-bistand.ts`, som skriver `public/data/bistand.json` (om lag 0,35 MB komprimert), `public/data/bistand-tekst.json` med avtalebeskrivelsene og `public/data/bistand-historikk.json` med tidligere år (om lag 0,3 MB komprimert hver). Filene lastes først når noen åpner en bistandsside eller begynner å søke. Avtalene lagres som rader med en strengtabell, og avtaledetaljer én gang per rammeavtale.

## Kontroller

- Summen av alle avtalelinjer må stemme med Norads publiserte totaltall (58,9 mrd kr for 2025, *Key aid figures 2025*) innenfor 0,05 mrd. Ellers stopper bygget. Legg inn nytt år i `KONTROLL` i `build-bistand.ts` når Norad publiserer nøkkeltallene.
- Avtalene etter sammenslåing må summere til samme beløp som radene.
- 2024 kontrolleres mot samme kilde (58,9 mrd er 3,2 mrd mer enn 2024, altså 55,7 mrd). Tidligere år har ingen kontrollsum ennå.
- Et OCHA-fond kobles bare til en Norad-avtale når Norges innbetaling ifølge OCHA og utbetalingen ifølge Norad stemmer innenfor 1 %. Alle 16 fond i 2025 stemmer. Regionale fond (Vest- og Sentral-Afrika) kobles samlet, fordi Norad har én regional avtale for flere landfond.

## Hvorfor bistand ikke ligger i flyten for 2026

Flyten viser saldert budsjett 2026. Norads avtaledata er faktiske utbetalinger i 2025. Vi blander ikke årene i samme summerbare flyt. Budsjettpanelet for kapittel 140–179 og 1482 lenker derfor til bistandssiden for samme kapittel eller post, og bistandssiden lenker tilbake til 2026-posten når den finnes med samme nummer.

Bistand regnes etter OECDs regler, så tallene omfatter også bistand over andre departementer (f.eks. Justisdepartementets utgifter til flyktninger i Norge og Klima- og miljødepartementets kapittel 1482) og følger utbetalingsåret.

## Hvor langt kan pengene følges?

| Avtalepartner | Neste ledd vi viser | Hvor sporet slutter |
|---|---|---|
| Alle | Gjennomførende partner, når Norad har registrert en annen enn avtalepartneren (20 % av beløpet) | |
| OCHAs landfond | Hver organisasjon som fikk tildelinger fra fondet samme år. Norges del er **beregnet**: det norske bidraget fordelt i samme forhold som tildelingene, fordi pengene blandes i fondet | Prosjektrapportene og underpartnere er ikke åpne data |
| FN-organisasjoner og Verdensbanken | IATI-aktiviteter der Norge er oppført som giver, med gjennomfører og land. Beløpet gjelder hele aktiviteten, ikke bare Norges del. 15 avtaler er koblet direkte fordi organisasjonen oppgir Norads avtalenummer | Kjernestøtte (20 % av beløpet) blandes med andre lands bidrag og kan ikke følges krone for krone |
| Norske og andre frivillige organisasjoner | Gjennomførende partner fra Norad | Organisasjonene rapporterer til Norad, men videre tildelinger til lokale partnere publiseres ikke som åpne data |
| Myndigheter i mottakerland | | Pengene blir en del av landets budsjett |

## Hvor langt kan pengene følges? (beregnet)

Hver avtale plasseres i én kategori, i denne rekkefølgen (første som passer). Kategoriene summerer til totalen, ellers stopper bygget. Vises på alle oversiktssider og som oppdeling (`g=spor`) og filter (`sp=<id>`).

| Kategori | Regel | 2025 |
|---|---|---|
| `norge` Brukt i Norge | Sektor «Flyktninger i giverland» eller bistandsform «Administrasjon» | 5,8 mrd |
| `fulgt` Neste ledd vises med åpne data | Avtalen er koblet til et OCHA-landfond, eller en IATI-aktivitet oppgir avtalenummeret | 0,6 mrd |
| `kjerne` Kjernestøtte | Bistandsform kjernestøtte | 11,7 mrd |
| `fnprosjekt` Mottakeren publiserer, men ikke koblet | Partneren har IATI-aktiviteter med Norge som giver, eller er Norfund | 15,0 mrd |
| `org` Frivillige organisasjoner | Partnergruppe med «organisasjoner» eller nettverk | 12,3 mrd |
| `myndighet` Myndigheter i mottakerland | Myndigheter eller offentlig sektor i mottakerland | 1,8 mrd |
| `multi` Øremerket til FN, banker og fond uten koblede data | Øvrige i gruppen FN og multilaterale | 8,3 mrd |
| `annet` Norske etater og andre | Resten | 3,3 mrd |

Flyktninghjelpen, Norsk Folkehjelp og Kirkens Nødhjelp publiserer til IATI, men ikke de norskfinansierte prosjektene (sjekket desember 2026), så de havner i `org`.

## Landsider

`#b/l=<land>` viser i tillegg FNs humanitære landfond for landet (når det finnes) og de største IATI-aktivitetene i landet der Norge er oppført som giver. Norads engelske landnavn kobles til ISO-koder i `koder`-steget (`data/seed/bistand/iso.json`). Lange lister over gjennomførere i IATI kortes ned til de tre første i datafilen.

## Beregnede signaler

Bygget lager nøytrale signaler som vises på bistandsforsiden. Alle er merket «Beregnet» og har en «Kan ha en god grunn»-tekst:

- **Mellomledd:** avtaler der en annen organisasjon gjennomfører arbeidet enn den Norge har avtale med.
- **Kjernestøtte:** hvor mye som går inn i felles budsjetter der sporet slutter.
- **Tilbakebetalt:** negative utbetalinger.
- **Mer enn avtalt:** avtaler der utbetalt og planlagt er over 5 % (og over 1 mill. kr) høyere enn avtalt beløp i Norads register.
- **Administrasjon i FNs landfond:** fondenes budsjetterte driftskostnader (OCHA HFU Management Cost) som andel av tildelingene.

## Ruter

`#b` er oversikten. Filtre legges til som `/nøkkel=verdi`: `k=150` (kapittel), `k=150.70` (post), `p=<partner>`, `gj=<gjennomfører>`, `l=<land>`, `gr=<partnertype>`, `om=<formål>`, `ty=<bistandsform>`, `a=<avtalenummer>`, og `g=<dimensjon>` for å velge oppdeling. Verdiene er slugger av navnene, så lenkene tåler at dataene bygges på nytt.

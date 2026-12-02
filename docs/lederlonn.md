# Lederlønn i offentlig sektor – datagrunnlag

Datasettet viser hva toppledere (og der det finnes, hele ledergruppen) i statlige selskaper, helseforetak og kommunale selskaper får i lønn og annen godtgjørelse. Hver rad har kilde-URL. Tallene presenteres som fakta fra kilden, uten vurdering.

## Filer (`data/lederlonn/`)
| Fil | Innhold |
|---|---|
| `registreringer.csv` | Kuratert grunnlag: én rad per person per år. Beløp i hele kroner. Redigeres for hånd. |
| `kilder.json` | Alle kilder med utgiver, tittel, URL, type (primær/sekundær) og enheten kilden oppgir beløp i. |
| `aggregater.csv` | Tall som bare finnes samlet per virksomhet (f.eks. antall «direktører» og samlet lønn per etat). |
| `verifisering.json` | Resultat av siste `--verifiser` per rad (beholdes ved vanlige bygg). |
| `organisasjoner.json` | Orgnr, antall ansatte og driftsinntekter fra Brønnøysundregistrene (fylles av `--berik`). |
| `bygg.mjs` | Validerer, beriker og skriver `lederlonn.json`. |
| `lederlonn.json` | Ferdig datasett for nettsiden. Ikke rediger for hånd. |

```
node data/lederlonn/bygg.mjs              # validering + JSON, uten nettverk
node data/lederlonn/bygg.mjs --berik      # + orgnr, ansatte, driftsinntekter fra data.brreg.no
node data/lederlonn/bygg.mjs --verifiser  # + laster ned hver kilde og sjekker at beløpene står der (krever pdftotext)
```

## Felt i `lederlonn.json` → `registreringer[]`
- `sektor`: `statlig_selskap`, `helseforetak`, `kommunalt_selskap`, `statlig_etat` (ingen rader ennå, se hull).
- `rolle_niva`: `toppleder` eller `ledergruppe`.
- `helaar`: `false` når personen bare hadde stillingen deler av året, eller tallet er annualisert. **Sammenlign bare helårsrader.**
- `belop_kr`: `fast_lonn`, `variabel_lonn` (bonus), `pensjon` (pensjonsopptjening/-kostnad slik kilden oppgir), `andre_ytelser`, `total_godtgjorelse` (`total_type` = `oppgitt` fra kilden eller `beregnet` som sum), og `fast_pluss_variabel` (eneste tall som finnes for alle rader).
- `org_storrelse`: antall ansatte (Enhetsregisteret/Aa-registeret) og driftsinntekter (siste årsregnskap i Regnskapsregisteret). Brukes til sammenligninger som lønn i forhold til størrelse.
- `kontroll`: `primærkilde lest` (tallet er lest i virksomhetens egen rapport) eller `sekundærkilde` (gjengitt av media fra en offisiell kilde).
- `verifisering` (fylles av `--verifiser`): `funnet_i_kilde` betyr at alle beløpene står i kildeteksten innenfor ca. 1 500 tegn fra personens etternavn eller virksomhetens navn. `funnet_men_spredt` og `funnet_uten_navn` betyr at tallene finnes, men ikke samlet ved navnet, og må sjekkes manuelt. `avvik` lister beløp som ikke ble funnet. Beløp under tre sifre i kildens enhet (f.eks. 4 i en tabell i 1000 kr) sjekkes ikke, fordi de gir for mange tilfeldige treff. `ikke_lest` betyr at kilden ikke kunne lastes ned (f.eks. HTTP 404 eller 403). Da står tallet slik det ble lest for hånd.
- For sekundærkilder slår skriptet også opp den offisielle kilden de siterer (`primaerkilde_url` i `kilder.json`). Står tallene der, blir `kilde_url` byttet til primærkilden, `kildetype` blir `primær (bekreftet maskinelt)`, og medieartikkelen beholdes i `sekundaerkilde_url`.

## Automatisk kjøring
`.github/workflows/lederlonn.yml` kjører ved pull requests som endrer `data/lederlonn/`, hver mandag og ved manuell start. Jobben validerer, beriker fra Brreg, verifiserer mot kildene og skriver et sammendrag med rader som må sjekkes. På `main` committer den oppdatert `lederlonn.json` og `organisasjoner.json`. Kildetekstene lastes opp som artefakt, så avvik kan kontrolleres for hånd.

Hvis en kilde ikke svarer ved en senere kjøring (f.eks. HTTP 415 eller 403 fra CI), beholdes forrige treff så lenge beløpene i raden ikke er endret. Feilen lagres da i `verifisering.siste_forsok`.

## Kilder brukt (versjon 0.5)
- **Statlige selskaper:** selskapenes egne lederlønnsrapporter: Petoro, Nye Veier, Statnett, Posten Bring, Norsk helsenett, AS Vinmonopolet, Gassco, Mantena, Siva og Investinor (2025), og årsrapportnotene til Statkraft og Norfund (2025). Årsrapportene til Bane NOR (hele konsernledelsen 2025 og konsernsjef 2024), Norsk Tipping, Avinor, Entur, Statskog, Space Norway, Argentum og Store Norske (2025) og Vy og Enova (2024) er hentet fra Sikts Forvaltningsdatabase, som arkiverer årsrapportene til statlige virksomheter (`https://sikt-fvdb-storage.s3.eu-north-1.amazonaws.com/aarsmeldinger/AN_{år}_{id}.pdf`; id-en finnes med det åpne oppslaget `https://forvaltningsdatabasen-api.sikt.no/api/v1/enheter?q=navn`). Siva 2024 er bekreftet i Sivas egen rapport. For Investinor 2024 avviker Prop. 1 S-tallet (via Dagsavisen) fra selskapets rapport; se `merknad`. For 15 selskaper under Nærings- og fiskeridepartementet (2023 og 2024) er tallene hentet fra Dagsavisen 15.10.2025, som gjengir departementets Prop. 1 S (2025–2026). De har bare fastlønn og bonus, ikke pensjon.
- **Helseforetak:** godtgjørelsesrapporter og styresaker fra Oslo universitetssykehus (hele ledergruppen, 2025), Sørlandet sykehus (2024 og 2025), Sykehuset Telemark, Sykehuspartner og Finnmarkssykehuset (2024), Helse Midt-Norge RHF (ledergruppen 2024) og Helse Nord RHF (ledergruppen 2024). Eldre rapporter: Helse Sør-Øst RHF (2022–2023), Helse Bergen (2022–2023) og Helse Møre og Romsdal (2022), fordi nyere ikke er publisert eller ikke kunne hentes herfra.
- **Kommunale selskaper:** Sporveien AS (Oslo kommune), 2025. Lyse (2025) og Eidsiva Energi (2024–2025) fra selskapenes årsrapporter. Kommunerevisjonen i Oslos rapport 6/2025 gir fastlønn for daglig leder i 2024 i elleve av Oslo kommunes aksjeselskaper (blant dem Ruter, Fjellinjen, Hav Eiendom og Oslo Nye Teater), og full godtgjørelse for Hafslund AS og Oslo Pensjonsforsikring AS (2023–2024). Rapporten oppgir ikke navn, så disse radene har tomt navn, unntatt Hafslund, der navn og 2024-tall er hentet fra Hafslunds egen årsrapport (note 7.1, som også gir ledergruppen). Kommunerevisjonen og Hafslund oppgir litt ulik lønn for 2024; begge tallene står i `merknad`. BIR AS (Bergen og andre eierkommuner) er med for 2025; navnet står ikke i regnskapsnoten, men i styrets beretning.
- **Aggregater per virksomhet (`aggregater`):** svar fra statsrådene til Stortinget. Helse- og omsorgsministeren (Dok. 15:121, 2025–2026) oppgir for HOD, ni underliggende etater og alle 37 helseforetak: antall med «direktør» i tittelen, deres samlede lønn og godtgjørelse (inkl. pensjonsopptjening, pendlerbolig og -reiser), totalt antall ansatte og totale lønnskostnader. Samferdselsministeren (Dok. 15:358) oppgir det samme for samferdselsetatene, uten totaltall.

## Etatsledere: hvorfor de mangler
Lønnen til lederne av direktorater, tilsyn og etater blir ikke publisert noe sted vi har funnet:
- Årsrapportene og årsregnskapene oppgir den ikke (sjekket: DFØ, NOKUT, Valgdirektoratet, Miljødirektoratet, Sivilombudet, NIM, Domstoladministrasjonen). Statlige virksomheter har ikke noe krav om dette, slik regnskapsloven § 7-31 gir for selskaper.
- Departementene publiserer bare samlede tall (prosentvis lønnsvekst per virksomhet i statens lederlønnssystem, Dok. 15:3224 2024–2025).
- Skattelistene viser all inntekt og formue, ikke lønn. De krever innlogging, og den som blir søkt opp, ser hvem som har søkt. De brukes ikke her.

Det som finnes, er samlet direktørlønn per etat (se aggregater). Lønnen til hver enkelt leder kan bare fås med innsynskrav (se [innsynskrav-lederlonn.md](innsynskrav-lederlonn.md)).

## Forbehold
- **Pensjon er ikke sammenlignbar på tvers.** Noen oppgir årets pensjonsopptjening, andre kostnadsført pensjon eller innbetaling. Sammenlign helst `fast_lonn` + `variabel_lonn`.
- **Størrelse gjelder den juridiske enheten, ikke konsernet.** `org_storrelse` kommer fra Enhetsregisteret og Regnskapsregisteret for selve organisasjonsnummeret. For konsern er det morselskapet: Hafslund AS har 120 ansatte i registeret, mens konsernet hadde 812 i 2023 ifølge Kommunerevisjonen, og Lyse, Eidsiva og Vy har på samme måte langt flere ansatte i datterselskapene. Konsernsjefens lønn bør derfor ikke leses som lønn per ansatt i morselskapet.
- **Ulike år.** Raden for 2025 i ett selskap og 2024 i et annet er ikke direkte sammenlignbare på grunn av årlig lønnsvekst.
- **Kilder i 1000 kr** er multiplisert med 1000; avrunding gir inntil ±2 000 kr avvik i summer.
- **Utbetalt vs. avtalt lønn.** Posten Bring og Sporveien oppgir både avtalt årslønn og utbetalt lønn; vi bruker utbetalt (den summerer til oppgitt total) og nevner avtalt i `merknad`.
- **Skattelister er ikke brukt.** De viser skattbar inntekt (inkl. kapitalinntekt, opsjoner m.m.), ikke godtgjørelse fra arbeidsgiver.
- Ingen tall er beregnet eller anslått utover summering av komponenter.

## Hull og neste steg
1. **Etatsledere (direktorater, tilsyn, etater) mangler individuelle tall.** Lønnen for ledere i statens lederlønnssystem publiseres ikke samlet, og årsregnskapene (f.eks. DFØ 2024) oppgir den ikke. Lønnsopplysninger for statsansatte er i utgangspunktet offentlige. Et utkast til innsynskrav ligger i [innsynskrav-lederlonn.md](innsynskrav-lederlonn.md).
2. **Mangler fortsatt i Sikt-arkivet:** NRK, Kommunalbanken (årsrapporten oppgir bare lønnen til «administrerende direktør» uten navn), Gassnova og Mesta har ikke tabell med navn i årsrapporten; de viser til en egen lønnsrapport. Vy, NRK, Enova og Mesta har ikke 2025-rapport i arkivet ennå.
3. **Prop. 1 S (2026–2027), kapittelet «Omtale av ledernes ansettelsesvilkår i heleide statlige foretak»** finnes for hvert departement og dekker alle heleide selskaper (Avinor, Bane NOR, Vy, NRK, Norsk Tipping, Statkraft, RHF-ene m.fl.) med full godtgjørelse. regjeringen.no blokkerte automatisk henting herfra; neste versjon bør lese disse kapitlene direkte og erstatte Dagsavisen-radene.
4. **Statens eierrapport 2025**, vedlegg «Godtgjørelse til administrerende direktør 2025» (s. 146), dekker også delvis statseide selskaper. PDF-en er for stor til uttrekk med verktøyene som ble brukt; må hentes med `pdftotext` lokalt.
5. **Øvrige helseforetak:** alle HF publiserer en årlig godtgjørelsesrapport, ifølge helse- og omsorgsministeren (Dok. 15:199, 2025–2026). 10 av 37 foretak (tre av dem RHF) er med med navn og lønn; alle 37 er med i aggregatene. Mange av rapportene ligger bare som vedlegg til styresaker og er vanskelige å finne. Årsberetningene (f.eks. Sykehuset Østfold, Vestre Viken) har ikke lønnstallene.
6. **Kommunale og fylkeskommunale selskaper:** daglig leders lønn står i note til årsregnskapet (regnskapsloven § 7-31). Regnskapsregisterets åpne API har ikke notene; må hentes fra selskapenes årsrapporter (Ruter, Lyse, Hafslund, Eviny, Oslobygg m.fl.).
7. Status 1.12.2026: 53 av 54 virksomheter har orgnr fra eksakt navnetreff i Enhetsregisteret (AS Vinmonopolet lagt inn manuelt, 817209882). Oslo Business Region AS fikk ikke treff og står uten orgnr. 121 av 125 rader ble funnet i kildedokumentet sitt ved maskinell kontroll. Tre (Statkraft og Eidsiva) ble funnet med tallene spredt i tabellen, fordi «andre ytelser» er summen av to kolonner, og én (BIR) ble funnet uten navnet, som står i et annet dokument. regjeringen.no svarer 403 til automatiske klienter, så Dagsavisen-radene er bekreftet mot artikkelen, men ikke maskinelt mot Prop. 1 S. Antall ansatte for RHF-ene gjelder bare det regionale foretaket, ikke helseforetakene under det.

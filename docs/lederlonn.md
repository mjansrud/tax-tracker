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

## Kilder brukt i versjon 0.1
- **Statlige selskaper:** selskapenes egne lederlønnsrapporter/godtgjørelsesrapporter (Petoro, Nye Veier, Statnett, Posten Bring) for 2025. For 15 selskaper under Nærings- og fiskeridepartementet (2023 og 2024) er tallene foreløpig hentet fra Dagsavisen 15.10.2025, som gjengir departementets Prop. 1 S (2025–2026). Disse har bare fastlønn og bonus, ikke pensjon.
- **Helseforetak:** styresaker og godtgjørelsesrapporter fra Oslo universitetssykehus (hele ledergruppen, 2025), Sørlandet sykehus og Sykehuset Telemark (2024), Helse Midt-Norge RHF (ledergruppe 2024, to adm. direktører i løpet av året) og Helse Nord RHF (avtalt årslønn 2023).
- **Kommunale selskaper:** Sporveien AS (Oslo kommune), 2025.
- **Statlige etater (aggregat):** Samferdselsdepartementets svar til Stortinget (Dok. 15:358, 2025–2026) med antall ansatte med «direktør» i tittelen og samlet bruttolønn per etat.

## Forbehold
- **Pensjon er ikke sammenlignbar på tvers.** Noen oppgir årets pensjonsopptjening, andre kostnadsført pensjon eller innbetaling. Sammenlign helst `fast_lonn` + `variabel_lonn`.
- **Ulike år.** Raden for 2025 i ett selskap og 2024 i et annet er ikke direkte sammenlignbare på grunn av årlig lønnsvekst.
- **Kilder i 1000 kr** er multiplisert med 1000; avrunding gir inntil ±2 000 kr avvik i summer.
- **Utbetalt vs. avtalt lønn.** Posten Bring og Sporveien oppgir både avtalt årslønn og utbetalt lønn; vi bruker utbetalt (den summerer til oppgitt total) og nevner avtalt i `merknad`.
- **Skattelister er ikke brukt.** De viser skattbar inntekt (inkl. kapitalinntekt, opsjoner m.m.), ikke godtgjørelse fra arbeidsgiver.
- Ingen tall er beregnet eller anslått utover summering av komponenter.

## Hull og neste steg
1. **Etatsledere (direktorater, tilsyn, etater) mangler individuelle tall.** Lønnen for ledere i statens lederlønnssystem publiseres ikke samlet, og årsregnskapene (f.eks. DFØ 2024) oppgir den ikke. Lønnsopplysninger for statsansatte er i utgangspunktet offentlige. Et utkast til innsynskrav ligger i [innsynskrav-lederlonn.md](innsynskrav-lederlonn.md).
2. **Prop. 1 S (2026–2027), kapittelet «Omtale av ledernes ansettelsesvilkår i heleide statlige foretak»** finnes for hvert departement og dekker alle heleide selskaper (Avinor, Bane NOR, Vy, NRK, Norsk Tipping, Statkraft, RHF-ene m.fl.) med full godtgjørelse. regjeringen.no blokkerte automatisk henting herfra; neste versjon bør lese disse kapitlene direkte og erstatte Dagsavisen-radene.
3. **Statens eierrapport 2025**, vedlegg «Godtgjørelse til administrerende direktør 2025» (s. 146), dekker også delvis statseide selskaper. PDF-en er for stor til uttrekk med verktøyene som ble brukt; må hentes med `pdftotext` lokalt.
4. **Øvrige helseforetak:** alle HF publiserer en årlig godtgjørelsesrapport som styresak. 4 av ca. 25 foretak er med.
5. **Kommunale og fylkeskommunale selskaper:** daglig leders lønn står i note til årsregnskapet (regnskapsloven § 7-31). Regnskapsregisterets åpne API har ikke notene; må hentes fra selskapenes årsrapporter (Ruter, Lyse, Hafslund, Eviny, Oslobygg m.fl.).
6. Første kjøring i GitHub Actions (1.12.2026): alle 24 virksomheter fikk orgnr ved eksakt navnetreff i Enhetsregisteret, og 57 av 66 rader ble funnet i kilden. regjeringen.no svarer 403 til automatiske klienter, så Dagsavisen-radene er bekreftet mot artikkelen, men ikke maskinelt mot Prop. 1 S. Statnett, Sørlandet sykehus og Helse Nord ga 404 fra Actions, og de radene er lest for hånd. Merk at antall ansatte for RHF-ene gjelder bare det regionale foretaket, ikke helseforetakene under det.

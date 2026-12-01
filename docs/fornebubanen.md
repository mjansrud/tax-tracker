# Fornebubanen: første prosjekteksempel

Data: `data/prosjekter/fornebubanen.json` (modell: `docs/prosjektmodell.md`). Hentet 1. desember 2026, kun fra åpne kilder. Alle lenker står i JSON-filens `kilder`.

## Kort oppsummering

Fornebubanen er en 7,7 km T-banetunnel fra Majorstuen til Fornebu. Byggherre er etaten **Oslo kommune Fornebubanen** (orgnr 818 379 862) på vegne av Oslo kommune og Akershus fylkeskommune. Byggestart var desember 2020 og planlagt åpning er 2029. Staten dekker opptil halvparten, avtalt til **8,1 mrd. 2020-kr**.

**Rammen har vokst:** kostnadsrammen (P85) var 18,5 mrd. (2018-kr) i 2019, 26,4 mrd. (2021-kr) i 2022 og **31,2 mrd. løpende kr** fra 2024. Prisnivåene er ulike, så økningen er ikke bare differansen. I november 2025 meldte prosjektet at kostnadene vil passere styringsrammen (P50, 27,5 mrd.) og at Fornebu stasjon og base er forsinket med om lag ett år.

**Hvem har fått kontraktene:** 14 kontrakter/leverandører er identifisert. Kontraktene med kjent beløp utgjør rundt **12,3 mrd. kr**. Det er en grov sum som blander kontraktssummer, anslag og presseopplysninger, og rest opp mot rammen er byggherrekostnader, kontrakter vi ikke har funnet, og usikkerhetsavsetning.

| Kontrakt | Leverandør | Beløp | Sikkerhet |
|---|---|---|---|
| Grunnarbeider Fornebu stasjon og base (2020) | Skanska Norge AS | 498 mill. | Verifisert (TED, 3 tilbud) |
| K2A Tunnel Lysaker–Fornebu (2021) | Implenia Norge AS | ca. 1,2 mrd. | Part verifisert (TED, 3 tilbud), beløp fra Implenia |
| K2D Skøyen–Vækerø (2023) | Implenia | 1,31 mrd. | Leverandøroppgitt byggevolum |
| Tunnel Majorstuen–Skøyen (2023) | Veidekke | ca. 1,4 mrd. | Børsmelding |
| Lysaker stasjon | Veidekke | 1,773 mrd. | Presse |
| K5A Råbygg Fornebu stasjon og base (2024) | HAB-Dragados ANS | 2,247 mrd. | Verifisert (fylkeskommunens notat) |
| K6 Fornebuporten og Flytårnet | HENT | 2,2 mrd. | Presse |
| K10 Skøyen stasjon (2025) | Skanska Norge AS | 1,701 mrd. | Verifisert (TED 363338-2025, 5 tilbud) |
| K5B Teknisk installasjon (2026) | HENT AS | 2,314 mrd. | Verifisert (TED 765207-2026, 3 tilbud). Første konkurranse ble avlyst i 2025 |
| Vækerø stasjon, Volvat, drenering, riving m.fl. | Veidekke, NRC Group, Skaaret Landskap, Norsk Saneringsservice, Marthinsen & Duvholt | ukjent | Part kjent |

**Eksempel på eierkjede:** K5A-leverandøren HAB-Dragados ANS ble stiftet 15.01.2024, samme dag som kontrakten ble signert. Selskapet eies av HAB Construction AS og Dragados SA NUF (deltakere med fullt ansvar). Styreleder og styremedlem står i Enhetsregisteret.

Innhenteren har i tillegg funnet 13 kunngjøringer i TED, blant annet K1A Majorstuen (NRC Norge AS, 282 mill., 6 tilbud), en rammeavtale for K5A (HAB-Dragados, 224,8 mill.), rådgivning (WSP, AFRY, Head Energy) og to kjøp uten konkurranse (en bro for 9,1 mill. i 2022 og programvare for 0,6 mill. i 2023). Se `fornebubanen.json`.

## Signaler (nøytrale, med kilde)
- Rammevekst over tre vedtak (2019, 2022, 2024).
- Prognose over styringsramme (nov. 2025).
- Forsinkelse på Fornebu stasjon og base, og K5B-konkurransen avlyst.
- Kommunerevisjonen 14/2024: god kostnadskontroll, men uklart grunnlag for godkjenning av endringer og ingen felles metode for prognoser.
- Konkurranse: 3 tilbud på begge TED-kontraktene vi har sett. Resten er ikke hentet.

## Hva vi ikke vet

| Mangler | Status |
|---|---|
| Statens bevilgning for 2026 (Prop. 1 S, tabell 4.28) | Offentlig, ikke hentet ennå |
| Fordeling mellom Oslo, Akershus, bompenger og grunneierbidrag | Offentlig i vedtakssaker, ikke hentet |
| Antall tilbud og tildelingsdato for de fleste kontraktene | Offentlig i Doffin/TED, ikke hentet |
| Hvilke juridiske enheter i Veidekke/Skanska/HENT som har kontraktene | Må bekreftes mot kunngjøring |
| Endringsordrer, sluttsum og utbetalt per kontrakt | **Ikke offentlig**. Kan kreves innsyn |
| Underleverandører | **Ikke offentlig** samlet |
| Aksjonærer bak AS-ene | Aksjonærregisteret er ikke åpent API. Reelle rettighetshavere har begrenset innsyn |
| Byggherrens konsulentkjøp | Ikke kartlagt |

## Hva kan automatiseres for andre prosjekter

| Steg | Kilde | Automatiserbart? |
|---|---|---|
| Finn byggherre og alle kunngjøringer | TED API (`api.ted.europa.eu`) og Doffin API, søk på kjøpers orgnr | Ja. Gir leverandør-orgnr, antall tilbud og ofte verdi |
| Selskap, roller og ANS/DA-deltakere | Enhetsregisteret API (`data.brreg.no`) | Ja, helt |
| Konsernstruktur | Enhetsregisteret (`overordnetEnhet` gjelder kun underenheter) | Delvis |
| Aksjonærer | Aksjonærregisteret (Skatteetaten) | Delvis, via årlige utdrag |
| Statlig bevilgning per prosjekt | Prop. 1 S / Gul bok (PDF) | Delvis. Tabellene må tolkes, og prosjekt nevnes i tekst |
| Rammehistorikk og signaler | Kommune-/fylkestingssaker (eInnsyn, PDF) | Halvautomatisk: maskinuttrekk og manuell kontroll |
| Revisjonsfunn | Riksrevisjonen, kommunerevisjoner | Søk automatisk, oppsummer manuelt |
| Utbetalinger per leverandør | Kommunale regnskaper, eInnsyn | Nei. Krever innsyn |

Merk: TED-, Doffin- og Brønnøysund-API-ene var blokkert fra arbeidsmiljøet her, så data ble hentet side for side. En egen innhenter med direkte API-tilgang kan gjøre alt i tabellens «Ja»-rader for alle store prosjekter.

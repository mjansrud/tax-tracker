# Innhenteren

`innhenter/innhent.py` henter kontrakter, leverandører og roller for prosjektene i `data/prosjekter/register.json`. Den bruker bare Python-standardbiblioteket.

## Kjøring
```
python3 -I innhenter/tests/test_innhent.py      # tester (ingen nettverk)
python3 -I innhenter/innhent.py                 # alle prosjekter
python3 -I innhenter/innhent.py --prosjekt rogfast --maks 20
```
GitHub Actions (`.github/workflows/innhent-prosjekter.yml`) kjører den hver mandag, bygger grafen med `npm test` og åpner en PR fra grenen `data/prosjekter` når noe er endret, slik den nattlige kildesjekken gjør. Den kan også startes for hånd under «Actions → Innhent prosjektdata → Run workflow», eventuelt for ett prosjekt.

## Kilder
| Kilde | Hva | Nøkkel |
|---|---|---|
| TED Search API v3 (`api.ted.europa.eu`) | Tildelings-, endrings- og direktekunngjøringer over EØS-terskel | Ingen |
| TED søke-API-ets eForms-felt (`winner-identifier`, `winner-name`, `total-value`, `received-submissions-type-val`, `procedure-type`, `contract-conclusion-date`, `title-proc`) | Leverandør + orgnr, verdi, antall tilbud, prosedyre og kontraktsdato for kunngjøringer fra ca. 2023 | Ingen |
| TED notice-XML (`ted.europa.eu/en/notice/<nr>/xml`) | Reserve for eldre kunngjøringer. Ligger bak en bot-sjekk (AWS WAF) som vi ikke omgår, så den brukes bare hvis den svarer | Ingen |
| Enhetsregisteret (`data.brreg.no`) | Selskapsinfo, roller, deltakere i ANS/DA | Ingen |
| Doffin API | Kunngjøringer under EØS-terskel | Krever gratis nøkkel (ikke i bruk ennå) |

## Hva er manuelt
Rammer, finansiering og revisjonsfunn ligger i prosjektfilene og legges inn for hånd med kilde, fordi de står i PDF-er (Prop. 1 S, styresaker, revisjonsrapporter). Innhenteren rører aldri rader uten `opprinnelse: "ted"`/`"auto"`.

## Kjente begrensninger
- Innhenteren søker ett søkeord om gangen, først på kjøpernavn og så i fritekst. TED gir 0 treff på OR-uttrykk med flere ord.
- Kunngjøringer før ca. 2023 har ofte bare verdi og prosedyre i søke-API-et, ikke leverandør. De vises med lenke til kunngjøringen. Prosjekter som InterCity og Nye Bodø lufthavn har derfor få eller ingen treff ennå.
- Treff filtreres på prosedyretittel og kjøpernavn, ikke på «notice-title», som bare er «Land-By: kategori».
- For store byggherrer (Statsbygg, Statens vegvesen, Bane NOR, helseforetak) filtreres treff på prosjektord i tittelen. Kontrakter med generiske titler kan derfor bli oversett.
- Kontrakter under EØS-terskelen og rammeavtaler med avrop vises ikke før Doffin er koblet på.
- Aksjonærer og utbetalinger per leverandør er ikke åpne data.

## Hvem får pengene: tildelinger per innkjøper
`innhenter/kjopere.py` henter alle tildelinger i TED fra og med november 2023 (eForms) for de statlige innkjøperne i `data/kjopere/register.json`. Resultatet grupperes per leverandør med organisasjonsnummer. Hver innkjøper er koblet til budsjettkapitlet som finansierer den.

- `data/kjopere/<id>.json`: `leverandorer[]` (sum alene, sum i delte rammeavtaler, antall kontrakter, antall med ett tilbud, antall uten konkurranse), `kontrakter[]`, `signaler[]`, `aktorer`, `kilder`.
- `data/kjopere/index.json`: oppsummering med de 10 største leverandørene per innkjøper.
- `deler` i registeret skiller ut kontrakter etter tittel (regex) som egne innkjøpere koblet til posten som betaler dem. Nav er delt i hjelpemidler, ortopediske hjelpemidler og høreapparater (folketrygden, kap. 2661), arbeidsmarkedstiltak (kap. 634, post 76) og resten (drift, kap. 605). Statens vegvesens kontrakter om drift av riksvegferjer kobles til kap. 1320, post 72. Første mønster med treff vinner.
- `kjopernavn_unntak` i registeret fjerner kjøpere som treffer søket, men er andre virksomheter (søket på «NAV» ga også «NAV Portugal», som driver flysikring).
- `data/kjopere/leverandorer.json` (fra `innhenter/leverandorer.py`, uten nettverkskall): de 300 største leverandørene samlet på tvers av alle innkjøperne, med `kjopere[]` per leverandør, antall tildelinger med ett tilbud og uten konkurranse, og `status_brreg` når selskapet er konkurs eller under avvikling i Enhetsregisteret. Felles anskaffelser er telt én gang.
- Felles anskaffelser (for eksempel politiet, kriminalomsorgen og Tolletaten, eller Helse Sør-Øst og Sykehusbygg) står hos hver innkjøper som er oppført i kunngjøringen. Summer derfor ikke beløp på tvers av innkjøpere uten å fjerne like `kunngjoring`-numre først.

- Verdier under 100 000 kr regnes ikke som kontraktsverdi. Kunngjøringer i TED ligger over EØS-terskelen, så slike tall er nesten alltid timepriser, enhetspriser eller plassholdere (for eksempel 1 kr eller 4 940 kr for en konsulent). De holdes utenfor summene og står i `oppgitt_verdi_ikke_total_nok` på raden.

### Kommuner og fylkeskommuner
`python3 -I innhenter/kjopere.py --mappe data/kommunale-kjopere` gjør det samme for de tolv største kommunene og alle fylkeskommunene (`data/kommunale-kjopere/register.json`), og `innhenter/leverandorer.py --mappe data/kommunale-kjopere` samler dem per leverandør. De holdes i en egen mappe fordi de ikke er statlige innkjøpere og ikke har budsjettkapittel. `budsjett.kommunenummer` eller `budsjett.fylkesnummer` kobler dem til KOSTRA. Store rammeavtaler med mange leverandører (for eksempel Oslo kommunes avlastningstjenester, 20,4 mrd. kr fordelt på 27 leverandører) oppgis med maksimal verdi og står i `sum_delt_nok`, ikke i summen for den enkelte leverandøren. Kjøp under EØS-terskelverdien (Doffin) er ikke med, fordi Doffins API krever nøkkel.

Endringskunngjøringer (`can-modif`) er vurdert. TED har bare 26 norske endringskunngjøringer fra november 2023 til desember 2026, så de er ikke hentet egen vei ennå.
- Beløpene er **tildelt kontraktsverdi** fra kunngjøringen. For rammeavtaler er det ofte maksimal verdi. Det er ikke utbetalinger. Kontrakter under EØS-terskelen (bare i Doffin) er ikke med.
- Samme tildeling som er kunngjort flere ganger (rettelser) telles én gang. «0 tilbud» behandles som ikke oppgitt.

Kjøring: `python3 -I innhenter/kjopere.py` eller `--kjoper statens-vegvesen`. Test: `python3 -I innhenter/tests/test_kjopere.py`.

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
| TED notice-XML (`ted.europa.eu/en/notice/<nr>/xml`) | Leverandør + orgnr, verdi, antall tilbud, prosedyre, kontraktsdato. Både eForms (2023–) og eldre skjema | Ingen |
| Enhetsregisteret (`data.brreg.no`) | Selskapsinfo, roller, deltakere i ANS/DA | Ingen |
| Doffin API | Kunngjøringer under EØS-terskel | Krever gratis nøkkel (ikke i bruk ennå) |

## Hva er manuelt
Rammer, finansiering og revisjonsfunn ligger i prosjektfilene og legges inn for hånd med kilde, fordi de står i PDF-er (Prop. 1 S, styresaker, revisjonsrapporter). Innhenteren rører aldri rader uten `opprinnelse: "ted"`/`"auto"`.

## Kjente begrensninger
- TEDs ekspertsøk har endret syntaks over tid. Innhenteren prøver flere spørringsformer og logger hvilken som virket (vises i Actions-loggen).
- For store byggherrer (Statsbygg, Statens vegvesen, Bane NOR, helseforetak) filtreres treff på prosjektord i tittelen. Kontrakter med generiske titler kan derfor bli oversett.
- Kontrakter under EØS-terskelen og rammeavtaler med avrop vises ikke før Doffin er koblet på.
- Aksjonærer og utbetalinger per leverandør er ikke åpne data.

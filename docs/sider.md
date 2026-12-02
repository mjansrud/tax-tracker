# Sider og lenker

Nettstedet har to hovedvisninger og en side for alt bak dem. Alt ligger i én `index.html`. Hver `<section data-page="…">` hører til én side, og bare siden i adressen vises. Ruteren ligger i `src/sider.ts`.

| Side | Adresse | Innhold |
| --- | --- | --- |
| Følg pengene | `#/` | Pengestrømmen (`flyt`). Du klikker deg ned fra statskassen til område, departement, kapittel, post, virksomhet, prosjekt og selskap. Panelet til høyre viser detaljene. |
| Hvor sløses det? | `#/slosing` | Rangerte lister: de største spørsmålstegnene (`funn`), kostnadssprekk (`prosjekter`), innkjøp med lite konkurranse (`innkjop`), konsulenter (`konsulenter`), revisjonsfunn (`signaler`) og analyser (`innsikt`). |
| Tabeller, data og metode | `#/data` | `endring`, `regnskap`, `stotte`, `kommune`, `lederlonn` og `metode`. Lenket diskret fra bunnen av siden. |
| Bistand | `#/bistand`, `#b…` | Bistandssporet i pengestrømmen. Det nås fra bistandspostene i treet. |

## Delte lenker virker fortsatt

- `#n-<node>`, `#p-<prosjekt>` og `#o-<orgnr>` åpner pengestrømmen på noden, prosjektet eller selskapet.
- `#innsikt/<id>` og `#s-<id>` åpner sløsingssiden ved funnet.
- Sider fra før forenklingen (`#/prosjekter`, `#/innkjop`, `#/funn`, `#/stotte`, `#/kommune`, `#/lederlonn`, `#/metode`, `#/forside`, `#/budsjett`) går til siden innholdet ligger på nå, og ruller til seksjonen.
- Ankerlenker som `#lederlonn` eller `#signaler` går til siden der seksjonen ligger.

## Ny seksjon

Gi seksjonen `data-page="slosing"` eller `data-page="data"`, og legg gjerne en lenke i hoppelisten (`.chips.jump`) øverst på siden. En graf som trenger bredden sin, kan tegnes på nytt med `naarSideVises()`, siden skjulte seksjoner har bredde 0.

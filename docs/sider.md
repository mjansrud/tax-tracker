# Sider og lenker

Nettstedet har to hovedvisninger og en side for alt bak dem. Alt ligger i én `index.html`. Hver `<section data-page="…">` hører til én side, og bare siden i adressen vises. Ruteren ligger i `src/sider.ts`.

| Side | Adresse | Innhold |
| --- | --- | --- |
| Følg pengene | `#/` | Pengestrømmen (`flyt`). Du klikker deg ned fra statskassen til område, departement, kapittel, post, virksomhet, prosjekt og selskap. Panelet til høyre viser detaljene. |
| Effektivitet og avvik | `#/effektivitet` | Rangerte lister: hovedfunn (`funn`), kostnadsutvikling (`prosjekter`), konkurranse i innkjøp (`innkjop`), konsulenter (`konsulenter`), revisjonsfunn (`signaler`) analyser (`innsikt`), budsjett mot regnskap (`regnskap`) og størst økning (`endring`). |
| Tabeller, data og metode | `#/data` | `stotte`, `kommune`, `lederlonn` og `metode`. Lenket diskret fra bunnen av siden. |
| Bistand | `#/bistand`, `#b…` | Bistandssporet i pengestrømmen. Det nås fra bistandspostene i treet. |

## Delte lenker virker fortsatt

- `#n-<node>`, `#p-<prosjekt>` og `#o-<orgnr>` åpner pengestrømmen på noden, prosjektet eller selskapet.
- `#innsikt/<id>` og `#s-<id>` åpner effektivitetssiden ved funnet.
- Sider fra før forenklingen (`#/prosjekter`, `#/innkjop`, `#/funn`, `#/stotte`, `#/kommune`, `#/lederlonn`, `#/metode`, `#/forside`, `#/budsjett`) går til siden innholdet ligger på nå, og ruller til seksjonen.
- Ankerlenker som `#lederlonn` eller `#signaler` går til siden der seksjonen ligger.

## Ny seksjon

Gi seksjonen `data-page="effektivitet"` eller `data-page="data"`, og legg gjerne en lenke i hoppelisten (`.chips.jump`) øverst på siden. En graf som trenger bredden sin, kan tegnes på nytt med `naarSideVises()`, siden skjulte seksjoner har bredde 0.

## Lesbare adresser

Adressefeltet viser lesbare stier (`src/url.ts`). Internt brukes fortsatt de korte rutene.

| Adresse | Viser |
| --- | --- |
| `/` | Pengestrømmen fra statskassen |
| `/folg-pengene/folketrygden/uforhet/uforetrygd` | En node i treet. Stien er navnene fra toppen og ned. Der to søsken heter det samme, får de postnummer eller kapittel på slutten. |
| `/mottaker/norsk-rikskringkasting` | Mottakerprofilen (slug fra mottakerregisteret, ellers `navn-orgnr`) |
| `/prosjekt/fornebubanen` | Et prosjekt |
| `/effektivitet`, `/effektivitet/funn/<id>` | Effektivitet og avvik, og et analysefunn |
| `/tabeller#lederlonn` | Tabeller, data og metode, rullet til en seksjon |
| `/bistand/…` | Bistandssporet |

GitHub Pages har ingen ruting på tjenersiden, så byggesteget kopierer `index.html` til `404.html`. Et lite skript øverst i `index.html` setter `<base>` til roten av nettstedet, slik at filer og data hentes riktig fra alle stier. Gamle `#`-lenker gjøres om til lesbare adresser når siden åpnes, og interne `href="#…"`-lenker fanges opp og vises som lesbare adresser.

### Valg i adressen

| Parameter | Betyr |
| --- | --- |
| `?ar=2024` | Året som vises. Uten parameteren vises budsjettåret. |
| `?fordelt=alder` | Hva nivået under noden er delt opp etter (dimensjonsvalget). |
| `?fylke=Nordland&alder=18-34+år&kjonn=Kvinner` | Grupper valgt i en krysstabell (uføretrygd og AAP). Klikk på et fylke, så en aldersgruppe, så deles gruppen videre opp. Beløpet er fordelt etter antall personer, så det er beregnet. |

`fordelt`, `fylke`, `alder` og `kjonn` fjernes når du går til en annen node.

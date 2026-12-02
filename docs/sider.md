# Sider og lenker

Nettstedet har to hovedvisninger og en side for alt bak dem. Alt ligger i én `index.html`. Hver `<section data-page="…">` hører til én side, og bare siden i adressen vises. Ruteren ligger i `src/sider.ts`.

| Side | Adresse | Innhold |
| --- | --- | --- |
| Følg pengene | `#/` | Pengestrømmen (`flyt`). Du klikker deg ned fra statskassen til område, departement, kapittel, post, virksomhet, prosjekt og selskap. Panelet til høyre viser detaljene. Forsiden viser bare tittelen, én setning, søket og strømmen. Under strømmen (`etterflyt`) står «Hva betyr dette for deg?» (`dinskatt`): lønn inn, omtrentlig skatt ut med satsene for 2026 (`src/dinskatt.ts`, testet i `scripts/dinskatt.test.ts`). Statens del fylles inn i skattefeltet (`tax`) i samme boks, og den fordeles i fet skrift i treet. Der står også eksempler å følge. Under «Hva bruker kommunen din pengene på?» (`/tabeller#kommune`) fordeles kommuneskatten av samme lønn etter kommunens netto driftsutgifter per tjeneste (KOSTRA). |
| Effektivitet og avvik | `#/effektivitet` | Fem hovedfunn (`funn`), én rangert avviksliste (`avvik`) som filtreres på type, og «Slik er det beregnet» (`beregnet`) med regel, forbehold og kilder per type og analysene bak tallene (`innsikt`). Bygges av `src/avvik.ts`. |
| Tabeller, data og metode | `#/data` | Alle tabellene: `prosjekter`, `regnskap`, `endring`, `innkjop`, `konsulenter`, `signaler`, `mottakere`, `stotte`, `kommune`, `lederlonn` og `metode`. Lenket fra bunnen av siden og fra «Slik er det beregnet». |
| Bistand | `#/bistand`, `#b…` | Bistandssporet i pengestrømmen. Det nås fra bistandspostene i treet. |

**Engelsk sammendrag.** `/en` er én statisk side for utenlandsk presse, laget av `scripts/build-en.ts` fra `graph.json`: nøkkeltall, inntekter og områder med engelske navn (og det norske navnet under), og, når `data/seed/rammevedtak.json` gjelder neste år, regjeringens og partienes forslag til rammer (netto sum, forskjell fra regjeringen og største endring hver vei), en ordliste for de norske ordene i treet, og kilder. Resten av nettstedet er på norsk. Får et nytt område ikke engelsk navn, stopper bygget.

## Delte lenker virker fortsatt

- `#n-<node>`, `#p-<prosjekt>` og `#o-<orgnr>` åpner pengestrømmen på noden, prosjektet eller selskapet.
- `#innsikt/<id>` og `#s-<id>` åpner effektivitetssiden ved funnet. Gamle `#s-<id>` for funn som ikke lenger er hovedfunn, åpner toppen av siden.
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
| `/effektivitet`, `/effektivitet/<type>`, `/effektivitet/<type>/<regel>`, `/effektivitet/funn/<id>` | Effektivitet og avvik, én type avvik (`revisjon`, `prosjekter`, `konsulenter`, `lonnsvekst`, `konkurranse`, `direkte`, `leverandorer`, `budsjett`, `bevilget`, `ubrukt`, `mottakere`, `lederlonn`, `flere`), et underfilter (for eksempel `mottakere/hoy-lonn` eller `revisjon/undersokelser`), og et analysefunn |
| `/effektivitet/etat/<navn>` | Alle avvik for én virksomhet, ett kapittel eller én mottaker, samlet. Lenket fra raden («Alle avvik samlet») når den står på flere lister, og fra boksen «Står på avvikslisten» i pengestrømmen |
| `/effektivitet/helseforetak` | Sykehus: de 19 helseforetakene som driver vanlige sykehus (Sunnaas er utenfor) mot midten av de andre, på kostnad per DRG-poeng (SAMDATA), ventetid (NPR) og fristbrudd (Helsedirektoratet). Data fra `analyse/helseforetak.py` |
| `/effektivitet/universiteter` | Statlige universiteter og høyskoler: faktisk driftskostnad mot det studiepoeng og publiseringspoeng tilsier (DBH). Data fra `analyse/universiteter.py` |
| `/effektivitet/politi` | De tolv politidistriktene mot midten av de andre på kostnad per anmeldt lovbrudd, oppklaringsprosent og saksbehandlingstid. Data fra `analyse/politi.py` |
| `/effektivitet/tingretter` | De 23 tingrettene mot midten av de andre på saksbehandlingstid, to år på rad. Data fra `analyse/domstoler.py` |
| `/effektivitet/skoler` | Kommuner som bruker minst 10 % mer (mindre) på grunnskolen enn like kommuner og har et skolebidrag klart under (over) null, to år på rad. Data fra `analyse/skoler.py` |
| `/effektivitet/sykehjem` | Kommuner der en sykehjemsplass koster minst 25 % mer enn i like kommuner uten mer lege- og fysioterapitid, eller mye mindre med mye mindre tid. Data fra `analyse/sykehjem.py` |
| `/effektivitet/barnehage` | Kommuner der en plass i kommunal barnehage koster minst 20 % mer enn i like kommuner uten flere voksne per barn, eller mye mindre med færre voksne. Data fra `analyse/barnehage.py` |
| `/effektivitet/kommune` og `/effektivitet/kommune/<navn>` | Avvik i din kommune: kommunen mot de andre kommunene i samme KOSTRA-gruppe, per tjenesteområde, med metode og CSV. Data fra `analyse/kommuner.py` (`data/innsikt/kommuner-kostra.json`) |
| `/tabeller#lederlonn` | Tabeller, data og metode, rullet til en seksjon |
| `/tabeller#forslag` | Regjeringens forslag til neste års budsjett og partienes alternativer per rammeområde (`src/forslag.ts`) |
| `/bistand/…` | Bistandssporet |
| `/sammenlign/forsvar/mot/justis-og-beredskap` | To noder side om side. Hver side er stien fra «Følg pengene» (bare siste del når den er entydig, for eksempel `bergen`), eventuelt med et år til slutt: `/sammenlign/forsvar/2024/mot/forsvar`. To kommuner får også KOSTRA-tallene side om side. Åpnes fra «Sammenlign med noe annet» i panelet |

GitHub Pages har ingen ruting på tjenersiden, så byggesteget kopierer `index.html` til `404.html`. Et lite skript øverst i `index.html` setter `<base>` til roten av nettstedet, slik at filer og data hentes riktig fra alle stier. Gamle `#`-lenker gjøres om til lesbare adresser når siden åpnes, og interne `href="#…"`-lenker fanges opp og vises som lesbare adresser.

**Forhåndsvisning av delte lenker.** Slack, Facebook, LinkedIn og Messenger kjører ikke JavaScript og godtar ikke svar med status 404. Derfor lager `scripts/build-og.ts` en kopi av `index.html` for hver node i «Følg pengene», hvert prosjekt og hovedsidene (`effektivitet`, `tabeller`, `bistand`), både som `sti/index.html` og `sti.html`, med egen `<title>`, `og:title` («Forsvar: 180 mrd»), `og:description` og `og:url`. Stiene regnes ut med samme kode som appen (`src/sti.ts`). Om lag 4 600 sider; filene er nesten like og pakkes til om lag 7 MB for opplasting. Mottakersider (`/mottaker/…`) får fortsatt den generelle forhåndsvisningen.

### Valg i adressen

| Parameter | Betyr |
| --- | --- |
| `?ar=2024` | Året som vises. Uten parameteren vises budsjettåret. |
| `?fordelt=alder` | Hva nivået under noden er delt opp etter (dimensjonsvalget). |
| `?fylke=Nordland&alder=18-34+år&kjonn=Kvinner` | Grupper valgt i en krysstabell (uføretrygd og AAP). Klikk på et fylke, så en aldersgruppe, så deles gruppen videre opp. Beløpet er fordelt etter antall personer, så det er beregnet. |

`fordelt`, `fylke`, `alder` og `kjonn` fjernes når du går til en annen node.

## Avvikslisten

Hver type avvik i `src/avvik.ts` har en fast regel (lik for alle, satt før vi så resultatet), et rangeringsmål og kilder. Typene leser tallene fra analysene i `data/innsikt/` (CSV-ene), prosjektrammene i `graph.json` og mottakerregisteret (`data/mottakere/indeks.json`). Ny type: legg den til i `lagTyper()` og i `REKKEFOLGE`. Tonen er nøktern: et avvik er et spørsmål, ikke en dom, og ordet «sløsing» brukes ikke.

«Alle» viser ett kort per type med de tre største. Hele listen for en type har søk, 50 rader om gangen og nedlasting som CSV. I «Alle» lastes alle listene ned i én fil, med typen i første kolonne. «På flere lister» (`flere`) er ingen egen regel: den legger listene der hver rad er en virksomhet oppå hverandre, koblet på lenken til pengestrømmen. Typer med tall over flere år viser utviklingen år for år (`data/innsikt/tidsserier.json`, laget av `analyse/tidsserier.py`). Stikkprøvene for hver type står i `docs/etterprovning-effektivitet.md`, og `scripts/avvik.test.ts` sjekker at tallene i overskriftene stemmer med listene.

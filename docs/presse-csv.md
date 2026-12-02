# Presse-CSV: hva kolonnene betyr

Alle CSV-filene fra Skatteflyt er UTF-8 med BOM, semikolon som skilletegn og desimalkomma, så de åpnes riktig i Excel og Numbers.
Kolonnene endrer ikke navn eller rekkefølge. Nye kolonner legges bakerst.

Et avvik er et spørsmål verdt å stille, ikke en konklusjon. Hver rad har en regel og en kilde. Les forbeholdene under
«Slik er det beregnet» på siden før du publiserer.

## Avvikslistene (knappen «Last ned listen» på /effektivitet)

Filen heter `avvik-<type>-<dato>.csv`. Fra «Alle» får du alle listene i én fil.

| Kolonne | Innhold |
|---|---|
| `type` | Navnet på listen, slik det står på knappen (for eksempel «Mer enn bevilget») |
| `type_id` | Fast id for listen (se tabellen under). Bruk denne når du filtrerer |
| `plass` | Plassen i listen, 1 er øverst |
| `navn` | Virksomheten, posten, prosjektet eller mottakeren |
| `tall` | Tallet slik det står på siden, med enhet («+374 mill kr», «11,1 ganger») |
| `tall_forklaring` | Teksten under tallet («mer enn bevilget», «justert for prisstigning») |
| `verdi` | Det samme tallet som rent tall, uten enhet. Tom for listene uten ett tall (revisjon og «på flere lister») |
| `enhet` | Enheten til `verdi` |
| `beskrivelse` | Setningen som forklarer raden, med år og beløp |
| `regel` | Regelen som avgjør hvem som kommer på listen |
| `datagrunnlag` | Periode, kilde og når grunnlaget ble hentet |
| `kilde` | Lenke til den offentlige kilden for akkurat denne raden |
| `lenke` | Lenke til raden i pengestrømmen på Skatteflyt |

| `type_id` | Liste | `verdi` er |
|---|---|---|
| `revisjon` | Revisjon | (tom) Riksrevisjonens konklusjon står i `tall` |
| `prosjekter` | Kostnadsøkning | Økningen i kostnadsrammen som andel, justert for prisstigning der det er mulig |
| `konsulenter` | Konsulenter | Økning i konsulentkjøp i faste kroner, kr |
| `lonnsvekst` | Lønnskostnader | Økning i lønnskostnader ut over lønnsveksten, kr |
| `konkurranse` | Ett tilbud | Andel delkontrakter med bare ett tilbud, prosent |
| `direkte` | Uten konkurranse | Antall intensjonskunngjøringer om kjøp uten konkurranse |
| `leverandorer` | Eneste tilbyder | Antall kontrakter vunnet som eneste tilbyder |
| `budsjett` | Over budsjett | Sum brukt over vedtatt budsjett i årene posten var over, kr |
| `bevilget` | Mer enn bevilget | Sum brukt mer enn bevilget etter fullmaktene vi ser, kr |
| `ubrukt` | Under budsjett | Sum brukt mindre enn vedtatt, kr |
| `helseforetak` | Sykehus | Hvor langt foretaket ligger fra midten av de andre foretakene på målet i `tall_forklaring`, som andel (0,55 = 55 % over, −0,18 = 18 % under) |
| `politi` | Politi | Hvor langt distriktet ligger fra midten av de andre distriktene på målet i `tall_forklaring`, som andel |
| `tingretter` | Tingretter | Hvor mye lengre (+) eller kortere (−) saksbehandlingstiden er enn midten av de andre tingrettene, som andel |
| `universiteter` | Universiteter | Hvor langt driftskostnaden ligger fra det studiepoeng og publiseringspoeng tilsier, som andel (0,37 = 37 % over) |
| `skoler` | Skoler | Hvor mye mer (+) eller mindre (−) kommunen bruker på grunnskolen per innbygger 6–15 år enn midten av like kommuner, som andel |
| `sykehjem` | Sykehjem | Hvor mye mer (+) eller mindre (−) en kommunal sykehjemsplass koster enn midten av like kommuner, som andel |
| `barnehage` | Barnehage | Hvor mye mer (+) eller mindre (−) en plass i kommunal barnehage koster enn midten av like kommuner, som andel |
| `mottakere` | Mottakere | Offentlige penger til mottakeren (tilskudd, bevilgninger og kontrakter), kr. 0 betyr at beløpet ikke er oppgitt i kildene, ikke at mottakeren fikk 0 kr |
| `lederlonn` | Lederlønn | Topplederens godtgjørelse delt på lønnskostnaden per ansatt |
| `flere` | På flere lister | (tom) Antall lister står i `tall` |

## Kommunene (`data/innsikt/kommuner-kostra.csv`)

Én rad per kommune og tjenesteområde. Stabil adresse: `https://mjansrud.github.io/tax-tracker/data/innsikt/kommuner-kostra.csv`.
Siden «Avvik i din kommune» har også en knapp for én kommune, med de samme tallene.

| Kolonne | Innhold |
|---|---|
| `aar` | Regnskapsåret (KOSTRA) |
| `kommunenr`, `kommune` | Kommunenummer og navn, slik SSB skriver dem |
| `kostragruppe` | SSBs KOSTRA-gruppe for kommunen (EKG01–EKG17) |
| `sammenlignet_med` | Gruppen kommunen sammenlignes med. Det er den samme, unntatt Oslo (EKG13), som sammenlignes med EKG12 |
| `antall_i_sammenligningen` | Hvor mange andre kommuner med tall kommunen sammenlignes med |
| `tjenesteomrade`, `enhet` | Tjenesteområdet, og om tallet er per innbygger eller per innbygger i målgruppen (for eksempel 6–15 år for grunnskole) |
| `kommunen_kr` | Kommunens netto driftsutgifter i kroner per enhet |
| `median_like_kommuner_kr` | Midten (medianen) av de andre kommunene i sammenligningen |
| `forskjell_prosent` | Hvor mye kommunen ligger over (+) eller under (−) medianen |
| `forskjell_kr_per_innbygger` | Forskjellen regnet om til kroner per innbygger i hele kommunen |
| `plass_hoyest_forst` | Plassen i gruppen, 1 bruker mest |
| `hoyere_enn_andel_av_like` | Andelen av de andre kommunene som bruker mindre |
| `kommunen_kr_<år før>`, `median_like_kommuner_kr_<år før>` | De samme tallene året før |
| `avvik` | «høyere», «lavere» eller tom. Regelen står i `data/innsikt/kommuner-kostra.json` og under «Slik er det beregnet» |

## Helseforetakene (`data/innsikt/helseforetak.csv`)

Én rad per helseforetak (20), med kostnad per DRG-poeng (SAMDATA), ventetid i somatikk (Norsk pasientregister) og andel fristbrudd
(Helsedirektoratets kvalitetsindikator), hver med midten (medianen) av de andre foretakene ved siden av. Årstallet står i kolonnenavnet.
`avvik_kostnad`, `avvik_ventetid` og `avvik_fristbrudd` er «høyere», «lavere» eller tom. Sunnaas har `med_i_sammenligningen` = False.

## Universitetene og høyskolene (`data/innsikt/universiteter.csv`)

Én rad per statlig universitet og høyskole, med driftskostnader, studiepoeng (60-studiepoengsenheter) og publiseringspoeng fra DBH,
kroner per 60 studiepoeng og per publiseringspoeng, midten for samme type institusjon, forventet kostnad og forskjellen fra forventet
for begge årene. `avvik` er «høyere», «lavere» eller tom. Modellen står i `data/innsikt/universiteter.json` (`modell`).

## Politidistriktene (`data/innsikt/politidistrikter.csv`) og tingrettene (`data/innsikt/tingretter.csv`)

Én rad per politidistrikt (12) og per tingrett (23), med tallene, midten av de andre og `avvik_*` («høyere»/«lavere» eller
«lengre»/«kortere», eller tom). Politidistriktene har også kostnad per innbygger og oppklaringsprosent uten trafikk og rus.

## Grunnskolen (`data/innsikt/grunnskole.csv`) og sykehjemmene (`data/innsikt/sykehjem.csv`)

Én rad per kommune. Grunnskolen har netto driftsutgifter per innbygger 6–15 år for de to siste årene med midten av like kommuner
(samme KOSTRA-gruppe) og forskjellen i prosent, og Udirs skolebidrag for ungdomstrinnet for de to siste periodene med nedre og
øvre grense, antall elever og faktiske og forventede karakterpoeng. Sykehjemmene har kostnad per kommunal plass for de to siste
årene med midten av like kommuner, og legetimer og fysioterapitimer per beboer per uke, andel langtidsbeboere vurdert av lege
og andel enerom med bad, hver med midten av like kommuner ved siden av. `avvik` er tom eller sier hvilken retning
(«dyrere og svakere», «dyrere uten mer helsehjelp» og så videre). Reglene står i JSON-filene (`regel`).

## Barnehagene (`data/innsikt/barnehage.csv`)

Én rad per kommune med kostnad per barn i kommunal barnehage for de to siste årene, midten av like kommuner og forskjellen i
prosent, barn per årsverk i grunnbemanningen og andel barnehagelærere, hver med midten av like kommuner ved siden av. `avvik` er
tom, «dyrere uten flere voksne» eller «billigere med færre voksne». Regelen står i `data/innsikt/barnehage.json` (`regel`).

## Funnene (`data/innsikt/<id>.csv`)

Hvert funn på siden har en egen CSV med radene bak tallet, og en JSON med metode, kilder og forbehold.
Kolonnene for hvert funn er forklart i [innsikt.md](innsikt.md) og i JSON-filen (`metode`).

# Datagrunnlag og kontroll

Tallene ligger i `data/seed/`, og `scripts/build-graph.ts` kontrollerer alle summene under hver gang dataene bygges.

## Kilder
| Nivå | Kilde | Enhet |
|---|---|---|
| Utgifter per departement/område (26 rader) og inntekter (22 rader) | Stortinget, *Statsbudsjettet 2026* («Blå bok»), del I: https://stortinget.no/globalassets/pdf/budsjettsiden/blaabok_2026.pdf | 1000 kr |
| Kapittelsummer, 14 departementer (kap. 1–1161) | Stortinget, *Saldert budsjett 2026*: https://www.stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-2026/saldert-budsjett-2026.pdf | kr |
| Alle utgiftskapitler og -poster (inkl. folketrygden) | Saldert budsjett 2026, lest med `scripts/parse-saldert.ts` | kr |

## Kontrollsummer (alle stemmer til kronen)
- Sum av 26 utgiftsrader = 2 965 172 156 (1000 kr) = dokumentets «Sum utgifter».
- Sum av 22 inntektsrader = 2 869 456 650 (1000 kr) = dokumentets «Sum inntekter».
- For hvert av de 14 departementene med kapitler: sum kapitler = departementets «Sum …».
- Differansen 95 715 506 (1000 kr) vises som «Lån og kontantbeholdning».

## Forbehold
- Kapitler og poster leses automatisk fra PDF-en med `scripts/parse-saldert.ts` (365 kapitler og 1 185 poster). Parseren stopper hvis postene i et kapittel ikke summerer til kapittelsummen, eller kapitlene i et område ikke summerer til områdets sum. De manuelt hentede tallene fra første versjon stemte med parseren for alle 254 kapitler.
- Negative poster (fratrekk, f.eks. sluttoppgjør) vises i panelet, men ikke som strømmer.
- Hvem som får pengene avledes av postnummeret etter statsbudsjettets faste inndeling: 01–29 drift, 30–49 investeringer, 50–59 andre statlige regnskaper, 60–69 kommuner og fylker, 70–89 private, 90–99 utlån og kapital.
- Noen kapittelnavn er forkortet eller presisert (f.eks. kap. 43 «Sivilombudet», kap. 44 «EOS-utvalget»).
- Endringer etter salderingen (revidert nasjonalbudsjett, nysaldering) er ikke med.

## Neste nivåer
1. Resten av kapitlene, og postnivå (drift/investering/tilskudd), fra saldert budsjett eller statsbudsjettet.no sine datasett.
2. Statsregnskapet (DFØ) for faktiske utbetalinger.
3. KOSTRA (SSB) for hva kommunene bruker rammetilskuddet på.
4. Doffin/TED for offentlige kontrakter (utlysninger og tildelinger, ikke utbetalinger).
5. Tilskuddsmottakere der det finnes åpne data (Forskningsrådets prosjektbank, Norads bistandsstatistikk, Landbruksdirektoratet).

## Signaler
Kuraterte signaler ligger i `data/seed/signaler.json`. Hvert signal har kilde, dato og et felt for mulige legitime forklaringer. Noen signaler bygger på pressens gjengivelse av offentlige svar til Stortinget (konsulentbruk). Det står i kildeteksten, og de bør erstattes med primærkilden når den er hentet.

# Sider og lenker

Nettstedet er én `index.html`, men delt i sider. Hver `<section data-page="…">` hører til én side, og bare siden i adressen vises. Ruteren ligger i `src/sider.ts`.

| Side | Adresse | Seksjoner |
| --- | --- | --- |
| Forsiden | `#/` | `funn` (Visste du at), `sider` (veier videre) |
| Budsjettet | `#/budsjett` | `flyt`, `endring`, `regnskap` |
| Prosjekter | `#/prosjekter` | `prosjekter` |
| Innkjøp og konsulenter | `#/innkjop` | `innkjop`, `konsulenter` |
| Støtte til selskaper | `#/stotte` | `stotte` |
| Bistand | `#/bistand` | `bistand` (vises når seksjonen finnes) |
| Din kommune | `#/kommune` | `kommune` |
| Lederlønn | `#/lederlonn` | `lederlonn` |
| Funn og signaler | `#/funn` | `innsikt`, `signaler` |
| Data og metode | `#/metode` | `metode` |

## Delte lenker virker fortsatt

- `#n-<node>`, `#p-<prosjekt>` og `#o-<orgnr>` åpner budsjettsiden med noden, prosjektet eller selskapet i pengestrømmen.
- `#innsikt/<id>` åpner funnsiden med funnet åpent.
- `#s-<id>` åpner forsiden ved «Visste du at»-kortet.
- `#b` og `#b/…` åpner bistandssiden.
- Et gammelt ankerlenke som `#lederlonn` eller `#signaler` åpner siden der seksjonen ligger, og ruller til den.

## Ny side

1. Legg til siden i `SIDER` i `src/sider.ts`.
2. Gi seksjonen `data-page="<side>"`.
3. Legg en lenke i `.toc` i `index.html`, og gjerne en flis i `#sider` på forsiden.

En graf som trenger bredden sin, kan tegnes på nytt med `naarSideVises()`, siden skjulte seksjoner har bredde 0.

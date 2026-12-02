# Skatteflyt – hvor går skatten?

En åpen nettapp som lar alle i Norge følge skattepengene: fra statskassen til departementer, budsjettkapitler, virksomheter og prosjekter. Der revisorer eller offentlige dokumenter har funnet noe verdt å se nærmere på, vises det som et **signal**, med kilde og en forklaring på hvorfor det kan ha en god grunn.

*Arbeidsnavn på repoet: `tax-tracker`. Produktnavnet er ikke bestemt.*

Nettsiden publiseres på https://mjansrud.github.io/tax-tracker/ når GitHub Pages er slått på (Settings → Pages → Source: GitHub Actions).

## Hva appen gjør

- **Animert flyt:** pengene vises som partikler som strømmer fra inntektene, gjennom statskassen og ut til formålene. Klikk for å zoome ned ett nivå om gangen, eller til venstre for å se hvor pengene kom fra.
- **Signaler:** revisjonsfunn, kostnadsøkninger, konsulentbruk, forsinkelser og svak konkurranse, alltid med kilde og forbehold.
- **Prosjekter:** flerårige prosjekter (først Fornebubanen) med rammer over tid, finansiering, kontrakter og leverandører.
- **Din skatt:** skriv inn hva du betaler, så ser du din andel av hver post.
- **Søk** etter område, kapittel, virksomhet eller prosjekt.

## Kom i gang

```bash
npm ci
npm run dev        # utviklingsserver
npm test           # kontrollsummer og enhetstester
npm run build      # bygger graph.json og nettappen til dist/
npm run data:fetch # sjekker om de offisielle kildene er endret
```

Krever Node 22.18 eller nyere (TypeScript kjøres direkte i Node).

## Struktur

| Mappe | Innhold |
|---|---|
| `src/` | Nettappen (TypeScript, D3 for overganger, canvas for partikler) |
| `scripts/` | Datapipeline: `build-graph.ts` bygger `public/data/graph.json` og stopper hvis en sum ikke stemmer |
| `data/seed/` | Kontrollerte tall fra kildene (CSV/JSON) og kuraterte signaler |
| `data/prosjekter/` | Prosjektdata, én fil per prosjekt (se `docs/prosjektmodell.md`) |
| `analyse/` | Innsiktsanalyser: henter grunnlag (DFØ, SSB, TED, Brønnøysund) og skriver funn til `data/innsikt/` (se `docs/innsikt.md`) |
| `docs/` | Arkitektur, datagrunnlag og datamodeller |
| `.github/workflows/` | Publisering til GitHub Pages og nattlig kildesjekk |

Se [docs/arkitektur.md](docs/arkitektur.md) og [docs/datagrunnlag.md](docs/datagrunnlag.md).

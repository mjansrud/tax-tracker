# Arkitektur

## Mål
Alle skal kunne følge en skattekrone fra statskassen og helt ut til prosjekt, selskap og mottaker, og se nøytrale, kildebelagte signaler om mulig sløsing. Korrekthet går foran dekning: et tall uten kilde vises ikke, og beregnede tall merkes.

## Én sammenkoblet graf
Alt ligger i `public/data/graph.json` (kjernen: strømmen, kilder, signaler, prosjekter) og `public/data/detaljer.json` (støtte, innkjøp, jordbruk, KOSTRA, virksomheter), med typer i `src/types.ts`. Appen henter begge samtidig og viser strømmen så snart kjernen er lastet. Forsiden tegnes enda tidligere fra `public/data/topp.json` (om lag 4 kB): det første bildet av strømmen, regnet ut av `scripts/build-graph.ts` med de samme reglene som `view()` i `src/main.ts`. Når kjernen kommer, tegnes det samme bildet på nytt med de samme id-ene, og klikk som kom i mellomtiden blir utført. På et tregt mobilnett med 6 ganger tregere prosessor (Moto G4-profil) vises treet etter om lag 1,7 sekunder i stedet for 4,9. Endrer du `view()`, `grouped()` eller `vnode()`, må du endre utregningen i `build-graph.ts` også. Et lite skript øverst i `<body>` i `index.html` setter `data-side` før første tegning, så bare strømmen vises på forsiden mens resten laster, og `scripts/build-og.ts` skriver innledningen (`src/lead.ts`) og året inn i HTML-en. Da hopper ikke siden når dataene kommer (CLS 0 på Moto G4-profil, før 0,73).

- **noder**: statskassen, inntektsgrupper og -kilder, områder (departementer), kapitler, programkategorier, mottakere og prosjekter.
- **flyt**: årlige pengestrømmer med beløp og kilde. Disse kan summeres, og pipelinen kontrollerer at de gjør det.
- **relasjoner**: koblinger som *ikke* er årlige strømmer, f.eks. et flerårig prosjekt som får penger fra et kapittel. Vises som lenker, aldri som tykkelse i flyten.
- **signaler**: funn knyttet til én eller flere noder, med type, styrke, kilder, sikkerhet og «kan ha en god grunn».
- **prosjekter**: detaljfiler fra `data/prosjekter/`.

En node kan få penger fra flere steder (f.eks. Forskningsrådet fra både Kunnskapsdepartementet og Nærings- og fiskeridepartementet). Derfor er det en graf og ikke et tre.

## Pipeline
1. `npm run data:fetch` henter kildene og lagrer sjekksum i `data/kilder-status.json`. Den nattlige jobben åpner en PR når en kilde endres. Den og de ukentlige innhentingene (prosjekter, lederlønn) lager PR-er med `peter-evans/create-pull-request`, så innstillingen «Allow GitHub Actions to create and approve pull requests» (Settings → Actions → General) må være slått på. Uten den stopper jobben med «GitHub Actions is not permitted to create or approve pull requests».
2. `npm run data:build` leser `data/seed`, `data/prosjekter` (og senere `data/lederlonn`) og bygger grafen. Den stopper med feil hvis:
   - inntekter eller utgifter ikke stemmer med totalene i Blå bok,
   - kapitlene i et område ikke summerer til områdets total,
   - et signal peker på en node som ikke finnes, eller mangler kilde.
3. `npm run build` bygger appen til `dist/`, som publiseres på GitHub Pages ved hver push til `main`.

## Frontend
- **Fokus og kontekst:** valgt node i midten, det som gir penger til venstre og det som får penger til høyre. Klikk flytter noden til midten med en D3-overgang. Lange lister samles i «Øvrige».
- **Partikler** i canvas viser pengene i bevegelse. De slås av ved `prefers-reduced-motion`.
- **Ingen 3D:** dybde gjør størrelser vanskeligere å sammenligne. Animasjonen brukes til å forklare bevegelse og sammenheng, ikke til pynt.
- **Ruting** via `#n-<id>` og `#p-<id>`, så alle visninger kan deles som lenke.

## Bidrag fra andre datasett
- **Prosjekter** (`data/prosjekter/`): innhenteren skriver `<id>.json` og `index.json`. `budsjett.kapittel` i `index.json` kobler prosjektet til kapitlet i flyten.
- **Lederlønn** (`data/lederlonn/lederlonn.json`): kobles til mottakere og virksomheter via orgnr når datasettet er på plass.

## Versjon å sitere

`meta.commit` i `graph.json` er git-commit-en dataene ble bygget fra (`GITHUB_SHA` i GitHub Actions, ellers `git rev-parse HEAD`). Den vises under «Etterprøv selv» og i bunnen av siden, med lenke til nøyaktig den versjonen av koden og dataene.

## Signaler uten egen forklaring

Et signal uten `mulige_forklaringer` viser en generell forklaring for typen (`GENERELL` i `src/main.ts`), merket som generell, så leseren ser at akkurat denne saken ikke er undersøkt.

# Mottakerregisteret

Én profil per organisasjonsnummer, med alt mottakeren får fra det offentlige, årsregnskapet og nøkkeltall sammenlignet med like aktører. Profilen er nederste nivå i pengestrømmen (`#o-<orgnr>`), og oversikten ligger på siden «Effektivitet og avvik» (`#mottakere`).

## Pipeline

| Steg | Fil | Hva |
|---|---|---|
| Hent | `scripts/fetch-brreg-mottakere.ts` (`npm run data:brreg`, etter `data:build`) | Kommunenummer → org.nr., org.nr. for mottakere i strømmen (eksakt navnetreff, `data/seed/mottaker-orgnr.csv`), enhetsopplysninger og årsregnskap fra Brønnøysund, næringsnavn fra SSB. Lagres i `data/seed/brreg/`. |
| Samle | `scripts/mottakere-strommer.ts` | Alle pengestrømmer per org.nr. |
| Bygg | `scripts/build-mottakere.ts` (del av `data:build`) | Profiler, nøkkeltall, avvik og kontroller. Skriver `public/data/mottakere/indeks.json` og 100 profilfiler (`00.json`–`99.json`, etter de to siste sifrene i org.nr.). |

## Strømmer

Beløp av ulik art summeres aldri sammen:

- **aar**: penger for ett år. Bevilgninger og beregnede andeler av poster i budsjettstrømmen (2026), tilskudd fra tilskudd.no, Kulturdirektoratet og Landbruksdirektoratet, og støtte fra Støtteregisteret.
- **aar, navngitte tilskudd**: teatre, orkestre, museer, festivaler, organisasjoner og skoler som har eget beløp i Prop. 1 S (2025–2026) fra Kultur- og likestillingsdepartementet (vedlegg 2) og Kunnskapsdepartementet (kap. 224, 225, 227 og 228). Tatt inn i `data/seed/navngitte-tilskudd-2026.csv` og lagt inn i budsjettstrømmen som ledd under posten (`scripts/build-graph.ts`, steg 5n). Bare poster der de navngitte dekker minst halvparten av posten er med. Er summen større enn postens saldert beløp, skaleres beløpene ned. Navn uten eksakt treff i Enhetsregisteret er koblet for hånd og merket «manuelt kontrollert» i `mottaker-orgnr.csv`; korte navn som kan bety flere enheter står uten org.nr.
- **kontrakt**: tildelt kontraktsverdi fra TED siden november 2023, per innkjøper. 367 kommuner og fylkeskommuner er med (Herøy og Våler mangler fordi to kommuner har samme navn), og 71 statlige innkjøpere, også statlige selskaper som Vy, Avinor, NRK og Enova. Felles anskaffelser der flere kommuner står som innkjøper telles som delte. Totalen per leverandør teller felles anskaffelser én gang. Ikke utbetalt.
- **skatt**: skattefordeler i Støtteregisteret. Vises, men telles ikke med.

Fordelinger i strømmen som er laget fra en mottakerliste (`kultur`, `tilskudd-fordeling`, `landbruk-fordeling`) erstattes av selve listen, så de samme pengene ikke telles to ganger. Prosjektkontrakter vises som lenker, ikke i summene.

## Treet videre ned

`indeks.under` har mottakerne under hver node som ikke er ledd i budsjettstrømmen: leverandørene til en innkjøper (kontrakter) og mottakerne av tilskudd og støtte fra en giver (årlige beløp). Er giveren selv en mottaker i strømmen (Enova, en fylkeskommune), henger mottakerne også under den noden. I strømmen vises de til høyre for en node uten flere ledd, og en drifts- eller investeringspost viser kapitlets leverandører. Når kontraktsverdiene til sammen er mer enn nodens beløp, viser bredden bare fordelingen, mens beløpene som står er de faktiske.

## Nøkkeltall og sammenligning

Metode for hvert nøkkeltall står i `meta.metode` i indeksen og vises på siden. Selskapsregnskapet brukes (ikke konsern), fordi antall ansatte gjelder den juridiske enheten. Sammenligningsgruppen er de andre mottakerne i samme næring (to sifre i SN2007), med minst 8 i gruppen. Gruppen er bare virksomheter som får offentlige penger.

## Avviksregler

Seks faste regler (`REGLER` i `build-mottakere.ts`), hver med terskel og mulige forklaringer. Andeler over 150 % av inntektene (penger som videreformidles eller forvaltes, som Petoro) brukes ikke i reglene. Et avvik er et utgangspunkt for spørsmål, ikke en konklusjon.

## Kjente begrensninger

- Regnskapsregisteret gir de tre siste årene. Kommuner, fylkeskommuner og statlige etater leverer ikke årsregnskap dit; statlige etater har tall fra statsregnskapet (DFØ) i stedet.
- Antall ansatte i Enhetsregisteret er et øyeblikksbilde og kan avvike fra årsverk.
- Mottakerlistene har topplister per ordning (60–300 mottakere), ikke alle små mottakere.
- 19 mottakere i strømmen fant ikke ett sikkert treff i Enhetsregisteret (se `metode` i `mottaker-orgnr.csv`).
- Lesbare adresser: hver mottaker har `slug` (navnet uten selskapsform, med org.nr. lagt til ved navnelikhet) i indeksen og i profilen.

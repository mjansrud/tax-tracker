# Backlog

Felles arbeidsliste for Skatteflyt. Prinsipp fra Morten: **alle områder skal kunne drilles ned til hvem som faktisk får pengene**, med kilde på hvert tall. Øverst er det som gjøres nå.

## Pågår

## Neste
- [ ] Innsikt: kommuner som skiller seg ut når utgiftsbehovet (kostnadsnøkkelen) er tatt med.
- [ ] Innsikt: kostnadsvekst i statlige investeringsprosjekter (styringsramme mot prognose i Prop. 1 S).
- [ ] Innsikt: leverandører som vinner hos mange oppdragsgivere, og markeder med én dominerende leverandør.
- [ ] Tilskudd (post 70–89) til navngitte mottakere: Landbruksdirektoratet, Norad (bistandstråden). Kulturrådet er ferdig. Én kilde om gangen, med kontrollsum mot posten.
- [ ] Bistand (kap. 150–172) ned til organisasjon og land (egen tråd, Norads statistikk).
- [ ] Folketrygden: antall mottakere og snittutbetaling per ordning (Nav-statistikk).
- [ ] Statens kjøp fra leverandører: Doffin/TED-kontrakter koblet til kapitlet som betaler.
- [ ] Kommune: vis utvikling over flere år i KOSTRA og rammetilskudd per innbygger mot landet.
- [ ] Fylkeskommunene: KOSTRA-tjenester (videregående, fylkesvei, kollektiv).

## Kvalitet og ytelse
- [ ] graph.json er stor: del opp (kjerne + lazy-lastede detaljer per område).
- [ ] Mobil: flyten på 390 px, lange navn, tabeller med mange kolonner.
- [ ] Tilgjengelighet: tastaturnavigasjon i flyten, kontrast i mørk modus.
- [ ] Kontroll: regnskap mot bevilgning per kapittel, varsle om kapitler som mangler kobling.

## Ferdig
- [x] Innsikt: fem kildebelagte funn med metode, forbehold, CSV og presseinngang (`data/innsikt/`, `docs/innsikt.md`).
- [x] Kulturrådet (Norsk kulturfond) og Fond for lyd og bilde ned til hver mottaker, med faktiske vedtak fra Kulturdirektoratets vedtaksliste
- [x] Forskningsrådet → sektor → institusjon (Prosjektbanken), med egen drift skilt ut.
- [x] Selskapssider (#o-orgnr): søk etter selskap, se støtte og kontrakter med strøm fra giverne.
- [x] Helseforetak under hvert RHF, med regnskap etter kostnadstype og tjeneste (SSB 14022).
- [x] Støtteregisteret: navngitte selskaper som fikk støtte, per giver (Enova, Innovasjon Norge, Forskningsrådet m.fl.).
- [x] Hva driftspengene går til per kapittel (artskonto), og proveniens (rådata, tabell, beregning) på kildene.
- [x] Hele saldert budsjett 2026, alle kapitler og poster, kontrollert mot totalene.
- [x] Utvikling 2024–2026 per kapittel og post.
- [x] Statsregnskapet (DFØ): brukt i praksis 2025 og hittil i år.
- [x] Lønn og konsulentkjøp per statlig virksomhet (DFØ rådata).
- [x] KOSTRA: tjenester per kommune, og rammetilskudd fordelt på alle kommuner og fylkeskommuner.
- [x] Lederlønn og direktører per virksomhet; helseforetak koblet til RHF.
- [x] Prosjekter med TED-kontrakter, antall tilbud og prosedyre.

## Notater
- Nav sine statistikkfiler (mottakere per ordning) er Excel med varierende oppsett per ordning. Antall mottakere og snittutbetaling for folketrygden krever en egen parser per fil; utsatt.
- data/kjopere/ (fra prosjekt-tråden): største leverandører per statlig innkjøper fra TED. Skal kobles inn i kapittelpanelet og selskapssidene når det er på main.

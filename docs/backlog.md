# Backlog

Felles arbeidsliste for Skatteflyt. Prinsipp fra Morten: **alle områder skal kunne drilles ned til hvem som faktisk får pengene**, med kilde på hvert tall. Øverst er det som gjøres nå.

## Pågår

## Neste
- [ ] Flere stønader på valgbare dimensjoner (mønsteret fra uføretrygd, AAP og alderspensjon): dagpenger (Nav ARBS051 kjønn og alder, ARBS052 fylke og kommune; andelen der er andel av de helt ledige, ikke av befolkningen, så kommunetabellen og fylkeslisten må skille på det), barnetrygd og kontantstøtte (Nav KON001x per kommune). Diagnose for alle aldre hvis Nav publiserer det.
- [ ] Innsikt: kommuner som skiller seg ut når utgiftsbehovet (kostnadsnøkkelen) er tatt med.
- [ ] Innsikt: kostnadsvekst i statlige investeringsprosjekter (styringsramme mot prognose i Prop. 1 S).
- [ ] De største postene som ikke er fulgt til mottaker (vises under «Hvor langt kan pengene følges?»): integreringstilskudd per kommune (kap. 671.60, 17 mrd). IMDi viser utbetalinger per kommune på imdi.no, men har ikke et dokumentert, åpent datasett; spør IMDi om uttrekk.
- [ ] Tilskudd (post 70–89) til navngitte mottakere: Norad (bistandstråden). Kulturrådet, pristilskudd og direkte tilskudd i jordbruket er ferdig. Én kilde om gangen, med kontrollsum mot posten.
- [ ] Bistand (kap. 150–172) ned til organisasjon og land (egen tråd, Norads statistikk).
- [ ] Folketrygden: foreldrepenger og fordeling på alder og kommune (antall og snitt for de store ytelsene er ferdig, fra SSB 07778).
- [ ] Statens kjøp fra leverandører: flere innkjøpere og Doffin under EØS-terskelen.

## Kvalitet og ytelse
- [ ] graph.json (kjernen) er 2,7 MB rå og 360 kB gzip. Forsiden venter ikke lenger på den (topp.json), men dype lenker gjør det (om lag 4,7 s på Moto G4-profil, der nettet er 3,2 s). En lenke til strømmen tegnes nå før resten av siden bygges. Å flytte merknader og artskonti til detaljene sparer bare om lag 33 kB gzip; neste reelle steg er å dele kjernen per område.
- [ ] Mobil: alle tabellene er gjennomgått på 390 px og har ikke sidescroll. Gjenstår: kommunetabellen med mange tjenester er lang; vurder å folde ut underkategoriene.

## Ferdig
- [x] Alderspensjon: snitt per år (Nav PST020) og antall per kommune (PST011), også i kommunepanelet
- [x] Økonomisk sosialhjelp per kommune og fylke mot landet (SSB 14019), i kommune- og fylkespanelet
- [x] Brukertest 2. desember: navn i flyttreet deles på naturlige steder og over tre linjer, skattefeltet sier at det er skatten til staten, sammenligningen uten overlapp på mobil, søk på sosialhjelp, bistand og vei
- [x] Uføretrygd og AAP: «Fylke (aldersjustert)», direkte standardisert mot landets alderssammensetning
- [x] Uføretrygd og AAP: «Kommune (aldersjustert)». AAP direkte (SSB 13061), uføretrygd indirekte med folketallet per kommune og alder
- [x] Mørk modus (følger systemvalget) og tastaturnavigasjon i flyten
- [x] Støttevelgeren: egne valg for «Statsstøtte til næringslivet» (Støtteregisteret) og «Tilskudd til organisasjoner og kultur» (tilskudd.no, Kulturrådet)
- [ ] Innsikt med utgiftsbehov: regjeringen.no (Grønt hefte) svarer 403 til skript, så tallene må lastes ned for hånd eller fås fra KDD
- [x] Lederlønn over år: tidligere år med beløp, navn og hva tallet består av; endring i prosent bare for samme leder, hele år og samme slags tall. Alle som hadde rollen siste år, vises (f.eks. klinikklederne ved OUS)
- [x] Kommunens netto driftsutgifter og frie inntekter (skatt og rammetilskudd) per innbygger 2020–2025 mot landet, under «Hva bruker kommunen din pengene på?»
- [x] Kontroll av regnskap mot bevilgning: «Under budsjett» og «Mer enn bevilget» under Effektivitet og avvik
- [x] Uføretrygd og arbeidsavklaringspenger kan deles opp på kjønn, alder, utdanning, landbakgrunn, innvandringsgrunn, fødeland, fylke, kommune, uføregrad og diagnose (18–29 år), med antall og andel av gruppen, fra SSB og Nav
- [x] Gjennomgang av hele siden på desktop og mobil (1. desember): støttevelger med de største giverne som knapper og resten i en liste, tilskudd.no-givere navngitt etter posten, lederlønn med én rad per virksomhet og rolle (siste år), responsivt lederlønnsplott, mobiltabeller uten sidescroll, hundrelappen uten avkuttet tekst, ryddigere kildetekster
- [x] Kontrakter med oppgitt timepris eller enhetspris (under 100 000 kr) vises som det, ikke som totalverdi
- [x] Kommunenes og fylkeskommunenes leverandører (12 største kommuner, alle fylkeskommuner): i kommune- og fylkespanelet, som eget valg i «Hvem får mest av de offentlige innkjøpene?», og på selskapssidene sammen med statlige kontrakter
- [x] «Hva betyr et kutt eller en økning?» i panelet: glidebryter −30 % til +30 %, virkning per innbygger, for deg, per mottaker (trygd), hva det tilsvarer, og fordelt på mottakerne
- [x] «Hvem får mest av statens innkjøp?»: de 300 største leverandørene på tvers av 50 innkjøpere (felles anskaffelser telt én gang), med ett tilbud, uten konkurranse og konkursstatus
- [x] Data delt i kjerne (graph.json, strømmen) og detaljer (detaljer.json: støtte, innkjøp, jordbruk, KOSTRA, virksomheter), hentet samtidig; strømmen vises uten å vente på detaljene (165 kB gzip mindre før første visning)
- [x] Lederlønn mot størrelse: spredningsplott med ansatte (log) mot samlet godtgjørelse, per sektor, delår markert
- [x] Tilskudd.no: tilskudd til frivillige og ideelle organisasjoner fra 47 poster, ned til organisasjon med org.nr. (momskompensasjon, tros- og livssynssamfunn, partistøtte, rusfeltet m.fl.)
- [x] Persontog (kap. 1352.70) til Vy, SJ, Go-Ahead og SJ AB etter faktisk vederlag (Jernbanedirektoratets årsrapport)
- [x] Byvekstavtalene (kap. 1332.66) til de tolv byområdene (Statens vegvesens årsrapport)
- [x] Lån og avdrag (post 90–99) skilt ut som egen kategori i «Hvor langt kan pengene følges?»
- [x] Fylkeskommunene: netto driftsutgifter per tjenesteområde mot typisk fylkeskommune (KOSTRA 12163)
- [x] Momskompensasjon (kap. 1632.61) fordelt på kommunene og fylkeskommunene etter KOSTRA art 729
- [x] Innsatsstyrt finansiering og momskompensasjon i helse fordelt på RHF-ene (beregnet etter SSB 14022), og videre til helseforetakene
- [x] Innsikt: ti kildebelagte funn med metode, forbehold, CSV og presseinngang (`data/innsikt/`, `docs/innsikt.md`).
- [x] Røyktest i CI (scripts/smoke.sh): siden åpnes i headless Chrome på flere ruter før publisering, så en krasj stopper deployen
- [x] Universiteter og høyskoler: post 260.50 fordelt på institusjonene etter bevilgningsinntekten fra KD (DBH tabell 700)
- [x] «Hvor langt kan pengene følges?»: hele forbruket klassifisert, med de største postene som mangler mottaker. NRK, Bane NOR og långivere til staten lagt til som mottakere.
- [x] Inn = ut-kontroll for hvert ledd i strømmen (550 kontroller), vist på siden; negative poster forklart i kapittelpanelet
- [x] Jordbruket: direkte tilskudd ned til fylke og de største foretakene (Landbruksdirektoratet), med median og konsentrasjon
- [x] Største leverandører per statlig innkjøper (TED) i kapittelpanelet og på selskapssidene
- [x] Hvor mange som får alderspensjon, uføretrygd, AAP, sykepenger, dagpenger, barnetrygd m.fl., og snittet per person (SSB 07778)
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
- Forsvarsmateriell (kap. 1760.45, 34 mrd.): årsrapporten nevner bare at F-35, missiler, ubåter og maritime helikoptre er 42 % av investeringene, og at 7,5 mrd. gikk til 295 norske leverandører. Ingen fordeling per leverandør, så posten står som ikke fulgt.
- Årsrapportene fra statlige virksomheter (kudos.dfo.no, eller virksomhetenes egne sider) har ofte tabeller per mottaker i den postvise omtalen. Jernbanedirektoratet og Statens vegvesen er brukt; flere kan følge samme mønster.
- Integreringstilskudd per kommune (kap. 671.60): IMDi publiserer bare i PDF-rapporter, og SSB har ikke flyktninger per kommune med botid. Utsatt.
- Pristilskudd i jordbruket (kap. 1150.73): Landbruksdirektoratet har data per jordbruksforetak for 2024 på GitHub, men filnavnet er ukjent og GitHub-sidene er sperret herfra. Industriforetak 2025 finnes (raw.githubusercontent.com/.../pristilskudd/industriforetak2025/dataset.csv).
- DBH: dbh-data.dataporten-api.no virker uten nøkkel, dbh.hkdir.no/api krever innlogging. Tabelloversikt: /Tabeller/bulk-csv?rptNr=001.
- Nav sine statistikkfiler (mottakere per ordning) er Excel med varierende oppsett per ordning. Antall mottakere og snittutbetaling for folketrygden krever en egen parser per fil; utsatt.

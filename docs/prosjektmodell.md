# Datamodell for prosjektutgifter (v0.2)

Mål: følge en krone fra bevilgning til prosjekt, kontrakt, selskap og personer, og vise nøytrale signaler om mulig sløsing. Hver kobling skal ha kilde og sikkerhetsgrad. Ingen tall uten kilde.

## Kjeden

```
Bevilgning (stat/kommune/fylke, kap./post, år)
   └─ Finansieringsandel ──► Prosjekt (byggherre = orgnr)
                               ├─ Rammer over tid (P50/P85, prisnivå, vedtaksdato)
                               ├─ Kontrakt (kode, tildelingsdato, verdi, antall tilbud)
                               │     └─ Leverandør (orgnr) ──► Roller (styre, daglig leder, deltakere, revisor)
                               │                               └─ Eiere (aksjonærer / reelle rettighetshavere)
                               ├─ Utbetalinger (regnskap)
                               └─ Signaler (overskridelse, forsinkelse, revisjonsfunn, lav konkurranse …)
```

## Entiteter

| Entitet | Nøkkelfelt | Typisk kilde |
|---|---|---|
| `Bevilgning` | år, budsjett (stat/kommune/fylke), kapittel, post, beløp, prosjekt-id | Prop. 1 S / saldert budsjett, kommunebudsjett |
| `Finansiering` | prosjekt, finansieringskilde, beløp, prisnivå, vedtak | Byvekstavtale, Oslopakke 3, bystyre-/fylkestingssak |
| `Prosjekt` | id, navn, byggherre-orgnr, eiere, status, start, planlagt ferdig | Prosjektets egne sider, KS2 |
| `Ramme` | dato, type (P50/P85/prognose), beløp, **prisnivå**, vedtaksorgan | Budsjettvedtak, orienteringssaker |
| `Kontrakt` | kode, navn, leverandør, beløp, **beløpstype**, dato, antall tilbud, status | TED/Doffin, byggherrens notater, børsmeldinger |
| `Aktør` | orgnr, navn, organisasjonsform, overordnet enhet | Enhetsregisteret |
| `Rolle` | enhet, rolletype, innehaver (person eller orgnr) | Enhetsregisteret `/roller` |
| `Utbetaling` | betaler, mottaker, år, beløp | Regnskap / innsynskrav |
| `Signal` | type, tekst, kilder, sikkerhet | Avledet fra feltene over + revisjonsrapporter |
| `Kilde` | id, tittel, url, type (offentlig primær / leverandør / presse), hentet-dato | |

## Sikkerhetsgrad (på hver kobling)

| Verdi | Betydning |
|---|---|
| `verifisert` | Står i offentlig primærkilde (kunngjøring, vedtak, register, revisjonsrapport) |
| `leverandøroppgitt` | Selskapets egen pressemelding/børsmelding. Ofte anslag, ikke kontraktssum |
| `presse – må verifiseres` | Kun i media. Vises nedtonet til den er bekreftet |
| `ukjent (finnes, ikke hentet)` | Informasjonen er offentlig, men ikke innhentet ennå |
| `ikke offentlig` | Finnes ikke åpent. Kan evt. kreves innsyn |

`beløpstype` er obligatorisk fordi «kontraktsverdi», «anslag» og «byggevolum» ikke er det samme, og fordi rammer i ulike prisnivåer ikke kan sammenlignes uten indeksjustering.

## Signaler om mulig sløsing

Signaler er nøytrale fakta med kontekst, ikke påstander om sløsing. Hvert signal vises med kilde og hva det *ikke* sier.

| Signal | Hvordan | Datagrunnlag |
|---|---|---|
| Rammevekst | Ramme nå mot første vedtatte ramme, justert til samme prisnivå | Rammer-tabellen + SSB byggekostnadsindeks |
| Prognose over styringsramme | Prognose > P50, eller > P85 | Orienteringssaker |
| Forsinkelse | Planlagt mot faktisk/oppdatert ferdigdato | Prosjektstatus |
| Lav konkurranse | Antall tilbud ≤ 2, eller direkte anskaffelse | TED/Doffin-felt «tenders received» |
| Kontraktsvekst | Sluttsum / tildelt sum | Sjelden offentlig, krever innsyn |
| Avlyste/gjentatte konkurranser | Kunngjøringer om avlysning | Doffin/TED |
| Revisjonsfunn | Riksrevisjonen, kommune-/fylkesrevisjon | Revisjonsrapporter |
| Konsulentandel | Byggherrens kjøp av rådgivning / samlet kostnad | Doffin-rammeavtaler + regnskap |

## Filformat

- `data/prosjekter/register.json`: hvilke prosjekter som følges, byggherre, søkeord for TED og en indikativ kobling til budsjettkapittel (`budsjett.kapittel`).
- `data/prosjekter/<id>.json`: ett dokument per prosjekt med `prosjekt` (rammer, finansiering, kontrakter, signaler), `aktorer` (nøkkel = orgnr), `roller` og `kilder`.
- `data/prosjekter/index.json`: oppsummering per prosjekt for appen.

### Felt i kontrakter
`id, navn, leverandor {orgnr | navn, land}, belop_nok, belop_type, dato, antall_tilbud, prosedyre, kunngjoringstype, endring, kilde, sikkerhet, opprinnelse`.
`opprinnelse: "ted"` betyr at innhenteren har laget raden og vil erstatte den ved neste kjøring. Rader uten `opprinnelse` er lagt inn for hånd og røres aldri. En manuell rad med `ted: "<publiseringsnummer>"` får TED-data i `ted_data` i stedet for å bli duplisert.

### Felt i rammer
`dato, type, belop_mrd, prisniva, kilde, merknad`. `hoved: true` markerer rammen som gjelder hele prosjektet nå, og den blir `siste_ramme` i indeksen. `delprosjekt: true` betyr at rammen bare gjelder en delstrekning eller et byggetrinn. Den vises i prosjektet, men blir aldri `siste_ramme`.

### Felt i signaler
`type` er en av `rammevekst, prognose_over_styringsramme, forsinkelse, avlyst_konkurranse, revisjonsfunn, konkurranse, lav_konkurranse, direkte_anskaffelse, kontraktsendring, konsentrasjon, endringer_kontraktsvekst, konsulentbruk`. `opprinnelse: "auto"` betyr beregnet av innhenteren.

### Format for appen (`index.json`)
```json
{"generert": "2026-12-01", "prosjekter": [{
  "id": "fornebubanen", "navn": "Fornebubanen", "kategori": "kollektiv",
  "budsjett": {"departement": "Samferdselsdepartementet", "kapittel": 1332},
  "byggherre": "818379862",
  "siste_ramme": {"dato": "...", "type": "kostnadsramme P85", "belop_mrd": 31.2, "prisniva": "...", "kilde": "..."},
  "kjent_kontraktsverdi_nok": 12328000000, "antall_kontrakter": 14, "antall_kontrakter_med_belop": 8,
  "antall_leverandorer": 11, "signaler": ["forsinkelse", "rammevekst"], "fil": "fornebubanen.json"}]}
```
Appen kan henge prosjektene under budsjettkapitlet (`budsjett.kapittel`) som et nytt nivå, og åpne `fil` ved klikk for kontrakter, selskaper og roller. `kjent_kontraktsverdi_nok` er en nedre grense, ikke prosjektets kostnad, og må vises slik.

## Innhenteren
`innhenter/innhent.py` (kun Python-standardbibliotek) gjør steg 1–5 i kjeden automatisk for alle prosjektene i registeret: TED-søk → kunngjørings-XML (både eForms og eldre format) → leverandør-orgnr, verdi, antall tilbud, prosedyre → roller i Enhetsregisteret (ANS/DA-deltakere ett nivå ned) → signaler. Personer lagres bare med navn, aldri fødselsdato. Tester: `python3 -I innhenter/tests/test_innhent.py`.

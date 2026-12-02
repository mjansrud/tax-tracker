// Henter opplysninger og regnskap fra Brønnøysundregistrene for alle mottakere i mottakerregisteret.
//
//   1. Kommunenummer → org.nr. for kommuner og fylkeskommuner (Enhetsregisteret)
//   2. Org.nr. for navngitte mottakere i budsjettstrømmen som mangler det (eksakt navnetreff i Enhetsregisteret)
//   3. Enhetsopplysninger: navn, organisasjonsform, næringskode, ansatte, kommune, sektor, konkurs/avvikling
//   4. Årsregnskap (Regnskapsregisteret): alle år API-et gir (normalt de tre siste), selskap og konsern
//
// Lagres i data/seed/brreg/ og data/seed/mottaker-orgnr.csv, så byggingen ikke trenger nett.
// Kjør etter `npm run data:build` (trenger public/data/graph.json):  node scripts/fetch-brreg-mottakere.ts [--alle]
// Kilder: https://data.brreg.no/enhetsregisteret/api og https://data.brreg.no/regnskapsregisteret/regnskap (NLOD)
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readCsv, readJson } from './lib.ts';
import { samleStrommer, lesGraf, gyldig } from './mottakere-strommer.ts';

const ER = 'https://data.brreg.no/enhetsregisteret/api/';
const RR = 'https://data.brreg.no/regnskapsregisteret/regnskap/';
const DIR = join(ROOT, 'data/seed/brreg');
mkdirSync(DIR, { recursive: true });
const alle = process.argv.includes('--alle');

async function hent(url: string, tillat404 = false): Promise<any> {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'skatteflyt-datasjekk' } });
      if (r.status === 404 && tillat404) return null;
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`);
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      const t = await r.text();
      return t ? JSON.parse(t) : null;
    } catch (e) {
      if (i === 5) throw e;
      await new Promise((res) => setTimeout(res, 500 * 2 ** i));
    }
  }
}

async function parallelt<T>(liste: T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < liste.length) await f(liste[i++]); }));
}

// 1) Kommuner og fylkeskommuner
const kommuner: Record<string, string> = {};
const enhNavn: Record<string, string> = {};
for (const form of ['KOMM', 'FYLK']) {
  for (let side = 0; ; side++) {
    const d = await hent(`${ER}enheter?organisasjonsform=${form}&size=500&page=${side}`);
    for (const e of d?._embedded?.enheter ?? []) {
      const nr = e.forretningsadresse?.kommunenummer;
      if (!nr) continue;
      // Kommunen selv er enheten med kortest navn i kommunen (etater er egne enheter med lengre navn)
      const kode = form === 'FYLK' ? nr.slice(0, 2) : nr;
      if (form === 'FYLK' && !/FYLKESKOMMUNE|FYLKKAGIELDA/.test(e.navn)) continue;
      const før = kommuner[kode];
      if (!før || e.navn.length < (enhNavn[før] ?? '').length) { kommuner[kode] = e.organisasjonsnummer; enhNavn[e.organisasjonsnummer] = e.navn; }
    }
    if (side + 1 >= (d?.page?.totalPages ?? 0)) break;
  }
}
writeFileSync(join(DIR, 'kommuner.json'), JSON.stringify(Object.fromEntries(Object.entries(kommuner).sort()), null, 1) + '\n');
console.log(`kommuner.json: ${Object.keys(kommuner).length} kommuner og fylkeskommuner`);

// Næringsgrupper (to sifre i SN2007) fra SSBs klassifikasjonsdatabase, brukt som navn på sammenligningsgruppene
{
  const d = await hent('https://data.ssb.no/api/klass/v1/classifications/6/codesAt.json?date=2025-06-01&selectLevel=2');
  writeFileSync(join(DIR, 'naering.json'), JSON.stringify(Object.fromEntries(d.codes.map((c: any) => [c.code, c.name])), null, 1) + '\n');
}

// 2) Org.nr. for mottakere i strømmen uten org.nr. (eksakt navnetreff, ellers står den til manuell kontroll)
const G = lesGraf();
const CSV = 'data/seed/mottaker-orgnr.csv';
const eks = existsSync(join(ROOT, CSV)) ? readCsv(CSV) : [];
const kjent = new Map(eks.map((r) => [r.node, r]));
const norm = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-zæøå0-9]+/g, ' ').replace(/\b(sti|stiftelsen|stiftelse|stiftinga)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (as|asa|sa|ba|da|ans|iks|ks)$/, '');
const kandidater = Object.values<any>(G.noder).filter((n) => n.type === 'mottaker' && !n.orgnr && !n.helse?.orgnr && !n.kommune
  && !/-andre$|-personer$/.test(n.id) && !['drift', 'gruppe', 'jordbruk', 'forskningssektor', 'offentlig', 'kommuner', 'fylkeskommuner', 'stat'].includes(n.orgType));
let nye = 0;
await parallelt(kandidater.filter((n) => !kjent.has(n.id)), 4, async (n) => {
  const navn = n.navn.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const d = await hent(`${ER}enheter?navn=${encodeURIComponent(navn)}&size=20`);
  const treff = (d?._embedded?.enheter ?? []).filter((e: any) => norm(e.navn) === norm(navn) && !e.slettedato);
  const r = { node: n.id, navn: n.navn, orgnr: treff.length === 1 ? treff[0].organisasjonsnummer : '', navn_brreg: treff.length === 1 ? treff[0].navn : '',
    metode: treff.length === 1 ? 'eksakt navn' : treff.length ? `flere treff (${treff.length})` : 'ikke funnet' };
  kjent.set(n.id, r); if (r.orgnr) nye++;
});
const csvRader = [...kjent.values()].sort((a, b) => a.node.localeCompare(b.node));
writeFileSync(join(ROOT, CSV), 'node;navn;orgnr;navn_brreg;metode\n' + csvRader.map((r) => [r.node, r.navn, r.orgnr, r.navn_brreg, r.metode].map((x) => String(x ?? '').replace(/;/g, ',')).join(';')).join('\n') + '\n');
console.log(`mottaker-orgnr.csv: ${csvRader.filter((r) => r.orgnr).length} av ${csvRader.length} med org.nr. (${nye} nye)`);

// 2b) Norske bistandspartnere fra Norad (organisasjoner og næringsliv) har bare navn: org.nr. via eksakt navnetreff
if (existsSync(join(ROOT, 'public/data/bistand.json'))) {
  const B = readJson<any>('public/data/bistand.json');
  const BCSV = 'data/seed/bistand-orgnr.csv';
  const før = new Map((existsSync(join(ROOT, BCSV)) ? readCsv(BCSV) : []).map((r) => [r.partner, r]));
  const aktuelle = B.partnere.filter((p: any) => ['Norske organisasjoner', 'Norsk næringsliv'].includes(p.gruppe) && !før.has(p.navn));
  await parallelt(aktuelle, 4, async (p: any) => {
    let r = { partner: p.navn, gruppe: p.gruppe, orgnr: '', navn_brreg: '', metode: 'ikke funnet' };
    for (const navn of [p.navn.replace(/\s*\([^)]*\)\s*/g, ' ').trim(), p.navn.replace(/\s+Norge$/i, '').trim()]) {
      const d = await hent(`${ER}enheter?navn=${encodeURIComponent(navn)}&size=20`);
      const treff = (d?._embedded?.enheter ?? []).filter((e: any) => norm(e.navn) === norm(navn) && !e.slettedato);
      if (treff.length === 1) { r = { ...r, orgnr: treff[0].organisasjonsnummer, navn_brreg: treff[0].navn, metode: navn === p.navn ? 'eksakt navn' : 'eksakt navn uten «Norge»' }; break; }
      if (treff.length > 1) r.metode = `flere treff (${treff.length})`;
    }
    før.set(p.navn, r);
  });
  const rr = [...før.values()].sort((a, b) => a.partner.localeCompare(b.partner));
  writeFileSync(join(ROOT, BCSV), 'partner;gruppe;orgnr;navn_brreg;metode\n' + rr.map((r) => [r.partner, r.gruppe, r.orgnr, r.navn_brreg, r.metode].map((x) => String(x ?? '').replace(/;/g, ',')).join(';')).join('\n') + '\n');
  console.log(`bistand-orgnr.csv: ${rr.filter((r) => r.orgnr).length} av ${rr.length} norske partnere med org.nr.`);
}

// 3) Enhetsopplysninger
const rå = samleStrommer(G);
for (const l of readJson<any>('data/lederlonn/lederlonn.json').registreringer ?? []) if (gyldig(l.orgnr) && !rå.has(l.orgnr)) rå.set(l.orgnr, { orgnr: l.orgnr, navn: l.organisasjon, strommer: [], prosjekter: [], kilder: new Set() });
const numre = [...rå.keys()].sort();
const EF = join(DIR, 'enheter.json');
const enheter: Record<string, any> = existsSync(EF) && !alle ? readJson('data/seed/brreg/enheter.json') : {};
const mangler = numre.filter((n) => !enheter[n]);
const kort = (e: any, under = false) => ({
  navn: e.navn, form: e.organisasjonsform?.kode, formNavn: e.organisasjonsform?.beskrivelse,
  nace: e.naeringskode1?.kode ?? null, naceNavn: e.naeringskode1?.beskrivelse ?? null,
  sektor: e.institusjonellSektorkode?.kode ?? null, sektorNavn: e.institusjonellSektorkode?.beskrivelse ?? null,
  ansatte: e.harRegistrertAntallAnsatte === false ? 0 : (e.antallAnsatte ?? null), ansatteDato: e.registreringsdatoAntallAnsatteEnhetsregisteret ?? null,
  kommune: (e.forretningsadresse ?? e.beliggenhetsadresse)?.kommune ?? null, kommunenr: (e.forretningsadresse ?? e.beliggenhetsadresse)?.kommunenummer ?? null,
  stiftet: e.stiftelsesdato ?? null, konkurs: !!e.konkurs, avvikling: !!(e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning),
  slettet: e.slettedato ?? null, morselskap: e.overordnetEnhet ?? null, under: under || undefined,
});
for (let i = 0; i < mangler.length; i += 100) {
  const bit = mangler.slice(i, i + 100);
  const d = await hent(`${ER}enheter?organisasjonsnummer=${bit.join(',')}&size=100`);
  for (const e of d?._embedded?.enheter ?? []) enheter[e.organisasjonsnummer] = kort(e);
  const rest = bit.filter((n) => !enheter[n]);
  if (rest.length) {
    const u = await hent(`${ER}underenheter?organisasjonsnummer=${rest.join(',')}&size=100`);
    for (const e of u?._embedded?.underenheter ?? []) enheter[e.organisasjonsnummer] = kort(e, true);
  }
  for (const n of bit) enheter[n] ??= { ukjent: true };
}
writeFileSync(EF, JSON.stringify(Object.fromEntries(Object.entries(enheter).sort()), null, 0) + '\n');
console.log(`enheter.json: ${Object.keys(enheter).length} enheter (${mangler.length} hentet nå)`);

// 4) Regnskap. Kommuner, fylkeskommuner og statlige etater leverer ikke til Regnskapsregisteret (helseforetak og Den norske kirke gjør det).
const UTEN = new Set(['KOMM', 'FYLK', 'STAT', 'ORGL']);
const RF = join(DIR, 'regnskap.json');
const regnskap: Record<string, any> = existsSync(RF) && !alle ? readJson('data/seed/brreg/regnskap.json') : {};
const hentes = numre.filter((n) => !(n in regnskap) && enheter[n] && !enheter[n].ukjent && !enheter[n].under && !UTEN.has(enheter[n].form));
const tall = (x: any) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null);
let ferdig = 0, feil = 0;
await parallelt(hentes, 8, async (orgnr) => {
  let d: any;
  try { d = await hent(RR + orgnr, true); } catch { feil++; return; }
  const år: any[] = [];
  for (const r of Array.isArray(d) ? d : []) {
    const res = r.resultatregnskapResultat ?? {}, dr = res.driftsresultat ?? {}, ek = r.egenkapitalGjeld ?? {};
    år.push({
      aar: Number(String(r.regnskapsperiode?.tilDato ?? '').slice(0, 4)), til: r.regnskapsperiode?.tilDato, type: r.regnskapstype === 'KONSERN' ? 'konsern' : 'selskap',
      valuta: r.valuta, journalnr: r.journalnr, smaa: !!r.regnkapsprinsipper?.smaaForetak, regler: r.regnkapsprinsipper?.regnskapsregler ?? null,
      ikkeRevidert: !!(r.revisjon?.ikkeRevidertAarsregnskap || r.revisjon?.fravalgRevisjon),
      inntekter: tall(dr.driftsinntekter?.sumDriftsinntekter), salg: tall(dr.driftsinntekter?.salgsinntekter),
      kostnader: tall(dr.driftskostnad?.sumDriftskostnad), lonn: tall(dr.driftskostnad?.loennskostnad),
      driftsresultat: tall(dr.driftsresultat), forSkatt: tall(res.ordinaertResultatFoerSkattekostnad), aarsresultat: tall(res.aarsresultat),
      egenkapital: tall(ek.egenkapital?.sumEgenkapital), eiendeler: tall(r.eiendeler?.sumEiendeler),
    });
  }
  år.sort((a, b) => b.aar - a.aar || a.type.localeCompare(b.type));
  regnskap[orgnr] = år.length ? år : null;
  if (++ferdig % 500 === 0) console.log(`  regnskap: ${ferdig} av ${hentes.length}`);
});
writeFileSync(RF, JSON.stringify(Object.fromEntries(Object.entries(regnskap).sort()), null, 0) + '\n');
const med = Object.values(regnskap).filter(Boolean).length;
writeFileSync(join(DIR, 'hentet.json'), JSON.stringify({ hentet: new Date().toISOString().slice(0, 10), enheter: Object.keys(enheter).length, medRegnskap: med }, null, 1) + '\n');
console.log(`regnskap.json: ${med} med regnskap av ${Object.keys(regnskap).length} slått opp (${hentes.length} nå, ${feil} feilet og prøves igjen neste gang)`);

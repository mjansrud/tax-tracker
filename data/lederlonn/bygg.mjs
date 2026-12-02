#!/usr/bin/env node
// Bygger data/lederlonn/lederlonn.json fra de kuraterte filene i samme mappe.
//
//   node data/lederlonn/bygg.mjs              validerer og skriver JSON (ingen nettverk)
//   node data/lederlonn/bygg.mjs --berik      + slår opp orgnr, antall ansatte og driftsinntekter i Brønnøysundregistrene
//   node data/lederlonn/bygg.mjs --verifiser  + laster ned hver kilde og sjekker at beløpene faktisk står der (krever pdftotext for PDF)
//
// Kun Node 18+ og (valgfritt) poppler-utils/pdftotext. Ingen npm-avhengigheter.
// Se docs/lederlonn.md for metode og forbehold.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const DIR = dirname(fileURLToPath(import.meta.url));
const ARGS = new Set(process.argv.slice(2));
const BERIK = ARGS.has('--berik');
const VERIFISER = ARGS.has('--verifiser');
const CACHE = join(DIR, '.cache');
const BRREG = 'https://data.brreg.no';

const BELOP = ['fast_lonn', 'variabel_lonn', 'pensjon', 'andre_ytelser', 'total_oppgitt'];
const SEKTORER = new Set(['statlig_etat', 'statlig_selskap', 'helseforetak', 'kommunalt_selskap', 'fylkeskommunalt_selskap']);
const NIVAER = new Set(['toppleder', 'ledergruppe']);

// ---------- CSV ----------
function parseCsv(text) {
  const rows = [];
  let row = [], felt = '', iAnf = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (iAnf) {
      if (c === '"' && text[i + 1] === '"') { felt += '"'; i++; }
      else if (c === '"') iAnf = false;
      else felt += c;
    } else if (c === '"') iAnf = true;
    else if (c === ',') { row.push(felt); felt = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(felt); felt = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else felt += c;
  }
  if (felt !== '' || row.length) { row.push(felt); rows.push(row); }
  const [hode, ...data] = rows;
  return data.map((r, n) => {
    if (r.length !== hode.length) throw new Error(`CSV-linje ${n + 2}: ${r.length} felt, forventet ${hode.length}`);
    return Object.fromEntries(hode.map((h, i) => [h, r[i].trim()]));
  });
}

const tall = v => (v === '' || v == null ? null : Number(v));

// ---------- Validering ----------
function valider(reg, kilder) {
  const feil = [], advarsler = [];
  const ider = new Set();
  for (const r of reg) {
    const hvor = `rad ${r.id}`;
    if (ider.has(r.id)) feil.push(`${hvor}: duplisert id`);
    ider.add(r.id);
    if (!SEKTORER.has(r.sektor)) feil.push(`${hvor}: ukjent sektor «${r.sektor}»`);
    if (!NIVAER.has(r.rolle_niva)) feil.push(`${hvor}: ukjent rolle_niva «${r.rolle_niva}»`);
    if (!kilder.has(r.kilde_id)) feil.push(`${hvor}: ukjent kilde_id «${r.kilde_id}»`);
    if (!/^\d{4}$/.test(r.aar)) feil.push(`${hvor}: ugyldig år`);
    if (!['ja', 'nei'].includes(r.helaar)) feil.push(`${hvor}: helaar må være ja/nei`);
    if (r.orgnr && !/^\d{9}$/.test(r.orgnr)) feil.push(`${hvor}: ugyldig orgnr`);
    for (const f of BELOP) {
      if (r[f] !== '' && !Number.isFinite(Number(r[f]))) feil.push(`${hvor}: ${f} er ikke et tall`);
    }
    const komp = ['fast_lonn', 'variabel_lonn', 'pensjon', 'andre_ytelser'].map(f => tall(r[f]));
    const tot = tall(r.total_oppgitt);
    if (tot != null && komp.every(v => v != null)) {
      const sum = komp.reduce((a, b) => a + b, 0);
      // Kilder oppgitt i 1000 kr kan avvike med avrunding (inntil 2 000 kr).
      if (Math.abs(sum - tot) > 2000) advarsler.push(`${hvor}: komponentsum ${sum} ≠ oppgitt total ${tot}`);
    }
  }
  return { feil, advarsler };
}

// ---------- Brønnøysund ----------
async function hentJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'skatteflyt-datasett/0.1' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}
const vent = ms => new Promise(r => setTimeout(r, ms));
const normNavn = s => s.toUpperCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

async function finnOrgnr(navn) {
  const data = await hentJson(`${BRREG}/enhetsregisteret/api/enheter?navn=${encodeURIComponent(navn)}&size=20`);
  const treff = data?._embedded?.enheter ?? [];
  const eksakt = treff.filter(e => normNavn(e.navn) === normNavn(navn));
  return eksakt.length === 1 ? eksakt[0].organisasjonsnummer : null;
}

async function berikOrg(orgnr) {
  const enhet = await hentJson(`${BRREG}/enhetsregisteret/api/enheter/${orgnr}`);
  let regnskap = null;
  try {
    const r = await hentJson(`${BRREG}/regnskapsregisteret/regnskap/${orgnr}`);
    const siste = Array.isArray(r) ? [...r].sort((a, b) => (b.regnskapsperiode?.tilDato ?? '').localeCompare(a.regnskapsperiode?.tilDato ?? ''))[0] : null;
    if (siste) {
      regnskap = {
        periode_til: siste.regnskapsperiode?.tilDato ?? null,
        driftsinntekter: siste.resultatregnskapResultat?.driftsresultat?.driftsinntekter?.sumDriftsinntekter ?? null,
        driftskostnader: siste.resultatregnskapResultat?.driftsresultat?.driftskostnad?.sumDriftskostnad ?? null,
        valuta: siste.valuta ?? 'NOK',
        kilde: `${BRREG}/regnskapsregisteret/regnskap/${orgnr}`,
      };
    }
  } catch (e) { console.warn(`  regnskap ${orgnr}: ${e.message}`); }
  return {
    orgnr,
    navn_brreg: enhet?.navn ?? null,
    organisasjonsform: enhet?.organisasjonsform?.kode ?? null,
    antall_ansatte: enhet?.antallAnsatte ?? null,
    ansatte_registrert: enhet?.registreringsdatoAntallAnsatteNAVAaregisteret ?? enhet?.registreringsdatoAntallAnsatteEnhetsregisteret ?? null,
    ansatte_kilde: `${BRREG}/enhetsregisteret/api/enheter/${orgnr}`,
    regnskap,
  };
}

// ---------- Kildeverifisering ----------
function belopVarianter(kr, enhet) {
  const v = new Set();
  const grupper = (n, sep) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const n = enhet === '1000 kr' ? Math.round(kr / 1000) : kr;
  for (const sep of [' ', ' ', '.', ',', '']) v.add(grupper(n, sep));
  return [...v].filter(s => s.length >= 3);
}

async function kildetekst(kilde) {
  await mkdir(CACHE, { recursive: true });
  const fil = join(CACHE, `${kilde.id}.txt`);
  if (existsSync(fil)) return readFile(fil, 'utf8');
  const res = await fetch(kilde.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; skatteflyt-datasett/0.1; +https://github.com/mjansrud/tax-tracker)', Accept: 'application/pdf,text/html;q=0.9,*/*;q=0.8' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  let tekst;
  if (buf.subarray(0, 4).toString() === '%PDF') {
    const pdf = join(tmpdir(), `lederlonn-${kilde.id}.pdf`);
    await writeFile(pdf, buf);
    tekst = execFileSync('pdftotext', ['-layout', pdf, '-'], { maxBuffer: 64e6 }).toString('utf8');
  } else {
    tekst = buf.toString('utf8').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  }
  await writeFile(fil, tekst);
  return tekst;
}

// ---------- Hovedløp ----------
const kilderListe = JSON.parse(await readFile(join(DIR, 'kilder.json'), 'utf8'));
const kilder = new Map(kilderListe.map(k => [k.id, k]));
const reg = parseCsv(await readFile(join(DIR, 'registreringer.csv'), 'utf8'));
const agg = parseCsv(await readFile(join(DIR, 'aggregater.csv'), 'utf8'));

const { feil, advarsler } = valider(reg, kilder);
advarsler.forEach(a => console.warn('ADVARSEL', a));
if (feil.length) { feil.forEach(f => console.error('FEIL', f)); process.exit(1); }

// Organisasjoner (orgnr + størrelse)
const orgFil = join(DIR, 'organisasjoner.json');
const orgCache = existsSync(orgFil) ? JSON.parse(await readFile(orgFil, 'utf8')) : {};
const orgnrForNavn = new Map(Object.values(orgCache).map(o => [o.organisasjon, o.orgnr]));
for (const r of reg) if (!r.orgnr && orgnrForNavn.get(r.organisasjon)) r.orgnr = orgnrForNavn.get(r.organisasjon);

if (BERIK) {
  const navn = [...new Set(reg.map(r => r.organisasjon))];
  for (const n of navn) {
    let orgnr = reg.find(r => r.organisasjon === n && r.orgnr)?.orgnr;
    if (!orgnr) {
      orgnr = await finnOrgnr(n); await vent(250);
      if (!orgnr) { console.warn(`  fant ikke entydig orgnr for «${n}» – legg inn manuelt i registreringer.csv`); continue; }
      console.log(`  ${n}: orgnr ${orgnr} (navnetreff, kontroller)`);
    }
    orgCache[orgnr] = { organisasjon: n, ...(await berikOrg(orgnr)), hentet: new Date().toISOString().slice(0, 10) };
    await vent(250);
    for (const r of reg) if (r.organisasjon === n) r.orgnr = orgnr;
  }
  await writeFile(orgFil, JSON.stringify(orgCache, null, 1) + '\n');
}

// Kildeverifisering
// Resultatet av siste --verifiser lagres i verifisering.json, så vanlige bygg (og npm test) beholder det.
const verFil = join(DIR, 'verifisering.json');
const verifisering = existsSync(verFil) ? JSON.parse(await readFile(verFil, 'utf8')) : {};

// Finner beløpene nær organisasjonens eller personens navn i kildeteksten, så et tilfeldig likt tall
// et annet sted i et stort dokument ikke gir falskt treff.
function ankre(r) {
  const a = [];
  if (r.navn) a.push(r.navn.split(' ').at(-1));
  const ord = r.organisasjon.replace(/\b(AS|SF|HF|RHF|KF|IKS)\b/g, '').split(/[\s–-]+/).filter(w => w.length > 3);
  if (ord.length) a.push(ord[0]);
  return a.map(x => x.toLowerCase());
}
function sjekkRad(tekst, r, enheter) {
  // Beløp som blir kortere enn tre sifre i kildens enhet (f.eks. 4 i 1000 kr) er for tvetydige til å søke etter og hoppes over.
  const felter = BELOP.filter(f => tall(r[f]) && enheter.some(e => belopVarianter(tall(r[f]), e).length));
  const finnes = (vindu, f) => enheter.some(e => belopVarianter(tall(r[f]), e).some(s => vindu.includes(s)));
  const lav = tekst.toLowerCase();
  let ankerFunnet = false;
  for (const a of ankre(r)) {
    for (let i = lav.indexOf(a); i !== -1; i = lav.indexOf(a, i + 1)) {
      ankerFunnet = true;
      const vindu = tekst.slice(Math.max(0, i - 200), i + 1500);
      if (felter.every(f => finnes(vindu, f))) return { status: 'funnet_i_kilde' };
    }
  }
  const mangler = felter.filter(f => !finnes(tekst, f));
  if (!mangler.length) return { status: ankerFunnet ? 'funnet_men_spredt' : 'funnet_uten_navn' };
  return { status: 'avvik', mangler };
}

const fingeravtrykk = r => BELOP.map(f => r[f] ?? '').join('|');

if (VERIFISER) {
  for (const k of kilderListe) {
    const rader = reg.filter(r => r.kilde_id === k.id);
    if (!rader.length) continue;
    try {
      const tekst = (await kildetekst(k)).replace(/\s+/g, ' ');
      for (const r of rader) verifisering[r.id] = { ...sjekkRad(tekst, r, [k.enhet]), kjort: new Date().toISOString().slice(0, 10), belop: fingeravtrykk(r) };
      console.log(`  ${k.id}: ${rader.filter(r => verifisering[r.id].status === 'funnet_i_kilde').length}/${rader.length} rader funnet`);
    } catch (e) {
      console.warn(`  ${k.id}: kunne ikke lese (${e.message})`);
      const idag = new Date().toISOString().slice(0, 10);
      for (const r of rader) {
        const forrige = verifisering[r.id];
        // Et midlertidig nettverksavslag skal ikke slette et tidligere treff, så lenge beløpene i raden er de samme som da de ble funnet.
        if (forrige && forrige.status !== 'ikke_lest' && forrige.belop === fingeravtrykk(r)) {
          verifisering[r.id] = { ...forrige, siste_forsok: { dato: idag, feil: e.message } };
        } else {
          verifisering[r.id] = { status: 'ikke_lest', feil: e.message, kjort: idag, belop: fingeravtrykk(r) };
        }
      }
    }
    // Sekundærkilder: prøv å bekrefte tallene i den offisielle kilden de siterer.
    if (k.primaerkilde_url) {
      try {
        const tekst = (await kildetekst({ id: `${k.id}--primaer`, url: k.primaerkilde_url })).replace(/\s+/g, ' ');
        let n = 0;
        for (const r of rader) {
          const res = sjekkRad(tekst, r, ['1000 kr', 'kr']);
          verifisering[r.id] = { ...verifisering[r.id], primaerkilde: res.status, ...(res.mangler ? { primaerkilde_mangler: res.mangler } : {}) };
          if (res.status === 'funnet_i_kilde') n++;
        }
        console.log(`  ${k.id} → primærkilde: ${n}/${rader.length} rader bekreftet`);
      } catch (e) {
        console.warn(`  ${k.id} → primærkilde: kunne ikke lese (${e.message})`);
      }
    }
  }
}

if (VERIFISER) {
  const dato = new Date().toISOString().slice(0, 10);
  for (const id of Object.keys(verifisering)) if (!reg.some(r => r.id === id)) delete verifisering[id];
  for (const r of reg) if (verifisering[r.id]) verifisering[r.id].kjort ??= dato;
  await writeFile(verFil, JSON.stringify(verifisering, null, 1) + '\n');
}

// Bygg utdata
const registreringer = reg.map(r => {
  const komp = { fast_lonn: tall(r.fast_lonn), variabel_lonn: tall(r.variabel_lonn), pensjon: tall(r.pensjon), andre_ytelser: tall(r.andre_ytelser) };
  const oppgitt = tall(r.total_oppgitt);
  const alleKomp = Object.values(komp).every(v => v != null);
  const total = oppgitt ?? (alleKomp ? Object.values(komp).reduce((a, b) => a + b, 0) : null);
  const org = r.orgnr ? orgCache[r.orgnr] : null;
  return {
    id: r.id,
    sektor: r.sektor,
    organisasjon: r.organisasjon,
    orgnr: r.orgnr || null,
    eier: r.eier || null,
    rolle: r.rolle,
    rolle_niva: r.rolle_niva,
    navn: r.navn || null,
    aar: Number(r.aar),
    periode_merknad: r.periode_merknad || null,
    helaar: r.helaar === 'ja',
    belop_kr: { ...komp, total_godtgjorelse: total, total_type: oppgitt != null ? 'oppgitt' : total != null ? 'beregnet' : null, fast_pluss_variabel: komp.fast_lonn != null ? komp.fast_lonn + (komp.variabel_lonn ?? 0) : null },
    org_storrelse: org ? { antall_ansatte: org.antall_ansatte, gjelder: 'juridisk enhet i Enhetsregisteret (for konsern: morselskapet, ikke hele konsernet)', driftsinntekter: org.regnskap?.driftsinntekter ?? null, regnskapsaar: org.regnskap?.periode_til?.slice(0, 4) ?? null } : null,
    kilde_id: r.kilde_id,
    // Bekreftet i primærkilden → pek dit, og behold sekundærkilden som referanse.
    ...(verifisering[r.id]?.primaerkilde === 'funnet_i_kilde'
      ? { kilde_url: kilders(r.kilde_id).primaerkilde_url, kildetype: 'primær (bekreftet maskinelt)', sekundaerkilde_url: kilders(r.kilde_id).url }
      : { kilde_url: kilders(r.kilde_id).url, kildetype: kilders(r.kilde_id).type }),
    kontroll: r.kontroll,
    verifisering: verifisering[r.id] ? (({ belop, ...v }) => v)(verifisering[r.id]) : null,
    merknad: r.merknad || null,
  };
});
function kilders(id) { return kilder.get(id); }

const ut = {
  skjema: 'skatteflyt/lederlonn v0.1 (se docs/lederlonn.md)',
  generert: new Date().toISOString().slice(0, 10),
  valuta: 'NOK (hele kroner; kilder i 1000 kr er multiplisert opp)',
  antall: { registreringer: registreringer.length, organisasjoner: new Set(registreringer.map(r => r.organisasjon)).size },
  kilder: kilderListe,
  registreringer,
  aggregater: agg.map(a => {
    const n = tall(a.ansatte_med_direktor_i_tittel), lonn = tall(a.regnskapsfort_bruttolonn);
    return {
      ...a,
      ansatte_med_direktor_i_tittel: n,
      regnskapsfort_bruttolonn: lonn,
      betalt_til_spk: tall(a.betalt_til_spk),
      totalt_ansatte: tall(a.totalt_ansatte),
      totale_lonnskostnader: tall(a.totale_lonnskostnader),
      snitt_per_direktor: n && lonn ? Math.round(lonn / n) : null,
      direktorandel_av_lonnskostnader: lonn && tall(a.totale_lonnskostnader) ? Math.round((lonn / tall(a.totale_lonnskostnader)) * 10000) / 10000 : null,
      kilde_url: kilder.get(a.kilde_id)?.url ?? null,
      merknad: a.merknad || null,
    };
  }),
};
await writeFile(join(DIR, 'lederlonn.json'), JSON.stringify(ut, null, 1) + '\n');
console.log(`Skrev lederlonn.json: ${ut.antall.registreringer} registreringer, ${ut.antall.organisasjoner} organisasjoner, ${advarsler.length} advarsler.`);

// Sammendrag i GitHub Actions
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import('node:fs/promises');
  const telling = {};
  for (const r of registreringer) {
    const s = r.verifisering ? `${r.verifisering.status}${r.verifisering.primaerkilde ? ` / primærkilde: ${r.verifisering.primaerkilde}` : ''}` : 'ikke verifisert';
    telling[s] = (telling[s] ?? 0) + 1;
  }
  const avvik = registreringer.filter(r => r.verifisering && /avvik|ikke_lest/.test(r.verifisering.status) && r.verifisering.primaerkilde !== 'funnet_i_kilde');
  let md = `## Lederlønn: ${registreringer.length} rader\n\n| Status | Rader |\n|---|---|\n`;
  md += Object.entries(telling).map(([s, n]) => `| ${s} | ${n} |`).join('\n') + '\n';
  if (avvik.length) md += `\n### Må sjekkes manuelt\n` + avvik.map(r => `- \`${r.id}\` (${r.organisasjon} ${r.aar}): ${JSON.stringify(r.verifisering)}`).join('\n') + '\n';
  md += `\nOrganisasjoner med størrelse fra Brreg: ${Object.keys(orgCache).length}\n`;
  await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
}

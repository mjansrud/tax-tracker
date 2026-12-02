// CO2-kompensasjon per anlegg og støtteår (Miljødirektoratet, regnearket «Tidligere mottakere av CO2-kompensasjon»).
// Støtteåret betales ut året etter, så støtteår 2025 er pengene på kap. 1420 post 74 i 2026.
// Lagres i data/seed/co2-kompensasjon.json.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib.ts';
import { readXlsx } from './xlsx.ts';

const SIDE = 'https://www.miljodirektoratet.no/ansvarsomrader/klima/co2-kompensasjon/';
const side = await (await fetch(SIDE)).text();
const lenke = /Tidligere mottakere av CO2-kompensasjon[^"]*","href":"([^"]+)"/.exec(side)?.[1];
if (!lenke) throw new Error('Fant ikke lenken til regnearket med tidligere mottakere');
const DATA = new URL(lenke, SIDE).href;
const r = await fetch(DATA);
if (!r.ok) throw new Error(`CO2-kompensasjon: HTTP ${r.status}`);
const fil = join(mkdtempSync(join(tmpdir(), 'co2-')), 'mottakere.xlsx');
writeFileSync(fil, Buffer.from(await r.arrayBuffer()));
const rader = readXlsx(fil);
const h = rader.findIndex((x) => x.includes('Org. nr'));
if (h < 0) throw new Error('Fant ikke overskriftsraden');
const hode = rader[h].map((x) => String(x ?? ''));
const iOrg = hode.indexOf('Org. nr'), iNavn = hode.indexOf('Anleggsnavn'), iNace = hode.indexOf('NACE-kode');
const aarKol = hode.map((x, i) => [Number(/støtteår (\d{4})/.exec(x)?.[1]), i] as const).filter(([a]) => a > 2000);
const anlegg = rader.slice(h + 1).filter((x) => /^\d{9}$/.test(String(x[iOrg] ?? '').trim())).map((x) => ({
  orgnr: String(x[iOrg]).trim(), navn: String(x[iNavn] ?? '').trim(), nace: x[iNace] == null ? null : String(x[iNace]),
  aar: Object.fromEntries(aarKol.map(([a, i]) => [a, Math.round(Number(x[i]) || 0)]).filter(([, v]) => (v as number) > 0)),
}));
if (anlegg.length < 50) throw new Error(`Bare ${anlegg.length} anlegg`);
// Anleggene står ofte med org.nr. til underenheten (bedriften). Pengene går til foretaket som eier den.
const BRREG = 'https://data.brreg.no/enhetsregisteret/api';
const json = async (u: string) => { const x = await fetch(u); return x.ok ? x.json() : null; };
for (const a of anlegg as any[]) {
  const u = await json(`${BRREG}/underenheter/${a.orgnr}`);
  const eier = u?.overordnetEnhet ?? null;
  const e = await json(`${BRREG}/enheter/${eier ?? a.orgnr}`);
  a.foretak = e ? { orgnr: e.organisasjonsnummer, navn: e.navn } : { orgnr: a.orgnr, navn: a.navn };
}

const sum = Object.fromEntries(aarKol.map(([a]) => [a, anlegg.reduce((s, x) => s + ((x.aar as any)[a] ?? 0), 0)]));
writeFileSync(join(ROOT, 'data/seed/co2-kompensasjon.json'), JSON.stringify({
  hentet: new Date().toISOString().slice(0, 10), sum,
  kilde: { tittel: 'Miljødirektoratet: Tidligere mottakere av CO2-kompensasjon (kompensasjon per anlegg og støtteår)', url: SIDE, data: DATA },
  merknad: 'Kompensasjon per anlegg for hvert støtteår. Støtteåret betales ut året etter. foretak er den juridiske enheten i Enhetsregisteret som eier anlegget.',
  anlegg,
}, null, 1) + '\n');
console.log(`co2-kompensasjon.json: ${anlegg.length} anlegg, siste støtteår ${aarKol.at(-1)?.[0]}: ${(sum[aarKol.at(-1)![0]] / 1e6).toFixed(0)} mill. kr`);

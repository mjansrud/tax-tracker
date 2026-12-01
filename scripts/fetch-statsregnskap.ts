// Henter statsregnskapet fra DFØ: hva som faktisk ble brukt per kapittel og post.
// DFØ publiserer månedlige rapporter i Excel (NLOD-lisens). Vi henter
//  - desember-rapporten for fjoråret (hele året, bekreftet av departementene)
//  - siste månedsrapport for inneværende år (foreløpige tall hittil i år)
// og lagrer dem som CSV i data/seed/regnskap/. Bygget kontrollerer at postene summerer til totalen.
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from './lib.ts';
import { readXlsx } from './xlsx.ts';

const BASE = 'https://www.dfo.no';
const LISTE = (y: number) => `${BASE}/fagomrader/statlig-regnskap/rapportering-til-statsregnskapet/manedlige-rapporter-fra-statsregnskapet/manedlige-rapporter-${y}`;
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const UA = { 'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)' };
const text = async (u: string) => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.text(); };

async function hent(aar: number, kunDesember: boolean) {
  const liste = await text(LISTE(aar));
  const sider = [...liste.matchAll(/href="(\/nyhetsarkiv\/manedlig-regnskap-([a-z]+)-(\d{4}))"/g)]
    .map((m) => ({ url: BASE + m[1], mnd: MND.indexOf(m[2]) + 1 })).filter((s) => s.mnd > 0 && (!kunDesember || s.mnd === 12))
    .sort((a, b) => b.mnd - a.mnd);
  if (!sider.length) throw new Error(`Fant ingen månedsrapport for ${aar}`);
  const side = sider[0];
  const html = await text(side.url);
  const fil = /href="([^"]*utgifter[^"]*uformatert\.xlsx)"/i.exec(html)?.[1];
  if (!fil) throw new Error(`Fant ikke uformatert utgiftsfil på ${side.url}`);
  const url = fil.startsWith('http') ? fil : BASE + fil;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const tmp = join(mkdtempSync(join(tmpdir(), 'dfo-')), 'utg.xlsx');
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  const rows = readXlsx(tmp);
  const head = rows.findIndex((r) => r[0] === 'Departement');
  if (head < 0) throw new Error('Fant ikke overskriftsraden');
  const h = rows[head].map((x) => String(x ?? '').trim());
  const ix = (name: string) => { const i = h.indexOf(name); if (i < 0) throw new Error(`Mangler kolonnen «${name}»`); return i; };
  const cK = ix('Kapittel'), cKT = h.indexOf('Tekst', cK), cP = ix('Post'), cPT = h.indexOf('Tekst', cP);
  const [cO, cB, cS, cR] = ['Overført fra i fjor', 'Bevilgning', 'Samlet bevilgning', 'Regnskap HIÅ'].map(ix);
  const out = ['kapittel;post;kapittelnavn;postnavn;overfort_1000;bevilgning_1000;samlet_1000;regnskap_1000'];
  let sum = 0, total: number | null = null;
  for (const r of rows.slice(head + 1)) {
    const k = String(r[cK] ?? ''), p = String(r[cP] ?? '');
    if (/^\d{4}$/.test(k) && /^\d{2}$/.test(p)) {
      const n = (i: number) => Math.round(Number(r[i] ?? 0));
      out.push([Number(k), Number(p), String(r[cKT]).replace(/:$/, '').trim(), String(r[cPT]).trim(), n(cO), n(cB), n(cS), n(cR)].join(';'));
      sum += Number(r[cR] ?? 0);
    } else if (r[cK] == null && typeof r[cR] === 'number') total = r[cR] as number;
  }
  if (total !== null && Math.abs(total - sum) > 5) throw new Error(`Postene summerer til ${sum}, men totalen er ${total}`);
  mkdirSync(join(ROOT, 'data/seed/regnskap'), { recursive: true });
  writeFileSync(join(ROOT, `data/seed/regnskap/utgifter-${aar}.csv`), out.join('\n') + '\n');
  console.log(`statsregnskap ${aar}: ${out.length - 1} poster, ${MND[side.mnd - 1]}, regnskap ${Math.round(sum / 1e6)} mrd`);
  return { aar, mnd: side.mnd, side: side.url, fil: url, hentet: new Date().toISOString().slice(0, 10), poster: out.length - 1 };
}

// Rådata etter artskonto: lønn og kjøp av konsulenter per virksomhet (bare hele år)
const KONS: Record<string, string> = { '670': 'okonomi_juss', '671': 'ikt', '672': 'organisasjon_kommunikasjon', '673': 'andre' };
async function raadata(aar: number) {
  const liste = await text(LISTE(aar));
  const des = /href="(\/nyhetsarkiv\/manedlig-regnskap-desember-\d{4})"/.exec(liste)?.[1];
  if (!des) throw new Error(`Ingen desember-rapport for ${aar}`);
  const fil = /href="([^"]*r(?:aa|a|%C3%A5)data[^"]*\.xlsx)"/i.exec(await text(BASE + des))?.[1];
  if (!fil) throw new Error(`Fant ikke rådatafil for ${aar}`);
  const url = fil.startsWith('http') ? fil : BASE + fil;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const tmp = join(mkdtempSync(join(tmpdir(), 'dfo-')), 'raa.xlsx');
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  const rows = readXlsx(tmp);
  const head = rows.findIndex((r) => r.includes('Artskonto') && r.includes('Orgnr'));
  if (head < 0) throw new Error('Fant ikke overskriftsraden i rådata');
  const h = rows[head].map((x) => String(x ?? '').trim());
  const c = (n: string) => { const i = h.indexOf(n); if (i < 0) throw new Error(`Mangler kolonnen «${n}»`); return i; };
  const [cKap, cPost, cArt, cOrg, cNavn, cBel] = ['Kap', 'Post', 'Artskonto', 'Orgnr', 'Orgnavn', 'Regnskap HIÅ'].map(c);
  const v = new Map<string, any>();
  // Hva driftspengene går til, per kapittel (post 01–29), gruppert etter artskonto
  const gruppe = (art: string) => {
    const a2 = art.slice(0, 2), n = Number(art);
    if (n >= 670 && n <= 673) return 'konsulenter';
    if (/^5\d$/.test(a2)) return 'lonn';
    if ((n >= 674 && n <= 679) || a2 === '43' || a2 === '45') return 'tjenester';
    if (a2 === '63' || a2 === '66') return 'lokaler';
    if (['40', '14', '64', '65', '68', '69', '10', '11', '12'].includes(a2)) return 'utstyr';
    if (a2 === '70' || a2 === '71') return 'reiser';
    if (/^[3]/.test(a2) || /^2/.test(a2) || ['13', '15', '17', '19', '80', '82', '84', '88'].includes(a2)) return null;
    return 'annet';
  };
  const arter = new Map<string, number>();
  for (const r of rows.slice(head + 1)) {
    const post0 = Number(r[cPost]);
    if (post0 < 30) { const g = gruppe(String(r[cArt] ?? '')); if (g) { const key = `${Number(r[cKap])};${g}`; arter.set(key, (arter.get(key) ?? 0) + Number(r[cBel] ?? 0)); } }
  }
  writeFileSync(join(ROOT, `data/seed/regnskap/arter-${aar}.csv`), ['kapittel;gruppe;belop', ...[...arter].filter(([, b]) => Math.abs(b) >= 1000).map(([k, b]) => `${k};${Math.round(b)}`)].join('\n') + '\n');
  for (const r of rows.slice(head + 1)) {
    const org = String(r[cOrg] ?? ''); if (!org) continue;
    const art = String(r[cArt] ?? ''), b = Number(r[cBel] ?? 0), kap = Number(r[cKap]), post = Number(r[cPost]);
    const x = v.get(org) ?? { navn: String(r[cNavn] ?? '').trim(), kap: new Map<number, number>(), lonn: 0, okonomi_juss: 0, ikt: 0, organisasjon_kommunikasjon: 0, andre: 0, vikarer: 0, drift: 0 };
    v.set(org, x);
    if (post < 30) { x.drift += b; x.kap.set(kap, (x.kap.get(kap) ?? 0) + b); }
    if (/^5[01]\d$/.test(art)) x.lonn += b;
    if (KONS[art]) x[KONS[art]] += b;
    if (art === '674') x.vikarer += b;
  }
  const out = ['orgnr;navn;hovedkapittel;drift;lonn;konsulent_okonomi_juss;konsulent_ikt;konsulent_organisasjon_kommunikasjon;konsulent_andre;vikarer'];
  for (const [org, x] of v) {
    const hk = [...x.kap.entries()].sort((a: any, b: any) => b[1] - a[1])[0]?.[0] ?? '';
    out.push([org, x.navn.replace(/;/g, ','), hk, ...['drift', 'lonn', 'okonomi_juss', 'ikt', 'organisasjon_kommunikasjon', 'andre', 'vikarer'].map((k) => Math.round(x[k]))].join(';'));
  }
  mkdirSync(join(ROOT, 'data/seed/regnskap'), { recursive: true });
  writeFileSync(join(ROOT, `data/seed/regnskap/virksomheter-${aar}.csv`), out.join('\n') + '\n');
  console.log(`rådata ${aar}: ${v.size} virksomheter`);
  return { aar, side: BASE + des, fil: url, hentet: new Date().toISOString().slice(0, 10), virksomheter: v.size };
}

const naa = new Date().getFullYear();
const meta: any[] = [];
for (const [aar, des] of [[naa - 1, true], [naa, false]] as const) {
  try { meta.push(await hent(aar, des)); } catch (e) { console.warn(`statsregnskap ${aar}: ${e}`); }
}
if (!meta.length) process.exit(1);
writeFileSync(join(ROOT, 'data/seed/regnskap/meta.json'), JSON.stringify(meta, null, 2) + '\n');
const raaMeta: any[] = [];
for (const aar of [naa - 2, naa - 1]) {
  try { raaMeta.push(await raadata(aar)); } catch (e) { console.warn(`rådata ${aar}: ${e}`); }
}
if (raaMeta.length) writeFileSync(join(ROOT, 'data/seed/regnskap/raadata-meta.json'), JSON.stringify(raaMeta, null, 2) + '\n');

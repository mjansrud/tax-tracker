// Henter regnskapstall per helseforetak fra SSB (tabell 14022): driftskostnader etter type og
// tjenesteområde, inntekter og årsresultat. Brukes til å vise hvor RHF-enes basisbevilgning ender opp.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const URL = 'https://data.ssb.no/api/v0/no/table/14022';
const meta: any = await (await fetch(URL)).json();
const tid: string[] = meta.variables.find((v: any) => v.code === 'Tid').values;
const aar = tid[tid.length - 1], forrige = tid[tid.length - 2];
const TYPER = ['I00', 'K00', 'K01', 'K02', 'K03', 'K05', 'K06', 'K07', 'K08', 'K09', 'K99', 'R01'];
const TJ = ['SOM', 'VOP', 'BUP', 'TSB', 'AMB', 'PTR', 'LAB', 'ADM', 'PBF'];

async function q(tj: string[], typer: string[], years: string[]) {
  const body = { query: [
    { code: 'HelseReg', selection: { filter: 'all', values: ['*'] } },
    { code: 'HelseTjenomr', selection: { filter: 'item', values: tj } },
    { code: 'InntektKostnad', selection: { filter: 'item', values: typer } },
    { code: 'ContentsCode', selection: { filter: 'item', values: ['LopendePriser'] } },
    { code: 'Tid', selection: { filter: 'item', values: years } }], response: { format: 'json-stat2' } };
  const res = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`SSB 14022: HTTP ${res.status}`);
  const d: any = await res.json();
  const keys: string[][] = d.id.map((i: string) => { const c = d.dimension[i].category; return Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]); });
  const ix = (code: string) => d.id.indexOf(code);
  const out: { org: string; tj: string; type: string; aar: string; v: number }[] = [];
  let i = 0;
  const walk = (l: number, acc: string[]) => {
    if (l === keys.length) { const v = d.value[i++]; if (v !== null) out.push({ org: acc[ix('HelseReg')], tj: acc[ix('HelseTjenomr')], type: acc[ix('InntektKostnad')], aar: acc[ix('Tid')], v }); return; }
    for (const k of keys[l]) walk(l + 1, [...acc, k]);
  };
  walk(0, []);
  return { out, navn: d.dimension.HelseReg.category.label as Record<string, string>, oppdatert: d.updated as string };
}

const tot = await q(['TOT'], TYPER, [forrige, aar]);
const tj = await q(TJ, ['K00'], [aar]);
const foretak: Record<string, any> = {};
for (const r of tot.out) {
  if (!/^\d{9}$/.test(r.org)) continue;
  const f = (foretak[r.org] ??= { navn: tot.navn[r.org].replace(/\s*\(\d{4}-\d{0,4}\)\s*$/, '').replace(/\s+/g, ' '), aar: {}, tjenester: {} });
  (f.aar[r.aar] ??= {})[r.type] = Math.round(r.v * 1e6);
}
for (const r of tj.out) if (foretak[r.org] && r.v) foretak[r.org].tjenester[r.tj] = Math.round(r.v * 1e6);
const n = Object.values(foretak).filter((f: any) => f.aar[aar]?.K00).length;
if (n < 30) throw new Error(`Bare ${n} foretak med tall for ${aar}`);
writeFileSync(join(ROOT, 'data/seed/helse.json'), JSON.stringify({ aar: Number(aar), forrige: Number(forrige), oppdatert: tot.oppdatert,
  kilde: { tittel: 'SSB: Kostnader og inntekter i spesialisthelsetjenesten, etter tjenesteområde og helseforetak (tabell 14022)', url: 'https://www.ssb.no/statbank/table/14022' },
  foretak }) + '\n');
console.log(`helse.json: ${n} foretak med tall for ${aar}`);

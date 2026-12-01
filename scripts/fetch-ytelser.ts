// Hvem får trygdene og stønadene: antall bosatte personer som fikk hver ytelse og samlet beløp (SSB 07778,
// inntektsregnskap for personer). Lagres i data/seed/ytelser.json. Koblingen til budsjettkapitlene står i
// build-graph.ts (YTELSE_NODE).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const T = '07778';
const KODER = ['12', '13', '13B', '16', '17', '20', '21', '22', '23', '24', '25', '32'];
const res = await fetch(`https://data.ssb.no/api/v0/no/table/${T}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
  query: [
    { code: 'Yrkinntekt', selection: { filter: 'item', values: KODER } },
    { code: 'Kjonn', selection: { filter: 'item', values: ['0'] } },
    { code: 'ContentsCode', selection: { filter: 'item', values: ['RegInnt', 'Personer2'] } },
    { code: 'Tid', selection: { filter: 'top', values: ['3'] } },
  ], response: { format: 'json-stat2' } }) });
if (!res.ok) throw new Error(`SSB ${T}: HTTP ${res.status}`);
const d: any = await res.json();
const keys: string[][] = d.id.map((i: string) => { const c = d.dimension[i].category; return Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]); });
const lab = d.dimension.Yrkinntekt.category.label;
const out: Record<string, { navn: string; aar: Record<string, { personer: number; sum: number }> }> = {};
let i = 0;
const walk = (l: number, acc: string[]) => {
  if (l === keys.length) {
    const k = Object.fromEntries(d.id.map((id: string, j: number) => [id, acc[j]]));
    const v = d.value[i++]; if (v === null) return;
    const y = (out[k.Yrkinntekt] ??= { navn: String(lab[k.Yrkinntekt]).trim(), aar: {} });
    const a = (y.aar[k.Tid] ??= { personer: 0, sum: 0 });
    if (k.ContentsCode === 'RegInnt') a.sum = v * 1e6; else a.personer = v;
    return;
  }
  for (const k of keys[l]) walk(l + 1, [...acc, k]);
};
walk(0, []);
const sist = keys[keys.length - 1].slice(-1)[0];
if (!(out['12']?.aar[sist]?.personer > 500000)) throw new Error('Uventet få alderspensjonister');
writeFileSync(join(ROOT, 'data/seed/ytelser.json'), JSON.stringify({
  hentet: new Date().toISOString().slice(0, 10), sist,
  kilde: { tittel: `SSB 07778: Inntektsregnskap for personer. Sum i millioner kroner og antall bosatte personer med beløp`, url: 'https://www.ssb.no/statbank/table/07778', data: `https://data.ssb.no/api/v0/no/table/${T}` },
  ytelser: out,
}, null, 1) + '\n');
console.log(`ytelser.json: ${Object.keys(out).length} ytelser, siste år ${sist}`);

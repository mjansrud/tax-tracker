// Hva fylkeskommunene bruker pengene på: netto driftsutgifter per tjenesteområde (SSB KOSTRA 12163).
// Lagres i data/seed/fylker.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const T = '12163';
const OMR = ['FGF7', 'FGF4', 'FGF8', 'FGF3', 'FGF5', 'FGF1b', 'FGF6a', 'FGF1c', 'FGF1a', 'FGF2', '722', '730', '731', '732', '734'];
const res = await fetch(`https://data.ssb.no/api/v0/no/table/${T}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
  query: [
    { code: 'KOKfylkesregion0000', selection: { filter: 'all', values: ['*'] } },
    { code: 'KOKfunksjon0000', selection: { filter: 'item', values: OMR } },
    { code: 'KOKart0000', selection: { filter: 'item', values: ['AGD2'] } },
    { code: 'ContentsCode', selection: { filter: 'item', values: ['KOSbelop0000', 'KOSbelopinnbygge0000'] } },
    { code: 'Tid', selection: { filter: 'top', values: ['1'] } },
  ], response: { format: 'json-stat2' } }) });
if (!res.ok) throw new Error(`SSB ${T}: HTTP ${res.status}`);
const d: any = await res.json();
const keys: string[][] = d.id.map((i: string) => { const c = d.dimension[i].category; return Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]); });
const lab = (dim: string, k: string) => String(d.dimension[dim].category.label[k]);
const fylker: Record<string, { navn: string; belop: Record<string, number | null>; perInnbygger: Record<string, number | null> }> = {};
let i = 0;
const walk = (l: number, acc: string[]) => {
  if (l === keys.length) {
    const k = Object.fromEntries(d.id.map((id: string, j: number) => [id, acc[j]]));
    const v = d.value[i++];
    if (!/^\d{4}$/.test(k.KOKfylkesregion0000)) return;
    const f = (fylker[k.KOKfylkesregion0000] ??= { navn: lab('KOKfylkesregion0000', k.KOKfylkesregion0000), belop: {}, perInnbygger: {} });
    if (k.ContentsCode === 'KOSbelop0000') f.belop[k.KOKfunksjon0000] = v === null ? null : v * 1000; else f.perInnbygger[k.KOKfunksjon0000] = v;
    return;
  }
  for (const k of keys[l]) walk(l + 1, [...acc, k]);
};
walk(0, []);
// Bare dagens fylkeskommuner (de som har tall for siste år)
for (const [k, f] of Object.entries(fylker)) if (f.belop.FGF7 == null) delete fylker[k];
const aar = keys[keys.length - 1][0];
if (Object.keys(fylker).length < 10) throw new Error(`Bare ${Object.keys(fylker).length} fylker`);
writeFileSync(join(ROOT, 'data/seed/fylker.json'), JSON.stringify({
  aar: Number(aar), hentet: new Date().toISOString().slice(0, 10),
  kilde: { tittel: `SSB KOSTRA tabell 12163: netto driftsutgifter per tjenesteområde, fylkeskommunekonsern, ${aar}`, url: 'https://www.ssb.no/statbank/table/12163', data: `https://data.ssb.no/api/v0/no/table/${T}` },
  omrader: OMR.map((k) => ({ kode: k, navn: lab('KOKfunksjon0000', k).replace(/, fylkeskommune$/, '') })), fylker,
}) + '\n');
console.log(`fylker.json: ${Object.keys(fylker).length} fylkeskommuner, ${aar}`);

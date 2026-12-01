// Momskompensasjon per kommune og fylkeskommune (art 729 i KOSTRA), drift og investering.
// Brukes til å fordele kap. 1632 post 61 på mottakerne. Lagres i data/seed/moms.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

async function stat(tabell: string, query: any[]) {
  const res = await fetch(`https://data.ssb.no/api/v0/no/table/${tabell}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, response: { format: 'json-stat2' } }) });
  if (!res.ok) throw new Error(`SSB ${tabell}: HTTP ${res.status} ${await res.text()}`);
  const d: any = await res.json();
  const keys: string[][] = d.id.map((i: string) => { const c = d.dimension[i].category; return Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]); });
  const out: Record<string, string>[] = []; const val: (number | null)[] = [];
  let i = 0;
  const walk = (l: number, acc: string[]) => { if (l === keys.length) { out.push(Object.fromEntries(d.id.map((id: string, j: number) => [id, acc[j]]))); val.push(d.value[i++]); return; } for (const k of keys[l]) walk(l + 1, [...acc, k]); };
  walk(0, []);
  return { rows: out.map((r, j) => ({ ...r, v: val[j] })) as any[], tid: keys[keys.length - 1][0] };
}
const aar = String(process.argv[2] ?? new Date().getFullYear() - 1);
const sum: Record<string, { drift: number; investering: number }> = {};
const add = (kode: string, k: 'drift' | 'investering', v: number | null) => { if (!v) return; (sum[kode] ??= { drift: 0, investering: 0 })[k] += v * 1000; };
const REG: Record<string, string> = { '12367': 'KOKkommuneregion0000', '12368': 'KOKfylkesregion0000', '13552': 'KOKkommuneregion0000', '13548': 'KOKfylkesregion0000' };
for (const [tab, art] of [['12367', 'AD729'], ['12368', 'AD729']]) {
  const d = await stat(tab, [
    { code: REG[tab], selection: { filter: 'all', values: ['*'] } },
    { code: 'KOKregnskapsomfa0000', selection: { filter: 'item', values: ['A'] } },
    { code: 'KOKfunksjon0000', selection: { filter: 'all', values: ['*'] } },
    { code: 'KOKart0000', selection: { filter: 'item', values: [art] } },
    { code: 'Tid', selection: { filter: 'item', values: [aar] } }]);
  // Bare enkeltfunksjoner (tre siffer), så grupper ikke telles dobbelt
  for (const r of d.rows) if (/^\d{3}$/.test(r.KOKfunksjon0000) && /^\d{4}$/.test(r[REG[tab]])) add(r[REG[tab]], 'drift', r.v as any);
}
for (const tab of ['13552', '13548']) {
  const d = await stat(tab, [
    { code: REG[tab], selection: { filter: 'all', values: ['*'] } },
    { code: 'KOKart0000', selection: { filter: 'item', values: ['AI729'] } },
    { code: 'Tid', selection: { filter: 'item', values: [aar] } }]);
  for (const r of d.rows) if (/^\d{4}$/.test(r[REG[tab]])) add(r[REG[tab]], 'investering', r.v as any);
}
const total = Object.values(sum).reduce((a, s) => a + s.drift + s.investering, 0);
if (total < 1e10) throw new Error(`Uventet lav momskompensasjon: ${total}`);
writeFileSync(join(ROOT, 'data/seed/moms.json'), JSON.stringify({
  aar: Number(aar), hentet: new Date().toISOString().slice(0, 10), total,
  kilde: { tittel: `SSB KOSTRA: kompensasjon for merverdiavgift (art 729) i drift og investering, ${aar}`, url: 'https://www.ssb.no/statbank/table/12367', data: 'https://data.ssb.no/api/v0/no/table/12367' },
  tabeller: '12367 og 12368 (drift, art AD729, kommunekonsern), 13552 og 13548 (investering, art AI729)',
  mottakere: sum,
}) + '\n');
console.log(`moms.json: ${Object.keys(sum).length} mottakere, ${(total / 1e9).toFixed(1)} mrd kr`);

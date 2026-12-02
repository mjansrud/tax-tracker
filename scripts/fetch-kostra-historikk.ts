// Henter netto driftsutgifter per innbygger for hver kommune og for landet de siste seks årene (SSB KOSTRA 12362)
// og lagrer dem i data/seed/kostra-historikk.json. Samme tjenesteområder som scripts/fetch-kostra.ts (frie inntekter;
// VAR, næring og fellesutgifter er utelatt). Beløpene er i løpende kroner; kommunen sammenlignes med landet hvert år.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const TABELL = '12362';
const URL = `https://data.ssb.no/api/v0/no/table/${TABELL}`;
const OMR = ['FGK9', 'FGK8b', 'FGK7', 'FGK6a', 'FGK12', 'FGK1b', 'FGK2', 'FGK13', 'FGK5', 'FGK17', 'FGK3', 'FGK15', 'FGK1a', 'FGK16'];

const meta: any = await (await fetch(URL)).json();
const alle: string[] = meta.variables.find((v: any) => v.code === 'Tid').values;
const aar = alle.slice(-6);
const regioner: string[] = meta.variables.find((v: any) => v.code === 'KOKkommuneregion0000').values;
const valgt = ['EAK', ...regioner.filter((r) => /^\d{4}$/.test(r))];

const res = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
  query: [
    { code: 'KOKkommuneregion0000', selection: { filter: 'item', values: valgt } },
    { code: 'KOKfunksjon0000', selection: { filter: 'item', values: OMR } },
    { code: 'KOKart0000', selection: { filter: 'item', values: ['AGD2'] } },
    { code: 'ContentsCode', selection: { filter: 'item', values: ['KOSbelopinnbygge0000'] } },
    { code: 'Tid', selection: { filter: 'item', values: aar } },
  ], response: { format: 'json-stat2' } }) });
if (!res.ok) throw new Error(`SSB ${TABELL}: HTTP ${res.status}`);
const d: any = await res.json();
const dims = d.id.map((i: string) => d.dimension[i].category);
const keys: string[][] = dims.map((c: any) => Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]));
const ri = d.id.indexOf('KOKkommuneregion0000'), ti = d.id.indexOf('Tid');
// Sum over tjenesteområdene per region og år. Et år der et område mangler tall, regnes ikke (null).
const sum: Record<string, (number | null)[]> = {}, mangler: Record<string, boolean[]> = {};
let i = 0;
const walk = (l: number, acc: string[]) => {
  if (l === keys.length) {
    const r = acc[ri], t = aar.indexOf(acc[ti]), v = d.value[i++];
    (sum[r] ??= aar.map(() => 0)); (mangler[r] ??= aar.map(() => false));
    if (v === null) mangler[r][t] = true; else sum[r][t] = (sum[r][t] ?? 0) + v;
    return;
  }
  for (const k of keys[l]) walk(l + 1, [...acc, k]);
};
walk(0, []);
// Kommuner som fikk nytt nummer (regionreformen 2020 og 2024) føres videre under dagens nummer når navnet er det samme.
// SSB merker et utgått nummer med årene det gjaldt, f.eks. «Halden (2020-2023)».
const navn: Record<string, string> = Object.fromEntries(meta.variables.find((v: any) => v.code === 'KOKkommuneregion0000').values
  .map((k: string, j: number) => [k, meta.variables.find((v: any) => v.code === 'KOKkommuneregion0000').valueTexts[j]]));
const naa = Object.entries(navn).filter(([k, t]) => /^\d{4}$/.test(k) && !/\(\d{0,4}-\d{0,4}\)$/.test(t));
// Navn som ikke kan kobles automatisk: gammelt nummer → dagens nummer
const FASTE: Record<string, string> = { '3018': '3114' }; // Våler (Viken) → Våler (Østfold)
const verdi = (r: string) => sum[r]?.map((x, j) => (mangler[r][j] ? null : x)) ?? null;
const kommuner: Record<string, (number | null)[]> = {};
const ukoblet: string[] = [];
for (const [kode, t] of naa) {
  const v = verdi(kode); if (!v) continue;
  for (const [gk, gt] of Object.entries(navn)) {
    const m = /^(.*) \((\d{4})-(\d{4})\)$/.exec(gt); if (!m || !/^\d{4}$/.test(gk) || Number(m[3]) < Number(aar[0])) continue;
    const deler = (x: string) => x.split(/\s*-\s*/).map((y) => y.trim());
    if (!deler(m[1]).some((x) => deler(t).includes(x)) && FASTE[gk] !== kode) continue; // samiske navn ble lagt til i 2024, f.eks. «Harstad - Hárstták»
    const g = verdi(gk); if (!g) continue;
    g.forEach((x, j) => { if (v[j] === null && x !== null && Number(aar[j]) <= Number(m[3])) v[j] = x; });
  }
  if (v.some((x) => x !== null)) kommuner[kode] = v;
}
if (ukoblet.length) console.log(`Ikke koblet (samme navn på flere kommuner): ${ukoblet.join(', ')}`);
const landet = sum.EAK.map((x, j) => (mangler.EAK[j] ? null : x));
if (landet.some((x) => x === null)) throw new Error('Mangler tall for landet');
const n = Object.keys(kommuner).length;
if (n < 300) throw new Error(`Bare ${n} kommuner med tall, forventet over 300`);
writeFileSync(join(ROOT, 'data/seed/kostra-historikk.json'), JSON.stringify({
  aar: aar.map(Number), oppdatert: d.updated,
  kilde: { tittel: `SSB: KOSTRA tabell ${TABELL}, netto driftsutgifter per innbygger ${aar[0]}–${aar[aar.length - 1]}`, url: `https://www.ssb.no/statbank/table/${TABELL}` },
  landet, kommuner,
  // Ålesund (1508) omfattet også Haram fram til 2024, så tallene før 2024 gjelder et større område.
  grenseendring: { '1508': 'Fram til 2024 omfattet Ålesund også Haram.' },
}) + '\n');
console.log(`kostra-historikk.json: ${n} kommuner, år ${aar.join(', ')}, landet ${landet.join(' ')}`);

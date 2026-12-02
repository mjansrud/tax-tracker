// Henter økonomisk sosialhjelp per kommune og for landet (SSB KOSTRA 14019, siste år) og lagrer i data/seed/sosialhjelp.json:
// antall stønadstilfeller (husstander), barn under 18 i familier som fikk sosialhjelp, og samlet stønadssum (bidrag + lån).
// Sosialhjelp betales av kommunen selv, av de frie inntektene, så tallene vises i kommunepanelet og ikke i statens strøm.
// SSB skjuler små tall; de lagres som null.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const T = '14019', url = `https://data.ssb.no/api/v0/no/table/${T}`;
const MAAL = { tilfeller: 'KOSsosantkliente0000', barn: 'KOSantbu180000', sum1000: 'KOSdelt1000sosto0000' } as const;

const meta: any = await (await fetch(url)).json();
const rv = meta.variables.find((v: any) => v.code === 'KOKkommuneregion0000');
const tv = meta.variables.find((v: any) => v.code === 'Tid');
const aar = tv.values[tv.values.length - 1];
const navn: Record<string, string> = Object.fromEntries(rv.values.map((k: string, j: number) => [k, rv.valueTexts[j]]));
const valgt = ['EAK', ...rv.values.filter((r: string) => /^\d{4}$/.test(r) && !/\(\d{0,4}-\d{0,4}\)$/.test(navn[r]))];
const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: [
  { code: 'KOKkommuneregion0000', selection: { filter: 'item', values: valgt } },
  { code: 'ContentsCode', selection: { filter: 'item', values: Object.values(MAAL) } },
  { code: 'Tid', selection: { filter: 'item', values: [aar] } },
], response: { format: 'json-stat2' } }) });
if (!res.ok) throw new Error(`SSB ${T}: HTTP ${res.status}`);
const d: any = await res.json();
const reg = d.dimension.KOKkommuneregion0000.category.index, inn = d.dimension.ContentsCode.category.index;
const nR = Object.keys(reg).length, nC = Object.keys(inn).length;
const idx = (r: string, c: string) => d.id.indexOf('KOKkommuneregion0000') < d.id.indexOf('ContentsCode') ? reg[r] * nC + inn[c] : inn[c] * nR + reg[r];
const rad = (r: string) => Object.fromEntries(Object.entries(MAAL).map(([k, c]) => [k, d.value[idx(r, c)] ?? null])) as Record<keyof typeof MAAL, number | null>;
const kommuner: Record<string, ReturnType<typeof rad>> = {};
for (const r of valgt.slice(1)) { const x = rad(r); if (Object.values(x).some((v) => v !== null)) kommuner[r] = x; }
const landet = rad('EAK');
const ut = { aar: Number(aar), oppdatert: d.updated, kilde: { tittel: `SSB ${T}: Utvalgte nøkkeltall for sosialtjenesten (KOSTRA)`, url: `https://www.ssb.no/statbank/table/${T}` }, landet, kommuner };
writeFileSync(join(ROOT, 'data/seed/sosialhjelp.json'), JSON.stringify(ut, null, 1) + '\n');
console.log(`Sosialhjelp ${aar}: ${Object.keys(kommuner).length} kommuner, landet`, landet);

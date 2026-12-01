// Henter KOSTRA-tall fra SSB (tabell 12362, kommunekonsern) og lagrer dem i data/seed/kostra.json.
// Netto driftsutgifter er det kommunene betaler med frie inntekter, altså skatt og rammetilskudd
// fra staten. Derfor er det dette tallet som viser hva rammetilskuddet faktisk ender opp som.
// Kjøres av den nattlige jobben; resultatet sjekkes inn slik at bygget ikke trenger nett.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const TABELL = '12362';
const URL = `https://data.ssb.no/api/v0/no/table/${TABELL}`;
// Tjenesteområder som finansieres av frie inntekter. VAR og næring dekkes i hovedsak av gebyrer og
// salgsinntekter, og fellesutgifter er negative på grunn av pensjonsføringer, så de er utelatt.
const OMR = ['FGK9', 'FGK8b', 'FGK7', 'FGK6a', 'FGK12', 'FGK1b', 'FGK2', 'FGK13', 'FGK5', 'FGK17', 'FGK3', 'FGK15', 'FGK1a', 'FGK16'];

async function query(region: string[] | '*', contents: string[], years: string[]) {
  const body = {
    query: [
      { code: 'KOKkommuneregion0000', selection: region === '*' ? { filter: 'all', values: ['*'] } : { filter: 'item', values: region } },
      { code: 'KOKfunksjon0000', selection: { filter: 'item', values: OMR } },
      { code: 'KOKart0000', selection: { filter: 'item', values: ['AGD2'] } },
      { code: 'ContentsCode', selection: { filter: 'item', values: contents } },
      { code: 'Tid', selection: { filter: 'item', values: years } },
    ],
    response: { format: 'json-stat2' },
  };
  const res = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`SSB ${TABELL}: HTTP ${res.status}`);
  const d: any = await res.json();
  const dims = d.id.map((i: string) => d.dimension[i].category);
  const keys: string[][] = dims.map((c: any) => Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]));
  const out: { r: string; f: string; c: string; t: string; v: number | null }[] = [];
  let i = 0;
  const walk = (lvl: number, acc: string[]) => {
    if (lvl === keys.length) { out.push({ r: acc[0], f: acc[1], c: acc[3], t: acc[4], v: d.value[i++] }); return; }
    for (const k of keys[lvl]) walk(lvl + 1, [...acc, k]);
  };
  walk(0, []);
  return { rows: out, labels: dims[0].label as Record<string, string>, funk: dims[1].label as Record<string, string>, updated: d.updated as string };
}

// Finn siste år med tall
const meta: any = await (await fetch(URL)).json();
const years: string[] = meta.variables.find((v: any) => v.code === 'Tid').values;
const aar = years[years.length - 1], forrige = years[years.length - 2];

const landet = await query(['EAK'], ['KOSbelop0000', 'KOSbelopinnbygge0000'], [forrige, aar]);
const komm = await query('*', ['KOSbelopinnbygge0000'], [aar]);

const omrader = OMR.map((f) => {
  const get = (c: string, t: string) => landet.rows.find((r) => r.f === f && r.c === c && r.t === t)?.v ?? null;
  return { id: f, navn: landet.funk[f].replace(/, kommune$/, ''), netto1000: get('KOSbelop0000', aar), nettoForrige1000: get('KOSbelop0000', forrige), perInnbygger: get('KOSbelopinnbygge0000', aar) };
});

const kommuner: Record<string, { navn: string; v: (number | null)[] }> = {};
for (const r of komm.rows) {
  if (!/^\d{4}$/.test(r.r)) continue;
  const k = (kommuner[r.r] ??= { navn: komm.labels[r.r].replace(/ \(\d{4}-\d{4}\)$/, ''), v: OMR.map(() => null) });
  k.v[OMR.indexOf(r.f)] = r.v;
}
for (const [k, v] of Object.entries(kommuner)) if (v.v.every((x) => x === null)) delete kommuner[k];

const median = OMR.map((_, i) => {
  const xs = Object.values(kommuner).map((k) => k.v[i]).filter((x): x is number => x !== null).sort((a, b) => a - b);
  return xs.length ? xs[Math.floor(xs.length / 2)] : null;
});

// Hvem får pengene: rammetilskudd og skatt per kommune (13553) og fylkeskommune (13549), og folketall (07459)
async function stat(tabell: string, query: any[]) {
  const res = await fetch(`https://data.ssb.no/api/v0/no/table/${tabell}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, response: { format: 'json-stat2' } }) });
  if (!res.ok) throw new Error(`SSB ${tabell}: HTTP ${res.status}`);
  const d: any = await res.json();
  const dims = d.id.map((i: string) => d.dimension[i].category);
  const keys: string[][] = dims.map((c: any) => Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]));
  const out: { k: string[]; v: number | null }[] = [];
  let i = 0;
  const walk = (l: number, acc: string[]) => { if (l === keys.length) { out.push({ k: acc, v: d.value[i++] }); return; } for (const k of keys[l]) walk(l + 1, [...acc, k]); };
  walk(0, []);
  return { out, ids: d.id as string[], labels: Object.fromEntries(d.id.map((id: string, j: number) => [id, dims[j].label])) as Record<string, Record<string, string>>, tid: keys[keys.length - 1][0] };
}
const fin = await stat('13553', [
  { code: 'KOKkommuneregion0000', selection: { filter: 'all', values: ['*'] } },
  { code: 'KOKartkap0000', selection: { filter: 'item', values: ['A800', 'AG12'] } },
  { code: 'ContentsCode', selection: { filter: 'item', values: ['KOSbelop0000'] } },
  { code: 'Tid', selection: { filter: 'item', values: [aar] } }]);
const ri = fin.ids.indexOf('KOKkommuneregion0000'), ai = fin.ids.indexOf('KOKartkap0000');
for (const r of fin.out) {
  const k = kommuner[r.k[ri]]; if (!k || r.v === null) continue;
  if (r.k[ai] === 'A800') (k as any).ramme1000 = r.v; else (k as any).skatt1000 = r.v;
}
const bef = await stat('07459', [
  { code: 'Region', selection: { filter: 'all', values: ['*'] } },
  { code: 'ContentsCode', selection: { filter: 'item', values: ['Personer1'] } },
  { code: 'Tid', selection: { filter: 'top', values: ['1'] } }]);
const bi = bef.ids.indexOf('Region');
for (const r of bef.out) { const k = kommuner[r.k[bi]]; if (k && r.v !== null) (k as any).innbyggere = r.v; }
const ff = await stat('13549', [
  { code: 'KOKfylkesregion0000', selection: { filter: 'all', values: ['*'] } },
  { code: 'KOKartkap0000', selection: { filter: 'item', values: ['A800'] } },
  { code: 'ContentsCode', selection: { filter: 'item', values: ['KOSbelop0000'] } },
  { code: 'Tid', selection: { filter: 'item', values: [aar] } }]);
const fylker: Record<string, { navn: string; ramme1000: number }> = {};
const fi = ff.ids.indexOf('KOKfylkesregion0000');
for (const r of ff.out) if (/^\d{4}$/.test(r.k[fi]) && r.v) fylker[r.k[fi]] = { navn: ff.labels.KOKfylkesregion0000[r.k[fi]].replace(/ \(\d{4}-\d{4}\)$/, ''), ramme1000: r.v };

const n = Object.keys(kommuner).length;
if (n < 300) throw new Error(`Bare ${n} kommuner med tall, forventet over 300`);
writeFileSync(join(ROOT, 'data/seed/kostra.json'), JSON.stringify({
  aar: Number(aar), forrige: Number(forrige), oppdatert: landet.updated,
  kilde: { tittel: `SSB: KOSTRA tabell ${TABELL}, utgifter til tjenesteområdene, kommunekonsern`, url: `https://www.ssb.no/statbank/table/${TABELL}` },
  omrader, median, kommuner, fylker, befolkningAar: Number(bef.tid),
}) + '\n');
console.log(`kostra.json: ${n} kommuner, ${Object.keys(fylker).length} fylkeskommuner, ${OMR.length} tjenesteområder, år ${aar}`);

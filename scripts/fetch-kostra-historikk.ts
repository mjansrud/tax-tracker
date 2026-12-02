// Henter to tidsserier per kommune og for landet de siste seks årene og lagrer dem i data/seed/kostra-historikk.json:
// - netto driftsutgifter per innbygger (SSB KOSTRA 12362), samme tjenesteområder som scripts/fetch-kostra.ts
//   (VAR, næring og fellesutgifter er utelatt), summert over områdene
// - frie inntekter per innbygger, altså skatt og rammetilskudd (SSB KOSTRA 12134)
// Beløpene er i løpende kroner; kommunen sammenlignes med landet hvert år.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const OMR = ['FGK9', 'FGK8b', 'FGK7', 'FGK6a', 'FGK12', 'FGK1b', 'FGK2', 'FGK13', 'FGK5', 'FGK17', 'FGK3', 'FGK15', 'FGK1a', 'FGK16'];
const url = (t: string) => `https://data.ssb.no/api/v0/no/table/${t}`;

/** Summen per region og år over de andre dimensjonene. Et år der en verdi mangler, blir null. */
async function hent(tabell: string, utvalg: { code: string; values: string[] }[], aar: string[]) {
  const meta: any = await (await fetch(url(tabell))).json();
  const rv = meta.variables.find((v: any) => v.code === 'KOKkommuneregion0000');
  const navn: Record<string, string> = Object.fromEntries(rv.values.map((k: string, j: number) => [k, rv.valueTexts[j]]));
  const valgt = ['EAK', ...rv.values.filter((r: string) => /^\d{4}$/.test(r))];
  const res = await fetch(url(tabell), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
    query: [
      { code: 'KOKkommuneregion0000', selection: { filter: 'item', values: valgt } },
      ...utvalg.map((u) => ({ code: u.code, selection: { filter: 'item', values: u.values } })),
      { code: 'Tid', selection: { filter: 'item', values: aar } },
    ], response: { format: 'json-stat2' } }) });
  if (!res.ok) throw new Error(`SSB ${tabell}: HTTP ${res.status}`);
  const d: any = await res.json();
  const dims = d.id.map((i: string) => d.dimension[i].category);
  const keys: string[][] = dims.map((c: any) => Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]));
  const ri = d.id.indexOf('KOKkommuneregion0000'), ti = d.id.indexOf('Tid');
  const sum: Record<string, number[]> = {}, mangler: Record<string, boolean[]> = {};
  let i = 0;
  const walk = (l: number, acc: string[]) => {
    if (l === keys.length) {
      const r = acc[ri], t = aar.indexOf(acc[ti]), v = d.value[i++];
      (sum[r] ??= aar.map(() => 0)); (mangler[r] ??= aar.map(() => false));
      if (v === null) mangler[r][t] = true; else sum[r][t] += v;
      return;
    }
    for (const k of keys[l]) walk(l + 1, [...acc, k]);
  };
  walk(0, []);
  const verdi = (r: string) => sum[r]?.map((x, j) => (mangler[r][j] ? null : x)) ?? null;
  return { navn, verdi, oppdatert: d.updated as string };
}

// Kommuner som fikk nytt nummer (regionreformen 2020 og 2024) føres videre under dagens nummer når navnet er det samme.
// SSB merker et utgått nummer med årene det gjaldt, f.eks. «Halden (2020-2023)». Samiske navn ble lagt til i 2024,
// f.eks. «Harstad - Hárstták», så det holder at én del av navnet er lik.
const FASTE: Record<string, string> = { '3018': '3114' }; // Våler (Viken) → Våler (Østfold): navnet kan ikke kobles automatisk
function koble({ navn, verdi }: Awaited<ReturnType<typeof hent>>, aar: string[]) {
  const naa = Object.entries(navn).filter(([k, t]) => /^\d{4}$/.test(k) && !/\(\d{0,4}-\d{0,4}\)$/.test(t));
  const deler = (x: string) => x.split(/\s*-\s*/).map((y) => y.trim());
  const kommuner: Record<string, (number | null)[]> = {};
  for (const [kode, t] of naa) {
    const v = verdi(kode); if (!v) continue;
    for (const [gk, gt] of Object.entries(navn)) {
      const m = /^(.*) \((\d{4})-(\d{4})\)$/.exec(gt); if (!m || !/^\d{4}$/.test(gk) || Number(m[3]) < Number(aar[0])) continue;
      if (!deler(m[1]).some((x) => deler(t).includes(x)) && FASTE[gk] !== kode) continue;
      const g = verdi(gk); if (!g) continue;
      g.forEach((x, j) => { if (v[j] === null && x !== null && Number(aar[j]) <= Number(m[3])) v[j] = x; });
    }
    if (v.some((x) => x !== null)) kommuner[kode] = v;
  }
  const landet = verdi('EAK');
  if (!landet || landet.some((x) => x === null)) throw new Error('Mangler tall for landet');
  const n = Object.keys(kommuner).length;
  if (n < 300) throw new Error(`Bare ${n} kommuner med tall, forventet over 300`);
  return { landet: landet as number[], kommuner };
}

const meta: any = await (await fetch(url('12362'))).json();
const aar: string[] = meta.variables.find((v: any) => v.code === 'Tid').values.slice(-6);
const utg = await hent('12362', [{ code: 'KOKfunksjon0000', values: OMR }, { code: 'KOKart0000', values: ['AGD2'] }, { code: 'ContentsCode', values: ['KOSbelopinnbygge0000'] }], aar);
const frie = await hent('12134', [{ code: 'ContentsCode', values: ['KOSAG110000'] }], aar);
const u = koble(utg, aar), f = koble(frie, aar);
const spenn = `${aar[0]}–${aar[aar.length - 1]}`;
writeFileSync(join(ROOT, 'data/seed/kostra-historikk.json'), JSON.stringify({
  aar: aar.map(Number), oppdatert: utg.oppdatert,
  kilde: { tittel: `SSB: KOSTRA tabell 12362, netto driftsutgifter per innbygger ${spenn}`, url: 'https://www.ssb.no/statbank/table/12362' },
  landet: u.landet, kommuner: u.kommuner,
  frie: { kilde: { tittel: `SSB: KOSTRA tabell 12134, frie inntekter (skatt og rammetilskudd) per innbygger ${spenn}`, url: 'https://www.ssb.no/statbank/table/12134' }, landet: f.landet, kommuner: f.kommuner },
  // Ålesund (1508) omfattet også Haram fram til 2024, så tallene før 2024 gjelder et større område.
  grenseendring: { '1508': 'Fram til 2024 omfattet Ålesund også Haram.' },
}) + '\n');
console.log(`kostra-historikk.json: ${Object.keys(u.kommuner).length} kommuner, år ${aar.join(', ')}; utgifter landet ${u.landet.join(' ')}; frie inntekter landet ${f.landet.join(' ')}`);

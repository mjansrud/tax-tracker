// Hvem får produksjons- og avløsertilskuddet i jordbruket: ett beløp per jordbruksforetak (org.nr.), fra
// Landbruksdirektoratets åpne data på GitHub. Summert per fylke og kommune, med de største foretakene.
// Lagres i data/seed/landbruk-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const URL_ = `https://raw.githubusercontent.com/LandbruksdirektoratetGIT/opendata/refs/heads/main/datasets/produksjon-og-avlosertilskudd/${aar}/dataset.csv`;
const SIDE = `https://github.com/LandbruksdirektoratetGIT/opendata/tree/main/datasets/produksjon-og-avlosertilskudd/${aar}`;
const r = await fetch(URL_);
if (!r.ok) throw new Error(`Landbruksdirektoratet ${aar}: HTTP ${r.status}`);
const linjer = (await r.text()).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
const hode = linjer[0].split(';');
const ix = (k: string) => { const i = hode.indexOf(k); if (i < 0) throw new Error(`Mangler kolonnen ${k}`); return i; };
const K = { orgnr: ix('orgnr'), navn: ix('orgnavn'), kommune: ix('kommunenr'), sum: ix('sum_produksjons_og_avloesertilskudd') };
const ORD = ['husdyrtilskudd', 'arealtilskudd', 'kulturlandskapstilskudd', 'avloesertilskudd', 'utmarksbeitetilskudd', 'beitetilskudd', 'distriktstilskudd_frukt_groent',
  'distriktstilskudd_potet_gronns', 'oekologiskarealtilskudd', 'oekologiskhusdyrtilskudd', 'oeko_grønt_tilskudd', 'bunnfradrag'].filter((k) => hode.includes(k));
const num = (s: string | undefined) => Number((s ?? '').replace(',', '.')) || 0;

type F = { orgnr: string; navn: string; kommune: string; sum: number };
const alle: F[] = [];
const ordninger: Record<string, number> = Object.fromEntries(ORD.map((k) => [k, 0]));
for (const l of linjer.slice(1)) {
  const c = l.split(';');
  const sum = num(c[K.sum]); if (!(sum > 0)) continue;
  alle.push({ orgnr: c[K.orgnr], navn: c[K.navn], kommune: c[K.kommune].padStart(4, '0'), sum: Math.round(sum) });
  for (const k of ORD) ordninger[k] += num(c[ix(k)]);
}
if (alle.length < 20000) throw new Error(`Bare ${alle.length} foretak`);
alle.sort((a, b) => b.sum - a.sum);
const total = alle.reduce((s, f) => s + f.sum, 0);
const fylker: Record<string, { sum: number; antall: number; topp: F[] }> = {};
const kommuner: Record<string, { sum: number; antall: number }> = {};
for (const f of alle) {
  const fy = (fylker[f.kommune.slice(0, 2)] ??= { sum: 0, antall: 0, topp: [] });
  fy.sum += f.sum; fy.antall++; if (fy.topp.length < 20) fy.topp.push(f);
  const k = (kommuner[f.kommune] ??= { sum: 0, antall: 0 }); k.sum += f.sum; k.antall++;
}
writeFileSync(join(ROOT, `data/seed/landbruk-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), total, antall: alle.length,
  median: alle[Math.floor(alle.length / 2)].sum, p90: alle[Math.floor(alle.length * 0.1)].sum,
  topp10andel: alle.slice(0, Math.ceil(alle.length / 10)).reduce((s, f) => s + f.sum, 0) / total,
  kilde: { tittel: `Landbruksdirektoratet: Produksjons- og avløsertilskudd til jordbruksforetak, søknadsår ${aar}`, url: SIDE, data: URL_ },
  ordninger: Object.fromEntries(Object.entries(ordninger).map(([k, v]) => [k, Math.round(v)])), fylker, kommuner, topp: alle.slice(0, 50),
}) + '\n');
console.log(`landbruk-${aar}.json: ${alle.length} foretak, ${(total / 1e9).toFixed(2)} mrd kr`);

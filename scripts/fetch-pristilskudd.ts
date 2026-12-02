// Pristilskudd til industriforetak (slakterier, kornmottak, møller, eggpakkerier): ett beløp per ordning
// per foretak, fra Landbruksdirektoratets åpne data på GitHub. Brukes til å fordele kap. 1150 post 73.
// Lagres i data/seed/pristilskudd-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const DATA = `https://raw.githubusercontent.com/LandbruksdirektoratetGIT/opendata/refs/heads/main/datasets/pristilskudd/industriforetak${aar}/dataset.csv`;
const SIDE = `https://github.com/LandbruksdirektoratetGIT/opendata/tree/main/datasets/pristilskudd/industriforetak${aar}`;
const r = await fetch(DATA);
if (!r.ok) throw new Error(`Pristilskudd ${aar}: HTTP ${r.status}`);
// Filen er Latin-1 (Windows-1252)
const tekst = new TextDecoder('windows-1252').decode(await r.arrayBuffer()).replace(/^﻿/, '');
const linjer = tekst.split(/\r?\n/).filter(Boolean);
const hode = linjer[0].split(';');
if (hode[0] !== 'ORGNR' || hode[1] !== 'NAVN') throw new Error(`Uventet hode: ${hode.join(';')}`);
const ORD = hode.slice(2);
const num = (s: string | undefined) => Number((s ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
const ordninger: Record<string, number> = Object.fromEntries(ORD.map((k) => [k, 0]));
const foretak = linjer.slice(1).map((l) => {
  const c = l.split(';');
  const per: Record<string, number> = {};
  for (const [i, k] of ORD.entries()) { const v = Math.round(num(c[i + 2])); if (v) { per[k] = v; ordninger[k] += v; } }
  return { orgnr: c[0].trim(), navn: c[1].trim(), sum: Object.values(per).reduce((s, v) => s + v, 0), ordninger: per };
}).filter((f) => f.sum > 0 && /^\d{9}$/.test(f.orgnr)).sort((a, b) => b.sum - a.sum);
if (foretak.length < 40) throw new Error(`Bare ${foretak.length} foretak`);
const total = foretak.reduce((s, f) => s + f.sum, 0);
writeFileSync(join(ROOT, `data/seed/pristilskudd-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), total, antall: foretak.length, ordninger,
  kilde: { tittel: `Landbruksdirektoratet: Pristilskudd til industriforetak for ${aar}`, url: SIDE, data: DATA },
  merknad: 'Bare ordningene som utbetales til industriforetakene selv (frakttilskudd, matkorntilskudd og prisnedskriving av korn). Distrikts-, grunn- og kvalitetstilskudd som går gjennom meieriene og slakteriene til produsentene, er ikke med.',
  foretak,
}, null, 1) + '\n');
console.log(`pristilskudd-${aar}.json: ${foretak.length} foretak, ${(total / 1e6).toFixed(0)} mill. kr`);

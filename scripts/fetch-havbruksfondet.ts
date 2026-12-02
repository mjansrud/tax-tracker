// Utbetalinger fra Havbruksfondet per kommune og fylkeskommune (Fiskeridirektoratet, regnearket «Beregning utbetaling»).
// Brukes til å fordele kap. 919 post 60. Lagres i data/seed/havbruksfondet-YYYY.json.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib.ts';
import { readXlsx } from './xlsx.ts';

const SIDE = 'https://www.fiskeridir.no/Akvakultur/Tema/Havbruksfondet';
const html = await (await fetch(SIDE)).text();
// Nyeste regneark med beregningen av utbetalingen (filnavnet har året)
const lenker = [...html.matchAll(/href="([^"]*\/attachment\/download\/[^"]*\.xlsx)"/g)].map((m) => m[1])
  .map((h) => ({ h, aar: Number(/(20\d\d)/.exec(decodeURIComponent(h.split('/').pop()!))?.[1]) })).filter((x) => x.aar).sort((a, b) => b.aar - a.aar);
if (!lenker.length) throw new Error('Fant ikke regnearket på siden til Havbruksfondet');
const { h, aar } = lenker[0];
const DATA = new URL(h, SIDE).href;
const r = await fetch(DATA);
if (!r.ok) throw new Error(`Havbruksfondet: HTTP ${r.status}`);
const fil = join(mkdtempSync(join(tmpdir(), 'hbf-')), 'hbf.xlsx');
writeFileSync(fil, Buffer.from(await r.arrayBuffer()));
// Ark 1: utbetalingsoversikten (kommuner med KOMNR, så fylkeskommunene med navn og totalsummen)
const rader = readXlsx(fil, 1);
const h1 = rader.findIndex((x) => x[0] === 'KOMNR');
const iTot = rader[h1].indexOf('TOTALT');
const kommuner: Record<string, { navn: string; belop: number }> = {};
const fylkeNavn: Record<string, number> = {};
let total = 0;
for (const x of rader.slice(h1 + 1)) {
  if (typeof x[0] === 'number') kommuner[String(x[0]).padStart(4, '0')] = { navn: String(x[1]), belop: Math.round(Number(x[iTot]) * 100) / 100 };
  else if (x[1] && /TOTAL/i.test(String(x[1]))) total = Number(x[iTot]);
  else if (x[1] && typeof x[iTot] === 'number') fylkeNavn[String(x[1])] = Number(x[iTot]);
}
// Fylkesnummeret står på arket «Fylkeskommuner»
let fylker: Record<string, { navn: string; belop: number }> = {};
for (let s = 2; s <= 8 && !Object.keys(fylker).length; s++) {
  let ark: (string | number | null)[][]; try { ark = readXlsx(fil, s); } catch { break; }
  const hf = ark.findIndex((x) => x[0] === 'FYLKESNR');
  if (hf < 0) continue;
  const iB = ark[hf].indexOf('BELØP');
  for (const x of ark.slice(hf + 1)) if (x[0] && typeof x[iB] === 'number') fylker[String(x[0]).padStart(2, '0')] = { navn: String(x[1]), belop: Math.round(Number(x[iB]) * 100) / 100 };
}
const sum = Object.values(kommuner).reduce((a, k) => a + k.belop, 0) + Object.values(fylker).reduce((a, k) => a + k.belop, 0);
if (!total || Math.abs(sum - total) > 100) throw new Error(`Summen ${sum} stemmer ikke med totalen ${total}`);
if (Object.keys(fylker).length !== Object.keys(fylkeNavn).length) throw new Error('Fylkeskommunene stemmer ikke mellom arkene');
writeFileSync(join(ROOT, `data/seed/havbruksfondet-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), total,
  kilde: { tittel: `Fiskeridirektoratet: Havbruksfondet, beregning av utbetaling ${aar}`, url: SIDE, data: DATA },
  merknad: 'Kolonnen TOTALT (ordinær utbetaling etter andel av lokalitetskapasiteten, pluss andel for nyklarerte lokaliteter) per kommune, og beløpet til hver fylkeskommune.',
  kommuner, fylker,
}, null, 1) + '\n');
console.log(`havbruksfondet-${aar}.json: ${Object.keys(kommuner).length} kommuner, ${Object.keys(fylker).length} fylkeskommuner, ${(total / 1e6).toFixed(0)} mill. kr`);

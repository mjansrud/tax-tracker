// Leser Stortingets «Saldert budsjett» (PDF → tekst med `pdftotext -layout`) og skriver
// alle utgiftskapitler og -poster til data/seed/kapitler.csv og data/seed/poster.csv.
// Kontroll: postene i hvert kapittel må summere til kapittelsummen, og kapitlene i hvert
// område til områdets «Sum …»-linje. Stopper uten å skrive noe hvis en sum ikke stemmer.
//
// Bruk: node scripts/parse-saldert.ts saldert-budsjett-2026.txt [år]
// For andre år enn gjeldende budsjettår skrives filene til data/seed/historikk/.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readCsv } from './lib.ts';

const txtPath = process.argv[2];
if (!txtPath) { console.error('Bruk: node scripts/parse-saldert.ts <saldert.txt>'); process.exit(2); }
const lines = readFileSync(txtPath, 'utf8').split('\n');
const AAR = Number(process.argv[3] ?? 2026);
const GJELDENDE = AAR === 2026;
const omrader = new Set(readCsv('data/seed/omrader.csv').map((r) => r.navn));

interface Post { post: number; navn: string; kr: number }
interface Kap { omrade: string; kap: number; navn: string; kr: number | null; poster: Post[] }

// Beløp står etter «...», med to eller flere mellomrom mellom kolonnene: post, (post med underposter), kapittel.
const NUM = '-?\\d{1,3}(?: \\d{3})*';
const AMT = new RegExp(`(?:\\.\\.\\.|…)\\s+(${NUM})(?:\\s{2,}(${NUM}))?(?:\\s{2,}(${NUM}))?\\s*$`);
const isHeader = (l: string) => /^\s*(Saldert budsjett\s+\d+|Statsbudsjettet for \d{4}|Kap\.\s+Post|Kroner\s+Kroner)\s*$/.test(l) || /^\s*Kap\. Post\s+Kroner/.test(l);
const n = (s: string) => Number(s.replace(/ /g, ''));


const kaps: Kap[] = [];
const omradeSum: Record<string, number> = {};
let cur: Kap | null = null;
let pending: { post: number; navn: string; col: number } | null = null;
// Forvaltningsbedrifter har post 24 «Driftsresultat» med underposter 1–6. Postsummen står i andre kolonne på siste underpost.
let drift: { post: number; navn: string } | null = null;
let utgifter = true;
const feil: string[] = [];

for (const raw of lines) {
  if (!utgifter) break;
  if (/^\s+Inntekter\s*$/.test(raw)) { utgifter = false; break; }
  if (!raw.trim() || isHeader(raw)) continue;

  const sum = raw.match(/^\s+Sum (.+?) \.\.\.\s+([\d ]+\d)\s*$/);
  if (sum) {
    const navn = sum[1].trim();
    if (omrader.has(navn) || (!GJELDENDE && /departementet$/.test(navn))) {
      omradeSum[navn] = n(sum[2]);
      for (const k of kaps) if (!k.omrade) k.omrade = navn;
    }
    pending = null;
    continue;
  }
  if (/^\s+Sum /.test(raw)) { pending = null; continue; }

  const kapM = raw.match(/^\s{0,5}(\d{1,4})\s{2,}(\D.*?)\s*$/);
  if (kapM && !AMT.test(raw)) {
    const kap = Number(kapM[1]);
    if (kap >= 3000) { utgifter = false; break; }
    cur = { omrade: '', kap, navn: kapM[2].trim(), kr: null, poster: [] };
    kaps.push(cur);
    pending = null;
    continue;
  }

  if (drift && cur) {
    const a = raw.match(AMT);
    if (a && a[2]) { cur.poster.push({ post: drift.post, navn: drift.navn, kr: n(a[2]) }); if (a[3]) cur.kr = n(a[3]); drift = null; }
    if (!a && /^\s{6,}\d{2}\s/.test(raw)) drift = null; else continue;
  }
  // En linje som starter i samme kolonne som teksten i forrige post, er en fortsettelse (f.eks. «70 ...» i «kan nyttes under post\n 70 ...»).
  const indent = raw.search(/\S/);
  const cont: boolean = !!pending && indent === pending.col;
  const postM: RegExpMatchArray | null = cont ? null : raw.match(/^\s{6,}(\d{1,3})\s+(\S.*)$/);
  if (postM && cur && /Driftsresultat/.test(postM[2])) { drift = { post: Number(postM[1]), navn: 'Driftsresultat' }; pending = null; continue; }
  if (postM && cur) {
    pending = { post: Number(postM[1]), navn: postM[2], col: raw.indexOf(postM[2], raw.indexOf(postM[1]) + postM[1].length) };
  } else if (pending) {
    pending.navn += ' ' + raw.trim();
  } else if (cur && !cur.poster.length && /^\s{6,}\S/.test(raw) && !AMT.test(raw)) {
    cur.navn += ' ' + raw.trim(); // kapittelnavn over flere linjer
    continue;
  } else continue;

  const a = pending.navn.match(AMT);
  if (a && cur) {
    const navn = pending.navn.replace(AMT, '').replace(/\s*(\.\.\.|…)\s*$/, '').replace(/\s+/g, ' ').trim();
    cur.poster.push({ post: pending.post, navn, kr: n(a[1]) });
    if (a[2]) cur.kr = n(a[2]);
    pending = null;
  }
}

for (const k of kaps) {
  const s = k.poster.reduce((t, p) => t + p.kr, 0);
  if (k.kr === null) feil.push(`kap. ${k.kap} ${k.navn}: mangler kapittelsum`);
  else if (s !== k.kr) feil.push(`kap. ${k.kap} ${k.navn}: poster ${s} ≠ kapittel ${k.kr}`);
  if (!k.omrade) feil.push(`kap. ${k.kap}: fant ikke område`);
}
for (const [o, sum] of Object.entries(omradeSum)) {
  const s = kaps.filter((k) => k.omrade === o).reduce((t, k) => t + (k.kr ?? 0), 0);
  if (s !== sum) feil.push(`${o}: kapitler ${s} ≠ sum ${sum}`);
}
const mangler = GJELDENDE ? [...omrader].filter((o) => !(o in omradeSum)) : [];
if (mangler.length) feil.push(`Fant ikke sum for: ${mangler.join(', ')}`);

if (feil.length) { console.error('Kontroll feilet:\n - ' + feil.join('\n - ')); process.exit(1); }

const esc = (s: string) => s.replace(/;/g, ',');
const dir = GJELDENDE ? 'data/seed' : 'data/seed/historikk';
const suf = GJELDENDE ? '' : `-${AAR}`;
mkdirSync(join(ROOT, dir), { recursive: true });
writeFileSync(join(ROOT, `${dir}/kapitler${suf}.csv`), 'departement;kapittel;navn;kroner\n' + kaps.map((k) => `${k.omrade};${k.kap};${esc(k.navn)};${k.kr}`).join('\n') + '\n');
writeFileSync(join(ROOT, `${dir}/poster${suf}.csv`), 'kapittel;post;navn;kroner\n' + kaps.flatMap((k) => k.poster.map((p) => `${k.kap};${p.post};${esc(p.navn)};${p.kr}`)).join('\n') + '\n');
console.log(`Saldert budsjett ${AAR}: ${kaps.length} kapitler, ${kaps.reduce((t, k) => t + k.poster.length, 0)} poster i ${Object.keys(omradeSum).length} områder. Alle summer stemmer.`);

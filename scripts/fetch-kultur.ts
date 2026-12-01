// Henter hvem som fikk tilskudd fra Kulturdirektoratet, Kulturrådet (Norsk kulturfond), Fond for lyd og bilde
// og Statens kunstnerstipend. Kilden er vedtakslisten på kulturdirektoratet.no/vedtak, som tilbyr nedlasting
// av søkeresultatet som CSV. Vi laster ned innvilgede vedtak og summerer beløpene som gjelder bevilgningsåret.
// Lagres i data/seed/kultur-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const SIDE = 'https://www.kulturdirektoratet.no/vedtak';
const RENDER = 'https://www.kulturdirektoratet.no/actions/sprig-core/components/render';
const CSV = 'https://www.kulturdirektoratet.no/actions/download-determination-csv/determination-download/csv';
const aar = Number(process.argv[2] ?? new Date().getFullYear());
const TOPP = 300; // mottakere per finansieringskilde som lagres med navn

const jar = new Map<string, string>();
function ta(r: Response) {
  for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
}
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const r1 = await fetch(SIDE); ta(r1);
const side = await r1.text();
const cfg = JSON.parse(unesc(side.match(/<div id="component-[^"]*"[^>]*data-hx-vals="([^"]*)"/)![1]))['sprig:config'];
const sel = side.match(/<select id="ordning".*?<\/select>/s)![0];
const ordninger: Record<string, string> = {};
for (const m of sel.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)/g)) ordninger[m[1]] = unesc(m[2]).replace(/­/g, '').trim();

const u = new URL(RENDER);
u.searchParams.set('sprig:config', cfg); u.searchParams.set('status', 'Innvilget');
const r2 = await fetch(u, { headers: { 'HX-Request': 'true', cookie: cookie() } }); ta(r2);
const tok = (await r2.text()).match(/name="CRAFT_CSRF_TOKEN" value="([^"]*)"/)![1];

// Flerårige tilsagn gis gjerne året før, så vi henter vedtak fra fire år tilbake og filtrerer på bevilgningsår.
const body = new URLSearchParams({ CRAFT_CSRF_TOKEN: tok, rundedato_fra: `${aar - 4}-01-01`, rundedato_til: `${aar}-12-31`, ordning_kode: '', hovedfinansieringskilde: '',
  soknad_vedtak: 'Innvilget', soker_fylke_nummer: '', fulltekst: '', per_page: '50', page: '1' });
const r3 = await fetch(CSV, { method: 'POST', body, headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded' } });
if (!r3.ok || !/csv/.test(r3.headers.get('content-type') ?? '')) throw new Error(`CSV-nedlasting feilet: HTTP ${r3.status}`);
const tekst = (await r3.text()).replace(/^﻿/, '');

// CSV med semikolon, felt kan ha anførselstegn og linjeskift
function parse(s: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let f = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ';') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const [hode, ...rader] = parse(tekst).filter((r) => r.length > 1);
const ix = (k: string) => { const i = hode.indexOf(k); if (i < 0) throw new Error(`Mangler kolonnen ${k}`); return i; };
const K = { kode: ix('ordning_kode'), navn: ix('soker_navn'), type: ix('soker_type'), orgnr: ix('soker_organisasjonsnummer'), fylke: ix('soker_fylke'),
  kilde: ix('hovedfinansieringskilde'), vtype: ix('verdi_type'), baar: ix('bevilgningsaar'), belop: ix('verdi_innvilget') };

type M = { navn: string; orgnr: string | null; person: boolean; fylke: string; sum: number; antall: number; ordninger: Record<string, number> };
const kilder: Record<string, { sum: number; antall: number; personer: { antall: number; sum: number }; ordninger: Record<string, number>; m: Map<string, M> }> = {};
let brukt = 0;
for (const r of rader) {
  // Stipendår og "Annet" er ikke kroner (antall stipendår osv.), så bare beløp og innkjøp tas med.
  if (r[K.baar] !== String(aar) || !['Beløp', 'Innkjøp'].includes(r[K.vtype])) continue;
  const b = Number(r[K.belop]); if (!(b > 0)) continue;
  brukt++;
  const k = (kilder[r[K.kilde] || 'Ukjent'] ??= { sum: 0, antall: 0, personer: { antall: 0, sum: 0 }, ordninger: {}, m: new Map() });
  const person = r[K.type] === 'Person';
  const orgnr = /^\d{9}$/.test(r[K.orgnr]) ? r[K.orgnr] : null;
  const key = orgnr ?? `${r[K.navn]}|${r[K.fylke]}`;
  const m = k.m.get(key) ?? { navn: r[K.navn].trim(), orgnr, person, fylke: r[K.fylke], sum: 0, antall: 0, ordninger: {} };
  m.sum += b; m.antall++; m.ordninger[r[K.kode]] = (m.ordninger[r[K.kode]] ?? 0) + b; k.m.set(key, m);
  k.sum += b; k.antall++; k.ordninger[r[K.kode]] = (k.ordninger[r[K.kode]] ?? 0) + b;
  if (person) { k.personer.antall++; k.personer.sum += b; }
}
if (brukt < 1000) throw new Error(`Bare ${brukt} vedtak for ${aar}`);
const ut = Object.fromEntries(Object.entries(kilder).sort((a, b) => b[1].sum - a[1].sum).map(([navn, k]) => {
  const alle = [...k.m.values()].sort((a, b) => b.sum - a.sum);
  const topp = alle.slice(0, TOPP).map((m) => ({ navn: m.navn, orgnr: m.orgnr, person: m.person, fylke: m.fylke, sum: m.sum, antall: m.antall,
    ordning: Object.entries(m.ordninger).sort((a, b) => b[1] - a[1])[0][0] }));
  const rest = alle.slice(TOPP);
  return [navn, { sum: k.sum, antall: k.antall, mottakere: alle.length, personer: { ...k.personer, mottakere: alle.filter((m) => m.person).length },
    ordninger: k.ordninger, topp, resten: { antall: rest.length, sum: rest.reduce((s, m) => s + m.sum, 0) } }];
}));
writeFileSync(join(ROOT, `data/seed/kultur-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), vedtak: brukt,
  kilde: { tittel: `Kulturdirektoratet: innvilgede vedtak med bevilgningsår ${aar} (vedtakslisten, CSV-nedlasting)`, url: SIDE, data: CSV },
  ordninger, kilder: ut,
}) + '\n');
console.log(`kultur-${aar}.json: ${brukt} vedtak, ${Object.entries(ut).map(([n, k]: any) => `${n} ${Math.round(k.sum / 1e6)} mill`).join(', ')}`);

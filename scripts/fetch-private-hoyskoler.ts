// Private høyskoler: statstilskudd fra Kunnskapsdepartementet til drift per institusjon,
// fra note 1 i årsregnskapet i DBH (tabell 703, HK-dir). Summen svarer til kap. 260 post 70.
// Lagres i data/seed/private-hoyskoler-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const API = 'https://dbh-data.dataporten-api.no/Tabeller/hentJSONTabellData';
const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
  tabell_id: 703, api_versjon: 1, statuslinje: 'N', kodetekst: 'J', desimal_separator: '.', variabler: ['*'], sortBy: [],
  filter: [{ variabel: 'Årstall', selection: { filter: 'item', values: [String(aar)] } }] }) });
if (!r.ok) throw new Error(`DBH tabell 703 ${aar}: HTTP ${r.status}`);
const rader = ((await r.json()) as any[]).filter((x) => x.Post === 'Statstilskudd fra KD - drift');
const inst = rader.map((x) => ({ orgnr: String(x.Organisasjonsnummer), navn: String(x.Institusjonsnavn), tilskudd: Math.round(Number(x.Beløp) * 1000) }))
  .filter((x) => x.tilskudd > 0).sort((a, b) => b.tilskudd - a.tilskudd);
const total = inst.reduce((s, i) => s + i.tilskudd, 0);
if (inst.length < 10 || total < 1.5e9) throw new Error(`Uventet få institusjoner eller lav sum: ${inst.length}, ${total}`);
writeFileSync(join(ROOT, `data/seed/private-hoyskoler-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), total,
  kilde: { tittel: `DBH (HK-dir) tabell 703: Årsregnskap for private høyskoler, note 1 «Statstilskudd fra Kunnskapsdepartementet – drift», ${aar}`, url: 'https://dbh.hkdir.no/', data: API },
  institusjoner: inst,
}, null, 1) + '\n');
console.log(`private-hoyskoler-${aar}.json: ${inst.length} institusjoner, ${(total / 1e9).toFixed(2)} mrd kr`);

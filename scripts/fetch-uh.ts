// Universiteter og høyskoler: hvor mye hver statlig institusjon fikk i bevilgning fra Kunnskapsdepartementet,
// fra saldobalansen i DBH (tabell 700, HK-dir). Navn hentes fra Enhetsregisteret.
// Lagres i data/seed/uh-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const API = 'https://dbh-data.dataporten-api.no/Tabeller/hentJSONTabellData';
const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
// Statlig standard kontoplan: 390x er inntekt fra bevilgning fra KD (ramme, supplerende og øremerket).
// 3903 og 3908 er videreformidling og holdes utenfor.
const KONTI = ['3900', '3901', '3902', '3905'];
const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
  tabell_id: 700, api_versjon: 1, statuslinje: 'N', kodetekst: 'J', desimal_separator: '.', variabler: ['*'], sortBy: [],
  filter: [{ variabel: 'Årstall', selection: { filter: 'item', values: [String(aar)] } }] }) });
if (!r.ok) throw new Error(`DBH tabell 700 ${aar}: HTTP ${r.status}`);
const rader = (await r.json()) as any[];
const periode = Math.max(...rader.map((x) => Number(x.Periode)));
if (periode !== 9) throw new Error(`Årsregnskapet for ${aar} er ikke publisert ennå (siste periode ${periode})`);
const sum = new Map<string, number>();
for (const x of rader) if (Number(x.Periode) === periode && KONTI.includes(String(x.Kontonr).trim()))
  sum.set(x.Organisasjonsnr, (sum.get(x.Organisasjonsnr) ?? 0) - Number(x.Belop));
const inst: { orgnr: string; navn: string; bevilgning: number }[] = [];
for (const [orgnr, v] of sum) {
  if (!(v > 0)) continue;
  const e = await fetch(`https://data.brreg.no/enhetsregisteret/api/enheter/${orgnr}`);
  const navn = e.ok ? String(((await e.json()) as any).navn) : orgnr;
  inst.push({ orgnr, navn, bevilgning: Math.round(v) });
}
inst.sort((a, b) => b.bevilgning - a.bevilgning);
const total = inst.reduce((s, i) => s + i.bevilgning, 0);
if (total < 3e10) throw new Error(`Uventet lav sum: ${total}`);
writeFileSync(join(ROOT, `data/seed/uh-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), konti: KONTI, total,
  kilde: { tittel: `DBH (HK-dir) tabell 700: Saldobalanse for statlige universiteter og høyskoler, årsregnskap ${aar}`, url: 'https://dbh.hkdir.no/', data: API },
  institusjoner: inst,
}, null, 1) + '\n');
console.log(`uh-${aar}.json: ${inst.length} institusjoner, ${(total / 1e9).toFixed(1)} mrd kr`);

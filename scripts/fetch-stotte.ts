// Henter offentlige støttetildelinger fra Støtteregisteret (Brønnøysundregistrene) for fjoråret:
// hvem som ga støtte (Enova, Innovasjon Norge, Forskningsrådet, ...), hvem som fikk, og hvor mye.
// Registeret har alle tildelinger som er statsstøtte etter EØS-reglene (typisk over 100 000 euro,
// eller alle under enkelte ordninger). Støtte til kommuner, privatpersoner og ordinær forskning er ikke med.
// Lagres aggregert i data/seed/stotte-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const API = 'https://stottetiltak-registerinfo-api.app.brreg.no/api/v1';
const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const MAKS_MOTTAKERE = 150;

const kode = async (liste: string) => {
  const r = await fetch(`${API}/kodeliste/${liste}?language=NOB`);
  if (!r.ok) return {} as Record<string, string>;
  return Object.fromEntries(((await r.json()) as any[]).map((k) => [k.identifikator, k.navn])) as Record<string, string>;
};
const [formaal, instrument] = await Promise.all([kode('formaalstype'), kode('stoetteinstrumenttype')]);

const rows: any[] = [];
for (let page = 1; page < 200; page++) {
  const res = await fetch(`${API}/soek/stoettetildeling?pageSize=1000&page=${page}&sortDirection=ASC`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify([
      { field: 'TILDELINGSDATO', value: `${aar}-01-01`, matchType: 'DATE_GREATER_THAN_OR_EQUAL' },
      { field: 'TILDELINGSDATO', value: `${aar}-12-31`, matchType: 'DATE_LESS_THAN_OR_EQUAL' },
    ]),
  });
  if (!res.ok) throw new Error(`Støtteregisteret side ${page}: HTTP ${res.status}`);
  const d: any = await res.json();
  const l = d.stoettetildeling ?? [];
  rows.push(...l);
  if (l.length < 1000) break;
}
if (rows.length < 1000) throw new Error(`Bare ${rows.length} tildelinger for ${aar}, forventet flere`);

type M = { orgnr: string; navn: string; sum: number; antall: number; formaal: Record<string, number> };
const givere = new Map<string, { orgnr: string; navn: string; sum: number; antall: number; instrument: Record<string, number>; mottakere: Map<string, M> }>();
for (const r of rows) {
  const b = Number(r.tildeltBeloep?.beloep ?? 0);
  if (!(b > 0) || (r.tildeltBeloep?.valuta && r.tildeltBeloep.valuta !== 'NOK')) continue;
  const giver = r.rolle?.find((x: any) => x.type === 'rolletype.stoettegiver')?.rolleinnehaverVirksomhet;
  const mott = r.rolle?.find((x: any) => x.type === 'rolletype.stoettemottaker')?.rolleinnehaverVirksomhet;
  if (!giver?.organisasjonsnummer || !mott?.organisasjonsnummer) continue;
  const g = givere.get(giver.organisasjonsnummer) ?? { orgnr: giver.organisasjonsnummer, navn: giver.navn ?? giver.organisasjonsnummer, sum: 0, antall: 0, instrument: {} as Record<string, number>, mottakere: new Map<string, M>() };
  givere.set(g.orgnr, g);
  g.sum += b; g.antall++;
  const ins = instrument[r.stoetteinstrument] ?? 'Annet';
  g.instrument[ins] = (g.instrument[ins] ?? 0) + b;
  const m = g.mottakere.get(mott.organisasjonsnummer) ?? { orgnr: mott.organisasjonsnummer, navn: mott.navn ?? mott.organisasjonsnummer, sum: 0, antall: 0, formaal: {} as Record<string, number> };
  g.mottakere.set(m.orgnr, m);
  m.sum += b; m.antall++;
  const f = formaal[r.eoesRettsligGrunnlag?.artikkel?.formaal ?? r.eoesRettsligGrunnlag?.primaerrettsligGrunnlag?.formaal] ?? '';
  if (f) m.formaal[f] = (m.formaal[f] ?? 0) + b;
}

const out = [...givere.values()].sort((a, b) => b.sum - a.sum).map((g) => {
  const ms = [...g.mottakere.values()].sort((a, b) => b.sum - a.sum);
  const top = ms.slice(0, MAKS_MOTTAKERE).map((m) => ({ orgnr: m.orgnr, navn: m.navn, sum: Math.round(m.sum), antall: m.antall,
    formaal: Object.entries(m.formaal).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }));
  const rest = ms.slice(MAKS_MOTTAKERE);
  return { orgnr: g.orgnr, navn: g.navn, sum: Math.round(g.sum), antall: g.antall, antallMottakere: ms.length,
    instrument: Object.fromEntries(Object.entries(g.instrument).map(([k, v]) => [k, Math.round(v)])),
    mottakere: top, resten: { antall: rest.length, sum: Math.round(rest.reduce((s, m) => s + m.sum, 0)) } };
});
// Kontroll: summen per giver = topp + resten
for (const g of out) {
  const s = g.mottakere.reduce((a, m) => a + m.sum, 0) + g.resten.sum;
  if (Math.abs(s - g.sum) > g.mottakere.length + g.resten.antall) throw new Error(`Sum stemmer ikke for ${g.navn}: ${s} ≠ ${g.sum}`);
}
writeFileSync(join(ROOT, `data/seed/stotte-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), tildelinger: rows.length,
  kilde: { tittel: `Brønnøysundregistrene: Støtteregisteret, tildelinger i ${aar}`, url: 'https://stotte.brreg.no/', data: `${API}/soek/stoettetildeling` },
  givere: out,
}) + '\n');
console.log(`stotte-${aar}.json: ${rows.length} tildelinger fra ${out.length} givere, ${Math.round(out.reduce((s, g) => s + g.sum, 0) / 1e6)} mill kr`);

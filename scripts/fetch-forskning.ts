// Henter hvem som fikk penger fra Forskningsrådet i fjoråret, fra Prosjektbanken (REST-tjenesten bak
// prosjektbanken.forskningsradet.no): sektor → type institusjon → institusjon, med bevilget beløp i året.
// Lagres i data/seed/forskning-YYYY.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const B = 'https://prosjektbanken.forskningsradet.no/prosjektbanken/rest/explore/statistics';
const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const base = { Kilde: 'FORISS', source: 'FORISS', distribution: 'Organisasjon', chart: 'bar', calcType: 'funding', Sprak: 'no', sortBy: 'sum', sortOrder: 'desc', resultCount: '1000', offset: '0', Ar: String(aar) };

async function stat(filter: Record<string, string>) {
  const u = new URL(B);
  for (const [k, v] of Object.entries({ ...base, ...filter })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`Prosjektbanken ${u.search}: HTTP ${r.status}`);
  const c = ((await r.json()) as any).calculations;
  return { total: Number(c.totalFunding ?? 0), sums: (c.sums ?? []).map((s: any) => ({ navn: String(s.displayName), verdi: String(s.value), sum: Number(s.sum), neste: !!s.hasNextLevel })) as { navn: string; verdi: string; sum: number; neste: boolean }[] };
}

const top = await stat({});
if (top.total < 1e9) throw new Error(`Uventet lav total for ${aar}: ${top.total}`);
const sektorer: any[] = [];
for (const s of top.sums.filter((x) => x.sum > 0)) {
  const l2 = s.neste ? await stat({ 'Organisasjon.1': s.verdi }) : { total: s.sum, sums: [] };
  const typer: any[] = [];
  for (const t of l2.sums.filter((x) => x.sum > 0)) {
    // Filteret på nivå 2 alene gir institusjonene i typen; med nivå 1 i tillegg får man hele sektoren.
    // Vi prøver begge og bruker den som summerer nærmest typens total.
    const forsok = [await stat({ 'Organisasjon.2': t.verdi }), await stat({ 'Organisasjon.1': s.verdi, 'Organisasjon.2': t.verdi })];
    const dekk = (l: typeof forsok[number]) => l.sums.filter((x) => x.sum > 0).reduce((a, x) => a + x.sum, 0) / t.sum;
    // Lister som summerer til mer enn typen er feil nivå. En kortere liste er greit: resten summeres.
    const l3 = forsok.filter((l) => dekk(l) <= 1.02).sort((a, b) => dekk(b) - dekk(a))[0];
    const ok = !!l3;
    const inst = (ok ? l3!.sums : []).filter((x) => x.sum > 0).sort((a, b) => b.sum - a.sum).map((x) => ({ navn: x.navn, sum: Math.round(x.sum) }));
    const kjent = inst.reduce((a, x) => a + x.sum, 0);
    typer.push({ navn: t.navn, sum: Math.round(t.sum), institusjoner: inst.slice(0, 60), resten: Math.max(0, Math.round(t.sum) - inst.slice(0, 60).reduce((a, x) => a + x.sum, 0)), dekket: t.sum ? kjent / t.sum : 0 });
  }
  sektorer.push({ navn: s.navn, sum: Math.round(s.sum), typer });
}
const sum = sektorer.reduce((a, s) => a + s.sum, 0);
if (Math.abs(sum - top.total) / top.total > 0.001) throw new Error(`Sektorene summerer til ${sum}, totalen er ${top.total}`);
writeFileSync(join(ROOT, `data/seed/forskning-${aar}.json`), JSON.stringify({
  aar, hentet: new Date().toISOString().slice(0, 10), total: Math.round(top.total),
  kilde: { tittel: `Forskningsrådet: Prosjektbanken, bevilgninger fordelt på organisasjon i ${aar}`, url: `https://prosjektbanken.forskningsradet.no/explore/statistics?Kilde=FORISS&distribution=Organisasjon&Ar=${aar}`, data: B },
  sektorer,
}) + '\n');
console.log(`forskning-${aar}.json: ${Math.round(top.total / 1e6)} mill kr, ${sektorer.length} sektorer`);

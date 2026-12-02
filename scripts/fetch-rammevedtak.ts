// Regjeringens og partienes forslag til rammevedtak for neste års budsjett, fra finansinnstillingen
// (Innst. 2 S, kapittel 3.2 «Oversikt over partienes forslag til rammevedtak»). Lagres i data/seed/rammevedtak.json.
// Bruk: node scripts/fetch-rammevedtak.ts 2027
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const aar = Number(process.argv[2] ?? new Date().getFullYear() + 1);
const sesjon = `${aar - 1}-${aar}`, kort = `${String(aar - 1)}${String(aar).slice(2)}`;
const url = `https://www.stortinget.no/no/Saker-og-publikasjoner/Publikasjoner/Innstillinger/Stortinget/${sesjon}/inns-${kort}-002s/?m=2`;
const res = await fetch(url, { headers: { 'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)' } });
if (!res.ok) throw new Error(`Innst. 2 S: HTTP ${res.status}`);
const html = await res.text();
const tekst = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/\s+/g, ' ').trim();
const tittel = 'Oversikt over partienes forslag til rammevedtak';
const start = html.indexOf(tittel, html.indexOf(tittel) + 1);
if (start < 0) throw new Error('Fant ikke kapitlet om partienes forslag til rammevedtak');
const tabell = html.slice(start).match(/<table[\s\S]*?<\/table>/)?.[0];
if (!tabell) throw new Error('Fant ikke tabellen');
const rader = [...tabell.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((c) => tekst(c[0])));
const hode = rader[0];
if (hode[3] !== `Prop. 1 S (${aar - 1}-${aar})`) throw new Error(`Uventet kolonne: ${hode[3]}`);
const partier = hode.slice(4);
// «21 192 972 (+23 849)» → 21192972 (i 1 000 kr)
const tall = (s: string) => { const m = s.match(/^(-?[\d ]+)/); if (!m) throw new Error(`Ikke et tall: «${s}»`); return Number(m[1].replace(/ /g, '')) * 1000; };
let komite = '';
const omrader: { nr: number; navn: string; komite: string; regjeringen: number; partier: Record<string, number> }[] = [];
let sum: { navn: string; regjeringen: number; partier: Record<string, number> } | null = null;
for (const r of rader.slice(1)) {
  if (r.length < hode.length) continue;
  if (r[0]) komite = r[0];
  const verdier = Object.fromEntries(partier.map((p, i) => [p, tall(r[4 + i])]));
  if (r[1]) omrader.push({ nr: Number(r[1]), navn: r[2], komite, regjeringen: tall(r[3]), partier: verdier });
  else sum = { navn: r[2], regjeringen: tall(r[3]), partier: verdier };
}
if (omrader.length < 20 || !sum) throw new Error(`Fant bare ${omrader.length} rammeområder`);
// Kontroll: summen av områdene skal stemme med summeringslinjen i tabellen
const kontroll = omrader.reduce((a, o) => a + o.regjeringen, 0);
if (Math.abs(kontroll - sum.regjeringen) > 1e6) throw new Error(`Summen stemmer ikke: ${kontroll} mot ${sum.regjeringen}`);
for (const p of partier) { const s = omrader.reduce((a, o) => a + o.partier[p], 0); if (Math.abs(s - sum.partier[p]) > 1e6) throw new Error(`Summen for ${p} stemmer ikke`); }
// Hvor langt saken har kommet i Stortinget (data.stortinget.no): når komiteen avga innstillingen, og når den skal behandles
const sakId = html.match(/Saker\/Sak\/\?p=(\d+)/)?.[1];
let behandling: { sak: string; avgitt: string | null; plenum: string | null } | null = null;
if (sakId) {
  const sr = await fetch(`https://data.stortinget.no/eksport/sak?sakid=${sakId}&format=json`);
  if (sr.ok) {
    const d: any = await sr.json();
    const hendelser = (d.saksgang?.saksgang_steg_liste ?? []).flatMap((st: any) => st.saksgang_hendelse_liste ?? []);
    const dato = (id: string) => { const h = hendelser.find((x: any) => x.id === id && !String(x.dato).startsWith('01.01.0001')); if (!h) return null; const [dd, mm, yy] = String(h.dato).slice(0, 10).split('.'); return `${yy}-${mm}-${dd}`; };
    behandling = { sak: `https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${sakId}`, avgitt: dato('AVGITT'), plenum: dato('PLBEHS') };
  }
}
const ut = { aar, behandling, kilde: { tittel: `Stortinget: Innst. 2 S (${sesjon}), kap. 3.2 «${tittel}»`, url, hentet: new Date().toISOString().slice(0, 10) }, partier, omrader, sum };
writeFileSync(join(ROOT, 'data/seed/rammevedtak.json'), JSON.stringify(ut, null, 1) + '\n');
console.log(`rammevedtak.json: ${omrader.length} rammeområder, ${partier.length} forslag i tillegg til regjeringens.`);

// Forhåndsvisning for delte lenker. GitHub Pages har ingen ruting, så /folg-pengene/forsvar gir 404.html, og
// lenkeforhåndsvisninger (Slack, Facebook, LinkedIn, Messenger) kjører ikke JavaScript. Derfor lager vi én HTML-fil
// per sti, med tittel og beskrivelse for noden. Innholdet ellers er det samme som index.html, så appen starter som før.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { lagSti, type StiNode } from '../src/sti.ts';
import { fmtKr, esc } from '../src/format.ts';
import { leadHtml } from '../src/lead.ts';

const DIST = join(import.meta.dirname, '..', 'dist');
const G = JSON.parse(readFileSync(join(DIST, 'data', 'graph.json'), 'utf8'));
// Innledningen med tallet per innbygger og årsvelgeren skrives inn i HTML-en, så de ikke endrer seg når dataene er lastet
const html = readFileSync(join(DIST, 'index.html'), 'utf8').replace(/(<p id="lead" class="lead">)[^<]*(<\/p>)/, (_, a, b) => a + leadHtml(G) + b)
  // Årsvelgeren får året før skriptet fyller den, så raden ikke endrer bredde
  .replace('<select id="aar" aria-label="Budsjettår"></select>', `<select id="aar" aria-label="Budsjettår"><option>${G.meta.aar} (vedtatt budsjett)</option></select>`);
if (!html.includes(leadHtml(G))) throw new Error('Fant ikke innledningen (#lead) i index.html');
writeFileSync(join(DIST, 'index.html'), html);
const SITE = html.match(/property="og:image" content="([^"]*\/)og\.png"/)?.[1];
if (!SITE) throw new Error('Fant ikke nettstedets adresse i og:image');

type N = StiNode & { belop?: number; orgType?: string };
const byId = new Map<string, N>(Object.values<N>(G.noder).map((n) => [n.id, n]));
const outF = new Map<string, { fra: string; til: string; belop: number }[]>(), inF = new Map<string, { fra: string; til: string; belop: number }[]>();
for (const f of G.flyt) { (outF.get(f.fra) ?? outF.set(f.fra, []).get(f.fra)!).push(f); (inF.get(f.til) ?? inF.set(f.til, []).get(f.til)!).push(f); }
for (const a of [outF, inF]) for (const l of a.values()) l.sort((x, y) => y.belop - x.belop); // samme rekkefølge som i appen, så stiene blir like
const sti = lagSti(byId, outF, inF, G.relasjoner);
const sum = (l?: { belop: number }[]) => (l ?? []).reduce((s, f) => s + f.belop, 0);
const verdi = (n: N) => n.belop ?? Math.max(sum(inF.get(n.id)), sum(outF.get(n.id)));
const AAR = G.meta.aar;

const sett = (h: string, re: RegExp, ny: string) => { if (!re.test(h)) throw new Error('Fant ikke ' + re); return h.replace(re, ny); };
function side(rel: string, tittel: string, ogTittel: string, beskr: string) {
  let h = html;
  // Fast <base> før alt annet: nettleseren forhåndslaster skript og data før skriptet som setter <base> har kjørt,
  // og uten denne ble /folg-pengene/assets/… hentet forgjeves (404) på hver delt lenke
  h = sett(h, /<meta charset="[^"]*">/i, `$&<base href="${new URL(SITE!).pathname}">`);
  h = sett(h, /<title>[^<]*<\/title>/, `<title>${esc(tittel)}</title>`);
  h = sett(h, /(<meta property="og:title" content=")[^"]*/, `$1${esc(ogTittel)}`);
  h = sett(h, /(<meta property="og:description" content=")[^"]*/, `$1${esc(beskr)}`);
  h = sett(h, /(<meta name="description" content=")[^"]*/, `$1${esc(beskr)}`);
  h = h.replace('<meta property="og:type"', `<meta property="og:url" content="${esc(SITE + rel)}">\n<meta property="og:type"`);
  const dir = join(DIST, ...rel.split('/'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), h);
  // Også /sti.html: GitHub Pages kan svare på /sti med sti.html uten omdirigering til /sti/
  writeFileSync(dir + '.html', h);
}

let antall = 0;
for (const n of byId.values()) {
  if (n.id === 'statskassen' || n.synth) continue;
  const s = sti.nodeSti(n.id);
  if (!s) continue;
  const v = verdi(n), navn = n.kort ?? n.navn, vis = n.type === 'post' && n.kort ? n.kort : n.navn;
  const rel = (n.type === 'prosjekt' ? 'prosjekt/' + sti.nslug(n) : 'folg-pengene/' + s.join('/'));
  const beskr = n.type === 'prosjekt'
    ? `${n.navn}: kostnadsramme, endringer over tid og hvem som har fått kontraktene. Med kilde på hvert tall.`
    : n.side === 'inn'
      ? `${vis}: ${fmtKr(v)} inn til staten i ${AAR}. Se hvor pengene kommer fra, med kilde og utregning på hvert tall.`
      : `${vis}: ${fmtKr(v)} i statsbudsjettet for ${AAR}. Følg pengene videre til hvem som får dem, med kilde og utregning på hvert tall.`;
  side(rel, `${vis} – Skatteflyt`, n.type === 'prosjekt' || !v ? navn : `${navn}: ${fmtKr(v)}`, beskr);
  antall++;
}
side('effektivitet', 'Effektivitet og avvik – Skatteflyt', 'Effektivitet og avvik i statsbudsjettet',
  'Hvor brukes pengene annerledes enn planlagt? Kostnadsvekst, budsjettavvik og revisjonsfunn, med kilde og utregning på hvert tall.');
side('tabeller', 'Tabeller, data og metode – Skatteflyt', 'Tabeller, data og metode', 'Alle tall bak Skatteflyt, med kilder, metode og nedlasting.');
side('bistand', 'Bistand – Skatteflyt', 'Norsk bistand, avtale for avtale', 'Følg bistandspengene fra budsjettposten til organisasjonen, landet og avtalen, slik Norad publiserer dem.');
side('sammenlign', 'Sammenlign – Skatteflyt', 'Sammenlign to deler av statsbudsjettet', 'Sett to departementer, kommuner eller år side om side, med kilde på hvert tall.');
console.log(`Forhåndsvisning: ${antall + 4} sider`);

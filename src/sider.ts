import { rute } from './url.ts';
// Sidene på nettstedet. Alt ligger i én index.html, men hver <section data-page="…"> hører til én side,
// og bare siden i adressen vises. Sideadresser er #/<side>, og pengestrømmen er #/. Eldre lenker (#n-…, #lederlonn, #innsikt/…)
// sendes til siden der målet ligger, slik at delte lenker fortsatt virker.

export const SIDER: Record<string, string> = {
  budsjett: 'Hvor går skatten?',
  effektivitet: 'Effektivitet og avvik',
  data: 'Tabeller, data og metode',
  bistand: 'Bistand',
  sammenlign: 'Sammenlign',
};
/** Sider fra før forenklingen, slik at lenker som er delt fortsatt virker. */
const GAMLE: Record<string, string> = {
  forside: 'budsjett', prosjekter: 'data', innkjop: 'data', funn: 'effektivitet',
  stotte: 'data', kommune: 'data', lederlonn: 'data', metode: 'data',
};
/** Gamle sider som nå er en del av en større side: rull til seksjonen. */
const SEKSJON: Record<string, string> = { prosjekter: 'prosjekter', innkjop: 'innkjop', funn: 'funn', stotte: 'stotte', kommune: 'kommune', lederlonn: 'lederlonn', metode: 'metode' };

let side = '';
let nodeTittel = '';
const lyttere: ((side: string) => void)[] = [];

/** Hvilken side en adresse (uten #) hører til. null betyr at målet ikke finnes, og at vi blir der vi er. */
export function sideFor(h: string): string | null {
  if (h === '' || h === '/') return 'budsjett';
  if (h.startsWith('/')) { const p = h.slice(1).split(/[/?]/)[0]; return p in SIDER ? p : GAMLE[p] ?? 'budsjett'; }
  if (/^[npo]-/.test(h)) return 'budsjett';
  if (h.startsWith('innsikt/') || h.startsWith('s-') || h.startsWith('metode-')) return 'effektivitet'; // metode-<type> bygges av avvik.ts etter første visning
  if (h === 'b' || h.startsWith('b/')) return 'bistand';
  const el = document.getElementById(h);
  return el?.closest<HTMLElement>('[data-page]')?.dataset.page?.split(' ')[0] ?? null;
}

export const aktivSide = () => side;
/** Kalles når en ny side vises, for eksempel for å tegne en graf som trenger bredden sin. */
export const naarSideVises = (f: (side: string) => void) => { lyttere.push(f); };
/** Tittelen for noden som vises i pengestrømmen, brukt når du går tilbake til budsjettsiden. */
export const settNodeTittel = (t: string) => {
  nodeTittel = t;
  if (side !== 'budsjett') return;
  document.title = t;
  // Skjermlesere får en kort melding om hva som vises, i stedet for å lese opp hele panelet
  const m = document.getElementById('melding');
  if (m) m.textContent = 'Viser ' + t.replace(/ – Skatteflyt$/, '');
};

const forside = (h: string) => !h || h === '/' || h === 'n-statskassen' || h === '/budsjett';

function vis() {
  const h = rute();
  if (forside(h)) document.body.classList.remove('dyplenke');
  const ny = sideFor(h) ?? (side || 'budsjett');
  const endret = ny !== side;
  side = ny;
  document.body.dataset.side = ny;
  document.querySelectorAll<HTMLElement>('main [data-page]').forEach((s) => s.classList.toggle('skjult', !s.dataset.page!.split(' ').includes(ny)));
  document.querySelectorAll<HTMLAnchorElement>('.toc a').forEach((a) => {
    const as = sideFor(a.hash.slice(1));
    const on = as === ny || (ny === 'bistand' && as === 'budsjett'); // bistandssporet er en del av «Følg pengene»
    a.toggleAttribute('aria-current', on);
    if (on) a.setAttribute('aria-current', 'page');
    if (on && endret) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  document.title = ny === 'budsjett' ? nodeTittel || 'Skatteflyt – hvor går skatten?' : `${SIDER[ny]} – Skatteflyt`;
  if (endret) lyttere.forEach((f) => f(ny));
  // Rull: til målet når adressen peker på noe på siden, ellers til toppen ved sidebytte
  const gammel = h.startsWith('/') ? SEKSJON[h.slice(1)] : undefined;
  const el = gammel ? document.getElementById(gammel) : h && !h.startsWith('/') && !/^[npo]-/.test(h) && !h.startsWith('innsikt/') ? document.getElementById(h) : null;
  // En delt lenke til et funn får funnet som tittel, så fanen og bokmerket sier hva det er
  const funn = el?.closest('.hf');
  if (funn) document.title = `${funn.querySelector('.hft')?.textContent ?? ''} – Skatteflyt`;
  if (el) { if (el.hidden && el.tagName === 'SECTION') el.hidden = false; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); }
  else if (endret) scrollTo(0, 0);
}

export function setupSider() {
  // Skjul lenker til sider som ikke finnes i denne versjonen (for eksempel bistand før den er lagt til)
  document.querySelectorAll<HTMLElement>('[data-krever]').forEach((x) => { x.hidden = !document.querySelector(`main [data-page~="${x.dataset.krever}"]`); });
  addEventListener('hashchange', vis);
  // Åpnet fra en delt lenke rett til en node eller et funn: kort topp, så målet synes uten å rulle. Forsiden får hele innledningen igjen.
  if (!forside(rute())) document.body.classList.add('dyplenke');
  vis();
}

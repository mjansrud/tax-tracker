// Sidene på nettstedet. Alt ligger i én index.html, men hver <section data-page="…"> hører til én side,
// og bare siden i adressen vises. Sideadresser er #/<side>. Eldre lenker (#n-…, #lederlonn, #innsikt/…)
// sendes til siden der målet ligger, slik at delte lenker fortsatt virker.

export const SIDER: Record<string, string> = {
  forside: 'Hvor går skatten?',
  budsjett: 'Budsjettet',
  prosjekter: 'Store prosjekter',
  innkjop: 'Innkjøp og konsulenter',
  stotte: 'Støtte til selskaper',
  bistand: 'Bistand',
  kommune: 'Din kommune',
  lederlonn: 'Lederlønn',
  funn: 'Funn og signaler',
  metode: 'Data og metode',
};

let side = '';
let nodeTittel = '';
const lyttere: ((side: string) => void)[] = [];

/** Hvilken side en adresse (uten #) hører til. null betyr at målet ikke finnes, og at vi blir der vi er. */
export function sideFor(h: string): string | null {
  if (h === '' || h === '/') return 'forside';
  if (h.startsWith('/')) { const p = h.slice(1).split(/[/?]/)[0]; return p in SIDER ? p : 'forside'; }
  if (/^[npo]-/.test(h)) return 'budsjett';
  if (h.startsWith('innsikt/')) return 'funn';
  if (h.startsWith('s-')) return 'forside';
  if (h === 'b' || h.startsWith('b/')) return 'bistand';
  const el = document.getElementById(h);
  return el?.closest<HTMLElement>('[data-page]')?.dataset.page?.split(' ')[0] ?? null;
}

export const aktivSide = () => side;
/** Kalles når en ny side vises, for eksempel for å tegne en graf som trenger bredden sin. */
export const naarSideVises = (f: (side: string) => void) => { lyttere.push(f); };
/** Tittelen for noden som vises i pengestrømmen, brukt når du går tilbake til budsjettsiden. */
export const settNodeTittel = (t: string) => { nodeTittel = t; if (side === 'budsjett') document.title = t; };

function vis() {
  const h = decodeURIComponent(location.hash.slice(1));
  const ny = sideFor(h) ?? (side || 'forside');
  const endret = ny !== side;
  side = ny;
  document.body.dataset.side = ny;
  document.querySelectorAll<HTMLElement>('main [data-page]').forEach((s) => s.classList.toggle('skjult', !s.dataset.page!.split(' ').includes(ny)));
  document.querySelectorAll<HTMLAnchorElement>('.toc a').forEach((a) => {
    const on = sideFor(a.hash.slice(1)) === ny;
    a.toggleAttribute('aria-current', on);
    if (on) a.setAttribute('aria-current', 'page');
    if (on && endret) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  document.title = ny === 'budsjett' && nodeTittel ? nodeTittel : ny === 'forside' ? 'Skatteflyt – hvor går skatten?' : `${SIDER[ny]} – Skatteflyt`;
  if (endret) lyttere.forEach((f) => f(ny));
  // Rull: til målet når adressen peker på noe på siden, ellers til toppen ved sidebytte
  const el = h && !h.startsWith('/') && !/^[npo]-/.test(h) && !h.startsWith('innsikt/') ? document.getElementById(h) : null;
  if (el) { if (el.hidden && el.tagName === 'SECTION') el.hidden = false; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); }
  else if (endret) scrollTo(0, 0);
}

export function setupSider() {
  // Skjul lenker til sider som ikke finnes i denne versjonen (for eksempel bistand før den er lagt til)
  document.querySelectorAll<HTMLElement>('[data-krever]').forEach((x) => { x.hidden = !document.querySelector(`main [data-page~="${x.dataset.krever}"]`); });
  addEventListener('hashchange', vis);
  vis();
}

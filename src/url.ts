// Lesbare adresser. Internt bruker appen fortsatt korte ruter (n-post-2655-70, o-<orgnr>, /effektivitet, innsikt/<id>,
// b/…), men adressefeltet viser lesbare stier som /folg-pengene/arbeid-og-sosial/folketrygden/uforetrygd og
// /mottaker/norsk-rikskringkasting. Gamle #-lenker gjøres om til lesbare adresser når siden åpnes.
// GitHub Pages har ingen ruting, så 404.html er en kopi av index.html, og <base> settes i index.html.

/** Gjør et navn om til en adressedel: små bokstaver, æøå til ae/o/a, bindestrek mellom ordene. */
export const slugify = (s: string) => s.toLowerCase().replace(/æ/g, 'ae').replace(/[øö]/g, 'o').replace(/[åä]/g, 'a').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'x';

export interface Resolver {
  /** Stien for en node, for eksempel ['arbeid-og-sosial', 'folketrygden', 'uforetrygd']. */
  nodeSti(id: string): string[] | null;
  /** Noden for en sti. Tåler gamle eller ufullstendige stier. */
  nodeFra(seg: string[]): string | null;
  prosjektSlug(id: string): string | null;
  prosjektFra(slug: string): string | null;
  orgSlug(orgnr: string): string | null;
  /** Hvilken side en seksjon (anker) ligger på: 'budsjett', 'effektivitet', 'data' … */
  sideFor(anker: string): string | null;
}
let R: Resolver | null = null;
const SIDE_STI: Record<string, string> = { effektivitet: 'effektivitet', data: 'tabeller', bistand: 'bistand', budsjett: '' };
/** Sider fra før forenklingen: hvor innholdet ligger nå. */
const GAMLE: Record<string, string> = { prosjekter: 'tabeller#prosjekter', innkjop: 'tabeller#innkjop', funn: 'effektivitet#funn', slosing: 'effektivitet',
  stotte: 'tabeller#stotte', kommune: 'tabeller#kommune', lederlonn: 'tabeller#lederlonn', metode: 'tabeller#metode' };

const rot = () => new URL(document.baseURI).pathname;
const rel = () => { const p = location.pathname, r = rot(); return decodeURIComponent(p.startsWith(r) ? p.slice(r.length) : p.replace(/^\//, '')).replace(/\/+$/, ''); };

/** Den lesbare adressen (relativ til roten) for en intern rute. */
export function pen(r: string): string {
  if (!r || r === 'n-statskassen' || r === '/' || r === '/budsjett' || r === '/forside') return '';
  if (r.startsWith('n-')) { const s = R?.nodeSti(r.slice(2)); return s ? 'folg-pengene/' + s.join('/') : '#' + r; }
  if (r.startsWith('p-')) { const s = R?.prosjektSlug(r.slice(2)); return s ? 'prosjekt/' + s : '#' + r; }
  if (r.startsWith('o-')) { const nr = r.slice(2); return 'mottaker/' + (R?.orgSlug(nr) ?? nr); }
  if (r.startsWith('innsikt/')) return 'effektivitet/funn/' + r.slice(8);
  if (r === '/sammenlign' || r.startsWith('/sammenlign/')) return r.slice(1);
  if (r === 'b') return 'bistand';
  if (r.startsWith('b/')) return 'bistand/' + r.slice(2);
  if (/^\/effektivitet\/[a-z-]+(\/[a-z0-9-]+)?$/.test(r)) return r.slice(1); // en type avvik: /effektivitet/konsulenter, /effektivitet/mottakere/hoy-lonn, /effektivitet/etat/forsvarsmateriell
  if (r.startsWith('/')) { const p = r.slice(1); return p in SIDE_STI ? SIDE_STI[p] : GAMLE[p] ?? '#' + r; }
  // Anker på en side: /side#anker
  const side = R?.sideFor(r);
  return side && side in SIDE_STI ? `${SIDE_STI[side]}#${r}` : '#' + r;
}

/** Intern rute for adressen i adressefeltet (uten #). */
export function rute(): string {
  const h = decodeURIComponent(location.hash.slice(1));
  const s = rel().split('/').filter(Boolean);
  if (h && (!s.length || !/^(effektivitet|tabeller|bistand)$/.test(s[0]) || s.length > 1)) return h;
  if (!s.length) return h;
  const [a, ...b] = s;
  if (a === 'folg-pengene') return b.length ? 'n-' + (R?.nodeFra(b) ?? 'statskassen') : '';
  if (a === 'prosjekt' && b[0]) { const id = R?.prosjektFra(b[0]); return id ? 'p-' + id : ''; }
  if (a === 'mottaker' && b[0]) { const m = b[0].match(/(\d{9})$/); return 'o-' + (m ? m[1] : 'slug:' + b[0]); }
  if (a === 'effektivitet') return b[0] === 'funn' && b[1] ? 'innsikt/' + b[1] : h || (b[0] ? '/effektivitet/' + b.slice(0, 2).join('/') : '/effektivitet');
  if (a === 'tabeller') return h || '/data';
  if (a === 'bistand') return b.length ? 'b/' + b.join('/') : 'b';
  if (a === 'sammenlign') return '/sammenlign' + (b.length ? '/' + b.join('/') : '');
  return h;
}

const meld = () => dispatchEvent(new HashChangeEvent('hashchange'));
/** Adressen for en rute, med spørringen (for eksempel ?ar=2024) beholdt. */
const full = (r: string) => {
  const p = pen(r), i = p.indexOf('#'), q = new URLSearchParams(location.search);
  if (r !== rute()) for (const k of ['fordelt', 'videre', 'fylke', 'alder', 'kjonn']) q.delete(k); // fordelingen og gruppene gjelder bare noden de ble valgt på
  const sq = q.toString();
  return rot() + (i < 0 ? p : p.slice(0, i)) + (sq ? '?' + sq : '') + (i < 0 ? '' : p.slice(i));
};
const skriv = (r: string, push: boolean) => {
  const url = full(r);
  if (url === location.pathname + location.search + location.hash) return false;
  history[push ? 'pushState' : 'replaceState'](null, '', url);
  return true;
};

/** Gå til en intern rute og vis den lesbare adressen. */
export function nav(r: string) { skriv(r, true); meld(); }

/** Full lenke til en intern rute, til deling. */
export const lenke = (r: string) => location.origin + full(r);

/** Kalles når dataene er lest inn: gamle #-adresser gjøres lesbare, og lenker og tilbakeknappen fanges opp. */
export function setupUrl(res: Resolver) {
  R = res;
  const h = location.hash.slice(1);
  if (h && !rel()) skriv(h, false);
  addEventListener('popstate', meld);
  // Gamle #-lenker som noen skriver inn eller åpner, gjøres lesbare (den interne ruten er den samme)
  addEventListener('hashchange', () => { const x = location.hash.slice(1); if (x && pen(x) !== '#' + x && !rel()) skriv(x, false); }, true);
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!a || a.hasAttribute('download')) return;
    e.preventDefault();
    nav(decodeURIComponent(a.getAttribute('href')!.slice(1)));
  });
}

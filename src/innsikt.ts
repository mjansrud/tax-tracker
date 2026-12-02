// «Funn fra analysene»: innsikt fra analyse/-laget (data/innsikt/*.json), med metode, forbehold,
// vinkler for presse og nedlasting av dataene bak hvert tall. Stabile lenker: #innsikt/<id>.
import { esc, fmtKr } from './format.ts';
import { rute } from './url.ts';

interface Tall { verdi: number; enhet: string; tekst: string }
interface Kort { id: string; tema: string; tittel: string; tall: Tall; ingress: string; fil: string; csv?: string; skript?: string }
interface Kilde { tittel: string; url: string; lisens?: string; tabell?: string; hentet?: string }

const REPO = 'https://github.com/mjansrud/tax-tracker/blob/main/';
const url = (p: string) => new URL(p.replace(/^data\//, 'data/'), document.baseURI).href;
const nf = (x: number, d = 1) => x.toLocaleString('nb-NO', { maximumFractionDigits: d });

function big(t: Tall) {
  if (t.enhet === 'kr') return `${fmtKr(t.verdi)} kr`;
  if (t.enhet === '%') return `${nf(t.verdi)} %`;
  return nf(t.verdi, 0);
}

function table(rows: Record<string, unknown>[], title?: string) {
  if (!rows?.length) return '';
  const cols = Object.keys(rows[0]);
  const num = (v: unknown) => typeof v === 'number' || /^[\d\s ,.%−-]+(mrd|mill|kr|%)?\.?$/.test(String(v));
  return `${title ? `<h4>${esc(title)}</h4>` : ''}<div class="scroll"><table class="ptable itab"><thead><tr>${cols.map((c) => `<th${num(rows[0][c]) ? ' class="num"' : ''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td${num(r[c]) ? ' class="num"' : ''}>${esc(typeof r[c] === 'number' ? (r[c] as number).toLocaleString('nb-NO') : r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const ul = (xs?: string[]) => (xs?.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

/** Liten søylegraf for den første serien i kroner (eller den første tallserien). */
function chart(serie: any) {
  if (!serie?.aar?.length) return '';
  const keys = Object.keys(serie).filter((k) => k !== 'aar' && Array.isArray(serie[k]) && serie[k].length === serie.aar.length && serie[k].every((v: unknown) => typeof v === 'number'));
  const k = keys.find((x) => /_kr$/.test(x)) ?? keys[0];
  if (!k) return '';
  const v: number[] = serie[k], max = Math.max(...v);
  const lab = k.replace(/_kr$/, '').replace(/_/g, ' ').replace(/faste (\d{4})/, 'i faste $1-kroner');
  const f = (x: number) => (/_kr$/.test(k) ? fmtKr(x) : nf(x));
  return `<h4>Utvikling: ${esc(lab)}</h4><div class="hist">${v.map((x, i) => `<div><i style="height:${Math.max(2, (x / max) * 54)}px"></i><span>${esc(f(x))}</span><b>${serie.aar[i]}</b></div>`).join('')}</div>`;
}

function detail(d: any) {
  const tabs = Object.keys(d).filter((k) => /^tabell(_|$)/.test(k) && !k.endsWith('_tittel') && Array.isArray(d[k]));
  const ks: Kilde[] = d.kilder ?? [];
  return `
    ${d.hvorfor_viktig ? `<h4>Hvorfor det er viktig</h4><p>${esc(d.hvorfor_viktig)}</p>` : ''}
    ${chart(d.serie)}
    ${tabs.map((k) => table(d[k], d[`${k}_tittel`])).join('')}
    ${d.legitime_forklaringer?.length ? `<h4>Kan ha en god grunn</h4>${ul(d.legitime_forklaringer)}` : ''}
    ${d.forbehold?.length ? `<h4>Forbehold</h4>${ul(d.forbehold)}` : ''}
    ${d.metode ? `<h4>Slik er tallet beregnet</h4><p>${esc(d.metode)}</p>` : ''}
    ${d.etterprov ? `<h4>Etterprøv selv</h4><p>${esc(d.etterprov)}</p>` : ''}
    ${d.vinkler_for_presse?.length ? `<h4>Spørsmål å stille</h4>${ul(d.vinkler_for_presse)}` : ''}
    ${ks.length ? `<h4>Kilder</h4><ul>${ks.map((k) => `<li><a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>${k.tabell ? `, ${esc(k.tabell)}` : ''}${k.hentet ? `. Hentet ${esc(k.hentet)}` : ''}${k.lisens ? `. ${esc(k.lisens)}` : ''}</li>`).join('')}</ul>` : ''}
    ${d.kontrollert ? `<p class="small">Kontrollert: ${esc(typeof d.kontrollert === 'string' ? d.kontrollert : JSON.stringify(d.kontrollert))}</p>` : ''}`;
}

function card(k: Kort) {
  const dl = [`<a href="${esc(url(k.fil))}" download>Data (JSON)</a>`, k.csv ? `<a href="${esc(url(k.csv))}" download>Tabell (CSV)</a>` : '', k.skript ? `<a href="${esc(REPO + k.skript)}" rel="noopener">Analyseskript</a>` : ''].filter(Boolean).join(' · ');
  return `<article class="ins" id="innsikt/${esc(k.id)}" data-fil="${esc(k.fil)}">
    <p class="stag">${esc(k.tema)}</p>
    <p class="sbig">${esc(big(k.tall))}</p>
    <h3>${esc(k.tittel)}</h3>
    <p class="sscale">${esc(k.ingress)}</p>
    <details class="calc idet"><summary>Metode, forbehold og tabeller</summary><div class="ibody"><p class="sub">Laster …</p></div></details>
    <div class="sfoot"><span class="idl">${dl}</span><button class="share" data-share="innsikt/${esc(k.id)}" aria-label="Del dette funnet">Del</button></div>
  </article>`;
}

async function open(el: HTMLElement) {
  const body = el.querySelector('.ibody')!;
  if (body.getAttribute('data-ok')) return;
  try {
    const r = await fetch(url(el.dataset.fil!));
    if (!r.ok) throw new Error(String(r.status));
    body.innerHTML = detail(await r.json());
    body.setAttribute('data-ok', '1');
  } catch { body.innerHTML = '<p class="sub">Fant ikke detaljene. Prøv igjen senere.</p>'; }
}

/** Åpner og ruller til funnet når adressen er #innsikt/<id>. */
function fromHash() {
  const h = rute();
  if (!h.startsWith('innsikt/')) return;
  const el = document.getElementById(h);
  if (!el) return;
  // Analysene ligger inni «Slik er det beregnet» på effektivitetssiden
  el.closest<HTMLDetailsElement>('details.beregnet')?.setAttribute('open', '');
  const d = el.querySelector('details')!; d.open = true; open(el);
  const t = el.querySelector('h3')?.textContent; if (t) document.title = `${t} – Skatteflyt`;
  el.scrollIntoView({ block: 'start' });
}

export async function setupInnsikt() {
  const sec = document.getElementById('innsikt')!;
  try {
    const r = await fetch(url('data/innsikt/index.json'));
    if (!r.ok) throw new Error(String(r.status));
    const idx = await r.json();
    const funn: Kort[] = idx.funn ?? [];
    if (!funn.length) throw new Error('tom');
    document.getElementById('inscards')!.innerHTML = funn.map(card).join('');
    sec.hidden = false;
    sec.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.open && d.classList.contains('idet')) open(d.closest('.ins') as HTMLElement); }, true);
    addEventListener('hashchange', fromHash);
    fromHash();
  } catch { sec.hidden = true; }
}

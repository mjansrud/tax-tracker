// Budsjettet for neste år: regjeringens forslag og partienes forslag til rammevedtak, per rammeområde.
// Data fra finansinnstillingen (Innst. 2 S), hentet med scripts/fetch-rammevedtak.ts.
import R from '../data/seed/rammevedtak.json';
import { fmtKr, esc } from './format.ts';

/** Partinavnene slik innstillingen skriver dem, skrevet ut for lesere som ikke kan forkortelsene. */
const NAVN: Record<string, string> = {
  'A, SV (subsidiært), Sp og R': 'Ap, SV (subsidiært), Sp og Rødt', FrP: 'Fremskrittspartiet', H: 'Høyre', SV: 'SV', MDG: 'MDG', KrF: 'KrF', V: 'Venstre',
};
export const partiNavn = (p: string) => NAVN[p] ?? p;
const avvik = (d: number) => (Math.abs(d) < 5e5 ? '0' : `${d > 0 ? '+' : '−'}${fmtKr(Math.abs(d))}`);
const belop = (v: number) => (v < 0 ? '−' : '') + fmtKr(Math.abs(v));

export const forslagAar = R.aar;

const dato = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
/** Hvor saken står i Stortinget: avgitt fra finanskomiteen, og når den behandles (data.stortinget.no, hentet med tallene) */
function behandlingTekst() {
  const B = (R as { behandling?: { sak: string; avgitt: string | null; plenum: string | null } | null }).behandling;
  if (!B || (!B.avgitt && !B.plenum)) return '';
  const idag = new Date().toISOString().slice(0, 10);
  const deler = [B.avgitt ? `Finanskomiteen avga innstillingen ${dato(B.avgitt)}.` : '',
    B.plenum ? (B.plenum > idag ? `Stortinget skal etter planen behandle den ${dato(B.plenum)}, og da vedtas rammene for ${R.aar}.` : `Stortinget behandlet den ${dato(B.plenum)}. Se vedtaket på saksiden.`) : ''];
  return `<p class="fslstatus">${deler.filter(Boolean).join(' ')} <a href="${esc(B.sak)}" rel="noopener">Saken på stortinget.no</a></p>`;
}

export function setupForslag(el: HTMLElement) {
  const P = R.partier as string[];
  let valgt = P[0];
  const tegn = () => {
    const rad = (nr: string, navn: string, komite: string, reg: number, par: number, sum = false) =>
      `<tr${sum ? ' class="sum"' : ''}><td>${nr}</td><td>${esc(navn)}${komite ? `<div class="sure">${esc(komite)}</div>` : ''}</td><td class="num">${belop(reg)}</td><td class="num">${belop(par)}</td><td class="num">${avvik(par - reg)}</td></tr>`;
    el.querySelector('#fsltab')!.innerHTML = `<thead><tr><th>Nr.</th><th>Rammeområde</th><th class="num">Regjeringen</th><th class="num">${esc(partiNavn(valgt))}</th><th class="num">Forskjell</th></tr></thead><tbody>${
      R.omrader.map((o) => rad(String(o.nr), o.navn, o.komite, o.regjeringen, (o.partier as Record<string, number>)[valgt])).join('')}${
      rad('', R.sum.navn, '', R.sum.regjeringen, (R.sum.partier as Record<string, number>)[valgt], true)}</tbody>`;
  };
  el.innerHTML = `${behandlingTekst()}
    <label class="fslvelg">Sammenlign regjeringens forslag med <select id="fslparti">${P.map((p) => `<option value="${esc(p)}">${esc(partiNavn(p))}</option>`).join('')}</select></label>
    <div class="scroll"><table class="ptable fsl" id="fsltab"></table></div>
    <details class="fslalle"><summary>Alle forslagene i én tabell (forskjell fra regjeringen)</summary>
      <div class="scroll"><table class="ptable fsl"><thead><tr><th>Rammeområde</th><th class="num">Regjeringen</th>${P.map((p) => `<th class="num">${esc(partiNavn(p))}</th>`).join('')}</tr></thead><tbody>${
        R.omrader.map((o) => `<tr><td>${o.nr}. ${esc(o.navn)}</td><td class="num">${belop(o.regjeringen)}</td>${P.map((p) => `<td class="num">${avvik((o.partier as Record<string, number>)[p] - o.regjeringen)}</td>`).join('')}</tr>`).join('')
      }<tr class="sum"><td>${esc(R.sum.navn)}</td><td class="num">${belop(R.sum.regjeringen)}</td>${P.map((p) => `<td class="num">${avvik((R.sum.partier as Record<string, number>)[p] - R.sum.regjeringen)}</td>`).join('')}</tr></tbody></table></div></details>
    <p class="small">Slik er tallene: netto rammer, altså utgifter minus inntekter i hvert område, slik finansinnstillingen oppgir dem i 1 000 kroner. Derfor står skatter, olje og utbytte med minus. Forskjell er partiets tall minus regjeringens. «Subsidiært» betyr at SV stemmer for dette forslaget hvis SVs eget forslag faller. Kilde: <a href="${esc(R.kilde.url)}" rel="noopener">${esc(R.kilde.tittel)}</a>, hentet ${esc(R.kilde.hentet.split('-').reverse().join('.'))}.</p>`;
  const sel = el.querySelector<HTMLSelectElement>('#fslparti')!;
  sel.addEventListener('change', () => { valgt = sel.value; tegn(); });
  tegn();
}

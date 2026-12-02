// Felles hjelpere for tall per innbygger, prisjustering av prosjektrammer (KPI) og delingsknappen.
// («Visste du at»-kortene ligger i src/main.ts, regnet ut per område.)
import type { Graph, Kilde } from './types.ts';
import { lenke } from './url.ts';
import { kr } from './format.ts';
import KPI from '../data/seed/kpi.json';

/** Folketallet: summen av innbyggere i alle kommunene i siste KOSTRA-år. */
export { population } from './lead.ts';
import { population } from './lead.ts';
export const perCap = (G: Graph, v: number) => v / population(G).n;
/** «2 260 kr per innbygger» */
export const perCapTxt = (G: Graph, v: number) => {
  const p = perCap(G, v);
  if (p < 1) return 'under 1 kr per innbygger'; // «0 kr» for små mottakere så ut som ingenting
  return `${kr(p >= 1e5 ? Math.round(p / 1000) * 1000 : p >= 1000 ? Math.round(p / 10) * 10 : p)} per innbygger`;
};

export const KPI_KILDE: Kilde = KPI.kilde;
export const KPI_AAR = KPI.aar as Record<string, number>;
const KPI_LAST = Object.keys(KPI.aar).sort().at(-1)!;
const kpi = (y: string) => (KPI.aar as Record<string, number>)[y];
/** «2018-kr» → 2018, «1.7.2023» → 2023, «Q4 2023-kr» → 2023. Løpende kroner gir null. */
export function priceYear(s: string): string | null {
  const m = /(\d{4})-kr|1\.7\.(\d{4})|(?:^|\s)(\d{4})$/.exec(String(s ?? ''));
  const y = m && (m[1] ?? m[2] ?? m[3]);
  return y && kpi(y) ? y : null;
}

/** Prosjekter der kostnadsrammen er oppgitt på minst to tidspunkt, sortert etter relativ vekst. */
export function projectGrowth(G: Graph) {
  const res: { id: string; navn: string; first: any; last: any; firstK?: Kilde; lastK?: Kilde; n: number; firstReal: number | null; realTo: string; lastNominal: boolean }[] = [];
  for (const [id, d] of Object.entries<any>(G.prosjekter ?? {})) {
    const p = d.prosjekt;
    const r = (p.rammer ?? []).filter((x: any) => x.belop_mrd != null && /kostnadsramme/i.test(x.type) && !/minus|del I|byggetrinn 2|anslag/i.test(x.type));
    const dates = [...new Set(r.map((x: any) => x.dato))];
    if (dates.length < 2) continue;
    const first = r[0], last = r[r.length - 1];
    const y0 = priceYear(first.prisniva), y1 = priceYear(last.prisniva);
    // Første ramme regnet om til prisnivået for den siste (eller siste KPI-år når den siste er i løpende kroner).
    const to = y1 ?? KPI_LAST;
    const firstReal = y0 ? first.belop_mrd * kpi(to)! / kpi(y0)! : null;
    res.push({ id, navn: p.navn, first, last, firstK: G.kilder[`${p.id}:${first.kilde}`], lastK: G.kilder[`${p.id}:${last.kilde}`], n: dates.length, firstReal, realTo: to, lastNominal: !y1 });
  }
  return res.sort((a, b) => b.last.belop_mrd / (b.firstReal ?? b.first.belop_mrd) - a.last.belop_mrd / (a.firstReal ?? a.first.belop_mrd));
}

export function setupShare() {
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest('[data-share]') as HTMLButtonElement | null;
    if (!b) return;
    const url = lenke(b.dataset.share!);
    const title = document.querySelector(`#${CSS.escape(b.dataset.share!)} h3`)?.textContent ?? document.title;
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      const t = b.textContent; b.textContent = 'Lenke kopiert'; setTimeout(() => (b.textContent = t), 1800);
    } catch { prompt('Kopier lenken', url); }
  });
}

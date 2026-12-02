// Innledningen på forsiden. Brukes både i appen (setupLead) og av scripts/build-og.ts, som skriver den inn i
// index.html ved bygging, så teksten ikke hopper når dataene er lastet.
import type { Graph, Kilde } from './types.ts';
import { kr } from './format.ts';

// Regnes ut én gang per sett med noder (perCap brukes for hvert tall i panelet)
const POP = new WeakMap<object, { n: number; kilde?: Kilde }>();
export function population(G: Graph): { n: number; kilde?: Kilde } {
  const c = POP.get(G.noder); if (c) return c;
  const r = beregnPop(G); POP.set(G.noder, r); return r;
}
function beregnPop(G: Graph): { n: number; kilde?: Kilde } {
  const n = Object.values(G.noder).filter((x) => x.orgType === 'kommune' && x.kommune?.innbyggere).reduce((s, x) => s + x.kommune!.innbyggere!, 0);
  return n > 4e6 ? { n, kilde: G.kilder.kostra } : { n: 5_600_000 };
}
/** Én setning: forbruk per innbygger og hva siden gjør */
export function leadHtml(G: Graph) {
  const per = Math.round(G.meta.forbruk / population(G).n / 1000) * 1000;
  return `Staten bruker <b>${kr(per)} per innbygger</b> i ${G.meta.aar}: følg hver krone fra statskassen til den som får den, med kilde på hvert tall.`;
}

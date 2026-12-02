// Stien til en node i «Følg pengene», for eksempel ['forsvar', 'forsvarsmateriell']. Brukes både i appen og når
// byggeskriptet lager en HTML-fil per sti med egen forhåndsvisning for delte lenker (scripts/build-og.ts).
import { slugify } from './url.ts';

export interface StiNode { id: string; navn: string; kort?: string; type: string; kap?: number; post?: number; side?: string; synth?: boolean }
interface Kant { fra: string; til: string }

export function lagSti<N extends StiNode>(byId: Map<string, N>, outF: Map<string, Kant[]>, inF: Map<string, Kant[]>, relasjoner: Kant[]) {
  const memo = new Map<string, string>();
  const nslug = (n: N) => memo.get(n.id) ?? (memo.set(n.id, slugify(n.kort ?? n.navn)), memo.get(n.id)!);
  /** Barna til en node i treet, i begge retninger (inntekter til venstre, utgifter til høyre) og prosjekter. */
  const barn = (id: string) => [...(outF.get(id) ?? []).map((f) => f.til), ...(inF.get(id) ?? []).map((f) => f.fra), ...relasjoner.filter((r) => r.fra === id).map((r) => r.til)]
    .map((x) => byId.get(x)!).filter((x) => x && !x.synth && x.id !== 'statskassen');
  /** Adressedelen for en node blant søsknene: navnet, og postnummer eller kapittel der to søsken heter det samme. */
  const segFor = (n: N, parent?: string) => {
    const s = nslug(n);
    if (!parent) return s;
    const like = barn(parent).filter((x) => nslug(x) === s);
    return like.length > 1 ? `${s}-${n.type === 'post' ? 'post-' + n.post : n.kap ? 'kap-' + n.kap : n.id}` : s;
  };
  return {
    nslug,
    nodeSti(id: string): string[] | null {
      if (!byId.has(id) || id.includes('--')) return null;
      // Kjeden oppover til statskassen: inntekter flyter inn i statskassen, utgifter ut av den
      const kjede: N[] = []; let cur: string | undefined = id; const sett = new Set<string>();
      while (cur && cur !== 'statskassen' && !sett.has(cur)) {
        sett.add(cur); const n: N = byId.get(cur)!; kjede.unshift(n);
        cur = n.side === 'inn' ? outF.get(cur)?.[0]?.til : inF.get(cur)?.[0]?.fra ?? relasjoner.find((r) => r.til === cur)?.fra;
      }
      if (cur !== 'statskassen') return null;
      return kjede.map((n, i) => segFor(n, i ? kjede[i - 1].id : 'statskassen'));
    },
    nodeFra(seg: string[]): string | null {
      let cur = 'statskassen';
      for (const s of seg) {
        const nx = barn(cur).find((n) => segFor(n, cur) === s || nslug(n) === s);
        if (!nx) { const last = seg[seg.length - 1]; return [...byId.values()].find((n) => !n.synth && nslug(n) === last)?.id ?? null; }
        cur = nx.id;
      }
      return cur;
    },
  };
}

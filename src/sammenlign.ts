// Sammenlign to noder side om side: to etater, to kommuner eller samme node i to år.
// Adresse: /sammenlign/forsvar/mot/justis-og-beredskap, og med år: /sammenlign/forsvar/2024/mot/forsvar.
// Hver side er stien fra «Følg pengene», eventuelt med et år til slutt.
import type { Graph, GNode, Flyt } from './types.ts';
import { fmtKr, pct, esc } from './format.ts';
import { rute, nav } from './url.ts';

export interface SamCtx {
  G: Graph;
  byId: Map<string, GNode>;
  outF: Map<string, Flyt[]>;
  inF: Map<string, Flyt[]>;
  baseValue: (n: GNode) => number;
  byPostgroup: (id: string) => Record<string, number>;
  PG: Record<string, [string, string, string]>;
  typeTxt: (n: GNode) => string;
  sti: (id: string) => string[] | null;
  fraSti: (seg: string[]) => string | null;
  perCapTxt: (v: number) => string;
}

interface Side { id: string | null; aar: number }
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

export function setupSammenlign(c: SamCtx) {
  const el = document.getElementById('sam');
  if (!el) return;
  const AAR = c.G.meta.aar;
  // Alle noder som har en sti i «Følg pengene», til velgeren
  let alle: { id: string; navn: string; n: string; v: number; typ: string }[] | null = null;
  const liste = () => (alle ??= [...c.byId.values()].filter((n) => !(n as { synth?: boolean }).synth && n.id !== 'statskassen' && n.type !== 'prosjekt' && c.sti(n.id))
    .map((n) => ({ id: n.id, navn: n.navn, n: norm(`${n.navn} ${n.kort ?? ''} ${n.orgType === 'kommune' ? 'kommune' : ''}`), v: c.baseValue(n), typ: c.typeTxt(n) }))
    .sort((a, b) => b.v - a.v));

  const verdi = (n: GNode, y: number): number | null => (y === AAR ? c.baseValue(n) : n.historikk?.[String(y)] ?? null);
  const aarFor = (n: GNode) => [...Object.keys(n.historikk ?? {}).map(Number), AAR].filter((y, i, a) => a.indexOf(y) === i).sort();

  const les = (): [Side, Side] => {
    const r = rute().replace(/^\/sammenlign\/?/, '');
    const [a, b] = r.split(/(?:^|\/)mot(?:\/|$)/);
    const side = (s = ''): Side => {
      const seg = s.split('/').filter(Boolean);
      let aar = AAR;
      if (seg.length && /^\d{4}$/.test(seg[seg.length - 1])) aar = Number(seg.pop());
      return { id: seg.length ? c.fraSti(seg) : null, aar };
    };
    return [side(a), side(b)];
  };
  // Kortest mulig adresse: bare siste del («bergen») når den alene finner samme node, ellers hele stien
  const del = (s: Side) => {
    if (!s.id) return '';
    const st = c.sti(s.id) ?? [], kort = st.slice(-1);
    return [...(kort.length && c.fraSti(kort) === s.id ? kort : st), ...(s.aar !== AAR ? [String(s.aar)] : [])].join('/');
  };
  const gaaTil = (a: Side, b: Side) => nav(`/sammenlign/${del(a)}/mot/${del(b)}`.replace(/\/+/g, '/').replace(/\/$/, ''));

  const kort = (s: Side, hvilken: 'a' | 'b') => {
    const n = s.id ? c.byId.get(s.id) : undefined;
    const velger = `<div class="samvelg"><label class="sr" for="sam-${hvilken}">Velg ${hvilken === 'a' ? 'første' : 'andre'}</label>
      <input id="sam-${hvilken}" data-sam="${hvilken}" autocomplete="off" placeholder="Søk etter etat, kapittel eller kommune" value="${n ? esc(n.navn) : ''}">
      <ul class="samtreff" hidden></ul></div>`;
    if (!n) return `<div class="samkort">${velger}</div>`;
    const v = verdi(n, s.aar), ys = aarFor(n), py = s.aar - 1, pv = verdi(n, py);
    const kom = n.orgType === 'kommune' && n.kommune?.innbyggere ? n.kommune.innbyggere : null;
    const pg = s.aar === AAR ? c.byPostgroup(n.id) : {};
    const pgSum = Object.values(pg).reduce((t, x) => t + x, 0);
    const barn = s.aar === AAR ? (c.outF.get(n.id) ?? []).filter((f) => f.til !== 'statskassen').slice(0, 5) : [];
    return `<div class="samkort">${velger}
      <p class="type">${esc(c.typeTxt(n))}</p>
      <h2><a href="#n-${esc(n.id)}">${esc(n.navn)}</a></h2>
      ${ys.length > 1 ? `<label class="samaar">År <select data-samaar="${hvilken}">${ys.map((y) => `<option value="${y}"${y === s.aar ? ' selected' : ''}>${y}${y === AAR ? ' (vedtatt)' : ' (saldert)'}</option>`).join('')}</select></label>` : `<p class="sub">${s.aar}</p>`}
      <p class="amount">${v === null ? '–' : fmtKr(v)}</p>
      <p class="sub">${v === null ? `Ingen tall for ${s.aar}. Kapitler og poster blir noen ganger flyttet eller får nytt nummer.` : [
        s.aar === AAR ? `${pct(v / c.G.meta.total)} av statens ${n.side === 'inn' ? 'inntekter' : 'utgifter'}` : `Saldert budsjett ${s.aar}`,
        kom ? `${Math.round(v / kom).toLocaleString('nb-NO')} kr per innbygger i kommunen (${kom.toLocaleString('nb-NO')} innbyggere)` : s.aar === AAR ? c.perCapTxt(v) : '',
        v !== null && pv ? `${v >= pv ? 'Økt' : 'Redusert'} med ${pct(Math.abs(v / pv - 1))} fra ${py}` : '',
      ].filter(Boolean).join('. ')}.</p>
      ${pgSum > 0 ? `<h3>Hvem får pengene?</h3><div class="pgbar">${Object.entries(pg).sort((x, y) => y[1] - x[1]).map(([k, x]) => `<i style="flex:${x};background:${c.PG[k]?.[2]}" title="${esc(c.PG[k]?.[0])}: ${pct(x / pgSum)}"></i>`).join('')}</div>
        <ul class="lst">${Object.entries(pg).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, x]) => `<li><span style="flex:1;color:inherit">${esc(c.PG[k]?.[0])}</span><span>${pct(x / pgSum)}</span></li>`).join('')}</ul>` : ''}
      ${barn.length ? `<h3>Største deler</h3><ul class="lst">${barn.map((f) => { const b = c.byId.get(f.til)!; return `<li><a href="#n-${esc(b.id)}" style="flex:1">${esc(b.kort ?? b.navn)}</a><span>${fmtKr(f.belop)}</span></li>`; }).join('')}</ul>` : ''}
    </div>`;
  };

  /** Én setning som sier forskjellen, uten å vurdere den. */
  const setning = (a: Side, b: Side) => {
    const na = a.id ? c.byId.get(a.id) : undefined, nb = b.id ? c.byId.get(b.id) : undefined;
    if (!na || !nb) return '';
    const va = verdi(na, a.aar), vb = verdi(nb, b.aar);
    if (!va || !vb) return '';
    const navnA = `${na.kort ?? na.navn}${a.aar !== b.aar || a.id === b.id ? ` i ${a.aar}` : ''}`, navnB = `${nb.kort ?? nb.navn}${a.aar !== b.aar || a.id === b.id ? ` i ${b.aar}` : ''}`;
    const [st, li, vs, vl, ys] = va >= vb ? [navnA, navnB, va, vb, a.aar] : [navnB, navnA, vb, va, b.aar];
    const f = vs / vl;
    const hvor = f >= 1.995 ? `${f.toLocaleString('nb-NO', { maximumFractionDigits: f >= 10 ? 0 : 1 })} ganger så mye som` : `${pct(f - 1)} mer enn`;
    const ka = na.orgType === 'kommune' ? na.kommune?.innbyggere : null, kb = nb.orgType === 'kommune' ? nb.kommune?.innbyggere : null;
    const perInnb = ka && kb ? ` Per innbygger er det ${Math.round(va / ka).toLocaleString('nb-NO')} kr mot ${Math.round(vb / kb).toLocaleString('nb-NO')} kr.` : '';
    const faste = a.aar !== b.aar ? ' Beløpene er ikke justert for prisstigning, så noe av forskjellen er prisstigning.' : '';
    return `<p class="samsetn"><b>${esc(st)}</b> ${ys < AAR ? 'hadde' : 'har'} ${fmtKr(vs)}, ${hvor} <b>${esc(li)}</b> (${fmtKr(vl)}). Forskjellen er ${fmtKr(vs - vl)}.${perInnb}${faste}</p>`;
  };

  /** KOSTRA for to kommuner: hva de bruker per innbygger på hver tjeneste. */
  const kostra = (a: Side, b: Side) => {
    const K = c.G.kostra, na = a.id ? c.byId.get(a.id) : undefined, nb = b.id ? c.byId.get(b.id) : undefined;
    const ka = na?.kommune?.kode ? K?.kommuner[na.kommune.kode] : undefined, kb = nb?.kommune?.kode ? K?.kommuner[nb.kommune.kode] : undefined;
    if (!K || !ka || !kb || na === nb) return '';
    const kr = (x: number | null) => (x === null ? '–' : Math.round(x).toLocaleString('nb-NO'));
    return `<h3>Hva kommunene bruker per innbygger (${K.aar})</h3><div class="scroll"><table class="ktab"><thead><tr><th>Kroner per innbygger</th><th class="num">${esc(na!.navn)}</th><th class="num">${esc(nb!.navn)}</th><th class="num">Typisk</th></tr></thead>
      <tbody>${K.omrader.map((o, i) => (ka.v[i] === null && kb.v[i] === null ? '' : `<tr><td>${esc(o.navn)}</td><td class="num">${kr(ka.v[i])}</td><td class="num">${kr(kb.v[i])}</td><td class="num">${kr(K.median[i])}</td></tr>`)).join('')}</tbody></table></div>
      <p class="sub">Netto driftsutgifter per innbygger. «Typisk» er kommunen i midten (medianen). Størrelse, bosetting og alderssammensetning gir store forskjeller mellom kommuner. Kilde: <a href="${esc(K.kilde.url)}" rel="noopener">${esc(K.kilde.tittel)}</a></p>`;
  };

  /** Forslag til den andre siden: søsken i treet (andre departementer, andre kommuner …), eller samme node i fjor. */
  const forslag = (a: Side) => {
    const n = a.id ? c.byId.get(a.id) : undefined;
    if (!n) return '';
    const far = n.side === 'inn' ? c.outF.get(n.id)?.[0]?.til : c.inF.get(n.id)?.[0]?.fra;
    const sosken = (far ? (n.side === 'inn' ? c.inF.get(far)?.map((f) => f.fra) : c.outF.get(far)?.map((f) => f.til)) ?? [] : [])
      .filter((x) => x !== n.id).map((x) => c.byId.get(x)!).filter((x) => x && !(x as { synth?: boolean }).synth && c.sti(x.id)).slice(0, 4);
    const ifjor = aarFor(n).includes(a.aar - 1) ? [`<a href="#/sammenlign/${del(a)}/mot/${del({ id: n.id, aar: a.aar - 1 })}">${esc(n.kort ?? n.navn)} i ${a.aar - 1}</a>`] : [];
    const l = [...ifjor, ...sosken.map((s) => `<a href="#/sammenlign/${del(a)}/mot/${del({ id: s.id, aar: a.aar })}">${esc(s.kort ?? s.navn)}</a>`)];
    return l.length ? `<p class="samfor">Forslag: ${l.join(' ')}</p>` : '';
  };

  const tegn = () => {
    if (!rute().startsWith('/sammenlign')) return;
    const [a, b] = les();
    el.innerHTML = `${setning(a, b)}${!b.id ? forslag(a) : ''}<div class="samgrid">${kort(a, 'a')}${kort(b, 'b')}</div>${kostra(a, b)}
      ${a.id && b.id ? '<p class="sub">Del adressen for å vise samme sammenligning til andre.</p>' : ''}`;
    const na = a.id ? c.byId.get(a.id) : undefined, nb = b.id ? c.byId.get(b.id) : undefined;
    // Én side mangler (åpnet fra «Sammenlign med …»): fokus i den tomme velgeren
    if (!a.id || !b.id) requestAnimationFrame(() => el.querySelector<HTMLInputElement>(`#sam-${a.id ? 'b' : 'a'}`)?.focus({ preventScroll: true }));
    document.title = na && nb ? `${na.kort ?? na.navn} mot ${nb.kort ?? nb.navn} – Skatteflyt` : 'Sammenlign – Skatteflyt';
  };

  // Velgeren: skriv, velg fra lista med mus eller piltaster
  el.addEventListener('input', (e) => {
    const inp = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sam]');
    if (!inp) return;
    const ul = inp.nextElementSibling as HTMLUListElement, t = norm(inp.value.trim()), deler = t.split(/\s+/).filter(Boolean);
    if (t.length < 2) { ul.hidden = true; return; }
    const treff = liste().filter((x) => deler.every((d) => x.n.includes(d))).sort((x, y) => Number(y.n.startsWith(t)) - Number(x.n.startsWith(t))).slice(0, 8);
    ul.innerHTML = treff.length ? treff.map((x, i) => `<li><button type="button" data-velg="${esc(x.id)}"${i === 0 ? ' class="on"' : ''}>${esc(x.navn)} <span>${esc(x.typ)} · ${fmtKr(x.v)}</span></button></li>`).join('') : '<li class="sub">Ingen treff</li>';
    ul.hidden = false;
  });
  const velg = (hvilken: string, id: string) => {
    const [a, b] = les();
    if (hvilken === 'a') gaaTil({ id, aar: AAR }, b); else gaaTil(a, { id, aar: AAR });
  };
  el.addEventListener('click', (e) => {
    const knapp = (e.target as Element).closest<HTMLButtonElement>('button[data-velg]');
    if (!knapp) return;
    velg(knapp.closest('.samvelg')!.querySelector<HTMLInputElement>('input')!.dataset.sam!, knapp.dataset.velg!);
  });
  el.addEventListener('keydown', (e) => {
    const inp = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sam]');
    if (!inp) return;
    const ul = inp.nextElementSibling as HTMLUListElement, bs = [...ul.querySelectorAll<HTMLButtonElement>('button[data-velg]')];
    const i = bs.findIndex((x) => x.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[i]?.classList.remove('on'); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]?.classList.add('on'); }
    if (e.key === 'Enter' && bs[i]) { e.preventDefault(); velg(inp.dataset.sam!, bs[i].dataset.velg!); }
    if (e.key === 'Escape') ul.hidden = true;
  });
  el.addEventListener('change', (e) => {
    const s = (e.target as Element).closest<HTMLSelectElement>('select[data-samaar]');
    if (!s) return;
    const [a, b] = les();
    if (s.dataset.samaar === 'a') a.aar = Number(s.value); else b.aar = Number(s.value);
    gaaTil(a, b);
  });

  addEventListener('hashchange', tegn);
  addEventListener('popstate', tegn);
  tegn();
  return { tegn };
}

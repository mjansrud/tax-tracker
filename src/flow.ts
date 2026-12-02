// Animert flytdiagram: kilder til venstre, valgt node i midten, mottakere til høyre.
// SVG for former og tekst (D3-overganger), canvas for pengepartiklene.
import { select, type Selection } from 'd3-selection';
import 'd3-transition';
import { easeCubicInOut } from 'd3-ease';
import { interpolateNumber } from 'd3-interpolate';
import { fmtKr } from './format.ts';
import { IKON } from './ikoner.ts';

export interface VNode { id: string; label: string; value: number; clickable: boolean; flag?: boolean; calc?: boolean; title?: string; /** Din del av skatten, for eksempel «3 700 kr», vist i fet skrift etter beløpet. */ din?: string; /** Nøkkel i IKON (src/ikoner.ts) */ icon?: string }
/** value styrer bredden på strømmen; vis er beløpet som skrives (når bredden er skalert, for eksempel kontraktsverdier over flere år) */
export interface VLink { node: VNode; value: number; vis?: number }
export interface View { center: VNode; left: VLink[]; right: VLink[] }

type P = [number, number, number, number, number, number]; // x0,a0,b0,x1,a1,b1
const ribbon = ([x0, a0, b0, x1, a1, b1]: P) => {
  const m = (x0 + x1) / 2;
  return `M${x0},${a0}C${m},${a0} ${m},${a1} ${x1},${a1}L${x1},${b1}C${m},${b1} ${m},${b0} ${x0},${b0}Z`;
};
const bez = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
};
// Bredden på en tekst i pengestrømmen (13 px Inter), målt med et lerret. Før skriften er lastet brukes reserveskriften,
// og strømmen tegnes på nytt når skriften er klar (se setupFont i Flow).
let malCtx: CanvasRenderingContext2D | null = null;
const bredde = (s: string) => {
  if (!malCtx) { malCtx = document.createElement('canvas').getContext('2d'); if (malCtx) malCtx.font = '13px Inter, sans-serif'; }
  return malCtx ? malCtx.measureText(s).width : s.length * 6.9;
};
/** Kutter teksten med … så den får plass i px. */
const cut = (s: string, px: number) => {
  if (bredde(s) <= px) return s;
  let k = s.length - 1;
  while (k > 3 && bredde(s.slice(0, k).trimEnd() + '…') > px) k--;
  return s.slice(0, k).trimEnd() + '…';
};
/** Et langt navn på to linjer, delt mellom ord, når det er plass i høyden. Ellers én linje, kuttet. */
const linjer = (s: string, px: number, plass: number): string[] => {
  if (bredde(s) <= px) return [s];
  if (plass < 46) return [cut(s, px)];
  // Siste ordgrense der første linje får plass
  let i = -1;
  for (let j = s.indexOf(' '); j > 0; j = s.indexOf(' ', j + 1)) { if (bredde(s.slice(0, j)) <= px) i = j; else break; }
  // Tre linjer når det er god plass i høyden og resten ellers ville blitt kuttet («Regionale / helseforetak / (sykehusene) ›»)
  const rest = (r: string) => (plass >= 70 && bredde(r) > px ? linjer(r, px, 46) : [r.endsWith(' ›') && bredde(r.slice(0, -2)) <= px ? r : cut(r, px)]);
  if (i > 0 && s.slice(i).trim() !== '›') return [s.slice(0, i), ...rest(s.slice(i).trim())];
  if (i > 0) return [s]; // bare «›» igjen: la det stikke litt ut heller enn å kutte navnet
  // Bare «›» stikker ut: la det heller stikke litt ut enn å dele ordet («Folketrygde-n»)
  if (s.endsWith(' ›') && bredde(s.slice(0, -2)) <= px) return [s];
  // Første ord er for langt: del det med bindestrek, helst foran et kjent ledd i sammensatte ord
  // («Arbeidsavklarings-penger»), ellers foran en konsonant og en vokal, og aldri så det står igjen under fire bokstaver
  let k = s.length - 1;
  while (k > 3 && bredde(s.slice(0, k) + '-') > px) k--;
  const ord = s.split(' ')[0], min = 4, ok = (j: number) => j >= min && ord.length - j >= min;
  const ledd = /^(penger|stønad|tjeneste|trygd|tilskudd|helse|departement|direktorat|ordning|kontor|støtte|program|utvikling|forvaltning|forsvar|skole|politi|bygg|investering|tiltak|avgift|kommune|fylke|selskap|fond)/i;
  const vokal = (c: string) => /[aeiouyæøå]/i.test(c);
  let best = -1;
  for (let j = Math.min(k, ord.length - min); j >= min; j--) if (ledd.test(ord.slice(j))) { best = j; break; }
  if (best < 0) for (let j = Math.min(k, ord.length - min); j >= min; j--) if (!vokal(ord[j]) && vokal(ord[j + 1] ?? '') && vokal(ord[j - 1])) { best = j; break; }
  if (best < 0 || !ok(best)) best = Math.max(min, Math.min(k, ord.length - min));
  return [s.slice(0, best) + '-', ...rest(s.slice(best))];
};

interface Lay { id: string; key: string; v: number; side: 'L' | 'R'; x: number; y: number; h: number; slot: number; n: VNode; p: P }

export class Flow {
  private svg: Selection<SVGSVGElement, unknown, null, undefined>;
  private ctx: CanvasRenderingContext2D;
  private parts: { r: number; t: number; u: number; s: number }[] = [];
  private ribs: { p: P; w: number }[] = [];
  private raf = 0;
  private last = 0;
  private iBildet = true;
  private sist = 0;
  private hvile = 0;
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private view?: View;
  private first = true;
  /** Har brukeren klikket på en node før? Til da vises et lite hint over valgene til høyre. */
  private klikket = (() => { try { return !!localStorage.getItem('skatteflyt:klikket'); } catch { return false; } })();
  private husk() { if (this.klikket) return; this.klikket = true; try { localStorage.setItem('skatteflyt:klikket', '1'); } catch { /* privat modus */ } this.svg.selectAll('text.forste').remove(); }

  constructor(svgEl: SVGSVGElement, private canvas: HTMLCanvasElement, private stage: HTMLElement, private go: (id: string) => void) {
    this.svg = select(svgEl);
    this.ctx = canvas.getContext('2d')!;
    const ro = new ResizeObserver(() => { if (this.view) this.render(this.view, false); });
    // Navnene måles med skriften; tegn på nytt når Inter er lastet, så målene stemmer
    document.fonts?.ready.then(() => { malCtx = null; if (this.view) this.render(this.view, false); });
    ro.observe(stage);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.loop(); });
    // Prikkene hviler etter 20 sekunder uten at noen rører siden, og starter igjen ved neste trykk, rulling eller tast. Det sparer batteri.
    const vekk = () => { clearTimeout(this.hvile); const sov = !this.raf; this.hvile = window.setTimeout(() => { cancelAnimationFrame(this.raf); this.raf = 0; }, 20000); if (sov && !document.hidden) this.loop(); };
    for (const t of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']) addEventListener(t, vekk, { passive: true });
    vekk();
    // Prikkene står stille når flyttreet er rullet ut av skjermen, så telefonen ikke tegner noe ingen ser
    if ('IntersectionObserver' in window) new IntersectionObserver((e) => { const v = e.some((x) => x.isIntersecting); if (v !== this.iBildet) { this.iBildet = v; if (v) this.loop(); else { cancelAnimationFrame(this.raf); this.raf = 0; } } }).observe(canvas);
    svgEl.addEventListener('click', (e) => {
      const g = (e.target as Element).closest('g.k') as SVGGElement | null;
      if (g?.dataset.id) { this.husk(); this.go(g.dataset.id); }
    });
    svgEl.addEventListener('keydown', (e) => {
      const g = (e.target as Element).closest('g.k') as SVGGElement | null;
      if (g?.dataset.id && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.husk(); this.tastatur = true; this.go(g.dataset.id); }
    });
    svgEl.addEventListener('pointerover', (e) => this.hl((e.target as Element).closest('g.k')?.getAttribute('data-key') ?? null));
    svgEl.addEventListener('pointerleave', () => this.hl(null));
  }

  private hl(key: string | null) {
    this.svg.selectAll<SVGPathElement, Lay>('path.rib').classed('hl', (d) => d.key === key);
  }

  private tastatur = false;
  render(view: View, animate = true) {
    this.view = view;
    const W = this.stage.clientWidth;
    const narrow = W < 640;
    const slot = 38, gap = 4, nw = 10, top = 52;
    const sumL = view.left.reduce((s, l) => s + l.value, 0);
    const sumR = view.right.reduce((s, l) => s + l.value, 0);
    const vmax = Math.max(view.center.value, sumL, sumR, 1);
    const baseH = Math.max(380, Math.min(640, innerHeight * 0.62));
    const k = (baseH - top - 20) * 0.82 / vmax;
    const labL = view.left.length ? (narrow ? W * 0.3 : Math.min(250, W * 0.22)) : 0;
    const labR = view.right.length ? (narrow ? W * 0.42 : Math.min(300, W * 0.28)) : 0;
    const xL = labL + (view.left.length ? 0 : 0);
    const xR = W - labR - nw;
    const xM = view.left.length && view.right.length ? (xL + nw + xR) / 2 - nw / 2 : view.left.length ? W - Math.max(120, W * 0.25) : Math.max(8, W * 0.06);
    // Et navn som ikke får plass på én linje, får høyde nok til to linjer i stedet for å bli kuttet (mobil og nettbrett).
    // Ikonet tar plass bare på bred skjerm (se ik under).
    const toLinjer = (l: VLink, lab: number) => bredde(l.node.label + (l.node.clickable ? ' ›' : '')) > lab - 14 - (l.node.flag ? 14 : 0) - (!narrow && l.node.icon && IKON[l.node.icon] ? 18 : 0);
    const stack = (links: VLink[], lab: number) => {
      let y = 0;
      return links.map((l) => { const h = Math.max(1.2, l.value * k); const s = Math.max(h, toLinjer(l, lab) ? 48 : slot); const o = { l, h, y, s }; y += s + gap; return o; });
    };
    const L = stack(view.left, labL), R = stack(view.right, labR);
    const colH = (a: { y: number; s: number }[]) => (a.length ? a[a.length - 1].y + a[a.length - 1].s : 0);
    const mh = Math.max(4, view.center.value * k);
    const H = Math.max(baseH, top + Math.max(colH(L), colH(R), mh) + 24);
    this.stage.style.height = H + 'px';
    const offL = top + Math.max(0, (H - top - colH(L)) / 2 - 10);
    const offR = top + Math.max(0, (H - top - colH(R)) / 2 - 10);
    const my = top + Math.max(0, (H - top - mh) / 2 - 10);

    const lays: Lay[] = [];
    let acc = my;
    L.forEach(({ l, h, y, s }) => {
      const yy = offL + y;
      lays.push({ id: l.node.id, key: 'L' + l.node.id, v: l.vis ?? l.value, side: 'L', x: xL, y: yy, h, slot: s, n: l.node, p: [xL + nw, yy, yy + h, xM, acc, acc + h] });
      acc += h;
    });
    acc = my;
    R.forEach(({ l, h, y, s }) => {
      const yy = offR + y;
      lays.push({ id: l.node.id, key: 'R' + l.node.id, v: l.vis ?? l.value, side: 'R', x: xR, y: yy, h, slot: s, n: l.node, p: [xM + nw, acc, acc + h, xR, yy, yy + h] });
      acc += h;
    });

    const svg = this.svg.attr('viewBox', `0 0 ${W} ${H}`);
    const dur = animate && !this.reduce && !this.first ? 750 : 0;
    this.first = false;
    const t = svg.transition().duration(dur).ease(easeCubicInOut);

    // Bånd
    const ribs = svg.selectAll<SVGPathElement, Lay>('path.rib').data(lays, (d) => d.key);
    ribs.exit().transition(t as any).style('opacity', 0).remove();
    const ribsE = ribs.enter().insert('path', ':first-child').attr('class', (d) => 'rib ' + (d.side === 'L' ? 'ri' : 'r'))
      .style('opacity', 0).attr('d', (d) => ribbon(d.p)).each(function (d) { (this as any).__p = d.p; });
    ribsE.append('title');
    ribsE.merge(ribs).select('title').text((d) => `${d.n.title ?? d.n.label}: ${fmtKr(d.v)}`);
    ribsE.merge(ribs).transition(t as any).style('opacity', 1).attrTween('d', function (d) {
      const from: P = (this as any).__p ?? d.p; (this as any).__p = d.p;
      const ip = from.map((v, i) => interpolateNumber(v, d.p[i]));
      return (tt: number) => ribbon(ip.map((f) => f(tt)) as P);
    });

    // Sidenoder
    // Plass til ikonet (14 px + luft), bare på en side som er bred nok (ikke på mobil, der navnene trenger plassen; der står ikonet i panelet)
    // Har alle på en side samme ikon (for eksempel en liste med kommuner), sier ikonet ingenting nytt: dropp det
    const ensartet = (side: 'L' | 'R') => { const ks = lays.filter((d) => d.side === side && d.n.icon).map((d) => d.n.icon!); return ks.length >= 3 && ks.every((k) => k === ks[0]); };
    const uten = { L: ensartet('L'), R: ensartet('R') };
    const ik = (d: Lay) => (d.n.icon && IKON[d.n.icon] && !narrow && !uten[d.side] ? 18 : 0);
    const textW = (d: Lay) => (d.side === 'L' ? labL - 14 : labR - 14) - (d.n.flag ? 14 : 0) - ik(d);
    // Navnet og beløpet starter etter flagget og ikonet (til høyre), eller slutter før dem (til venstre)
    const tx = (d: Lay) => (d.side === 'R' ? nw + 8 + (d.n.flag ? 14 : 0) + ik(d) : -8 - (d.n.flag ? 14 : 0) - ik(d));
    const rader = (d: Lay) => linjer(d.n.label + (d.n.clickable ? ' ›' : ''), textW(d), Math.max(d.h, d.slot)).length;
    const nodes = svg.selectAll<SVGGElement, Lay>('g.side').data(lays, (d) => d.key);
    nodes.exit().transition(t as any).style('opacity', 0).remove();
    const ne = nodes.enter().append('g').attr('class', 'side').style('opacity', 0)
      .attr('transform', (d) => `translate(${d.x},${d.y})`);
    ne.append('rect').attr('class', 'hit'); // usynlig trykkflate over hele navnet og beløpet, så et trykk på mobil ikke bommer
    ne.append('rect').attr('class', 'n').attr('width', nw);
    ne.append('circle').attr('class', 'flag').attr('r', 4);
    ne.append('g').attr('class', 'ico').attr('aria-hidden', 'true');
    ne.append('text').attr('class', 'nm');
    ne.append('text').attr('class', 'v');
    ne.append('title');
    const nm = ne.merge(nodes);
    nm.attr('class', (d) => 'side' + (d.n.clickable ? ' k' : ''))
      .attr('data-id', (d) => (d.n.clickable ? d.n.id : null))
      .attr('data-key', (d) => d.key)
      .attr('tabindex', (d) => (d.n.clickable ? 0 : null))
      .attr('role', (d) => (d.n.clickable ? 'button' : null))
      .attr('aria-label', (d) => `${d.n.title ?? d.n.label}, ${fmtKr(d.v)}${d.n.flag ? ', har signal' : ''}${d.n.clickable ? '. Åpne' : ''}`);
    nm.select('title').text((d) => `${d.n.title ?? d.n.label}: ${fmtKr(d.v)}`);
    nm.select('rect.n').attr('class', (d) => (d.n.calc ? 'n calc' : 'n')).transition(t as any).attr('height', (d) => d.h).style('opacity', (d) => (d.side === 'L' ? 0.6 : 1));
    nm.select('rect.hit')
      .attr('x', (d) => (d.side === 'R' ? 0 : -textW(d) - 26)).attr('width', (d) => nw + textW(d) + 26)
      .attr('y', (d) => Math.min(0, Math.max(d.h, d.slot) / 2 - 18)).attr('height', (d) => Math.max(d.h, d.slot, 36));
    nm.select('circle').style('display', (d) => (d.n.flag ? null : 'none'))
      .attr('cx', (d) => (d.side === 'R' ? nw + 12 : -12)).attr('cy', (d) => Math.max(d.h, d.slot) / 2 - 6);
    nm.select<SVGGElement>('g.ico')
      .style('display', (d) => (ik(d) ? null : 'none'))
      .attr('transform', (d) => `translate(${d.side === 'R' ? nw + 8 + (d.n.flag ? 14 : 0) : -8 - (d.n.flag ? 14 : 0) - 14},${Math.max(d.h, d.slot) / 2 - 2 - (rader(d) - 1) * 8 - 11.5}) scale(${14 / 24})`)
      .each(function (d) { const k = d.n.icon ?? ''; if (this.dataset.k !== k) { this.dataset.k = k; this.innerHTML = IKON[k] ?? ''; } });
    nm.select('text.nm')
      .attr('x', tx)
      .attr('y', (d) => Math.max(d.h, d.slot) / 2 - 2 - (rader(d) - 1) * 8)
      .attr('text-anchor', (d) => (d.side === 'R' ? 'start' : 'end'))
      .each(function (d) {
        const ls = linjer(d.n.label + (d.n.clickable ? ' ›' : ''), textW(d), Math.max(d.h, d.slot));
        const el = select(this).text(null), x = el.attr('x');
        ls.forEach((l, i) => el.append('tspan').attr('x', x).attr('dy', i ? 15 : 0).text(l));
      });
    nm.select('text.v')
      .attr('x', tx)
      .attr('y', (d) => Math.max(d.h, d.slot) / 2 + 14 + (rader(d) - 1) * 8)
      .attr('text-anchor', (d) => (d.side === 'R' ? 'start' : 'end'))
      .text((d) => fmtKr(d.v) + (d.n.calc && d.side === 'R' && !d.n.din ? ' · beregnet' : ''))
      .append('tspan').attr('class', 'din').text((d) => (d.n.din ? ` · ${d.n.din}` : ''));
    nm.transition(t as any).style('opacity', 1).attr('transform', (d) => `translate(${d.x},${d.y})`);

    // Midtnode
    const c = svg.selectAll<SVGGElement, VNode>('g.mid').data([view.center], (d) => d.id);
    c.exit().remove();
    const ce = c.enter().append('g').attr('class', 'mid').attr('transform', `translate(${xM},${my})`);
    ce.append('rect').attr('class', 'n').attr('width', nw);
    ce.append('text').attr('class', 'big');
    ce.append('text').attr('class', 'v');
    const cm = ce.merge(c);
    const anchor = xM < W * 0.3 ? 'start' : xM > W * 0.7 ? 'end' : 'middle';
    cm.select('text.big').attr('x', nw / 2).attr('y', 18 - my).attr('text-anchor', anchor).text(cut(view.center.label, anchor === 'middle' ? Math.min(2 * Math.min(xM + nw / 2, W - xM - nw / 2) - 8, 520) : Math.min(W * 0.5, 420)));
    cm.select('text.v').attr('x', nw / 2).attr('y', 34 - my).attr('text-anchor', anchor).text(fmtKr(view.center.value) + (view.center.din ? ` · din del ${view.center.din}` : ''));
    cm.transition(t as any).attr('transform', `translate(${xM},${my})`);
    cm.select('rect').transition(t as any).attr('height', mh);
    cm.raise();
    // Første besøk: et diskret hint over valgene til høyre. Forsvinner for godt etter første klikk.
    const vis = !this.klikket && view.right.some((l) => l.node.clickable);
    const hint = svg.selectAll<SVGTextElement, number>('text.forste').data(vis ? [1] : []);
    hint.exit().remove();
    hint.enter().append('text').attr('class', 'forste').attr('aria-hidden', 'true').merge(hint)
      .attr('x', narrow ? xR + nw + 8 : W - 4).attr('text-anchor', narrow ? 'start' : 'end').attr('y', offR - 10).text(narrow ? 'Trykk på et navn ↓' : 'Klikk på et navn for å følge pengene ↓');

    // Åpnet med tastaturet: noden som hadde fokus, er borte, så fokus flyttes til det første valget videre ned (ellers første valg tilbake)
    if (this.tastatur) {
      this.tastatur = false;
      const neste = nm.filter((d) => d.side === 'R' && !!d.n.clickable).node() ?? nm.filter((d) => !!d.n.clickable).node(); // bare de nye nodene, ikke de som er på vei ut
      neste?.focus({ preventScroll: true });
    }

    // Partikler
    this.ribs = lays.map((d) => ({ p: d.p, w: d.h }));
    this.sizeCanvas(W, H);
    this.parts = [];
    if (!this.reduce) {
      this.ribs.forEach((r, i) => {
        const n = Math.max(1, Math.min(34, Math.round(Math.sqrt(r.w) * 3)));
        for (let j = 0; j < n; j++) this.parts.push({ r: i, t: Math.random(), u: 0.12 + Math.random() * 0.76, s: 0.16 + Math.random() * 0.1 });
      });
    }
    setTimeout(() => this.loop(), dur);
  }

  private sizeCanvas(W: number, H: number) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop() {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const color = getComputedStyle(this.stage).getPropertyValue('--dot').trim() || 'rgba(16,34,58,.5)';
    const step = (now: number) => {
      // Rundt 30 bilder i sekundet holder for prikker som beveger seg sakte, og halverer arbeidet på eldre telefoner
      if (now - this.sist < 30) { this.raf = requestAnimationFrame(step); return; }
      this.sist = now;
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const { ctx } = this;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.fillStyle = color;
      for (const q of this.parts) {
        q.t += q.s * dt; if (q.t > 1) q.t -= 1;
        const r = this.ribs[q.r]; if (!r) continue;
        const [x0, a0, b0, x1, a1, b1] = r.p; const m = (x0 + x1) / 2;
        const x = bez(x0, m, m, x1, q.t);
        const ya = bez(a0, a0, a1, a1, q.t), yb = bez(b0, b0, b1, b1, q.t);
        const y = ya + (yb - ya) * q.u;
        ctx.beginPath(); ctx.arc(x, y, r.w > 6 ? 1.8 : 1.3, 0, 6.283); ctx.fill();
      }
      this.raf = this.parts.length && !document.hidden && this.iBildet ? requestAnimationFrame(step) : 0;
    };
    this.raf = 0;
    if (this.parts.length && this.iBildet) this.raf = requestAnimationFrame(step);
    else this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}


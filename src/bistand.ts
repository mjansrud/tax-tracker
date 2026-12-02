// Bistand: følg pengene fra budsjettpost til partner, land, avtale og videre mottaker.
// Data: public/data/bistand.json (scripts/build-bistand.ts), lastes først når noen åpner en #b-side.
// Ruter: #b, #b/k=150, #b/k=150.70, #b/k=150.70/p=flyktninghjelpen, #b/a=QZA-22%2F0204 osv. g=<dimensjon> velger oppdeling.
import type { Flow, VLink, VNode } from './flow.ts';
import { nav, rute } from './url.ts';
import { fmtKr, pct, esc } from './format.ts';

interface Avtale { nr: string; tittel: string; p: number; g: number; kap: number; post: number; kr: number; land: [string, number][];
  region: string; omrade: string; sektor: string; type: string; forvalter: string; spor: number }
interface Detalj { type?: string; fra?: number; til?: number; avtalt?: number; totalt?: number; underavtaler?: number; aar?: Record<string, number>; ramme?: string; partner?: string; oppdatert?: string }
interface Fond { navn: string; land: string; innbetalt_usd: number; norge_usd: number; norge_nok: number; givere: number; adm_usd: number; tildelt_usd: number;
  norad_kr: number; stemmer: boolean; region?: boolean; avtaler: string[]; org: { navn: string; type: string; usd: number; prosjekter: number }[] }
interface Iati { id: string; rapportor: string; tittel: string; usd: number; land: string; gjennomforer: string; givere: number; norskId?: string; fler?: number }
interface NfInv { navn: string; sektor: string; under: string; mandat: string; instrument?: string; dato?: string; forste?: string; nok: number; land: [string, number][]; beskr?: string }
interface Norfund { url: string; fil: string; aktiveSum: number; antallAktive: number; aktive: NfInv[]; nye: NfInv[] }
interface Sig { id: string; type: string; tittel: string; tekst: string; forklaring?: string; filter?: Record<string, unknown>; kilde?: string }
export interface Bistand {
  meta: { aar: number; total: number; usdnok?: number; avtaler: number; partnere: number; generert: string };
  kilder: Record<string, { tittel: string; url: string; hentet?: string }>;
  kapitler: Record<string, { navn: string; poster: Record<string, string> }>;
  partnere: { navn: string; gruppe: string; orgnr?: string }[];
  avtaler: Avtale[];
  detaljer: Record<string, Detalj>;
  ocha: Record<string, Fond>;
  iati: { perPartner: Record<string, Iati[]>; perAvtale: Record<string, Iati[]>; perLand?: Record<string, Iati[]> };
  iso?: Record<string, string>;
  spor: { id: string; tittel: string; forklaring: string }[];
  norfund: Norfund | null;
  strenger: string[];
  signaler: Sig[];
}

export interface Ctx {
  flow: Flow;
  panel: HTMLElement; crumbs: HTMLElement; hint: HTMLElement; svg: SVGSVGElement;
  /** Node i 2026-grafen (for lenker tilbake til budsjettet), om den finnes. */
  node: (id: string) => { id: string; navn: string; belop?: number } | undefined;
  value: (id: string) => number;
  /** Ferdige signalkort fra 2026-grafen for en node (Riksrevisjonen m.m.). */
  signaler: (id: string) => string;
}

let B: Bistand | null = null;
let tekster: Promise<Record<string, string>> | null = null;
type Historikk = { aar: number[]; strenger: string[]; rader: number[][] };
let hist: Promise<Historikk | null> | null = null;
const historikk = () => (hist ??= fetch(new URL('data/bistand-historikk.json', document.baseURI)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const beskrivelser = () => (tekster ??= fetch(new URL('data/bistand-tekst.json', document.baseURI)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) as Promise<Record<string, string>>);
let laster: Promise<Bistand> | null = null;
export function load(): Promise<Bistand> {
  if (B) return Promise.resolve(B);
  laster ??= fetch(new URL('data/bistand.json', document.baseURI)).then((r) => { if (!r.ok) throw new Error('Fikk ikke lastet bistandsdata'); return r.json(); })
    .then((d: any) => {
      // Avtalene er lagret som rader med en strengtabell for å holde filen liten.
      const st: string[] = d.strenger;
      d.avtaler = d.avtaler.map((r: any[]) => ({ nr: r[0], tittel: r[1], p: r[2], g: r[3], kap: r[4], post: r[5], kr: r[6],
        land: r[7].map(([l, k]: [number, number]) => [st[l], k]), region: st[r[8]], omrade: st[r[9]], sektor: st[r[10]], type: st[r[11]], forvalter: st[r[12]], spor: r[13] ?? 0 }));
      const k: Record<string, string> = d.kobling ?? {}, rå = d.detaljer;
      d.detaljer = {};
      for (const a of d.avtaler) { const base = k[a.nr] ?? a.nr; if (rå[base]) d.detaljer[a.nr] = { ...rå[base], ramme: base !== a.nr ? base : undefined }; }
      return (B = d as Bistand);
    });
  return laster;
}

/** Kapitler som er bistand (UD 140–179 og Klima- og skogsatsingen 1482). Brukes for lenken i budsjettpanelet. */
export const erBistand = (kap?: number) => !!kap && ((kap >= 140 && kap <= 179) || kap === 1482);

const slug = (s: string) => s.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const USDNOK = (b: Bistand) => b.meta.usdnok ?? 10.5;

// ---------- Tilstand og ruter ----------
type Dim = 'kap' | 'post' | 'partner' | 'gruppe' | 'land' | 'omrade' | 'type' | 'gjennomforer' | 'spor' | 'avtale';
interface State { k?: number; po?: number; p?: string; l?: string; gr?: string; om?: string; ty?: string; gj?: string; sp?: string; a?: string; g?: Dim; ledd?: boolean; neg?: boolean; over?: boolean }
const DIM: Record<Dim, string> = { kap: 'Kapittel', post: 'Post', partner: 'Avtalepartner', gruppe: 'Type partner', land: 'Land', omrade: 'Formål', type: 'Bistandsform', gjennomforer: 'Gjennomfører', spor: 'Hvor langt kan følges', avtale: 'Avtale' };

export function parse(h: string): State {
  const s: State = {};
  for (const part of h.replace(/^b\/?/, '').split('/').filter(Boolean)) {
    const [k, ...rest] = part.split('='); const v = decodeURIComponent(rest.join('='));
    if (k === 'k') { const [a, b] = v.split('.'); s.k = Number(a); if (b) s.po = Number(b); }
    else if (k === 'p') s.p = v; else if (k === 'l') s.l = v; else if (k === 'gr') s.gr = v; else if (k === 'om') s.om = v;
    else if (k === 'ty') s.ty = v; else if (k === 'sp') s.sp = v; else if (k === 'gj') s.gj = v; else if (k === 'a') s.a = v; else if (k === 'g') s.g = v as Dim;
    else if (k === 'ledd') s.ledd = true; else if (k === 'neg') s.neg = true; else if (k === 'over') s.over = true;
  }
  return s;
}
export function hash(s: State): string {
  const p: string[] = [];
  if (s.k) p.push(`k=${s.k}${s.po != null ? '.' + s.po : ''}`);
  for (const [k, v] of [['gr', s.gr], ['om', s.om], ['ty', s.ty], ['sp', s.sp], ['p', s.p], ['gj', s.gj], ['l', s.l], ['a', s.a]] as const) if (v) p.push(`${k}=${encodeURIComponent(v)}`);
  if (s.ledd) p.push('ledd'); if (s.neg) p.push('neg'); if (s.over) p.push('over');
  if (s.g) p.push(`g=${s.g}`);
  return 'b' + (p.length ? '/' + p.join('/') : '');
}
/** Lenke fra en budsjettnode (kapittel eller post) i 2026-grafen. */
export const hashFor = (kap: number, post?: number) => hash({ k: kap, po: post });

// ---------- Utvalg ----------
const key = (a: Avtale) => `${a.nr}|${a.kap}|${a.post}`;
function utvalg(b: Bistand, s: State): Avtale[] {
  const det = (a: Avtale) => b.detaljer[a.nr];
  return b.avtaler.filter((a) =>
    (!s.k || a.kap === s.k) && (s.po == null || a.post === s.po) &&
    (!s.p || slug(b.partnere[a.p].navn) === s.p) && (!s.gj || (a.g >= 0 && slug(b.partnere[a.g].navn) === s.gj)) &&
    (!s.gr || slug(b.partnere[a.p].gruppe) === s.gr) && (!s.om || slug(a.omrade) === s.om) && (!s.ty || slug(a.type) === s.ty) && (!s.sp || b.spor?.[a.spor]?.id === s.sp) &&
    (!s.l || a.land.some(([l]) => slug(l) === s.l)) && (!s.a || a.nr === s.a) &&
    (!s.ledd || a.g >= 0) && (!s.neg || a.kr < 0) &&
    (!s.over || ((det(a)?.avtalt ?? 0) > 0 && det(a)!.totalt! > det(a)!.avtalt! * 1.05 && det(a)!.totalt! - det(a)!.avtalt! > 1e6)));
}
/** Beløpet i et land: hvis landfilteret er satt, teller bare den delen av avtalen. */
const beløp = (a: Avtale, s: State) => (s.l ? a.land.filter(([l]) => slug(l) === s.l).reduce((t, [, k]) => t + k, 0) : a.kr);

interface Grp { id: string; navn: string; kr: number; n: number; patch: Partial<State>; sub?: string }
function grupper(b: Bistand, s: State, as: Avtale[], d: Dim): Grp[] {
  const m = new Map<string, Grp>();
  const add = (id: string, navn: string, kr: number, patch: Partial<State>, sub?: string) => {
    const g = m.get(id) ?? { id, navn, kr: 0, n: 0, patch, sub }; g.kr += kr; g.n++; m.set(id, g);
  };
  for (const a of as) {
    const v = beløp(a, s);
    const P = b.partnere[a.p];
    if (d === 'kap') add(String(a.kap), `${a.kap} ${b.kapitler[a.kap]?.navn ?? ''}`, v, { k: a.kap, po: undefined });
    else if (d === 'post') add(String(a.post), `Post ${a.post} ${b.kapitler[a.kap]?.poster[a.post] ?? ''}`, v, { k: a.kap, po: a.post });
    else if (d === 'partner') add(slug(P.navn), P.navn, v, { p: slug(P.navn) }, P.gruppe);
    else if (d === 'gruppe') add(slug(P.gruppe), P.gruppe, v, { gr: slug(P.gruppe) });
    else if (d === 'omrade') add(slug(a.omrade), a.omrade, v, { om: slug(a.omrade) });
    else if (d === 'type') add(slug(a.type), a.type, v, { ty: slug(a.type) });
    else if (d === 'spor') { const x = b.spor[a.spor]; add(x.id, x.tittel, v, { sp: x.id }); }
    else if (d === 'gjennomforer') { const g = a.g >= 0 ? b.partnere[a.g].navn : P.navn; add(slug(g), g, v, { gj: a.g >= 0 ? slug(g) : undefined, p: a.g >= 0 ? undefined : slug(g) }, a.g >= 0 ? `via ${P.navn}` : 'gjennomfører selv'); }
    else if (d === 'land') for (const [l, k] of a.land) { if (!s.l || slug(l) === s.l) add(slug(l), l, k, { l: slug(l) }); }
    else add(key(a), a.tittel, v, { a: a.nr }, `${P.navn} · ${a.nr}`);
  }
  return [...m.values()].sort((x, y) => y.kr - x.kr);
}
function nesteDim(b: Bistand, s: State, as: Avtale[]): Dim {
  if (s.g) return s.g;
  if (!s.k && !s.p && !s.gr && !s.l && !s.om && !s.ty && !s.sp && !s.gj && !s.ledd && !s.neg && !s.over) return 'kap';
  if (s.k && s.po == null && new Set(as.map((a) => a.post)).size > 1) return 'post';
  if (!s.p && new Set(as.map((a) => a.p)).size > 1) return 'partner';
  if (!s.l && new Set(as.flatMap((a) => a.land.map(([l]) => l))).size > 1 && as.length > 1) return 'land';
  return 'avtale';
}

// ---------- Visning ----------
const tittelFor = (b: Bistand, s: State): string[] => {
  const t: string[] = [];
  if (s.k) t.push(s.po != null ? `Post ${s.po}: ${b.kapitler[s.k]?.poster[s.po] ?? ''}` : `Kap. ${s.k}: ${b.kapitler[s.k]?.navn ?? ''}`);
  const fra = (id: string | undefined, f: (x: string) => boolean) => (id ? b.partnere.find((p) => f(p.navn))?.navn : undefined);
  if (s.gr) t.push(b.partnere.find((p) => slug(p.gruppe) === s.gr)?.gruppe ?? s.gr);
  if (s.om) t.push(b.avtaler.find((a) => slug(a.omrade) === s.om)?.omrade ?? s.om);
  if (s.ty) t.push(b.avtaler.find((a) => slug(a.type) === s.ty)?.type ?? s.ty);
  if (s.sp) t.push(b.spor?.find((x) => x.id === s.sp)?.tittel ?? s.sp);
  if (s.p) t.push(fra(s.p, (n) => slug(n) === s.p) ?? s.p);
  if (s.gj) t.push('Gjennomført av ' + (fra(s.gj, (n) => slug(n) === s.gj) ?? s.gj));
  if (s.l) t.push(b.avtaler.flatMap((a) => a.land).find(([l]) => slug(l) === s.l)?.[0] ?? s.l);
  if (s.ledd) t.push('Gjennom mellomledd'); if (s.neg) t.push('Tilbakebetalt'); if (s.over) t.push('Mer enn avtalt');
  return t;
};

function crumbs(b: Bistand, s: State) {
  const steg: { navn: string; h: string }[] = [{ navn: 'Statskassen', h: 'n-statskassen' }, { navn: `Bistand ${b.meta.aar}`, h: 'b' }];
  const acc: State = {};
  const push = (patch: Partial<State>, navn: string) => { Object.assign(acc, patch); steg.push({ navn, h: hash(acc) }); };
  if (s.k) push({ k: s.k }, `Kap. ${s.k}`);
  if (s.po != null) push({ po: s.po }, `Post ${s.po}`);
  for (const [k, v] of [['gr', s.gr], ['om', s.om], ['ty', s.ty], ['sp', s.sp], ['p', s.p], ['gj', s.gj], ['l', s.l]] as const) if (v) push({ [k]: v }, tittelFor(b, { [k]: v } as State)[0]);
  if (s.ledd) push({ ledd: true }, 'Mellomledd'); if (s.neg) push({ neg: true }, 'Tilbakebetalt'); if (s.over) push({ over: true }, 'Mer enn avtalt');
  if (s.a) {
    const x = b.avtaler.find((a) => a.nr === s.a);
    if (x && Object.keys(s).length === 1) {
      steg.push({ navn: `Kap. ${x.kap}`, h: hash({ k: x.kap }) }, { navn: `Post ${x.post}`, h: hash({ k: x.kap, po: x.post }) },
        { navn: b.partnere[x.p].navn, h: hash({ k: x.kap, po: x.post, p: slug(b.partnere[x.p].navn) }) });
    }
    push({ a: s.a }, s.a);
  }
  return steg.map((x, i) => `<button data-bh="${esc(x.h)}" ${i === steg.length - 1 ? 'aria-current="page"' : ''}>${esc(x.navn)}</button>`).join('<i>›</i>');
}

const BIND = new WeakSet<Element>();
function bind(el: Element) {
  if (BIND.has(el)) return; BIND.add(el);
  el.addEventListener('click', (e) => {
    const x = (e.target as Element).closest('[data-bh]') as HTMLElement | null;
    if (x) { e.preventDefault(); nav(x.dataset.bh!); }
  });
}

const bar = (v: number, max: number) => `<i class="bbar" style="width:${Math.max(1, Math.round((Math.max(0, v) / (max || 1)) * 100))}%"></i>`;
function gruppeListe(gs: Grp[], s: State, total: number, max = 40) {
  const top = gs[0]?.kr ?? 1;
  const rows = gs.slice(0, max).map((g) => `<li><a href="#${esc(hash({ ...s, ...g.patch, g: undefined }))}" class="bl"><span class="bn">${esc(g.navn)}</span>${g.sub ? `<small>${esc(g.sub)}</small>` : ''}${bar(g.kr, top)}</a><span>${fmtKr(g.kr)}<small>${total > 0 && g.kr > 0 ? pct(g.kr / total) : g.n > 1 ? g.n + ' avtaler' : ''}</small></span></li>`).join('');
  const more = gs.length > max ? `<li><span>og ${gs.length - max} til, til sammen ${fmtKr(gs.slice(max).reduce((t, g) => t + g.kr, 0))}</span><span></span></li>` : '';
  return `<ul class="lst blst">${rows}${more}</ul>`;
}

function flowView(b: Bistand, s: State, as: Avtale[], d: Dim, gs: Grp[], total: number, ctx: Ctx) {
  const t = tittelFor(b, s);
  const center: VNode = { id: 'b-senter', label: t[t.length - 1] ?? `Norsk bistand ${b.meta.aar}`, value: Math.max(total, 1), clickable: false, title: t.join(' › ') };
  // Til venstre: nivået over (eller budsjettposten i 2026-grafen når vi står på et kapittel).
  const left: VLink[] = [];
  if (t.length) {
    const opp: State = { ...s, g: undefined };
    if (s.l) delete opp.l; else if (s.gj) delete opp.gj; else if (s.p) delete opp.p; else if (s.ty) delete opp.ty; else if (s.sp) delete opp.sp; else if (s.om) delete opp.om; else if (s.gr) delete opp.gr;
    else if (s.po != null) delete opp.po; else if (s.k) delete opp.k; else { delete opp.ledd; delete opp.neg; delete opp.over; }
    const tt = tittelFor(b, opp);
    left.push({ node: { id: '#' + hash(opp), label: tt[tt.length - 1] ?? `Norsk bistand ${b.meta.aar}`, value: total, clickable: true }, value: Math.max(total, 1) });
  } else left.push({ node: { id: '#n-statskassen', label: 'Statsbudsjettet', value: total, clickable: true, title: 'Bistanden bevilges over statsbudsjettet' }, value: total });
  const pos = gs.filter((g) => g.kr > 0);
  const keep = pos.length > 13 ? pos.slice(0, 12) : pos;
  const right: VLink[] = keep.map((g) => ({ node: { id: '#' + hash({ ...s, ...g.patch, g: undefined }), label: g.navn, value: g.kr, clickable: true, title: g.navn + (g.sub ? ` (${g.sub})` : '') }, value: g.kr }));
  if (pos.length > 13) {
    const rest = pos.slice(12); const v = rest.reduce((x, g) => x + g.kr, 0);
    right.push({ node: { id: 'b-ovrige', label: `Øvrige (${rest.length})`, value: v, clickable: false, title: 'Se hele listen i panelet' }, value: v });
  }
  if (!right.length) right.push({ node: { id: 'b-slutt', label: 'Sporet slutter her', value: Math.max(total, 1), clickable: false, calc: true }, value: Math.max(total, 1) });
  void d; void as;
  clearStage(ctx);
  ctx.flow.render({ center, left, right });
}
function clearStage(ctx: Ctx) { if (ctx.svg.querySelector('rect:not(.n):not(.hit)')) ctx.svg.replaceChildren(); }

function sigHtml(b: Bistand, sg: Sig, s?: State) {
  const k = sg.kilde ? b.kilder[sg.kilde] : b.kilder.norad;
  const lenke = sg.filter && s ? `<a class="go" href="#${esc(hash({ ...sg.filter } as State))}">Vis avtalene ›</a>` : '';
  return `<article class="sig lav"><span class="tag">${esc(SIG[sg.type] ?? 'Signal')}</span><span class="tag calc">Beregnet</span><h4>${esc(sg.tittel)}</h4><p>${esc(sg.tekst)}</p>
    ${sg.forklaring ? `<p class="why"><b>Kan ha en god grunn:</b> ${esc(sg.forklaring)}</p>` : ''}<p class="s">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a></p>${lenke}</article>`;
}
const OT: Record<string, string> = { 'National NGO': 'Lokal organisasjon', 'International NGO': 'Internasjonal organisasjon', 'UN Agency': 'FN-organisasjon', Others: 'Annet', 'Red Cross/Red Crescent Society': 'Røde Kors/Røde Halvmåne' };
const SIG: Record<string, string> = { mellomledd: 'Mellomledd', sporslutt: 'Sporet slutter', tilbakebetaling: 'Tilbakebetaling', overskridelse: 'Mer enn avtalt', administrasjon: 'Administrasjon' };

function kilder(b: Bistand, ks: string[]) {
  return `<p class="src">Kilde: ${ks.filter((k) => b.kilder[k]).map((k) => `<a href="${esc(b.kilder[k].url)}" rel="noopener">${esc(b.kilder[k].tittel)}</a>${b.kilder[k].hentet ? `, hentet ${esc(b.kilder[k].hentet)}` : ''}`).join(' · ')}</p>`;
}

function budsjettLenke(b: Bistand, s: State, ctx: Ctx) {
  if (!s.k) return '';
  const id = s.po != null ? `post-${s.k}-${s.po}` : `kap-${s.k}`;
  const n = ctx.node(id);
  if (!n) return `<p class="sub">Posten finnes ikke med samme nummer i budsjettet for ${b.meta.aar + 1}. Poster blir slått sammen og flyttet mellom år.</p>`;
  return `<p class="sub">Budsjettet for ${b.meta.aar + 1}: <a href="#n-${esc(id)}">${esc(n.navn)}, ${fmtKr(ctx.value(id))}</a>.</p>`;
}

/** Utbetalt per år for samme utvalg (Norads tall for tidligere år). Ikke for filtre som tidligere år mangler. */
const harUtvikling = (s: State) => !(s.a || s.gj || s.ty || s.sp || s.ledd || s.neg || s.over);
/** Historikken lastes for seg og fylles inn når den er klar. */
function fyllUtvikling(b: Bistand, s: State, total: number, ctx: Ctx) {
  if (!harUtvikling(s)) return;
  const nå = rute();
  historikk().then((h) => { const el = ctx.panel.querySelector('#butv'); if (h && el && rute() === nå) el.innerHTML = utvikling(b, h, s, total); });
}
function utvikling(b: Bistand, h: Historikk, s: State, total: number) {
  const st = h.strenger;
  const sum = h.aar.map(() => 0);
  for (const r of h.rader) {
    if (s.k && r[1] !== s.k) continue;
    if (s.po != null && r[2] !== s.po) continue;
    if (s.p && slug(st[r[3]]) !== s.p) continue;
    if (s.gr && slug(st[r[4]]) !== s.gr) continue;
    if (s.l && slug(st[r[5]]) !== s.l) continue;
    if (s.om && slug(st[r[6]]) !== s.om) continue;
    sum[r[0]] += r[7];
  }
  const aar = [...h.aar, b.meta.aar], v = [...sum, total];
  const max = Math.max(1, ...v.map(Math.abs));
  const forrige = v[v.length - 2];
  const endring = forrige > 0 ? total / forrige - 1 : null;
  const første = v.findIndex((x) => x > 0);
  const lang = første >= 0 && første < v.length - 2 ? total / v[første] - 1 : null;
  // Valgt år i årsvelgeren (?ar=2024): bistanden har avtaledata bare for siste år, så tallet for det valgte året står først
  const valgt = Number(new URLSearchParams(location.search).get('ar')), vi = aar.indexOf(valgt);
  const valgtTxt = vi >= 0 && valgt !== b.meta.aar ? `<p class="aarinfo">I ${valgt} ble det utbetalt <b>${fmtKr(v[vi])}</b>. Avtalene og fordelingen på denne siden gjelder ${b.meta.aar}, siste år med fullstendige data fra Norad.</p>` : '';
  // Beløpene står i teksten under og i tooltip, så søylene får plass også på mobil.
  return `${valgtTxt}<h3>Utvikling</h3><div class="hist">${aar.map((y, i) => `<div title="${y}: ${fmtKr(v[i])}"><i style="height:${Math.max(2, (Math.max(0, v[i]) / max) * 54)}px"></i><b>${i === 0 || i === aar.length - 1 || y % 5 === 0 ? y : `’${String(y).slice(2)}`}</b></div>`).join('')}</div>
    <p class="sub">${fmtKr(total)} i ${b.meta.aar}, utbetalt, ikke justert for prisstigning.${endring !== null ? ` ${endring >= 0 ? 'Økt' : 'Redusert'} med ${pct(Math.abs(endring))} fra ${b.meta.aar - 1} (${fmtKr(forrige)})` : ''}${lang !== null && isFinite(lang) ? `${endring !== null ? ',' : ''} ${lang >= 1 ? `${endring !== null ? 'og ' : ''}${(1 + lang).toLocaleString('nb-NO', { maximumFractionDigits: lang >= 9 ? 0 : 1 })} ganger så mye som i ${aar[første]} (${fmtKr(v[første])})` : `${endring !== null ? 'og ' : ''}${lang >= 0 ? 'økt' : 'redusert'} med ${pct(Math.abs(lang))} fra ${aar[første]} (${fmtKr(v[første])})`}.` : endring !== null ? '.' : ''}${s.k ? ' Kapitler og poster blir noen ganger omorganisert, så et hopp kan skyldes at pengene er flyttet.' : ''}</p>`;
}

function panelOversikt(b: Bistand, s: State, as: Avtale[], d: Dim, gs: Grp[], total: number, ctx: Ctx) {
  const t = tittelFor(b, s);
  const np = new Set(as.map((a) => a.p)).size;
  const chips = (Object.keys(DIM) as Dim[]).filter((x) => !(x === 'kap' && s.k) && !(x === 'post' && s.po != null) && !(x === 'partner' && s.p) && !(x === 'land' && s.l) && !(x === 'spor' && s.sp))
    .map((x) => `<button aria-pressed="${x === d}" data-bh="${esc(hash({ ...s, g: x }))}">${DIM[x]}</button>`).join('');
  const partner = s.p ? b.partnere.find((p) => slug(p.navn) === s.p) : undefined;
  const sigs = !t.length ? b.signaler : [];
  return `<p class="type">Bistand · utbetalt i ${b.meta.aar}${s.k ? ` · kap. ${s.k}${s.po != null ? ` post ${s.po}` : ''}` : ''}</p>
    <h2>${esc(t[t.length - 1] ?? `Norsk bistand ${b.meta.aar}`)}</h2>
    <p class="amount">${fmtKr(total)}</p>
    <p class="sub">${t.length ? `${pct(total / b.meta.total)} av norsk bistand i ${b.meta.aar}. ` : ''}${as.length.toLocaleString('nb-NO')} ${as.length === 1 ? 'avtale' : 'avtaler'}${np > 1 ? ` med ${np.toLocaleString('nb-NO')} partnere` : ''}.</p>
    ${!t.length ? `<p>Dette er alle utbetalinger av norsk bistand i ${b.meta.aar}, avtale for avtale, slik Norad publiserer dem. Klikk deg ned fra budsjettkapittel og post til organisasjonen som fikk pengene, landet og selve avtalen. Der det finnes offentlige data om neste ledd, viser vi hvem som fikk pengene videre.</p>` : ''}
    ${budsjettLenke(b, s, ctx)}
    ${harUtvikling(s) ? '<div id="butv"></div>' : ''}
    ${!s.sp && as.length > 1 ? sporHtml(b, s, as, total) : ''}
    ${s.sp ? `<p class="sub">${esc(b.spor.find((x) => x.id === s.sp)?.forklaring ?? '')}</p>` : ''}
    ${s.k ? (() => { const h = ctx.signaler(s.po != null ? `post-${s.k}-${s.po}` : `kap-${s.k}`); return h ? `<h3>Signaler</h3>${h}` : ''; })() : ''}
    ${partner ? partnerInfo(b, partner, as, s) : ''}
    ${s.l && !s.p ? landInfo(b, s) : ''}
    <h3>Del opp etter</h3><div class="chips bchips">${chips}</div>
    ${gruppeListe(gs, s, total)}
    ${d !== 'avtale' && as.length > 1 ? `<h3>Største avtaler</h3>${gruppeListe(grupper(b, s, as, 'avtale'), s, total, 8)}` : ''}
    ${!t.length ? (() => { const h = ctx.signaler('omrade-utenriks'); return h ? `<h3>Funn fra Riksrevisjonen</h3>${h}` : ''; })() : ''}
    ${sigs.length ? `<h3>Verdt å se nærmere på</h3>${sigs.map((x) => sigHtml(b, x, s)).join('')}` : ''}
    ${kilder(b, ['norad', ...(b.kilder.kontroll && !t.length ? ['kontroll'] : [])])}
    ${!t.length ? `<p class="sub">Summen (${fmtKr(b.meta.total)}) er kontrollert mot Norads publiserte totaltall. Bistand regnes etter OECDs regler, så den omfatter også for eksempel utgifter til flyktninger i Norge og bistand over andre departementer, og den følger utbetalingsåret.</p>` : ''}`;
}

function partnerInfo(b: Bistand, p: { navn: string; gruppe: string; orgnr?: string }, as: Avtale[], s: State) {
  const idx = b.partnere.indexOf(p);
  const via = as.filter((a) => a.g >= 0);
  const iati = b.iati.perPartner[idx] ?? [];
  const fond = /^UNOCHA/.test(p.navn) ? Object.entries(b.ocha) : [];
  const alle = b.avtaler.filter((a) => a.p === idx || a.g === idx);
  const sumAlle = alle.reduce((t, a) => t + a.kr, 0);
  const filtrert = Object.keys(s).some((k) => k !== 'p' && k !== 'g');
  return `<p class="sub">${esc(p.gruppe)}${filtrert ? `. Totalt i ${b.meta.aar}, alle poster: <a href="#${esc(hash({ p: s.p }))}">${fmtKr(sumAlle)}</a>` : ''}</p>
    ${p.orgnr ? `<p><a href="#o-${p.orgnr}">Regnskap, administrasjon og alt ${esc(p.navn)} får fra det offentlige ›</a></p>` : ''}
    ${via.length ? `<p class="sub">${via.length} av avtalene gjennomføres av en annen organisasjon. <a href="#${esc(hash({ ...s, g: 'gjennomforer' }))}">Se hvem</a>.</p>` : ''}
    ${fond.length ? `<h3>Videre fra FNs landfond</h3><ul class="lst">${fond.sort((a, b) => b[1].norge_nok - a[1].norge_nok).map(([id, f]) => `<li><a href="#${esc(hash({ ...s, a: f.avtaler[0] }))}" style="flex:1;padding:9px 0">${esc(f.navn)}</a><span>${fmtKr(f.norge_nok)} · ${f.org.length} org.</span></li>`).join('')}</ul>` : ''}
    ${iati.length ? iatiListe(b, iati, p.navn) : ''}
    ${p.navn === 'Norfund' ? norfundHtml(b) : ''}`;
}

const SPORFARGE = ['#8a8f98', '#1f8a5b', '#c9792b', '#5b8fd1', '#9b6bc4', '#c4566b', '#3aa6a6', '#b0a27a'];
function sporHtml(b: Bistand, s: State, as: Avtale[], total: number) {
  if (!b.spor?.length || total <= 0) return '';
  const sum = b.spor.map(() => 0);
  for (const a of as) sum[a.spor] += beløp(a, s);
  const rader = b.spor.map((x, i) => ({ ...x, i, kr: sum[i] })).filter((x) => x.kr > 0);
  return `<h3>Hvor langt kan pengene følges?</h3>
    <div class="bspor" role="img" aria-label="Fordeling etter hvor langt pengene kan følges">${rader.map((x) => `<i style="flex:${Math.max(0, x.kr)};background:${SPORFARGE[x.i]}" title="${esc(x.tittel)}"></i>`).join('')}</div>
    <ul class="lst bsporl">${rader.map((x) => `<li><a href="#${esc(hash({ ...s, sp: x.id, g: undefined }))}" style="flex:1;padding:9px 0;white-space:normal"><b style="background:${SPORFARGE[x.i]}"></b>${esc(x.tittel)}<small class="sure">${esc(x.forklaring)}</small></a><span>${fmtKr(x.kr)} · ${pct(x.kr / total)}</span></li>`).join('')}</ul>
    <p class="sub">Beregnet: hver avtale er plassert i én kategori ut fra avtalepartner, bistandsform og hvilke åpne data vi har koblet til den.</p>`;
}

function landInfo(b: Bistand, s: State) {
  const navn = Object.keys(b.iso ?? {}).find((n) => slug(n) === s.l);
  const kode = navn ? b.iso![navn] : undefined;
  if (!kode) return '';
  const fond = Object.values(b.ocha).filter((f) => f.land === kode && f.avtaler.length);
  const iati = b.iati.perLand?.[kode] ?? [];
  const kurs = USDNOK(b);
  return `${fond.map((f) => `<h3>FNs humanitære landfond${f.region ? ' (regionalt)' : ''}</h3>
      <p class="sub">Norge ga ${fmtKr(f.norge_nok)} til ${esc(f.navn)} i ${b.meta.aar}. Fondet fordelte ${fmtKr(f.tildelt_usd * kurs)} til ${f.org.length} organisasjoner. <a href="#${esc(hash({ a: f.avtaler[0] }))}">Se hvem som fikk pengene</a>.</p>`).join('')}
    ${iati.length ? iatiListe(b, iati, '', 8, navn) : ''}`;
}

const kort = (s: string, fler = 0) => { const l = s.split(' | '); const n = fler + Math.max(0, l.length - 3); return n ? `${l.slice(0, 3).join(', ')} og ${n} til` : l.join(', '); };
function iatiListe(b: Bistand, xs: Iati[], navn: string, max = 10, land = '') {
  const kurs = USDNOK(b);
  const intro = land
    ? `FN-organisasjoner, Verdensbanken og andre som rapporterer til den internasjonale åpenhetsstandarden IATI, oppgir disse som de største aktivitetene i ${esc(land)} i ${b.meta.aar} der Norge er en av giverne. Beløpene gjelder hele aktiviteten, ikke bare den norske delen.`
    : `${esc(navn)} rapporterer til den internasjonale åpenhetsstandarden IATI. Her er de største aktivitetene i ${b.meta.aar} der Norge står som en av giverne, med hvem som gjennomfører dem. Beløpene gjelder hele aktiviteten, ikke bare den norske delen.`;
  return `<h3>${land ? 'Prosjekter i landet der Norge er giver' : 'Neste ledd: prosjekter der Norge er giver'}</h3>
    <p class="sub">${intro}</p>
    <ul class="lst">${xs.slice(0, max).map((x) => `<li><span style="flex:1;padding:9px 0;white-space:normal;color:inherit"><a href="https://d-portal.org/ctrack.html#view=act&aid=${encodeURIComponent(x.id)}" rel="noopener">${esc(x.tittel || x.id)}</a>
      <small class="sure">${esc([land ? x.rapportor : x.land, x.gjennomforer && x.gjennomforer !== x.rapportor ? 'Gjennomføres av ' + kort(x.gjennomforer, x.fler) : '', x.givere > 1 ? `${x.givere} givere` : ''].filter(Boolean).join(' · '))}</small></span><span>${x.usd ? '≈ ' + fmtKr(x.usd * kurs) : '–'}</span></li>`).join('')}</ul>
    ${kilder(b, ['iati'])}`;
}

function norfundHtml(b: Bistand, max = 15) {
  const n = b.norfund; if (!n) return '';
  const sumNye = n.nye.reduce((t, x) => t + x.nok, 0);
  const li = (x: NfInv) => `<li><span style="flex:1;padding:9px 0;white-space:normal;color:inherit">${esc(x.navn)}<small class="sure">${esc([x.sektor, x.under, x.land.slice(0, 3).map(([l]) => l).join(', '), x.mandat, x.instrument === 'Loans' ? 'lån' : x.instrument === 'Equity' ? 'egenkapital' : x.instrument === 'Funds' ? 'fond' : x.instrument].filter(Boolean).join(' · '))}</small></span><span>${fmtKr(x.nok)}</span></li>`;
  return `<h3>Neste ledd: hvor Norfund investerte i ${b.meta.aar}</h3>
    <p class="sub">Norfund investerer statens kapital i selskaper, banker og fond i utviklingsland. Kapitalen blandes med tilbakebetalinger og avkastning fra tidligere investeringer, så en krone fra budsjettet kan ikke knyttes til én investering. Dette er de ${n.nye.length} nye investeringene Norfund forpliktet seg til i ${b.meta.aar}, til sammen ${fmtKr(sumNye)}.</p>
    <ul class="lst">${n.nye.slice(0, max).map(li).join('')}${n.nye.length > max ? `<li><span>og ${n.nye.length - max} til</span><span></span></li>` : ''}</ul>
    <details><summary>Hele porteføljen: ${n.antallAktive} aktive investeringer, ${fmtKr(n.aktiveSum)} forpliktet</summary><ul class="lst">${n.aktive.slice(0, 60).map(li).join('')}</ul></details>
    ${kilder(b, ['norfund'])}`;
}

// ---------- Avtale ----------
const norgesDel = (f: Fond, usd: number) => (f.norge_nok * usd) / (f.tildelt_usd || 1);
function sporSlutt(b: Bistand, a: Avtale, harNeste: boolean, fond = false): string {
  const P = b.partnere[a.p];
  if (P.navn === 'Norfund') return 'Norfund publiserer hver investering med beløp, men ikke hvilken del av statens kapital som gikk til hvilken investering. Selskapene og fondene Norfund investerer i, rapporterer til Norfund.';
  if (/^MPTF/.test(P.navn)) return 'Dette er et FN-fellesfond forvaltet av MPTF-kontoret. Fondet overfører pengene videre til FN-organisasjoner, og overføringene vises per fond på mptf.undp.org. Dataene finnes ikke i et format vi har kunnet koble automatisk ennå.';
  if (fond) return 'OCHA publiserer hvilke organisasjoner og prosjekter fondet finansierte. Prosjektrapportene, og eventuelle underpartnere hos hver organisasjon, er ikke åpne data.';
  if (harNeste) return 'Lenger enn dette finnes det ikke offentlige data på avtalenivå.';
  if (/Kjernestøtte/.test(a.type)) return `Dette er kjernestøtte. Pengene går inn i ${P.navn} sitt felles budsjett sammen med andre lands bidrag, og kan ikke følges videre krone for krone. Organisasjonens egne årsrapporter og revisjon viser hva fellesbudsjettet går til.`;
  if (/Norske organisasjoner|Lokale|Internasjonale organisasjoner|andre giverland/.test(P.gruppe)) return `${P.navn} rapporterer bruken av pengene til Norad, men rapportene og eventuelle videre tildelinger til lokale partnere publiseres ikke som åpne data. Organisasjonens årsrapport og revisorberetning er neste kilde.`;
  if (/Myndigheter|Offentlig sektor i mottakerland/.test(P.gruppe)) return 'Pengene går til myndighetene i mottakerlandet og blir en del av deres budsjett. Videre bruk følges opp gjennom landets egne regnskaper og revisjon.';
  if (/Norsk offentlig/.test(P.gruppe)) return `${P.navn} er en norsk statlig virksomhet. Bruken av pengene revideres av Riksrevisjonen.`;
  return 'Lenger enn dette finnes det ikke offentlige data om hvem som fikk pengene.';
}

function avtalePanel(b: Bistand, a: Avtale[], s: State, ctx: Ctx) {
  const x = a[0];
  const P = b.partnere[x.p];
  const G = x.g >= 0 ? b.partnere[x.g] : undefined;
  const d = b.detaljer[x.nr] ?? {};
  const nrUrl = `https://resultater.norad.no/avtale/${encodeURIComponent(d.ramme ?? x.nr)}`;
  const tot = a.reduce((t, y) => t + y.kr, 0);
  const fondene = Object.values(b.ocha).filter((f) => f.avtaler.includes(x.nr));
  const fond = fondene[0];
  const iati = b.iati.perAvtale[(d.ramme ?? x.nr).replace(/-\d+$/, '')] ?? [];
  const kurs = USDNOK(b);
  // Til venstre: partner og budsjettpost. Til høyre: neste ledd.
  const right: VLink[] = [];
  if (G) right.push({ node: { id: '#' + hash({ gj: slug(G.navn) }), label: G.navn, value: tot, clickable: true, title: `Gjennomføres av ${G.navn}` }, value: Math.max(tot, 1) });
  else if (fond) {
    const per = new Map<string, number>();
    for (const f of fondene) for (const o of f.org) per.set(o.navn, (per.get(o.navn) ?? 0) + norgesDel(f, o.usd));
    // Regionale avtaler kan dekke flere fond: skaler slik at strømmen til høyre summerer til avtalens beløp.
    const sk = tot / ([...per.values()].reduce((t, v) => t + v, 0) || 1);
    const os = [...per.entries()].map(([n, v]) => [n, v * sk] as [string, number]).sort((a, b) => b[1] - a[1]);
    for (const [navn, v] of os.slice(0, 12)) right.push({ node: { id: 'b-o-' + navn, label: navn, value: v, clickable: false, calc: true, title: `${navn}: Norges bidrag fordelt i samme forhold som fondets tildelinger, beregnet` }, value: v });
    const rest = os.slice(12).reduce((t, [, v]) => t + v, 0);
    if (rest > 0) right.push({ node: { id: 'b-o-rest', label: `Øvrige (${os.length - 12})`, value: rest, clickable: false, calc: true }, value: rest });
  } else if (P.navn === 'Norfund' && b.norfund?.nye.length) {
    const nye = b.norfund.nye, sum = nye.reduce((t, y) => t + y.nok, 0);
    for (const y of nye.slice(0, 12)) right.push({ node: { id: 'b-nf-' + y.navn, label: y.navn, value: (y.nok / sum) * tot, clickable: false, calc: true, title: `${y.navn}: avtalens beløp fordelt som Norfunds nye investeringer i ${b.meta.aar}, beregnet` }, value: (y.nok / sum) * tot });
    const rest = nye.slice(12).reduce((t, y) => t + y.nok, 0);
    if (rest > 0) right.push({ node: { id: 'b-nf-rest', label: `Øvrige (${nye.length - 12})`, value: (rest / sum) * tot, clickable: false, calc: true }, value: (rest / sum) * tot });
  } else if (iati.length) for (const y of iati.slice(0, 8)) right.push({ node: { id: 'b-i-' + y.id, label: y.gjennomforer || y.rapportor, value: Math.max(y.usd * kurs, 1), clickable: false, calc: true, title: y.tittel }, value: Math.max(y.usd * kurs, 1) });
  if (!right.length) right.push({ node: { id: 'b-slutt', label: 'Sporet slutter her', value: Math.max(tot, 1), clickable: false, calc: true }, value: Math.max(tot, 1) });
  clearStage(ctx);
  ctx.flow.render({
    center: { id: 'b-senter', label: x.tittel, value: Math.max(tot, 1), clickable: false, title: `${x.nr}: ${x.tittel}` },
    left: [{ node: { id: '#' + hash({ p: slug(P.navn) }), label: P.navn, value: tot, clickable: true, title: `Avtalepartner: ${P.navn}` }, value: Math.max(tot, 1) }],
    right,
  });

  const aar = Object.entries(d.aar ?? {}).sort();
  const max = Math.max(1, ...aar.map(([, v]) => Math.abs(v)));
  const ledd: string[] = [
    `<li><b>Statsbudsjettet</b> kap. ${x.kap} post ${x.post}: ${esc(b.kapitler[x.kap]?.poster[x.post] ?? '')}</li>`,
    `<li><b>Forvaltet av</b> ${esc(x.forvalter === 'NORAD' ? 'Norad' : x.forvalter.replace(/^UD - /, 'Utenriksdepartementet, '))}</li>`,
    `<li><b>Avtalepartner</b> <a href="#${esc(hash({ p: slug(P.navn) }))}">${esc(P.navn)}</a> <small>(${esc(P.gruppe)})</small></li>`,
  ];
  if (G) ledd.push(`<li><b>Gjennomfører</b> <a href="#${esc(hash({ gj: slug(G.navn) }))}">${esc(G.navn)}</a></li>`);
  if (fond) ledd.push(`<li><b>Videre fra fondet</b> ${fondene.reduce((t, f) => t + f.org.length, 0)} tildelinger til organisasjoner fra ${fondene.map((f) => esc(f.navn) + '-fondet').join(', ')} i ${b.meta.aar}. Se under.</li>`);
  else if (P.navn === 'Norfund' && b.norfund) ledd.push(`<li><b>Videre</b> Norfund forpliktet seg til ${b.norfund.nye.length} nye investeringer i selskaper, banker og fond i ${b.meta.aar}. Se under.</li>`);
  else if (iati.length) ledd.push(`<li><b>Videre</b> ${iati.length} aktiviteter hos ${esc(iati[0].rapportor)} oppgir denne avtalen som finansiering. Se under.</li>`);
  ledd.push(`<li class="end"><b>Sporet slutter her.</b> ${esc(sporSlutt(b, x, !!(fond || iati.length || G), !!fond))}</li>`);

  const fondHtml = fondene.map((f) => {
    const andel = f.norge_usd / (f.innbetalt_usd || 1);
    return `<h3>Hvem fikk pengene fra ${esc(f.navn)}-fondet</h3>
      <p class="sub">Fondet fikk ${fmtKr(f.innbetalt_usd * kurs)} fra ${f.givere} givere i ${b.meta.aar}. Norge betalte ${fmtKr(f.norge_nok)} (${pct(andel)}). Fondet tildelte ${fmtKr(f.tildelt_usd * kurs)} til ${f.org.length} organisasjoner samme år. Pengene blandes i fondet, så «Norges del» er beregnet: det norske bidraget fordelt i samme forhold som tildelingene.${f.region ? ' Norad har én regional avtale for flere av disse landfondene, og summen stemmer med OCHAs tall for fondene samlet.' : f.stemmer ? ' Norads og OCHAs tall for det norske bidraget stemmer overens.' : ''}${f.adm_usd ? ` Fondet budsjetterte ${fmtKr(f.adm_usd * kurs)} til egen drift (${pct(f.adm_usd / (f.adm_usd + f.tildelt_usd))}).` : ''}</p>
      <ul class="lst">${f.org.slice(0, 25).map((o) => `<li><span style="flex:1;padding:9px 0;white-space:normal;color:inherit">${esc(o.navn)}<small class="sure">${esc(OT[o.type] ?? o.type)} · ${o.prosjekter} prosjekt${o.prosjekter > 1 ? 'er' : ''} · hele tildelingen ${fmtKr(o.usd * kurs)}</small></span><span>${fmtKr(norgesDel(f, o.usd))}</span></li>`).join('')}
      ${f.org.length > 25 ? `<li><span>og ${f.org.length - 25} til</span><span></span></li>` : ''}</ul>`;
  }).join('') + (fond ? kilder(b, ['ocha']) : '');

  ctx.panel.innerHTML = `<p class="type">Avtale ${esc(x.nr)}${d.type ? ` · ${esc(d.type)}` : ''}</p>
    <h2>${esc(x.tittel)}</h2>
    <p class="amount">${fmtKr(tot)}</p><p class="sub">Utbetalt i ${b.meta.aar}${x.land.length ? ` · ${x.land.map(([l]) => esc(l)).slice(0, 4).join(', ')}${x.land.length > 4 ? ` og ${x.land.length - 4} til` : ''}` : ''}</p>
    <p id="bbeskr" class="sub">Laster beskrivelse …</p>
    <h3>Hvem får pengene?</h3><ol class="chain">${ledd.join('')}</ol>
    ${fondHtml}
    ${!fond && iati.length ? iatiListe(b, iati, iati[0].rapportor) : ''}
    ${P.navn === 'Norfund' ? norfundHtml(b) : ''}
    <h3>Avtalen</h3>
    <dl class="bdl">
      ${d.fra ? `<div><dt>Periode</dt><dd>${d.fra}–${d.til ?? ''}</dd></div>` : ''}
      ${d.avtalt ? `<div><dt>Avtalt beløp</dt><dd>${fmtKr(d.avtalt)}</dd></div>` : ''}
      ${d.totalt ? `<div><dt>Utbetalt og planlagt</dt><dd>${fmtKr(d.totalt)}</dd></div>` : ''}
      <div><dt>Formål</dt><dd>${esc(x.omrade)}</dd></div>
      <div><dt>Bistandsform</dt><dd>${esc(x.type)}</dd></div>
      <div><dt>Sektor</dt><dd>${esc(x.sektor.replace(/^\d+ - /, ''))}</dd></div>
    </dl>
    ${d.avtalt && d.totalt && d.totalt > d.avtalt * 1.05 && d.totalt - d.avtalt > 1e6 ? `<article class="sig lav"><span class="tag">Mer enn avtalt</span><span class="tag calc">Beregnet</span><h4>Utbetalt og planlagt er ${pct(d.totalt / d.avtalt - 1)} over avtalt beløp</h4><p class="why"><b>Kan ha en god grunn:</b> Avtalen kan være utvidet med et tillegg som ikke er registrert som nytt avtalebeløp, eller beløpet kan være påvirket av valutakurs.</p></article>` : ''}
    ${aar.length ? `<h3>Utbetalinger per år</h3><div class="hist">${aar.map(([y, v]) => `<div><i style="height:${Math.max(2, (Math.abs(v) / max) * 54)}px${v < 0 ? ';background:var(--acc)' : ''}"></i><span>${fmtKr(v)}</span><b>${y}</b></div>`).join('')}</div><p class="sub">${Number(aar[aar.length - 1][0]) > b.meta.aar ? 'Siste år er planlagt, ikke utbetalt.' : ''}${d.ramme ? ` Tallene gjelder hele rammeavtalen ${esc(d.ramme)}${d.underavtaler ? ` med ${d.underavtaler} underavtaler` : ''}.` : ''}</p>` : ''}
    ${x.land.length > 1 ? `<h3>Land</h3><ul class="lst">${x.land.map(([l, k]) => `<li><a href="#${esc(hash({ l: slug(l) }))}" style="flex:1;padding:9px 0">${esc(l)}</a><span>${fmtKr(k)}</span></li>`).join('')}</ul>` : ''}
    <p class="src">Se avtalen hos Norad: <a href="${esc(nrUrl)}" rel="noopener">${esc(d.ramme ?? x.nr)}</a></p>
    ${kilder(b, ['norad', 'avtaler'])}`;
  beskrivelser().then((t) => { const el = ctx.panel.querySelector('#bbeskr'); if (!el) return; if (t[x.nr]) { el.textContent = t[x.nr]; el.className = ''; } else el.remove(); });
  void s;
}

// ---------- Søk ----------
/** Treff blant avtalepartnere, gjennomførere og land. Tom liste før dataene er lastet. */
/** Siste år med avtaledata (null før bistanden er lastet) */
export const dataAar = () => B?.meta.aar ?? null;
export function sok(t: string, norm: (s: string) => string): { navn: string; hva: string; kr: number; hash: string; land?: string }[] {
  if (!B) return [];
  const b = B;
  const p = new Map<number, number>(), g = new Map<number, number>(), l = new Map<string, number>();
  for (const a of b.avtaler) {
    p.set(a.p, (p.get(a.p) ?? 0) + a.kr);
    if (a.g >= 0) g.set(a.g, (g.get(a.g) ?? 0) + a.kr);
    for (const [x, k] of a.land) l.set(x, (l.get(x) ?? 0) + k);
  }
  const ut: { navn: string; hva: string; kr: number; hash: string; start: boolean; land?: string }[] = [];
  // Alle ordene må finnes, i hvilken som helst rekkefølge («bistand ukraina»)
  const ord = t.split(/\s+/).filter(Boolean), m = (s: string) => { const y = norm(s); return ord.every((o) => y.includes(o)); };
  for (const [i, kr] of p) if (m(b.partnere[i].navn)) ut.push({ navn: b.partnere[i].navn, hva: 'bistandspartner', kr, hash: hash({ p: slug(b.partnere[i].navn) }), start: norm(b.partnere[i].navn).startsWith(t) });
  for (const [i, kr] of g) if (!p.has(i) && m(b.partnere[i].navn)) ut.push({ navn: b.partnere[i].navn, hva: 'gjennomfører bistand', kr, hash: hash({ gj: slug(b.partnere[i].navn) }), start: norm(b.partnere[i].navn).startsWith(t) });
  for (const [x, kr] of l) if (m(x) || (ord.length > 1 && m(`Bistand til ${x}`))) ut.push({ navn: `Bistand til ${x}`, hva: 'land', kr, hash: hash({ l: slug(x) }), start: norm(x).startsWith(t), land: x });
  return ut.sort((a, b) => Number(b.start) - Number(a.start) || b.kr - a.kr).slice(0, 6);
}

// ---------- Inngang ----------
export async function route(h: string, ctx: Ctx) {
  bind(ctx.crumbs); bind(ctx.panel);
  if (!B) { ctx.panel.innerHTML = '<p class="sub">Laster bistandsdata …</p>'; }
  const b = await load();
  const s = parse(h);
  ctx.crumbs.innerHTML = crumbs(b, s);
  ctx.hint.textContent = `Bistand som faktisk ble utbetalt i ${b.meta.aar}, avtale for avtale. Klikk til høyre for å gå et ledd videre, til venstre for å gå tilbake. Stiplet betyr beregnet eller at sporet slutter.`;
  const as = utvalg(b, s);
  // Lenker fra lenger ned på siden (f.eks. bistandsbåndet) skal vise flyten.
  const r = ctx.crumbs.getBoundingClientRect();
  if (r.top < 0 || r.top > innerHeight * 0.6) ctx.crumbs.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (s.a && as.length) { avtalePanel(b, as, s, ctx); document.title = `${as[0].tittel} – Skatteflyt`; return; }
  const total = as.reduce((t, a) => t + beløp(a, s), 0);
  const d = nesteDim(b, s, as);
  const gs = grupper(b, s, as, d);
  flowView(b, s, as, d, gs, total, ctx);
  ctx.panel.innerHTML = panelOversikt(b, s, as, d, gs, total, ctx);
  fyllUtvikling(b, s, total, ctx);
  const t = tittelFor(b, s);
  document.title = `${t[t.length - 1] ?? 'Bistand'} – Skatteflyt`;
}

import './style.css';
import type { Graph, GNode, Flyt, Signal, Leder, YtelseDim } from './types.ts';
import { Flow, type View, type VLink, type VNode } from './flow.ts';
import { fmtKr, pct, kr, esc } from './format.ts';
import { IKON } from './ikoner.ts';
import * as bistand from './bistand.ts';
import { setupInnsikt } from './innsikt.ts';
import * as mott from './mottakere.ts';
import { setupUrl, rute, nav, slugify } from './url.ts';
import { lagSti } from './sti.ts';
import { setupSider, settNodeTittel, naarSideVises } from './sider.ts';
import { leadHtml } from './lead.ts';
import { setupShare, perCapTxt, projectGrowth, population, KPI_KILDE, KPI_AAR } from './stories.ts';
import { setupAvvik } from './avvik.ts';
import { setupSammenlign } from './sammenlign.ts';
import { setupForslag, forslagAar } from './forslag.ts';
import { beregnSkatt, dinSkattHtml, SATSER } from './dinskatt.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

interface RNode extends GNode { synth?: boolean }

let G: Graph;
const byId = new Map<string, RNode>();
const outF = new Map<string, Flyt[]>();
const inF = new Map<string, Flyt[]>();
const sigBy = new Map<string, Signal[]>();
let tax = 0;
let flow: Flow;

const TYPE: Record<string, string> = {
  statskasse: 'Statens felles konto', inntektsgruppe: 'Inntekter', inntekt: 'Inntektskilde', omrade: 'Område (departement)',
  kapittel: 'Budsjettkapittel', programkategori: 'Del av folketrygden', post: 'Budsjettpost', mottaker: 'Mottaker', prosjekt: 'Prosjekt', gruppe: 'Samlet gruppe',
};
const SIGTYPE: Record<string, string> = { revisjon: 'Revisjonsfunn', overskridelse: 'Kostnadsøkning', konsulenter: 'Konsulentbruk', forsinkelse: 'Forsinkelse', konkurranse: 'Konkurranse', kontrakt: 'Endret kontrakt', annet: 'Annet' };

const PG: Record<string, [string, string, string]> = {
  drift: ['Drift', 'Lønn, husleie og andre kostnader for å drive statlige virksomheter.', '#10223a'],
  investering: ['Investeringer', 'Bygg, veier, utstyr og annet som varer i mange år.', '#356b9f'],
  'statlige-fond': ['Til andre statlige regnskaper', 'Overføringer til statlige fond og regnskaper utenfor statskassen.', '#7b8a9c'],
  kommuner: ['Til kommuner og fylker', 'Overføringer til kommuner og fylkeskommuner.', '#4fb3e8'],
  private: ['Til bedrifter, organisasjoner og personer', 'Tilskudd og stønader til private, for eksempel pensjoner, trygd, tilskudd til bedrifter og organisasjoner.', '#ff7a1a'],
  utlan: ['Utlån og kapital', 'Utlån, aksjer og kapitalinnskudd. Pengene kan komme tilbake.', '#b9c6d3'],
};

/** Summerer postene under en node etter hvem som får pengene (postnummerets gruppe). */
const pgMemo = new Map<string, Record<string, number>>();
function byPostgroup(id: string): Record<string, number> {
  if (pgMemo.has(id)) return pgMemo.get(id)!;
  const acc: Record<string, number> = {};
  const n = byId.get(id)!;
  if (n.type === 'post' && n.postgruppe) acc[n.postgruppe] = baseValue(n); // alltid budsjettåret, så minnet gjelder uansett valgt år
  else for (const f of outF.get(id) ?? []) {
    if (byId.get(f.til)!.type === 'mottaker') continue;
    const sub = byPostgroup(f.til);
    const tot = Object.values(sub).reduce((a, b) => a + b, 0) || 1;
    for (const [k, v] of Object.entries(sub)) acc[k] = (acc[k] ?? 0) + (v / tot) * f.belop;
  }
  pgMemo.set(id, acc);
  return acc;
}
/** «Visste du at»: ett overraskende tall per område, regnet ut fra tallene på siden, med utregningen rett under. */
function visste(n: RNode) {
  if (n.type !== 'omrade' || tidligereAar()) return '';
  const v = baseValue(n), navn = label(n), hvem = navn.replace(/^Til /, '');
  if (v <= 0) return '';
  const punkt = (t: string) => t.replace(/\.$/, '') + '.';
  const barn = (outF.get(n.id) ?? []).filter((f) => f.til !== 'statskassen').map((f) => ({ n: byId.get(f.til)!, v: f.belop })).filter((x) => x.n && !x.n.synth);
  const fakta: { tekst: string; regnet: string }[] = [];
  // 1) Én del dominerer
  const topp = barn[0];
  if (topp && barn.length > 1 && topp.v / v >= 0.5)
    fakta.push({ tekst: `${pct(topp.v / v)} av pengene til ${hvem} går til én ting: ${punkt(visNavn(topp.n))}`, regnet: `${fmtKr(topp.v)} av ${fmtKr(v)} i budsjettet for ${G.meta.aar}.` });
  // 2) Stor endring fra i fjor
  const prev = n.historikk?.[String(G.meta.aar - 1)];
  if (prev && Math.abs(v / prev - 1) >= 0.25)
    fakta.push({ tekst: `pengene til ${hvem} er ${pct(Math.abs(v / prev - 1))} ${v > prev ? 'høyere' : 'lavere'} enn i ${G.meta.aar - 1}.`, regnet: `${fmtKr(v)} i ${G.meta.aar} mot ${fmtKr(prev)} i ${G.meta.aar - 1}, ikke justert for prisstigning.` });
  // 3) Mer enn flere andre hovedområder til sammen (bare områdene på øverste nivå, og bare de som teller: minst en tidel)
  const topp1 = new Set((outF.get('statskassen') ?? []).map((f) => f.til));
  if (topp1.has(n.id) && !n.ikkeForbruk) {
    const andre = [...topp1].map((id) => byId.get(id)!).filter((x) => x && x.type === 'omrade' && !x.ikkeForbruk && x.id !== n.id).map((x) => ({ x, v: baseValue(x) })).filter((x) => x.v < v && x.v >= v * 0.1).sort((a, b) => b.v - a.v);
    const valgt: typeof andre = []; let sumA = 0;
    for (const a of andre) if (sumA + a.v < v && valgt.length < 3) { valgt.push(a); sumA += a.v; }
    if (valgt.length >= 2)
      fakta.push({ tekst: `${navn} får mer enn ${valgt.slice(0, -1).map((a) => label(a.x)).join(', ')} og ${label(valgt[valgt.length - 1].x)} til sammen.`,
        regnet: `${fmtKr(v)} mot ${valgt.map((a) => fmtKr(a.v)).join(' + ')} = ${fmtKr(sumA)} i budsjettet for ${G.meta.aar}.` });
  }
  // 4) Per innbygger per dag: alltid mulig
  const per = v / population(G).n / 365;
  fakta.push({ tekst: `${navn} tilsvarer ${per >= 10 ? Math.round(per).toLocaleString('nb-NO') : per.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} kr per innbygger hver dag.`,
    regnet: `${fmtKr(v)} ÷ ${population(G).n.toLocaleString('nb-NO')} innbyggere ÷ 365 dager.` });
  const f = fakta[0];
  return `<div class="visste"><p><b>Visste du at</b> ${esc(f.tekst)}</p><p class="sub">Slik er det regnet: ${esc(f.regnet)}</p></div>`;
}

function history(n: RNode) {
  const h = n.historikk;
  if (!h || n.type === 'statskasse') return '';
  const now = baseValue(n); // budsjettåret, uansett hvilket år som er valgt
  const years = [...Object.keys(h).sort(), String(G.meta.aar)];
  const vals = years.map((y) => (y === String(G.meta.aar) ? now : h[y]));
  const max = Math.max(...vals);
  const prev = h[String(G.meta.aar - 1)];
  const ch = prev ? (now - prev) / prev : null;
  // Hva forklarer endringen? Det underpunktet som endret seg mest, når det står for minst en tredel av endringen
  let storst = '';
  if (prev && ch !== null && Math.abs(ch) >= 0.005) {
    const d = now - prev, py = String(G.meta.aar - 1);
    // Bare underpunkter med tall for i fjor, og kapitler (et kapittelnummer uten tall i fjor er nytt)
    const under = (outF.get(n.id) ?? []).map((f) => byId.get(f.til)).filter((c): c is RNode => !!c && !c.synth && (c.historikk?.[py] !== undefined || c.type === 'kapittel'));
    const best = under.map((c) => ({ c, d: baseValue(c) - (c.historikk?.[py] ?? 0), ny: c.historikk?.[py] === undefined })).filter((x) => Math.sign(x.d) === Math.sign(d)).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
    if (under.length > 1 && best && Math.abs(best.d) >= Math.abs(d) / 3)
      storst = ` Størst endring: <a href="#n-${esc(best.c.id)}">${esc(visNavn(best.c))}</a>, ${best.d >= 0 ? '+' : '−'}${fmtKr(Math.abs(best.d))}${best.ny ? ` (nytt kapittel i ${G.meta.aar}, pengene kan ha ligget i et annet kapittel før)` : ''}.`;
  }
  const navn = n.tidligereNavn ? Object.entries(n.tidligereNavn).map(([y, s]) => `${y}: «${esc(s)}»`).join(', ') : '';
  return `<h3>Utvikling</h3><div class="hist">${years.map((y, i) => `<button class="lnk" data-aar="${y}" title="Følg pengene i ${y}"${Number(y) === AAR ? ' aria-current="true"' : ''}><i style="height:${Math.max(2, (vals[i] / max) * 54)}px"></i><span>${fmtKr(vals[i])}</span><b>${y}</b></button>`).join('')}</div><p class="sub">Klikk på et år for å følge pengene det året.</p>
    ${ch !== null && Math.abs(ch) < 0.005 ? `<p class="sub">Omtrent uendret fra ${G.meta.aar - 1}, ikke justert for prisstigning. Prisstigningen er typisk 3–4 % i året, så i faste kroner er det litt mindre.</p>` : ch !== null ? `<p class="sub">${ch >= 0 ? 'Økt' : 'Redusert'} med ${pct(Math.abs(ch))} (${ch >= 0 ? '+' : '−'}${fmtKr(Math.abs(now - prev))}) fra ${G.meta.aar - 1}, ikke justert for prisstigning.${storst} Prisstigningen er typisk 3–4 % i året. Omorganiseringer kan gi store hopp.</p>` : ''}
    ${navn ? `<p class="sub">Tidligere navn: ${navn}</p>` : ''}
    ${n.flytting ? `<p class="sub">${esc(n.flytting)}</p>` : ''}`;
}

function pgBar(id: string) {
  const g = byPostgroup(id);
  const tot = Object.values(g).reduce((a, b) => a + b, 0);
  // Inntektene er ikke øremerket, så fordelingen på mottakere hører til statskassen og utgiftene, ikke til en inntekt
  if (!tot || byId.get(id)!.type === 'post' || byId.get(id)!.side === 'inn') return '';
  const rows = Object.entries(g).sort((a, b) => b[1] - a[1]);
  return `<h3>Hvem får pengene?${tidligereAar() ? ` (fordelingen i ${G.meta.aar})` : ''}</h3><div class="pgbar">${rows.map(([k, v]) => `<i style="flex:${v / tot};background:${PG[k][2]}" title="${esc(PG[k][0])}: ${pct(v / tot)}"></i>`).join('')}</div>
    <ul class="lst pgl">${rows.map(([k, v]) => `<li><span class="sw" style="background:${PG[k][2]}"></span><span style="flex:1;color:inherit" title="${esc(PG[k][1])}">${esc(PG[k][0])}</span><span>${pct(v / tot)}</span></li>`).join('')}</ul>
    <p class="sub">Inndelingen følger postnummeret i budsjettet, som viser hvem pengene går til.</p>`;
}

// ---------- Data ----------
function index(g: Graph) {
  G = g;
  for (const n of Object.values(g.noder)) byId.set(n.id, n);
  for (const f of g.flyt) {
    (outF.get(f.fra) ?? outF.set(f.fra, []).get(f.fra)!).push(f);
    (inF.get(f.til) ?? inF.set(f.til, []).get(f.til)!).push(f);
  }
  for (const a of [outF, inF]) for (const l of a.values()) l.sort((x, y) => y.belop - x.belop);
  sti = lagSti(byId, outF, inF, g.relasjoner);
  for (const s of g.signaler) for (const n of s.noder) (sigBy.get(n) ?? sigBy.set(n, []).get(n)!).push(s);
}
const baseValue = (n: RNode) => n.belop ?? Math.max(sum(inF.get(n.id)), sum(outF.get(n.id)));
// ---------- Valgt år ----------
// Budsjettet har saldert budsjett for tidligere år på område, kapittel og post (historikk). Inntektene og fordelingen
// på mottakere finnes bare for årets budsjett, så de vises ikke for tidligere år.
let AAR = 0;
const tidligereAar = () => AAR !== G.meta.aar;
const ymemo = new Map<string, number>();
function yearValue(n: RNode): number {
  if (ymemo.has(n.id)) return ymemo.get(n.id)!;
  ymemo.set(n.id, 0);
  const h = n.historikk?.[String(AAR)];
  const v = h != null ? h : n.side === 'inn' || n.type === 'mottaker' || n.type === 'prosjekt' || n.type === 'post' ? 0
    : (outF.get(n.id) ?? []).filter((f) => f.til !== 'statskassen').reduce((t, f) => t + yearValue(byId.get(f.til)!), 0);
  ymemo.set(n.id, v);
  return v;
}
const value = (n: RNode) => (AAR && tidligereAar() ? yearValue(n) : baseValue(n));
/** Flytene for valgt år: tidligere år har bare utgiftssiden ned til post. */
function aarFlyt(list: Flyt[], dir: 'inn' | 'ut'): Flyt[] {
  if (!tidligereAar()) return list;
  return list.map((f) => { const o = byId.get(dir === 'ut' ? f.til : f.fra)!; const me = byId.get(dir === 'ut' ? f.fra : f.til)!;
    return { ...f, belop: o.side === 'inn' || o.type === 'mottaker' ? 0 : dir === 'ut' ? yearValue(o) : yearValue(me) }; })
    .filter((f) => f.belop > 0).sort((a, b) => b.belop - a.belop);
}
const sum = (l?: Flyt[]) => (l ?? []).reduce((s, f) => s + f.belop, 0);
const label = (n: RNode) => n.kort ?? n.navn;
/** Navnet vi viser: poster uten budsjettfaguttrykk som «overslagsbevilgning» og «kan overføres» (hele navnet står under). */
const visNavn = (n: RNode) => (n.type === 'post' && n.kort ? n.kort : n.navn);

/** Signaler på noden og alt som ligger under den i strømmen. */
const deepMemo = new Map<string, Signal[]>();
function deepSignals(id: string, seen = new Set<string>()): Signal[] {
  if (deepMemo.has(id)) return deepMemo.get(id)!;
  if (seen.has(id)) return [];
  seen.add(id);
  const out = new Set<Signal>(sigBy.get(id) ?? []);
  for (const f of outF.get(id) ?? []) if (f.til !== 'statskassen') deepSignals(f.til, seen).forEach((s) => out.add(s));
  for (const r of G.relasjoner.filter((r) => r.fra === id)) (sigBy.get(r.til) ?? []).forEach((s) => out.add(s));
  const res = [...out];
  deepMemo.set(id, res);
  return res;
}

/** Lange lister samles: de 12 største og en «Øvrige»-node man kan klikke seg inn i. */
function grouped(center: string, list: Flyt[], dir: 'inn' | 'ut'): Flyt[] {
  if (list.length <= 13) return list;
  const keep = list.slice(0, 12), rest = list.slice(12);
  const id = `${center}--ovrige-${dir}${tidligereAar() ? '-' + AAR : ''}`;
  if (!byId.has(id)) {
    const total = sum(rest);
    byId.set(id, { id, type: 'gruppe', navn: `Øvrige (${rest.length})`, side: byId.get(center)!.side, synth: true, ikkeForbruk: byId.get(center)!.ikkeForbruk,
      forklaring: `De ${rest.length} minste postene, samlet for å gjøre bildet lesbart.` });
    const link: Flyt = dir === 'ut' ? { fra: center, til: id, belop: total, kilde: rest[0].kilde } : { fra: id, til: center, belop: total, kilde: rest[0].kilde };
    if (dir === 'ut') { outF.set(id, rest); inF.set(id, [link]); } else { inF.set(id, rest); outF.set(id, [link]); }
  }
  const total = sum(rest);
  return [...keep, dir === 'ut' ? { fra: center, til: id, belop: total, kilde: rest[0].kilde } : { fra: id, til: center, belop: total, kilde: rest[0].kilde }];
}

// ---------- Nivåer under budsjettposten ----------
// Når en node ikke har flere ledd i budsjettstrømmen, henter vi neste nivå fra detaljdataene:
// mottakere i Støtteregisteret, leverandører i TED, regnskap etter art, stønadsmottakere fordelt
// på fylke eller alder, eller bistandsavtalene. Der sporet stopper, står det hvorfor.
interface Under { id: string; navn: string; links: VLink[]; note: string; kilde?: { tittel: string; url: string } }
const STOPP: Record<string, string> = {
  drift: 'Driftsutgifter går til lønn, husleie og kjøp i virksomheten selv. Regnskap fordelt på art og leverandører finnes ikke for denne virksomheten i dataene våre ennå.',
  investering: 'Investeringer går til bygg, anlegg og utstyr. Leverandørene finnes ikke i dataene våre for denne posten ennå.',
  private: 'Mottakerne av denne posten er ikke publisert i Støtteregisteret eller i tilskuddsdataene vi henter ennå.',
  kommuner: 'Pengene fordeles til kommuner og fylker. Fordelingen per kommune er ikke hentet for denne posten ennå.',
  'statlige-fond': 'Pengene settes inn i et statlig fond eller selskap, som forvalter dem videre.',
  utlan: 'Dette er utlån og kapitalinnskudd som skal betales tilbake, ikke forbruk.',
};
const isOrgnr = (x?: string | null) => !!x && /^\d{9}$/.test(x);
function orgLinks(rows: { orgnr?: string | null; navn: string; sum: number }[], rest: { antall: number; sum: number }, restLabel: string): VLink[] {
  const top = rows.filter((r) => r.sum > 0).slice(0, 12);
  const links: VLink[] = top.map((r, i) => {
    const ok = isOrgnr(r.orgnr) && orgs.has(r.orgnr!);
    return { node: { id: ok ? 'org-' + r.orgnr : `u-${i}`, label: titleCase(r.navn), title: titleCase(r.navn), value: r.sum, clickable: ok }, value: r.sum };
  });
  if (rest.sum > 0) links.push({ node: { id: 'u-rest', label: `${rest.antall.toLocaleString('nb-NO')} ${restLabel}`, value: rest.sum, clickable: false }, value: rest.sum });
  return links;
}
const kapId = (n: RNode) => (n.kap ? 'kap-' + n.kap : '');
/** Største post i kapitlet med gitt postgruppe, slik at kapittelnivådata vises ett sted. */
function largestIn(n: RNode, groups: string[]) {
  const posts = (outF.get(kapId(n)) ?? []).map((f) => byId.get(f.til)!).filter((p) => p?.type === 'post' && groups.includes(p.postgruppe ?? ''));
  return posts.sort((a, b) => value(b) - value(a))[0]?.id === n.id;
}
function under(n: RNode, ogsaMedBarn = false): Under | null {
  if ((!ogsaMedBarn && (outF.get(n.id) ?? []).length) || n.side === 'inn' || n.synth || n.type === 'prosjekt') return null;
  const v = value(n);
  // Bistand: avtalene og landene fra Norad
  if ((n.type === 'post' || n.type === 'kapittel') && n.kap && bistand.erBistand(n.kap)) {
    const h = bistand.hashFor(n.kap, n.type === 'post' ? n.post : undefined);
    return { id: 'bistand', navn: 'Avtaler og land', links: [{ node: { id: '#' + h, label: 'Avtaler, mottakere og land', value: v, clickable: true }, value: v }], note: 'Bistandsstatistikken fra Norad viser hvem som fikk pengene, i hvilke land og gjennom hvilke avtaler.' };
  }
  // Tilskudd: mottakerne i Støtteregisteret eller tilskuddsdataene
  const S = G.stotte;
  const giv = S?.givere.find((g) => g.node === n.id) ?? (n.type === 'post' && n.postgruppe && ['private', 'statlige-fond'].includes(n.postgruppe) ? S?.givere.find((g) => g.node === kapId(n)) : undefined);
  if (S && giv?.mottakere.length) {
    const k = G.kilder[giv.kilde ?? S.kilde];
    return { id: 'mottakere', navn: 'Mottakere', links: orgLinks(giv.mottakere, giv.resten ?? { antall: 0, sum: 0 }, 'andre mottakere'), kilde: k,
      note: `Mottakerne er tildelingene fra ${titleCase(giv.navn)} i ${giv.aar ?? S.aar}. Det er et annet år og en annen kilde enn budsjettet, så summen trenger ikke stemme med posten.${giv.node === kapId(n) ? ' Kilden oppgir støtte per giver, ikke per post, så dette er mottakerne for hele kapitlet.' : ''}` };
  }
  // Stønader: hvem mottakerne er (fordelt etter andel av personene)
  const yd = G.ytelseDimensjoner?.ytelser.find((y) => y.node === n.id);
  const dim = yd?.dimensjoner.find((d) => d.id === 'fylke') ?? yd?.dimensjoner.find((d) => d.rader.length > 2);
  if (yd && dim && yd.fordel !== false) {
    const tot = dim.rader.reduce((a, r) => a + r.antall, 0);
    return { id: dim.id, navn: dim.navn, links: dim.rader.filter((r) => r.antall > 0).sort((a, b) => b.antall - a.antall).map((r, i) => ({ node: { id: `u-${i}`, label: r.navn, title: `${r.navn}: ${r.antall.toLocaleString('nb-NO')} ${yd.hvem}`, value: (v * r.antall) / tot, clickable: false, calc: true }, value: (v * r.antall) / tot })),
      kilde: dim.kilde, note: `Beløpet er fordelt etter hvor mange ${yd.hvem} det er i hver gruppe (${dim.navn.toLowerCase()}, ${dim.aar}), så det er beregnet. Se panelet for alder, kjønn og andre fordelinger.` };
  }
  // Stønader til personer: antall mottakere (opplysninger om hver enkelt er taushetsbelagt)
  const yt = n.type === 'post' && n.postgruppe === 'private' ? G.ytelser?.rader.find((r) => r.node === n.id || r.node === kapId(n)) : undefined;
  if (yt && yt.personer) {
    const lbl = `${yt.personer.toLocaleString('nb-NO')} personer`;
    return { id: 'personer', navn: 'Personer', links: [{ node: { id: 'u-pers', label: lbl, title: `${lbl} fikk ${yt.navn.toLowerCase()} i ${G.ytelser!.aar}`, value: v, clickable: false }, value: v }], kilde: G.kilder[G.ytelser!.kilde],
      note: `${yt.navn} ble utbetalt til ${lbl} i ${G.ytelser!.aar}, i snitt ${kr(Math.round(yt.sum / yt.personer / 1000) * 1000)} per person i året. Pengene går til enkeltpersoner, og opplysninger om hver mottaker er taushetsbelagt, så sporet stopper her.` };
  }
  // Innkjøp: leverandørene virksomheten har tildelt kontrakter
  const kj = G.kjopere?.find((k) => k.node === n.id) ?? (n.type === 'post' && ['drift', 'investering'].includes(n.postgruppe ?? '') ? G.kjopere?.find((k) => k.node === kapId(n)) : undefined);
  const vk = n.type === 'post' && n.postgruppe === 'drift' ? G.virksomheter?.find((x) => x.node === kapId(n)) : undefined;
  if (vk && (!kj || largestIn(n, ['drift']) || !(kj.topp.length))) {
    const y = Object.keys(vk.aar).sort().pop()!, a = vk.aar[y];
    const rows: [string, number][] = [['Lønn', a.lonn], ['Konsulenter', a.konsulenter - a.ikt], ['IKT-konsulenter', a.ikt], ['Innleid arbeidskraft', a.vikarer]]; // konsulenter inkluderer IKT-konsulenter (artskonto 670–673)
    const annet = a.drift - rows.reduce((s, r) => s + r[1], 0);
    if (annet > 0) rows.push(['Husleie, utstyr og annen drift', annet]);
    return { id: 'art', navn: 'Utgiftsart', links: rows.filter((r) => r[1] > 0).map(([l, x], i) => ({ node: { id: `u-${i}`, label: l, value: x, clickable: false }, value: x })), kilde: G.kilder['regnskap'] ?? undefined,
      note: `Slik fordelte ${titleCase(vk.navn)} driftsutgiftene i statsregnskapet for ${y}, etter art. Det gjelder hele virksomheten, ikke bare denne posten.${kj ? ' Leverandørene virksomheten har brukt, finner du under investeringsposten eller i panelet.' : ''}` };
  }
  if (kj?.topp.length) {
    const topSum = kj.topp.reduce((s, l) => s + l.sum, 0);
    const links = orgLinks(kj.topp, { antall: Math.max(0, kj.leverandorer - kj.topp.length), sum: Math.max(0, kj.sum - topSum) }, 'andre leverandører');
    // Kontraktsverdi over flere år kan være større enn posten: bredden fordeles på postens beløp, beløpet som står er det faktiske
    const skala = kj.sum > v && v > 0 ? v / kj.sum : 1;
    if (skala < 1) links.forEach((l) => { l.vis = l.value; l.value *= skala; });
    return { id: 'leverandorer', navn: 'Leverandører', links, kilde: G.kilder[kj.kilde],
      note: `Leverandørene ${kj.navn} har tildelt kontrakter siden ${maaned(kj.fra)}, fra kunngjøringer i TED. Det er avtalt verdi over flere år for hele virksomheten, ikke årets utbetaling fra denne posten.` };
  }
  // Mottaker med org.nr.: profilen med støtte og kontrakter
  if (isOrgnr(n.orgnr) && orgs.has(n.orgnr!)) return { id: 'profil', navn: 'Selskapet', links: [{ node: { id: 'org-' + n.orgnr, label: 'Støtte og kontrakter', value: v, clickable: true }, value: v }], note: 'Se alt selskapet har fått av støtte og kontrakter fra det offentlige.' };
  // Sporet stopper: si hvorfor
  const folketrygd = n.kap && n.kap >= 2500 && n.kap < 2800 && n.postgruppe === 'private';
  const why = folketrygd ? 'Pengene utbetales til enkeltpersoner etter regler i folketrygdloven. Opplysninger om hver mottaker er taushetsbelagt, og antall mottakere er ikke hentet for denne ytelsen ennå.' : n.type === 'post' ? STOPP[n.postgruppe ?? ''] : n.type === 'mottaker' ? 'Dette er den endelige mottakeren i budsjettet. Vi har ikke funnet støtte, kontrakter eller regnskap for den i dataene våre.' : '';
  return why ? { id: 'stopp', navn: '', links: [], note: why } : null;
}
// ---------- Dimensjoner: velg hva nivået under skal deles opp etter ----------
// Hver node kan ha flere måter å dele opp pengene på. Valget står i adressen som ?fordelt=<id>.
const lnk = (l: string, x: number, i: number, title?: string, calc?: boolean): VLink => ({ node: { id: `d-${i}`, label: l, title: title ?? l, value: x, clickable: false, calc }, value: x });
// ---------- Kryss: drill videre i en fordeling (fylke › alder › kjønn) ----------
// Valgene står i adressen som ?fylke=Nordland&alder=18-34+år. Bare stønader med krysstabell fra SSB har dette.
const KX_NAVN: Record<string, string> = { fylke: 'Fylke', alder: 'Alder', kjonn: 'Kjønn' };
const kryssFor = (n: RNode) => G.ytelseDimensjoner?.ytelser.find((y) => y.node === n.id)?.dimensjoner.find((d) => d.kryss?.rader.length);
/** Valgte verdier i krysset, i rekkefølgen dimensjonene har. */
function kxValg(n: RNode): [string, string][] {
  const K = kryssFor(n)?.kryss; if (!K || tidligereAar()) return [];
  const q = new URLSearchParams(location.search);
  return K.dims.filter((d) => q.has(d)).map((d) => [d, q.get(d)!] as [string, string]).filter(([d, x]) => K.rader.some((r) => (r as any)[d] === x));
}
const kxKey = () => { const q = new URLSearchParams(location.search); return ['fylke', 'alder', 'kjonn'].map((k) => q.get(k) ?? '').join('|'); };
/** Radene i krysset som passer valgene. Kjønn er «Begge kjønn» til det er valgt eller er dimensjonen vi deler på. */
function kxRader(n: RNode, valg: [string, string][], dim?: string) {
  const K = kryssFor(n)!.kryss!;
  return K.rader.filter((r) => valg.every(([d, x]) => (r as any)[d] === x) && (dim === 'kjonn' || valg.some(([d]) => d === 'kjonn') ? r.kjonn !== 'Begge kjønn' : r.kjonn === 'Begge kjønn'));
}
/** Beløpet som hører til valgene, fordelt etter antall personer. */
function kxVerdi(n: RNode, valg: [string, string][]) {
  const tot = kxRader(n, []).reduce((a, r) => a + r.antall, 0);
  return tot ? (value(n) * kxRader(n, valg).reduce((a, r) => a + r.antall, 0)) / tot : 0;
}
const kxTekst = (valg: [string, string][]) => valg.map(([, x]) => x).join(', ');
function kxDims(n: RNode, valg: [string, string][]): Under[] {
  const D = kryssFor(n)!, K = D.kryss!, yd = G.ytelseDimensjoner!.ytelser.find((y) => y.node === n.id)!;
  const tot = kxRader(n, []).reduce((a, r) => a + r.antall, 0), v = value(n);
  const rest = K.dims.filter((d) => !valg.some(([x]) => x === d));
  return rest.map((dim) => {
    const m = new Map<string, { antall: number; prosent: number | null }>();
    for (const r of kxRader(n, valg, dim)) { const k = (r as any)[dim] as string, e = m.get(k); if (e) { e.antall += r.antall; e.prosent = null; } else m.set(k, { antall: r.antall, prosent: r.prosent }); }
    const videre = rest.length > 1;
    const rows = [...m].filter(([, x]) => x.antall > 0);
    if (dim === 'fylke') rows.sort((a, b) => b[1].antall - a[1].antall);
    const hvor = valg.length ? ` (${kxTekst(valg)})` : '';
    return { id: 'kx-' + dim, navn: KX_NAVN[dim] ?? dim, kilde: D.kilde, links: rows.map(([k, x], i) => {
      const t = `${k}${hvor}: ${x.antall.toLocaleString('nb-NO')} ${yd.hvem}${x.prosent != null ? `, ${String(x.prosent).replace('.', ',')} % av ${dim === 'kjonn' ? 'alle i gruppen' : 'befolkningen i gruppen'}` : ''}`;
      return { node: { id: videre ? `kx:${dim}=${k}` : `d-${i}`, label: k, title: t, value: (v * x.antall) / tot, clickable: videre, calc: true }, value: (v * x.antall) / tot }; }),
      note: `${valg.length ? `${kxTekst(valg)}: ` : ''}beløpet er fordelt etter hvor mange ${yd.hvem} det er i hver gruppe (${D.uttrekk}). Det er beregnet, fordi SSB oppgir antall personer, ikke utbetalt beløp per gruppe.${videre ? ' Klikk på en gruppe for å dele den videre opp.' : ''}` };
  });
}

function dimsFor(n: RNode): Under[] {
  const d: Under[] = [];
  if (tidligereAar() || n.synth) return d;
  const kv = kxValg(n);
  if (kv.length) return kxDims(n, kv);
  if ((outF.get(n.id) ?? []).length) d.push({ id: 'budsjett', navn: n.type === 'statskasse' ? 'Område' : n.type === 'omrade' ? 'Kapittel' : n.type === 'kapittel' ? 'Post' : 'Mottaker', links: [], note: '' });
  const u = under(n, true);
  const kxu = u && (u.id === 'fylke' || u.id === 'kjonn') && kryssFor(n) ? kxDims(n, []).find((x) => x.id === 'kx-' + u.id) : undefined;
  if (kxu) d.push({ ...kxu, id: u!.id, navn: u!.navn }); else if (u?.links.length) d.push(u);
  // Stønader: alle fordelingene SSB har (alder, kjønn, fylke, diagnose …)
  const yd = G.ytelseDimensjoner?.ytelser.find((y) => y.node === n.id);
  // Ytelser der beløpet per person varierer mye mellom gruppene (alderspensjon) fordeles ikke etter antall i strømmen
  for (const dim of yd?.fordel === false ? [] : yd?.dimensjoner ?? []) {
    if (d.some((x) => x.id === dim.id) || dim.rader.length < 2) continue;
    if (dim.kryss) continue; // krysset vises som klikkbare grupper i fylke og kjønn
    if (dim.id.endsWith('-aldersjustert')) continue; // samme antall som uten justering, så samme fordeling av beløpet
    const kx = kryssFor(n)?.kryss;
    if (kx && (dim.id === 'fylke' || dim.id === 'kjonn')) { const u = kxDims(n, []).find((x) => x.id === 'kx-' + dim.id); if (u) { d.push({ ...u, id: dim.id, navn: dim.navn }); continue; } }
    const tot = dim.rader.reduce((a, r) => a + r.antall, 0), v = value(n);
    const rader = dim.rekkefolge === 'fast' ? dim.rader : [...dim.rader].sort((a, b) => b.antall - a.antall);
    d.push({ id: dim.id, navn: dim.navn, kilde: dim.kilde, links: rader.filter((r) => r.antall > 0).map((r, i) => lnk(r.navn, (v * r.antall) / tot, i, `${r.navn}: ${r.antall.toLocaleString('nb-NO')} ${yd!.hvem}${r.prosent != null ? ` (${String(r.prosent).replace('.', ',')} %)` : ''}`, true)),
      note: `Beløpet er fordelt etter hvor mange ${yd!.hvem} det er i hver gruppe (${dim.navn.toLowerCase()}, ${dim.uttrekk}). Det er beregnet, fordi SSB oppgir antall personer, ikke utbetalt beløp per gruppe.` });
  }
  // Støtte: etter formål og virkemiddel
  const S = G.stotte, giv = S?.givere.find((g) => g.node === n.id);
  if (giv) {
    const f = new Map<string, number>(); for (const m of giv.mottakere) f.set(m.formaal ?? 'Uten oppgitt formål', (f.get(m.formaal ?? 'Uten oppgitt formål') ?? 0) + m.sum);
    if (f.size > 1) d.push({ id: 'formal', navn: 'Formål', kilde: G.kilder[giv.kilde ?? S!.kilde], links: [...f].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, x], i) => lnk(k, x, i)),
      note: `De største mottakerne fra ${titleCase(giv.navn)} gruppert etter formålet som står i registeret. De ${giv.resten?.antall ?? 0} minste mottakerne er ikke med.` });
    const ins = Object.entries(giv.instrument ?? {}).filter(([, x]) => x > 0);
    if (ins.length > 1) d.push({ id: 'virkemiddel', navn: 'Virkemiddel', kilde: G.kilder[giv.kilde ?? S!.kilde], links: ins.sort((a, b) => b[1] - a[1]).map(([k, x], i) => lnk(k, x, i)),
      note: `Alle tildelingene fra ${titleCase(giv.navn)} etter type støtte, slik giveren har registrert dem.` });
  }
  // År og konsulenter per år vises ikke som grener: årene er ikke deler av beløpet. De står i panelet («Utvikling» og «Lønn og konsulenter»), og året velges øverst.
  return d;
}
const fordelt = () => new URLSearchParams(location.search).get('fordelt') ?? '';
/** Dimensjonen som er valgt for noden, eller den første. */
function valgtDim(n: RNode) { const ds = dimsFor(n); return ds.find((x) => x.id === fordelt()) ?? ds[0]; }
function dimChips(n: RNode) {
  const ds = dimsFor(n), v = valgtDim(n);
  const kv = kxValg(n);
  const valgt = kv.length ? `<span>Valgt</span>${kv.map(([d, x]) => `<button data-kxf="${esc(d)}" aria-label="Fjern ${esc(x)}">${esc(x)} ✕</button>`).join('')}` : '';
  $('dims').innerHTML = valgt + (ds.length > 1 || kv.length ? `<span>Del opp etter</span>${ds.map((x) => `<button data-dim="${esc(x.id)}"${x.id === v?.id ? ' aria-pressed="true"' : ''}>${esc(x.navn)}</button>`).join('')}` : '');
}
function underPanel(n: RNode) {
  const vd = valgtDim(n);
  const u = vd && vd.id !== 'budsjett' ? vd : vd?.id === 'budsjett' ? null : under(n);
  if (!u) return '';
  const kv = kxValg(n);
  if (kv.length) {
    const r = kxRader(n, kv), ant = r.reduce((a, x) => a + x.antall, 0), p = r.length === 1 ? r[0].prosent : null, yd = G.ytelseDimensjoner!.ytelser.find((y) => y.node === n.id)!, kb = kryssFor(n)?.kildeBef;
    return `<div class="under kx"><h3>${esc(kxTekst(kv))}</h3><p><b>${fmtKr(kxVerdi(n, kv))}</b> <span class="tag calc">Beregnet</span> · ${ant.toLocaleString('nb-NO')} ${esc(yd.hvem)}${p != null ? `, ${String(p).replace('.', ',')} % av befolkningen i gruppen` : ''}.</p>
      <p>${u.links.length > 1 ? `Under: fordelt etter ${esc(u.navn.toLowerCase())}. ` : ''}${esc(u.note)}</p>${u.kilde ? `<p class="src">Kilde: <a href="${esc(u.kilde.url)}" rel="noopener">${esc(u.kilde.tittel)}</a>${p != null && kb ? `. Andelen er regnet mot folketallet i <a href="${esc(kb.url)}" rel="noopener">${esc(kb.tittel)}</a>` : ''}</p>` : ''}</div>`;
  }
  return `<div class="under${u.links.length ? '' : ' stopp'}"><h3>${!u.links.length ? 'Her stopper sporet' : vd && vd.id !== 'budsjett' && dimsFor(n).length > 1 ? `Fordelt etter ${esc(u.navn.toLowerCase())}` : 'Nivået under'}</h3><p>${esc(u.note)}</p>${u.kilde ? `<p class="src">Kilde: <a href="${esc(u.kilde.url)}" rel="noopener">${esc(u.kilde.tittel)}</a></p>` : ''}</div>`;
}

/** Din del av skatten (for eksempel «37 700 kr») når skatten er fylt inn, for utgifter som regnes som forbruk. */
const dinDel = (n: RNode) => (tax && n.side === 'ut' && !n.ikkeForbruk && n.type !== 'prosjekt' && n.type !== 'statskasse' ? kr((value(n) / G.meta.forbruk) * tax) : undefined);
// Ikoner der de hjelper å kjenne igjen noden: statskassen, inntektene, områdene og mottakertypene. Kapitler og poster får ingen, de ville bare gjentatt områdets ikon.
const IKON_ID: Record<string, string> = {
  statskassen: 'landmark', 'inn-skatter': 'receipt', 'inn-petroleum': 'fuel', 'inn-spu': 'piggy-bank', 'inn-annet': 'coins', 'inn-tilbakebetalinger': 'undo-2', 'inn-lan': 'hand-coins',
  'omrade-statsstyre': 'landmark', 'omrade-folketrygden': 'heart-handshake', 'omrade-spu': 'piggy-bank', 'omrade-kdd': 'house', 'omrade-helse': 'hospital', 'omrade-statsbankene': 'banknote',
  'omrade-forsvar': 'shield', 'omrade-finans': 'coins', 'omrade-samferdsel': 'train-front', 'omrade-kunnskap': 'graduation-cap', 'omrade-arbeid': 'briefcase', 'omrade-justis': 'scale',
  'omrade-utenriks': 'globe', 'omrade-bfd': 'baby', 'omrade-petroleum': 'fuel', 'omrade-landbruk': 'wheat', 'omrade-klima': 'leaf', 'omrade-kultur': 'drama', 'omrade-dfd': 'monitor',
  'omrade-nfd': 'factory', 'omrade-energi': 'zap', 'omrade-forvaltningsbedrifter': 'building-2', 'omrade-stortinget': 'landmark', 'omrade-regjeringen': 'landmark', 'omrade-kongehuset': 'crown',
  'omrade-hoyesterett': 'gavel',
};
const IKON_ORG: Record<string, string> = {
  kommune: 'map-pin', kommuner: 'map-pin', fylkeskommune: 'map-pin', fylkeskommuner: 'map-pin', helseforetak: 'hospital', 'regionalt helseforetak': 'hospital', foretak: 'hospital',
  'privat ideelt sykehus': 'hospital', sykehusprosjekt: 'hospital', universitet: 'graduation-cap', 'høyskole': 'graduation-cap', skole: 'graduation-cap', forskningssektor: 'flask-conical', forskningsmottaker: 'flask-conical', kulturmottaker: 'drama', jordbruk: 'wheat',
  jordbruksforetak: 'wheat', 'næringsmiddelindustri': 'wheat', organisasjon: 'users', selskap: 'building-2', stiftelse: 'building-2', trossamfunn: 'church', stat: 'flag', virksomhet: 'landmark', offentlig: 'landmark',
};
const ikonSvg = (k?: string) => (k && IKON[k] ? `<svg class="pico" viewBox="0 0 24 24" aria-hidden="true">${IKON[k]}</svg>` : '');
const ikonFor = (n: RNode): string | undefined => IKON_ID[n.id] ?? (n.type === 'prosjekt' ? 'construction' : n.type === 'mottaker' && n.orgType ? IKON_ORG[n.orgType] : undefined);
function vnode(n: RNode): VNode {
  return { id: n.id, label: label(n), value: value(n), clickable: true, icon: ikonFor(n), flag: deepSignals(n.id).some((s) => s.styrke !== 'ukjent'), calc: n.beregnet, din: dinDel(n),
    title: n.navn + (n.type === 'post' ? ` (kap. ${n.kap}, post ${n.post})` : n.kap ? ` (kap. ${n.kap})` : '') };
}

function view(id: string): View {
  const n = byId.get(id)!;
  const ins = grouped(id, aarFlyt(inF.get(id) ?? [], 'inn'), 'inn');
  const outs = grouped(id, aarFlyt(outF.get(id) ?? [], 'ut'), 'ut');
  const kv = kxValg(n);
  if (kv.length) {
    const x = kxVerdi(n, kv), opp = kv.slice(0, -1);
    return { center: { id: n.id + '--kx', label: kv[kv.length - 1][1], title: `${n.navn}: ${kxTekst(kv)}`, value: x, clickable: false, calc: true },
      left: [{ node: { id: 'kx-opp', label: opp.length ? kxTekst(opp) : label(n), title: 'Tilbake ett nivå', value: x, clickable: true }, value: x }],
      right: valgtDim(n)?.links ?? [] };
  }
  const right = (() => { const vd = valgtDim(n); return vd && vd.id !== 'budsjett' ? vd.links : outs.length ? outs.map<VLink>((f) => ({ node: vnode(byId.get(f.til)!), value: f.belop })) : tidligereAar() ? [] : under(n)?.links ?? []; })();
  // Ingen grener til høyre: si hvorfor rett under strømmen, ikke bare i panelet (som ligger langt nede på mobil)
  const sl = $('slutt'), u = right.length ? null : tidligereAar() ? { note: `Fordelingen under denne noden finnes bare for ${G.meta.aar}.` } : under(n);
  sl.hidden = !u?.note; if (u?.note) sl.innerHTML = `<b>Her stopper sporet</b>${esc(u.note)}`;
  // En inntekt uten noe til venstre: her begynner strømmen
  if (!u && n.side === 'inn' && !ins.length) { sl.hidden = false; sl.innerHTML = '<b>Her begynner pengestrømmen</b>Dette er en av statens inntekter. Budsjettet viser ikke hvem som betaler den, så sporet bakover stopper her. Følg pengene til høyre for å se hvor de går.'; }
  return {
    center: { ...vnode(n), clickable: false },
    left: ins.map<VLink>((f) => ({ node: vnode(byId.get(f.fra)!), value: f.belop })),
    right,
  };
}

/** Sti fra statskassen til noden, for brødsmuler. */
function trail(id: string): RNode[] {
  const path: RNode[] = [];
  let cur: string | undefined = id;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n = byId.get(cur)!;
    path.unshift(n);
    if (cur === 'statskassen') break;
    if (n.side === 'inn') cur = outF.get(cur)?.[0]?.til;
    else cur = inF.get(cur)?.[0]?.fra ?? G.relasjoner.find((r) => r.til === cur)?.fra;
  }
  if (path[0]?.id !== 'statskassen') path.unshift(byId.get('statskassen')!);
  return path.filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
}

// ---------- Visning ----------
function share(n: RNode) {
  const v = value(n);
  if (tidligereAar()) return n.side === 'inn' ? `Inntektene finnes foreløpig bare for ${G.meta.aar}` : `${pct(v / value(byId.get('statskassen')!))} av statens utgifter i ${AAR}`;
  if (n.side === 'inn') return `${pct(v / G.meta.total)} av statens inntekter i ${G.meta.aar}`;
  return `${pct(v / G.meta.total)} av statens utgifter i ${G.meta.aar}`;
}

// «2023-11» → «november 2023»
const maaned = (s: string) => /^\d{4}-\d{2}/.test(s) ? new Date(s.slice(0, 7) + '-01').toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' }) : s;

// ---------- Hva betyr et kutt eller en økning? ----------
// Et mekanisk regnestykke: beløpet endres med valgt prosent, og alle ledd under endres like mye i prosent.
function endring(n: RNode) {
  if (n.id === 'statskassen' || n.ikkeForbruk || n.side !== 'ut' || n.type === 'prosjekt' || value(n) < 1e7) return '';
  return `<details class="endr" data-node="${esc(n.id)}"><summary>Hva betyr et kutt eller en økning?</summary>
    <label class="endrl"><span>Endring: <b id="endpct">−5 %</b></span><input type="range" id="endsl" min="-30" max="30" step="1" value="-5" aria-label="Endring i prosent"></label>
    <div id="endut">${endringTekst(n, -5)}</div></details>`;
}
function endringTekst(n: RNode, p: number) {
  const v = value(n), d = v * p / 100;
  if (!p) return '<p class="sub">Flytt glidebryteren for å se hva en endring betyr.</p>';
  const ord = d < 0 ? 'mindre' : 'mer';
  const befolkning = population(G).n; // samme folketall som «Per innbygger» ellers i panelet
  // Hva er omtrent like stort? Det kapitlet som ligger nærmest beløpet, utenom kapitlet selv og det som ligger over
  const tr = new Set(trail(n.id).map((x) => x.id));
  let lik: RNode | undefined, best = Infinity;
  for (const k of byId.values()) if (k.type === 'kapittel' && !k.ikkeForbruk && !tr.has(k.id)) { const e = Math.abs(Math.log(value(k) / Math.abs(d))); if (e < best) { best = e; lik = k; } }
  const ut = (outF.get(n.id) ?? []).filter((f) => !byId.get(f.til)?.synth).slice(0, 5);
  const Y = G.ytelser?.rader.find((r) => r.node === n.id);
  const lov = trail(n.id).some((x) => x.id === 'omrade-folketrygden') || !!Y;
  return `<ul class="lst">
      <li><span style="flex:1;color:inherit">${d < 0 ? 'Kutt' : 'Økning'}</span><span><b>${fmtKr(Math.abs(d))}</b></span></li>
      ${befolkning ? `<li><span style="flex:1;color:inherit">Per innbygger</span><span>${kr(Math.abs(d) / befolkning)} ${ord} i året</span></li>` : ''}
      ${tax ? `<li><span style="flex:1;color:inherit">For deg, med skatten du skrev inn</span><span>${kr(Math.abs(d) / G.meta.forbruk * tax)} ${ord} i året</span></li>` : ''}
      ${Y ? `<li><span style="flex:1;color:inherit;white-space:normal">Per mottaker, hvis alle ${Math.round(Y.personer).toLocaleString('nb-NO')} får like mye ${d < 0 ? 'mindre' : 'mer'}</span><span>${kr(Math.abs(d) / Y.personer)} i året</span></li>` : ''}
      ${lik && best < 0.7 ? `<li><span style="flex:1;color:inherit;white-space:normal">Omtrent like mye som hele</span><span><button data-go="${esc(lik.id)}">kap. ${esc(String(lik.kap ?? ''))} ${esc(lik.navn)}</button> (${fmtKr(value(lik))})</span></li>` : ''}
    </ul>
    ${ut.length ? `<p class="sub" style="margin-top:10px">Hvis endringen fordeles likt i prosent på dem som får pengene:</p><ul class="lst">${ut.map((f) => { const t = byId.get(f.til)!; return `<li><button data-go="${esc(t.id)}">${esc(t.kort ?? t.navn)}</button><span>${d < 0 ? '−' : '+'}${fmtKr(Math.abs(f.belop * p / 100))}</span></li>`; }).join('')}</ul>` : ''}
    <p class="sub">Dette er et mekanisk regnestykke med årets bevilgning. Stortinget bestemmer selv hvordan en endring fordeles.${lov ? ' Utgiftene her følger av regelverket (rettigheter), så beløpet endres først når satsene eller vilkårene endres.' : ''}</p>`;
}

function yours(n: RNode) {
  if (n.side !== 'ut' || n.type === 'prosjekt') return '';
  if (n.ikkeForbruk) return `<div class="yours">Ikke forbruk: dette er sparing i oljefondet eller utlån som betales tilbake, så det regnes ikke inn i din skatt.</div>`;
  if (!tax) return `<div class="yours"><button type="button" class="lnk" data-tilskatt>Skriv inn lønna eller skatten din</button>, så ser du hvor mye av den som går hit.</div>`;
  return `<div class="yours">Av din skatt: <b>${kr((value(n) / G.meta.forbruk) * tax)}</b> i året</div>`;
}

/** Når signalet ikke har en egen forklaring, vises en generell for typen, merket som generell. */
const GENERELL: Record<string, string> = {
  revisjon: 'Riksrevisjonens merknader gjelder ofte rutiner, kontroll og dokumentasjon. En merknad betyr ikke i seg selv at penger er tapt.',
  overskridelse: 'Kostnader kan øke fordi prosjektet er utvidet eller endret, fordi bygg og anlegg har blitt dyrere enn vanlig prisstigning, eller fordi anslaget var for lavt fra start.',
  forsinkelse: 'Store prosjekter kan bli forsinket av endret omfang, krevende grunnforhold, leverandørproblemer eller bevisste valg om å utsette for å holde kostnadene nede.',
  konkurranse: 'Spesialiserte leveranser har få aktuelle leverandører, og få tilbud kan likevel gi riktig pris.',
  konsulenter: 'Innleid kompetanse kan være billigere enn å ansette for kortvarige behov, for eksempel i store IT- og byggeprosjekter.',
  kontrakt: 'Kontrakter endres ofte fordi behovet endrer seg underveis.',
  annet: 'Tallet sier ikke alene om pengene er brukt godt eller dårlig.',
};
function sigCard(s: Signal, withGo = false) {
  const tall = s.tall?.length ? `<dl>${s.tall.map((t) => `<div><dt>${esc(t.etikett)}</dt><dd>${esc(t.verdi)}</dd></div>`).join('')}</dl>` : '';
  const src = s.kilder.map((k) => `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>`).join(' · ');
  return `<article class="sig ${s.styrke === 'ukjent' ? 'ukjent' : s.styrke === 'lav' ? 'lav' : ''}">
    <span class="tag">${esc(SIGTYPE[s.type] ?? s.type)}</span>${s.styrke === 'ukjent' ? '<span class="tag calc">Hull i dataene</span>' : ''}
    <${withGo ? 'h3' : 'h4'}>${esc(s.tittel)}</${withGo ? 'h3' : 'h4'}><p>${esc(s.sammendrag)}</p>${tall}
    ${s.mulige_forklaringer ? `<p class="why"><b>Kan ha en god grunn:</b> ${esc(s.mulige_forklaringer)}</p>` : GENERELL[s.type] ? `<p class="why"><b>Kan ha en god grunn</b> (generelt for denne typen signal, ikke undersøkt for akkurat dette)<b>:</b> ${esc(GENERELL[s.type])}</p>` : ''}
    ${src ? `<p class="s">Kilde: ${src}${s.sikkerhet ? ` · Sikkerhet: ${esc(s.sikkerhet)}` : ''}</p>` : ''}
    ${withGo ? `<button class="go" data-go="${esc(s.noder[0])}">Vis i flyten ›</button>` : ''}</article>`;
}

function list(title: string, flows: Flyt[], key: 'fra' | 'til', max = 8) {
  if (!flows.length) return '';
  // Et tidligere år: beløpene for det året (bare budsjettnodene har tall bakover), største først
  const tidl = tidligereAar();
  const kr = (f: Flyt) => (!tidl ? f.belop : key === 'til' ? value(byId.get(f.til)!) : flows.length === 1 ? value(byId.get(f.til)!) : NaN);
  const fl = tidl ? flows.filter((f) => !(kr(f) === 0)).sort((a, b) => (kr(b) || 0) - (kr(a) || 0)) : flows;
  if (!fl.length) return '';
  const rows = fl.slice(0, max).map((f) => { const n = byId.get(f[key])!; return `<li><button data-go="${esc(n.id)}">${esc(label(n))}</button><span>${Number.isNaN(kr(f)) ? '' : fmtKr(kr(f))}</span></li>`; }).join('');
  const more = fl.length > max ? `<li><span>og ${fl.length - max} til</span><span></span></li>` : '';
  return `<h3>${title}${tidl ? ` i ${AAR}` : ''}</h3><ul class="lst">${rows}${more}</ul>`;
}

/** Bistandskapitler: lenke ned til avtalene og hvem som fikk pengene (src/bistand.ts). */
function bistandLenke(n: RNode) {
  const ud = n.type === 'omrade' && n.navn === 'Utenriksdepartementet';
  if (!ud && !((n.type === 'kapittel' || n.type === 'post') && bistand.erBistand(n.kap))) return '';
  const h = ud ? 'b' : bistand.hashFor(n.kap!, n.type === 'post' ? n.post : undefined);
  return `<p class="blink"><a href="#${h}">Hvem fikk pengene? Se avtalene, organisasjonene og landene i ${G.meta.aar - 1} ›</a></p>`;
}

/** Kostnad per km for veiprosjekter der samme prosjektside oppgir både lengde og kostnad (data/seed/veikostnad.csv). */
function veikostnadPanel(id: string) {
  const rader = (G.veikostnad ?? []).filter((r) => r.etat === id);
  if (!rader.length) return '';
  const nf = (x: number, d = 0) => x.toLocaleString('nb-NO', { maximumFractionDigits: d });
  const sortert = [...rader].sort((a, b) => b.mill / b.km - a.mill / a.km);
  const kontrakt = rader.every((r) => r.type.startsWith('kontraktsverdi'));
  const per = (r: (typeof rader)[number]) => r.mill / r.km;
  const rad = (r: (typeof rader)[number]) => `<tr class="vkrad"><td><a href="${esc(r.url)}" rel="noopener">${esc(r.navn)}</a></td><td class="num">${nf(r.km, 2)} km</td><td class="num">${nf(r.mill)} mill</td><td class="num">${nf(per(r))} mill</td></tr><tr class="vkkilde"><td colspan="4" class="sure">«${esc(r.tekst)}» · ${esc(r.type)}${r.prisnivaa ? `, ${esc(r.prisnivaa)}-kroner` : ', prisnivå ikke oppgitt'}${r.finansiering ? ` · Finansiering: ${esc(r.finansiering)}` : ''}</td></tr>`;
  return `<details class="veikm"><summary><h3>Kostnad per kilometer i ${rader.length} prosjekter</h3></summary>
    <p class="sub">${kontrakt
      ? 'Nye Veiers prosjektsider oppgir bare verdien av byggekontrakten, ikke hele prosjektkostnaden. Vi viser bare prosjekter der siden oppgir både kontraktsverdi og lengde. Planlegging, grunnerverv og merverdiavgift kommer i tillegg, så tallene kan ikke sammenlignes direkte med Statens vegvesens totalkostnader.'
      : 'Vi viser bare prosjekter der Statens vegvesens prosjektside oppgir både lengde og kostnad. Typen kostnad og prisnivået varierer, og de står under hvert navn. Bruer, tunneler og veier i by koster mer per km enn vei i åpent terreng, så forskjellene sier mest om hva som bygges.'}</p>
    <table class="ktab tight"><thead><tr><th>Prosjekt</th><th class="num">Lengde</th><th class="num">Kostnad</th><th class="num">Per km</th></tr></thead><tbody>${sortert.map(rad).join('')}</tbody></table>
    <p class="src">Slik er det regnet: kostnad delt på lengde, slik prosjektsiden oppgir dem. Tallene er ikke justert til samme prisnivå. Hentet ${esc(rader[0].hentet.split('-').reverse().join('.'))}. Data: data/seed/veikostnad.csv.</p></details>`;
}

/** Forklaringene kan ha kildelenker skrevet som [tekst](https://…). Teksten er allerede escapet. */
const lenker = (s: string) => s.replace(/\[([^\]]+)\]\((https:\/\/[^)\s"]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
function panelNode(n: RNode) {
  const sigs = deepSignals(n.id);
  const direct = sigBy.get(n.id) ?? [];
  const below = groupedSignals(sigs.filter((s) => !direct.includes(s) && s.styrke !== 'ukjent'));
  const rel = G.relasjoner.filter((r) => r.fra === n.id);
  const kilde = n.kilde ? G.kilder[n.kilde] : undefined;
  const typ = n.type === 'post' ? `Post ${n.post} i kapittel ${n.kap} · ${PG[n.postgruppe!]?.[0] ?? ''}` : n.type === 'kapittel' && n.kap ? `Budsjettkapittel ${n.kap}` : n.type === 'mottaker' && n.orgType ? `Mottaker · ${n.orgType}` : TYPE[n.type];
  $('panel').innerHTML = `
    <p class="type">${ikonSvg(ikonFor(n))}${esc(typ)}${n.beregnet ? ' <span class="tag calc">Beregnet</span>' : ''}</p>
    <h2>${esc(visNavn(n))}</h2>${visNavn(n) !== n.navn ? `<p class="sub">Navn i budsjettet: «${esc(n.navn)}»</p>` : ''}
    <p class="amount">${fmtKr(value(n))}</p><p class="sub">${share(n)}${scaleNote(n)}</p>
    ${resolver.nodeSti(n.id) ? `<p class="small samlnk"><a href="#/sammenlign/${esc(resolver.nodeSti(n.id)!.join('/'))}/mot">Sammenlign med noe annet</a></p>` : ''}
    ${tidligereAar() ? `<p class="aarinfo">Viser budsjettet for ${AAR} slik det endte etter Stortingets endringer gjennom året (saldert budsjett). Inntektene og fordelingen på mottakere finnes bare for ${G.meta.aar}. <button class="lnk" data-aar="${G.meta.aar}">Tilbake til ${G.meta.aar}</button></p>` : ''}
    ${visste(n)}
    ${tidligereAar() ? '' : underPanel(n)}
    ${provenance(n)}
    ${yours(n)}
    ${n.forklaring ? `<p>${lenker(esc(n.forklaring))}</p>` : n.type === 'post' && n.postgruppe ? `<p>${esc(PG[n.postgruppe][1])}</p>` : ''}
    ${bistandLenke(n)}
    ${history(n)}
    ${endring(n)}
    ${spent(n)}
    ${helsePanel(n)}
    ${ytelsePanel(n.id)}
    ${ytelseDimPanel(n.id)}
    ${veikostnadPanel(n.id)}
    ${landbrukPanel(n.id)}
    ${(() => { const U = G.uh; const i = U && n.id.startsWith('uh-') ? U.institusjoner.find((x) => 'uh-' + x.orgnr === n.id) : null; const k = U ? G.kilder[U.kilde] : null;
      return i && k ? `<h3>Bevilgning i regnskapet (${U!.aar})</h3><p>${esc(n.navn)} førte ${fmtKr(i.bevilgning)} som inntekt fra bevilgning fra Kunnskapsdepartementet i ${U!.aar}. Beløpet over er årets post 260.50 fordelt etter denne andelen.</p><p class="src">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>. Org.nr. <a href="${brreg(i.orgnr)}" rel="noopener">${i.orgnr}</a>.</p>` : ''; })()}
    ${pgBar(n.id)}
    ${arterPanel(n)}
    ${n.merknad ? `<p class="sub">${esc(n.merknad)}</p>` : ''}
    ${direct.length ? `<h3>Signaler</h3>${groupedSignals(direct).map((s) => sigCard(s)).join('')}` : ''}
    ${below.length ? `<h3>Signaler lenger ned (${below.length})</h3><ul class="lst">${below.slice(0, n.id === 'statskassen' ? 3 : 6).map((s) => `<li><button data-go="${esc(s.noder[0])}">${esc(s.tittel)}</button><span>${esc(SIGTYPE[s.type] ?? '')}</span></li>`).join('')}${below.length > (n.id === 'statskassen' ? 3 : 6) ? `<li><a href="#signaler" style="padding:9px 0">Se alle ${below.length} signaler</a></li>` : ''}</ul>` : ''}
    ${rel.length ? `<h3>Prosjekter med penger herfra</h3><ul class="lst">${rel.map((r) => `<li><button data-go="${esc(r.til)}">${esc(byId.get(r.til)!.navn)}</button><span>flerårig</span></li>`).join('')}</ul><p class="sub">${esc(rel[0].tekst)}</p>` : ''}
    ${(G.ledere?.[n.id] ?? []).length ? `<h3>Lederlønn${G.ledere[n.id].length > 5 ? ` (${G.ledere[n.id].length} ledere, de 5 høyeste)` : ''}</h3><ul class="lst">${G.ledere[n.id].map((i) => G.lederlonn[i]).sort((a, b) => (b.total ?? 0) - (a.total ?? 0)).slice(0, 5).map((l) => `<li><span style="flex:1;color:inherit;white-space:normal">${esc(l.rolle)}${l.navn ? ', ' + esc(l.navn) : ''} (${l.aar})</span><span>${l.total ? `<a href="${esc(l.kilde)}" rel="noopener">${fmtKr(l.total)}</a>` : '–'}</span></li>`).join('')}</ul>${G.ledere[n.id].length > 5 ? '<p class="sub"><a href="#lederlonn">Se alle i lederlønnstabellen</a></p>' : ''}` : ''}
    ${n.id === 'mottaker-kommunene' ? kostraPanel() : ''}
    ${kommunePanel(n)}
    ${fylkePanel(n.id)}${n.orgType === 'fylkeskommune' && n.kommune ? fylkeKommuner(n.kommune.kode.slice(0, 2), n.navn.replace(/ fylkeskommune$/i, '')) : ''}
    ${stottePanel(n.id)}
    ${kjoperPanel(n.id)}
    ${virkPanel(n.id)}
    ${dirPanel(n.id)}
    ${list('Pengene går til', outF.get(n.id) ?? [], 'til')}
    ${n.type === 'kapittel' ? (() => { const neg = G.noder ? Object.values(G.noder).filter((p: any) => p.type === 'post' && p.kap === n.kap && p.belop < 0) : []; return neg.length ? `<p class="sub">Kapitlet har også ${neg.length === 1 ? 'en negativ post' : 'negative poster'}: ${neg.map((p: any) => `${esc(p.navn)} (post ${p.post}, ${fmtKr(p.belop)})`).join(', ')}. Den trekkes fra, så postene over summerer til mer enn kapitlet.</p>` : ''; })() : ''}
    ${list('Pengene kommer fra', inF.get(n.id) ?? [], 'fra', 5)}
    ${kilde ? `<p class="src">Kilde: <a href="${esc(kilde.url)}" rel="noopener">${esc(kilde.tittel)}</a></p>` : ''}
    <p class="src"><button class="share" data-share="n-${esc(n.id)}">Del lenke hit</button></p>`;
  profilLenke(n);
}
/** Når en node ikke har flere ledd i budsjettstrømmen, fortsetter treet til mottakerne: leverandørene til en innkjøper og
 * mottakerne av tilskudd og støtte fra en giver. For en driftspost eller investeringspost brukes kapitlets leverandører. */
async function videreTilMottakere(n: RNode) {
  if (tidligereAar()) return;
  const v = view(n.id);
  if (v.right.length) return;
  let u: mott.Under | null = await mott.underNode(n.id).catch(() => null), fraKap = false;
  if (!u && n.type === 'post' && (n.postgruppe === 'drift' || n.postgruppe === 'investering')) {
    const kap = inF.get(n.id)?.[0]?.fra; if (kap) { u = await mott.underNode(kap).catch(() => null); fraKap = !!u?.k; if (u) u = { k: u.k, kr: u.kr, kFra: u.kFra }; }
  }
  if (!u || current !== n.id) return;
  const aarlig = !!u.a?.length, liste: [string, string, number][] = (aarlig ? u.a : u.k) ?? [], rest: [number, number] = (aarlig ? u.ar : u.kr) ?? [0, 0];
  if (!liste.length) return;
  const vis = liste.slice(0, 12), restSum = liste.slice(12).reduce((t, x) => t + x[2], 0) + rest[1], restAnt = liste.length - vis.length + rest[0];
  const tot = vis.reduce((t, x) => t + x[2], 0) + restSum;
  // Bredden fordeles på nodens beløp når mottakerne til sammen er mer (kontrakter over flere år); beløpene som står, er de faktiske.
  const skala = tot > v.center.value && v.center.value > 0 ? v.center.value / tot : 1;
  const right: VLink[] = vis.map(([orgnr, navn, b]) => ({ node: { id: 'org-' + orgnr, label: navn, value: b, clickable: true, title: navn }, value: b * skala, vis: b }));
  if (restSum > 0) right.push({ node: { id: n.id + '--ovrige-mott', label: `Øvrige (${restAnt.toLocaleString('nb-NO')})`, value: restSum, clickable: false }, value: restSum * skala, vis: restSum });
  flow.render({ ...v, right });
  const hint = $('hint').textContent = aarlig
    ? `Til høyre: de som fikk tilskudd eller støtte herfra${u.aAar ? ` i ${u.aAar}` : ''}, etter faktiske tildelinger. Klikk på et navn for regnskap, nøkkeltall og alt mottakeren får fra det offentlige.`
    : `Til høyre: leverandørene med størst tildelt kontraktsverdi${fraKap ? ' i kapitlet' : ''} siden ${maaned(u.kFra ?? '2023-11')} (kunngjøringer i TED). Kontraktsverdi gjelder ofte flere år, så ${skala < 1 ? 'bredden viser bare fordelingen mellom leverandørene, og ' : ''}summen kan ikke sammenlignes med årets budsjett. Klikk på et navn for regnskap og nøkkeltall.`;
  // Panelet sa «her stopper sporet» før mottakerregisteret var lastet: bytt til nivået under
  const st = $('panel').querySelector('.under.stopp');
  if (st) st.outerHTML = `<div class="under"><h3>Nivået under</h3><p>${esc(hint)}</p></div>`;
}

/** Mottakere med profil: lenke ned til regnskap, nøkkeltall og alt de har fått, øverst i panelet */
function profilLenke(n: RNode) {
  if (n.type !== 'mottaker' && n.type !== 'kapittel') return;
  mott.orgnrForNode(n.id).then((orgnr) => {
    if (!orgnr || current !== n.id || $('panel').querySelector('.mprof')) return;
    const a = document.createElement('p'); a.className = 'mprof';
    a.innerHTML = `<a href="#o-${orgnr}">Regnskap, nøkkeltall og alt ${esc(n.kort ?? n.navn)} får fra det offentlige ›</a>`;
    const ref = $('panel').querySelector('.amount')?.nextElementSibling ?? $('panel').querySelector('h2');
    ref?.after(a);
  }).catch(() => { /* mottakerregisteret mangler: ingen lenke */ });
}

// ---------- Prosjekt ----------
function projectStage(p: any) {
  const svg = $('flow') as unknown as SVGSVGElement;
  (svg as any).replaceChildren();
  const stage = $('stage');
  const W = stage.clientWidth, H = 400;
  stage.style.height = H + 'px';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // Rammer for én delstrekning er ikke rammen for hele prosjektet, så de vises som tekst og ikke som stolper
  const del = (p.rammer ?? []).filter((x: any) => x.belop_mrd != null && x.delprosjekt);
  const r = (p.rammer ?? []).filter((x: any) => x.belop_mrd != null && !x.delprosjekt);
  if (!r.length) {
    svg.innerHTML = `<text class="big" x="0" y="24">${esc(p.navn)}</text><text class="v" x="0" y="48">${del.length ? 'Vi har bare funnet kostnadsrammer for enkelte delstrekninger, ikke for hele prosjektet.' : 'Kostnadsrammer er ikke hentet for dette prosjektet ennå. De legges inn av den ukentlige innhentingen.'}</text>${del.map((x: any, i: number) => `<text class="v" x="0" y="${72 + i * 20}">Delstrekning ${esc(String(x.type).replace(/^kostnadsramme delprosjekt\s*/i, ''))}: ${String(x.belop_mrd).replace('.', ',')} mrd (${esc(String(x.dato).replace(/\s*\(.*\)/, ''))})</text>`).join('')}`;
    stage.style.height = '120px';
    return;
  }
  const dates = [...new Set<string>(r.map((x: any) => x.dato))].sort((a, b) => String(a).localeCompare(String(b)));
  const max = Math.max(...r.map((x: any) => x.belop_mrd)) * 1.15;
  const pad = 40, bw = Math.min(46, (W - pad * 2) / (dates.length * 3));
  const y = (v: number) => H - 70 - (v / max) * (H - 130);
  let s = `<text class="big" x="0" y="20">Kostnadsrammer over tid (mrd kr)</text><text class="v" x="0" y="38">${W < 520 ? 'Mørk: kostnadsramme. Blå: styringsramme.' : 'Mørk: kostnadsramme (P85). Blå: styringsramme (P50). Prisnivået er ulikt, se under hver stolpe.'}</text>`;
  dates.forEach((d, i) => {
    const cx = pad + ((W - pad * 2) / dates.length) * (i + 0.5);
    const set = r.filter((x: any) => x.dato === d);
    set.forEach((x: any, j: number) => {
      const isP85 = /P85/.test(x.type);
      const xx = cx + (j - set.length / 2) * (bw + 4);
      s += `<rect x="${xx}" y="${y(x.belop_mrd)}" width="${bw}" height="${H - 70 - y(x.belop_mrd)}" fill="${isP85 ? 'var(--node)' : 'var(--sky)'}"><title>${esc(x.type)}: ${x.belop_mrd} mrd (${esc(x.prisniva)})</title></rect>
      <text class="v" x="${xx + bw / 2}" y="${y(x.belop_mrd) - 6}" text-anchor="middle">${String(x.belop_mrd).replace('.', ',')}</text>`;
    });
    const slotW = (W - pad * 2) / dates.length;
    const raw = String(set[0]?.prisniva ?? '');
    const pn = raw.length * 6.2 > slotW - 8 ? raw.slice(0, Math.max(4, Math.floor((slotW - 8) / 6.2) - 1)) + '…' : raw;
    s += `<text x="${cx}" y="${H - 48}" text-anchor="middle">${esc(String(d).replace(/\s*\(.*\)/, ''))}</text><text class="v" x="${cx}" y="${H - 30}" text-anchor="middle">${esc(pn)}<title>${esc(raw)}</title></text>`;
  });
  if (del.length) s += `<text class="v" x="0" y="56">Delstrekning (ikke med i stolpene): ${del.map((x: any) => `${esc(String(x.type).replace(/^kostnadsramme delprosjekt\s*/i, ''))} ${String(x.belop_mrd).replace('.', ',')} mrd`).join(', ')}</text>`;
  svg.innerHTML = s;
  const ctx = ($('particles') as HTMLCanvasElement).getContext('2d')!;
  ctx.clearRect(0, 0, 9999, 9999);
}

function panelProject(id: string) {
  const d = G.prosjekter[id], p = d.prosjekt;
  const K = (k: string) => G.kilder[`${p.id}:${k}`];
  const link = (k?: string) => { const s = k && K(k); return s ? ` <a class="sure" href="${esc(s.url)}" rel="noopener">kilde</a>` : ''; };
  const aktor = (l: any) => (l?.orgnr ? d.aktorer?.[l.orgnr]?.navn ?? l.orgnr : l?.navn ?? 'ikke kjent');
  const sure = (s?: string) => (s ? `<div class="sure${/presse|leverandør|ukjent|ikke/.test(s) ? ' warn' : ''}">${esc(s)}</div>` : '');
  const PROS: Record<string, string> = { open: 'åpen konkurranse', 'neg-w-call': 'forhandling etter kunngjøring', 'neg-wo-call': 'direkte, uten kunngjøring', 'comp-tend': 'konkurranse i rammeavtale', restricted: 'begrenset konkurranse', 'comp-dial': 'konkurransepreget dialog' };
  const kInfo = (k: any) => [k.antall_tilbud != null ? `${k.antall_tilbud} tilbud` : '', PROS[k.prosedyre] ?? '', k.dato ? String(k.dato).slice(0, 4) : ''].filter(Boolean).join(' · ');
  const kon = (p.kontrakter ?? []).map((k: any) => `<tr><td>${esc(k.navn)}<div class="sure">${esc(aktor(k.leverandor))}</div>${kInfo(k) ? `<div class="sure${k.antall_tilbud === 1 || k.prosedyre === 'neg-wo-call' ? ' warn' : ''}">${esc(kInfo(k))}</div>` : ''}${sure(k.sikkerhet)}</td><td class="num">${k.belop_nok ? fmtKr(k.belop_nok) : k.delt_verdi_nok ? `${fmtKr(k.delt_verdi_nok)}<div class="sure">delt på ${k.antall_vinnere ?? 'flere'} vinnere</div>` : k.oppgitt_verdi_ikke_total_nok ? `–<div class="sure">timepris/enhetspris oppgitt: ${kr(k.oppgitt_verdi_ikke_total_nok)}</div>` : '–'}${link(k.belop_kilde ?? k.kilde)}</td></tr>`).join('');
  const uten = p.kunngjoringer_uten_detaljer ?? [];
  const fin = (p.finansiering ?? []).map((f: any) => `<li><span style="flex:1;padding:9px 0">${esc(f.kilde_aktor)}${sure(f.sikkerhet)}</span><span>${f.belop_mrd != null ? String(f.belop_mrd).replace('.', ',') + ' mrd' : 'ukjent'}</span></li>`).join('');
  const sigs = groupedSignals(sigBy.get(id) ?? []);
  $('panel').innerHTML = `
    <p class="type">Prosjekt · ${esc(p.type ?? '')}</p><h2>${esc(p.navn)}</h2>
    <p class="sub">Byggherre: ${esc(aktor(p.byggherre))}. Planlagt åpning: ${esc(p.status?.planlagt_apning ?? 'ukjent')}.</p>
    ${p.status?.merknad ? `<p>${esc(p.status.merknad)}</p>` : ''}
    <p class="sub">Prosjektet går over flere år, og beløpene gjelder hele prosjektet. De kan derfor ikke legges sammen med årets budsjett.</p>
    ${sigs.length ? `<h3>Signaler</h3>${sigs.map((s) => sigCard(s)).join('')}` : ''}
    ${fin ? `<h3>Finansiering</h3><ul class="lst">${fin}</ul>` : ''}
    ${kon ? `<h3>Kontrakter</h3><table class="ptable">${kon}</table>` : '<p class="sub">Kontrakter er ikke hentet ennå.</p>'}
    ${kon && (p.kontrakter ?? []).some((k: any) => k.delt_verdi_nok) ? '<p class="sub">Rammeavtaler med flere vinnere har én samlet verdi som deles. Den står på hver vinner, men skal bare telles én gang.</p>' : ''}
    ${uten.length ? `<h3>Eldre kunngjøringer (${uten.length})</h3><p class="sub">Her har vi bare lenke til kunngjøringen, ikke detaljene.</p><ul class="lst">${uten.slice(0, 10).map((u: any) => `<li><a href="${esc(u.url)}" rel="noopener" style="flex:1;padding:9px 0">TED ${esc(u.kunngjoring)}</a><span>${esc(String(u.dato ?? '').slice(0, 10))}</span></li>`).join('')}</ul>` : ''}
    <p class="src">Beløpstyper varierer (kontraktsverdi, anslag, byggevolum). Se «sikkerhet» under hver rad. Datamodell: docs/prosjektmodell.md.</p>`;
}

// ---------- Ruting ----------
let current = '';
function go(id: string) {
  if (id === 'kx-opp' || id.startsWith('kx:')) { kxGaa(id); return; }
  if (id.startsWith('#')) { nav(id.slice(1)); if (id === '#dinskatt') setTimeout(() => $<HTMLInputElement>('lonn').focus({ preventScroll: true }), 300); return; }
  nav(id.startsWith('org-') ? 'o-' + id.slice(4) : (id.startsWith('prosjekt-') ? 'p-' : 'n-') + id);
}

/** Klikk i krysset: legg til en gruppe (kx:fylke=Nordland) eller gå ett nivå opp (kx-opp). Tilbakeknappen virker. */
function kxGaa(id: string, fjern?: string) {
  const n = byId.get(current); if (!n) return;
  const u = new URL(location.href); u.searchParams.delete('fordelt');
  if (fjern) u.searchParams.delete(fjern);
  else if (id === 'kx-opp') { const kv = kxValg(n); if (kv.length) u.searchParams.delete(kv[kv.length - 1][0]); }
  else { const [d, x] = id.slice(3).split(/=(.*)/s); u.searchParams.set(d, x); }
  window.history.pushState(null, '', u);
  current = ''; route();
  const c = document.querySelector('.crumbrow'); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({ block: 'start' });
}

// ---------- Selskaper og organisasjoner: alt vi vet om ett org.nr. ----------
interface Org { orgnr: string; navn: string; stotte: { giver: string; node: string | null; sum: number; antall: number; formaal: string | null; kilde?: string }[];
  kontrakter: { prosjekt: string; navn: string; belop: number | null; delt: boolean; enhet?: number | null }[]; node?: string;
  kjop?: { kjoper: string; node: string | null; sum: number; antall: number; delt: number; fra: string; kilde: string }[] }
const orgs = new Map<string, Org>();
function buildOrgs() {
  const get = (orgnr: string, navn: string) => { const o = orgs.get(orgnr) ?? { orgnr, navn, stotte: [], kontrakter: [] }; orgs.set(orgnr, o); return o; };
  for (const g of G.stotte?.givere ?? []) for (const m of g.mottakere) if (m.orgnr) get(m.orgnr, titleCase(m.navn)).stotte.push({ giver: titleCase(g.navn) + ` (${g.aar ?? G.stotte!.aar})`, node: g.node, sum: m.sum, antall: m.antall, formaal: m.formaal, kilde: g.kilde });
  const L = G.landbruk;
  if (L) for (const [node, f] of Object.entries(L.fylker)) for (const t of f.topp) get(t.orgnr, titleCase(t.navn)).stotte.push({ giver: `Produksjonstilskudd (${L.aar})`, node, sum: t.sum, antall: 1, formaal: 'Produksjons- og avløsertilskudd i jordbruket', kilde: L.kilde });
  for (const k of G.kjopere ?? []) for (const l of k.topp) if (l.orgnr) {
    const o = get(l.orgnr, titleCase(l.navn)); (o.kjop ??= []).push({ kjoper: k.navn, node: k.node, sum: l.sum, antall: l.antall, delt: l.delt, fra: k.fra, kilde: k.kilde });
  }
  // Leverandører utenfor topp 25 hos hver innkjøper får kontraktene fra den samlede listen
  const K = new Map((G.kjopere ?? []).map((k) => [k.id, k]));
  for (const LV of [G.leverandorer, G.leverandorerKommunal]) for (const l of LV?.topp ?? []) if (l.orgnr) {
    const o = get(l.orgnr, titleCase(l.navn));
    for (const k of l.kjopere) if (!(o.kjop ?? []).some((x) => x.kjoper === k.navn)) (o.kjop ??= []).push({ kjoper: k.navn, node: k.node, sum: k.sum, antall: k.antall, delt: 0, fra: K.get(k.id)?.fra ?? LV!.fra ?? '', kilde: K.get(k.id)?.kilde ?? LV!.kilde });
  }
  for (const [pid, d] of Object.entries<any>(G.prosjekter ?? {})) for (const k of d.prosjekt?.kontrakter ?? []) {
    const nr = k.leverandor?.orgnr; if (!nr || !/^\d{9}$/.test(nr)) continue;
    const navn = d.aktorer?.[nr]?.navn ?? k.leverandor?.navn ?? nr;
    get(nr, titleCase(navn)).kontrakter.push({ prosjekt: pid, navn: k.navn, belop: k.belop_nok ?? k.delt_verdi_nok ?? null, delt: !k.belop_nok && !!k.delt_verdi_nok, enhet: k.oppgitt_verdi_ikke_total_nok ?? null });
  }
  for (const v of G.virksomheter ?? []) { const o = orgs.get(v.orgnr); if (o && v.node) o.node = v.node; }
}
async function orgRoute(orgnr: string) {
  if (orgnr.startsWith('slug:')) { const nr = await orgFraSlug(orgnr.slice(5)); if (!nr) { nav(''); return; } orgnr = nr; }
  current = 'org-' + orgnr;
  const [p, I] = await Promise.all([mott.lastProfil(orgnr).catch(() => null), mott.lastIndeks().catch(() => null)]);
  if (current !== 'org-' + orgnr) return;
  if (!p || !I) { orgRouteGammel(orgnr); return; }
  const q = new URLSearchParams(location.search), fds = mott.fraDims(p), vds = mott.videreDims(p, I);
  const fdim = fds.find((d) => d.id === q.get('fordelt'))?.id ?? 'giver', vdim = vds.find((d) => d.id === q.get('videre'))?.id ?? vds[0]?.id;
  const fra = mott.kilderTilMottaker(p, fdim);
  const hoved = mott.kilderTilMottaker(p).find((f) => f.node && byId.has(f.node));
  const tr = hoved ? trail(hoved.node!) : [byId.get('statskassen')!];
  $('crumbs').innerHTML = tr.map((t) => `<button data-go="${esc(t.id)}">${esc(label(t))}</button>`).join('<i>›</i>') + `<i>›</i><button aria-current="page">${esc(p.navn)}</button>`;
  const vis = fra.slice(0, 12), rest = fra.slice(12).reduce((t, f) => t + f.value, 0);
  const left = vis.map((f) => { const n = f.node ? byId.get(f.node) : undefined;
    return { node: n ? { ...vnode(n), label: f.label, value: f.value } : { id: f.id, label: f.label, value: f.value, clickable: false }, value: f.value }; });
  if (rest > 0) left.push({ node: { id: 'fra-ovrige', label: `Øvrige (${fra.length - 12})`, value: rest, clickable: false }, value: rest });
  const tot = fra.reduce((t, f) => t + f.value, 0);
  $('hint').textContent = 'Til venstre: hvor pengene kom fra. Årlige tilskudd og bevilgninger og tildelt kontraktsverdi over flere år vises sammen her, men holdes adskilt i tallene i panelet.';
  if (($('flow') as any).querySelector('rect:not(.n):not(.hit)')) ($('flow') as any).replaceChildren();
  const ut = mott.pengeneUt(p, I, tot, vdim);
  const chips = (l: { id: string; navn: string }[], v: string | undefined, a: string) => l.map((x) => `<button data-${a}="${esc(x.id)}"${x.id === v ? ' aria-pressed="true"' : ''}>${esc(x.navn)}</button>`).join('');
  $('dims').innerHTML = (fds.length > 1 ? `<span>Inn, del opp etter</span>${chips(fds, fdim, 'ofra')}` : '') + (vds.length > 1 ? `<span>Videre, del opp etter</span>${chips(vds, vdim, 'out')}` : '');
  flow.render({ center: { id: 'org-' + orgnr, label: p.navn, value: Math.max(tot, 1), clickable: false }, left: left as any, right: (ut?.right ?? []) as any });
  const venstre = ({ type: 'Til venstre: pengene inn, slått sammen etter type. ', niva: 'Til venstre: pengene inn fra staten og fra kommuner og fylkeskommuner. ', aar: 'Til venstre: pengene inn per år. Kontrakter gjelder ofte flere år og står samlet. ' } as Record<string, string>)[fdim];
  if (venstre) $('hint').textContent = venstre + 'Årlige beløp og kontraktsverdi vises sammen her, men holdes adskilt i tallene i panelet.';
  if (ut) $('hint').textContent = (venstre ?? 'Til venstre: hvor pengene kom fra. ') + ut.hint;
  const sl = $('slutt'); sl.hidden = !!ut; sl.innerHTML = '<b>Her ender pengestrømmen</b>Dette er mottakeren. I panelet ser du hva den har fått fra hvem, regnskapet og hvordan den står seg mot like aktører.';
  $('panel').innerHTML = mott.profilHtml(p, I.meta, (k) => G.kilder[k]?.url ?? I.meta.kilder[k]?.url ?? '') + `<p class="src"><button class="share" data-share="o-${orgnr}">Del lenke hit</button></p>`;
  settNodeTittel(`${p.navn} – Skatteflyt`);
}
function orgRouteGammel(orgnr: string) {
  const o = orgs.get(orgnr);
  if (!o) { nav(''); return; }
  current = 'org-' + orgnr;
  $('crumbs').innerHTML = `<button data-go="statskassen">Statskassen</button><i>›</i><button aria-current="page">${esc(o.navn)}</button>`;
  const left = new Map<string, { node: any; value: number }>();
  for (const s of o.stotte) {
    const id = s.node ?? 'stotte-' + s.giver; const n = s.node ? byId.get(s.node) : undefined;
    const e = left.get(id) ?? { node: n ? { ...vnode(n), label: s.giver } : { id, label: s.giver, value: 0, clickable: false }, value: 0 };
    e.value += s.sum; left.set(id, e);
  }
  for (const k of o.kjop ?? []) if (k.sum > 0) {
    const id = 'kjop-' + k.kjoper; const n = k.node ? byId.get(k.node) : undefined;
    const e = left.get(id) ?? { node: n ? { ...vnode(n), label: k.kjoper } : { id, label: k.kjoper, value: 0, clickable: false }, value: 0 };
    e.value += k.sum; left.set(id, e);
  }
  for (const k of o.kontrakter) if (k.belop) {
    const id = k.prosjekt; const n = byId.get(id);
    const e = left.get(id) ?? { node: n ? vnode(n) : { id, label: id, value: 0, clickable: false }, value: 0 };
    e.value += k.belop; left.set(id, e);
  }
  const ls = [...left.values()].sort((a, b) => b.value - a.value);
  const tot = ls.reduce((s, l) => s + l.value, 0);
  $('hint').textContent = 'Strømmene viser støtte og kontrakter selskapet har fått fra det offentlige, slik de står i Støtteregisteret, Kulturdirektoratets vedtaksliste og kontraktskunngjøringer i TED. Beløpene gjelder ulike år og er tildelt eller avtalt, ikke nødvendigvis utbetalt.';
  if (($('flow') as any).querySelector('rect:not(.n):not(.hit)')) ($('flow') as any).replaceChildren();
  flow.render({ center: { id: 'org-' + orgnr, label: o.navn, value: Math.max(tot, 1), clickable: false }, left: ls.map((l) => ({ node: { ...l.node, value: l.value }, value: l.value })), right: [] });
  const sl = $('slutt'); sl.hidden = false; sl.innerHTML = '<b>Her ender pengestrømmen</b>Dette er mottakeren. I panelet ser du støtten og kontraktene den har fått.';
  const S = G.stotte;
  $('panel').innerHTML = `<p class="type">Selskap eller organisasjon · org.nr. ${orgnr}</p><h2>${esc(o.navn)}</h2>
    <p class="amount">${fmtKr(tot)}</p><p class="sub">Registrert støtte og kontrakter fra det offentlige i dataene våre.</p>
    ${o.stotte.length ? `<h3>Støtte og tilskudd</h3><ul class="lst">${o.stotte.sort((a, b) => b.sum - a.sum).map((s) => `<li><span style="flex:1;color:inherit;white-space:normal">${s.node ? `<button data-go="${esc(s.node)}">${esc(s.giver)}</button>` : esc(s.giver)}${s.formaal ? `<div class="sure">${esc(s.formaal)}</div>` : ''}${s.antall > 1 ? `<div class="sure">${s.antall} tildelinger</div>` : ''}</span><span>${fmtKr(s.sum)}</span></li>`).join('')}</ul>` : ''}
    ${o.kjop?.length ? `<h3>Kontrakter med offentlige innkjøpere</h3><ul class="lst">${o.kjop.sort((a, b) => b.sum - a.sum).map((k) => `<li><span style="flex:1;color:inherit;white-space:normal">${k.node ? `<button data-go="${esc(k.node)}">${esc(k.kjoper)}</button>` : esc(k.kjoper)}<div class="sure">${k.antall} ${k.antall === 1 ? 'kontrakt' : 'kontrakter'} siden ${esc(maaned(k.fra))}${k.delt > 0 ? `, pluss rammeavtaler delt med andre på ${fmtKr(k.delt)}` : ''}</div></span><span><a href="${esc(G.kilder[k.kilde]?.url ?? '')}" rel="noopener">${fmtKr(k.sum)}</a></span></li>`).join('')}</ul><p class="sub">Tildelt kontraktsverdi fra kunngjøringer i TED, ikke utbetalinger. Rammeavtaler oppgis ofte med maksimal verdi.</p>` : ''}
    ${o.kontrakter.length ? `<h3>Kontrakter i store prosjekter</h3><ul class="lst">${o.kontrakter.map((k) => `<li><span style="flex:1;color:inherit;white-space:normal"><button data-go="${esc(k.prosjekt)}">${esc(byId.get(k.prosjekt)?.navn ?? k.prosjekt)}</button><div class="sure">${esc(k.navn)}${!k.belop && k.enhet ? `. Timepris/enhetspris oppgitt: ${kr(k.enhet)}` : ''}</div></span><span>${k.belop ? fmtKr(k.belop) + (k.delt ? '*' : '') : '–'}</span></li>`).join('')}</ul>${o.kontrakter.some((k) => k.delt) ? '<p class="sub">* Rammeavtale delt mellom flere leverandører. Beløpet er den samlede rammen.</p>' : ''}` : ''}
    ${o.node ? `<p><button data-go="${esc(o.node)}">Se virksomheten i budsjettet</button></p>` : ''}
    <p class="src">Mer om selskapet: <a href="${brreg(orgnr)}" rel="noopener">Enhetsregisteret</a>${S && o.stotte.length ? ' · Støtte: ' + [...new Set(o.stotte.map((s) => s.kilde ?? S.kilde))].map((k) => `<a href="${esc(G.kilder[k]?.url ?? '')}" rel="noopener">${({ kultur: 'Kulturdirektoratets vedtaksliste', landbruk: 'Landbruksdirektoratet' } as Record<string, string>)[k] ?? 'Støtteregisteret'}</a>`).join(' · ') : ''}</p>`;
  settNodeTittel(`${o.navn} – Skatteflyt`);
}
/** Årsvelgeren: ?ar=2024 i adressen. Årene er de som finnes i historikken, pluss årets budsjett. */
function setupAar() {
  const aar = [...new Set(Object.values(G.noder).flatMap((n) => Object.keys(n.historikk ?? {})).map(Number).concat(G.meta.aar))].sort((a, b) => b - a);
  const les = () => { const y = Number(new URLSearchParams(location.search).get('ar')); return aar.includes(y) ? y : G.meta.aar; };
  AAR = les();
  const sel = $<HTMLSelectElement>('aar');
  sel.innerHTML = aar.map((y) => `<option value="${y}"${y === AAR ? ' selected' : ''}>${y}${y === G.meta.aar ? ' (vedtatt budsjett)' : ' (endelig budsjett)'}</option>`).join('');
  const sett = (y: number, skrivUrl = true) => {
    if (y === AAR) return;
    AAR = y; ymemo.clear(); sel.value = String(y);
    for (const k of [...byId.keys()]) if (/--ovrige-/.test(k)) { byId.delete(k); outF.delete(k); inF.delete(k); }
    if (skrivUrl) { const u = new URL(location.href); if (y === G.meta.aar) u.searchParams.delete('ar'); else u.searchParams.set('ar', String(y)); window.history.replaceState(null, '', u); }
    current = ''; route();
  };
  sel.addEventListener('change', () => sett(Number(sel.value)));
  // Dimensjonsvelgeren: ?fordelt=<id>
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('[data-dim]') as HTMLElement | null;
    const n = byId.get(current); if (!b || !n) return;
    const u = new URL(location.href); if (b.dataset.dim === dimsFor(n)[0]?.id) u.searchParams.delete('fordelt'); else u.searchParams.set('fordelt', b.dataset.dim!);
    window.history.replaceState(null, '', u);
    flow.render(view(n.id)); panelNode(n); dimChips(n);
  });
  // Mottakersiden: ?fordelt=<giver|type|niva|aar> til venstre og ?videre=<mottakere|leverandorer|regnskap> til høyre
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('[data-ofra],[data-out]') as HTMLElement | null;
    if (!b || !current.startsWith('org-')) return;
    const u = new URL(location.href), [k, v] = b.dataset.ofra != null ? ['fordelt', b.dataset.ofra] : ['videre', b.dataset.out!];
    u.searchParams.set(k, v); window.history.replaceState(null, '', u);
    orgRoute(current.slice(4));
  });
  document.addEventListener('click', (e) => { const b = (e.target as Element).closest('[data-kxf]') as HTMLElement | null; if (b) kxGaa('', b.dataset.kxf); });
  document.addEventListener('click', (e) => { const b = (e.target as Element).closest('[data-aar]') as HTMLElement | null; if (b) sett(Number(b.dataset.aar)); });
  addEventListener('popstate', () => sett(les(), false));
}

// ---------- Lesbare adresser ----------
let sti: ReturnType<typeof lagSti<RNode>>;
const nslug = (n: RNode) => sti.nslug(n);
const orgSlugs = new Map<string, string>(), slugOrg = new Map<string, string>();
// Mottakerregisteret (1,8 MB) hentes først når strømmen er tegnet, så det ikke konkurrerer med budsjettdataene på mobilnett
const hentSlugs = () => mott.lastIndeks().then((I) => { for (const r of mott.rader(I)) { if (r.slug) { orgSlugs.set(r.orgnr, r.slug); slugOrg.set(r.slug, r.orgnr); } } }).catch(() => {});
async function orgFraSlug(s: string) {
  await hentSlugs();
  return slugOrg.get(s) ?? [...orgs.values()].find((o) => slugify(o.navn) === s)?.orgnr ?? null;
}
const resolver = {
  nodeSti: (id: string) => sti.nodeSti(id),
  nodeFra: (seg: string[]) => sti.nodeFra(seg),
  prosjektSlug: (id: string) => (byId.has(id) ? nslug(byId.get(id)!) : null),
  prosjektFra: (s: string) => [...byId.values()].find((n) => n.type === 'prosjekt' && nslug(n) === s)?.id ?? null,
  orgSlug: (nr: string) => orgSlugs.get(nr) ?? (orgs.get(nr) ? `${slugify(orgs.get(nr)!.navn)}-${nr}` : null),
  sideFor: (a: string) => document.getElementById(a)?.closest<HTMLElement>('[data-page]')?.dataset.page?.split(' ')[0] ?? null,
};

let sistKx = '';
function route() {
  const h = rute();
  $('slutt').hidden = true;
  if (!h || /^([npo]-|b$|b\/)/.test(h)) $('dims').innerHTML = '';
  if (h === 'b' || h.startsWith('b/') || h === '/bistand') {
    const bh = h === '/bistand' ? 'b' : h;
    if (current === 'b:' + bh) return;
    current = 'b:' + bh;
    bistand.route(bh, { flow, panel: $('panel'), crumbs: $('crumbs'), hint: $('hint'), svg: $('flow') as unknown as SVGSVGElement,
      node: (id) => byId.get(id), value: (id) => (byId.has(id) ? value(byId.get(id)!) : 0),
      signaler: (id) => (sigBy.get(id) ?? []).map((s) => sigCard(s)).join('') })
      .catch((e) => { $('panel').innerHTML = `<p>Noe gikk galt: ${esc(e.message)}.</p>`; });
    return;
  }
  // Fra bistand til budsjettsiden: vis statsbudsjettet igjen i pengestrømmen.
  if (current.startsWith('b:') && h === '/budsjett') current = '';
  if (current && h && !/^[npo]-/.test(h)) return; // anker på siden, ikke en node
  if (h.startsWith('o-')) { if (current !== 'org-' + h.slice(2)) orgRoute(h.slice(2)); return; }
  let id = h.startsWith('n-') || h.startsWith('p-') ? h.slice(2) : 'statskassen';
  if (!byId.has(id) && byId.has('prosjekt-' + id)) id = 'prosjekt-' + id; // #p-fornebubanen er lettere å skrive enn #p-prosjekt-fornebubanen
  if (!byId.has(id)) id = 'statskassen';
  if (id === current && kxKey() === sistKx) return;
  current = id; sistKx = kxKey();
  const n = byId.get(id)!;
  const tr = trail(id);
  $('crumbs').innerHTML = tr.map((p, i) => `<button data-go="${esc(p.id)}" ${i === tr.length - 1 ? 'aria-current="page"' : ''}>${esc(label(p))}</button>`).join('<i>›</i>');
  if (n.type === 'prosjekt') {
    $('hint').textContent = 'Et prosjekt går over flere år. Her ser du hvordan kostnadsrammene har endret seg, og hvem som har fått kontraktene.';
    projectStage(G.prosjekter[id].prosjekt);
    panelProject(id);
  } else {
    $('hint').textContent = 'Strømmenes tykkelse viser beløpet. Prikkene viser pengene i bevegelse. Klikk på et navn til høyre for å følge pengene videre, eller til venstre for å se hvor de kom fra. Oransje prikk betyr at det finnes et signal.';
    if (($('flow') as any).querySelector('rect:not(.n):not(.hit)')) ($('flow') as any).replaceChildren();
    flow.render(view(id));
    dimChips(n);
    panelNode(n);
    videreTilMottakere(n);
  }
  { const kv = kxValg(n); settNodeTittel(`${visNavn(n)}${kv.length ? `: ${kxTekst(kv)}` : ''} – Skatteflyt`); }
}

// ---------- Søk ----------
let mottRader: mott.Rad[] = [];
/** Rull slik at brødsmulene og dimensjonsvalget står øverst under menylinjen. */
const visFlyt = () => requestAnimationFrame(() => document.querySelector('.crumbrow')?.scrollIntoView({ block: 'start' }));
function setupSearch() {
  const q = $<HTMLInputElement>('q'), hits = $('hits');
  const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const all = [...byId.values()].filter((n) => !n.synth);
  // Treffkvalitet: hele navnet eller forkortelsen i parentes («Nav») > starten av navnet > et helt ord > starten av et ord. Likt treff: størst beløp først.
  const ord = (x: string) => norm(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const score = (t: string, ...navn: (string | null | undefined)[]) => Math.max(0, ...navn.filter(Boolean).map((x) => {
    const n = norm(x!), w = ord(x!); return n === t || n.includes(`(${t})`) ? 4 : n.startsWith(t) ? 3.5 : w.includes(t) ? 3 : w.some((y) => y.startsWith(t)) ? 1 : 0; }));
  const nokkel = (x: string) => norm(x).replace(/\s*\(.*?\)\s*/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Signalene er også søkbare, så «konsulent» eller «Nav» gir funnene først.
  const extraOf = () => groupedSignals(G.signaler.filter((s) => s.styrke !== 'ukjent')).map((s) => ({ id: s.noder[0], navn: s.tittel, sub: 'Signal', txt: `${s.tittel} ${s.sammendrag}` }))
    .concat([{ id: '#endring', navn: `Største økninger og nedganger fra ${G.meta.aar - 1} til ${G.meta.aar}`, sub: 'Tabell', txt: 'endring endringer økning økninger økt kutt kuttet nedgang reduksjon redusert fra i fjor største økning største kutt vekst' },
      { id: '#/effektivitet', navn: 'Effektivitet og avvik: revisjonsfunn, kostnadsvekst, konsulenter og innkjøp', sub: 'Side', txt: 'sløsing sløseri bortkastet misbruk ineffektiv ineffektivitet avvik revisjon riksrevisjonen' }])
    .concat([{ id: '#dinskatt', navn: 'Hva betyr dette for deg? Se hvor skatten din går', sub: 'Regn ut', txt: 'min skatt skatten min din skatt min lønn regn ut kalkulator hvor går skatten min hva betaler jeg' }])
    .concat([{ id: '#forslag', navn: `Budsjettet for ${forslagAar}: regjeringens forslag og partienes alternativer`, sub: 'Tabell', txt: `${forslagAar} forslag alternativt alternative budsjett budsjetter partiene rammeområder rammevedtak finansinnstillingen regjeringens forslag` }]);
  const SYNONYM: Record<string, string> = { 'sykelønn': 'sykepenger', statsbudsjettet: 'statskassen', statsbudsjett: 'statskassen', budsjettet: 'statskassen',
    trygd: 'folketrygden', arbeidsledighet: 'dagpenger', ledighetstrygd: 'dagpenger',
    // Ord fra budsjettdebatten
    oljepenger: 'uttak fra oljefondet', oljepengebruk: 'uttak fra oljefondet', oljepengebruken: 'uttak fra oljefondet', handlingsregelen: 'uttak fra oljefondet',
    'oljekorrigert underskudd': 'uttak fra oljefondet', 'strukturelt underskudd': 'uttak fra oljefondet', 'strukturelt oljekorrigert underskudd': 'uttak fra oljefondet',
    skatteinntekter: 'skatter og avgifter', skatteinntektene: 'skatter og avgifter', skattene: 'skatter og avgifter',
    kommunerammen: 'rammetilskudd', 'frie inntekter': 'rammetilskudd', kommuneøkonomien: 'rammetilskudd', kommuneøkonomi: 'rammetilskudd',
    // Hverdagsord (fra søk som ga «Ingen treff»)
    bompenger: 'bompenge', bompengar: 'bompenge', bomring: 'bompenge', studielån: 'statens lånekasse', studielan: 'statens lånekasse', stipend: 'statens lånekasse', lanekassen: 'statens lånekasse',
    fengsel: 'kriminalomsorgen', fengsler: 'kriminalomsorgen', fengsla: 'kriminalomsorgen', fastlege: 'allmennlegehjelp', fastleger: 'allmennlegehjelp', fastlegen: 'allmennlegehjelp',
    'u-hjelp': 'utenriks og bistand', uhjelp: 'utenriks og bistand', utviklingshjelp: 'utenriks og bistand', matmoms: 'merverdiavgift', moms: 'merverdiavgift',
    lærer: 'rammetilskudd til kommuner', lærere: 'rammetilskudd til kommuner', lærerne: 'rammetilskudd til kommuner', grunnskolen: 'rammetilskudd til kommuner',
    strømstøtte: 'strøm', strømstøtten: 'strøm',
    alderspensjon: 'alderdom', alderspensjonen: 'alderdom', pensjonist: 'alderdom', pensjonister: 'alderdom', alderspensjonist: 'alderdom', alderspensjonister: 'alderdom', pensjonistene: 'alderdom', minstepensjon: 'alderdom', pensjonen: 'alderdom', aap: 'arbeidsavklaringspenger',
    eldreomsorg: 'rammetilskudd til kommuner', eldreomsorgen: 'rammetilskudd til kommuner', sykehjem: 'rammetilskudd til kommuner', hjemmetjenester: 'rammetilskudd til kommuner',
    forsvarsbudsjettet: 'forsvar', kampfly: 'forsvarsmateriell', fregatter: 'forsvarsmateriell', ubater: 'forsvarsmateriell', 'u-båter': 'forsvarsmateriell',
    pressestøtte: 'mediestøtte', produksjonstilskudd: 'mediestøtte', veibygging: 'riksveiinvesteringer', veiutbygging: 'riksveiinvesteringer', motorvei: 'riksveiinvesteringer',
    barnehageplass: 'barnehager', psykiatri: 'psykisk helse',
    sosialhjelp: 'rammetilskudd til kommuner', sosialhjelpen: 'rammetilskudd til kommuner', 'økonomisk sosialhjelp': 'rammetilskudd til kommuner', sosialstønad: 'rammetilskudd til kommuner',
    tannlege: 'tannhelsetjenester', tannlegen: 'tannhelsetjenester', tannhelse: 'tannhelsetjenester', foreldrepermisjon: 'foreldrepenger', permisjon: 'foreldrepenger', pappaperm: 'foreldrepenger', mammaperm: 'foreldrepenger',
    brannvesen: 'rammetilskudd til kommuner', brannvesenet: 'rammetilskudd til kommuner', ambulanse: 'regionale helseforetak', ambulansen: 'regionale helseforetak',
    innvandring: 'integrering', innvandrere: 'integrering', elbilstøtte: 'enova', elbil: 'enova', bønder: 'landbruk', bonde: 'landbruk', bøndene: 'landbruk',
    formuesskatt: 'skatt på formue og inntekt', formueskatt: 'skatt på formue og inntekt', inntektsskatt: 'skatt på formue og inntekt', pensjon: 'alderdom',
    bistand: 'utenriks og bistand', bistanden: 'utenriks og bistand', vei: 'statens vegvesen', veier: 'statens vegvesen', veg: 'statens vegvesen', vegvesenet: 'statens vegvesen' };
  // Kort forklaring når et hverdagsord peker et annet sted enn man kanskje venter
  const SYNFORKLARING: Record<string, string> = {
    lærer: 'Lærere i grunnskolen lønnes av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    lærere: 'Lærere i grunnskolen lønnes av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    lærerne: 'Lærere i grunnskolen lønnes av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    grunnskolen: 'Grunnskolen drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    eldreomsorg: 'Eldreomsorgen (sykehjem og hjemmetjenester) drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    eldreomsorgen: 'Eldreomsorgen (sykehjem og hjemmetjenester) drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    sykehjem: 'Sykehjemmene drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    hjemmetjenester: 'Hjemmetjenestene drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    minstepensjon: 'Minste pensjonsnivå er en del av alderspensjonen fra folketrygden.',
    barnehageplass: 'Barnehagene betales i hovedsak av kommunene og foreldrene. Her er statens egne tilskudd.',
    kampfly: 'Kampfly, fregatter og annet forsvarsmateriell kjøpes over kapitlet for forsvarsmateriell.',
    fregatter: 'Kampfly, fregatter og annet forsvarsmateriell kjøpes over kapitlet for forsvarsmateriell.',
    allmennlegehjelp: 'Fastlegene får betalt av kommunen og av folketrygden (allmennlegehjelp).',
    bompenge: 'Bompengene betales direkte til bompengeselskapene og står ikke i statsbudsjettet. Her er statens tilskudd til lavere takster.',
    merverdiavgift: 'Momsen på mat er en del av merverdiavgiften.',
    sosialhjelp: 'Sosialhjelpen betales av kommunene, med skatt og rammetilskudd fra staten. Velg en kommune for å se hvor mye den betalte ut.',
    sosialhjelpen: 'Sosialhjelpen betales av kommunene, med skatt og rammetilskudd fra staten. Velg en kommune for å se hvor mye den betalte ut.',
    'økonomisk sosialhjelp': 'Sosialhjelpen betales av kommunene, med skatt og rammetilskudd fra staten. Velg en kommune for å se hvor mye den betalte ut.',
    brannvesen: 'Brannvesenet drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    brannvesenet: 'Brannvesenet drives av kommunene, som betaler med skatt og rammetilskudd fra staten.',
    ambulanse: 'Ambulansetjenesten drives av helseforetakene, som får pengene gjennom de regionale helseforetakene.',
    ambulansen: 'Ambulansetjenesten drives av helseforetakene, som får pengene gjennom de regionale helseforetakene.',
    elbilstøtte: 'Elbilfordelene er mest fritak for avgifter, som ikke står som utgift i budsjettet. Her er Enova, som gir støtte til klimatiltak.',
    elbil: 'Elbilfordelene er mest fritak for avgifter, som ikke står som utgift i budsjettet. Her er Enova, som gir støtte til klimatiltak.',
    tannlege: 'Voksne betaler som regel tannlegen selv. Staten betaler tannhelsetjenesten for barn og noen grupper, og gir stønad over folketrygden.',
    sosialstønad: 'Sosialhjelpen betales av kommunene, med skatt og rammetilskudd fra staten. Velg en kommune for å se hvor mye den betalte ut.' };
  type Hit = { id: string; navn: string; sub: string };
  let sel = 0, res: Hit[] = [];
  const show = () => {
    // Hverdagsord som ikke står i budsjettet: søk på budsjettets ord i stedet
    const t0 = norm(q.value.trim()), syn = SYNONYM[t0], t = syn ? norm(syn) : t0;
    if (t.length < 2) { hits.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
    const ex = extraOf().filter((x) => norm(x.txt).includes(t)).slice(0, 3);
    // Flere ord («oslo kommune», «politi oslo»): alle ordene må finnes, i hvilken som helst rekkefølge
    const deler = t.split(/\s+/).filter(Boolean), har = (x: string) => { const y = norm(x); return deler.every((d) => y.includes(d)); };
    // Et kapittel eller område er et bedre landingssted enn en enkeltpost med samme ord i navnet
    // og et departement som begynner med ordet («helse» → Helse- og omsorgsdepartementet) slår et lite kapittel som heter akkurat det
    const nscore = (n: RNode) => { const x = score(t, n.navn, n.kort, alias(n)); return x === 3 && (n.type === 'kapittel' || n.type === 'omrade') ? 3.5 : x === 3.5 && n.type === 'omrade' ? 3.9 : x; };
    // Rangering: treffkvaliteten først, så beløpet (i størrelsesorden), slik at Helse Bergen kommer før en liten festival som heter Bergen …
    const rang = (x: { s: number; v: number }) => x.s + Math.log10(Math.max(x.v, 1)) / 4;
    // En kommune heter bare «Bergen» i strømmen, men folk søker «bergen kommune»: søk og ranger også på «Bergen kommune»
    const alias = (n: RNode) => (n.orgType === 'kommune' || n.orgType === 'fylkeskommune' ? `${n.navn} ${n.orgType}` : null);
    // En post heter ofte bare «Driftsutgifter»: søk også på kapitlet den ligger under («nav drift»), og vis det i treffet
    const forelder = (n: RNode) => (n.type === 'post' ? byId.get(inF.get(n.id)?.[0]?.fra ?? '') : undefined);
    const nodeHits = all.filter((n) => har(`${n.navn} ${n.kort ?? ''} ${n.kap ? 'kap ' + n.kap : ''} ${alias(n) ?? ''} ${forelder(n) ? label(forelder(n)!) : ''}`))
      .map((n) => ({ id: n.id, navn: alias(n) ?? visNavn(n), s: nscore(n), v: n.type === 'prosjekt' ? 0 : value(n), sub: `${n.type === 'kapittel' && n.kap ? 'kap. ' + n.kap : n.type === 'mottaker' && n.orgType ? n.orgType[0].toUpperCase() + n.orgType.slice(1) : forelder(n) ? `Post under ${label(forelder(n)!)}` : TYPE[n.type]}${n.type === 'prosjekt' ? '' : value(n) === 0 && tidligereAar() ? ` · ingen tall for ${AAR}` : ' · ' + fmtKr(value(n))}` }))
      .sort((a, b) => rang(b) - rang(a));
    // Mottakere: fra detaljdataene og mottakerregisteret. Har mottakeren en node i strømmen, vises bare noden.
    const medNode = new Set([...byId.values()].map((n) => n.orgnr).filter(Boolean));
    const regHits = mottRader.filter((r) => !orgs.has(r.orgnr) && !medNode.has(r.orgnr) && (har(r.navn) || r.orgnr === t))
      .map((r) => ({ id: 'org-' + r.orgnr, navn: titleCase(r.navn), s: score(t, r.navn), v: r.aarSum ?? 0, sub: `Mottaker${r.aarSum ? ' · ' + fmtKr(r.aarSum) : ''}` }))
      .sort((a, b) => rang(b) - rang(a)).slice(0, 3);
    const orgHits = [...orgs.values()].filter((o) => !medNode.has(o.orgnr) && (har(o.navn) || o.orgnr === t))
      .map((o) => { const v = o.stotte.reduce((s, x) => s + x.sum, 0) + o.kontrakter.reduce((s, x) => s + (x.belop ?? 0), 0) + (o.kjop ?? []).reduce((s, x) => s + x.sum, 0); return { id: 'org-' + o.orgnr, navn: o.navn, s: score(t, o.navn), v, sub: `Selskap${v > 0 ? ' · ' + fmtKr(v) : ''}` }; })
      .sort((a, b) => rang(b) - rang(a)).slice(0, 3);
    // Bistand til et land: landet selv («afghanistan») er et helt treff
    const bHits = bistand.sok(t, norm).map((h) => ({ id: '#' + h.hash, navn: h.navn, s: score(t, h.navn, h.land), v: h.kr, sub: `${h.hva} · ${fmtKr(h.kr)}${tidligereAar() && bistand.dataAar() !== AAR ? ` i ${bistand.dataAar()}` : ''}` })).slice(0, 3);
    // Navn først, slik at et søk på et navn lander på noden i strømmen. Funn og signaler kommer etter.
    const nSett = new Set<string>(), nodeUnike = nodeHits.filter((x) => { const k = nokkel(x.navn); if (nSett.has(k)) return false; nSett.add(k); return true; });
    // En mottaker i registeret med samme navn som en node (for eksempel «Oslo kommune») er den samme: noden vinner
    const utenDobbel = <T extends { navn: string }>(xs: T[]) => xs.filter((x) => !nSett.has(nokkel(x.navn)));
    // Listene på «Effektivitet og avvik» («konsulenter», «lederlønn», «ett tilbud»): typen er et bedre svar enn ett enkelt signal
    const avHits = [...document.querySelectorAll<HTMLElement>('#avmetode details[id^="metode-"]')].map((d) => {
      const id = d.id.slice(7), chip = document.querySelector(`#avchips a[href$="/effektivitet/${id}"]`)?.firstChild?.textContent?.trim() ?? '', tittel = d.querySelector('summary')?.textContent ?? '';
      return { id: '#/effektivitet/' + id, navn: tittel, s: score(t, chip, tittel), v: 1e10, sub: `Effektivitet og avvik · ${chip}`, txt: `${chip} ${tittel}` };
    }).filter((x) => har(x.txt) && x.s >= 3).slice(0, 2);
    const navnTreff = [...nodeUnike.slice(0, 8), ...utenDobbel(orgHits), ...utenDobbel(regHits).slice(0, Math.max(0, 3 - orgHits.length)), ...bHits, ...avHits].sort((a, b) => rang(b) - rang(a));
    // Samme navn flere steder i treet (kapittel, virksomhet, mottaker): vis bare det første
    const sett = new Set<string>();
    const unike = navnTreff.filter((x) => { const k = nokkel(x.navn); if (sett.has(k)) return false; sett.add(k); return true; });
    // Er ingen navn et godt treff (for eksempel «konsulent»), kommer funnene og signalene først
    const godt = unike.some((x) => x.s >= 3);
    res = godt ? [...unike.slice(0, 8 - Math.min(ex.length, 2)), ...ex.slice(0, 2)].slice(0, 8) : [...ex.slice(0, 3), ...unike].slice(0, 8);
    sel = 0;
    const synTekst = syn ? `<li class="synhint" role="presentation">Viser treff for «${esc(syn)}».${(SYNFORKLARING[t0] ?? SYNFORKLARING[syn]) ? ' ' + esc(SYNFORKLARING[t0] ?? SYNFORKLARING[syn]) : ''}</li>` : '';
    hits.innerHTML = synTekst + (res.length ? res.map((n, i) => `<li role="option" id="hit${i}" aria-selected="${i === sel}" data-go="${esc(n.id)}"><span>${esc(n.navn)}</span><small>${esc(n.sub)}</small></li>`).join('') : '<li>Ingen treff. Prøv et annet ord.</li>');
    hits.hidden = false; q.setAttribute('aria-expanded', 'true');
  };
  q.addEventListener('input', show);
  // Mottakerregisteret hentes når noen begynner å søke, eller etter noen sekunder, så det ikke forsinker strømmen
  let reg = false;
  const hentReg = () => { if (reg) return; reg = true; hentSlugs(); mott.lastIndeks().then((I) => { mottRader = mott.rader(I); if (q.value.trim().length >= 2) show(); }).catch(() => {}); };
  setTimeout(hentReg, 4000);
  q.addEventListener('focus', hentReg, { once: true });
  // Bistandsdata lastes først når noen begynner å søke, så partnere og land også gir treff.
  q.addEventListener('focus', () => { bistand.load().then(() => { if (q.value.trim().length >= 2) show(); }).catch(() => {}); }, { once: true });
  q.addEventListener('keydown', (e) => {
    if (hits.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length;
      hits.querySelectorAll('li[role=option]').forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
      q.setAttribute('aria-activedescendant', 'hit' + sel);
    } else if (e.key === 'Enter' && res[sel]) { const id = res[sel].id; go(id); q.value = ''; hits.hidden = true; q.blur(); if (!id.startsWith('#')) visFlyt(); }
    else if (e.key === 'Escape') hits.hidden = true;
  });
  hits.addEventListener('click', (e) => { const li = (e.target as Element).closest('[data-go]') as HTMLElement | null; if (li) { const id = li.dataset.go!; go(id); q.value = ''; hits.hidden = true; q.blur(); if (!id.startsWith('#')) visFlyt(); } });
  document.addEventListener('click', (e) => { if (!(e.target as Element).closest('.search')) hits.hidden = true; });
}

// ---------- Signaloversikt ----------
/** Konkurransesignaler (ett per kontrakt) samles til ett signal per prosjekt, så de ikke drukner resten. */
function groupedSignals(list: Signal[]): Signal[] {
  const out: Signal[] = [], by = new Map<string, Signal[]>();
  for (const s of list) {
    if (s.type !== 'konkurranse') { out.push(s); continue; }
    const k = s.noder[0]; (by.get(k) ?? by.set(k, []).get(k)!).push(s);
  }
  for (const [node, ss] of by) {
    if (ss.length === 1) { out.push(ss[0]); continue; }
    const n1 = ss.filter((s) => /fikk 1 tilbud/.test(s.sammendrag)).length, n2 = ss.filter((s) => /fikk 2 tilbud/.test(s.sammendrag)).length;
    const navn = byId.get(node)?.navn ?? ss[0].tittel.split(':')[0];
    out.push({ id: `konk-${node}`, noder: [node], type: 'konkurranse', styrke: n1 >= 3 ? 'middels' : 'lav',
      tittel: `${navn}: ${ss.length} kontrakter med få tilbud`,
      sammendrag: `${n1 ? `${n1} kontrakter fikk bare ett tilbud` : ''}${n1 && n2 ? ', og ' : ''}${n2 ? `${n2} fikk to` : ''}. Med få tilbydere blir det mindre konkurranse om prisen.`,
      tall: [{ etikett: 'Ett tilbud', verdi: String(n1) }, { etikett: 'To tilbud', verdi: String(n2) }],
      mulige_forklaringer: 'Spesialiserte leveranser har få aktuelle leverandører, og få tilbud kan likevel gi riktig pris. Se hver kontrakt i prosjektet.',
      kilder: [...ss.slice(0, 2).flatMap((s) => s.kilder), { tittel: `og ${Math.max(0, ss.length - 2)} kunngjøringer til i TED`, url: ss[0].kilder[0]?.url ?? '#' }].slice(0, ss.length > 2 ? 3 : 2), sikkerhet: 'verifisert' });
  }
  return out;
}

function setupSignals() {
  const list = groupedSignals(G.signaler.filter((s) => s.styrke !== 'ukjent'));
  const types = ['alle', ...new Set(list.map((s) => s.type))];
  let f = 'alle', all = false;
  const order = { hoy: 0, middels: 1, lav: 2, ukjent: 3 };
  const torder: Record<string, number> = { revisjon: 0, overskridelse: 1, konsulenter: 2, forsinkelse: 3, kontrakt: 4, konkurranse: 5, annet: 6 };
  const draw = () => {
    $('chips').innerHTML = types.map((t) => `<button data-t="${t}" aria-pressed="${t === f}">${t === 'alle' ? 'Alle' : SIGTYPE[t]}</button>`).join('');
    const sel = list.filter((s) => f === 'alle' || s.type === f).sort((a, b) => order[a.styrke] - order[b.styrke] || (torder[a.type] ?? 9) - (torder[b.type] ?? 9));
    $('cards').innerHTML = sel.slice(0, all ? 999 : 9).map((s) => sigCard(s, true)).join('')
      + (!all && sel.length > 9 ? `<button class="more" id="sigmore">Vis alle ${sel.length} signaler</button>` : '');
  };
  $('cards').addEventListener('click', (e) => { if ((e.target as Element).id === 'sigmore') { all = true; draw(); } });
  $('chips').addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b) { f = b.dataset.t!; all = false; draw(); } });
  draw();
}

// ---------- Statsregnskapet: brukt i praksis ----------
const MNDN = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
function spent(n: RNode) {
  const R = n.regnskap;
  if (!R || n.type === 'statskasse') return '';
  const rows = Object.entries(R).sort(([a], [b]) => Number(b) - Number(a)).map(([y, r]) => {
    const andel = r.bevilget > 0 ? r.regnskap / r.bevilget : 0;
    const tid = r.mnd < 12 ? r.mnd / 12 : 1;
    const sal = n.historikk?.[y] ?? (Number(y) === G.meta.aar ? baseValue(n) : undefined);
    const over = andel > 1.005;
    const kilde = G.kilder[`regnskap${y}`];
    return `<div class="spent"><p class="sl"><b>${y}${r.mnd < 12 ? `, hittil per ${MNDN[r.mnd - 1]}` : ''}</b><span>${fmtKr(r.regnskap)} av ${fmtKr(r.bevilget)}</span></p>
      <div class="sb${over ? ' over' : ''}"><i style="width:${Math.min(100, andel * 100).toFixed(1)}%"></i>${r.mnd < 12 ? `<b style="left:${(tid * 100).toFixed(1)}%" title="${r.mnd} av 12 måneder"></b>` : ''}</div>
      <p class="sub">${r.mnd < 12 ? `Brukt ${pct(andel)} av rammen etter ${r.mnd} av 12 måneder (streken).` : `Brukt ${pct(andel)} av rammen${over ? ', altså mer enn bevilget. Det skjer ofte på regelstyrte ordninger der Stortinget har gitt en overslagsbevilgning' : andel < 0.95 ? `. ${fmtKr(r.bevilget - r.regnskap)} ble ikke brukt. Penger på poster merket «kan overføres» kan tas med til neste år, så dette er ikke nødvendigvis spart` : ''}.`}${sal && Math.abs(r.bevilget - sal) / sal > 0.02 ? ` Rammen inkluderer endringer gjennom året og overføringer fra året før. Vedtatt budsjett (saldert) var ${fmtKr(sal)}.` : ''}${kilde ? ` <a href="${esc(kilde.url)}" rel="noopener">Kilde</a>` : ''}</p></div>`;
  }).join('');
  return `<h3>Brukt i praksis</h3>${rows}`;
}

function setupSpent() {
  const y = String(G.meta.aar - 1);
  const rows = [...byId.values()].filter((n) => n.type === 'kapittel' && n.regnskap?.[y] && n.historikk?.[y] && !n.ikkeForbruk && !n.tidligereNavn?.[y])
    .map((n) => ({ n, sal: n.historikk![y], ...n.regnskap![y] }));
  if (!rows.length) { $('regnskap').hidden = true; return; }
  const more = rows.slice().sort((a, b) => (b.regnskap - b.sal) - (a.regnskap - a.sal)).slice(0, 10);
  const unused = rows.filter((r) => r.bevilget > 2e8).sort((a, b) => (b.bevilget - b.regnskap) - (a.bevilget - a.regnskap)).slice(0, 10);
  const li = (r: typeof rows[number], v: number, extra: string) => `<li><button data-go="${esc(r.n.id)}">${esc(label(r.n))}</button><span class="r2">${v >= 0 ? '+' : '−'}${fmtKr(Math.abs(v))}<small>${extra}</small></span></li>`;
  const tot = rows.reduce((s, r) => ({ sal: s.sal + r.sal, regn: s.regn + r.regnskap }), { sal: 0, regn: 0 });
  $('spentlists').innerHTML = `<div><h3>Brukte mest mer enn saldert budsjett</h3><ul class="lst">${more.map((r) => li(r, r.regnskap - r.sal, `brukt ${fmtKr(r.regnskap)}`)).join('')}</ul></div>
    <div><h3>Mest penger igjen ved årets slutt</h3><ul class="lst">${unused.map((r) => li(r, -(r.bevilget - r.regnskap), `${pct(r.regnskap / r.bevilget)} brukt`)).join('')}</ul></div>`;
  const k = G.kilder[`regnskap${y}`];
  $('spentsrc').innerHTML = `Til sammen brukte disse kapitlene ${fmtKr(tot.regn)} i ${y}, mot ${fmtKr(tot.sal)} i saldert budsjett. Kilde: ${k ? `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>` : 'DFØ'} og Stortingets saldert budsjett ${y}. Kapitler som har byttet navn er utelatt.`;
}

// ---------- Lønn og konsulenter per virksomhet (DFØ rådata) ----------
const lastY = () => { const ys = new Set<string>(); (G.virksomheter ?? []).forEach((v) => Object.keys(v.aar).forEach((y) => ys.add(y))); return [...ys].sort(); };
function virkPanel(id: string) {
  const vs = (G.virksomheter ?? []).filter((v) => v.node === id);
  const ys = lastY(); const y = ys[ys.length - 1], p = ys[ys.length - 2];
  const rows = vs.filter((v) => v.aar[y]).map((v) => {
    const a = v.aar[y], b = p ? v.aar[p] : undefined;
    const ch = b && b.konsulenter > 0 ? a.konsulenter / b.konsulenter - 1 : null;
    return `<li><span style="flex:1;color:inherit;white-space:normal">${vs.length > 1 ? `<b>${esc(v.navn)}</b><br>` : ''}Lønn ${fmtKr(a.lonn)}. Konsulenter ${fmtKr(a.konsulenter)}${a.lonn > 0 ? `, ${Math.round(a.konsulenter / a.lonn * 100)} kr per 100 kr i lønn` : ''}.${ch !== null && Math.abs(ch) > 0.05 ? ` ${ch > 0 ? 'Opp' : 'Ned'} ${pct(Math.abs(ch))} fra ${p}.` : ''}</span></li>`;
  }).join('');
  if (!rows) return '';
  const k = G.kilder[`raadata${y}`];
  return `<h3>Lønn og konsulenter (${y})</h3><ul class="lst">${rows}</ul><p class="sub">Fra statsregnskapets artskontoer. <a href="#konsulenter">Sammenlign med andre</a>${k ? ` · <a href="${esc(k.url)}" rel="noopener">Kilde</a>` : ''}</p>`;
}
function setupConsultants() {
  const ys = lastY(); const y = ys[ys.length - 1], p = ys[ys.length - 2];
  const rows = (G.virksomheter ?? []).filter((v) => v.aar[y]?.konsulenter > 0).sort((a, b) => b.aar[y].konsulenter - a.aar[y].konsulenter);
  if (!rows.length) { $('konsulenter').hidden = true; return; }
  const tot = rows.reduce((s, v) => s + v.aar[y].konsulenter, 0), totP = p ? rows.reduce((s, v) => s + (v.aar[p]?.konsulenter ?? 0), 0) : 0;
  $('konsh').textContent = `Hvem kjøper mest konsulenter? (${y})`;
  let all = false;
  const draw = () => {
    const show = all ? rows : rows.slice(0, 12);
    $('kontab').innerHTML = `<thead><tr><th>Virksomhet</th><th class="num">Konsulenter</th><th class="num fm">Endring fra ${p}</th><th class="num">Per 100 kr lønn</th><th class="num fm">Herav IKT</th></tr></thead><tbody>${show.map((v) => {
      const a = v.aar[y], b = v.aar[p];
      const ch = b && b.konsulenter > 0 ? a.konsulenter / b.konsulenter - 1 : null;
      const per = a.lonn > 0 ? a.konsulenter / a.lonn * 100 : null;
      return `<tr><td>${v.node ? `<a href="#n-${esc(v.node)}">${esc(v.navn)}</a>` : esc(v.navn)}</td><td class="num">${fmtKr(a.konsulenter)}</td><td class="num fm">${ch === null ? '–' : `${ch >= 0 ? '+' : '−'}${pct(Math.abs(ch))}`}</td><td class="num${per !== null && per >= 50 ? ' hot' : ''}">${per === null ? '–' : `${Math.round(per)} kr`}</td><td class="num fm">${a.konsulenter > 0 ? pct(a.ikt / a.konsulenter) : '–'}</td></tr>`;
    }).join('')}</tbody>`;
    const b = $('konmore'); b.hidden = rows.length <= 12; b.textContent = all ? 'Vis færre' : `Vis alle ${rows.length}`;
  };
  $('konmore').addEventListener('click', () => { all = !all; draw(); });
  draw();
  const k = G.kilder[`raadata${y}`];
  $('konsrc').innerHTML = `Til sammen ${fmtKr(tot)} i ${y}${totP ? `, mot ${fmtKr(totP)} i ${p}` : ''}. Konsulenter er artskontoene 670–673 (økonomi og juss, IKT, organisasjon og kommunikasjon, og andre). Lønn er artskontoene 500–519. Kilde: ${k ? `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>` : 'DFØ'}. Bare virksomheter som fører regnskap i statsregnskapet er med, ikke helseforetak og statsaksjeselskaper.`;
}

// ---------- Hva driftspengene går til (DFØ rådata, artskonto) ----------
const ART: Record<string, [string, string]> = {
  lonn: ['Lønn og pensjon', '#10223a'], tjenester: ['Kjøpte tjenester', '#356b9f'],
  konsulenter: ['Konsulenter', '#ff7a1a'], lokaler: ['Husleie og lokaler', '#5b9ccc'], utstyr: ['Utstyr, varer og IKT', '#8fb8da'],
  reiser: ['Reiser og bil', '#b9cfe3'], annet: ['Annet', '#7b8a9c'],
};
function arterPanel(n: RNode) {
  const kap = n.type === 'post' && Number(n.post) < 30 ? byId.get(`kap-${n.kap}`) : n.type === 'kapittel' ? n : undefined;
  const A = kap?.arter; if (!A) return '';
  const ys = Object.keys(A).sort(); const y = ys[ys.length - 1], p = ys[ys.length - 2];
  const a = A[y], b = p ? A[p] : undefined;
  const rows = Object.keys(ART).filter((k) => (a[k] ?? 0) > 0).sort((x, z) => a[z] - a[x]);
  const tot = rows.reduce((s, k) => s + a[k], 0);
  if (tot <= 0) return '';
  const k = G.kilder[`raadata${y}`];
  return `<h3>Hva driftspengene gikk til (${y})</h3>
    <div class="pgbar">${rows.map((r) => `<i style="flex:${(a[r] / tot * 100).toFixed(2)};background:${ART[r][1]}" title="${esc(ART[r][0])}"></i>`).join('')}</div>
    <ul class="lst pgl">${rows.map((r) => {
      const ch = b?.[r] ? a[r] / b[r] - 1 : null;
      return `<li><span style="flex:1;color:inherit;white-space:normal"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px;background:${ART[r][1]}"></i>${esc(ART[r][0])}</span><span>${fmtKr(a[r])}${ch !== null && Math.abs(ch) >= 0.1 ? ` · ${ch > 0 ? '+' : '−'}${pct(Math.abs(ch))}` : ''}</span></li>`;
    }).join('')}</ul>
    <p class="sub">${n.type === 'post' ? `Gjelder hele kapittel ${n.kap} sine driftsposter. ` : ''}Fra statsregnskapets artskontoer for post 01–29, uten egne inntekter. Endring er fra ${p ?? 'året før'}.${k ? ` <a href="${esc(k.url)}" rel="noopener">Kilde</a>` : ''}${k?.data ? ` · <a href="${esc(k.data)}" rel="noopener">Rådata</a>` : ''}</p>`;
}

// ---------- Støtteregisteret: hvem fikk støtte ----------
const brreg = (orgnr: string) => `https://virksomhet.brreg.no/nb/oppslag/enheter/${orgnr}`;
const titleCase = (s: string | null | undefined) => String(s ?? '').toLowerCase().replace(/(^|[\s\-(/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(As|Asa|Sf|Hf|Ks|Da|Ans|Sa|Iks)\b/g, (m) => m.toUpperCase()).replace(/(?<=\s)(I|Og|For|På|Av|Til|Med|Under|Fra|Ved)(?=\s)/g, (m) => m.toLowerCase());
// Navn som allerede har små og store bokstaver beholdes som de er
const navnFin = (s: string) => s !== s.toUpperCase() ? s : titleCase(s);
const mLink = (m: { orgnr: string; navn: string; person?: boolean; fylke?: string }, st = '') => m.orgnr
  ? `<a href="#o-${m.orgnr}"${st}>${esc(titleCase(m.navn))}</a>`
  : `<span${st}>${esc(titleCase(m.navn))}<span class="sure">${m.person ? 'privatperson' : 'uten org.nr.'}${m.fylke ? ', ' + esc(m.fylke) : ''}</span></span>`;
function kjoperPanel(id: string) {
  return (G.kjopere ?? []).filter((k) => k.node === id).map((k) => {
    const src = G.kilder[k.kilde];
    return `<h3>Største leverandører: ${esc(k.navn)}</h3>
    <p class="sub">${fmtKr(k.sum)} i tildelte kontrakter til ${k.leverandorer.toLocaleString('nb-NO')} leverandører siden ${esc(maaned(k.fra))} (${k.kunngjoringer.toLocaleString('nb-NO')} kunngjøringer). Kontraktsverdi, ikke utbetalinger.${k.merknad ? ' ' + esc(k.merknad) + '.' : ''}</p>
    <ul class="lst">${k.topp.slice(0, 8).map((l) => `<li>${l.orgnr ? `<a href="#o-${l.orgnr}" style="flex:1;padding:9px 0;white-space:normal">${esc(titleCase(l.navn))}</a>` : `<span style="flex:1;padding:9px 0;white-space:normal">${esc(titleCase(l.navn))}</span>`}<span>${l.sum > 0 ? fmtKr(l.sum) : 'delt'}</span></li>`).join('')}</ul>
    ${k.signaler.length ? `<ul class="sub" style="padding-left:18px">${k.signaler.map((s) => `<li>${esc(s.tekst)}</li>`).join('')}</ul>` : ''}
    <p class="src">Kilde: <a href="${esc(src?.data ?? src?.url ?? '')}" rel="noopener">${esc(src?.tittel ?? 'TED')}</a>, hentet ${esc(src?.hentet ?? '')}. ${esc(src?.beregning ?? '')}</p>`;
  }).join('');
}
function stottePanel(id: string) {
  const S = G.stotte; if (!S) return '';
  const n = byId.get(id);
  const kapId = n?.type === 'post' && Number(n.post) >= 50 ? `kap-${n.kap}` : null;
  const g = S.givere.find((x) => x.node === id) ?? (kapId ? S.givere.find((x) => x.node === kapId) : undefined); if (!g) return '';
  return `<h3>Hvem fikk støtte (${g.aar ?? S.aar})</h3>
    <p class="sub">${esc(navnFin(g.navn))} ga ${fmtKr(g.sum)} til ${g.antallMottakere.toLocaleString('nb-NO')} mottakere i ${g.antall.toLocaleString('nb-NO')} tildelinger.${g.merknad ? ' ' + esc(g.merknad) : ''}</p>
    <ul class="lst">${g.mottakere.slice(0, 8).map((m) => `<li>${mLink(m, ' style="flex:1;padding:9px 0;white-space:normal"')}<span>${fmtKr(m.sum)}</span></li>`).join('')}</ul>
    <p class="sub"><a href="#stotte" data-giver="${esc(g.orgnr)}">Se alle mottakere</a> · <a href="${esc(G.kilder[g.kilde ?? S.kilde]?.url ?? '')}" rel="noopener">Kilde</a></p>`;
}
function setupStotte() {
  const S = G.stotte; if (!S) { $('stotte').hidden = true; return; }
  const givere = S.givere.filter((g) => g.sum >= 3e7).sort((a, b) => b.sum - a.sum);
  let cur = givere.find((g) => !g.skatt)?.orgnr ?? givere[0].orgnr, all = false, q = '';
  const gNavn = (g: { navn: string }) => esc(navnFin(g.navn).replace(/ - Selskapet For Industrivekst/, ''));
  // To grupper: statsstøtte til næringslivet (Støtteregisteret) og tilskudd til organisasjoner og kultur (tilskudd.no, Kulturrådet)
  const gruppe = (g: { kilde?: string | null }) => (g.kilde === 'tilskudd' || g.kilde === 'kultur' ? 'org' : 'stat');
  const GRUPPER = [{ id: 'stat', navn: 'Statsstøtte til næringslivet' }, { id: 'org', navn: 'Tilskudd til organisasjoner og kultur' }].filter((x) => givere.some((g) => gruppe(g) === x.id));
  const CH = matchMedia('(max-width:600px)').matches ? 8 : 14;
  const chips = () => {
    const gr = gruppe(givere.find((x) => x.orgnr === cur)!), iGr = givere.filter((g) => gruppe(g) === gr), chipG = iGr.slice(0, CH), flere = iGr.slice(CH);
    const iFlere = flere.some((g) => g.orgnr === cur);
    $('stchips').innerHTML = (GRUPPER.length > 1 ? `<div class="stgr" role="group" aria-label="Type støtte">${GRUPPER.map((x) => `<button aria-pressed="${x.id === gr}" data-stgr="${x.id}">${x.navn}</button>`).join('')}</div>` : '') + chipG.map((g) => `<button aria-pressed="${g.orgnr === cur}" data-st="${g.orgnr}">${gNavn(g).replace(/ \([^)]*\)$/, '')}</button>`).join('')
      + (flere.length ? `<select id="stflere" aria-label="Flere givere"${iFlere ? ' class="on"' : ''}><option value="">Flere givere (${flere.length})</option>${flere.map((g) => `<option value="${g.orgnr}"${g.orgnr === cur ? ' selected' : ''}>${gNavn(g)} (${fmtKr(g.sum)})</option>`).join('')}</select>` : '');
  };
  $('stchips').addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value; if (v) { cur = v; all = false; draw(); } });
  const draw = () => {
    const g = givere.find((x) => x.orgnr === cur)!;
    const rows = g.mottakere.filter((m) => !q || m.navn.toLowerCase().includes(q) || (m.formaal ?? '').toLowerCase().includes(q));
    const k = G.kilder[g.kilde ?? S.kilde];
    const show = all || q ? rows : rows.slice(0, 15);
    $('stinfo').innerHTML = `<p><b>${esc(navnFin(g.navn))}</b> ga ${fmtKr(g.sum)} i ${g.antall.toLocaleString('nb-NO')} tildelinger til ${g.antallMottakere.toLocaleString('nb-NO')} mottakere i ${g.aar ?? S.aar}.${g.node ? ` <a href="#n-${esc(g.node)}">Se i pengestrømmen</a>.` : ''}</p>${g.merknad ? `<p class="sub">${esc(g.merknad)}</p>` : ''}`;
    $('sttab').innerHTML = `<thead><tr><th>Mottaker</th><th class="fm">Formål</th><th class="num">Tildelinger</th><th class="num">Beløp</th></tr></thead><tbody>${show.map((m) => `<tr><td>${m.orgnr ? `<a href="#o-${m.orgnr}">${esc(titleCase(m.navn))}</a><div class="sure">org.nr. ${m.orgnr}</div>` : `${esc(titleCase(m.navn))}<div class="sure">${m.person ? 'Privatperson' : 'Uten org.nr.'}${m.fylke ? ', ' + esc(m.fylke) : ''}</div>`}${m.formaal ? `<div class="sure mob">${esc(m.formaal)}</div>` : ''}</td><td class="fm"><span class="sure">${esc(m.formaal ?? '')}</span></td><td class="num">${m.antall}</td><td class="num">${fmtKr(m.sum)}</td></tr>`).join('')}${!q && all && g.resten.antall ? `<tr><td colspan="3">${g.resten.antall.toLocaleString('nb-NO')} mindre mottakere</td><td class="num">${fmtKr(g.resten.sum)}</td></tr>` : ''}</tbody>`;
    const b = $('stmore'); b.hidden = !!q || rows.length <= 15; b.textContent = all ? 'Vis færre' : `Vis de ${rows.length} største`;
    $('stsrc').innerHTML = g.kilde === 'kultur'
      ? `Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>, hentet ${k.hentet}. Beløpene er innvilget, ikke nødvendigvis utbetalt. Vedtakslisten er offentlig og har navn på personer som har fått stipend og tilskudd.`
      : srcStotte;
    chips();
  };
  document.addEventListener('click', (e) => {
    const gb = (e.target as Element).closest('[data-stgr]') as HTMLElement | null;
    if (gb) { const g = givere.find((x) => gruppe(x) === gb.dataset.stgr && !x.skatt) ?? givere.find((x) => gruppe(x) === gb.dataset.stgr); if (g) { cur = g.orgnr; all = false; draw(); } return; }
    const c = (e.target as Element).closest('[data-st],[data-giver]') as HTMLElement | null;
    if (!c) return;
    const o = c.dataset.st ?? c.dataset.giver!;
    if (givere.some((g) => g.orgnr === o)) { cur = o; all = false; draw(); }
  });
  $('stmore').addEventListener('click', () => { all = !all; draw(); });
  $<HTMLInputElement>('stq').addEventListener('input', (e) => { q = (e.target as HTMLInputElement).value.trim().toLowerCase(); draw(); });
  const k0 = G.kilder[S.kilde];
  const srcStotte = `Kilde: <a href="${esc(k0.url)}" rel="noopener">${esc(k0.tittel)}</a>, hentet ${k0.hentet}. ${S.tildelinger.toLocaleString('nb-NO')} tildelinger. Beløpene er tildelt, ikke nødvendigvis utbetalt samme år. Registeret har støtte som regnes som statsstøtte etter EØS-reglene, så for eksempel tilskudd til kommuner, privatpersoner og ordinær forskning er ikke med.`;
  draw();
}

// ---------- Trygd og stønader: hvem får pengene (SSB 07778) ----------
function ytelsePanel(id: string) {
  const Y = G.ytelser; if (!Y) return '';
  const k = G.kilder[Y.kilde];
  const src = `<p class="src">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>, ${Y.aar}. Bosatte personer, så ytelser til personer i utlandet er ikke med. Én person kan få flere ytelser.</p>`;
  const n = (x: number) => Math.round(x).toLocaleString('nb-NO');
  if (id === 'omrade-folketrygden') {
    return `<h3>Hvor mange som får ytelsene (${Y.aar})</h3><p class="sub">Antall personer som fikk hver ytelse i løpet av året, og hvor mye de fikk i snitt.</p>
      <table class="ktab tight"><thead><tr><th>Ytelse</th><th class="num">Personer</th><th class="num">Snitt, kr</th></tr></thead><tbody>${Y.rader.map((r) => `<tr><td>${r.node ? `<a href="#n-${esc(r.node)}">${esc(r.navn)}</a>` : esc(r.navn)}</td><td class="num">${n(r.personer)}</td><td class="num">${n(r.sum / r.personer)}</td></tr>`).join('')}</tbody></table>${src}`;
  }
  const r = Y.rader.find((x) => x.node === id); if (!r) return '';
  const snitt = r.sum / r.personer;
  const endr = r.forrige ? (() => { const d = r.personer - r.forrige.personer; return ` Det er ${d >= 0 ? n(d) + ' flere' : n(-d) + ' færre'} enn året før.`; })() : '';
  const andel = Y.befolkning ? ` Det er ${pct(r.personer / Y.befolkning)} av alle bosatte.` : '';
  return `<h3>Hvor mange som får ${esc(r.navn.toLowerCase())} (${Y.aar})</h3>
    <p><b>${n(r.personer)} personer</b> fikk ${esc(r.navn.toLowerCase())}, i snitt <b>${kr(snitt)}</b> hver i løpet av året. Til sammen ${fmtKr(r.sum)}.${andel}${endr}</p>
    ${r.merknad ? `<p class="sub">${esc(r.merknad)}</p>` : ''}${src}`;
}

// ---------- Hvem får stønaden: valgbare dimensjoner (aggregert statistikk fra SSB og Nav) ----------
const yState: Record<string, { dim: string; sort: 'standard' | 'andel'; alle: boolean; q: string }> = {};
function ytelseDimPanel(id: string) {
  const Y = G.ytelseDimensjoner?.ytelser.find((y) => y.node === id); if (!Y) return '';
  const st = (yState[id] ??= { dim: Y.dimensjoner[0].id, sort: 'standard', alle: false, q: '' });
  return `<div class="ydim" data-ynode="${esc(id)}"><h3>Hvem får ${esc(Y.navn.toLowerCase())}?</h3>
    <p class="sub">Del opp ${esc(Y.hvem)} etter det du vil se.${Y.fordel === false && Y.fordelGrunn ? ` ${esc(Y.fordelGrunn)}` : ''} Alt er offentlig statistikk på gruppenivå fra SSB og Nav, ingen enkeltpersoner.</p>
    <div class="chips ydchips" role="group" aria-label="Del opp etter">${Y.dimensjoner.map((d) => `<button aria-pressed="${d.id === st.dim}" data-ydim="${esc(d.id)}">${esc(d.navn)}</button>`).join('')}</div>
    <div class="ydout">${ydimHtml(id)}</div></div>`;
}
function ydimHtml(id: string) {
  const Y = G.ytelseDimensjoner!.ytelser.find((y) => y.node === id)!, st = yState[id];
  const d = Y.dimensjoner.find((x) => x.id === st.dim) ?? Y.dimensjoner[0];
  const n = (x: number) => Math.round(x).toLocaleString('nb-NO');
  const p1 = (x: number) => x.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  const harP = !!d.maal && d.rader.some((r) => r.prosent != null);
  const harS = d.rader.some((r) => r.snitt != null);
  let rows = d.rader.slice();
  if (st.sort === 'andel' && harP) rows.sort((a, b) => (b.prosent ?? -1) - (a.prosent ?? -1));
  else if (d.rekkefolge === 'antall') rows.sort((a, b) => b.antall - a.antall);
  const rest = (r: { navn: string }) => /^(Alle andre|Ukjent|Uoppgitt)/i.test(r.navn);
  rows = [...rows.filter((r) => !rest(r)), ...rows.filter(rest)];
  const q = st.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => r.navn.toLowerCase().includes(q));
  const many = d.rader.length > 15, show = st.alle || q ? rows : rows.slice(0, 15);
  const tot = d.total?.antall ?? d.rader.reduce((a, r) => a + r.antall, 0);
  const maxV = Math.max(...d.rader.map((r) => harP ? r.prosent ?? 0 : r.antall));
  const bar = (r: { antall: number; prosent?: number | null }) => { const v = harP ? r.prosent ?? 0 : r.antall; return `<span class="ydbar"><i style="width:${(v / maxV * 100).toFixed(1)}%"></i>${harP && d.total?.prosent ? `<b style="left:${(d.total.prosent / maxV * 100).toFixed(1)}%"></b>` : ''}</span>`; };
  const k = d.kilde;
  return `${harP || many ? `<div class="ydtools">${harP ? `<span class="sub">Sorter:</span><button class="lnk" aria-pressed="${st.sort !== 'andel'}" data-ysort="standard">${d.rekkefolge === 'antall' ? 'flest personer' : 'gruppene i rekkefølge'}</button><button class="lnk" aria-pressed="${st.sort === 'andel'}" data-ysort="andel">høyest andel</button>` : ''}${d.rader.length > 30 ? `<input type="search" class="ydq" data-yq placeholder="Søk etter ${esc(d.navn.toLowerCase())}" value="${esc(st.q)}" aria-label="Søk">` : ''}</div>` : ''}
    <table class="ktab tight ydtab"><thead><tr><th>${esc(d.navn)}</th><th class="num${harP && harS ? ' fm' : ''}">Personer</th><th class="num fm">Av alle</th>${harP ? '<th class="num">Andel av gruppen</th>' : ''}${harS ? `<th class="num">Snitt/år<span class="fm"> (${esc(d.snittAar ?? '')})</span></th>` : ''}</tr></thead>
    <tbody>${show.map((r) => `<tr><td>${esc(r.navn)}</td><td class="num${harP && harS ? ' fm' : ''}">${n(r.antall)}${harP ? '' : bar(r)}</td><td class="num fm">${tot ? pct(r.antall / tot) : '–'}</td>${harP ? `<td class="num"><b>${r.prosent != null ? p1(r.prosent) : '–'}</b>${bar(r)}</td>` : ''}${harS ? `<td class="num">${r.snitt != null ? kr(r.snitt) : '–'}</td>` : ''}</tr>`).join('')}
    ${d.total ? `<tr class="ydtot"><td>${d.id === 'fodeland' ? 'Alle innvandrere' : d.id === 'diagnose' ? 'Alle 18–29 år' : d.id === 'bosetting' ? 'I alt' : /62–74/.test(d.navn) ? 'Alle 62–74 år' : 'Hele landet'}</td><td class="num${harP && harS ? ' fm' : ''}">${n(d.total.antall)}</td><td class="num fm"></td>${harP ? `<td class="num">${d.total.prosent != null ? p1(d.total.prosent) : ''}</td>` : ''}${harS ? `<td class="num">${d.snittLand ? kr(d.snittLand) : ''}</td>` : ''}</tr>` : ''}</tbody></table>
    ${many && !q ? `<button class="more" data-yall>${st.alle ? 'Vis færre' : `Vis alle ${d.rader.length}`}</button>` : ''}
    ${harP ? `<p class="sub">«Andel av gruppen» er hvor mange i gruppen som får ytelsen (${esc(d.maal!.replace('Andel av befolkningen', 'andel av befolkningen').replace(' i gruppen', ''))}). Den er bedre enn antall for å sammenligne grupper av ulik størrelse.${d.total?.prosent ? ' Streken i stolpen er snittet for hele landet.' : ''}</p>` : ''}
    ${harS ? `<p class="sub">«Snitt/år» er gjennomsnittlig utbetalt alderspensjon per pensjonist i ${esc(d.snittAar ?? '')}, før skatt. Den avhenger av tidligere inntekt og hvor lenge man har bodd og jobbet i Norge. Kilde: <a href="${esc(d.snittKilde?.url ?? '')}" rel="noopener">${esc(d.snittKilde?.tittel ?? '')}</a>${d.snittKilde?.data ? ` (<a href="${esc(d.snittKilde.data)}" rel="noopener">regneark</a>)` : ''}.</p>` : ''}
    ${d.merknad ? `<p class="sub">${esc(d.merknad)}</p>` : ''}
    <p class="sub"><b>Kan ha en god grunn:</b> Forskjeller mellom grupper sier ikke noe om hvorfor. Alder, helse, utdanning, yrke og arbeidsmarked henger sammen, så én dimensjon alene forklarer lite.</p>
    <p class="src">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>. Uttrekk: ${esc(d.uttrekk)}.${k.data ? ` <a href="${esc(k.data)}" rel="noopener">Rådata</a>.` : ''}</p>`;
}
function setupYtelseDim() {
  const redraw = (el: HTMLElement) => { const id = el.dataset.ynode!; el.querySelector('.ydout')!.innerHTML = ydimHtml(id); el.querySelectorAll<HTMLButtonElement>('[data-ydim]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ydim === yState[id].dim))); };
  document.addEventListener('click', (e) => {
    const t = e.target as Element, box = t.closest('.ydim') as HTMLElement | null; if (!box) return;
    const st = yState[box.dataset.ynode!]; if (!st) return;
    const b = t.closest('[data-ydim],[data-ysort],[data-yall]') as HTMLElement | null; if (!b) return;
    if (b.dataset.ydim) { st.dim = b.dataset.ydim; st.sort = 'standard'; st.alle = false; st.q = ''; }
    else if (b.dataset.ysort) st.sort = b.dataset.ysort as 'standard' | 'andel';
    else st.alle = !st.alle;
    redraw(box);
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement; if (!t.matches('[data-yq]')) return;
    const box = t.closest('.ydim') as HTMLElement; const st = yState[box.dataset.ynode!];
    st.q = t.value; const pos = t.selectionStart; redraw(box);
    const ny = box.querySelector<HTMLInputElement>('[data-yq]'); if (ny) { ny.focus(); ny.setSelectionRange(pos, pos); }
  });
}

// ---------- Jordbruket: produksjonstilskudd per foretak (Landbruksdirektoratet) ----------
const LORD: Record<string, string> = { husdyrtilskudd: 'Husdyr', arealtilskudd: 'Areal', kulturlandskapstilskudd: 'Kulturlandskap', avloesertilskudd: 'Avløsning (ferie og fritid)',
  utmarksbeitetilskudd: 'Utmarksbeite', beitetilskudd: 'Beite', distriktstilskudd_frukt_groent: 'Distriktstilskudd frukt og grønt' };
function landbrukPanel(id: string) {
  const L = G.landbruk; if (!L) return '';
  const k = G.kilder[L.kilde];
  const n = (x: number) => Math.round(x).toLocaleString('nb-NO');
  const rows = (t: { orgnr: string; navn: string; sum: number }[]) => `<ul class="lst">${t.map((f) => `<li><a href="#o-${f.orgnr}" style="flex:1;padding:9px 0;white-space:normal">${esc(titleCase(f.navn))}</a><span>${fmtKr(f.sum)}</span></li>`).join('')}</ul>`;
  const src = `<p class="src">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>, hentet ${esc(k.hentet)}. Beløpene er faktiske for søknadsåret. Strømmen over er beregnet etter andelene.</p>`;
  if (id === 'post-1150-74') {
    const ord = Object.entries(L.ordninger).filter(([o]) => LORD[o]).sort((a, b) => b[1] - a[1]);
    return `<h3>Hvem får tilskuddet (søknadsår ${L.aar})</h3>
      <p><b>${n(L.antall)} jordbruksforetak</b> fikk til sammen ${fmtKr(L.total)} i produksjons- og avløsertilskudd. Halvparten fikk mindre enn <b>${kr(L.median)}</b>. De 10 % største fikk <b>${pct(L.topp10andel)}</b> av pengene.</p>
      <table class="ktab tight"><thead><tr><th>Tilskudd for</th><th class="num">Beløp</th></tr></thead><tbody>${ord.map(([o, v]) => `<tr><td>${esc(LORD[o])}</td><td class="num">${fmtKr(v)}</td></tr>`).join('')}${(() => { const r = L.total - ord.reduce((a, [, v]) => a + v, 0); return r > 1e6 ? `<tr><td>Annet, ikke spesifisert i datasettet (blant annet driftstilskudd)</td><td class="num">${fmtKr(r)}</td></tr>` : ''; })()}</tbody></table>
      <h3>Største foretak</h3>${rows(L.topp.slice(0, 8))}${src}`;
  }
  const f = L.fylker[id]; if (!f) return '';
  return `<h3>Jordbruksforetak i ${esc(f.navn)} (søknadsår ${L.aar})</h3>
    <p>${n(f.antall)} foretak fikk til sammen ${fmtKr(f.sum)}, i snitt ${kr(f.sum / f.antall)}.</p>${rows(f.topp.slice(0, 10))}${src}`;
}

// ---------- Hvor langt kan pengene følges? ----------
function setupDekning() {
  const D = G.dekning; if (!D) return;
  const C: [string, string, string][] = [
    ['navngitt', 'Til en navngitt mottaker: virksomhet, kommune, helseforetak, selskap eller organisasjon', '#10223a'],
    ['personer', 'Til personer gjennom trygd og stønader, med antall mottakere og snitt', '#4583b8'],
    ['drift', 'Statens egen drift, med lønn, konsulenter og kjøp per virksomhet', '#8fb8da'],
    ['gruppe', 'Til en samlet gruppe, for eksempel enkeltpersoner med stipend eller mange små organisasjoner', '#9aa9ba'],
    ['lan', 'Lån og avdrag på statsgjelden (post 90–99), som staten får tilbake eller låner nytt til', '#d5dde6'],
    ['ikkeFordelt', 'Ikke fulgt til mottaker ennå', '#ff7a1a'],
  ];
  const tot = C.reduce((s, [k]) => s + (D[k] ?? 0), 0);
  $('dekning').innerHTML = `<h3>Hvor langt kan pengene følges?</h3>
    <p class="sub">Av ${fmtKr(tot)} i forbruk (uten oljefondet og statsbankenes utlån) ender pengene her, der strømmen slutter i dag:</p>
    <div style="display:flex;gap:0;height:14px;border-radius:7px;overflow:hidden;margin:8px 0">${C.map(([k, , c]) => `<i style="flex:${D[k] ?? 0};background:${c}"></i>`).join('')}</div>
    <ul class="lst">${C.map(([k, t, c]) => `<li><span style="flex:1;color:inherit;white-space:normal"><b style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${c};margin-right:8px"></b>${esc(t)}</span><span>${pct((D[k] ?? 0) / tot)}</span></li>`).join('')}</ul>
    ${G.ufulgt?.length ? `<p class="sub" style="margin-top:14px">De største postene vi ikke har fulgt til mottaker ennå:</p><ul class="lst">${G.ufulgt.slice(0, 8).map((u) => { const n = byId.get(u.id); const k = n?.kap ? byId.get('kap-' + n.kap) : undefined; return n ? `<li><button data-go="${esc(u.id)}">${k ? esc(k.kort ?? k.navn) + ': ' : ''}${esc(n.kort ?? n.navn)}</button><span>${fmtKr(u.belop)}</span></li>` : ''; }).join('')}</ul>` : ''}`;
}

// ---------- Helseforetak (SSB 14022) ----------
const HK: Record<string, [string, string]> = {
  K05: ['Lønn', '#10223a'], K06: ['Pensjon', '#285380'], K01: ['Legemidler og medisinsk forbruk', '#4583b8'], K03: ['Kjøp fra private', '#ff7a1a'],
  K02: ['Kjøp fra andre offentlige', '#5b9ccc'], K08: ['Pasienttransport', '#8fb8da'], K07: ['Avskrivninger', '#b9cfe3'], K09: ['Medisinsk utstyr', '#9aa9ba'], K99: ['Annet', '#7b8a9c'],
};
const HT: Record<string, string> = { SOM: 'Somatikk (sykehusbehandling)', VOP: 'Psykisk helsevern, voksne', BUP: 'Psykisk helsevern, barn og unge', TSB: 'Rusbehandling', AMB: 'Ambulanse', PTR: 'Pasientreiser', LAB: 'Laboratorium og røntgen', ADM: 'Administrasjon og fellesfunksjoner', PBF: 'Personalboliger, barnehager og finans' };
function helsePanel(n: RNode) {
  const h = n.helse; if (!h) return '';
  const ys = Object.keys(h.aar).sort(); const y = ys[ys.length - 1], p = ys[ys.length - 2];
  const a = h.aar[y], b = p ? h.aar[p] : undefined;
  const k = G.kilder.helse;
  const typer = Object.keys(HK).filter((t) => (a[t] ?? 0) > 0).sort((x, z) => a[z] - a[x]);
  const tsum = typer.reduce((s, t) => s + a[t], 0);
  const tj = Object.entries(h.tjenester).filter(([, v]) => v > 0).sort((x, z) => z[1] - x[1]);
  const ch = b?.K00 ? a.K00 / b.K00 - 1 : null;
  return `<h3>Regnskap ${y}</h3><ul class="lst">
      <li><span style="flex:1;color:inherit">Driftskostnader${ch !== null ? `<br><span class="sure">${ch >= 0 ? '+' : '−'}${pct(Math.abs(ch))} fra ${p}</span>` : ''}</span><span>${fmtKr(a.K00)}</span></li>
      ${a.I00 ? `<li><span style="flex:1;color:inherit">Driftsinntekter</span><span>${fmtKr(a.I00)}</span></li>` : ''}
      ${a.R01 != null ? `<li><span style="flex:1;color:inherit">Årsresultat</span><span${a.R01 < 0 ? ' style="color:var(--acc)"' : ''}>${a.R01 < 0 ? '−' : ''}${fmtKr(Math.abs(a.R01))}</span></li>` : ''}</ul>
    ${tsum > 0 ? `<h3>Hva pengene går til</h3><div class="pgbar">${typer.map((t) => `<i style="flex:${(a[t] / tsum * 100).toFixed(2)};background:${HK[t][1]}" title="${esc(HK[t][0])}"></i>`).join('')}</div>
    <ul class="lst pgl">${typer.map((t) => { const c = b?.[t] ? a[t] / b[t] - 1 : null; return `<li><span style="flex:1;color:inherit;white-space:normal"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px;background:${HK[t][1]}"></i>${esc(HK[t][0])}</span><span>${fmtKr(a[t])}${c !== null && Math.abs(c) >= 0.1 ? ` · ${c > 0 ? '+' : '−'}${pct(Math.abs(c))}` : ''}</span></li>`; }).join('')}</ul>` : ''}
    ${tj.length ? `<h3>Fordelt på tjenester</h3><ul class="lst">${tj.map(([t, v]) => `<li><span style="flex:1;color:inherit;white-space:normal">${esc(HT[t] ?? t)}</span><span>${fmtKr(v)}</span></li>`).join('')}</ul>` : ''}
    <p class="sub">Beløpet øverst er ${G.meta.aar}-bevilgningen til RHF-et fordelt etter foretakets andel av driftskostnadene i regionen, så det er et anslag. Tallene her er fra regnskapet.${k ? ` <a href="${esc(k.url)}" rel="noopener">Kilde</a>` : ''}</p>`;
}

// ---------- Hundrelappen ----------
function hundred() {
  const flows = (outF.get('statskassen') ?? []).filter((f) => !byId.get(f.til)!.ikkeForbruk);
  const top = flows.slice(0, 6);
  const rest = G.meta.forbruk - sum(top);
  const shades = ['#10223a', '#1c3a5e', '#285380', '#356b9f', '#4583b8', '#5b9ccc', '#7b8a9c'];
  const seg = (id: string | null, name: string, v: number, i: number) => {
    const kr = (v / G.meta.forbruk) * 100;
    return `<button ${id ? `data-go="${esc(id)}"` : 'data-go="statskassen"'} ${kr < 9 ? 'class="tiny" ' : ''}style="flex:${kr.toFixed(2)};--seg:${shades[i]}" title="${esc(name)}: ${kr.toFixed(0)} kr av 100"><b>${Math.round(kr)} kr</b><span>${esc(name)}</span></button>`;
  };
  $('hundred').innerHTML = `<p class="cap">Av hver hundrelapp staten bruker i ${G.meta.aar}, går</p><div class="hbar">${top.map((f, i) => seg(f.til, label(byId.get(f.til)!), f.belop, i)).join('')}${seg(null, 'Alt annet', rest, 6)}</div>
    <ol class="hleg">${[...top.map((f, i) => [f.til, label(byId.get(f.til)!), f.belop, i] as const), ['statskassen', 'Alt annet', rest, 6] as const].map(([id, nm, v, i]) => `<li><button data-go="${esc(id)}"><i style="background:${shades[i]}"></i><b>${Math.round((v / G.meta.forbruk) * 100)} kr</b> ${esc(nm)}</button></li>`).join('')}</ol>
    <p class="hnote">Uten innskudd i oljefondet og utlån i statsbankene, som er sparing og lån, ikke forbruk. Klikk på en del for å se hva pengene går til.</p>`;
}

// ---------- Størst endring ----------
function setupChanges() {
  const prevY = String(G.meta.aar - 1);
  const rows = [...byId.values()].filter((n) => n.type === 'kapittel' && n.historikk?.[prevY] && !n.ikkeForbruk)
    .map((n) => ({ n, prev: n.historikk![prevY], now: value(n) }))
    .filter((r) => r.prev >= 2e8 && !r.n.tidligereNavn?.[prevY]);
  const byKr = rows.slice().sort((a, b) => (b.now - b.prev) - (a.now - a.prev)).slice(0, 10);
  const byPct = rows.filter((r) => r.now >= 1e9).sort((a, b) => b.now / b.prev - a.now / a.prev).slice(0, 10);
  const byNed = rows.filter((r) => r.now < r.prev).sort((a, b) => (a.now - a.prev) - (b.now - b.prev)).slice(0, 10);
  const li = (r: typeof rows[number]) => `<li><button data-go="${esc(r.n.id)}">${esc(label(r.n))}</button><span>${r.now >= r.prev ? '+' : '−'}${fmtKr(Math.abs(r.now - r.prev))} · ${r.now >= r.prev ? '+' : '−'}${pct(Math.abs(r.now / r.prev - 1))}</span></li>`;
  const ks = [G.kilder[`saldert${prevY}`], G.kilder.saldert].filter(Boolean);
  const kpiR = KPI_AAR[String(G.meta.aar - 1)] && KPI_AAR[String(G.meta.aar - 2)] ? KPI_AAR[String(G.meta.aar - 1)] / KPI_AAR[String(G.meta.aar - 2)] - 1 : null;
  $('chsrc').innerHTML = `Slik er tallene beregnet: saldert budsjett ${G.meta.aar} minus saldert budsjett ${prevY} for samme kapittelnummer, ikke justert for prisstigning.${kpiR ? ` Til sammenligning steg konsumprisene ${pct(kpiR)} fra ${G.meta.aar - 2} til ${G.meta.aar - 1} (SSB).` : ''} Kilder: ${ks.map((k) => `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>`).join(' og ')}.`;
  $('changes').innerHTML = `<div><h3>Mest økning i kroner</h3><ul class="lst">${byKr.map(li).join('')}</ul></div><div><h3>Mest økning i prosent (kapitler over 1 mrd)</h3><ul class="lst">${byPct.map(li).join('')}</ul></div>${byNed.length ? `<div><h3>Mest nedgang i kroner</h3><ul class="lst">${byNed.map(li).join('')}</ul></div>` : ''}`;
}

// ---------- KOSTRA: kommunene ----------
const nok = (v: number) => Math.round(v).toLocaleString('nb-NO') + ' kr';
function kostraPanel() {
  const K = G.kostra; if (!K) return '';
  const tot = K.omrader.reduce((s, o) => s + (o.netto1000 ?? 0), 0);
  return `<h3>Hva kommunene bruker frie inntekter på (${K.aar})</h3>
    <ul class="lst">${K.omrader.slice(0, 8).map((o) => `<li><span style="flex:1;color:inherit">${esc(o.navn)}</span><span>${fmtKr((o.netto1000 ?? 0) * 1000)} · ${pct((o.netto1000 ?? 0) / tot)}</span></li>`).join('')}</ul>
    <p class="sub">Netto driftsutgifter i alle kommuner, altså det som betales med skatt og rammetilskudd. <a href="#kommune">Se tallene for din kommune</a>. Kilde: <a href="${esc(K.kilde.url)}" rel="noopener">${esc(K.kilde.tittel)}</a></p>`;
}
function kommuneHtml(kode: string, panel = false) {
  const K = G.kostra!; const k = K.kommuner[kode];
  if (!k) return '';
    const totals = Object.values(K.kommuner).map((x) => x.v.reduce<number>((s, y) => s + (y ?? 0), 0)).sort((a, b) => a - b);
  const sumK = k.v.reduce<number>((s, x) => s + (x ?? 0), 0), sumM = totals[Math.floor(totals.length / 2)];
  const sumL = K.omrader.reduce((s, o) => s + (o.perInnbygger ?? 0), 0);
  const rows = K.omrader.map((o, i) => {
    const v = k.v[i], m = K.median[i];
    if (v === null || m === null || m <= 0) return '';
    const hi = v >= m * 1.5;
    if (panel) return `<tr><td>${esc(o.navn)}</td><td class="num${hi ? ' hot' : ''}"><b>${nok(v)}</b></td><td class="num">${nok(m)}</td></tr>`;
    return `<tr><td>${esc(o.navn)}</td><td class="num"><b>${nok(v)}</b></td><td class="num">${o.perInnbygger !== null ? nok(o.perInnbygger) : '–'}</td><td class="num">${nok(m)}</td><td class="kbar"><div class="kb" title="${Math.round(v / m * 100)} % av typisk kommune"><i class="${hi ? 'hi' : ''}" style="width:${Math.min(100, Math.max(v, 0) / m * 50).toFixed(1)}%"></i><b style="left:50%"></b></div></td></tr>`;
  }).join('');
  if (panel) return `<h3>Hva kommunen bruker per innbygger (${K.aar})</h3>
    <table class="ktab"><thead><tr><th>Tjeneste</th><th class="num">Kommunen</th><th class="num">Typisk</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="sub">Til sammen ${nok(sumK)} per innbygger, mot ${nok(sumM)} i en typisk kommune. Oransje betyr minst 50 % over typisk kommune. Små kommuner, spredt bosetting og alderssammensetning gir store forskjeller, så høye tall er et spørsmål, ikke en dom. <a href="#kommune">Sammenlign</a></p>${utviklingKort(kode)}${kommuneYtelser(k.navn, true)}${kommuneSosialhjelp(kode, true)}`;
  return `<h3>${esc(k.navn)} <span class="sub">(kommunenr. ${kode})</span></h3>
    <p>Netto driftsutgifter per innbygger i ${K.aar}: <b>${nok(sumK)}</b>. Snittet for hele landet er ${nok(sumL)}, og den typiske kommunen bruker ${nok(sumM)}.</p>
    <div class="scroll"><table class="ktab"><thead><tr><th>Tjeneste, kr per innbygger</th><th class="num">${esc(k.navn)}</th><th class="num">Snitt i landet</th><th class="num">Typisk kommune</th><th class="kbar"><span class="vh">Stolpe</span></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="kleg"><span><i></i>Kommunen</span><span><i class="hi"></i>Minst 50 % over typisk kommune</span><span><i class="m"></i>Typisk kommune (median). Stolpen er full ved dobbelt så mye.</span></p>
    ${kommuneUtvikling(kode, k.navn)}
    ${kommuneYtelser(k.navn)}
    ${kommuneSosialhjelp(kode)}
    ${dinKommuneskatt(k, kode)}
    <p class="sub"><b>Kan ha en god grunn:</b> Små kommuner har høyere faste kostnader per innbygger, og spredt bosetting, mange eldre eller mange barn gir høyere utgifter på enkelte tjenester. Kommunene får derfor ulikt rammetilskudd per innbygger. Høye tall er et spørsmål å stille, ikke bevis på ineffektiv drift.</p>`;
}

/** Én setning om utviklingen til panelet: endring i utgifter per innbygger fra første til siste år, mot landet */
function utviklingKort(kode: string) {
  const H = G.kostra?.historikk, v = H?.kommuner[kode]; if (!H || !v) return '';
  const i0 = v.findIndex((x) => x !== null), i1 = v.length - 1; if (i0 < 0 || i0 >= i1 || v[i1] === null) return '';
  const e = (a: number, b: number) => `${b >= a ? '+' : '−'}${pct(Math.abs(b / a - 1))}`;
  return `<p class="sub">Fra ${H.aar[i0]} til ${H.aar[i1]} endret utgiftene per innbygger seg med ${e(v[i0]!, v[i1]!)}, mot ${e(H.landet[i0], H.landet[i1])} i hele landet (løpende kroner).${H.grenseendring[kode] ? ` ${esc(H.grenseendring[kode])}` : ''}</p>`;
}

/** Uføretrygd og AAP i kommunen mot landet, med og uten aldersjustering. Ytelsene betales av staten (folketrygden). */
function kommuneYtelser(navn: string, kompakt = false) {
  const deler = (n: string) => n.split(' - ').map((x) => x.trim().toLowerCase());
  const finn = (d: YtelseDim | undefined) => d?.rader.find((r) => r.navn === navn) ?? d?.rader.find((r) => deler(r.navn).some((x) => deler(navn).includes(x)));
  const rader = (G.ytelseDimensjoner?.ytelser ?? []).filter((y) => y.node !== 'kap-2670').map((y) => { // alderspensjon gjelder 62 år og eldre
    const km = y.dimensjoner.find((d) => d.id === 'kommune'), kj = y.dimensjoner.find((d) => d.id === 'kommune-aldersjustert');
    const r = finn(km), j = finn(kj);
    return r && r.prosent != null && km?.total?.prosent != null ? { y, km, kj, r, j, land: km.total.prosent } : null;
  }).filter(Boolean) as { y: { node: string; navn: string }; km: YtelseDim; kj?: YtelseDim; r: { antall: number; prosent?: number | null }; j?: { prosent?: number | null }; land: number }[];
  if (!rader.length) return '';
  const p1 = (x: number) => `${x.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
  const ap = G.ytelseDimensjoner?.ytelser.find((y) => y.node === 'kap-2670')?.dimensjoner.find((d) => d.id === 'kommune'), apr = finn(ap);
  const apTxt = ap && apr && apr.prosent != null && ap.total?.prosent != null ? `<p class="sub"><a href="#n-kap-2670">Alderspensjon</a>: ${apr.antall.toLocaleString('nb-NO')} personer i ${esc(navn)}, ${p1(apr.prosent)} av innbyggerne 62 år og eldre (landet ${p1(ap.total.prosent)}). Kilde: <a href="${esc(ap.kilde.url)}" rel="noopener">${esc(ap.kilde.tittel)}</a> (${esc(ap.aar)}).</p>` : '';
  return `<h4>Uføretrygd og AAP i ${esc(navn)}</h4>
    <div class="scroll"><table class="ktab kutv"><thead><tr><th>Ytelse</th>${kompakt ? '' : '<th class="num fm">Mottakere</th>'}<th class="num">Andel</th><th class="num">Justert for alder</th><th class="num">Landet</th></tr></thead><tbody>${rader.map((x) => `<tr><td><a href="#n-${esc(x.y.node)}">${esc(x.y.navn === 'Arbeidsavklaringspenger' ? (kompakt ? 'AAP' : 'Arbeidsavklarings\u00adpenger (AAP)') : x.y.navn)}</a></td>${kompakt ? '' : `<td class="num fm">${x.r.antall.toLocaleString('nb-NO')}</td>`}<td class="num"><b>${p1(x.r.prosent!)}</b></td><td class="num">${x.j?.prosent != null ? p1(x.j.prosent) : '–'}</td><td class="num">${p1(x.land)}</td></tr>`).join('')}</tbody></table></div>
    ${kompakt ? `<p class="sub">Andel av befolkningen 18–67 år. Staten betaler ytelsene over folketrygden. «Justert for alder» er andelen med samme alderssammensetning som landet. <a href="#kommune">Mer om tallene</a></p>` : `<p class="sub">Andel av befolkningen 18–67 år som får ytelsen. Staten betaler begge over folketrygden, ikke kommunen. «Justert for alder» viser andelen kommunen ville hatt med samme alderssammensetning som landet, så en kommune med mange eldre ikke ser høy ut bare av den grunn. Forskjeller sier ikke noe om hvorfor: helse, utdanning og arbeidsmarked henger sammen. Kilder: ${rader.map((x) => `<a href="${esc(x.km.kilde.url)}" rel="noopener">${esc(x.km.kilde.tittel)}</a> (${esc(x.km.aar)})`).join(', ')}. Metoden står under «Kommune (aldersjustert)» på hver ytelse.</p>`}${apTxt}`;
}

/** Økonomisk sosialhjelp i kommunen mot landet. Betales av kommunen selv, så den står ikke i statens strøm. */
function kommuneSosialhjelp(kode: string, kompakt = false) {
  const K = G.kostra, S = K?.sosialhjelp, x = S?.kommuner[kode], inb = K?.kommuner[kode]?.innbyggere;
  if (!K || !S || !x || x.tilfeller == null || !inb || S.landet.tilfeller == null) return '';
  const landInb = Object.values(K.kommuner).reduce((a, k) => a + (k.innbyggere ?? 0), 0);
  const navn = K.kommuner[kode].navn.replace(/^Oslo - Oslove$/, 'Oslo');
  const p1 = (v: number) => v.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const per = (v: number, i: number) => v / i * 1000;
  const krTxt = x.sum1000 != null && S.landet.sum1000 != null ? `${kompakt ? 'Utbetalt' : `${esc(navn)} betalte ut ${fmtKr(x.sum1000 * 1000).replace(/ (mrd|mill)$/, ' $1. kr')},`} ${nok(x.sum1000 * 1000 / inb)} per innbygger (landet ${nok(S.landet.sum1000 * 1000 / landInb)}).` : '';
  const kilde = `<a href="${esc(S.kilde.url)}" rel="noopener">${esc(S.kilde.tittel)}</a>`;
  if (kompakt) return `<h4>Sosialhjelp (${S.aar})</h4><p class="sub">${x.tilfeller.toLocaleString('nb-NO')} husstander, ${p1(per(x.tilfeller, inb))} per 1 000 innbyggere (landet ${p1(per(S.landet.tilfeller, landInb))}). ${krTxt} Kommunen betaler sosialhjelpen selv. Kilde: ${kilde}.</p>`;
  return `<h4>Sosialhjelp i ${esc(navn)} (${S.aar})</h4>
    <p>${x.tilfeller.toLocaleString('nb-NO')} husstander fikk økonomisk sosialhjelp, <b>${p1(per(x.tilfeller, inb))} per 1 000 innbyggere</b> (landet ${p1(per(S.landet.tilfeller, landInb))}). ${krTxt}${x.barn != null ? ` ${x.barn.toLocaleString('nb-NO')} barn bodde i familier som fikk sosialhjelp.` : ''}</p>
    <p class="sub">Sosialhjelp er det siste sikkerhetsnettet når arbeid, trygd og andre ytelser ikke strekker til. Kommunen betaler den selv, av skatten og rammetilskuddet, så den står ikke som egen post i statens budsjett. Forskjeller mellom kommuner henger blant annet sammen med boutgifter, arbeidsmarked og hvem som bor der. En husstand telles én gang selv om den fikk støtte flere måneder. Antall er for hele ${S.aar}; innbyggertallet er per 1. januar ${(K as { befolkningAar?: number }).befolkningAar ?? S.aar + 1}. Kilde: ${kilde}.</p>`;
}

/** Netto driftsutgifter per innbygger de siste årene, kommunen mot landet (løpende kroner). */
function kommuneUtvikling(kode: string, navn: string) {
  const H = G.kostra?.historikk, v = H?.kommuner[kode];
  if (!H || !v || v.filter((x) => x !== null).length < 2) return '';
  const fv = H.frie?.kommuner[kode], fl = H.frie?.landet;
  const rader = H.aar.map((a, i) => ({ a, k: v[i], l: H.landet[i], fk: fv?.[i] ?? null, fl: fl?.[i] ?? null })).filter((r) => r.k !== null) as { a: number; k: number; l: number; fk: number | null; fl: number | null }[];
  const f = rader[0], s = rader[rader.length - 1];
  const vekst = (x: number, y: number) => `${y >= x ? '+' : '−'}${pct(Math.abs(y / x - 1))}`;
  const mot = (k: number, l: number) => { const d = k / l - 1; return Math.abs(d) < 0.005 ? 'som landet' : `${pct(Math.abs(d))} ${d > 0 ? 'over' : 'under'}`; };
  const motL = (k: number, l: number) => (mot(k, l) === 'som landet' ? 'omtrent som landet' : `${mot(k, l)} landet`);
  const maks = Math.max(...rader.map((r) => Math.max(r.k, r.l)));
  const harFrie = rader.some((r) => r.fk !== null && r.fl !== null);
  const fs = [...rader].reverse().find((r) => r.fk !== null && r.fl !== null);
  return `<h4>Utviklingen ${f.a}–${s.a}</h4>
    <p>Fra ${f.a} til ${s.a} endret netto driftsutgifter per innbygger seg med <b>${vekst(f.k, s.k)}</b> i ${esc(navn)} og ${vekst(f.l, s.l)} i hele landet. ${esc(navn)} lå ${motL(f.k, f.l)} i ${f.a} og ${mot(s.k, s.l) === 'som landet' ? 'omtrent som landet' : mot(s.k, s.l)} i ${s.a}.${fs ? ` De frie inntektene (skatt og rammetilskudd) var ${nok(fs.fk!)} per innbygger i ${fs.a}, ${motL(fs.fk!, fs.fl!)}.` : ''}</p>
    <div class="scroll"><table class="ktab kutv"><thead><tr><th>År</th><th class="num">Utgifter, ${esc(navn)}</th><th class="num fm">Utgifter, landet</th><th class="num">Utgifter mot landet</th>${harFrie ? `<th class="num">Frie inntekter, ${esc(navn)}</th><th class="num fm">Frie inntekter, landet</th>` : ''}<th class="kbar"><span class="vh">Stolpe</span></th></tr></thead><tbody>${rader.map((r) => `<tr><td>${r.a}</td><td class="num"><b>${nok(r.k)}</b></td><td class="num fm">${nok(r.l)}</td><td class="num">${mot(r.k, r.l)}</td>${harFrie ? `<td class="num">${r.fk !== null ? nok(r.fk) : '–'}</td><td class="num fm">${r.fl !== null ? nok(r.fl) : '–'}</td>` : ''}<td class="kbar"><div class="kb" title="${esc(navn)} ${r.a}"><i style="width:${(r.k / maks * 100).toFixed(1)}%"></i><b style="left:${(r.l / maks * 100).toFixed(1)}%"></b></div></td></tr>`).join('')}</tbody></table></div>
    <p class="sub">Kroner per innbygger, løpende kroner, ikke justert for prisvekst; derfor er sammenligningen med landet hvert år det sikreste. Stolpen er utgiftene, og streken er landet. Utgiftene gjelder samme tjenesteområder som over.${harFrie ? ' Frie inntekter er skatt og rammetilskudd. Utgiftene dekkes også av andre inntekter, som øremerkede tilskudd, så de to tallene er ikke like.' : ''}${H.grenseendring[kode] ? ` ${esc(H.grenseendring[kode])}` : ''} Kilder: <a href="${esc(H.kilde.url)}" rel="noopener">${esc(H.kilde.tittel)}</a>${H.frie ? `, <a href="${esc(H.frie.kilde.url)}" rel="noopener">${esc(H.frie.kilde.tittel)}</a>` : ''}.</p>`;
}

/** «Hva betyr dette for deg?» for kommunen: kommuneskatten av lønna (src/dinskatt.ts) fordelt som kommunens netto driftsutgifter. */
function dinKommuneskatt(k: { navn: string; v: (number | null)[] }, kode = '') {
  let raa = ''; try { raa = localStorage.getItem('skatteflyt:lonn') ?? ''; } catch { /* privat modus */ }
  const lonn = Number(raa.replace(/[^\d]/g, '')) || 0;
  const K = G.kostra!;
  const inp = `<label class="kdin"><span>Din lønn før skatt</span><input id="klonn" inputmode="numeric" autocomplete="off" placeholder="f.eks. 600 000" value="${esc(raa)}"></label>`;
  if (!lonn) return `<div class="kdinbox"><h3>Hva betyr dette for deg?</h3><p class="sub">Skriv inn lønna di, så ser du hvordan skatten du betaler til kommunen fordeles på tjenestene i ${esc(k.navn)}.</p>${inp}</div>`;
  const sk = beregnSkatt(lonn);
  const deler = K.omrader.map((o, i) => ({ navn: o.navn, v: Math.max(0, k.v[i] ?? 0) })).filter((d) => d.v > 0);
  const tot = deler.reduce((t, d) => t + d.v, 0);
  if (!tot) return '';
  const rader = deler.sort((a, b) => b.v - a.v).map((d) => `<tr><td>${esc(d.navn)}</td><td class="num"><b>${kr((d.v / tot) * sk.kommune)}</b></td><td class="num">${pct(d.v / tot)}</td></tr>`).join('');
  return `<div class="kdinbox"><h3>Hva betyr dette for deg?</h3>${inp}
    <p>Med ${kr(lonn)} i lønn betaler du om lag <b>${kr(sk.kommune)}</b> i skatt til kommunen (${(SATSER.alminnelig.kommune * 100).toLocaleString('nb-NO')} % av alminnelig inntekt). Fordelt slik ${esc(k.navn)} bruker pengene sine, går det til:</p>
    <div class="scroll"><table class="ktab tight"><thead><tr><th>Tjeneste</th><th class="num">Din del</th><th class="num">Andel</th></tr></thead><tbody>${rader}</tbody></table></div>${fylkeDel(kode, sk.fylke)}
    <p class="sub">Slik er det regnet: din kommuneskatt × tjenestens andel av kommunens netto driftsutgifter i ${K.aar}. Kommunen har også rammetilskudd fra staten og andre inntekter, så dette viser hvordan pengene brukes, ikke hvilke kroner som går hvor. ${kr(sk.fylke)} går i tillegg til fylket, og ${kr(sk.staten)} til staten (se <a href="#/">pengestrømmen</a>). Utregningen av skatten står under «Hva betyr dette for deg?» på forsiden.</p></div>`;
}

/** Fylkesskatten fordelt slik fylkeskommunen bruker pengene (de tre største tjenestene). */
function fylkeDel(kode: string, skatt: number) {
  const F = G.fylker, f = F?.fylker[`fylke-${kode.slice(0, 2)}00`]; if (!F || !f || !skatt) return '';
  const D = F.omrader.filter((o) => !/^\d+$/.test(o.kode)).map((o) => ({ navn: o.navn, v: Math.max(0, f.belop[o.kode] ?? 0) })).filter((d) => d.v > 0);
  const tot = D.reduce((t, d) => t + d.v, 0); if (!tot) return '';
  const kort = (n: string) => n.replace(/ samlet.*$/, '').replace(/^./, (c) => c.toLowerCase());
  const topp = D.sort((a, b) => b.v - a.v).slice(0, 3).map((d) => `${kr((d.v / tot) * skatt)} til ${kort(d.navn)}`);
  return `<p>Til fylket betaler du om lag <b>${kr(skatt)}</b>. Fordelt slik ${esc(f.navn)} bruker pengene, går om lag ${esc(topp.slice(0, -1).join(', '))} og ${esc(topp[topp.length - 1])}. <a href="#n-${esc(`fylke-${kode.slice(0, 2)}00`)}">Se fylkeskommunen</a></p>`;
}

function kommunePanel(n: RNode) {
  const k = n.kommune; if (!k || !G.kostra) return '';
  const y = G.kostra.aar;
  const per = (v: number | null) => (v && k.innbyggere ? ` (${nok(v / k.innbyggere)} per innbygger)` : '');
  return `<h3>Faktiske tall for ${y}</h3><ul class="lst">
    <li><span style="flex:1;color:inherit">Rammetilskudd fra staten</span><span>${fmtKr(k.ramme)}</span></li>
    ${k.skatt ? `<li><span style="flex:1;color:inherit">Skatt på inntekt og formue</span><span>${fmtKr(k.skatt)}</span></li>` : ''}
    ${k.innbyggere ? `<li><span style="flex:1;color:inherit">Innbyggere</span><span>${k.innbyggere.toLocaleString('nb-NO')}</span></li>` : ''}</ul>
    ${(() => { const L = G.landbruk, l = L?.kommuner[k.kode]; if (!L || !l) return ''; const fy = `landbruk-${k.kode.slice(0, 2)}`;
      return `<p class="sub">I tillegg fikk ${l.antall.toLocaleString('nb-NO')} jordbruksforetak i kommunen ${fmtKr(l.sum)} i produksjons- og avløsertilskudd fra staten (søknadsår ${L.aar}, <a href="${esc(G.kilder[L.kilde]?.url ?? '')}" rel="noopener">Landbruksdirektoratet</a>).${byId.has(fy) ? ` <a href="#n-${fy}">Se foretakene i fylket</a>.` : ''}</p>`; })()}
    <p class="sub">Rammetilskudd${per(k.ramme)}. Beløpet øverst er rammetilskuddet og momskompensasjonen i ${G.meta.aar}-budsjettet, fordelt etter mottakerens andel i ${y}, så det er et anslag. Se «Pengene kommer fra» under. Tallene i denne lista er fra kommuneregnskapet.${(() => { const f = byId.get(`fylke-${k.kode.slice(0, 2)}00`); return f && n.id.startsWith('kommune-') ? ` <a href="#n-${esc(f.id)}">Sammenlign med de andre kommunene i ${esc(f.navn.replace(/ fylkeskommune$/i, ''))}</a>.` : ''; })()}</p>
    ${n.type === 'mottaker' && n.id.startsWith('kommune-') ? kommuneHtml(k.kode, true) : ''}${k.kode === '0301' ? fylkeAndre('03', 'Oslo') : ''}`; // Oslo er både kommune og fylke
}

/** Kommunene i fylket: rammetilskudd og skatt per innbygger fra kommuneregnskapet, mot landet. For representanter fra fylket. */
function fylkeKommuner(fnr: string, fylke: string) {
  const alle = [...byId.values()].filter((x) => x.orgType === 'kommune' && x.kommune?.innbyggere && x.kommune.ramme);
  const K = alle.filter((x) => x.kommune!.kode.slice(0, 2) === fnr);
  if (K.length < 2 || !G.kostra) return '';
  const sum = (L: typeof alle, f: (k: NonNullable<RNode['kommune']>) => number | null) => L.reduce((t, x) => t + (f(x.kommune!) ?? 0), 0);
  const inn = sum(K, (k) => k.innbyggere), innL = sum(alle, (k) => k.innbyggere);
  const r = sum(K, (k) => k.ramme) / inn, rL = sum(alle, (k) => k.ramme) / innL, sk = sum(K, (k) => k.skatt) / inn, skL = sum(alle, (k) => k.skatt) / innL;
  const mot = (a: number, b: number) => { const d = a / b - 1; return Math.abs(d) < 0.005 ? 'omtrent som landet' : `${pct(Math.abs(d))} ${d > 0 ? 'over' : 'under'} landet`; };
  const rader = K.map((x) => ({ x, r: x.kommune!.ramme! / x.kommune!.innbyggere!, s: (x.kommune!.skatt ?? 0) / x.kommune!.innbyggere! })).sort((a, b) => b.r - a.r);
  const tall = (v: number) => Math.round(v).toLocaleString('nb-NO');
  // Sosialhjelp (kommunens egne penger): kr per innbygger, med folketallet fra KOSTRA som i kommunepanelet
  const S = G.kostra.sosialhjelp, KK = G.kostra.kommuner;
  const shKr = (kode: string) => { const v = S?.kommuner[kode]?.sum1000, i = KK[kode]?.innbyggere; return v != null && i ? v * 1000 / i : null; };
  const shSum = (f: (k: string) => boolean) => Object.keys(KK).filter(f).reduce((a, k) => { const v = S?.kommuner[k]?.sum1000, i = KK[k].innbyggere; return v != null && i ? [a[0] + v * 1000, a[1] + i] : a; }, [0, 0]);
  const [shF, shFi] = shSum((k) => k.slice(0, 2) === fnr), [shL, shLi] = shSum(() => true);
  const shTxt = S && shFi && shLi ? ` Kommunene betalte selv ut ${fmtKr(shF).replace(/ (mrd|mill)$/, ' $1. kr')} i økonomisk sosialhjelp i ${S.aar}, ${nok(shF / shFi)} per innbygger (${mot(shF / shFi, shL / shLi)}).` : '';
  return `<h3>Kommunene i ${esc(fylke)} (${G.kostra.aar})</h3>
    <p>De ${K.length} kommunene har ${inn.toLocaleString('nb-NO')} innbyggere og fikk <b>${fmtKr(sum(K, (k) => k.ramme))}</b> i rammetilskudd fra staten, ${nok(r)} per innbygger (${mot(r, rL)}). Skatten de fikk inn var ${nok(sk)} per innbygger (${mot(sk, skL)}).${shTxt}</p>
    <details><summary>Alle kommunene, kroner per innbygger</summary><div class="scroll"><table class="ktab tight"><thead><tr><th>Kommune</th><th class="num">Ramme&shy;tilskudd</th><th class="num">Skatt</th>${shTxt ? '<th class="num">Sosial&shy;hjelp</th>' : ''}</tr></thead><tbody>${rader.map((y) => { const sh = shKr(y.x.kommune!.kode); return `<tr><td><a href="#n-${esc(y.x.id)}">${esc(y.x.navn)}</a></td><td class="num">${tall(y.r)}</td><td class="num">${tall(y.s)}</td>${shTxt ? `<td class="num">${sh != null ? tall(sh) : '–'}</td>` : ''}</tr>`; }).join('')}<tr class="ydtot"><td>Landet</td><td class="num">${tall(rL)}</td><td class="num">${tall(skL)}</td>${shTxt ? `<td class="num">${tall(shL / shLi)}</td>` : ''}</tr></tbody></table></div></details>
    <p class="sub">Kroner per innbygger fra kommuneregnskapet. Rammetilskuddet jevner ut forskjeller i skatteinntekter og i hva tjenestene koster, så kommuner med lite skatt, spredt bosetting eller mange eldre får mer. Høyt rammetilskudd er derfor ikke et tegn på høy pengebruk.${shTxt ? ` Sosialhjelpen betales av kommunen selv (<a href="${esc(S!.kilde.url)}" rel="noopener">${esc(S!.kilde.tittel)}</a>).` : ''}</p>${fylkeAndre(fnr, fylke)}`;
}

/** Andre statlige penger til folk og foretak i fylket: jordbrukstilskudd og andelen som får de store trygdeytelsene. */
function fylkeAndre(fnr: string, fylke: string) {
  const li: string[] = [];
  const p1 = (x: number) => `${x.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
  const L = G.landbruk?.fylker[`landbruk-${fnr}`] ?? G.landbruk?.fylker[fnr];
  if (L && G.landbruk) li.push(`<li><span style="flex:1;color:inherit;white-space:normal">${byId.has(`landbruk-${fnr}`) ? `<a href="#n-landbruk-${fnr}">Jordbrukstilskudd</a>` : 'Jordbrukstilskudd'} til ${L.antall.toLocaleString('nb-NO')} foretak (${G.landbruk.aar})</span><span>${fmtKr(L.sum)}</span></li>`);
  const deler = (n: string) => n.split(' - ').map((x) => x.trim().toLowerCase());
  for (const y of G.ytelseDimensjoner?.ytelser ?? []) {
    const d = y.dimensjoner.find((x) => x.id === 'fylke'), r = d?.rader.find((x) => deler(x.navn).some((p) => deler(fylke).includes(p)));
    if (!d || !r || r.prosent == null || d.total?.prosent == null) continue;
    const grp = /62/.test(d.merknad ?? '') || y.node === 'kap-2670' ? '62 år og eldre' : '18–67 år';
    li.push(`<li><span style="flex:1;color:inherit;white-space:normal"><a href="#n-${esc(y.node)}">${esc(y.navn)}</a>: ${r.antall.toLocaleString('nb-NO')} personer, ${p1(r.prosent)} av ${grp} (landet ${p1(d.total.prosent)})</span></li>`);
  }
  return li.length ? `<h3>Andre statlige penger til folk og foretak i ${esc(fylke)}</h3><ul class="lst">${li.join('')}</ul><p class="sub">Trygdeytelsene betales av staten over folketrygden. Andelene er ikke justert for alder; velg «Fylke (aldersjustert)» på ytelsen for det.</p>` : '';
}

function fylkePanel(id: string) {
  const F = G.fylker, f = F?.fylker[id]; if (!F || !f) return '';
  const alle = Object.values(F.fylker);
  const med = (k: string) => { const v = alle.map((x) => x.perInnbygger[k]).filter((x): x is number => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const sub = F.omrader.filter((o) => /^\d+$/.test(o.kode));
  const ordnet = F.omrader.filter((o) => !/^\d+$/.test(o.kode)).flatMap((o) => o.kode === 'FGF4' ? [o, ...sub] : [o]);
  const rows = ordnet.map((o) => {
    const v = f.perInnbygger[o.kode], m = med(o.kode); if (v == null || m == null || m <= 0) return '';
    const sub = /^\d+$/.test(o.kode);
    return `<tr><td>${sub ? '&nbsp;&nbsp;– ' : ''}${esc(o.navn)}</td><td class="num${v >= m * 1.5 ? ' hot' : ''}"><b>${nok(v)}</b></td><td class="num">${nok(m)}</td></tr>`;
  }).join('');
  const k = G.kilder[F.kilde];
  return `<h3>Hva fylkeskommunen bruker pengene på (${F.aar})</h3><p class="sub">Netto driftsutgifter per innbygger, mot typisk fylkeskommune (medianen). Oransje er minst 50 % over.</p>
    <table class="ktab tight"><thead><tr><th>Tjeneste</th><th class="num">Fylket</th><th class="num">Typisk</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="sub"><b>Kan ha en god grunn:</b> Spredt bosetting, lange avstander, ferjer og båtruter gir høyere kostnader per innbygger.</p>
    <p class="src">Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>.</p>`;
}
function setupKommune() {
  const K = G.kostra; if (!K) { $('kommune').hidden = true; return; }
  const list = Object.entries(K.kommuner).sort((a, b) => a[1].navn.localeCompare(b[1].navn, 'nb'));
  $('klist').innerHTML = list.map(([, k]) => `<option value="${esc(k.navn)}">`).join('');
  const q = $<HTMLInputElement>('kq');
  const draw = () => {
    const hit = list.find(([, k]) => k.navn.toLowerCase() === q.value.trim().toLowerCase())
      ?? list.find(([, k]) => k.navn.toLowerCase().startsWith(q.value.trim().toLowerCase()) && q.value.trim().length > 2);
    if (!hit) { $('kout').innerHTML = q.value.trim() ? '<p class="sub">Fant ingen kommune med det navnet.</p>' : ''; return; }
    const [kode, k] = hit;
    try { localStorage.setItem('skatteflyt:kommune', k.navn); } catch { /* ignorer */ }
    $('kout').innerHTML = kommuneHtml(kode) + (byId.has(`kommune-${kode}`) ? `<p><a href="#n-kommune-${kode}" data-go="kommune-${kode}">Se ${esc(k.navn)} i pengestrømmen</a></p>` : '');
  };
  q.addEventListener('input', draw);
  // Lønna her er den samme som på forsiden (samme lagring), og tabellen tegnes på nytt når den endres
  $('kout').addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id !== 'klonn') return;
    try { localStorage.setItem('skatteflyt:lonn', t.value); } catch { /* ignorer */ }
    const pos = t.selectionStart; draw(); const ny = $<HTMLInputElement>('klonn'); ny.focus(); if (pos != null) ny.setSelectionRange(pos, pos); });
  let start = 'Oslo - Oslove';
  try { start = localStorage.getItem('skatteflyt:kommune') ?? start; } catch { /* privat modus */ }
  q.value = start; draw();
  $('ksrc').innerHTML = `Kilde: <a href="${esc(K.kilde.url)}" rel="noopener">${esc(K.kilde.tittel)}</a>, publisert ${new Date(K.oppdatert).toLocaleDateString('nb-NO')}. Typisk kommune er medianen av alle kommunene, og mange av dem er små. Snitt i landet er alle kommunenes utgifter delt på alle innbyggere. Oslo er både kommune og fylke. Vann, avløp og renovasjon er utelatt fordi det betales med gebyrer.`;
}

// ---------- Lederlønn ----------
function setupLeaders() {
  // Én gruppe per virksomhet og rolle. Siste år vises som rader (flere hvis flere hadde rollen det året),
  // og eldre år står som historikk under, med navn og hva tallet består av, så de kan sammenlignes ærlig.
  const grupper = new Map<string, Leder[]>();
  for (const l of (G.lederlonn ?? []).filter((x) => x.total)) { const key = `${l.org}|${l.rolle}`; (grupper.get(key) ?? grupper.set(key, []).get(key)!).push(l); }
  const siste: Leder[] = [], eldre = new Map<Leder, Leder[]>();
  for (const g of grupper.values()) {
    const maks = Math.max(...g.map((l) => l.aar));
    const naa = g.filter((l) => l.aar === maks).sort((a, b) => b.total! - a.total!);
    siste.push(...naa);
    const tidl = g.filter((l) => l.aar < maks).sort((a, b) => b.aar - a.aar || b.total! - a.total!);
    if (tidl.length) eldre.set(naa[0], tidl);
  }
  // Endring vises bare når det er samme navngitte leder, hele år og samme slags tall begge år
  const endring = (l: Leder, e: Leder) => (l.navn && l.navn === e.navn && l.helaar !== false && e.helaar !== false && (l.totalType ?? 'oppgitt') === (e.totalType ?? 'oppgitt') ? ` (${l.total! >= e.total! ? '+' : '−'}${pct(Math.abs(l.total! / e.total! - 1))} til ${l.aar})` : '');
  const historikk = (l: Leder) => { const e = eldre.get(l); if (!e) return '';
    const ulik = (x: Leder) => (x.totalType ?? 'oppgitt') !== (l.totalType ?? 'oppgitt');
    const om = (x: Leder) => { const d = [x.navn && x.navn !== l.navn ? esc(x.navn) : '', x.helaar === false ? 'ikke helt år' : '', ulik(x) ? esc(x.totalType ?? 'oppgitt') : ''].filter(Boolean); return d.length ? ` (${d.join(', ')})` : ''; };
    return `<div class="sure llhist">Tidligere år for ${esc(l.rolle.toLowerCase())}: ${e.map((x) => `${x.aar}: <a href="${esc(x.kilde)}" rel="noopener">${fmtKr(x.total!)}</a>${om(x)}${endring(l, x)}`).join(' · ')}.${e.some(ulik) ? ' Tallet er ikke satt sammen på samme måte alle år, så sammenlign med forsiktighet.' : ''}</div>`; };
  const rows = siste.sort((a, b) => b.total! - a.total!);
  if (!rows.length) { $('lederlonn').hidden = true; return; }
  let all = false;
  const nodeFor = new Map<number, string>();
  for (const [id, ix] of Object.entries(G.ledere ?? {})) ix.forEach((i) => nodeFor.set(i, id));
  const draw = () => {
    const show = all ? rows : rows.slice(0, 12);
    $('lltab').innerHTML = `<thead><tr><th>Virksomhet</th><th>Leder</th><th class="num fm">Ansatte</th><th class="num">Samlet godtgjørelse</th></tr></thead><tbody>${show.map((l) => {
      const i = G.lederlonn.indexOf(l), nid = nodeFor.get(i);
      return `<tr><td>${nid ? `<a href="#n-${esc(nid)}">${esc(l.org)}</a>` : esc(l.org)}</td><td>${esc(l.rolle)}<div class="sure">${[l.navn, String(l.aar)].filter(Boolean).map(esc).join(', ')}${l.helaar === false ? ', ikke helt år' : ''}</div></td><td class="num fm">${l.ansatte ? l.ansatte.toLocaleString('nb-NO') : '–'}</td><td class="num"><a href="${esc(l.kilde)}" rel="noopener">${kr(l.total!)}</a>${l.totalType && l.totalType !== 'oppgitt' ? `<div class="sure">${esc(l.totalType)}</div>` : ''}</td></tr>${eldre.has(l) ? `<tr class="llh"><td colspan="4">${historikk(l)}</td></tr>` : ''}`;
    }).join('')}</tbody>`;
    const b = $('llmore'); b.hidden = rows.length <= 12; b.textContent = all ? 'Vis færre' : `Vis alle ${rows.length}`;
  };
  $('llmore').addEventListener('click', () => { all = !all; draw(); });
  draw();
  llPlot(rows);
  // Grafen trenger bredden sin, som er 0 mens siden er skjult
  naarSideVises((side) => { if (side === 'lederlonn') llPlot(rows); });
}

// Spredningsplott: toppledernes godtgjørelse mot antall ansatte (log-akse), farget per sektor
function llPlot(rows: Leder[]) {
  const SEK: [string, string, string][] = [['statlig_selskap', 'Statlige selskaper', '#257de0'], ['helseforetak', 'Helseforetak', '#f47230'], ['kommunalt_selskap', 'Kommunale selskaper', '#00b894']];
  const pts = rows.filter((l) => l.ansatte && l.total && (l.niva ?? 'toppleder') === 'toppleder');
  if (pts.length < 5) return;
  const cw = $('llplot').clientWidth || 760, W = Math.max(320, Math.min(820, cw)), H = W < 500 ? 300 : 340, m = { l: 56, r: 34, t: 12, b: 40 };
  const x0 = Math.log10(Math.min(...pts.map((p) => p.ansatte!))), x1 = Math.log10(Math.max(...pts.map((p) => p.ansatte!)));
  const lo = Math.floor(x0), hi = Math.ceil(x1);
  const yMax = Math.ceil(Math.max(...pts.map((p) => p.total!)) / 4e6) * 4e6;
  const X = (a: number) => m.l + (Math.log10(a) - lo) / (hi - lo) * (W - m.l - m.r);
  const Y = (v: number) => H - m.b - v / yMax * (H - m.t - m.b);
  const col = (s?: string) => SEK.find((k) => k[0] === s)?.[2] ?? '#7b8a9c';
  const xt: string[] = []; for (let e = lo; e <= hi; e++) { const v = 10 ** e; xt.push(`<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}" class="llgrid"/><text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle">${v.toLocaleString('nb-NO')}</text>`); }
  const yt: string[] = []; const step = 4e6; for (let v = 0; v <= yMax; v += step) yt.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" class="llgrid"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v / 1e6} mill</text>`);
  const top = new Set(pts.slice(0, 3));
  const dots = pts.slice().reverse().map((l) => {
    const c = col(l.sektor), cx = X(l.ansatte!), cy = Y(l.total!);
    const tip = `${l.org}${l.navn ? ', ' + l.navn : ''} (${l.aar}${l.helaar === false ? ', ikke helt år' : ''}): ${kr(l.total!)}, ${l.ansatte!.toLocaleString('nb-NO')} ansatte i den juridiske enheten`;
    return `<g class="lldot"><title>${esc(tip)}</title><circle cx="${cx}" cy="${cy}" r="10" fill="transparent"/><circle cx="${cx}" cy="${cy}" r="5" style="fill:${l.helaar === false ? 'var(--bg)' : c};stroke:${l.helaar === false ? c : 'var(--bg)'}" stroke-width="2"/>${top.has(l) ? `<text x="${cx + 8}" y="${cy + 4}" class="lllab">${esc(l.org)}</text>` : ''}</g>`;
  }).join('');
  $('llplot').innerHTML = `<div class="lllegend">${SEK.filter((k) => pts.some((p) => p.sektor === k[0])).map(([, t, c]) => `<span><b style="background:${c}"></b>${esc(t)}</span>`).join('')}<span><b style="background:var(--bg);border:2px solid var(--mut)"></b>Ikke helt år</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Toppledernes samlede godtgjørelse mot antall ansatte i den juridiske enheten" class="llsvg">${xt.join('')}${yt.join('')}${dots}
    <text x="${(W + m.l) / 2}" y="${H - 4}" text-anchor="middle" class="llax">Ansatte i den juridiske enheten (logaritmisk skala)</text></svg>
    <p class="sub">Hver prikk er én toppleder (${pts.length} med kjent antall ansatte). Antall ansatte er fra Enhetsregisteret og gjelder den juridiske enheten. For konsern er det bare morselskapet, så Hafslund, Lyse, Eidsiva og Vy har langt flere ansatte i konsernet enn det som vises. Hold over en prikk for navn og beløp; tabellen under har alle tallene med kilde. Størrelse forklarer bare en del av forskjellene. Ansvar, marked og eierstyring kan gi gode grunner til høyere eller lavere lønn.</p>`;
}

// ---------- Største leverandører på tvers av innkjøperne ----------
function setupInnkjop() {
  const valg: [string, string, typeof G.leverandorer][] = [['stat', 'Staten', G.leverandorer], ['kommunal', 'Kommuner og fylkeskommuner', G.leverandorerKommunal]];
  const finnes = valg.filter(([, , L]) => L?.topp.length);
  if (!finnes.length) { $('innkjop').hidden = true; return; }
  let cur = finnes[0][0], all = false;
  const draw = () => {
    const [, hvem, L0] = finnes.find((v) => v[0] === cur)!; const L = L0!;
    $('innchips').innerHTML = finnes.length > 1 ? finnes.map(([id, t]) => `<button aria-pressed="${id === cur}" data-inn="${id}">${esc(t)}</button>`).join('') : '';
    const topp10 = L.topp.slice(0, 10).reduce((s, l) => s + l.sum, 0);
    const fra = L.fra ? ` siden ${maaned(L.fra)}` : '';
    $('innsum').textContent = `${hvem}: ${L.antall.toLocaleString('nb-NO')} leverandører fikk ${fmtKr(L.sum)} i kontrakter fra ${L.innkjopere} innkjøpere${fra}. De ti største fikk ${pct(L.andelTopp10)} (${fmtKr(topp10)}).${cur === 'kommunal' ? ' Med er de tolv største kommunene og alle fylkeskommunene.' : ''}`;
    const show = all ? L.topp : L.topp.slice(0, 15);
    $('inntab').innerHTML = `<thead><tr><th>Leverandør</th><th class="fm">Innkjøpere</th><th class="num fm">Kontrakter</th><th class="num">Beløp</th></tr></thead><tbody>${show.map((l) => {
      const kj = l.kjopere.slice().sort((a, b) => b.sum - a.sum);
      const kjTxt = kj.slice(0, 3).map((k) => k.navn).join(', ') + (kj.length > 3 ? ` og ${kj.length - 3} til` : '');
      const merk = [l.ettTilbud ? `${l.ettTilbud} med ett tilbud` : '', l.utenKonk ? `${l.utenKonk} uten konkurranse` : ''].filter(Boolean).join(', ');
      return `<tr><td>${l.orgnr ? `<a href="#o-${l.orgnr}">${esc(titleCase(l.navn))}</a>` : esc(titleCase(l.navn))}${l.status ? `<div class="sure">Registrert som ${esc(l.status)} i Enhetsregisteret</div>` : ''}<div class="sure mob">${esc(kjTxt)}. ${l.antall} ${l.antall === 1 ? 'kontrakt' : 'kontrakter'}${merk ? ', ' + esc(merk) : ''}</div></td>
        <td class="fm"><span class="sure">${esc(kjTxt)}</span></td><td class="num fm">${l.antall}${merk ? `<div class="sure">${esc(merk)}</div>` : ''}</td><td class="num">${fmtKr(l.sum)}${l.delt ? `<div class="sure">+ ${fmtKr(l.delt)} delt</div>` : ''}</td></tr>`;
    }).join('')}</tbody>`;
    const b = $('innmore'); b.hidden = L.topp.length <= 15; b.textContent = all ? 'Vis færre' : `Vis alle ${L.topp.length}`;
    const k = G.kilder[L.kilde];
    $('innsrc').innerHTML = k ? `Kilde: <a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>. ${esc(k.beregning ?? '')}` : '';
  };
  $('innmore').addEventListener('click', () => { all = !all; draw(); });
  $('innchips').addEventListener('click', (e) => { const b = (e.target as Element).closest('[data-inn]') as HTMLElement | null; if (b) { cur = b.dataset.inn!; all = false; draw(); } });
  draw();
}

function setupDirectors() {
  const rows = (G.direktorer ?? []).slice().sort((a, b) => (b.lonn ?? 0) - (a.lonn ?? 0));
  if (!rows.length) { $('dirwrap').hidden = true; return; }
  let all = false;
  const draw = () => {
    const show = all ? rows : rows.slice(0, 10);
    $('dirtab').innerHTML = `<thead><tr><th>Virksomhet</th><th class="num">Direktører</th><th class="num">Lønn til sammen</th><th class="num fm">Snitt</th><th class="num fm">Andel av lønnskostnader</th></tr></thead><tbody>${show.map((d) => `<tr><td>${d.node ? `<a href="#n-${esc(d.node)}">${esc(d.virksomhet)}</a>` : esc(d.virksomhet)}${d.merknad ? `<div class="sure">${esc(d.merknad)}</div>` : ''}</td><td class="num">${Number.isInteger(d.antall) ? d.antall : `${d.antall.toLocaleString('nb-NO')} årsverk`}${d.ansatte ? `<div class="sure">av ${d.ansatte.toLocaleString('nb-NO')}</div>` : ''}</td><td class="num">${d.lonn ? `<a href="${esc(d.kilde)}" rel="noopener">${fmtKr(d.lonn)}</a>` : '–'}</td><td class="num fm">${d.snitt ? kr(d.snitt) : '–'}</td><td class="num fm">${d.andel != null ? pct(d.andel) : '–'}</td></tr>`).join('')}</tbody>`;
    const b = $('dirmore'); b.hidden = rows.length <= 10; b.textContent = all ? 'Vis færre' : `Vis alle ${rows.length}`;
  };
  $('dirmore').addEventListener('click', () => { all = !all; draw(); });
  draw();
}
function dirPanel(id: string) {
  const ds = (G.direktorer ?? []).filter((d) => d.node === id);
  if (!ds.length) return '';
  const sumL = ds.reduce((s, d) => s + (d.lonn ?? 0), 0), sumA = ds.reduce((s, d) => s + d.antall, 0);
  return `<h3>Ansatte med «direktør» i tittelen</h3><p class="sub">${ds.length > 1 ? `${ds.length} virksomheter, ` : ''}${Number.isInteger(sumA) ? `${sumA.toLocaleString('nb-NO')} personer` : `${sumA.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} årsverk`}, ${fmtKr(sumL)} i lønn til sammen. <a href="#lederlonn">Se tabellen</a> · <a href="${esc(ds[0].kilde)}" rel="noopener">Kilde</a></p>`;
}


// ---------- Skala og etterprøving ----------
/** «· 4 830 kr per innbygger» for utgifter. */
function scaleNote(n: RNode) {
  if (n.side !== 'ut' || n.type === 'statskasse') return n.type === 'statskasse' && !tidligereAar() ? ` · ${perCapTxt(G, G.meta.forbruk)} utenom oljefond og utlån` : '';
  // En kommune: per innbygger i kommunen, ikke i hele landet («367 kr per innbygger» for Bodø var misvisende)
  const k = n.kommune;
  if (k?.innbyggere) { const p = value(n) / k.innbyggere; return ` · ${kr(p >= 1000 ? Math.round(p / 10) * 10 : Math.round(p))} per innbygger i ${esc(label(n))}`; }
  return ` · ${perCapTxt(G, value(n))}`;
}
/** «Slik er tallet beregnet»: kilde, tabell, hentedato, beregning og rådata for beløpet i panelet. */
function provenance(n: RNode) {
  const ins = inF.get(n.id) ?? [], outs = outF.get(n.id) ?? [];
  const ks = [...new Set([n.kilde, ...ins.map((f) => f.kilde)].filter(Boolean) as string[])].map((k) => G.kilder[k]).filter(Boolean);
  const how = n.belop != null ? 'Beløpet står direkte i kilden.'
    : n.side === 'inn' ? `Beløpet er summen av ${outs.length > 1 ? `${outs.length} strømmer` : 'strømmen'} ut av ${esc(label(n))}.`
    : ins.length > 1 ? `Beløpet er summen av ${ins.length} strømmer inn hit (${ins.slice(0, 3).map((f) => `${esc(label(byId.get(f.fra)!))} ${fmtKr(f.belop)}`).join(', ')}${ins.length > 3 ? ' …' : ''}).`
    : outs.length > 1 ? `Beløpet er summen av de ${outs.length} postene eller mottakerne under, kontrollert mot totalen i kilden når dataene bygges.` : 'Beløpet står direkte i kilden.';
  const pop = population(G);
  const kl = ks.map((k) => `<li><a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>${k.tabell || k.side ? `, ${esc(k.tabell ?? k.side)}` : ''}${k.hentet ? `. Hentet ${esc(new Date(k.hentet).toLocaleDateString('nb-NO'))}` : ''}.${k.beregning ? ` ${esc(k.beregning)}` : ''}${k.data ? ` <a href="${esc(k.data)}" rel="noopener">Last ned rådata</a>` : ''}</li>`).join('');
  return `<details class="calc"><summary>Slik er tallet beregnet</summary>
    <p>${how}${n.beregnet ? ' Tallet er <b>beregnet</b> av Skatteflyt, ikke oppgitt direkte i kilden.' : ''}</p>
    ${n.side === 'ut' && n.type !== 'statskasse' ? `<p>Per innbygger: ${fmtKr(value(n))} ÷ ${(n.kommune?.innbyggere ?? pop.n).toLocaleString('nb-NO')} innbyggere${n.kommune?.innbyggere ? ` i ${esc(label(n))} (${G.kostra?.aar ?? ''})` : ''}. Andel: ${fmtKr(value(n))} ÷ ${fmtKr(G.meta.total)} (alle statens utgifter i ${G.meta.aar}).</p>` : ''}
    ${kl ? `<ul class="klist">${kl}</ul>` : ''}<p><a href="#metode">Om metoden</a> · <a href="data/graph.json" download>Last ned alle dataene (JSON)</a></p></details>`;
}


// ---------- Innledningen på forsiden ----------
function setupLead() { $('lead').innerHTML = leadHtml(G); }

// ---------- Prosjekter ----------
function setupProjects() {
  const gr = projectGrowth(G);
  const all = Object.entries<any>(G.prosjekter ?? {});
  if (!all.length) { $('prosjekter').hidden = true; return; }
  const one = (id: string) => (G.prosjekter[id].prosjekt.kontrakter ?? []).filter((k: any) => k.antall_tilbud === 1).length;
  const nsig = (id: string) => (sigBy.get(id) ?? []).filter((s) => s.type !== 'konkurranse' && s.styrke !== 'ukjent').length;
  const nf = (x: number) => x.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
  $('ptab').innerHTML = `<thead><tr><th>Prosjekt</th><th class="num">Endring i kroner</th><th class="num">Prisjustert (KPI)</th><th class="num">Første ramme</th><th class="num">Siste ramme</th><th class="num">Signaler</th></tr></thead><tbody>${gr.map((g) => `<tr>
    <td><button class="lnk" data-go="${esc(g.id)}">${esc(g.navn)}</button></td>
    <td class="num"><b>+${pct(g.last.belop_mrd / g.first.belop_mrd - 1)}</b><div class="sure">+${nf(g.last.belop_mrd - g.first.belop_mrd)} mrd</div></td>
    <td class="num">${g.firstReal ? `${((r) => Math.abs(r) < 0.005 ? 'ca. 0 %' : `${g.lastNominal ? 'under ' : 'ca. '}${r > 0 ? '+' : '−'}${pct(Math.abs(r))}`)(g.last.belop_mrd / g.firstReal - 1)}<div class="sure">første ramme = ${nf(g.firstReal)} mrd i ${g.realTo}-kr</div>` : '–'}</td>
    <td class="num">${nf(g.first.belop_mrd)} mrd<div class="sure">${esc(String(g.first.dato).replace(/\s*\(.*\)/, ''))}, ${esc(g.first.prisniva)}</div></td>
    <td class="num">${nf(g.last.belop_mrd)} mrd<div class="sure">${esc(String(g.last.dato).replace(/\s*\(.*\)/, ''))}, ${esc(g.last.prisniva)}</div></td>
    <td class="num">${nsig(g.id) || '–'}${one(g.id) ? `<div class="sure warn">${one(g.id)} med ett tilbud</div>` : ''}</td></tr>`).join('')}</tbody>`;
  $('ptsrc').innerHTML = `Prisjustering: første ramme × KPI for prisnivået til siste ramme ÷ KPI for første rammes prisnivå. Når siste ramme er i løpende kroner (med forventet prisvekst til prosjektet er ferdig), regnes det om til ${G.meta.aar - 1}-kroner, og den reelle økningen er da trolig mindre enn tallet. KPI fra <a href="${esc(KPI_KILDE.url)}" rel="noopener">${esc(KPI_KILDE.tittel)}</a>. Byggekostnadene har i noen år steget mer enn KPI.`;
  const rest = all.filter(([id]) => !gr.some((g) => g.id === id)).sort((a, b) => a[1].prosjekt.navn.localeCompare(b[1].prosjekt.navn, 'nb'));
  $('prest').innerHTML = rest.length ? `<h3 class="sec3">Flere prosjekter</h3><p class="intro small">Her har vi foreløpig ikke kostnadsrammen fra to tidspunkter, men du kan se kontrakter, leverandører og signaler.</p><div class="pchips">${rest.map(([id, d]) => `<button data-go="${esc(id)}">${esc(d.prosjekt.navn)}${one(id) ? ` <span class="warn">· ${one(id)} med ett tilbud</span>` : ''}</button>`).join('')}</div>` : '';
}

// ---------- Oppstart ----------
async function main() {
  $('panel').innerHTML = '<p class="sub">Laster budsjettdata …</p>';
  // Kjernen (strømmen) hentes først, og detaljene (støtte, innkjøp, KOSTRA m.m.) etterpå, så de ikke deler båndbredden
  // på et tregt mobilnett. Strømmen vises så snart kjernen er klar.
  // Forsiden tegnes først fra topp.json (noen få kB, ferdig regnet ut av scripts/build-graph.ts), så strømmen vises
  // før hele graph.json er lastet på et tregt mobilnett. Klikk venter til alt er klart.
  const h0 = rute(), forside = (!h0 || h0 === '/' || h0 === '/budsjett') && !new URLSearchParams(location.search).get('ar');
  const toppP = forside ? fetch(new URL('data/topp.json', document.baseURI)).then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
  const graf = fetch(new URL('data/graph.json', document.baseURI));
  let klar!: () => void; const erKlar = new Promise<void>((ok) => { klar = ok; });
  flow = new Flow($('flow') as unknown as SVGSVGElement, $('particles') as HTMLCanvasElement, $('stage'), (id) => { void erKlar.then(() => go(id)); });
  const topp = toppP && await toppP;
  if (topp && !byId.size) {
    let skatt = 0; try { skatt = Number((localStorage.getItem('skatteflyt:skatt') ?? '').replace(/[^\d]/g, '')) || 0; } catch { /* privat modus */ }
    const vn = (v: any): VNode => ({ ...v, icon: IKON_ID[v.id], din: skatt && v.forbruk ? kr((v.value / topp.forbruk) * skatt) : undefined });
    flow.render({ center: vn(topp.center), left: topp.left.map((l: any) => ({ ...l, node: vn(l.node) })), right: topp.right.map((l: any) => ({ ...l, node: vn(l.node) })) }, false);
  }
  const r = await graf;
  if (!r.ok) throw new Error('Fikk ikke lastet data');
  index(await r.json());
  const det = fetch(new URL('data/detaljer.json', document.baseURI)).then((r) => { if (!r.ok) throw new Error('Fikk ikke lastet detaljene'); return r.json(); });
  setupAar();
  $('panel').addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement; if (t.id !== 'endsl') return;
    const n = byId.get((t.closest('.endr') as HTMLElement).dataset.node!); if (!n) return;
    const p = Number(t.value);
    $('endpct').textContent = `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`;
    $('endut').innerHTML = endringTekst(n, p);
  });
  document.addEventListener('click', (e) => {
    // «Skriv inn lønna eller skatten din» i panelet: til boksen under strømmen
    if ((e.target as Element).closest('[data-tilflyt]')) { $('flyt').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    if ((e.target as Element).closest('[data-tilskatt]')) { $('dinskatt').scrollIntoView({ block: 'center' }); $('lonn').focus({ preventScroll: true }); return; }
    const b = (e.target as Element).closest('[data-go]') as HTMLElement | null;
    if (b && !b.closest('#hits')) go(b.dataset.go!);
  });
  const ti = $<HTMLInputElement>('tax');
  try { const s = localStorage.getItem('skatteflyt:skatt'); if (s) ti.value = s; } catch { /* privat modus */ }
  const readTax = () => {
    tax = Math.max(0, Number(ti.value.replace(/[^\d]/g, '')) || 0);
    const h = $('dinhint'); h.hidden = !tax;
    if (tax) h.innerHTML = `Tallene i <b>fet skrift</b> er din del av ${kr(tax)} i skatt: hvor mye av skatten din som går dit, fordelt som statens forbruk. Oljefondet og utlån er ikke med.`;
  };
  readTax();
  ti.addEventListener('input', () => {
    readTax();
    try { localStorage.setItem('skatteflyt:skatt', ti.value); } catch { /* ignorer */ }
    const n = byId.get(current); if (n && n.type !== 'prosjekt') { panelNode(n); flow.render(view(n.id), false); }
  });
  // «Hva betyr dette for deg?»: lønn → skatt til staten (src/dinskatt.ts), som fyller inn skattefeltet (#tax)
  const lonnInp = $<HTMLInputElement>('lonn');
  const visLonn = (oppdater: boolean) => {
    const l = Number(lonnInp.value.replace(/[^\d]/g, '')) || 0;
    if (!l) { $('dsut').innerHTML = ''; return; }
    const sk = beregnSkatt(l);
    $('dsut').innerHTML = dinSkattHtml(sk);
    if (oppdater) { ti.value = Math.round(sk.staten).toLocaleString('nb-NO'); ti.dispatchEvent(new Event('input')); }
  };
  try { const l = localStorage.getItem('skatteflyt:lonn'); if (l) { lonnInp.value = l; visLonn(false); } } catch { /* privat modus */ }
  // Tusenskille mens man skriver («550 000»), så tallet er lett å lese på mobil. Bare når markøren står til slutt, så retting midt i tallet ikke hopper.
  const fmtLonn = () => { const d = lonnInp.value.replace(/[^\d]/g, ''); if (lonnInp.selectionStart !== lonnInp.value.length) return; const f = d ? Number(d).toLocaleString('nb-NO') : ''; if (f !== lonnInp.value) lonnInp.value = f; };
  lonnInp.addEventListener('input', () => { fmtLonn(); visLonn(true); try { localStorage.setItem('skatteflyt:lonn', lonnInp.value); } catch { /* ignorer */ } });
  let oversikt = false;
  // Mottakertabellen henter hele mottakerregisteret, så den lastes først når siden den ligger på vises
  const visOversikt = (side: string) => { if (side !== 'data' || oversikt) return; oversikt = true;
    mott.setupOversikt($('mottoversikt')).catch((e) => { $('mottoversikt').innerHTML = `<p class="sub">Fikk ikke lastet mottakerne: ${esc(e.message)}</p>`; }); };
  naarSideVises(visOversikt);
  setupUrl(resolver);
  setupSider();
  const sam = setupSammenlign({ G, byId, outF, inF, baseValue, byPostgroup, PG, perCapTxt: (v) => perCapTxt(G, v), sti: (id) => resolver.nodeSti(id), fraSti: (seg) => resolver.nodeFra(seg),
    typeTxt: (n) => (n.type === 'kapittel' && n.kap ? `Kapittel ${n.kap}` : n.type === 'post' ? `Post ${n.post} i kapittel ${n.kap}` : n.type === 'mottaker' && n.orgType ? n.orgType[0].toUpperCase() + n.orgType.slice(1) : TYPE[n.type]) });
  if (document.body.dataset.side === 'data') visOversikt('data');
  // Detaljene legges inn først når resten av siden er satt opp (se under)
  let oppsettFerdig!: () => void; const oppsett = new Promise<void>((ok) => { oppsettFerdig = ok; });
  const detaljer = Promise.all([det, oppsett]).then(([d]) => {
    Object.assign(G, d);
    buildOrgs();
    setupKommune();
    setupSpent();
    setupConsultants();
    setupStotte();
    setupInnkjop();
    setupYtelseDim();
    setupAvvik({ G, byId, label }); // konsulentlisten trenger detaljene
    sam?.tegn(); // kommunetallene (KOSTRA) kommer med detaljene
  });
  addEventListener('hashchange', () => { if (rute().startsWith('o-')) detaljer.then(route); else route(); });
  // En lenke til pengestrømmen tegnes før resten av siden (forklaringer, tabeller, kilder) bygges, så den vises raskere.
  // Andre sider kan peke til innhold som bygges under, så de vises først etterpå.
  const tidlig = ['budsjett', 'bistand'].includes(document.body.dataset.side ?? '') && !rute().startsWith('o-');
  if (tidlig) { route(); klar(); await new Promise((ok) => setTimeout(ok)); }
  setupLead();
  setupInnsikt();
  setupSearch();
  setupProjects();
  setupShare();
  setupSignals();
  hundred();
  setupLeaders();
  setupDirectors();
  setupChanges();
  setupForslag($('fsl'));
  setupDekning();
  if (G.kontroll) $("kontroll").textContent = `Ved siste oppdatering (${new Date(G.kontroll.bygget).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" })}) stemte alle ${G.kontroll.antall.toLocaleString("nb-NO")} kontrollsummene til kronen. Blant annet sender hvert ledd i pengestrømmen videre nøyaktig det det får inn.`;
  const used = new Set<string>([...G.flyt.map((f) => f.kilde), ...Object.values(G.noder).map((n) => n.kilde ?? ''), ...Object.keys(G.kilder).filter((k) => /^(regnskap|raadata|saldert20|kostra|stotte|helse|forskning|kultur|ytelser|kjoper-|leverandorer|landbruk|uh|moms|fylker)/.test(k))]);
  const srcs = [...Object.entries(G.kilder).filter(([k]) => used.has(k)).map(([, k]) => k), ...new Map(G.signaler.flatMap((s) => s.kilder).map((k) => [k.url, k])).values()];
  const ted = srcs.filter((k) => /ted\.europa\.eu/.test(k.url)), other = srcs.filter((k) => !ted.includes(k));
  const li = (k: { url: string; tittel: string }) => `<li><a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a></li>`;
  $('sources').innerHTML = other.map(li).join('') + (ted.length ? `<li><details><summary>${ted.length} kunngjøringer fra TED (EUs database for offentlige anskaffelser)</summary><ul>${ted.map(li).join('')}</ul></details></li>` : '');
  $('meta').textContent = `${G.meta.budsjett}. Data bygget ${new Date(G.meta.generert).toLocaleDateString('nb-NO')}. ${Object.keys(G.noder).length} noder og ${G.signaler.length} signaler.`;
  // Fast versjon å vise til: commit-en dataene ble bygget fra, med lenke til nøyaktig den koden og de dataene
  if (G.meta.commit) { const v = $('versjon'); v.hidden = false;
    v.innerHTML = `<b>Vis til en fast versjon:</b> tallene du ser, er bygget ${new Date(G.meta.generert).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })} fra versjon <a href="https://github.com/mjansrud/tax-tracker/tree/${esc(G.meta.commit)}" rel="noopener"><code>${esc(G.meta.commit.slice(0, 7))}</code></a> av koden og dataene. Oppgi den når du siterer, så kan andre bygge nøyaktig de samme tallene.`;
    $('meta').textContent += ` Versjon ${G.meta.commit.slice(0, 7)}.`; }
  // Utskrift: adressen og versjonen står nederst, så papiret kan spores tilbake til nøyaktig de samme tallene
  addEventListener('beforeprint', () => { const e = $('printinfo'); e.hidden = false;
    e.textContent = `Skrevet ut ${new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })} fra ${location.href}. ${G.meta.budsjett}.${G.meta.commit ? ` Versjon ${G.meta.commit.slice(0, 7)}.` : ''}`; });
  // Lenker til en seksjon (tabeller#kommune): tabellene over den fylles først når detaljene kommer, så seksjonen flytter seg
  // nedover. Rull til den igjen da, med mindre leseren har begynt å rulle selv.
  let rullet = false; const merk = () => { rullet = true; };
  for (const t of ['wheel', 'touchmove', 'keydown', 'mousedown']) addEventListener(t, merk, { once: true, passive: true });
  oppsettFerdig();
  if (!tidlig) { if (rute().startsWith('o-')) await detaljer; route(); klar(); }
  await detaljer;
  { const h = location.hash.slice(1), el = h && !h.startsWith('/') && !/^[npo]-/.test(h) ? document.getElementById(h) : null;
    if (el && !rullet && Math.abs(el.getBoundingClientRect().top) > 100) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); }
  // Panelet kan ha detaljer (støtte, innkjøp, kommunetall) som kom etter første visning
  const n = byId.get(current); if (n && n.type !== 'prosjekt') { panelNode(n); flow.render(view(n.id)); dimChips(n); const kv = kxValg(n); if (kv.length) settNodeTittel(`${visNavn(n)}: ${kxTekst(kv)} – Skatteflyt`); }
}
main().catch((e) => { $('panel').innerHTML = `<p>Noe gikk galt: ${esc(e.message)}. Prøv å laste siden på nytt.</p>`; });

// Bygger mottakerregisteret: én profil per organisasjonsnummer med alle pengestrømmer fra det offentlige,
// regnskap fra Regnskapsregisteret, offentlig oppgitt lederlønn og nøkkeltall sammenlignet med like aktører.
// Skriver public/data/mottakere.json (lastes først når en mottaker åpnes eller nøkkeltallsoversikten vises).
//
// Kjøres etter build-graph.ts. Leser data/seed/brreg/ (hentet med fetch-brreg-mottakere.ts).
// Stopper med feil hvis kontrollene ikke stemmer (se kontroller nederst).
import { writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson, slug } from './lib.ts';
import { samleStrommer, lesGraf, gyldig, type Strom } from './mottakere-strommer.ts';

const G = lesGraf();
const has = (p: string) => existsSync(join(ROOT, p));
const enheter: Record<string, any> = has('data/seed/brreg/enheter.json') ? readJson('data/seed/brreg/enheter.json') : {};
const regnskap: Record<string, any[] | null> = has('data/seed/brreg/regnskap.json') ? readJson('data/seed/brreg/regnskap.json') : {};
// Aktivitetsregnskap for ideelle organisasjoner, lest fra årsregnskapet (innhenter/ideelt_regnskap.py)
const IDEELL = new Map<string, any>(has('data/seed/ideelt-regnskap.json') ? readJson<any>('data/seed/ideelt-regnskap.json').regnskap.map((r: any) => [r.orgnr, r]) : []);
const hentet = has('data/seed/brreg/hentet.json') ? readJson<any>('data/seed/brreg/hentet.json').hentet : null;
const LL = readJson<any>('data/lederlonn/lederlonn.json');

// Regnskapsregisteret har enkelte år oppgitt i feil enhet (1 000 ganger for høyt). Et år der inntektene er mer enn
// rundt 1 000 ganger medianen av de andre årene (500–2 000), forkastes og merkes, slik at vekst og summer over år ikke blir feil.
const forkastet: string[] = [];
function enhetsfeil(rr: any[] | null): any[] | null {
  if (!rr) return rr;
  return rr.filter((x) => {
    const andre = rr.filter((y) => y !== x && y.type === x.type && y.inntekter > 0).map((y) => y.inntekter).sort((a, b) => a - b);
    if (!(x.inntekter > 0) || andre.length === 0) return true;
    const med = andre[Math.floor(andre.length / 2)];
    const f = x.inntekter / med, feil = f > 500 && f < 2000; // rundt 1 000, ikke vanlig vekst
    if (feil) forkastet.push(`${x.journalnr ?? '?'} (${x.aar})`);
    return !feil;
  });
}
const rå = samleStrommer(G);
for (const l of LL.registreringer ?? []) if (gyldig(l.orgnr) && !rå.has(l.orgnr)) rå.set(l.orgnr, { orgnr: l.orgnr, navn: l.organisasjon, strommer: [], prosjekter: [], kilder: new Set() });

// Kontraktsverdi per leverandør der felles anskaffelser er telt én gang (samlet på tvers av innkjøperne)
const kontraktSum = new Map<string, { stat: number; kommune: number; delt: number; fra: string }>();
for (const [p, felt] of [['data/kjopere/leverandorer.json', 'stat'], ['data/kommunale-kjopere/leverandorer.json', 'kommune']] as const) {
  if (!has(p)) continue;
  const d = readJson<any>(p);
  for (const l of d.leverandorer ?? []) {
    if (!gyldig(l.orgnr)) continue;
    const k = kontraktSum.get(l.orgnr) ?? { stat: 0, kommune: 0, delt: 0, fra: d.periode_fra ?? '2023-11' };
    k[felt] += l.sum_alene_nok ?? 0; k.delt += l.sum_delt_nok ?? 0;
    kontraktSum.set(l.orgnr, k);
  }
}

// Lederlønn: siste år per organisasjon, toppleder først
const ledere = new Map<string, any[]>();
for (const l of LL.registreringer ?? []) {
  if (!gyldig(l.orgnr) || l.belop_kr?.total_godtgjorelse == null) continue;
  const a = ledere.get(l.orgnr) ?? []; a.push(l); ledere.set(l.orgnr, a);
}
// Lønn til daglig leder lest fra noten i årsregnskapet (innhenter/lederlonn_regnskap.py), der lederlønnsdataene ikke har tall
const AR = has('data/lederlonn/aarsregnskap.json') ? readJson<any>('data/lederlonn/aarsregnskap.json') : null;
const fraRegnskap = new Map<string, any>((AR?.rader ?? []).filter((r: any) => gyldig(r.orgnr)).map((r: any) => [r.orgnr, r]));
const lederFor = (orgnr: string) => {
  const a = ledere.get(orgnr) ?? [];
  const r0 = fraRegnskap.get(orgnr);
  // Pensjon eller annen godtgjørelse større enn lønnen er trolig en sumlinje for hele virksomheten
  const ar = r0 && { ...r0, pensjon: r0.pensjon > r0.lonn ? null : r0.pensjon, annet: r0.annet > r0.lonn ? null : r0.annet };
  if (ar) ar.total = ar.lonn + (ar.pensjon ?? 0) + (ar.annet ?? 0);
  if (!a.length && ar) {
    const kr = (v: number) => v.toLocaleString('nb-NO').replace(/\s/g, ' ');
    const deler = [`lønn ${kr(ar.lonn)}`, ar.pensjon != null ? `pensjon ${kr(ar.pensjon)}` : '', ar.annet != null ? `annen godtgjørelse ${kr(ar.annet)}` : ''].filter(Boolean);
    return [{ rolle: ar.rolle, navn: '', aar: ar.aar, helaar: true, total: ar.total, fast: ar.lonn, topp: true, url: ar.url, kilde: 'aarsregnskap',
      kildeTekst: `noten om lønnskostnader i årsregnskapet for ${ar.aar}, side ${ar.side}`,
      merknad: `Lest ${ar.metode === 'ocr' ? 'med tekstgjenkjenning (OCR) ' : ''}fra linjen «${ar.linje}». Med i summen: ${deler.join(', ')} kr.` }];
  }
  const sist = Math.max(...a.map((l) => l.aar));
  return a.filter((l) => l.aar === sist).sort((x, y) => (x.rolle_niva === 'toppleder' ? -1 : 0) - (y.rolle_niva === 'toppleder' ? -1 : 0) || y.belop_kr.total_godtgjorelse - x.belop_kr.total_godtgjorelse)
    .map((l) => ({ rolle: l.rolle, navn: l.navn, aar: l.aar, helaar: l.helaar !== false, total: l.belop_kr.total_godtgjorelse, fast: l.belop_kr.fast_lonn ?? null, topp: l.rolle_niva === 'toppleder', url: l.kilde_url, kilde: l.kilde_id }));
};

// Statlige virksomheter i statsregnskapet (DFØ): drift, lønn og konsulenter
const dfo = new Map<string, any>((G.virksomheter ?? []).map((v: any) => [v.orgnr, v]));

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase())
  .replace(/\b(As|Asa|Sf|Hf|Rhf|Sa|Iks|Ks|Da|Ans|Nuf|Kf|Fkf|Ba|Bl)\b/g, (m) => m.toUpperCase()).replace(/\bOg\b/g, 'og').replace(/\bI\b/g, 'i').replace(/\bFor\b/g, 'for');

const PERIODE_AAR = (fra: string) => { const [y, m] = fra.split('-').map(Number); const n = new Date(G.meta.generert ?? Date.now()); return Math.max(1, ((n.getFullYear() - y) * 12 + (n.getMonth() + 1 - m)) / 12); };

type Ind = { v: number; peer?: { n: number; median: number; pct: number; gruppe: string } };
interface Profil {
  orgnr: string; navn: string; form: string | null; formNavn: string | null; nace: string | null; naceNavn: string | null;
  sektor: string | null; kommune: string | null; ansatte: number | null; stiftet: string | null; status: string | null;
  /** Strømmene, sortert etter beløp */ s: (Omit<Strom, 'kilde'> & { kilde: string })[];
  /** Summer per art: aar per år, kontrakt (felles anskaffelser telt én gang), skatt */
  sum: { aar: Record<string, number>; kontrakt: number; kontraktDelt: number; kontraktFra: string | null; skatt: number };
  prosjekter: Rå['prosjekter'];
  r: any[] | null; dfo: any | null; ledere: any[]; ind: Record<string, Ind>; merk: string[];
  /** Aktivitetsregnskap (ideelle organisasjoner): aar, url, side og feltene fra oppstillingen */
  ideell?: { aar: number; url: string; side: number; felt: Record<string, number> } | null;
}
type Rå = ReturnType<typeof samleStrommer> extends Map<string, infer R> ? R : never;

const profiler: Profil[] = [];
for (const [orgnr, o] of rå) {
  const e = enheter[orgnr] ?? {};
  const aar: Record<string, number> = {}; let skatt = 0;
  for (const s of o.strommer) {
    if (s.art === 'aar' && s.aar) aar[s.aar] = (aar[s.aar] ?? 0) + s.belop;
    if (s.art === 'skatt') skatt += s.belop;
  }
  const ks = kontraktSum.get(orgnr);
  const kontraktStrom = o.strommer.filter((s) => s.art === 'kontrakt');
  const kontrakt = ks ? ks.stat + ks.kommune : kontraktStrom.reduce((t, s) => t + s.belop, 0);
  const kontraktDelt = ks ? ks.delt : kontraktStrom.reduce((t, s) => t + (s.delt ?? 0), 0);
  const rr = enhetsfeil(regnskap[orgnr] ?? null);
  profiler.push({
    orgnr, navn: titleCase(e.navn ?? o.navn ?? orgnr), form: e.form ?? null, formNavn: e.formNavn ?? null, nace: e.nace ?? null, naceNavn: e.naceNavn ?? null,
    sektor: e.sektorNavn ?? null, kommune: e.kommune ? titleCase(e.kommune) : null, ansatte: e.ansatte ?? null, stiftet: e.stiftet ?? null,
    status: e.slettet ? 'slettet' : e.konkurs ? 'konkurs' : e.avvikling ? 'under avvikling' : e.ukjent ? 'ikke funnet i Enhetsregisteret' : null,
    s: o.strommer.sort((a, b) => b.belop - a.belop), sum: { aar, kontrakt, kontraktDelt, kontraktFra: ks?.fra ?? kontraktStrom[0]?.fraPeriode ?? null, skatt },
    prosjekter: o.prosjekter, r: rr, dfo: dfo.has(orgnr) ? { navn: dfo.get(orgnr).navn, node: dfo.get(orgnr).node, aar: dfo.get(orgnr).aar } : null,
    ledere: lederFor(orgnr), ind: {}, merk: [],
    ideell: IDEELL.has(orgnr) ? (({ aar, url, side, felt, poster }) => ({ aar, url, side, felt, ...(poster ? { poster } : {}) }))(IDEELL.get(orgnr)) : null,
  });
}

// ---------- Nøkkeltall ----------
// Regnskapet for selskapet (juridisk enhet) brukes, fordi antall ansatte i Enhetsregisteret gjelder den juridiske enheten.
const MIN_INNTEKT = 1e6;
const selskap = (p: Profil) => (p.r ?? []).filter((x) => x.type === 'selskap' && x.valuta === 'NOK' && x.inntekter != null && x.inntekter >= MIN_INNTEKT);
for (const p of profiler) {
  const r = selskap(p); const siste = r[0];
  const off = (aar: number) => {
    // Offentlige penger i regnskapsåret. Finnes ingen strøm for det året, brukes nærmeste år etter (budsjett), og det merkes.
    const år = Object.keys(p.sum.aar).map(Number).sort((a, b) => Math.abs(a - aar) - Math.abs(b - aar) || a - b)[0];
    return år ? { år, sum: p.sum.aar[år] } : null;
  };
  if (siste) {
    const I = siste.inntekter;
    if (siste.driftsresultat != null) p.ind.margin = { v: siste.driftsresultat / I };
    const tre = r.filter((x) => x.driftsresultat != null).slice(0, 3);
    if (tre.length >= 2) p.ind.margin3 = { v: tre.reduce((t, x) => t + x.driftsresultat, 0) / tre.reduce((t, x) => t + x.inntekter, 0) };
    const o = off(siste.aar);
    if (o && o.sum > 0) { p.ind.offAndel = { v: o.sum / I, sum: Math.round(o.sum), aar: o.år } as any; if (o.år !== siste.aar) p.merk.push(`offAndel:${o.år}`); }
    if (p.sum.kontrakt > 0 && p.sum.kontraktFra) p.ind.kontraktAndel = { v: p.sum.kontrakt / PERIODE_AAR(p.sum.kontraktFra) / I };
    if (siste.lonn != null && p.ansatte && p.ansatte >= 5) p.ind.lonnPerAnsatt = { v: siste.lonn / p.ansatte };
    if (siste.lonn != null && siste.lonn > 0) p.ind.lonnAndel = { v: siste.lonn / I };
    const eldst = r[r.length - 1];
    if (eldst && eldst.aar < siste.aar && eldst.inntekter > 0) p.ind.vekst = { v: (siste.inntekter / eldst.inntekter) ** (1 / (siste.aar - eldst.aar)) - 1 };
    if (siste.egenkapital != null && siste.eiendeler) p.ind.ekAndel = { v: siste.egenkapital / siste.eiendeler };
  }
  // Ideelle organisasjoner: andelen av forbrukte midler som går til administrasjon, til formålet og til å skaffe midler
  const id = p.ideell?.felt;
  if (id && id.sumForbrukt > 0) {
    p.ind.adminAndel = { v: id.administrasjon / id.sumForbrukt };
    p.ind.formaalAndel = { v: (id.formaal ?? id.kostFormaal ?? id.kostFormaalAktiviteter) / id.sumForbrukt };
    if (id.kostAnskaffelse != null) p.ind.anskaffelseAndel = { v: id.kostAnskaffelse / id.sumForbrukt };
    if (!siste && id.sumAnskaffet > 0) {
      const o = off(p.ideell!.aar);
      if (o && o.sum > 0) { p.ind.offAndel = { v: o.sum / id.sumAnskaffet, sum: Math.round(o.sum), aar: o.år } as any; if (o.år !== p.ideell!.aar) p.merk.push(`offAndel:${o.år}`); }
    }
  }
  // Bare toppledere som satt hele året: delårslønn med sluttvederlag gir ikke et sammenlignbart tall
  const top = p.ledere.find((l) => l.topp && l.helaar);
  if (top) {
    if (p.ind.lonnPerAnsatt) p.ind.lederMotSnitt = { v: top.total / p.ind.lonnPerAnsatt.v };
    if (siste) p.ind.lederPerMrd = { v: top.total / (siste.inntekter / 1e9) };
  }
}

// Sammenligning med like aktører: samme næring (to første sifre i næringskoden) blant mottakerne med regnskap.
// Færre enn 8 i næringen: sammenlignes med alle næringskoder med samme første siffer, og det står ved tallet.
const SAMMENLIGN = ['margin', 'margin3', 'lonnPerAnsatt', 'lonnAndel', 'offAndel', 'kontraktAndel', 'lederMotSnitt', 'vekst'];
const gruppe = (p: Profil, nivaa: 2 | 1) => (p.nace ? p.nace.slice(0, nivaa) : null);
const naceNavn = new Map<string, string>();
const SN: Record<string, string> = has('data/seed/brreg/naering.json') ? readJson('data/seed/brreg/naering.json') : {};
for (const p of profiler) if (p.nace) naceNavn.set(p.nace.slice(0, 2), SN[p.nace.slice(0, 2)] ?? p.naceNavn ?? '');
const kvantil = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
const peerStat: Record<string, Record<string, { n: number; p10: number; median: number; p90: number }>> = {};
for (const k of SAMMENLIGN) {
  const grupper = new Map<string, number[]>();
  for (const nivaa of [2, 1] as const) for (const p of profiler) { const g = gruppe(p, nivaa); if (g && p.ind[k]) (grupper.get(`${nivaa}:${g}`) ?? grupper.set(`${nivaa}:${g}`, []).get(`${nivaa}:${g}`)!).push(p.ind[k].v); }
  for (const p of profiler) {
    const ind = p.ind[k]; if (!ind) continue;
    for (const nivaa of [2, 1] as const) {
      const g = gruppe(p, nivaa); const vals = g ? grupper.get(`${nivaa}:${g}`) : undefined;
      if (!vals || vals.length < 8) continue;
      const under = vals.filter((v) => v < ind.v).length, lik = vals.filter((v) => v === ind.v).length;
      ind.peer = { n: vals.length, median: kvantil(vals, 0.5), pct: Math.round(((under + lik / 2) / vals.length) * 100), gruppe: `${nivaa}:${g}` };
      const ps = (peerStat[`${nivaa}:${g}`] ??= {});
      ps[k] ??= { n: vals.length, p10: kvantil(vals, 0.1), median: kvantil(vals, 0.5), p90: kvantil(vals, 0.9) };
      break;
    }
  }
}

// Ideelle organisasjoner sammenlignes med hverandre (alle med aktivitetsregnskap), ikke etter næringskode
for (const k of ['adminAndel', 'formaalAndel', 'anskaffelseAndel']) {
  const vals = profiler.filter((p) => p.ind[k]).map((p) => p.ind[k].v);
  if (vals.length < 8) continue;
  for (const p of profiler) { const ind = p.ind[k]; if (!ind) continue;
    const under = vals.filter((v) => v < ind.v).length, lik = vals.filter((v) => v === ind.v).length;
    ind.peer = { n: vals.length, median: kvantil(vals, 0.5), pct: Math.round(((under + lik / 2) / vals.length) * 100), gruppe: 'ideelle' }; }
}

// ---------- Avvik fra like aktører (grunnlag for oversikten over nøkkeltall) ----------
// Hver regel er en fast terskel. Et avvik er et spørsmål verdt å stille, ikke en konklusjon.
export const REGLER = [
  { id: 'margin-offentlig', tittel: 'Høy driftsmargin med mye offentlige penger',
    regel: 'Minst halvparten av driftsinntektene er offentlige penger (tilskudd, støtte og bevilgninger i regnskapsåret, eller tildelt kontraktsverdi per år), driftsmarginen er minst 15 % og blant de 10 % høyeste i næringen.',
    forbehold: 'Kontraktsverdier er tildelte rammer, ikke utbetalinger, og et selskap kan ha god grunn til høy margin (eiendeler, risiko, et godt år).' },
  { id: 'underskudd-offentlig', tittel: 'Underskudd over flere år med mye offentlige penger',
    regel: 'Minst halvparten av driftsinntektene er offentlige penger, og driftsresultatet er negativt i alle de siste årene (minst to år).',
    forbehold: 'Ideelle virksomheter og oppstartsselskaper kan ha planlagte underskudd. Underskudd kan også skyldes engangskostnader.' },
  { id: 'lonn-hoy', tittel: 'Lønnskostnad per ansatt høyt over like aktører',
    regel: 'Minst 30 % av inntektene er offentlige penger, lønnskostnad per ansatt er blant de 10 % høyeste i næringen og minst 50 % over medianen.',
    forbehold: 'Lønnskostnad inkluderer pensjon og arbeidsgiveravgift. Antall ansatte i Enhetsregisteret er et øyeblikksbilde og kan avvike fra årsverk. Innleide og deltid påvirker tallet.' },
  { id: 'leder-hoy', tittel: 'Lederlønn høyt over egne ansatte',
    regel: 'Topplederens samlede godtgjørelse er minst 6 ganger lønnskostnaden per ansatt i samme virksomhet.',
    forbehold: 'Lønnskostnad per ansatt inkluderer pensjon og arbeidsgiveravgift, lederlønnen inkluderer pensjon og andre ytelser. Forholdstallet er derfor bare omtrentlig.' },
  { id: 'status', tittel: 'Konkurs, avvikling eller slettet etter å ha fått offentlige penger',
    regel: 'Enhetsregisteret oppgir konkurs, avvikling eller slettet, og mottakeren har fått tilskudd, støtte eller kontrakter i datagrunnlaget.',
    forbehold: 'Et selskap kan avvikles etter planen, for eksempel etter et fusjon eller et avsluttet prosjekt.' },
  { id: 'konkurranse', tittel: 'Mange kontrakter med ett tilbud eller uten konkurranse',
    regel: 'Minst 3 kontrakter, og minst halvparten fikk bare ett tilbud eller ble tildelt uten konkurranse.',
    forbehold: 'I små markeder og ved spesialiserte leveranser kan det være bare én aktuell leverandør.' },
];
// Over 150 % av inntektene er ikke inntekt for mottakeren (pengene videreformidles, forvaltes eller gjelder andre år), så de brukes ikke i reglene.
const gyldigAndel = (i?: Ind) => (i && i.v <= 1.5 ? i.v : 0);
const offTung = (p: Profil, min: number) => Math.max(gyldigAndel(p.ind.offAndel), gyldigAndel(p.ind.kontraktAndel)) >= min;
for (const p of profiler) {
  const avvik: string[] = [];
  const m = p.ind.margin;
  if (m && m.v >= 0.15 && m.peer && m.peer.pct >= 90 && offTung(p, 0.5)) avvik.push('margin-offentlig');
  const r = selskap(p).filter((x) => x.driftsresultat != null).slice(0, 3);
  if (r.length >= 2 && r.every((x) => x.driftsresultat < 0) && offTung(p, 0.5)) avvik.push('underskudd-offentlig');
  const l = p.ind.lonnPerAnsatt;
  if (l && l.peer && l.peer.pct >= 90 && l.v >= 1.5 * l.peer.median && offTung(p, 0.3)) avvik.push('lonn-hoy');
  if (p.ind.lederMotSnitt && p.ind.lederMotSnitt.v >= 6) avvik.push('leder-hoy');
  if (p.status && p.status !== 'ikke funnet i Enhetsregisteret' && (p.s.length > 0)) avvik.push('status');
  const k = p.s.filter((s) => s.art === 'kontrakt'); const n = k.reduce((t, s) => t + (s.antall ?? 0), 0), svak = k.reduce((t, s) => t + (s.ettTilbud ?? 0) + (s.utenKonk ?? 0), 0);
  if (n >= 3 && svak / n >= 0.5) avvik.push('konkurranse');
  (p as any).avvik = avvik;
}

// ---------- Kontroller ----------
const feil: string[] = [];
for (const p of profiler) {
  for (const s of p.s) if (!G.kilder[s.kilde] && s.kilde !== 'bistand-norad') feil.push(`${p.orgnr}: ukjent kilde ${s.kilde}`);
  for (const [k, i] of Object.entries(p.ind)) if (!Number.isFinite(i.v)) feil.push(`${p.orgnr}: ${k} er ikke et tall`);
}
// Summen av bevilgningsstrømmene til mottakere med org.nr. kan ikke overstige det som flyter inn til dem i grafen
const inn = new Map<string, number>();
for (const f of G.flyt) inn.set(f.til, (inn.get(f.til) ?? 0) + f.belop);
const bev = profiler.reduce((t, p) => t + p.s.filter((s) => s.type === 'bevilgning').reduce((a, s) => a + s.belop, 0), 0);
const flytTotal = G.flyt.filter((f: any) => f.fra === 'statskassen' || G.noder[f.fra]?.type === 'statskasse').reduce((t: number, f: any) => t + f.belop, 0);
if (flytTotal && bev > flytTotal) feil.push(`Bevilgninger til mottakere (${bev}) er større enn hele budsjettet (${flytTotal})`);
// Hver innkjøpers strømmer summerer til innkjøperens «alene»-sum
for (const k of G.kjopere ?? []) {
  const sum = profiler.reduce((t, p) => t + p.s.filter((s) => s.art === 'kontrakt' && s.kilde === k.kilde).reduce((a, s) => a + s.belop, 0), 0);
  const topp = (k.topp ?? []).filter((l: any) => gyldig(l.orgnr)).reduce((t: number, l: any) => t + l.sum, 0);
  if (sum + 1 < topp) feil.push(`${k.id}: leverandørstrømmene (${sum}) er mindre enn topplisten (${topp})`);
}
if (feil.length) { console.error(feil.slice(0, 20).join('\n')); throw new Error(`mottakere.json: ${feil.length} kontroller feilet`); }

// ---------- Skriv ----------
profiler.sort((a, b) => b.s.reduce((t, s) => t + (s.art === 'skatt' ? 0 : s.belop), 0) - a.s.reduce((t, s) => t + (s.art === 'skatt' ? 0 : s.belop), 0));
const kilderBrukt = new Set(profiler.flatMap((p) => p.s.map((s) => s.kilde)));
const meta = {
    forkastedeRegnskap: forkastet,
    generert: new Date().toISOString().slice(0, 10), brreg: hentet, antall: profiler.length,
    medRegnskap: profiler.filter((p) => selskap(p).length).length, medLeder: profiler.filter((p) => p.ledere.length).length,
    kilder: {
      enhetsregisteret: { tittel: 'Brønnøysundregistrene: Enhetsregisteret', url: 'https://data.brreg.no/enhetsregisteret/oppslag/enheter', hentet },
      regnskapsregisteret: { tittel: 'Brønnøysundregistrene: Regnskapsregisteret (årsregnskap)', url: 'https://data.brreg.no/regnskapsregisteret/regnskap/', hentet },
      lederlonn: { tittel: 'Lederlønn i offentlig eide virksomheter (Skatteflyt, primærkilder per tall)', url: 'https://github.com/mjansrud/tax-tracker/blob/main/docs/lederlonn.md' },
      ...(AR ? { aarsregnskap: { tittel: AR.kilde.tittel, url: 'https://data.brreg.no/regnskapsregisteret/regnskap/', beregning: AR.metode } } : {}),
      ...Object.fromEntries([...kilderBrukt].filter((k) => G.kilder[k]).map((k) => [k, G.kilder[k]])),
      ...(kilderBrukt.has('bistand-norad') ? { 'bistand-norad': readJson<any>('public/data/bistand.json').kilder.norad } : {}),
    },
    naering: Object.fromEntries([...naceNavn].sort()),
    peer: peerStat,
    regler: REGLER,
    metode: {
      margin: 'Driftsresultat delt på sum driftsinntekter, siste regnskapsår (selskapsregnskapet).',
      margin3: 'Sum driftsresultat delt på sum driftsinntekter for de siste årene i Regnskapsregisteret (opptil tre).',
      offAndel: 'Tilskudd, støtte og bevilgninger i regnskapsåret (fra kildene i strømmene under) delt på sum driftsinntekter. Finnes ingen strøm for regnskapsåret, brukes nærmeste år, og det står ved tallet. Over 100 % betyr at pengene gjelder ulike år eller videreformidles.',
      kontraktAndel: 'Tildelt kontraktsverdi fra kunngjøringer (felles anskaffelser telt én gang) delt på antall år siden perioden startet, delt på driftsinntekter. Et grovt anslag: rammeavtaler oppgis ofte med maksverdi, og en kontrakt kan gå over flere år.',
      lonnPerAnsatt: 'Lønnskostnad (inkludert pensjon og arbeidsgiveravgift) delt på antall ansatte i Enhetsregisteret. Bare der minst 5 ansatte er registrert.',
      lonnAndel: 'Lønnskostnad delt på driftsinntekter.',
      lederMotSnitt: 'Topplederens samlede godtgjørelse (helt år) delt på lønnskostnad per ansatt.',
      lederPerMrd: 'Topplederens samlede godtgjørelse per milliard kroner i driftsinntekter.',
      vekst: 'Årlig vekst i driftsinntekter mellom eldste og siste regnskapsår i Regnskapsregisteret.',
      ekAndel: 'Egenkapital delt på sum eiendeler.',
      adminAndel: 'Administrasjonskostnader delt på sum forbrukte midler i aktivitetsregnskapet (ideelle organisasjoner, selskapsregnskapet).',
      formaalAndel: 'Kostnader til formålet delt på sum forbrukte midler i aktivitetsregnskapet.',
      anskaffelseAndel: 'Kostnader til anskaffelse av midler (innsamling, inntektsskapende aktiviteter) delt på sum forbrukte midler.',
      ideelle: 'Ideelle organisasjoner sammenlignes med de andre ideelle organisasjonene i datagrunnlaget som har aktivitetsregnskap, uansett næringskode.',
      peer: 'Sammenlignet med de andre mottakerne i datagrunnlaget i samme næring (de to første sifrene i næringskoden). Med færre enn 8 i næringen brukes alle næringskoder med samme første siffer. Prosentilen sier hvor stor andel av gruppen som har lavere verdi. Gruppen består bare av virksomheter som får offentlige penger, ikke hele næringen.',
    },
};
// Indeksen (rangering, søk og kobling fra noder) lastes når noen åpner en mottaker eller oversikten.
// Profilene ligger i 100 filer etter de to siste sifrene i org.nr., så en profil koster bare én liten fil.
const DIR = join(ROOT, 'public/data/mottakere');
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true });
const r3 = (x: number) => Number(x.toPrecision(4));
const nodeTilOrg: Record<string, string> = {};
for (const p of profiler) for (const s of p.s) if (s.type === 'bevilgning') { const f = G.flyt.find((x: any) => x.fra === s.node && x.belop === s.belop); if (f) nodeTilOrg[f.til] = p.orgnr; }
for (const v of G.virksomheter ?? []) if (v.node && profiler.some((p) => p.orgnr === v.orgnr)) nodeTilOrg[v.node] ??= v.orgnr;
// Noder i strømmen som har org.nr. selv (kulturmottakere, jordbruksforetak, organisasjoner med tilskudd), helseforetak og universiteter
{ const har = new Set(profiler.map((p) => p.orgnr));
  for (const n of Object.values<any>(G.noder)) { const o = n.orgnr ?? n.helse?.orgnr; if (n.type === 'mottaker' && gyldig(o) && har.has(o)) nodeTilOrg[n.id] ??= o; } }
// Lesbare adresser (/mottaker/<slug>): navnet uten selskapsform. Er navnet tatt av en større mottaker, legges org.nr. til.
const slugs = new Map<string, string>(), brukt = new Set<string>();
for (const p of profiler) {
  const s0 = slug(p.navn.replace(/\b(as|asa|sf|hf|rhf|sa|iks|ks|da|ans|nuf|kf|fkf)\b\.?$/i, '').trim()) || p.orgnr;
  const s1 = brukt.has(s0) ? `${s0}-${p.orgnr}` : s0; brukt.add(s1); slugs.set(p.orgnr, s1);
}
// Nye felt legges til bakerst, så eldre lesere av indeksen fortsatt virker.
// aarBeregnet: minst halvparten av aarSum er en beregnet andel (fordelt etter en nøkkel), ikke et oppgitt beløp.
// offSum/offAar: tilskudd og bevilgninger i året som offAndel bygger på (regnskapsåret eller nærmeste år).
const FELT = ['slug', 'orgnr', 'navn', 'nace', 'kommune', 'form', 'aarSum', 'aarAar', 'kontrakt', 'skatt', 'inntekter', 'regnAar', 'ansatte', 'margin', 'marginPct', 'lonnPerAnsatt', 'lonnPct', 'offAndel', 'kontraktAndel', 'lederMotSnitt', 'leder', 'avvik', 'status', 'aarBeregnet', 'offSum', 'offAar', 'adminAndel', 'adminPct'];
const beregnetAndel = (p: Profil, år: number) => {
  const l = p.s.filter((s) => s.art === 'aar' && s.aar === år && s.belop > 0);
  const tot = l.reduce((t, s) => t + s.belop, 0);
  return tot > 0 ? l.filter((s) => s.beregnet).reduce((t, s) => t + s.belop, 0) / tot : 0;
};
const rader = profiler.map((p) => {
  const siste = selskap(p)[0]; const år = Object.keys(p.sum.aar).map(Number).sort((a, b) => b - a)[0];
  const top = p.ledere.find((l) => l.topp && l.helaar);
  return [slugs.get(p.orgnr), p.orgnr, p.navn, p.nace, p.kommune, p.form, år ? Math.round(p.sum.aar[år]) : 0, år ?? null, Math.round(p.sum.kontrakt), Math.round(p.sum.skatt),
    siste?.inntekter ?? null, siste?.aar ?? null, p.ansatte, p.ind.margin ? r3(p.ind.margin.v) : null, p.ind.margin?.peer?.pct ?? null,
    p.ind.lonnPerAnsatt ? Math.round(p.ind.lonnPerAnsatt.v) : null, p.ind.lonnPerAnsatt?.peer?.pct ?? null, p.ind.offAndel ? r3(p.ind.offAndel.v) : null,
    p.ind.kontraktAndel ? r3(p.ind.kontraktAndel.v) : null, p.ind.lederMotSnitt ? r3(p.ind.lederMotSnitt.v) : null, top?.total ?? null, (p as any).avvik.join(','), p.status,
    år ? beregnetAndel(p, år) >= 0.5 : false, (p.ind.offAndel as any)?.sum ?? null, (p.ind.offAndel as any)?.aar ?? null, p.ind.adminAndel ? r3(p.ind.adminAndel.v) : null, p.ind.adminAndel?.peer?.pct ?? null];
}).filter((r) => (r[6] as number) + (r[8] as number) >= 1e5 || r[10] != null || (r[21] as string));
// Mottakerne under hver node i strømmen (innkjøpers leverandører, giveres tilskudds- og støttemottakere), slik at treet kan
// drilles videre fra en virksomhet eller post som ikke har flere ledd i budsjettstrømmen. Bevilgninger er allerede ledd i strømmen.
// a = årlige beløp (tilskudd og støtte), k = tildelt kontraktsverdi. Hver liste: de 40 største, og [antall, sum] for resten.
const under: Record<string, { a?: [string, string, number][]; ar?: [number, number]; aAar?: number | null; k?: [string, string, number][]; kr?: [number, number]; kFra?: string | null }> = {};
{
  const tmp = new Map<string, { a: Map<string, number>; k: Map<string, number>; aar: Set<number>; fra: Set<string> }>();
  const navn = new Map(profiler.map((p) => [p.orgnr, p.navn]));
  // Giveren kan selv være en mottaker i strømmen (Enova, en fylkeskommune): da henger mottakerne også under den noden
  const orgTilNode = new Map<string, string[]>();
  for (const [node, o] of Object.entries(nodeTilOrg)) (orgTilNode.get(o) ?? orgTilNode.set(o, []).get(o)!).push(node);
  for (const p of profiler) for (const s of p.s) for (const node of new Set([s.node, ...(s.giver ? orgTilNode.get(s.giver) ?? [] : [])])) {
    if (!node || s.type === 'bevilgning' || s.art === 'skatt' || !(s.belop > 0)) continue;
    const t = tmp.get(node) ?? tmp.set(node, { a: new Map(), k: new Map(), aar: new Set(), fra: new Set() }).get(node)!;
    const m = s.art === 'kontrakt' ? t.k : t.a; m.set(p.orgnr, (m.get(p.orgnr) ?? 0) + s.belop);
    if (s.aar) t.aar.add(s.aar); if (s.fraPeriode) t.fra.add(s.fraPeriode);
  }
  const liste = (m: Map<string, number>) => { const l = [...m].sort((x, y) => y[1] - x[1]); return { topp: l.slice(0, 40).map(([o, v]) => [o, navn.get(o) ?? o, Math.round(v)] as [string, string, number]), rest: [l.length - Math.min(40, l.length), Math.round(l.slice(40).reduce((t, x) => t + x[1], 0))] as [number, number] }; };
  for (const [node, t] of tmp) {
    const u: (typeof under)[string] = {};
    if (t.a.size) { const l = liste(t.a); u.a = l.topp; u.ar = l.rest; u.aAar = t.aar.size === 1 ? [...t.aar][0] : null; }
    if (t.k.size) { const l = liste(t.k); u.k = l.topp; u.kr = l.rest; u.kFra = [...t.fra].sort()[0] ?? null; }
    under[node] = u;
  }
}
writeFileSync(join(DIR, 'indeks.json'), JSON.stringify({ meta, felt: FELT, noder: nodeTilOrg, under, rader }));
const deler = new Map<string, Record<string, any>>();
for (const p of profiler) {
  const k = p.orgnr.slice(-2);
  const kort = { ...p, slug: slugs.get(p.orgnr), s: p.s.map((s) => ({ ...s, merknad: s.merknad && s.merknad.length > 160 ? s.merknad.slice(0, 157) + '…' : s.merknad, belop: Math.round(s.belop) })),
    ind: Object.fromEntries(Object.entries(p.ind).map(([k2, i]) => [k2, { ...i, v: r3(i.v), peer: i.peer ? { ...i.peer, median: r3(i.peer.median) } : undefined }])) };
  (deler.get(k) ?? deler.set(k, {}).get(k)!)[p.orgnr] = kort;
}
for (const [k, d] of deler) writeFileSync(join(DIR, `${k}.json`), JSON.stringify(d));
const ut = { meta };
const avvikTall = Object.fromEntries(REGLER.map((r) => [r.id, profiler.filter((p) => (p as any).avvik.includes(r.id)).length]));
console.log(`mottakere/: ${rader.length} i indeksen, ${profiler.length} mottakere, ${ut.meta.medRegnskap} med regnskap, ${ut.meta.medLeder} med lederlønn. Avvik: ${JSON.stringify(avvikTall)}`);

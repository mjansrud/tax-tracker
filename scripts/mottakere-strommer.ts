// Samler alle pengestrømmer til navngitte mottakere (selskap, organisasjon, kommune, foretak) per organisasjonsnummer.
// Leses av fetch-brreg-mottakere.ts (som trenger listen over org.nr.) og build-mottakere.ts (som bygger profilene).
//
// Prinsipp: hver strøm beholder kilde, år og hva slags beløp det er. Beløp av ulik art summeres aldri sammen:
//   aar      = penger for ett år (bevilgning, tilskudd, støtte). Kan summeres per mottaker innen samme år.
//   kontrakt = tildelt kontraktsverdi fra kunngjøringer (ofte flerårig, rammeavtaler med maksverdi). Ikke utbetalt.
//   skatt    = skattefordel eller -fritak (Støtteregisteret). Ikke utbetalt, men tapte inntekter for staten.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readCsv, readJson, listJson } from './lib.ts';

export type Art = 'aar' | 'kontrakt' | 'skatt';
export type StromType = 'bevilgning' | 'tilskudd' | 'bistand' | 'stotte' | 'skattefordel' | 'kontrakt-stat' | 'kontrakt-kommune';

export interface Strom {
  type: StromType; art: Art;
  /** Hvem pengene kommer fra (post, ordning, giver eller innkjøper) */
  fra: string;
  /** Node i budsjettstrømmen pengene kan følges fra, hvis den finnes */
  node?: string | null;
  /** År beløpet gjelder, eller periodens start for kontrakter (ÅÅÅÅ-MM) */
  aar: number | null; fraPeriode?: string;
  belop: number; antall?: number;
  /** Sant når beløpet er en beregnet andel (fordelt etter en nøkkel), ikke et oppgitt beløp */
  beregnet?: boolean;
  /** Delt rammeavtale: verdi som ikke kan fordeles på leverandørene */
  delt?: number; ettTilbud?: number; utenKonk?: number;
  kilde: string; merknad?: string;
  /** Org.nr. til giveren eller innkjøperen, når det er kjent */
  giver?: string;
}

export interface Rå { orgnr: string; navn: string; strommer: Strom[]; prosjekter: { id: string; navn: string; belop: number | null; kontrakt: string }[]; kilder: Set<string> }

/** Fordelinger som erstattes av mottakerlistene de er laget fra (ellers ville samme penger telle to ganger). */
const ERSTATTET = new Set(['kultur', 'tilskudd-fordeling', 'landbruk-fordeling']);
/** Noder som er en samlepost eller en gruppe, ikke én mottaker. */
const IKKE_MOTTAKER = /-andre$|-personer$|^mottaker-(kommunene|fylkeskommunene|ukraina)/;

export const gyldig = (o: unknown): o is string => typeof o === 'string' && /^\d{9}$/.test(o);

/** Org.nr. for noder i strømmen som ikke har det i grafen (fra data/seed/mottaker-orgnr.csv). */
export function nodeOrgnr(): Map<string, string> {
  const p = 'data/seed/mottaker-orgnr.csv';
  const m = new Map<string, string>();
  if (existsSync(join(ROOT, p))) for (const r of readCsv(p)) if (gyldig(r.orgnr)) m.set(r.node, r.orgnr);
  return m;
}

/** Kommunenummer → org.nr. (fra data/seed/brreg/kommuner.json, hentet fra Enhetsregisteret) */
export function kommuneOrgnr(): Map<string, string> {
  const p = 'data/seed/brreg/kommuner.json';
  return new Map(existsSync(join(ROOT, p)) ? Object.entries(readJson<Record<string, string>>(p)) : []);
}

export function orgnrForNode(n: any, map: Map<string, string>, kommuner: Map<string, string>): string | null {
  if (!n || n.type !== 'mottaker' || IKKE_MOTTAKER.test(n.id)) return null;
  if (gyldig(n.orgnr)) return n.orgnr;
  if (gyldig(n.helse?.orgnr)) return n.helse.orgnr;
  const kode: string | undefined = n.kommune?.kode;
  // Fylkeskommuner har kode 3300 i strømmen og 33 i Enhetsregisteret
  if (kode && kommuner.has(kode)) return kommuner.get(kode)!;
  if (kode && /^\d\d00$/.test(kode) && kommuner.has(kode.slice(0, 2))) return kommuner.get(kode.slice(0, 2))!;
  return map.get(n.id) ?? null;
}

const tc = (s: string) => s; // navn normaliseres i build-mottakere fra Enhetsregisteret

export function samleStrommer(G: any): Map<string, Rå> {
  const ut = new Map<string, Rå>();
  const get = (orgnr: string, navn: string) => {
    let o = ut.get(orgnr);
    if (!o) { o = { orgnr, navn: tc(navn), strommer: [], prosjekter: [], kilder: new Set() }; ut.set(orgnr, o); }
    return o;
  };
  const add = (orgnr: string, navn: string, s: Strom) => { const o = get(orgnr, navn); o.strommer.push(s); o.kilder.add(s.kilde); };
  const map = nodeOrgnr(), kommuner = kommuneOrgnr();

  // 1) Budsjettstrømmen: bevilgninger og beregnede andeler av poster til navngitte mottakere
  const aar = G.meta.aar;
  for (const f of G.flyt) {
    if (ERSTATTET.has(f.kilde)) continue;
    const n = G.noder[f.til]; const orgnr = orgnrForNode(n, map, kommuner);
    if (!orgnr || !(f.belop > 0)) continue;
    const fra = G.noder[f.fra];
    add(orgnr, n.navn, { type: 'bevilgning', art: 'aar', fra: fra?.navn ?? f.fra, node: f.fra, aar, belop: f.belop,
      beregnet: f.kilde !== 'saldert' || !!n.beregnet, kilde: f.kilde });
  }

  // 1b) Statlige virksomheter med eget kapittel (DFØ): postene 01–49 (drift og investeringer) i kapitlet er virksomhetens egne midler.
  // Tilskuddsposter (50 og over) går videre til andre og tas ikke med. Kapitler som deles av flere virksomheter hoppes over.
  const perKap = new Map<string, any[]>();
  for (const v of G.virksomheter ?? []) if (v.node?.startsWith('kap-') && gyldig(v.orgnr)) (perKap.get(v.node) ?? perKap.set(v.node, []).get(v.node)!).push(v);
  for (const [kap, vs] of perKap) {
    if (vs.length !== 1 || ut.get(vs[0].orgnr)?.strommer.some((s) => s.type === 'bevilgning')) continue;
    for (const f of G.flyt) {
      const p = G.noder[f.til];
      if (f.fra !== kap || p?.type !== 'post' || !(p.post < 50) || !(f.belop > 0)) continue;
      add(vs[0].orgnr, vs[0].navn, { type: 'bevilgning', art: 'aar', fra: p.navn, node: p.id, aar, belop: f.belop, beregnet: false, kilde: f.kilde,
        merknad: 'Post i virksomhetens eget kapittel (drift eller investering)' });
    }
  }

  // 2) Tilskudd og støtte med navngitte mottakere (faktiske tildelinger)
  for (const g of G.stotte?.givere ?? []) for (const m of g.mottakere) {
    if (!gyldig(m.orgnr)) continue;
    const skatt = !!g.skatt;
    add(m.orgnr, m.navn, { type: skatt ? 'skattefordel' : g.kilde === 'kultur' || g.kilde === 'tilskudd' ? 'tilskudd' : 'stotte', art: skatt ? 'skatt' : 'aar',
      fra: g.navn, node: g.node, giver: gyldig(g.orgnr) ? g.orgnr : undefined, aar: g.aar ?? G.stotte.aar, belop: m.sum, antall: m.antall, kilde: g.kilde ?? G.stotte.kilde, merknad: m.formaal ?? undefined });
  }
  const L = G.landbruk;
  if (L) {
    const sett = new Set<string>();
    for (const [, f] of Object.entries<any>(L.fylker)) for (const t of f.topp) {
      if (!gyldig(t.orgnr) || sett.has(t.orgnr)) continue; sett.add(t.orgnr);
      add(t.orgnr, t.navn, { type: 'tilskudd', art: 'aar', fra: 'Produksjons- og avløsertilskudd i jordbruket', node: 'kap-1150', aar: L.aar, belop: t.sum, kilde: L.kilde });
    }
  }

  // 2b) Bistand: avtaler med norske organisasjoner og selskaper (Norad, utbetalt i året), per budsjettpost
  if (existsSync(join(ROOT, 'public/data/bistand.json')) && existsSync(join(ROOT, 'data/seed/bistand-orgnr.csv'))) {
    const B = readJson<any>('public/data/bistand.json');
    const orgnr = new Map(readCsv('data/seed/bistand-orgnr.csv').filter((r) => gyldig(r.orgnr)).map((r) => [r.partner, r.orgnr]));
    const F = Object.fromEntries(B.afelt.map((f: string, i: number) => [f, i]));
    const sum = new Map<string, { orgnr: string; navn: string; kap: number; post: number; kr: number; n: number }>();
    for (const a of B.avtaler) {
      const p = B.partnere[a[F.p]]; const nr = p && orgnr.get(p.navn); if (!nr || !(a[F.kr] > 0)) continue;
      const k = `${nr}:${a[F.kap]}:${a[F.post]}`;
      const e = sum.get(k) ?? { orgnr: nr, navn: p.navn, kap: a[F.kap], post: a[F.post], kr: 0, n: 0 };
      e.kr += a[F.kr]; e.n++; sum.set(k, e);
    }
    for (const e of sum.values()) {
      const post = `post-${e.kap}-${e.post}`, node = G.noder[post] ? post : G.noder[`kap-${e.kap}`] ? `kap-${e.kap}` : null;
      const kn = B.kapitler?.[e.kap];
      add(e.orgnr, e.navn, { type: 'bistand', art: 'aar', fra: `${kn?.navn ?? 'Kap. ' + e.kap}, ${kn?.poster?.[e.post] ?? 'post ' + e.post}`, node, aar: B.meta.aar,
        belop: e.kr, antall: e.n, kilde: 'bistand-norad', merknad: `Kap. ${e.kap} post ${e.post}` });
    }
  }

  // 3) Kontrakter: per innkjøper (full leverandørliste fra data/kjopere og data/kommunale-kjopere)
  const kjoperInfo = new Map<string, any>((G.kjopere ?? []).map((k: any) => [k.id, k]));
  for (const [dir, type] of [['data/kjopere', 'kontrakt-stat'], ['data/kommunale-kjopere', 'kontrakt-kommune']] as const) {
    for (const p of listJson(dir)) {
      const d = readJson<any>(p);
      if (!Array.isArray(d.leverandorer) || !d.id || d.skjema?.includes('leverandorer')) continue;
      const k = kjoperInfo.get(d.id);
      for (const l of d.leverandorer) {
        if (!gyldig(l.orgnr)) continue;
        const sum = l.sum_alene_nok ?? 0, delt = l.sum_delt_nok ?? 0;
        if (!(sum > 0) && !(delt > 0) && !(l.antall_kontrakter > 0)) continue;
        add(l.orgnr, l.navn, { type, art: 'kontrakt', fra: d.navn, node: k?.node ?? null, giver: gyldig(d.orgnr) ? d.orgnr : undefined, aar: null, fraPeriode: d.periode_fra,
          belop: sum, antall: (l.antall_kontrakter ?? 0) + (l.antall_delte ?? 0), delt, ettTilbud: l.ett_tilbud ?? 0, utenKonk: l.uten_konkurranse ?? 0,
          kilde: k?.kilde ?? `kjoper-${d.id}` });
      }
    }
  }

  // 4) Prosjekter: kontrakter knyttet til et flerårig prosjekt (lenke, telles ikke i summene)
  for (const [id, p] of Object.entries<any>(G.prosjekter ?? {})) for (const k of p.kontrakter ?? []) {
    const nr = k.leverandor?.orgnr; if (!gyldig(nr)) continue;
    const o = get(nr, k.leverandor?.navn ?? nr);
    o.prosjekter.push({ id, navn: p.navn ?? id, belop: k.belop_nok ?? null, kontrakt: k.navn });
  }
  return ut;
}

/** Leser den bygde grafen (kjerne + detaljer) */
export function lesGraf(): any {
  const G = readJson<any>('public/data/graph.json');
  Object.assign(G, readJson<any>('public/data/detaljer.json'));
  return G;
}

// Bygger public/data/graph.json fra data/seed, data/prosjekter og eventuelle hentede data i data/raw.
// Stopper med feil hvis en kontrollsum ikke stemmer: heller ingen oppdatering enn feil tall.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, readCsv, readJson, listJson, slug, num } from './lib.ts';
import type { Graph, GNode, Flyt, Relasjon, Signal, Kilde, SignalType } from '../src/types.ts';

const AAR = 2026;
const TOTAL_1000 = 2_965_172_156; // «Sum utgifter», Blå bok 2026, 1000 kr
const INNTEKT_1000 = 2_869_456_650; // «Sum inntekter», Blå bok 2026, 1000 kr

const kilder: Record<string, Kilde> = {
  blaa: { tittel: 'Stortinget: Statsbudsjettet 2026 («Blå bok»), oversikt over utgifter og inntekter', url: 'https://stortinget.no/globalassets/pdf/budsjettsiden/blaabok_2026.pdf', data: 'https://stortinget.no/globalassets/pdf/budsjettsiden/blaabok_2026.pdf', type: 'offentlig_primær', tabell: 'Del I: utgifter og inntekter per departement og område (1000 kr)', beregning: 'Tatt inn som oppgitt i data/seed/omrader.csv og inntekter.csv. Summene kontrolleres mot «Sum utgifter» og «Sum inntekter».' },
  saldert: { tittel: 'Stortinget: Saldert budsjett 2026, kapittelsummer', url: 'https://www.stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-2026/saldert-budsjett-2026.pdf', data: 'https://www.stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-2026/saldert-budsjett-2026.pdf', type: 'offentlig_primær', tabell: 'Alle utgiftskapitler og poster (kroner)', beregning: 'Lest automatisk med scripts/parse-saldert.ts. Postene kontrolleres mot kapittelsummen, og kapitlene mot departementets sum.' },
  gul2027: { tittel: 'Finansdepartementet: Prop. 1 S (2026–2027) Gul bok, kolonnen «Saldert budsjett 2026»', url: 'https://www.regjeringen.no/contentassets/a3f3b731f8fe42408c1eedb031003a98/no/pdfs/prp202620270001guldddpdfs.pdf', type: 'offentlig_primær' },
  beregnet: { tittel: 'Beregnet av Skatteflyt som differanse mellom totalsum og kjente deler', url: 'https://github.com/mjansrud/tax-tracker/blob/main/docs/datagrunnlag.md', type: 'beregning' },
};

const noder: Record<string, GNode> = {};
const flyt: Flyt[] = [];
const relasjoner: Relasjon[] = [];
const feil: string[] = [];
const forkl = readJson<Record<string, string>>('data/seed/forklaringer.json');

const add = (n: GNode) => {
  if (noder[n.id]) throw new Error(`Duplisert node ${n.id}`);
  noder[n.id] = { ...n, forklaring: n.forklaring ?? forkl[n.id] };
  return n.id;
};
const flow = (fra: string, til: string, belop: number, kilde: string) => {
  if (!(belop > 0)) throw new Error(`Ugyldig beløp ${fra}→${til}: ${belop}`);
  flyt.push({ fra, til, belop: Math.round(belop), kilde });
};
let kontroller = 0;
const check = (navn: string, a: number, b: number, tol = 0) => {
  kontroller++;
  if (Math.abs(a - b) > tol) feil.push(`${navn}: ${a} ≠ ${b} (diff ${a - b})`);
};

// 1. Statskassen
add({ id: 'statskassen', type: 'statskasse', navn: 'Statskassen', side: 'midt', kilde: 'blaa' });

// 2. Inntekter, gruppert
const grupper: Record<string, [string, string]> = {
  skatt: ['inn-skatter', 'Skatter og avgifter'],
  petroleum: ['inn-petroleum', 'Olje og gass'],
  spu: ['inn-spu', 'Uttak fra oljefondet'],
  annet: ['inn-annet', 'Renter, utbytte og annet'],
  lan: ['inn-tilbakebetalinger', 'Tilbakebetalte lån'],
};
for (const [, [id, navn]] of Object.entries(grupper)) add({ id, type: 'inntektsgruppe', navn, side: 'inn', kilde: 'blaa' });
let innSum = 0;
const gruppeSum: Record<string, number> = {};
for (const r of readCsv('data/seed/inntekter.csv')) {
  const kr = num(r.belop_1000kr) * 1000;
  const g = grupper[r.gruppe];
  if (!g) throw new Error(`Ukjent inntektsgruppe ${r.gruppe}`);
  innSum += kr;
  gruppeSum[g[0]] = (gruppeSum[g[0]] ?? 0) + kr;
  // En gruppe med bare én kilde kobles rett til statskassen.
}
for (const r of readCsv('data/seed/inntekter.csv')) {
  const kr = num(r.belop_1000kr) * 1000;
  const g = grupper[r.gruppe];
  const id = 'inntekt-' + slug(r.id);
  add({ id, type: 'inntekt', navn: r.navn, side: 'inn', kilde: 'blaa' });
  flow(id, g[0], kr, 'blaa');
}
for (const [id, sum] of Object.entries(gruppeSum)) flow(id, 'statskassen', sum, 'blaa');
check('Sum inntekter', innSum, INNTEKT_1000 * 1000);
const lan = (TOTAL_1000 - INNTEKT_1000) * 1000;
add({ id: 'inn-lan', type: 'inntektsgruppe', navn: 'Lån og kontantbeholdning', side: 'inn', kilde: 'beregnet', beregnet: true });
flow('inn-lan', 'statskassen', lan, 'beregnet');

// 3. Utgiftsområder, kapitler og poster (data/seed/kapitler.csv og poster.csv lages av scripts/parse-saldert.ts)
const kapitler = readCsv('data/seed/kapitler.csv');
const poster = readCsv('data/seed/poster.csv');
const kortnavn = Object.fromEntries(readCsv('data/seed/kortnavn.csv').map((r) => [r.kapittel, r.kortnavn]));
/** Statsbudsjettets faste inndeling av postnummer: hvem pengene går til. */
function postgruppe(post: number): string {
  if (post < 30) return 'drift';
  if (post < 50) return 'investering';
  if (post < 60) return 'statlige-fond';
  if (post < 70) return 'kommuner';
  if (post < 90) return 'private';
  return 'utlan';
}
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
/** «2023-11» → «november 2023» */
const maanedTekst = (s: string) => { const m = /^(\d{4})-(\d{2})/.exec(s ?? ''); return m ? `${MND[Number(m[2]) - 1]} ${m[1]}` : s; };
const kortPost = (s: string) => s.replace(/,? (kan overføres|kan nyttes|overslagsbevilgning|kan benyttes).*$/i, '').replace(/\s*\.\.\.$/, '').trim();
let utSum = 0;
const ikkeForbruk = new Set(['spu', 'statsbankene']);
const smaa = new Set(['stortinget', 'regjeringen', 'kongehuset', 'hoyesterett']);
add({ id: 'omrade-statsstyre', type: 'omrade', navn: 'Kongehuset, regjeringen, Stortinget og Høyesterett', kort: 'Statsstyre', side: 'ut', kilde: 'blaa', forklaring: 'De øverste statsorganene: Det kongelige hus, regjeringen, Stortinget med Riksrevisjonen og ombudene, og Høyesterett.' });
let statsstyre = 0;
for (const r of readCsv('data/seed/omrader.csv')) {
  const kr = num(r.belop_1000kr) * 1000;
  utSum += kr;
  const id = 'omrade-' + r.id;
  add({ id, type: 'omrade', navn: r.navn, kort: r.kortnavn, side: 'ut', kilde: 'blaa', ikkeForbruk: ikkeForbruk.has(r.id) || undefined });
  if (smaa.has(r.id)) { flow('omrade-statsstyre', id, kr, 'blaa'); statsstyre += kr; } else flow('statskassen', id, kr, 'blaa');
  const ks = kapitler.filter((k) => k.departement === r.navn);
  if (!ks.length) feil.push(`Ingen kapitler for ${r.navn}`);
  let s = 0;
  for (const k of ks) {
    const kkr = num(k.kroner);
    s += kkr;
    const kid = 'kap-' + k.kapittel;
    add({ id: kid, type: 'kapittel', navn: k.navn, kort: kortnavn[k.kapittel], kap: Number(k.kapittel), side: 'ut', kilde: 'saldert' });
    flow(id, kid, kkr, 'saldert');
    for (const p of poster.filter((p) => p.kapittel === k.kapittel)) {
      const pkr = num(p.kroner);
      const pid = `post-${k.kapittel}-${p.post}`;
      const g = postgruppe(Number(p.post));
      add({ id: pid, type: 'post', navn: p.navn, kort: kortPost(p.navn), kap: Number(k.kapittel), post: Number(p.post), postgruppe: g, side: 'ut', kilde: 'saldert',
        belop: pkr, merknad: pkr < 0 ? 'Negativ post: et fratrekk eller en inntekt som reduserer kapitlets utgifter.' : undefined });
      if (pkr > 0) flow(kid, pid, pkr, 'saldert');
    }
  }
  check(`Kapitler i ${r.navn}`, s, kr);
}
flow('statskassen', 'omrade-statsstyre', statsstyre, 'blaa');
check('Sum utgifter', utSum, TOTAL_1000 * 1000);

// 4. Historikk: saldert budsjett tidligere år (data/seed/historikk/), koblet på kapittel- og postnummer
for (const aar of [2024, 2025]) {
  const kf = `data/seed/historikk/kapitler-${aar}.csv`, pf = `data/seed/historikk/poster-${aar}.csv`;
  if (!existsSync(join(ROOT, kf))) continue;
  kilder[`saldert${aar}`] = { tittel: `Stortinget: Bevilgningsvedtak i saldert budsjett ${aar}`, url: `https://stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-${aar}/bevilgningsvedtak-i-saldert-budsjett-${aar}.pdf`, type: 'offentlig_primær', tabell: 'Alle kapitler og poster', beregning: 'Samme parser som for 2026. Kobles på kapittel- og postnummer; poster med nytt navn kobles ikke.' };
  const depSum: Record<string, number> = {};
  for (const k of readCsv(kf)) {
    depSum[k.departement] = (depSum[k.departement] ?? 0) + num(k.kroner);
    const n = noder['kap-' + k.kapittel];
    if (!n) continue;
    (n.historikk ??= {})[aar] = num(k.kroner);
    if (slug(n.navn) !== slug(k.navn)) (n.tidligereNavn ??= {})[aar] = k.navn;
  }
  for (const p of readCsv(pf)) {
    const n = noder[`post-${p.kapittel}-${p.post}`];
    if (n && slug(n.navn).slice(0, 12) === slug(p.navn).slice(0, 12)) (n.historikk ??= {})[aar] = num(p.kroner);
  }
  // Poster som er flyttet til et nytt kapittel: samme formål, annet nummer (data/seed/historikk/flyttet.csv)
  const fl = 'data/seed/historikk/flyttet.csv';
  if (existsSync(join(ROOT, fl))) for (const f of readCsv(fl)) {
    const n = noder[f.post], fra = readCsv(pf).find((p) => p.kapittel === f.fra_kapittel && p.post === f.fra_post);
    if (!n || !fra) continue;
    (n.historikk ??= {})[aar] = num(fra.kroner);
    n.flytting = `${f.merknad}. Tallene for tidligere år er hentet derfra.`;
    const kap = noder['kap-' + f.post.split('-')[1]];
    if (kap) { (kap.historikk ??= {})[aar] = (kap.historikk[aar] ?? 0) + num(fra.kroner); kap.flytting = n.flytting; }
    // Trekk posten fra det gamle kapittelet, så pengene ikke telles to ganger når et tidligere år vises
    const gml = noder['kap-' + f.fra_kapittel];
    if (gml?.historikk?.[aar] !== undefined) { gml.historikk[aar] -= num(fra.kroner); gml.flytting = `Tallene for tidligere år er uten post ${f.fra_post}, som ligger under kap. ${f.post.split('-')[1]} fra ${AAR}.`; }
  }
  for (const n of Object.values(noder)) if (n.type === 'omrade' && depSum[n.navn] !== undefined) (n.historikk ??= {})[aar] = depSum[n.navn];
}

// 4b. Statsregnskapet (DFØ): hva som faktisk ble brukt. data/seed/regnskap/, scripts/fetch-statsregnskap.ts
const regnMeta: any[] = existsSync(join(ROOT, 'data/seed/regnskap/meta.json')) ? readJson<any[]>('data/seed/regnskap/meta.json') : [];
const kapOmr = new Map(flyt.filter((f) => f.fra.startsWith('omrade-') && f.til.startsWith('kap-')).map((f) => [f.til, f.fra]));
for (const m of regnMeta) {
  const f = `data/seed/regnskap/utgifter-${m.aar}.csv`;
  if (!existsSync(join(ROOT, f))) continue;
  const MNDN = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
  kilder[`regnskap${m.aar}`] = { tittel: `DFØ: Statsregnskapet, utgifter ${MNDN[m.mnd - 1]} ${m.aar}${m.mnd < 12 ? ' (foreløpig, hittil i år)' : ''}`, url: m.side, data: m.fil, type: 'offentlig_primær', hentet: m.hentet,
    tabell: 'Utgifter, uformatert: kolonnene Samlet bevilgning, Regnskap HIÅ og Overført fra i fjor', beregning: 'Postene summeres til kapittel og departement. Summen kontrolleres mot arkets totalrad.' };
  const add = (n: GNode | undefined, r: any) => {
    if (!n) return;
    const x = ((n.regnskap ??= {})[m.aar] ??= { mnd: m.mnd, bevilget: 0, regnskap: 0, overfort: 0 });
    x.bevilget += num(r.samlet_1000) * 1000; x.regnskap += num(r.regnskap_1000) * 1000; x.overfort += num(r.overfort_1000) * 1000;
  };
  const navnOk = (a: string, b: string, k = 12) => slug(a).slice(0, k) === slug(b).slice(0, k);
  let treff = 0;
  for (const r of readCsv(f)) {
    const kap = noder['kap-' + r.kapittel];
    if (!kap || !navnOk(kap.navn, r.kapittelnavn, 10)) { if (kap && process.env.DEBUG) console.log(kap.navn, "≠", r.kapittelnavn); continue; }
    treff++;
    add(kap, r);
    add(noder[kapOmr.get(kap.id) ?? ''], r);
    const post = noder[`post-${r.kapittel}-${r.post}`];
    if (post && navnOk(post.navn, r.postnavn)) add(post, r);
  }
  if (treff < 800) feil.push(`Statsregnskap ${m.aar}: bare ${treff} poster koblet`);
}

// 4c. Rådata fra statsregnskapet: lønn og konsulentkjøp per statlig virksomhet (data/seed/regnskap/virksomheter-*.csv)
const virksomheter: any[] = [];
{
  const metaF = 'data/seed/regnskap/raadata-meta.json';
  const rm: any[] = existsSync(join(ROOT, metaF)) ? readJson<any[]>(metaF) : [];
  const byOrg = new Map<string, any>();
  const navnTil = new Map<string, string>();
  for (const n of Object.values(noder)) if (n.type === 'kapittel' || n.type === 'mottaker') navnTil.set(slug(n.navn), navnTil.get(slug(n.navn)) ?? n.id);
  // Virksomheter som står med et annet hovedkapittel i rådataene enn kapitlet de forvalter
  const KAP_FOR: Record<string, string> = { '916075855': 'kap-1760' }; // Forsvarsmateriell (står med kap. 1633 i rådataene)
  const NETTO = new Set(['1632', '1633']); // nettoordning for merverdiavgift: ikke virksomhetens eget kapittel
  for (const m of rm) {
    const f = `data/seed/regnskap/virksomheter-${m.aar}.csv`;
    if (!existsSync(join(ROOT, f))) continue;
    kilder[`raadata${m.aar}`] = { tittel: `DFØ: Rådata fra statsregnskapet ${m.aar}, etter artskonto`, url: m.side, data: m.fil, type: 'offentlig_primær', hentet: m.hentet,
      tabell: 'Rådatauttrekk, kolonnene Kap, Post, Artskonto, Orgnr og Regnskap HIÅ', beregning: 'Summert per virksomhet (orgnr) og kapittel. Lønn = artskonto 500–519, konsulenter = 670–673. Bare post 01–29 (drift) i fordelingen på utgiftstyper.' };
    for (const r of readCsv(f)) {
      const v = byOrg.get(r.orgnr) ?? { orgnr: r.orgnr, navn: r.navn, node: null as string | null, aar: {} as Record<string, any> };
      byOrg.set(r.orgnr, v);
      v.navn = r.navn;
      const kons = num(r.konsulent_okonomi_juss) + num(r.konsulent_ikt) + num(r.konsulent_organisasjon_kommunikasjon) + num(r.konsulent_andre);
      v.aar[m.aar] = { drift: num(r.drift), lonn: num(r.lonn), konsulenter: kons, ikt: num(r.konsulent_ikt), vikarer: num(r.vikarer) };
      if (!v.node) v.node = (KAP_FOR[r.orgnr] && noder[KAP_FOR[r.orgnr]] ? KAP_FOR[r.orgnr] : null) ?? navnTil.get(slug(r.navn)) ?? (!NETTO.has(r.hovedkapittel) && noder['kap-' + r.hovedkapittel] ? 'kap-' + r.hovedkapittel : null);
    }
  }
  for (const v of byOrg.values()) if (Object.values<any>(v.aar).some((a) => a.lonn > 0 || a.konsulenter > 0)) virksomheter.push(v);
  // Hva driftspengene går til (post 01–29) per kapittel, etter artskonto
  for (const m of rm) {
    const f = `data/seed/regnskap/arter-${m.aar}.csv`;
    if (!existsSync(join(ROOT, f))) continue;
    for (const r of readCsv(f)) {
      const n = noder['kap-' + r.kapittel];
      if (n) ((n.arter ??= {})[m.aar] ??= {})[r.gruppe] = num(r.belop);
    }
  }
}

// 5. Mottakere: kapitler som i sin helhet går til én virksomhet eller ett selskap
for (const r of readCsv('data/seed/mottakere.csv')) {
  const id = 'mottaker-' + slug(r.id);
  add({ id, type: 'mottaker', navn: r.navn, orgType: r.type, side: 'ut', merknad: r.merknad || undefined, kilde: 'saldert' });
  for (const kap of r.kapitler.split(',')) {
    // Pengene går via postene i kapitlet; hver post med positivt beløp går videre til mottakeren.
    const [k, post] = kap.trim().split(':');
    const ps = flyt.filter((f) => f.fra === 'kap-' + k && (post ? f.til === `post-${k}-${post}` : f.til.startsWith('post-')));
    if (!ps.length) { feil.push(`Mottaker ${r.navn}: fant ingen poster i kap. ${kap}`); continue; }
    for (const p of ps) flow(p.til, id, p.belop, 'saldert');
  }
}

const titleCaseNo = (s: string) => s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[\s\-(/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(As|Asa|Sf|Hf|Ks|Da|Sa|Iks|Ntnu|Nmbu|Nina|Kf|Sti|Nuf|Ab)\b/g, (m) => m.toUpperCase())
  .replace(/(?<=\s)(I|Og|For|På|Av|Til|Med|Under|Fra|Ved)(?=\s)/g, (m) => m.toLowerCase());
// Fordeler alt som går inn i `fra` videre på en liste mottakere etter andeler (beregnet, med kontrollsum).
function fordel(fra: string, liste: [string, string, number, any][], type: string, kilde: string, nodeKilde: string, tilbake = 0) {
  const tot = flyt.filter((f) => f.til === fra).reduce((s, f) => s + f.belop, 0) - tilbake;
  const sum = liste.reduce((s, x) => s + x[2], 0);
  if (!tot || !sum) return;
  liste.sort((a, b) => b[2] - a[2]);
  const belop = liste.map((x) => Math.floor(tot * x[2] / sum));
  belop[0] += tot - belop.reduce((s, b) => s + b, 0); // avrundingsresten på den største
  liste.forEach(([id, navn, , ekstra], i) => {
    add({ id, type: 'mottaker', navn, orgType: ekstra?.orgType ?? type, side: 'ut', kilde: nodeKilde, beregnet: true, ...ekstra });
    if (belop[i] > 0) flow(fra, id, belop[i], kilde);
  });
  check(`Fordeling fra ${fra}`, flyt.filter((f) => f.fra === fra).reduce((s, f) => s + f.belop, 0), tot + tilbake);
}

// 5b. KOSTRA: hva kommunene bruker frie inntekter på (data/seed/kostra.json, scripts/fetch-kostra.ts)
const kostra = existsSync(join(ROOT, 'data/seed/kostra.json')) ? readJson<any>('data/seed/kostra.json') : null;
// Utviklingen over flere år (scripts/fetch-kostra-historikk.ts). Siste år skal være det samme tallet som i kostra.json.
if (kostra && existsSync(join(ROOT, 'data/seed/kostra-historikk.json'))) {
  const h = readJson<any>('data/seed/kostra-historikk.json');
  const sist = h.aar.indexOf(kostra.aar);
  if (sist < 0) feil.push(`KOSTRA-historikk mangler ${kostra.aar}`);
  const kommuner: Record<string, (number | null)[]> = {};
  for (const [kode, k] of Object.entries<any>(kostra.kommuner)) {
    const v = h.kommuner[kode]; if (!v) continue;
    const sum = k.v.every((x: any) => typeof x === 'number') ? k.v.reduce((s: number, x: number) => s + x, 0) : null;
    if (sum !== null && sist >= 0 && v[sist] !== sum) feil.push(`KOSTRA-historikk ${kode}: ${v[sist]} i ${kostra.aar}, men ${sum} i kostra.json`);
    kommuner[kode] = v.slice(0, sist + 1);
  }
  const frie = h.frie ? { kilde: h.frie.kilde, landet: h.frie.landet.slice(0, sist + 1),
    kommuner: Object.fromEntries(Object.keys(kommuner).filter((k) => h.frie.kommuner[k]).map((k) => [k, h.frie.kommuner[k].slice(0, sist + 1)])) } : undefined;
  kostra.historikk = { aar: h.aar.slice(0, sist + 1), landet: h.landet.slice(0, sist + 1), kommuner, grenseendring: h.grenseendring ?? {}, kilde: h.kilde, frie };
}
// Økonomisk sosialhjelp per kommune (scripts/fetch-sosialhjelp.ts). Kommunene skal summere til landet; SSB skjuler små tall, så litt kan mangle.
if (kostra && existsSync(join(ROOT, 'data/seed/sosialhjelp.json'))) {
  const s = readJson<any>('data/seed/sosialhjelp.json');
  const sum = Object.values<any>(s.kommuner).reduce((a, k) => a + (k.tilfeller ?? 0), 0);
  if (sum > s.landet.tilfeller || sum < s.landet.tilfeller * 0.98) feil.push(`Sosialhjelp: kommunene summerer til ${sum}, landet er ${s.landet.tilfeller}`);
  kostra.sosialhjelp = { aar: s.aar, kilde: s.kilde, landet: s.landet, kommuner: s.kommuner };
}
if (kostra) kilder.kostra = { tittel: kostra.kilde.tittel, url: kostra.kilde.url, type: 'offentlig_primær', hentet: String(kostra.oppdatert ?? '').slice(0, 10),
  tabell: `SSB 12362 (netto driftsutgifter, art AGD2), 13553 (rammetilskudd A800 og skatt AG12), 13549 (fylkeskommuner) og 07459 (folketall), år ${kostra.aar}`, beregning: 'Typisk kommune er medianen av alle kommunene. VAR, næring og fellesutgifter er utelatt.' };
// Hvem får rammetilskuddet: årets beløp fordeles på kommunene og fylkeskommunene etter andelen hver fikk i
// siste regnskapsår (KOSTRA). Fordelingen er beregnet, så nodene merkes med det; panelet viser de faktiske tallene.
if (kostra) {
  kilder['kostra-fordeling'] = { tittel: `Beregnet: årets rammetilskudd fordelt etter hver mottakers andel i ${kostra.aar} (SSB KOSTRA 13553 og 13549)`, url: 'https://www.ssb.no/statbank/table/13553', type: 'beregning',
    beregning: `Beløp = rammetilskuddet i saldert budsjett ${AAR} × kommunens rammetilskudd i ${kostra.aar} / alle kommuners rammetilskudd i ${kostra.aar}. Avrundingsresten legges på den største.` };
  fordel('mottaker-kommunene', Object.entries<any>(kostra.kommuner).filter(([, k]) => k.ramme1000 > 0)
    .map(([kode, k]) => [`kommune-${kode}`, k.navn.replace(/^Oslo - Oslove$/, 'Oslo'), k.ramme1000, { kommune: { kode, ramme: k.ramme1000 * 1000, skatt: (k.skatt1000 ?? 0) * 1000, innbyggere: k.innbyggere ?? null } }]), 'kommune', 'kostra-fordeling', 'kostra');
  fordel('mottaker-fylkeskommunene', Object.entries<any>(kostra.fylker ?? {}).filter(([kode]) => kode !== '0300')
    .map(([kode, f]) => [`fylke-${kode}`, f.navn, f.ramme1000, { kommune: { kode, ramme: f.ramme1000 * 1000, skatt: null, innbyggere: null } }]), 'fylkeskommune', 'kostra-fordeling', 'kostra');
}

// 5k. Momskompensasjon (kap. 1632 post 61) fordelt på kommunene og fylkeskommunene etter KOSTRA art 729
if (existsSync(join(ROOT, 'data/seed/moms.json')) && noder['post-1632-61'] && !flyt.some((f) => f.fra === 'post-1632-61')) {
  const d = readJson<any>('data/seed/moms.json');
  kilder.moms = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet, tabell: d.tabeller,
    beregning: 'Drift summert over enkeltfunksjoner (tre siffer), pluss investering, per kommune og fylkeskommune.' };
  kilder['moms-fordeling'] = { tittel: `Beregnet: momskompensasjonen ${AAR} fordelt etter hver mottakers kompensasjon i ${d.aar} (SSB KOSTRA)`, url: d.kilde.url, type: 'beregning',
    beregning: `Beløp = post 1632.61 i saldert budsjett ${AAR} × mottakerens momskompensasjon i ${d.aar} / summen for alle. Posten dekker også noen private og ideelle virksomheter som får kompensasjon gjennom egne ordninger.` };
  const liste: [string, number][] = [];
  for (const [kode, v] of Object.entries<any>(d.mottakere)) {
    const id = kode === '0300' ? 'kommune-0301' : noder[`kommune-${kode}`] ? `kommune-${kode}` : noder[`fylke-${kode}`] ? `fylke-${kode}` : null;
    if (id) liste.push([id, v.drift + v.investering]);
  }
  const tot = flyt.filter((f) => f.til === 'post-1632-61').reduce((a, f) => a + f.belop, 0);
  const samlet = new Map<string, number>(); for (const [id, v] of liste) if (v > 0) samlet.set(id, (samlet.get(id) ?? 0) + v);
  const l = [...samlet].sort((a, b) => b[1] - a[1]); const sum = l.reduce((a, [, v]) => a + v, 0);
  const b = l.map(([, v]) => Math.floor(tot * v / sum)); b[0] += tot - b.reduce((a, x) => a + x, 0);
  l.forEach(([id], i) => { if (b[i] > 0) flow('post-1632-61', id, b[i], 'moms-fordeling'); });
  check('Fordeling fra post-1632-61', flyt.filter((f) => f.fra === 'post-1632-61').reduce((a, f) => a + f.belop, 0), tot);
}

// 5k2. IMDis tilskudd til kommunene (integreringstilskudd, enslige mindreårige, norskopplæring), fordelt etter
// hva hver kommune fikk utbetalt i siste hele år (IMDis statistikk per kommune, data/seed/imdi-tilskudd-YYYY.json)
{
  const f = listJson('data/seed').filter((x) => /imdi-tilskudd-\d{4}\.json$/.test(x)).sort().pop();
  if (f) {
    const d = readJson<any>(f);
    kilder.imdi = { tittel: d.kilde.tittel, url: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Tilskudd fra IMDi – per tilskuddsordning, tabellvisning per kommune',
      beregning: 'Utbetalt per kommune og tilskuddsordning. Tall IMDi ikke viser for en kommune (skjermet eller uten verdi) er satt til 0, og en negativ korreksjon også.' };
    const ordninger: [string, string[], string][] = [
      ['post-671-60', ['Integreringstilskudd for år 1', 'Integreringstilskudd for år 2-5', 'Tilskudd til bosetting av personer med alvorlige funksjonshemminger og adferdsvansker'], 'integreringstilskudd (år 1, år 2–5 og tilskudd ved bosetting av personer med alvorlige funksjonshemminger)'],
      ['post-671-61', ['Tilskudd til bosetting av enslige mindreårige flyktninger'], 'tilskudd ved bosetting av enslige mindreårige flyktninger'],
      ['post-672-60', ['Tilskudd til opplæring i norsk og samfunnskunnskap for voksne innvandrere'], 'tilskudd til opplæring i norsk og samfunnskunnskap'],
    ];
    for (const [post, navn, tekst] of ordninger) {
      if (!noder[post] || flyt.some((x) => x.fra === post)) continue;
      const kid = `imdi-fordeling-${post.slice(5)}`;
      kilder[kid] = { tittel: `Beregnet: post ${post.slice(5).replace('-', '.')} i ${AAR} fordelt etter ${tekst} utbetalt per kommune i ${d.aar}`, url: d.kilde.url, type: 'beregning',
        beregning: `Beløp = posten i saldert budsjett ${AAR} × kommunens andel av ${tekst} som IMDi utbetalte i ${d.aar}.` };
      const l: [string, number][] = [];
      for (const [kode, k] of Object.entries<any>(d.kommuner)) {
        const id = noder[`kommune-${kode}`] ? `kommune-${kode}` : null;
        const v = navn.reduce((a, n) => a + (k.tilskudd[n] ?? 0), 0);
        if (id && v > 0) l.push([id, v]);
      }
      const tot = flyt.filter((x) => x.til === post).reduce((a, x) => a + x.belop, 0);
      l.sort((a, b) => b[1] - a[1]); const sum = l.reduce((a, [, v]) => a + v, 0);
      if (!tot || !sum) continue;
      const b = l.map(([, v]) => Math.floor(tot * v / sum)); b[0] += tot - b.reduce((a, x) => a + x, 0);
      l.forEach(([id], i) => { if (b[i] > 0) flow(post, id, b[i], kid); });
      check(`Fordeling fra ${post}`, flyt.filter((x) => x.fra === post).reduce((a, x) => a + x.belop, 0), tot);
    }
  }
}

// 5k3. Investeringstilskudd til heldøgns omsorgsplasser (kap. 760 post 63), fordelt etter hva Husbanken
// utbetalte til hver kommune i siste hele år (data/seed/husbanken-investeringstilskudd-YYYY.json)
{
  const f = listJson('data/seed').filter((x) => /husbanken-investeringstilskudd-\d{4}\.json$/.test(x)).sort().pop();
  const post = 'post-760-63';
  if (f && noder[post] && !flyt.some((x) => x.fra === post)) {
    const d = readJson<any>(f);
    kilder.husbanken = { tittel: d.kilde.tittel, url: d.kilde.side, data: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Utbetalt investeringstilskudd per kommune i ${d.aar}`, beregning: d.merknad };
    kilder['husbanken-fordeling'] = { tittel: `Beregnet: post 760.63 i ${AAR} fordelt etter utbetalt investeringstilskudd per kommune i ${d.aar}`, url: d.kilde.side, type: 'beregning',
      beregning: `Beløp = posten i saldert budsjett ${AAR} × kommunens andel av investeringstilskuddet Husbanken utbetalte i ${d.aar} (${d.antall ?? Object.keys(d.kommuner).length} kommuner). ` +
        'Tilskuddet betales ut når et sykehjem eller omsorgsboliger er ferdige, så hvilke kommuner som får pengene skifter fra år til år. Fordelingen viser hvem som fikk pengene sist, ikke hvem som får dem i år.' };
    const l: [string, number][] = Object.entries<any>(d.kommuner).filter(([k, v]) => noder[`kommune-${k}`] && v.utbetalt > 0).map(([k, v]) => [`kommune-${k}`, v.utbetalt]);
    const tot = flyt.filter((x) => x.til === post).reduce((a, x) => a + x.belop, 0);
    l.sort((a, b) => b[1] - a[1]); const sum = l.reduce((a, [, v]) => a + v, 0);
    if (tot && sum) {
      const b = l.map(([, v]) => Math.floor(tot * v / sum)); b[0] += tot - b.reduce((a, x) => a + x, 0);
      l.forEach(([id], i) => { if (b[i] > 0) flow(post, id, b[i], 'husbanken-fordeling'); });
      check(`Fordeling fra ${post}`, flyt.filter((x) => x.fra === post).reduce((a, x) => a + x.belop, 0), tot);
    }
  }
}

// 5k4. Havbruksfondet (kap. 919 post 60): fordelt på kommunene og fylkeskommunene etter siste utbetaling (Fiskeridirektoratet)
{
  const f = listJson('data/seed').filter((x) => /havbruksfondet-\d{4}\.json$/.test(x)).sort().pop();
  const post = 'post-919-60';
  if (f && noder[post] && !flyt.some((x) => x.fra === post)) {
    const d = readJson<any>(f);
    kilder.havbruksfondet = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Utbetalingsoversikt ${d.aar}, kolonnen TOTALT, og arket Fylkeskommuner`, beregning: d.merknad };
    kilder['havbruksfondet-fordeling'] = { tittel: `Beregnet: post 919.60 i ${AAR} fordelt etter utbetalingene fra Havbruksfondet i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = posten i saldert budsjett ${AAR} × kommunens eller fylkeskommunens andel av utbetalingen i ${d.aar} (${Math.round(d.total / 1e6).toLocaleString('nb-NO')} mill. kr). Havbruksfondet fordeles etter hvor mye oppdrettskapasitet som ligger i kommunen.` };
    const l: [string, number][] = [
      ...Object.entries<any>(d.kommuner).map(([k, v]) => [`kommune-${k}`, v.belop] as [string, number]),
      ...Object.entries<any>(d.fylker).map(([k, v]) => [`fylke-${k}00`, v.belop] as [string, number]),
    ].filter(([id, v]) => v > 0 && noder[id]);
    const mangler = Object.keys(d.kommuner).length + Object.keys(d.fylker).length - l.length;
    if (mangler) feil.push(`Havbruksfondet: ${mangler} mottakere uten node`);
    const tot = flyt.filter((x) => x.til === post).reduce((a, x) => a + x.belop, 0);
    l.sort((a, b) => b[1] - a[1]); const sum = l.reduce((a, [, v]) => a + v, 0);
    if (tot && sum) {
      const b = l.map(([, v]) => Math.floor(tot * v / sum)); b[0] += tot - b.reduce((a, x) => a + x, 0);
      l.forEach(([id], i) => { if (b[i] > 0) flow(post, id, b[i], 'havbruksfondet-fordeling'); });
      check(`Fordeling fra ${post}`, flyt.filter((x) => x.fra === post).reduce((a, x) => a + x.belop, 0), tot);
    }
  }
}

// 5l. Fylkeskommunene: netto driftsutgifter per tjenesteområde (SSB KOSTRA 12163)
let fylkeTall: any = null;
if (existsSync(join(ROOT, 'data/seed/fylker.json'))) {
  const d = readJson<any>('data/seed/fylker.json');
  kilder.fylker = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Art AGD2 (netto driftsutgifter), beløp og kroner per innbygger' };
  fylkeTall = { aar: d.aar, kilde: 'fylker', omrader: d.omrader, fylker: Object.fromEntries(Object.entries<any>(d.fylker).filter(([k]) => k !== '0300' && noder[`fylke-${k}`]).map(([k, f]) => [`fylke-${k}`, f])) };
}

// 5d. Helseforetak: RHF-enes penger fordelt på helseforetakene etter driftskostnader (SSB 14022)
if (existsSync(join(ROOT, 'data/seed/helse.json'))) {
  const h = readJson<any>('data/seed/helse.json');
  kilder.helse = { tittel: h.kilde.tittel, url: h.kilde.url, type: 'offentlig_primær', hentet: String(h.oppdatert ?? '').slice(0, 10),
    tabell: `Tjenesteområde «I alt» og per område, kostnads- og inntektstyper, løpende priser, ${h.forrige}–${h.aar}` };
  kilder['helse-fordeling'] = { tittel: `Beregnet: RHF-ets bevilgning ${AAR} fordelt etter hvert foretaks driftskostnader i ${h.aar} (SSB 14022)`, url: h.kilde.url, type: 'beregning',
    beregning: `Beløp = det RHF-et får i saldert budsjett ${AAR} × foretakets totale driftskostnader i ${h.aar} / summen for alle foretak i regionen. Foretakene har også andre inntekter, og kjøper tjenester av hverandre, så dette er en fordeling, ikke en utbetaling.` };
  const rader = readCsv('data/seed/helseforetak.csv');
  // Innsatsstyrt finansiering (732.76) og momskompensasjon (732.80) er ikke fordelt per RHF i budsjettet.
  // Vi fordeler dem etter regionens somatikk-kostnader (ISF betaler for sykehusbehandling) og totale driftskostnader.
  kilder['helse-rhf-fordeling'] = { tittel: `Beregnet: innsatsstyrt finansiering og momskompensasjon ${AAR} fordelt på RHF-ene (SSB 14022, ${h.aar})`, url: h.kilde.url, type: 'beregning',
    beregning: `ISF (post 732.76) fordeles etter regionens kostnader til somatikk i ${h.aar}. Momskompensasjon (post 732.80) fordeles etter regionens totale driftskostnader. Den faktiske ISF-utbetalingen følger aktiviteten (DRG-poeng) og avregnes i etterkant.` };
  const RHF = ['helse-sor-ost', 'helse-vest', 'helse-midt-norge', 'helse-nord'];
  const regionSum = (rhf: string, f: (x: any) => number) => rader.filter((r) => r.rhf === rhf).reduce((a, r) => a + (h.foretak[r.orgnr] ? f(h.foretak[r.orgnr]) : 0), 0);
  for (const [post, mal] of [['post-732-76', (x: any) => x.tjenester?.SOM ?? 0], ['post-732-80', (x: any) => x.aar?.[h.aar]?.K00 ?? 0]] as [string, (x: any) => number][]) {
    if (!noder[post] || flyt.some((f) => f.fra === post)) continue;
    const tot = flyt.filter((f) => f.til === post).reduce((a, f) => a + f.belop, 0);
    const v = RHF.map((r) => regionSum(r, mal)); const sum = v.reduce((a, b) => a + b, 0);
    if (!sum || !tot) continue;
    const b = v.map((x) => Math.floor(tot * x / sum)); b[v.indexOf(Math.max(...v))] += tot - b.reduce((a, x) => a + x, 0);
    RHF.forEach((r, i) => { if (b[i] > 0 && noder['mottaker-' + r]) flow(post, 'mottaker-' + r, b[i], 'helse-rhf-fordeling'); });
    check(`Fordeling fra ${post}`, flyt.filter((f) => f.fra === post).reduce((a, f) => a + f.belop, 0), tot);
  }
  for (const rhf of RHF) {
    const fra = 'mottaker-' + rhf;
    if (!noder[fra]) { feil.push(`Fant ikke ${fra}`); continue; }
    const liste = rader.filter((r) => r.rhf === rhf).map((r) => {
      const f = h.foretak[r.orgnr];
      if (!f?.aar?.[h.aar]?.K00) { feil.push(`Helseforetak ${r.navn} (${r.orgnr}) mangler tall for ${h.aar}`); return null; }
      return [`hf-${r.orgnr}`, r.navn, f.aar[h.aar].K00, { orgType: r.type, helse: { orgnr: r.orgnr, aar: f.aar, tjenester: f.tjenester } }] as [string, string, number, any];
    }).filter(Boolean) as [string, string, number, any][];
    fordel(fra, liste, 'helseforetak', 'helse-fordeling', 'helse');
  }
}

// 5e. Forskningsrådet: hvem fikk forskningsmidlene (Prosjektbanken), sektor → institusjon
{
  const f = listJson('data/seed').filter((x) => /forskning-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['mottaker-forskningsradet']) {
    const d = readJson<any>(f);
    kilder.forskning = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Fordeling på organisasjon (sektor, type, institusjon), bevilget i ${d.aar}` };
    kilder['forskning-fordeling'] = { tittel: `Beregnet: Forskningsrådets midler i ${AAR} fordelt etter mottakernes andel i ${d.aar} (Prosjektbanken)`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = det Forskningsrådet får i saldert budsjett ${AAR} × mottakerens andel av Forskningsrådets bevilgninger i ${d.aar}. Forskningsrådet får også penger utenom disse postene, og noe brukes til egen drift.` };
    const sek = (n: string) => n.replace(/^ukjent$/i, 'Ukjent mottaker').replace(/^Ukjent Sektor$/, 'Ukjent sektor').replace(/^Øvrige$/, 'Øvrige mottakere');
    // Driftspostene er Forskningsrådets egen drift og fordeles ikke på forskningsmottakere
    const drift = flyt.filter((f) => f.til === 'mottaker-forskningsradet' && /^Driftsutgifter|^Spesielle driftsutgifter/.test(noder[f.fra]?.navn ?? '')).reduce((s, f) => s + f.belop, 0);
    if (drift > 0) { add({ id: 'forsk-drift', type: 'mottaker', navn: 'Forskningsrådets egen drift', orgType: 'drift', side: 'ut', kilde: 'saldert' }); flow('mottaker-forskningsradet', 'forsk-drift', drift, 'saldert'); }
    fordel('mottaker-forskningsradet', d.sektorer.map((s: any) => [`forsk-${slug(s.navn)}`, `Forskning: ${sek(s.navn)}`, s.sum, { orgType: 'forskningssektor', kort: sek(s.navn) }]), 'forskningssektor', 'forskning-fordeling', 'forskning', drift);
    for (const s of d.sektorer) {
      const inst = new Map<string, number>();
      let rest = 0;
      for (const t of s.typer) { for (const i of t.institusjoner) inst.set(i.navn, (inst.get(i.navn) ?? 0) + i.sum); rest += t.resten; }
      const liste: [string, string, number, any][] = [...inst].filter(([, v]) => v > 0).map(([navn, v]) => {
        let id = `forsk-${slug(navn)}`; if (noder[id]) id += '-' + slug(s.navn);
        return [id, titleCaseNo(navn), v, { orgType: 'forskningsmottaker' }];
      });
      if (rest > 0) liste.push([`forsk-${slug(s.navn)}-andre`, `Andre mottakere (${sek(s.navn).toLowerCase()})`, rest, { orgType: 'forskningsmottaker' }]);
      if (liste.length) fordel(`forsk-${slug(s.navn)}`, liste, 'forskningsmottaker', 'forskning-fordeling', 'forskning');
    }
  }
}

// 5f. Kulturrådet og Fond for lyd og bilde: hvem fikk tilskuddene (Kulturdirektoratets vedtaksliste)
// Beløpene er faktiske innvilgede vedtak med bevilgningsår lik budsjettåret, ikke en beregnet fordeling.
let kultur: any = null;
{
  const f = listJson('data/seed').filter((x) => /kultur-\d{4}\.json$/.test(x)).sort().pop();
  if (f) {
    kultur = readJson<any>(f);
    kilder.kultur = { tittel: kultur.kilde.tittel, url: kultur.kilde.url, data: kultur.kilde.data, type: 'offentlig_primær', hentet: kultur.hentet,
      tabell: `Innvilgede vedtak med bevilgningsår ${kultur.aar}, verditype Beløp og Innkjøp (${kultur.vedtak.toLocaleString('nb-NO')} vedtak)`,
      beregning: 'Summert per mottaker (org.nr., ellers navn og fylke). Stipendår og andre verdityper som ikke er kroner er utelatt. Vedtak fattes gjennom året, så summen vokser til året er omme.' };
    const POST: Record<string, string> = { 'Kulturrådet': 'post-320-55', 'Fond for lyd og bilde': 'post-320-51' };
    for (const [navn, k] of Object.entries<any>(kultur.kilder)) {
      const post = POST[navn]; if (!post || !noder[post]) continue;
      const inn = flyt.filter((x) => x.til === post).reduce((s, x) => s + x.belop, 0);
      if (k.sum > inn) { feil.push(`Kultur ${navn}: vedtakene (${k.sum}) er større enn posten (${inn})`); continue; }
      const p = slug(navn);
      const org = k.topp.filter((m: any) => !m.person).slice(0, 40);
      for (const m of org) {
        let id = `kultur-${m.orgnr ?? slug(m.navn)}`; if (noder[id]) id += '-' + p;
        add({ id, type: 'mottaker', navn: titleCaseNo(m.navn.toUpperCase()), orgType: 'kulturmottaker', side: 'ut', kilde: 'kultur', orgnr: m.orgnr ?? undefined });
        flow(post, id, m.sum, 'kultur');
      }
      const vist = org.reduce((s: number, m: any) => s + m.sum, 0);
      if (k.personer.sum > 0) { add({ id: `kultur-${p}-personer`, type: 'mottaker', navn: `Enkeltpersoner (${k.personer.mottakere.toLocaleString('nb-NO')})`, orgType: 'kulturmottaker', side: 'ut', kilde: 'kultur' }); flow(post, `kultur-${p}-personer`, k.personer.sum, 'kultur'); }
      const andre = k.sum - vist - k.personer.sum;
      if (andre > 0) { add({ id: `kultur-${p}-andre`, type: 'mottaker', navn: `Andre organisasjoner (${(k.mottakere - k.personer.mottakere - org.length).toLocaleString('nb-NO')})`, orgType: 'kulturmottaker', side: 'ut', kilde: 'kultur' }); flow(post, `kultur-${p}-andre`, andre, 'kultur'); }
      if (inn - k.sum > 0) { add({ id: `kultur-${p}-ufordelt`, type: 'mottaker', navn: 'Ikke fordelt i vedtakene (ennå)', orgType: 'drift', side: 'ut', kilde: 'kultur',
        forklaring: `Forskjellen mellom bevilgningen og summen av innvilgede vedtak med bevilgningsår ${kultur.aar}. Det kan være vedtak som ikke er fattet ennå, administrasjon som dekkes av posten, eller midler som overføres.` }); flow(post, `kultur-${p}-ufordelt`, inn - k.sum, 'kultur'); }
      check(`Kultur ${navn}`, flyt.filter((x) => x.fra === post).reduce((s, x) => s + x.belop, 0), inn);
      k.node = post;
    }
  }
}

// 5g. Trygd og stønader: hvor mange personer som får hver ytelse, og hvor mye i snitt (SSB 07778)
let ytelser: any = null;
if (existsSync(join(ROOT, 'data/seed/ytelser.json'))) {
  const d = readJson<any>('data/seed/ytelser.json');
  kilder.ytelser = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
    tabell: `Tabell 07778, begge kjønn, år ${d.sist}: «Millionar kroner for busette personar» og «Busette personar med beløp»`, beregning: 'Snitt = sum / antall personer med beløp. Gjelder bosatte personer, så ytelser til personer bosatt i utlandet er ikke med.' };
  const Y: [string, string, string, string][] = [
    ['12', 'Alderspensjon', 'kap-2670', ''],
    ['13', 'Uføretrygd', 'kap-2655', ''],
    ['13B', 'Arbeidsavklaringspenger', 'kap-2651', ''],
    ['17', 'Sykepenger', 'kap-2650', 'Tallet fra SSB tar med sykepenger arbeidsgiveren betaler de første 16 dagene. Budsjettet har bare det folketrygden betaler.'],
    ['16', 'Dagpenger', 'kap-2541', ''],
    ['20', 'Barnetrygd', 'kap-845', 'Utbetales til en av foreldrene, så antallet er mottakere, ikke barn.'],
    ['22', 'Studiestipend', 'kap-2410', 'Med lån som er gjort om til stipend.'],
    ['24', 'Grunn- og hjelpestønad', 'kap-2661', ''],
    ['21', 'Bostøtte', 'post-581-70', ''],
    ['25', 'Kontantstøtte', 'kap-844', ''],
    ['23', 'Sosialhjelp', 'mottaker-kommunene', 'Sosialhjelp betales av kommunene, ikke over statsbudsjettet.'],
  ];
  const s = d.sist, f = String(Number(s) - 1);
  ytelser = { aar: Number(s), kilde: 'ytelser', befolkning: d.ytelser['32']?.aar[s]?.personer ?? null, rader: Y.filter(([k]) => d.ytelser[k]?.aar[s]).map(([k, navn, node, merknad]) => {
    const a = d.ytelser[k].aar[s], p = d.ytelser[k].aar[f];
    if (!noder[node]) feil.push(`Ytelse ${navn}: fant ikke noden ${node}`);
    return { kode: k, navn, node: noder[node] ? node : null, personer: a.personer, sum: a.sum, forrige: p ? { personer: p.personer, sum: p.sum } : null, merknad: merknad || null };
  }) };
}

// 5g2. Hvem som får stønadene, brutt ned på dimensjoner (SSB og Nav, aggregert, aldri personnivå)
let ytelseDimensjoner: any = null;
if (existsSync(join(ROOT, 'data/seed/ytelse-dimensjoner.json'))) {
  const d = readJson<any>('data/seed/ytelse-dimensjoner.json');
  ytelseDimensjoner = { hentet: d.hentet, ytelser: d.ytelser.filter((y: any) => noder[y.node]) };
  for (const y of ytelseDimensjoner.ytelser) for (const dm of y.dimensjoner) {
    if (!dm.rader.length || dm.rader.some((r: any) => !(r.antall >= 0))) feil.push(`Ytelsesdimensjon ${y.node}/${dm.id} har ugyldige rader`);
    // Grupper som dekker alle (kjønn, alder, utdanning, landbakgrunn) skal summere til totalen
    // Kryss (fylke × alder × kjønn): kvinner + menn skal bli begge kjønn i hver celle, og cellene skal summere til landet
    if (dm.kryss) {
      const K = dm.kryss.rader as any[], key = (r: any) => `${r.fylke}|${r.alder}`;
      const begge = new Map(K.filter((r) => r.kjonn === 'Begge kjønn').map((r) => [key(r), r.antall]));
      const km = new Map<string, number>(); for (const r of K) if (r.kjonn !== 'Begge kjønn') km.set(key(r), (km.get(key(r)) ?? 0) + r.antall);
      check(`${y.navn} kryss: kvinner + menn = begge kjønn`, [...begge].filter(([k, v]) => Math.abs((km.get(k) ?? 0) - v) > 6).length, 0);
      if (dm.total) check(`${y.navn} kryss: fylke × alder summerer til landet`, [...begge.values()].reduce((a, b) => a + b, 0), dm.total.antall, dm.total.antall * 0.01);
    }
    if (['kjonn', 'alder', 'utdanning', 'landbakgrunn', 'uforegrad'].includes(dm.id) && dm.total) {
      const sum = dm.rader.reduce((a: number, r: any) => a + r.antall, 0);
      check(`${y.navn} fordelt på ${dm.navn.toLowerCase()}`, sum, dm.total.antall, Math.max(10, dm.total.antall * 5e-4)); // SSB avrunder små tall
    }
  }
  // Aldersjustert andel per fylke (direkte standardisering): fylkets andel i hver aldersgruppe, vektet med hvor stor
  // aldersgruppen er i hele landet. Da sammenlignes fylkene som om de hadde samme alderssammensetning som landet.
  // Folketallet per aldersgruppe i landet = antall mottakere / andel (dimensjonen «alder», samme kilde og år).
  for (const y of ytelseDimensjoner.ytelser) {
    const kx = y.dimensjoner.find((d: any) => d.id === 'fylke-alder'), al = y.dimensjoner.find((d: any) => d.id === 'alder');
    if (!kx?.kryss || !al) continue;
    const K = (kx.kryss.rader as any[]).filter((r) => r.kjonn === 'Begge kjønn' && r.prosent > 0);
    const grupper = [...new Set(K.map((r) => r.alder))] as string[];
    const lo = (a: string) => Number(a.match(/\d+/)![0]), hi = (a: string) => Number(a.match(/(\d+)\D*$/)![1]);
    // Landets folketall i hver aldersgruppe i krysset; slår sammen finere aldersgrupper (f.eks. 18–24 og 25–34 til 18–34)
    const bef = new Map(grupper.map((g) => [g, al.rader.filter((r: any) => r.prosent > 0 && lo(r.navn) >= lo(g) && hi(r.navn) <= hi(g)).reduce((s: number, r: any) => s + r.antall / (r.prosent / 100), 0)]));
    const dekket = al.rader.reduce((s: number, r: any) => s + (r.prosent > 0 ? r.antall : 0), 0), iKryss = grupper.reduce((s, g) => s + al.rader.filter((r: any) => lo(r.navn) >= lo(g) && hi(r.navn) <= hi(g)).reduce((t: number, r: any) => t + r.antall, 0), 0);
    if (Math.abs(dekket - iKryss) > 1) { feil.push(`${y.navn}: aldersgruppene i krysset dekker ikke aldersgruppene i landet`); continue; }
    const tot = [...bef.values()].reduce((a, b) => a + b, 0);
    const fylker = [...new Set(K.map((r) => r.fylke))] as string[];
    const rader = fylker.map((f) => {
      const rs = K.filter((r) => r.fylke === f);
      if (rs.length !== grupper.length) return null;
      // Uten justering, fra de samme tallene: alle mottakere i fylket delt på folketallet i fylket (antall / andel i hver gruppe)
      const uj = Math.round(rs.reduce((s, r) => s + r.antall, 0) / rs.reduce((s, r) => s + r.antall / (r.prosent / 100), 0) * 1000) / 10;
      return { navn: f, antall: rs.reduce((s, r) => s + r.antall, 0), prosent: Math.round(rs.reduce((s, r) => s + r.prosent * bef.get(r.alder)! / tot, 0) * 10) / 10, uj };
    }).filter(Boolean) as { navn: string; antall: number; prosent: number; uj: number }[];
    const storst = [...rader].sort((a, b) => Math.abs(b.prosent - b.uj) - Math.abs(a.prosent - a.uj)).slice(0, 3)
      .map((r) => `${r.navn} ${r.uj.toLocaleString('nb-NO')} % → ${r.prosent.toLocaleString('nb-NO')} %`).join(', ');
    const landet = Math.round(grupper.reduce((s, g) => s + (al.rader.filter((r: any) => lo(r.navn) >= lo(g) && hi(r.navn) <= hi(g)).reduce((t: number, r: any) => t + r.antall, 0)), 0) / tot * 1000) / 10;
    const fi = y.dimensjoner.findIndex((d: any) => d.id === 'fylke');
    y.dimensjoner.splice(fi < 0 ? y.dimensjoner.length : fi + 1, 0, { id: 'fylke-aldersjustert', navn: 'Fylke (aldersjustert)', aar: kx.aar, kilde: kx.kilde, kildeBef: kx.kildeBef, uttrekk: `Beregnet fra «Fylke og alder», ${kx.aar}`,
      rader: rader.map(({ uj, ...r }) => r), rekkefolge: 'fast', maal: 'Aldersjustert andel av befolkningen (beregnet)', total: { antall: kx.total?.antall ?? null, prosent: landet },
      merknad: `Andelen er justert for alder: fylkets andel i hver aldersgruppe (${grupper.join(', ')}) er vektet med hvor mange som er i aldersgruppen i hele landet. Da kan fylker med mange eldre sammenlignes med fylker med mange unge. Antallet er det faktiske antallet mottakere. Landet: ${landet.toLocaleString('nb-NO')} %. Størst forskjell fra andelen uten justering: ${storst}.` });
  }
  // Samme justering per kommune der kilden har kommune × alder (AAP, SSB 13061: tre aldersgrupper). Krysset brukes bare
  // til dette og sendes ikke til appen.
  for (const y of ytelseDimensjoner.ytelser) {
    const ka = y.kommuneAlder; delete y.kommuneAlder;
    const al = y.dimensjoner.find((d: any) => d.id === 'alder'), km = y.dimensjoner.find((d: any) => d.id === 'kommune');
    if (!ka || !al || !km) continue;
    const grupper = [...new Set((ka.rader as any[]).map((r) => r.alder))] as string[];
    const lo = (a: string) => Number(a.match(/\d+/)![0]), hi = (a: string) => Number(a.match(/(\d+)\D*$/)![1]);
    const iGr = (g: string) => al.rader.filter((r: any) => r.prosent > 0 && lo(r.navn) >= lo(g) && hi(r.navn) <= hi(g));
    if (al.rader.some((r: any) => !grupper.some((g) => lo(r.navn) >= lo(g) && hi(r.navn) <= hi(g)))) { feil.push(`${y.navn}: aldersgruppene i kommune × alder dekker ikke landet`); continue; }
    const bef = new Map(grupper.map((g) => [g, iGr(g).reduce((s: number, r: any) => s + r.antall / (r.prosent / 100), 0)]));
    const tot = [...bef.values()].reduce((a, b) => a + b, 0);
    check(`${y.navn}: kommune × alder summerer til landet`, (ka.rader as any[]).reduce((s, r) => s + r.antall, 0), km.total?.antall ?? al.total.antall, (km.total?.antall ?? al.total.antall) * 0.01);
    const uj = new Map((km.rader as any[]).map((r) => [r.navn, r.prosent]));
    const rader = (km.rader as any[]).map((r) => {
      const rs = (ka.rader as any[]).filter((x) => x.kommune === r.navn);
      if (rs.length !== grupper.length || rs.some((x) => x.prosent == null)) return null;
      return { navn: r.navn, antall: r.antall, prosent: Math.round(rs.reduce((s, x) => s + x.prosent * bef.get(x.alder)! / tot, 0) * 10) / 10 };
    }).filter(Boolean) as { navn: string; antall: number; prosent: number }[];
    if (rader.length < km.rader.length * 0.95) { feil.push(`${y.navn}: for få kommuner kunne aldersjusteres (${rader.length} av ${km.rader.length})`); continue; }
    // Størst forskjell blant kommuner med minst 200 mottakere, så små kommuner med tilfeldige utslag ikke dominerer
    const storst = rader.filter((r) => r.antall >= 200 && uj.get(r.navn) != null).sort((a, b) => Math.abs(b.prosent - uj.get(b.navn)) - Math.abs(a.prosent - uj.get(a.navn))).slice(0, 3)
      .map((r) => `${r.navn} ${uj.get(r.navn).toLocaleString('nb-NO')} % → ${r.prosent.toLocaleString('nb-NO')} %`).join(', ');
    const maks = Math.round(Math.max(...rader.filter((r) => r.antall >= 200 && uj.get(r.navn) != null).map((r) => Math.abs(r.prosent - uj.get(r.navn)))) * 10) / 10;
    const i = y.dimensjoner.indexOf(km) + 1;
    y.dimensjoner.splice(i, 0, { id: 'kommune-aldersjustert', navn: 'Kommune (aldersjustert)', aar: ka.aar, kilde: ka.kilde, uttrekk: `Beregnet fra kommune × alder (${grupper.join(', ')}), ${ka.aar}`,
      rader, rekkefolge: 'antall', maal: 'Aldersjustert andel av befolkningen (beregnet)', total: km.total,
      merknad: `Andelen er justert for alder: kommunens andel i hver aldersgruppe (${grupper.join(', ')}) er vektet med hvor mange som er i aldersgruppen i hele landet. Da kan kommuner med mange unge sammenlignes med kommuner med mange eldre. SSB oppgir andelene med én desimal, så i små kommuner er den justerte andelen usikker. Antallet er det faktiske antallet mottakere. Størst forskjell fra andelen uten justering (kommuner med minst 200 mottakere): ${storst}.${maks < 1 ? ` Justeringen endrer andelen med høyst ${maks.toLocaleString('nb-NO')} prosentpoeng i disse kommunene, så alder forklarer lite av forskjellene mellom kommunene.` : ''}` });
  }

  // Uføretrygd per kommune finnes bare samlet for 18–67 år. Her brukes indirekte standardisering: hvor mange mottakere
  // kommunen ville hatt med landets andel i hver aldersgruppe og sitt eget folketall i gruppene (forventet), og så
  // faktisk antall delt på forventet, ganget med landsandelen. Forventet skaleres så summen over kommunene er lik faktisk.
  for (const y of ytelseDimensjoner.ytelser) {
    const kb = y.kommuneBef; delete y.kommuneBef;
    const al = y.dimensjoner.find((d: any) => d.id === 'alder'), km = y.dimensjoner.find((d: any) => d.id === 'kommune');
    if (!kb || !al || !km?.total?.prosent) continue;
    const rate = (kb.grupper as string[]).map((g) => { const r = al.rader.find((x: any) => x.navn === g); return r ? r.prosent / 100 : NaN; });
    if (rate.some((x) => !(x >= 0))) { feil.push(`${y.navn}: aldersgruppene i folketallet finnes ikke i landstallene`); continue; }
    const forv = (navn: string) => (kb.kommuner[navn] as number[]).reduce((s, p, i) => s + p * rate[i], 0);
    const R = (km.rader as any[]).filter((r) => kb.kommuner[r.navn]);
    if (R.length !== km.rader.length) { feil.push(`${y.navn}: folketall mangler for ${km.rader.length - R.length} kommuner`); continue; }
    const c = R.reduce((s, r) => s + r.antall, 0) / R.reduce((s, r) => s + forv(r.navn), 0);
    const rader = R.map((r) => ({ navn: r.navn, antall: r.antall, prosent: Math.round(r.antall / (c * forv(r.navn)) * km.total.prosent * 10) / 10 }));
    const uj = new Map(R.map((r) => [r.navn, r.prosent]));
    const forskjell = (r: any) => Math.abs(r.prosent - uj.get(r.navn));
    const storst = rader.filter((r) => r.antall >= 200).sort((a, b) => forskjell(b) - forskjell(a)).slice(0, 3)
      .map((r) => `${r.navn} ${uj.get(r.navn).toLocaleString('nb-NO')} % → ${r.prosent.toLocaleString('nb-NO')} %`).join(', ');
    y.dimensjoner.splice(y.dimensjoner.indexOf(km) + 1, 0, { id: 'kommune-aldersjustert', navn: 'Kommune (aldersjustert)', aar: km.aar, kilde: km.kilde, kildeBef: kb.kilde,
      uttrekk: `Beregnet fra kommunetallene, landets andel per aldersgruppe (${al.aar}) og folketallet 1. januar ${kb.aar}`,
      rader, rekkefolge: 'antall', maal: 'Aldersjustert andel av befolkningen 18–67 år (beregnet)', total: km.total,
      merknad: `Andelen er justert for alder. Nav oppgir ikke uføretrygd per kommune og alder, så justeringen er indirekte: forventet antall er landets andel i hver aldersgruppe (${(kb.grupper as string[]).join(', ')}) ganget med kommunens folketall i gruppen (SSB 07459, 1. januar ${kb.aar}). Den justerte andelen er faktisk antall delt på forventet, ganget med landsandelen (${km.total.prosent.toLocaleString('nb-NO')} %). Da kan kommuner med mange eldre sammenlignes med kommuner med mange unge. Antallet er det faktiske antallet mottakere. Størst forskjell fra andelen uten justering (kommuner med minst 200 mottakere): ${storst}.` });
  }

}

// 5h. Statlige innkjøpere: største leverandører etter tildelt kontraktsverdi i TED (data/kjopere/, fra innhenteren)
const kjopere: any[] = [];
// Samme format for statlige (data/kjopere) og kommunale innkjøpere (data/kommunale-kjopere). Kommunale kobles til kommune- eller fylkesnoden.
const kjoperNode = (d: any, NODE: Record<string, string>) => d.budsjett?.kommunenummer ? `kommune-${d.budsjett.kommunenummer}` : d.budsjett?.fylkesnummer ? `fylke-${d.budsjett.fylkesnummer}` : [d.budsjett?.node, NODE[d.id], `kap-${d.budsjett?.kapittel}`].find((x) => x && noder[x]) ?? null;
for (const mappe of ['data/kjopere', 'data/kommunale-kjopere']) if (existsSync(join(ROOT, `${mappe}/index.json`))) {
  // Innkjøpere med egen node i strømmen. De regionale helseforetakene kobles til RHF-ets egen node (egen drift og kjøp fra private).
  const NODE: Record<string, string> = { 'oslo-universitetssykehus': 'hf-993467049', 'st-olavs': 'hf-883974832',
    'helse-sor-ost': 'hf-991324968', 'helse-vest': 'hf-983658725', 'helse-midt-norge': 'hf-983658776', 'helse-nord': 'hf-883658752',
    // Innkjøpere som selv er mottaker av kapitlet sitt i strømmen
    'nye-veier': 'mottaker-nye-veier', 'bane-nor': 'mottaker-bane-nor', nav: 'mottaker-nav', politiet: 'mottaker-politiet' };
  for (const k of readJson<any>(`${mappe}/index.json`).kjopere) {
    const f = `${mappe}/${k.id}.json`; if (!existsSync(join(ROOT, f))) continue;
    const d = readJson<any>(f);
    if (!d.leverandorer?.some((l: any) => l.sum_alene_nok > 0 || l.sum_delt_nok > 0 || l.antall_kontrakter > 0)) continue; // ingen tildelinger i TED
    // Selskapsnoder (f.eks. togselskapene) lages lenger ned, så de kontrolleres til slutt
    const node = kjoperNode(d, NODE) ?? d.budsjett?.node ?? null;
    if (!node) feil.push(`Innkjøper ${d.id}: fant ikke noden for kapittel ${d.budsjett?.kapittel}`);
    const kid = `kjoper-${d.id}`;
    const ted = d.kilder?.['ted-sok'];
    kilder[kid] = { tittel: `TED (EUs database over offentlige innkjøp): kontrakter tildelt av ${d.navn} siden ${maanedTekst(d.periode_fra)}`, url: 'https://ted.europa.eu/', data: ted?.url, type: 'offentlig_primær', hentet: d.sist_innhentet,
      tabell: ted?.tittel, beregning: 'Summert per leverandør. Kontrakter delt mellom flere vinnere er holdt utenfor «alene»-summen. Tildelt kontraktsverdi, ikke utbetalinger. Rammeavtaler oppgis ofte med maksimal verdi.' };
    kjopere.push({ id: d.id, navn: d.navn, node, kilde: kid, nivaa: d.budsjett?.nivaa ?? 'stat', fra: d.periode_fra, sum: d.sum_kjent_kontraktsverdi_nok, kunngjoringer: d.antall_kunngjoringer,
      leverandorer: d.leverandorer.length, merknad: d.budsjett?.merknad ?? null, signaler: (d.signaler ?? []).filter((s: any) => s?.tekst).map((s: any) => ({ type: s.type, tekst: s.tekst })),
      topp: d.leverandorer.slice(0, 25).map((l: any) => ({ orgnr: /^\d{9}$/.test(l.orgnr ?? '') ? l.orgnr : '', navn: l.navn ?? d.aktorer?.[l.orgnr]?.navn ?? `Org.nr. ${l.orgnr}`, land: l.land, sum: l.sum_alene_nok, antall: l.antall_kontrakter, delt: l.sum_delt_nok, ettTilbud: l.ett_tilbud, utenKonk: l.uten_konkurranse })) });
  }
}
// På tvers av innkjøperne: de største leverandørene, med felles anskaffelser telt én gang (data/kjopere/leverandorer.json)
let leverandorer: any = null, leverandorerKommunal: any = null;
const lesLeverandorer = (mappe: string, kildeId: string, hva: string) => {
  if (!existsSync(join(ROOT, `${mappe}/leverandorer.json`))) return null;
  const d = readJson<any>(`${mappe}/leverandorer.json`);
  kilder[kildeId] = { tittel: `TED: tildelte kontrakter fra ${d.antall_innkjopere} ${hva}, samlet per leverandør`, url: 'https://ted.europa.eu/', data: d.kilder?.['ted-sok']?.url, type: 'offentlig_primær', hentet: d.generert,
    tabell: 'Kontraktstildelinger over EØS-terskelverdi', beregning: String(d.merknad ?? '').replace(/ i samme mappe/, '').replace(/sum_delt_nok er verdien/, 'Beløpet merket «delt» er verdien') };
  return { kilde: kildeId, antall: d.antall_leverandorer, sum: d.sum_alene_nok, andelTopp10: d.andel_topp10, innkjopere: d.antall_innkjopere,
    fra: kjopere.map((k) => k.fra).sort()[0] ?? null,
    topp: d.leverandorer.filter((l: any) => l.sum_alene_nok > 0).map((l: any) => ({ orgnr: /^\d{9}$/.test(l.orgnr ?? '') ? l.orgnr : '', navn: l.navn ?? `Org.nr. ${l.orgnr}`, land: l.land ?? null,
      sum: l.sum_alene_nok, delt: l.sum_delt_nok ?? 0, antall: l.antall_kontrakter, ettTilbud: l.ett_tilbud ?? 0, utenKonk: l.uten_konkurranse ?? 0, status: l.status_brreg ?? null,
      kjopere: (l.kjopere ?? []).map((k: any) => ({ id: k.id, navn: k.navn, sum: k.sum_alene_nok, antall: k.antall_kontrakter, node: kjopere.find((x) => x.id === k.id)?.node ?? null })) })) };
};
leverandorer = lesLeverandorer('data/kjopere', 'leverandorer', 'statlige innkjøpere');
leverandorerKommunal = lesLeverandorer('data/kommunale-kjopere', 'leverandorer-kommunal', 'kommuner og fylkeskommuner');

// 5i. Jordbruket: produksjons- og avløsertilskudd per foretak (Landbruksdirektoratet), fylke → foretak
let landbruk: any = null;
{
  const f = listJson('data/seed').filter((x) => /landbruk-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-1150-74']) {
    const d = readJson<any>(f);
    kilder.landbruk = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Ett beløp per foretak: sum_produksjons_og_avloesertilskudd (${d.antall.toLocaleString('nb-NO')} foretak)`, beregning: 'Summert per fylke (to første sifre i kommunenummeret). Utbetalte søknader har godkjente verdier, søknader under behandling har omsøkte verdier.' };
    kilder['landbruk-fordeling'] = { tittel: `Beregnet: Direkte tilskudd i ${AAR} fordelt etter foretakenes andel i søknadsår ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 1150.74 i saldert budsjett ${AAR} × foretakets (eller fylkets) andel av produksjons- og avløsertilskuddet i ${d.aar}. Panelet viser de faktiske beløpene fra ${d.aar}. Posten dekker også andre direkte tilskudd enn disse.` };
    const fy = (k: string) => String(kostra?.fylker?.[k + '00']?.navn ?? (k === '03' ? 'Oslo' : k)).split(' - ')[0].replace(/ fylkeskommune$/, '').replace(/^Oslo kommune$/, 'Oslo');
    const fylker = Object.entries<any>(d.fylker).filter(([, v]) => v.sum > 0);
    fordel('post-1150-74', fylker.map(([k, v]) => [`landbruk-${k}`, `Jordbruksforetak i ${fy(k)}`, v.sum, { orgType: 'jordbruk', kort: fy(k) }]), 'jordbruk', 'landbruk-fordeling', 'landbruk');
    for (const [k, v] of fylker) {
      const liste: [string, string, number, any][] = v.topp.map((t: any) => [`landbruk-${t.orgnr}`, titleCaseNo(t.navn.toUpperCase()), t.sum, { orgType: 'jordbruksforetak', orgnr: t.orgnr }]);
      const rest = v.sum - v.topp.reduce((s: number, t: any) => s + t.sum, 0);
      if (rest > 0) liste.push([`landbruk-${k}-andre`, `Andre foretak i ${fy(k)} (${(v.antall - v.topp.length).toLocaleString('nb-NO')})`, rest, { orgType: 'jordbruksforetak' }]);
      fordel(`landbruk-${k}`, liste, 'jordbruksforetak', 'landbruk-fordeling', 'landbruk');
    }
    landbruk = { aar: d.aar, kilde: 'landbruk', total: d.total, antall: d.antall, median: d.median, p90: d.p90, topp10andel: d.topp10andel, ordninger: d.ordninger,
      fylker: Object.fromEntries(fylker.map(([k, v]) => [`landbruk-${k}`, { navn: fy(k), sum: v.sum, antall: v.antall, topp: v.topp }])), topp: d.topp.slice(0, 25), kommuner: d.kommuner };
  }
}

// 5i2. Pristilskudd (kap. 1150 post 73): delen som utbetales til industriforetakene selv (Landbruksdirektoratet),
// resten er tilskudd som går gjennom meieriene og slakteriene til produsentene og har ingen åpen fordeling per mottaker
{
  const f = listJson('data/seed').filter((x) => /pristilskudd-\d{4}\.json$/.test(x)).sort().pop();
  const post = noder['post-1150-73'];
  if (f && post) {
    const d = readJson<any>(f);
    const regn = post.regnskap?.[d.aar];
    const brukt = regn && regn.mnd === 12 ? regn.regnskap : 0;
    kilder.pristilskudd = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Ett beløp per ordning per foretak (${d.antall} foretak): ${Object.keys(d.ordninger).join(', ').toLowerCase()}`, beregning: 'Ordningene summeres per foretak.' };
    kilder['pristilskudd-fordeling'] = { tittel: `Beregnet: Pristilskudd i ${AAR} fordelt etter utbetalingene i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 1150.73 i saldert budsjett ${AAR} × foretakets andel av posten i statsregnskapet ${d.aar}${brukt ? ` (${Math.round(brukt / 1e6).toLocaleString('nb-NO')} mill. kr)` : ''}. ` +
        `Industriforetakene fikk ${Math.round(d.total / 1e6).toLocaleString('nb-NO')} mill. kr. Resten er distrikts-, grunn- og kvalitetstilskudd som betales ut gjennom meieriene og slakteriene til produsentene, og som ikke er publisert per mottaker.` };
    const topp = d.foretak.slice(0, 40);
    const liste: [string, string, number, any][] = topp.map((t: any) => [`pris-${t.orgnr}`, titleCaseNo(t.navn.toUpperCase()), t.sum, { orgType: 'næringsmiddelindustri', orgnr: t.orgnr }]);
    const andre = d.total - topp.reduce((s: number, t: any) => s + t.sum, 0);
    if (andre > 0) liste.push(['pris-andre', `Andre industriforetak (${d.antall - topp.length})`, andre, { orgType: 'næringsmiddelindustri' }]);
    if (brukt > d.total) liste.push(['pris-produsenter', 'Pristilskudd til produsentene via meierier og slakterier', brukt - d.total, { orgType: 'jordbruk' }]);
    fordel('post-1150-73', liste, 'næringsmiddelindustri', 'pristilskudd-fordeling', 'pristilskudd');
  }
}

// 5i3. CO2-kompensasjon (kap. 1420 post 74) per virksomhet: Miljødirektoratets liste over kompensasjon per anlegg.
// Støtteåret betales ut året etter, så budsjettåret bruker støtteåret før.
{
  const fil = join(ROOT, 'data/seed/co2-kompensasjon.json');
  if (existsSync(fil) && noder['mottaker-co2-kompensasjon']) {
    const d = readJson<any>('data/seed/co2-kompensasjon.json');
    const aar = Math.max(...Object.keys(d.sum).map(Number).filter((a) => a < AAR && d.sum[a] > 0));
    const per = new Map<string, { navn: string; sum: number; anlegg: number }>();
    for (const a of d.anlegg) {
      const v = a.aar[aar] ?? 0; if (!(v > 0)) continue;
      const f = a.foretak ?? { orgnr: a.orgnr, navn: a.navn };
      const x = per.get(f.orgnr) ?? per.set(f.orgnr, { navn: titleCaseNo(f.navn), sum: 0, anlegg: 0 }).get(f.orgnr)!;
      x.sum += v; x.anlegg++;
    }
    kilder.co2 = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Kolonnen «Kompensasjon støtteår ${aar}» (${per.size} virksomheter)`, beregning: 'Anleggene summeres per foretak (juridisk enhet i Enhetsregisteret).' };
    kilder['co2-fordeling'] = { tittel: `Beregnet: CO2-kompensasjon i ${AAR} fordelt etter kompensasjonen for støtteår ${aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Kompensasjonen for støtteår ${aar} betales ut i ${aar + 1}. Beløp = posten i saldert budsjett ${AAR} × virksomhetens andel av kompensasjonen for støtteår ${aar} (${Math.round(d.sum[aar] / 1e6).toLocaleString('nb-NO')} mill. kr).` };
    fordel('mottaker-co2-kompensasjon', [...per].map(([o, x]) => [`co2-${o}`, x.navn, x.sum, { orgType: 'selskap', orgnr: o }]), 'selskap', 'co2-fordeling', 'co2');
  }
}

// 5i4. Landbrukets utviklingsfond (kap. 1150 post 50): utbetalt per ordning i fondets årsrapport, med forvalteren
{
  const f = listJson('data/seed').filter((x) => /luf-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-1150-50'] && !flyt.some((x) => x.fra === 'post-1150-50')) {
    const d = readJson<any>(f);
    kilder.luf = { tittel: d.kilde.tittel, url: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Tabell 3.4, kolonnen «Utbetalt i 2025»', beregning: d.merknad };
    kilder['luf-fordeling'] = { tittel: `Beregnet: tilskuddet til Landbrukets utviklingsfond i ${AAR} fordelt etter utbetalingene per ordning i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 1150.50 i saldert budsjett ${AAR} × ordningens andel av utbetalingene fra fondet i ${d.aar}. Forvalteren fordeler pengene videre til søkerne.` };
    const ORG: Record<string, string> = { 'Stiftelsen Norsk Mat': '990675627' };
    fordel('post-1150-50', d.ordninger.map((o: any) => {
      const orgnr = o.ordning === 'Stiftinga Norsk Mat' ? ORG[o.forvalter] : undefined;
      return [`luf-${slug(o.ordning)}`, orgnr ? 'Stiftelsen Norsk Mat' : o.ordning, o.utbetalt,
        { orgType: orgnr ? 'stiftelse' : 'ordning', ...(orgnr ? { orgnr } : { merknad: `Forvaltes av ${o.forvalter}, som fordeler pengene videre til søkerne.` }) }];
    }), 'ordning', 'luf-fordeling', 'luf');
  }
}

// 5i5. Investeringslån til sykehusbygg (kap. 732 post 82): beløpet per prosjekt i oppdragsdokumentene for budsjettåret
{
  const fil = `data/seed/sykehuslan-${AAR}.json`;
  if (existsSync(join(ROOT, fil)) && noder['post-732-82'] && !flyt.some((x) => x.fra === 'post-732-82')) {
    const d = readJson<any>(fil);
    kilder.sykehuslan = { tittel: d.kilde.tittel, url: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Kap 732, post 82 Investeringslån, beløp per prosjekt', beregning: d.merknad };
    const tot = flyt.filter((x) => x.til === 'post-732-82').reduce((a, x) => a + x.belop, 0);
    if (tot !== d.sum) feil.push(`Sykehuslån: oppdragsdokumentene har ${d.sum}, posten er ${tot}`);
    else for (const p of d.prosjekter) {
      const id = `sykehuslan-${slug(p.prosjekt)}`;
      add({ id, type: 'mottaker', navn: p.prosjekt, orgType: 'sykehusprosjekt', side: 'ut', kilde: 'sykehuslan',
        merknad: `Lån til ${p.rhf}. Prosjektet hører til ${p.helseforetak}. Lånet skal betales tilbake.` });
      flow('post-732-82', id, p.belop, 'sykehuslan');
    }
  }
}

// 5m. Persontog: kap. 1352 post 70 fordelt på togoperatørene etter utbetalt vederlag (Jernbanedirektoratets årsrapport)
{
  const f = listJson('data/seed').filter((x) => /persontog-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-1352-70']) {
    const d = readJson<any>(f);
    kilder.persontog = { tittel: d.kilde.tittel, url: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Tabell 17, kolonnen «Utbetalt» (1000 kr)', beregning: d.merknad };
    kilder['persontog-fordeling'] = { tittel: `Beregnet: post 1352.70 i ${AAR} fordelt etter utbetalt vederlag per togoperatør i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 1352.70 i saldert budsjett ${AAR} × operatørens andel av vederlaget som faktisk ble utbetalt i ${d.aar}. Vygruppen har to avtaler (Østlandet 1 og 2) som er slått sammen.` };
    const per = new Map<string, { navn: string; orgnr: string | null; sum: number; avtaler: string[] }>();
    for (const a of d.avtaler) {
      const k = a.orgnr ?? slug(a.operator);
      const v = per.get(k) ?? { navn: a.operator, orgnr: a.orgnr, sum: 0, avtaler: [] as string[] };
      v.sum += a.utbetalt; v.avtaler.push(`${a.avtale}: ${(a.utbetalt / 1000).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mill kr`);
      per.set(k, v);
    }
    fordel('post-1352-70', [...per.entries()].map(([k, v]) => [`tog-${k}`, v.navn, v.sum,
      { orgType: 'selskap', orgnr: v.orgnr ?? undefined, merknad: `Trafikkavtaler med Jernbanedirektoratet. Utbetalt i ${d.aar}: ${v.avtaler.join('; ')}.` }]), 'selskap', 'persontog-fordeling', 'persontog');
  }
}

// 5m2. Private grunnskoler: kap. 228 post 70 fordelt på skoleeierne etter elevtall (Nasjonalt skoleregister, Udir).
// Statstilskuddet per elev varierer med skolestørrelse og kommune, så beløpet per skoleeier er et anslag.
if (existsSync(join(ROOT, 'data/seed/privatskoler.json')) && noder['post-228-70'] && !flyt.some((f) => f.fra === 'post-228-70')) {
  const d = readJson<any>('data/seed/privatskoler.json');
  kilder.privatskoler = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet, beregning: d.merknad };
  kilder['privatskoler-fordeling'] = { tittel: `Beregnet: post 228.70 i ${AAR} fordelt på skoleeierne etter elevtall i grunnskolen`, url: d.kilde.url, type: 'beregning',
    beregning: `Beløp = post 228.70 (private grunnskoler) i saldert budsjett ${AAR} × skoleeierens andel av elevene i private grunnskoler i Nasjonalt skoleregister. `
      + 'Tilskuddet per elev er høyere for små skoler og varierer med kommunens utgifter, så beløpet er et anslag. Posten dekker også norske skoler i utlandet. De 80 største skoleeierne vises hver for seg.' };
  const e = (d.eiere as any[]).filter((x) => x.gs > 0).sort((a, b) => b.gs - a.gs);
  const topp = e.slice(0, 80), rest = e.slice(80);
  fordel('post-228-70', [
    ...topp.map((x) => [`privatskole-${x.orgnr}`, titleCaseNo(x.navn), x.gs, { orgType: 'skole', orgnr: x.orgnr,
      merknad: `${x.gs.toLocaleString('nb-NO')} elever i grunnskolen (${x.skoler.length === 1 ? x.skoler[0] : `${x.skoler.length} skoler`}).` }] as [string, string, number, any]),
    ['privatskole-andre', `Andre private grunnskoler (${rest.length})`, rest.reduce((t, x) => t + x.gs, 0), { orgType: 'skole' }],
  ], 'skole', 'privatskoler-fordeling', 'privatskoler');
}

// 5m3. Private høyskoler: kap. 260 post 70 fordelt etter statstilskuddet hver fikk i siste årsregnskap (DBH tabell 703)
{
  const f = listJson('data/seed').filter((x) => /private-hoyskoler-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-260-70'] && !flyt.some((x) => x.fra === 'post-260-70')) {
    const d = readJson<any>(f);
    kilder['private-hoyskoler'] = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet };
    kilder['private-hoyskoler-fordeling'] = { tittel: `Beregnet: post 260.70 i ${AAR} fordelt etter statstilskuddet hver høyskole fikk i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 260.70 i saldert budsjett ${AAR} × høyskolens andel av statstilskuddet fra KD til drift i årsregnskapet for ${d.aar} (DBH tabell 703, note 1). Høyskoler som ikke rapporterer til DBH, er ikke med.` };
    fordel('post-260-70', (d.institusjoner as any[]).map((x) => [`hoyskole-${x.orgnr}`, x.navn, x.tilskudd,
      { orgType: 'høyskole', orgnr: x.orgnr, merknad: `Statstilskudd fra KD til drift i ${d.aar}: ${(x.tilskudd / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mill kr.` }] as [string, string, number, any]),
      'høyskole', 'private-hoyskoler-fordeling', 'private-hoyskoler');
  }
}

// 5n. Byområdene: kap. 1332 post 66 fordelt på byvekst- og belønningsavtalene (Statens vegvesens årsrapport)
{
  const f = listJson('data/seed').filter((x) => /byomrader-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-1332-66']) {
    const d = readJson<any>(f);
    kilder.byomrader = { tittel: d.kilde.tittel, url: d.kilde.url, type: 'offentlig_primær', hentet: d.hentet, tabell: 'Resultat 2025 per byområde og tilskudd', beregning: d.merknad };
    kilder['byomrader-fordeling'] = { tittel: `Beregnet: post 1332.66 i ${AAR} fordelt etter hva hvert byområde faktisk fikk i ${d.aar}`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 1332.66 i saldert budsjett ${AAR} × byområdets andel av resultatet i ${d.aar}. Avtalene har ulike satser per år, så fordelingen i ${AAR} kan avvike.` };
    const mill = (x: number) => x.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
    fordel('post-1332-66', d.omrader.map((o: any) => {
      const deler = Object.entries<number>(o.deler), sum = deler.reduce((s, [, v]) => s + v, 0);
      return [`byomrade-${o.id}`, `Byavtalen for ${o.navn}`, Math.round(sum * 1e6), { orgType: 'offentlig', kort: o.navn,
        merknad: `Pengene går til ${o.parter}. Brukt i ${d.aar}: ${deler.map(([k, v]) => `${k} ${mill(v)} mill kr`).join('; ')}.` }];
    }), 'offentlig', 'byomrader-fordeling', 'byomrader');
  }
}

// 5j. Universiteter og høyskoler: post 260.50 fordelt på institusjonene etter bevilgningsinntekten fra KD (DBH)
let uh: any = null;
{
  const f = listJson('data/seed').filter((x) => /uh-\d{4}\.json$/.test(x)).sort().pop();
  if (f && noder['post-260-50']) {
    const d = readJson<any>(f);
    // Saldobalansen har også direktorater og andre virksomheter under KD; bare utdanningsinstitusjonene får post 50.
    const inst = d.institusjoner.filter((i: any) => /UNIVERSITET|HØGSKOL|HØYSKOL|HØGSKULE|ALLASKUVLA|NTNU|OSLOMET/i.test(i.navn));
    kilder.uh = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Tabell 700, årsregnskap ${d.aar}, konto ${d.konti.join(', ')} (inntekt fra bevilgning fra Kunnskapsdepartementet)`, beregning: 'Summert per organisasjonsnummer. Videreformidlet bevilgning er holdt utenfor.' };
    kilder['uh-fordeling'] = { tittel: `Beregnet: post 260.50 i ${AAR} fordelt etter institusjonenes bevilgning fra KD i ${d.aar} (DBH)`, url: d.kilde.url, type: 'beregning',
      beregning: `Beløp = post 260.50 i saldert budsjett ${AAR} × institusjonens andel av bevilgningsinntekten fra KD i årsregnskapet ${d.aar}. Den faktiske fordelingen står i Prop. 1 S og tildelingsbrevene.` };
    fordel('post-260-50', inst.map((i: any) => [`uh-${i.orgnr}`, titleCaseNo(i.navn).replace(/^Norges Teknisk-Naturvitenskapelige Universitet NTNU$/, 'NTNU'), i.bevilgning, { orgType: 'universitet', orgnr: i.orgnr }]), 'universitet', 'uh-fordeling', 'uh');
    uh = { aar: d.aar, kilde: 'uh', institusjoner: inst };
    // Universitetene og høyskolene som innkjøpere kobles til institusjonsnoden i stedet for kapitlet
    const UHK: Record<string, string> = { uio: '971035854', ntnu: '974767880', uib: '874789542', uit: '970422528', oslomet: '997058925', nmbu: '969159570',
      nhh: '974789523', uis: '971564679', uia: '970546200', usn: '911770709', hvl: '917641404', nord: '970940243', inn: '918108467' };
    for (const k of kjopere) if (UHK[k.id] && noder[`uh-${UHK[k.id]}`]) k.node = `uh-${UHK[k.id]}`;
  }
}

// 5c. Støtteregisteret: hvem fikk støtte fra Enova, Innovasjon Norge osv. (data/seed/stotte-YYYY.json)
let stotte: any = null;
{
  const f = listJson('data/seed').filter((x) => /stotte-\d{4}\.json$/.test(x)).sort().pop();
  if (f) {
    const d = readJson<any>(f);
    const map = new Map(readCsv('data/seed/stottegivere.csv').map((r) => [r.giver, r]));
    kilder[`stotte${d.aar}`] = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: 'Støttetildelinger med tildelingsdato i året, alle givere', beregning: 'Summert per giver og mottaker (orgnr). Tildelt beløp, ikke nødvendigvis utbetalt samme år.' };
    stotte = { aar: d.aar, kilde: `stotte${d.aar}`, tildelinger: d.tildelinger, givere: d.givere.map((g: any) => {
      const m = map.get(g.navn);
      const node = m?.node && noder[m.node] ? m.node : null;
      if (m?.node && !node) feil.push(`Støttegiver ${g.navn}: fant ikke noden ${m.node}`);
      return { ...g, node, merknad: m?.merknad || null, skatt: g.navn === 'SKATTEETATEN' };
    }) };
  }
  // Kulturtilskuddene vises sammen med Støtteregisteret, som egne givere med egen kilde
  if (kultur) {
    stotte ??= { aar: kultur.aar, kilde: 'kultur', tildelinger: 0, givere: [] };
    const MERK: Record<string, string> = {
      'Kulturrådet': 'Norsk kulturfond (kap. 320 post 55). Innkjøpsordningene for litteratur er med, og gir store beløp til forlagene.',
      'Fond for lyd og bilde': 'Kap. 320 post 51.',
      'Statens kunstnerstipend': 'Bare stipend gitt som beløp. Arbeidsstipend og garantiinntekter gis i stipendår og er ikke med her (kap. 320 post 72 og 73).',
      'Kulturdirektoratet': 'Ordninger Kulturdirektoratet forvalter direkte, blant annet for nasjonale minoriteter og amatørteater.',
      'Spillemidler': 'Spillemidler fra Norsk Tipping. Pengene går ikke gjennom statsbudsjettet.',
    };
    const kap: Record<string, string> = { 'Statens kunstnerstipend': 'post-320-72', 'Kulturdirektoratet': 'kap-320' };
    for (const [navn, k] of Object.entries<any>(kultur.kilder)) stotte.givere.push({
      orgnr: 'kultur-' + slug(navn), navn, sum: k.sum, antall: k.antall, antallMottakere: k.mottakere, instrument: {}, kilde: 'kultur', aar: kultur.aar,
      mottakere: k.topp.map((m: any) => ({ orgnr: m.orgnr ?? '', navn: m.navn, sum: m.sum, antall: m.antall, formaal: kultur.ordninger[m.ordning] ?? m.ordning, person: m.person, fylke: m.fylke })),
      resten: k.resten, node: k.node ?? (noder[kap[navn]] ? kap[navn] : null), merknad: MERK[navn] ?? null, skatt: false,
    });
  }
}

// 5n. Navngitte tilskudd: Prop. 1 S fra Kultur- og likestillingsdepartementet, vedlegg «Fordeling av enkeltstående tilskudd».
// Teatre, orkestre, museer, festivaler og organisasjoner med eget beløp på posten. Beløpene er regjeringens forslag;
// postens saldert beløp fordeles etter dem. Tas bare med når de navngitte dekker minst halvparten av posten.
{
  const f = 'data/seed/navngitte-tilskudd-2026.csv';
  if (existsSync(join(ROOT, f))) {
    const beregn = `Mottakerens beløp = beløpet i tabellen. Er summen for posten større enn postens saldert beløp, skaleres alle ned forholdsmessig. Det som ikke er navngitt, står som «Ikke navngitt i proposisjonen».`;
    kilder['prop-tilskudd-kud'] = { tittel: 'Kultur- og likestillingsdepartementet: Prop. 1 S (2025–2026), vedlegg 2 «Fordeling av enkeltstående tilskudd»',
      url: 'https://www.regjeringen.no/contentassets/10cf7bc0012f4aae94edda040d54b011/no/pdfs/prp202520260001kuddddpdfs.pdf', type: 'offentlig_primær',
      tabell: 'Tabellene per kapittel og post, kolonnen «Forslag 2026» (1000 kr). Tatt inn i data/seed/navngitte-tilskudd-2026.csv.', beregning: beregn };
    kilder['prop-tilskudd-kd'] = { tittel: 'Kunnskapsdepartementet: Prop. 1 S (2025–2026), tabeller over tilskotsmottakarar under kap. 224, 225, 227 og 228',
      url: 'https://www.regjeringen.no/contentassets/72218bc7254643a9be7a159542838324/nn-no/pdfs/prp202520260001_kdddddpdfs.pdf', type: 'offentlig_primær',
      tabell: 'Kap. 224 post 70, kap. 227 post 78 og kap. 228 post 79: tilskot 2026 (1000 kr). Kap. 225 post 74 og 75: tildelingane i 2025 (kroner), brukt som fordeling av posten i 2026. Tatt inn i data/seed/navngitte-tilskudd-2026.csv.', beregning: beregn };
    kilder['prop-tilskudd-bfd'] = { tittel: 'Barne- og familiedepartementet: Prop. 1 S (2025–2026), «Oversikt over einskildståande tilskot»',
      url: 'https://www.regjeringen.no/contentassets/c758f24128ea4f0486bee5386835cf99/nn-no/pdfs/prp202520260001bfddddpdfs.pdf', type: 'offentlig_primær',
      tabell: 'Tabellen over einskildståande tilskot (kap./post og namn, utan beløp). Bare poster med éin namngitt mottakar er tatt med, og mottakaren får heile posten (saldert budsjett 2026).', beregning: 'Mottakaren får heile posten.' };
    kilder['prop-tilskudd-sd'] = { tittel: 'Samferdselsdepartementet: Prop. 1 S (2025–2026), kap. 1370 Posttjenester',
      url: 'https://www.regjeringen.no/contentassets/2eaad89d75a84555b16981e2943b3278/no/pdfs/prp202520260001_sddddpdfs.pdf', type: 'offentlig_primær',
      tabell: 'Kap. 1370 post 70 Kjøp av posttjenester: statens kjøp av ulønnsomme posttjenester fra Posten Bring AS (tidligere Posten Norge AS), som har leveringsplikten.', beregning: 'Mottakeren får hele posten (saldert budsjett 2026).' };
    const perPost = new Map<string, { navn: string; kr: number; kilde: string }[]>();
    for (const r of readCsv(f)) {
      const id = `post-${r.kap}-${r.post}`;
      perPost.set(id, [...(perPost.get(id) ?? []), { navn: r.navn, kr: Math.round(Number(r.tusen_kr) * 1000), kilde: `prop-tilskudd-${r.kilde}` }]);
    }
    const harUt = new Set(flyt.map((x) => x.fra));
    const perNavn = new Map<string, string>();
    for (const [id, liste] of perPost) {
      if (!noder[id] || harUt.has(id)) continue;
      const inn = flyt.filter((x) => x.til === id).reduce((a, x) => a + x.belop, 0);
      const sum = liste.reduce((a, x) => a + x.kr, 0);
      if (!(inn > 0) || sum < inn * 0.5) continue;
      const k = Math.min(1, inn / sum);
      let fordelt = 0;
      for (const m of liste) {
        const b = Math.floor(m.kr * k);
        if (b <= 0) continue;
        const [hoved, ...del] = m.navn.split(' – ');
        let nid = perNavn.get(hoved);
        if (!nid) {
          nid = `tilsk-${slug(hoved)}`;
          if (!noder[nid]) add({ id: nid, type: 'mottaker', navn: hoved, orgType: 'organisasjon', side: 'ut', kilde: m.kilde, beregnet: k < 1 || undefined } as GNode);
          perNavn.set(hoved, nid);
        }
        if (del.length) noder[nid].merknad = [noder[nid].merknad, `${del.join(' – ')} (kap. ${id.slice(5).replace('-', ', post ')})`].filter(Boolean).join('; ');
        flow(id, nid, b, m.kilde); fordelt += b;
      }
      if (inn - fordelt > 0) {
        add({ id: `${id}-ikke-navngitt`, type: 'mottaker', navn: 'Ikke navngitt i proposisjonen', orgType: 'drift', side: 'ut', kilde: liste[0].kilde,
          forklaring: 'Den delen av posten som proposisjonen ikke fordeler på navngitte mottakere, eller endringer Stortinget gjorde i behandlingen.' });
        flow(id, `${id}-ikke-navngitt`, inn - fordelt, liste[0].kilde);
      }
      check(`Navngitte tilskudd fra ${id}`, flyt.filter((x) => x.fra === id).reduce((a, x) => a + x.belop, 0), inn);
    }
  }
}

// 5o. Tilskudd.no: statlige tilskudd til frivillige og ideelle organisasjoner, per budsjettpost og organisasjon
// Hver ordning oppgir kapittel og post. Organisasjonene får postens beløp i år etter sin andel av tildelingene i fjor.
// Dekker tildelingene bare en del av posten, får organisasjonene omtrent fjorårets beløp, og resten står som ikke fordelt.
let tilskudd: any = null;
{
  const f = listJson('data/seed').filter((x) => /tilskudd-\d{4}\.json$/.test(x)).sort().pop();
  if (f) {
    const d = readJson<any>(f);
    const ordn = new Map<string, any>(d.ordninger.map((o: any) => [o.dt, o]));
    kilder.tilskudd = { tittel: d.kilde.tittel, url: d.kilde.url, data: d.kilde.data, type: 'offentlig_primær', hentet: d.hentet,
      tabell: `Alle tildelinger i budsjettåret ${d.aar} (Excel-nedlasting), og finansieringen (kap./post) fra hver ordnings side`, beregning: 'Summert per post og organisasjonsnummer. Bare ordninger som finansieres fra én post er med.' };
    kilder['tilskudd-fordeling'] = { tittel: `Beregnet: postene i ${AAR} fordelt etter organisasjonenes tildelinger i ${d.aar} (tilskudd.no)`, url: d.kilde.url, type: 'beregning',
      beregning: `Organisasjonens beløp = postens beløp i saldert budsjett ${AAR} × organisasjonens tildeling i ${d.aar} / det største av postens beløp og summen av tildelingene. Er tildelingene mindre enn posten, står resten som ikke fordelt. Poster der tildelingene er over 30 % større enn posten er utelatt, fordi ordningen trolig har byttet post.` };
    const harUt = new Set(flyt.map((x) => x.fra));
    const perOrg = new Map<string, string>(); // orgnr → eksisterende node
    for (const n of Object.values(noder)) if (n.type === 'mottaker' && n.orgnr && !harUt.has(n.id)) perOrg.set(n.orgnr, n.id);
    const mill = (x: number) => (x / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 1 });
    const merk = new Map<string, string[]>();
    const brukt: any[] = [];
    for (const [post, p] of Object.entries<any>(d.poster)) {
      const id = 'post-' + post.replace('.', '-');
      if (!noder[id] || harUt.has(id)) continue;
      const inn = flyt.filter((x) => x.til === id).reduce((a, x) => a + x.belop, 0);
      if (!(inn > 0) || p.sum > inn * 1.3) continue;
      const base = Math.max(p.sum, inn);
      let fordelt = 0;
      const ordTxt = p.ordninger.map((o: string) => ordn.get(o)?.tittel).filter(Boolean).join('; ');
      for (const m of p.topp) {
        const b = Math.floor(inn * m.sum / base);
        if (b <= 0) continue;
        let nid = m.orgnr ? perOrg.get(m.orgnr) : undefined;
        if (!nid) {
          nid = m.orgnr ? `org-${m.orgnr}` : `org-${slug(m.navn)}`;
          if (!noder[nid]) add({ id: nid, type: 'mottaker', navn: titleCaseNo(m.navn.toUpperCase()), orgType: 'organisasjon', side: 'ut', kilde: 'tilskudd', beregnet: true, orgnr: m.orgnr || undefined });
          if (m.orgnr) perOrg.set(m.orgnr, nid);
        }
        if (nid.startsWith('org-')) merk.set(nid, [...(merk.get(nid) ?? []), ...Object.entries<number>(m.ordninger).map(([o, v]) => `${ordn.get(o)?.tittel ?? o} (kap. ${post.replace('.', ', post ')}): ${mill(v)} mill kr`)]);
        flow(id, nid, b, 'tilskudd-fordeling'); fordelt += b;
      }
      const andre = Math.floor(inn * p.rest.sum / base);
      if (andre > 0) {
        add({ id: `${id}-tilskudd-andre`, type: 'mottaker', navn: `Andre organisasjoner (${p.rest.antall.toLocaleString('nb-NO')})`, orgType: 'organisasjon', side: 'ut', kilde: 'tilskudd', beregnet: true,
          forklaring: `Organisasjoner utenom de ${p.topp.length} største som fikk tilskudd fra posten i ${d.aar}: ${ordTxt}.` });
        flow(id, `${id}-tilskudd-andre`, andre, 'tilskudd-fordeling'); fordelt += andre;
      }
      if (inn - fordelt > 0) {
        add({ id: `${id}-tilskudd-ufordelt`, type: 'mottaker', navn: 'Ikke fordelt på organisasjoner', orgType: 'drift', side: 'ut', kilde: 'tilskudd',
          forklaring: `Den delen av posten som ikke svarer til tildelinger på tilskudd.no i ${d.aar}. Det kan være andre ordninger, tilskudd til kommuner eller virksomheter, administrasjon eller vekst i bevilgningen.` });
        flow(id, `${id}-tilskudd-ufordelt`, inn - fordelt, 'tilskudd-fordeling');
      }
      check(`Tilskudd fordelt fra ${id}`, flyt.filter((x) => x.fra === id).reduce((a, x) => a + x.belop, 0), inn);
      brukt.push({ post, node: id, ordninger: p.ordninger, sum: p.sum, antallMottakere: p.antallMottakere });
      // Vises også i Støtte-oversikten, som en giver per post
      stotte ??= { aar: d.aar, kilde: 'tilskudd', tildelinger: 0, givere: [] };
      const forv = [...new Set(p.ordninger.map((o: string) => ordn.get(o)?.forvalter).filter(Boolean))].join(', ');
      stotte.givere.push({ orgnr: 'tilskudd-' + post, navn: p.ordninger.length === 1 ? ordTxt : `${String(noder[id].navn).replace(/,\s*(kan|overslagsbevilgning).*$/i, '').replace(/\s+mv\.$/, '')} (${ordn.get(p.ordninger[0])?.forvalter ?? forv})`, sum: p.sum, antall: p.antallTildelinger, antallMottakere: p.antallMottakere,
        instrument: {}, kilde: 'tilskudd', aar: d.aar, node: id, skatt: false, merknad: `Kap. ${post.replace('.', ', post ')}. Forvaltes av ${forv}. ${ordTxt}.`,
        mottakere: p.topp.map((m: any) => ({ orgnr: m.orgnr, navn: m.navn, sum: m.sum, antall: Object.keys(m.ordninger).length, formaal: Object.keys(m.ordninger).map((o) => ordn.get(o)?.tittel ?? o).join('; '), fylke: m.kommune })),
        resten: { antall: p.rest.antall, sum: p.rest.sum } });
    }
    for (const [nid, l] of merk) noder[nid].merknad = `Tilskudd i ${d.aar} (tilskudd.no): ${l.join('; ')}.`;
    tilskudd = { aar: d.aar, kilde: 'tilskudd', poster: brukt, ordninger: d.ordninger.map((o: any) => ({ dt: o.dt, tittel: o.tittel, forvalter: o.forvalter, poster: o.poster, tildelt: o.tildelt, url: o.url })) };
  }
}

// 6. Signaler (manuelt kuraterte, med kilde)
const signaler: Signal[] = [...readJson<any[]>('data/seed/signaler.json'), ...(existsSync(join(ROOT, 'data/seed/bistand/signaler.json')) ? readJson<any[]>('data/seed/bistand/signaler.json') : [])].map((s) => ({
  ...s, kilder: s.kilder ?? [s.kilde], // kilder: primærkilden først, så omtale som har detaljer primærkilden ikke har på forsiden
}));

// 7. Prosjekter (data/prosjekter/*.json, skjema i docs/prosjektmodell.md)
const prosjekter: Record<string, any> = {};
const typeMap: Record<string, SignalType> = {
  rammevekst: 'overskridelse', prognose_over_styringsramme: 'overskridelse', forsinkelse: 'forsinkelse',
  avlyst_konkurranse: 'konkurranse', konkurranse: 'konkurranse', revisjonsfunn: 'revisjon', konsulentbruk: 'konsulenter',
  lav_konkurranse: 'konkurranse', direkte_anskaffelse: 'konkurranse', konsentrasjon: 'konkurranse', kontraktsendring: 'kontrakt',
};
const tittelMap: Record<string, string> = {
  rammevekst: 'Kostnadsrammen har økt', prognose_over_styringsramme: 'Prognosen er over styringsrammen', forsinkelse: 'Forsinkelse',
  avlyst_konkurranse: 'Avlyst konkurranse', konkurranse: 'Konkurranse om kontraktene', revisjonsfunn: 'Revisjonsfunn',
  endringer_kontraktsvekst: 'Endringer og sluttsum er ikke offentlige', konsulentbruk: 'Konsulentbruk ikke kartlagt',
  lav_konkurranse: 'Svak konkurranse', direkte_anskaffelse: 'Direkte anskaffelse uten konkurranse', konsentrasjon: 'Samme leverandør på mange kontrakter', kontraktsendring: 'Endret kontrakt',
};
const PROSJEKT_KOBLING: Record<string, { node: string; tekst: string }> = {
  fornebubanen: { node: 'omrade-samferdsel', tekst: 'Staten dekker om lag halvparten gjennom byvekstavtalen (50/50-ordningen). Prosjektet er flerårig, så beløpene kan ikke legges sammen med årsbudsjettet.' },
};
// index.json (fra innhenteren) sier hvilket budsjettkapittel hvert prosjekt hører til.
const idx: Record<string, any> = {};
for (const e of (listJson('data/prosjekter').some((f) => f.endsWith('index.json')) ? readJson<any>('data/prosjekter/index.json').prosjekter : [])) idx[e.id] = e;
for (const f of listJson('data/prosjekter').filter((f) => !/(index|register)\.json$/.test(f))) {
  const d = readJson<any>(f);
  const p = d.prosjekt;
  const pid = 'prosjekt-' + slug(p.id);
  for (const [k, v] of Object.entries<any>(d.kilder ?? {})) kilder[`${p.id}:${k}`] = { tittel: v.tittel, url: v.url, type: v.type, hentet: v.hentet };
  add({ id: pid, type: 'prosjekt', navn: p.navn, side: 'ut', merknad: p.type });
  prosjekter[pid] = d;
  const b = idx[p.id]?.budsjett;
  const omr = b?.departement && Object.values(noder).find((n) => n.type === 'omrade' && n.navn === b.departement);
  const kob = b?.kapittel && noder['kap-' + b.kapittel]
    ? { node: 'kap-' + b.kapittel, tekst: PROSJEKT_KOBLING[p.id]?.tekst ?? 'Flerårig prosjekt som får penger fra dette kapitlet.' }
    : PROSJEKT_KOBLING[p.id] ?? (omr ? { node: omr.id, tekst: `Flerårig prosjekt under ${b.departement}${b.kapittel ? ` (kap. ${b.kapittel}, som ikke er lagt inn i flyten ennå)` : ''}.${b.merknad ? ' ' + b.merknad + '.' : ''}` } : undefined);
  if (kob) relasjoner.push({ fra: kob.node, til: pid, tekst: kob.tekst });
  (p.signaler ?? []).forEach((s: any, i: number) => {
    const ukjent = /ikke offentlig|ukjent/.test(s.sikkerhet ?? '');
    signaler.push({
      id: `${p.id}-${i}`, noder: [pid], type: typeMap[s.type] ?? 'annet', styrke: ukjent ? 'ukjent' : s.type === 'konkurranse' ? 'lav' : 'middels',
      tittel: `${p.navn}: ${tittelMap[s.type] ?? s.type}`, sammendrag: s.tekst, sikkerhet: s.sikkerhet,
      kilder: (s.kilder ?? []).map((k: string) => kilder[`${p.id}:${k}`]).filter(Boolean),
    });
  });
}

// 7b. Lederlønn (data/lederlonn/lederlonn.json, se docs/lederlonn.md). Kobles til noder med samme navn.
const lederlonn: any[] = [];
const ledere: Record<string, number[]> = {};
const direktorer: any[] = [];
{
  const f = 'data/lederlonn/lederlonn.json';
  if (existsSync(join(ROOT, f))) {
    const norm = (s: string) => slug(s.replace(/\b(AS|SF|HF|RHF|ASA)\b/g, (m) => m));
    const navnTilNode = new Map<string, string>();
    const pri = { mottaker: 0, kapittel: 1, post: 2 } as Record<string, number>;
    for (const n of Object.values(noder).filter((n) => n.type in pri).sort((a, b) => pri[a.type] - pri[b.type])) {
      for (const s of [n.navn, n.kort]) if (s && !navnTilNode.has(norm(s))) navnTilNode.set(norm(s), n.id);
    }
    for (const r of readJson<any>(f).registreringer ?? []) {
      if (!r.kilde_url) continue; // aldri tall uten kilde
      const i = lederlonn.push({ org: r.organisasjon, orgnr: r.orgnr, sektor: r.sektor, rolle: r.rolle, navn: r.navn, aar: r.aar, helaar: r.helaar,
        total: r.belop_kr?.total_godtgjorelse ?? r.belop_kr?.fast_pluss_variabel ?? null,
        totalType: r.belop_kr?.total_godtgjorelse != null ? r.belop_kr?.total_type : r.belop_kr?.fast_pluss_variabel != null ? 'fast + variabel lønn' : undefined, fast: r.belop_kr?.fast_lonn ?? null,
        ansatte: r.org_storrelse?.antall_ansatte ?? null, driftsinntekter: r.org_storrelse?.driftsinntekter ?? null, niva: r.rolle_niva ?? null, kilde: r.kilde_url, kontroll: r.verifisering?.status ?? r.kontroll }) - 1;
      const node = navnTilNode.get(norm(r.organisasjon));
      if (node) (ledere[node] ??= []).push(i);
    }
    // Aggregater: antall ansatte med «direktør» i tittelen og deres samlede lønn, per virksomhet
    const hf = new Map(readCsv('data/seed/hf-rhf.csv').map((r) => [r.helseforetak, 'mottaker-' + r.rhf]));
    for (const a of readJson<any>(f).aggregater ?? []) {
      if (!a.kilde_url || !a.ansatte_med_direktor_i_tittel) continue;
      direktorer.push({ virksomhet: a.virksomhet, omrade: a.omrade, tidspunkt: a.tidspunkt, antall: a.ansatte_med_direktor_i_tittel,
        lonn: a.regnskapsfort_bruttolonn ?? null, snitt: a.snitt_per_direktor ?? null, ansatte: a.totalt_ansatte ?? null,
        andel: a.direktorandel_av_lonnskostnader ?? null, merknad: a.merknad ?? null, kilde: a.kilde_url, node: navnTilNode.get(norm(a.virksomhet)) ?? (noder[hf.get(a.virksomhet) ?? ''] ? hf.get(a.virksomhet) : null) });
    }
  }
}

// 8. Kontroller
for (const s of signaler) {
  for (const n of s.noder) if (!noder[n]) feil.push(`Signal ${s.id} peker på ukjent node ${n}`);
  if (s.styrke !== 'ukjent' && !s.kilder.length) feil.push(`Signal ${s.id} mangler kilde`);
}
for (const f of flyt) {
  if (!noder[f.fra] || !noder[f.til]) feil.push(`Flyt mellom ukjente noder ${f.fra}→${f.til}`);
  if (!kilder[f.kilde]) feil.push(`Flyt ${f.fra}→${f.til} mangler kilde`);
}
const ut = flyt.filter((f) => f.fra === 'statskassen').reduce((s, f) => s + f.belop, 0);
const inn = flyt.filter((f) => f.til === 'statskassen').reduce((s, f) => s + f.belop, 0);
check('Statskassen inn = ut', inn, ut);
check('Statskassen ut = sum utgifter', ut, TOTAL_1000 * 1000);
// Hver node som sender penger videre, sender nøyaktig det den får inn (ingen kroner forsvinner eller dukker opp)
{
  const innTil = new Map<string, number>(), utFra = new Map<string, number>();
  for (const f of flyt) { innTil.set(f.til, (innTil.get(f.til) ?? 0) + f.belop); utFra.set(f.fra, (utFra.get(f.fra) ?? 0) + f.belop); }
  // Negative poster (f.eks. driftsresultat i forvaltningsbedrifter) trekkes fra kapitlet, men vises ikke som strøm
  const neg = new Map<string, number>();
  for (const n of Object.values(noder)) if (n.type === 'post' && (n as any).belop < 0) neg.set(`kap-${n.kap}`, (neg.get(`kap-${n.kap}`) ?? 0) + (n as any).belop);
  for (const [id, u] of utFra) if (id !== 'statskassen' && innTil.has(id)) check(`Inn = ut for ${id}`, innTil.get(id)!, u + (neg.get(id) ?? 0));
}
// Merk alt under oljefondet og statsbankene som ikke-forbruk
const merk = (id: string) => { noder[id].ikkeForbruk = true; flyt.filter((f) => f.fra === id).forEach((f) => merk(f.til)); };
['omrade-spu', 'omrade-statsbankene'].forEach(merk);
const forbruk = ut - flyt.filter((f) => f.fra === 'statskassen' && noder[f.til].ikkeForbruk).reduce((s, f) => s + f.belop, 0);

// Hvor langt kan pengene følges? Hvert blad i strømmen klassifiseres etter hvor konkret mottakeren er.
const dekning: Record<string, number> = { navngitt: 0, gruppe: 0, personer: 0, drift: 0, lan: 0, ikkeFordelt: 0, ikkeForbruk: 0 };
const ufulgt: { id: string; belop: number }[] = [];
{
  const harUt = new Set(flyt.map((f) => f.fra));
  const forelder = new Map<string, string>(); for (const f of flyt) if (!forelder.has(f.til)) forelder.set(f.til, f.fra);
  const under = (id: string, rot: string) => { for (let x: string | undefined = id; x; x = forelder.get(x)) if (x === rot) return true; return false; };
  const trygd = new Set<string>((ytelser?.rader ?? []).map((r: any) => r.node).filter(Boolean));
  const iTrygd = (id: string) => { for (let x: string | undefined = id; x; x = forelder.get(x)) if (trygd.has(x)) return true; return under(id, 'omrade-folketrygden'); };
  for (const f of flyt) {
    if (harUt.has(f.til)) continue;
    const n = noder[f.til];
    // Post 90–99 er lånetransaksjoner (utlån, avdrag på gjeld, kapitalinnskudd), som holdes utenfor «utgifter utenom lånetransaksjoner»
    const lan = /^post-\d+-9\d$/.test(f.til) || /^post-\d+-9\d$/.test(f.fra);
    const k = n.ikkeForbruk ? 'ikkeForbruk' : lan ? 'lan'
      : n.type === 'mottaker' ? (/-andre$|-personer$|^forsk-drift$/.test(n.id) || n.orgType === 'gruppe' ? 'gruppe' : /-ufordelt$/.test(n.id) ? 'ikkeFordelt' : 'navngitt')
      : n.type === 'post' && n.postgruppe === 'drift' ? 'drift'
      : iTrygd(n.id) ? 'personer' : 'ikkeFordelt';
    dekning[k] += f.belop;
    if (k === 'ikkeFordelt') ufulgt.push({ id: f.til, belop: f.belop });
  }
  // Negative poster trekkes fra kapitlene, så bladene summerer til utgiftene pluss disse fradragene
  const negSum = Object.values(noder).filter((n) => n.type === 'post' && (n.belop ?? 0) < 0).reduce((a, n) => a + (n.belop ?? 0), 0);
  dekning.negativePoster = negSum;
  check('Dekning summerer til utgiftene', Object.values(dekning).reduce((a, b) => a + b, 0), ut);
}

for (const k of kjopere) if (k.node && !noder[k.node]) feil.push(`Innkjøper ${k.id}: fant ikke noden ${k.node}`);
// Kostnad per km: bare prosjekter der samme prosjektside oppgir både lengde og kostnad (data/seed/veikostnad.csv)
const veikostnad = readCsv('data/seed/veikostnad.csv').map((r) => ({ etat: r.etat, navn: r.navn, url: r.url, km: num(r.lengde_km), mill: num(r.kostnad_mill), tekst: r.kostnad_tekst, type: r.type, prisnivaa: r.prisnivaa || null, finansiering: r.finansiering || null, hentet: r.hentet }));
for (const v of veikostnad) if (!(v.km > 0) || !(v.mill > 0) || !noder[v.etat] || !v.url.startsWith('https://')) feil.push(`veikostnad.csv: ugyldig rad ${v.navn}`);

if (feil.length) {
  console.error('Kontroll feilet:\n - ' + feil.join('\n - '));
  process.exit(1);
}

// Versjonen som bygges, så et sitat kan vise til nøyaktig de samme tallene (GitHub Actions setter GITHUB_SHA)
const COMMIT = (() => { if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA; try { return execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch { return undefined; } })();

const graph: Graph = {
  meta: { aar: AAR, generert: new Date().toISOString(), budsjett: 'Saldert budsjett 2026', total: ut, forbruk, versjon: '0.2', commit: COMMIT },
  kilder, noder, flyt, relasjoner, signaler, prosjekter, lederlonn, ledere, direktorer, kostra, virksomheter, stotte, ytelser, kjopere, leverandorer, leverandorerKommunal, landbruk, uh, tilskudd, ytelseDimensjoner, veikostnad, fylker: fylkeTall, dekning, ufulgt: ufulgt.sort((a, b) => b.belop - a.belop).slice(0, 20), kontroll: { antall: kontroller, bygget: new Date().toISOString().slice(0, 10) },
};
mkdirSync(join(ROOT, 'public/data'), { recursive: true });
// Detaljene som bare trengs i paneler og seksjoner lenger ned lastes etter at strømmen vises (detaljer.json)
const DETALJER = ['stotte', 'kjopere', 'leverandorer', 'leverandorerKommunal', 'landbruk', 'kostra', 'virksomheter', 'ytelseDimensjoner', 'veikostnad'] as const;
const detaljer: Record<string, unknown> = {};
const kjerne: any = { ...graph };
for (const k of DETALJER) { detaljer[k] = (graph as any)[k]; kjerne[k] = null; }
kjerne.meta = { ...graph.meta, detaljer: 'detaljer.json' };
writeFileSync(join(ROOT, 'public/data/graph.json'), JSON.stringify(kjerne));
// Første bilde (statskassen med inntektene til venstre og utgiftene til høyre), ferdig regnet ut, så strømmen kan
// tegnes før hele graph.json er lastet på et tregt mobilnett. Samme regler som view() i src/main.ts: sortert etter
// beløp, de 12 største og «Øvrige». Appen bytter til de fulle dataene når de kommer, med de samme id-ene.
{
  const inn = new Map<string, Flyt[]>(), utF = new Map<string, Flyt[]>();
  for (const f of flyt) { (utF.get(f.fra) ?? utF.set(f.fra, []).get(f.fra)!).push(f); (inn.get(f.til) ?? inn.set(f.til, []).get(f.til)!).push(f); }
  for (const m of [inn, utF]) for (const l of m.values()) l.sort((x, y) => y.belop - x.belop);
  const sumF = (l?: Flyt[]) => (l ?? []).reduce((t, f) => t + f.belop, 0);
  const verdi = (id: string) => noder[id].belop ?? Math.max(sumF(inn.get(id)), sumF(utF.get(id)));
  const sigBy = new Map<string, any[]>();
  for (const sg of signaler) for (const id of sg.noder) (sigBy.get(id) ?? sigBy.set(id, []).get(id)!).push(sg);
  const dyp = (id: string, sett = new Set<string>()): boolean => {
    if (sett.has(id)) return false; sett.add(id);
    if ((sigBy.get(id) ?? []).some((x) => x.styrke !== 'ukjent')) return true;
    for (const r of relasjoner) if (r.fra === id && (sigBy.get(r.til) ?? []).some((x) => x.styrke !== 'ukjent')) return true;
    return (utF.get(id) ?? []).some((f) => f.til !== 'statskassen' && dyp(f.til, sett));
  };
  const vn = (id: string) => { const n = noder[id]; return { id, label: n.kort ?? n.navn, value: verdi(id), clickable: true, flag: dyp(id), calc: n.beregnet, forbruk: n.side === 'ut' && !n.ikkeForbruk && n.type !== 'prosjekt' && n.type !== 'statskasse',
    title: n.navn + (n.type === 'post' ? ` (kap. ${n.kap}, post ${n.post})` : n.kap ? ` (kap. ${n.kap})` : '') }; };
  const side = (l: Flyt[], dir: 'inn' | 'ut') => {
    const lenke = (f: Flyt) => ({ node: vn(dir === 'ut' ? f.til : f.fra), value: f.belop });
    if (l.length <= 13) return l.map(lenke);
    const rest = l.slice(12);
    return [...l.slice(0, 12).map(lenke), { node: { id: `statskassen--ovrige-${dir}`, label: `Øvrige (${rest.length})`, value: sumF(rest), clickable: true, flag: dir === 'ut' && rest.some((f) => dyp(f.til)), forbruk: false }, value: sumF(rest) }];
  };
  const topp = { aar: AAR, forbruk, center: { ...vn('statskassen'), clickable: false }, left: side(inn.get('statskassen') ?? [], 'inn'), right: side(utF.get('statskassen') ?? [], 'ut') };
  writeFileSync(join(ROOT, 'public/data/topp.json'), JSON.stringify(topp));
}
writeFileSync(join(ROOT, 'public/data/detaljer.json'), JSON.stringify(detaljer));
console.log(`graph.json: ${Object.keys(noder).length} noder, ${flyt.length} flyter, ${signaler.length} signaler, ${Object.keys(prosjekter).length} prosjekter. Alle kontroller OK.`);
if (existsSync(join(ROOT, 'data/raw'))) console.log('Merk: data/raw finnes, men brukes bare etter at hentede data er kontrollert (se scripts/fetch-all.ts).');

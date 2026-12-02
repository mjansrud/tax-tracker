// «Effektivitet og avvik»: noen få hovedfunn øverst, og én rangert liste over avvik som kan filtreres på type.
// Hver type har en fast regel (lik for alle, satt før vi så resultatet), et rangeringsmål og kilder.
// Radene lenker til noden i pengestrømmen eller til mottakerprofilen. Metoden ligger bak «Slik er det beregnet».
// Adresser: /effektivitet viser alle typene, /effektivitet/<type> én type (for eksempel /effektivitet/konsulenter).
import type { Graph, GNode, Kilde } from './types.ts';
import { fmtKr, pct, kr, esc } from './format.ts';
import { rute, lenke, nav } from './url.ts';
import { projectGrowth, KPI_KILDE } from './stories.ts';
import * as mott from './mottakere.ts';
import { lastKommuner, kommuneHtml, kommuneCsv, kommuneFraNavn, kommuneLenke } from './kommuneavvik.ts';

export interface AvvikCtx { G: Graph; byId: Map<string, GNode>; label: (n: GNode) => string }

interface Rad {
  navn: string;
  /** Intern lenke (#n-…, #p-…, #o-…) eller tom */
  lenke: string;
  /** Lenke til siden med alle avvikene for samme virksomhet, når den står på flere lister */
  samlet?: string;
  /** Én eller to setninger som sier hva avviket er */
  tekst: string;
  /** Tallet raden rangeres etter, vist til høyre */
  tall: string;
  under?: string;
  /** Tallet i CSV-en når det ikke er det samme som rangeringen (sort) */
  verdi?: number;
  sort: number;
  kilde?: Kilde;
  /** Underfiltrene raden hører til (for eksempel reglene en mottaker bryter) */
  grupper?: string[];
}
interface Type {
  id: string; chip: string; tittel: string;
  /** Hva avviket betyr, i klart språk for den som ikke kjenner fagordene */ klart: string;
  /** Regelen i én setning */ regel: string;
  /** Hva listen er rangert etter */ rang: string;
  rader: Rad[];
  metode?: string; forbehold?: string[]; forklaringer?: string[]; kilder: Kilde[];
  data?: { tittel: string; url: string }[];
  /** Underfiltre, med egen adresse /effektivitet/<type>/<id> */
  under?: { id: string; chip: string; regel: string }[];
  /** Utviklingen år for år (data/innsikt/tidsserier.json) */
  serie?: Serie;
  /** Hvilken periode og kilde listen bygger på, og når grunnlaget ble hentet */
  grunnlag?: string;
}
interface Serie { type: string; analyse: string; enhet: 'kr' | 'antall' | '%'; tittel: string; forklaring: string; punkter: { ar: number; verdi: number; av?: number }[] }

/** Verdien med enhet, kort: «13,9 mrd kr», «18,8 %», «9 av 230». */
const serieVerdi = (s: Serie, p: Serie['punkter'][number]) => s.enhet === 'kr' ? `${p.verdi < 0 ? '−' : ''}${kroner(Math.abs(p.verdi))}`
  : s.enhet === '%' ? `${nf(p.verdi)} %` : p.av ? `${nf(p.verdi, 0)} av ${nf(p.av, 0)}` : nf(p.verdi, 0);

/** Søylediagram for én serie: én farge, siste år markert, verdi på første og siste søyle, tallene i en tabell under. */
function serieHtml(s: Serie): string {
  const P = s.punkter, n = P.length;
  if (n < 2) return '';
  const W = 320, H = 96, top = 18, bunn = 18, gap = n <= 5 ? 10 : 6;
  const maks = Math.max(...P.map((p) => p.verdi), 0), min = Math.min(...P.map((p) => p.verdi), 0);
  const y = (v: number) => top + (H - top - bunn) * (maks - v) / ((maks - min) || 1);
  const bw = (W - gap * (n - 1)) / n;
  const forste = P[0], siste = P[n - 1];
  const endring = siste.verdi === forste.verdi ? 'uendret' : siste.verdi > forste.verdi ? 'opp' : 'ned';
  const bar = P.map((p, i) => {
    const x = i * (bw + gap), y0 = y(0), y1 = y(p.verdi), h = Math.max(1, Math.abs(y0 - y1)), yy = Math.min(y0, y1);
    const vis = i === 0 || i === n - 1;
    return `<g class="tsb${i === n - 1 ? ' tsn' : ''}"><title>${p.ar}: ${esc(serieVerdi(s, p))}</title>
      <path d="M${x},${yy + h}V${yy + 4}a4,4 0 0 1 4,-4H${x + bw - 4}a4,4 0 0 1 4,4V${yy + h}Z"/>
      ${vis ? `<text x="${i === 0 ? x : x + bw}" y="${yy - 5}" text-anchor="${i === 0 ? 'start' : 'end'}" class="tsv">${esc(serieVerdi(s, p))}</text>` : ''}
      <text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" class="tsa">${p.ar}</text></g>`;
  }).join('');
  return `<figure class="ts"><figcaption><b>Utviklingen:</b> ${esc(s.tittel)}. Fra ${esc(serieVerdi(s, forste))} i ${forste.ar} til ${esc(serieVerdi(s, siste))} i ${siste.ar} (${endring}).</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.tittel)}, ${P.map((p) => `${p.ar}: ${serieVerdi(s, p)}`).join(', ')}">${bar}<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="tsl"/></svg>
    <details class="small"><summary>Tallene</summary><table class="tst"><tbody>${P.map((p) => `<tr><td>${p.ar}</td><td>${esc(serieVerdi(s, p))}</td></tr>`).join('')}</tbody></table><p>${esc(s.forklaring)} <a href="${fil('data/innsikt/tidsserier.json')}">Data</a></p></details></figure>`;
}

const REPO = 'https://github.com/mjansrud/tax-tracker/blob/main/';
const fil = (p: string) => new URL(p, document.baseURI).href;
const nf = (x: number, d = 1) => x.toLocaleString('nb-NO', { maximumFractionDigits: d });
const mrd = (x: number) => nf(x, 1);
const stor = (t: string) => t[0].toUpperCase() + t.slice(1);
/** «SYKEHUSINNKJØP HF» → «Sykehusinnkjøp HF». Navn med små bokstaver beholdes. */
/** Ord uten vokaler (NKS, SJ, DNB) er forkortelser og skrives med store bokstaver. «St.» og «mv.» har punktum og røres ikke. */
const akronym = (t: string) => t.replace(/(?<!\p{L})(?!(?:Chr|Dr|St|Mv|Nr|Ph|Pr|Mr|Ltd|Llc|Gmbh)(?!\p{L}))[B-DF-HJ-NP-TV-XZ][b-df-hj-np-tv-xz]{1,3}(?![\p{L}.])/gu, (x) => x.toUpperCase());
const navnFra = (t: string) => (t === t.toUpperCase() ? akronym(t.toLowerCase().replace(/(^|[\s\-(/])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
  .replace(/\b(As|Asa|Sa|Ba|Ans|Nuf|Kf|Sf|Hf|Rhf|Iks|Ks|Da|Nav|Ntnu|Uit|Nve|Fhi)\b/g, (x) => x.toUpperCase())) : t).replace(/(?<=\S) (Kommune|Fylkeskommune)\b/g, (_, k) => ` ${k.toLowerCase()}`);
/** Kroner med enhet: «12,7 mrd kr», «820 mill kr». */
const kroner = (x: number) => { const t = fmtKr(x); return /kr$/.test(t) ? t : `${t} kr`; };

async function hentTekst(p: string) { const r = await fetch(fil(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); }
async function hentJson(p: string) { const r = await fetch(fil(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); }
/** Semikolonseparert CSV fra analyse/-laget (ingen felt inneholder semikolon). */
function csv(t: string): Record<string, string>[] {
  const [h, ...ls] = t.trim().split(/\r?\n/);
  const k = h.split(';');
  return ls.map((l) => { const v = l.split(';'); return Object.fromEntries(k.map((x, i) => [x, v[i] ?? ''])); });
}
/** Den nyeste kilden som passer, så raden lenker til tallet sitt og ikke til en hjelpekilde (som KPI). */
const siste = (ks: Kilde[] | undefined, re: RegExp) => (ks ?? []).filter((k) => re.test(k.tittel)).at(-1) ?? ks?.at(-1);
const tall = (s: string) => (s === '' || s == null ? NaN : Number(s));

// ---------- Typene ----------

/** Et prosjekt er med når rammen er økt mer enn prisstigningen, og rammene ikke bare er forslag og vedtak samme år. */
function okning(g: ReturnType<typeof projectGrowth>[number]) {
  const y = (d: unknown) => String(d).match(/\d{4}/)?.[0];
  const senere = y(g.first.dato) !== y(g.last.dato) || /^før/.test(String(g.first.dato));
  const real = g.firstReal ? g.last.belop_mrd / g.firstReal - 1 : g.last.belop_mrd / g.first.belop_mrd - 1;
  return senere && real > 0.01;
}

/** Lesbare adresser og korte navn for reglene i mottakerregisteret: /effektivitet/mottakere/hoy-lonn */
const UNDER_ID: Record<string, string> = { 'margin-offentlig': 'hoy-margin', 'underskudd-offentlig': 'underskudd', 'lonn-hoy': 'hoy-lonn', status: 'konkurs-avvikling', konkurranse: 'lite-konkurranse' };
const UNDER_CHIP: Record<string, string> = { 'margin-offentlig': 'Høy margin', 'underskudd-offentlig': 'Underskudd flere år', 'lonn-hoy': 'Høy lønn per ansatt', status: 'Konkurs eller avvikling', konkurranse: 'Lite konkurranse' };

// Rekkefølgen er den samme i hovedfunnene og i listen: det tyngste først (Riksrevisjonen), det mest tekniske sist
const REKKEFOLGE = ['revisjon', 'budsjett', 'bevilget', 'ubrukt', 'prosjekter', 'konsulenter', 'lonnsvekst', 'konkurranse', 'direkte', 'leverandorer', 'flere', 'helseforetak', 'universiteter', 'politi', 'tingretter', 'skoler', 'sykehjem', 'barnehage', 'mottakere', 'lederlonn'];

/** Per kommunenummer: hva kommunen bruker på skole, sykehjem og barnehage, og hva innbyggerne får, mot like kommuner */
const kvalitet = new Map<string, { tjeneste: string; tekst: string; lenke: string }[]>();

async function lagTyper(c: AvvikCtx): Promise<{ typer: Type[]; innsikt: any }> {
  const { G, byId } = c;
  const [idx, overJ, overC, ettJ, ettC, konsJ, konsC, rrJ, rrC, enJ, enC, ubJ, ubC, svJ, svC, ukJ, ukC, mbJ, mbC, I] = await Promise.all([
    hentJson('data/innsikt/index.json'),
    hentJson('data/innsikt/overslag-samme-retning.json'), hentTekst('data/innsikt/overslag-samme-retning.csv'),
    hentJson('data/innsikt/ett-tilbud.json'), hentTekst('data/innsikt/ett-tilbud.csv'),
    hentJson('data/innsikt/konsulenter-staten.json'), hentTekst('data/innsikt/konsulenter-staten.csv'),
    hentJson('data/innsikt/riksrevisjonen-forbehold.json'), hentTekst('data/innsikt/riksrevisjonen-forbehold.csv'),
    hentJson('data/innsikt/eneste-tilbyder.json'), hentTekst('data/innsikt/eneste-tilbyder.csv'),
    hentJson('data/innsikt/brukt-mindre-enn-vedtatt.json'), hentTekst('data/innsikt/brukt-mindre-enn-vedtatt.csv'),
    hentJson('data/innsikt/staten-vokser.json'), hentTekst('data/innsikt/staten-vokser.csv'),
    hentJson('data/innsikt/uten-konkurranse.json'), hentTekst('data/innsikt/uten-konkurranse.csv'),
    hentJson('data/innsikt/brukt-mer-enn-bevilget.json'), hentTekst('data/innsikt/brukt-mer-enn-bevilget.csv'),
    mott.lastIndeks().catch(() => null),
  ]);

  // Org.nr. → node i pengestrømmen (statlige virksomheter, og noder som har en mottakerprofil)
  // Statlige virksomheter går til noden sin. Andre går til mottakerprofilen, som viser alt mottakeren får.
  // (Mottakerregisterets noder kan være et dypt ledd, for eksempel én av Forskningsrådets mottakere, så de brukes sist.)
  const nodeFor = new Map<string, string>(), iNode = new Map<string, string>();
  for (const v of G.virksomheter ?? []) if (v.node && byId.has(v.node)) nodeFor.set(v.orgnr, v.node);
  if (I) for (const [node, orgnr] of Object.entries<string>(I.noder ?? {})) if (byId.has(node) && !iNode.has(orgnr)) iNode.set(orgnr, node);
  const iRegister = new Set<string>(I ? I.rader.map((r: any[]) => r[I.felt.indexOf('orgnr')]) : []);
  // Helseforetak, universiteter og kommuner har egne noder i strømmen (hf-<orgnr>, uh-<orgnr>, kommune-<nr>). Der ender
  // raden i treet, der pengene kommer inn, i stedet for på mottakerprofilen.
  const kommuneNavn = new Map<string, string>();
  for (const g of byId.values()) if (g.id.startsWith('kommune-')) for (const n of g.navn.toLowerCase().split(' - ')) kommuneNavn.set(n, g.id);
  // Innkjøpere uten egen node, men som får pengene sine fra ett kapittel: Politiets fellestjenester fra Politiet,
  // de felles helseforetakene for innkjøp og sykehusbygg fra de regionale helseforetakene
  const EIER: Record<string, string> = { 'politiets fellestjenester': 'kap-440', 'sykehusinnkjøp hf': 'kap-732', 'sykehusbygg hf': 'kap-732' };
  const iTreet = (orgnr: string, navn = '') => {
    for (const p of ['hf-', 'uh-']) if (byId.has(p + orgnr)) return p + orgnr;
    const k = /^(.+?) kommune\b/i.exec(navn)?.[1]?.toLowerCase();
    if (k && kommuneNavn.has(k)) return kommuneNavn.get(k)!;
    const e = EIER[navn.toLowerCase()];
    return e && byId.has(e) ? e : null;
  };
  const orgLenke = (orgnr: string, navn = '') => {
    if (nodeFor.has(orgnr)) return `#n-${nodeFor.get(orgnr)}`;
    const t = iTreet(orgnr, navn);
    return t ? `#n-${t}` : iRegister.has(orgnr) ? `#o-${orgnr}` : iNode.has(orgnr) ? `#n-${iNode.get(orgnr)}` : '';
  };
  const virkNavn = new Map<string, string>();
  for (const v of G.virksomheter ?? []) if (v.node && byId.has(v.node)) virkNavn.set(v.navn.toLowerCase(), v.node);
  const nodeForNavn = (navn: string) => {
    const n = navn.toLowerCase(), kort = n.replace(/\s*\(.*\)$/, '');
    const v = virkNavn.get(n) ?? virkNavn.get(kort);
    if (v) return v;
    for (const g of byId.values()) if (g.navn.toLowerCase() === kort || g.navn.toLowerCase() === n) return g.id;
    return null;
  };
  const csvLenke = (j: any) => [{ tittel: 'Tabellen bak listen (CSV)', url: fil(j.csv) }, { tittel: 'Analyseskript', url: REPO + j.skript }];
  const typer: Type[] = [];

  // 1. Regelstyrte ordninger som har kostet mer enn Stortinget vedtok, år etter år
  {
    const rows = csv(overC).filter((r) => tall(r.ar_over_vedtatt) >= 4);
    const n = rows.length ? tall(rows[0].ar_over_vedtatt) + tall(rows[0].ar_under_vedtatt) : 5;
    const aar = Object.keys(rows[0] ?? {}).map((k) => /^saldert_(\d{4})_kr$/.exec(k)?.[1]).filter(Boolean) as string[];
    const per = `${aar[0]}–${aar.at(-1)}`;
    typer.push({
      id: 'budsjett', chip: 'Over budsjett', tittel: 'Ordninger som kostet mer enn Stortinget vedtok',
      klart: 'Trygd og stønader betales etter regler, ikke etter et fast beløp. Stortinget vedtar derfor et anslag. Når regningen blir høyere enn anslaget år etter år, er anslagene for lave, og pengene må finnes i revidert budsjett.',
      regel: `Regelstyrte ordninger (overslagsbevilgninger) der regnskapet var høyere enn det Stortinget vedtok i desember, minst ${n - 1} av ${n} år ${per}. Slike ordninger kan lovlig koste mer enn vedtatt, og Stortinget justerer dem i løpet av året, men et avvik i samme retning år etter år tyder på at anslagene er for lave.`,
      rang: `Sum over vedtatt budsjett ${per}`,
      rader: rows.map((r) => {
        const post = `post-${r.kapittel}-${r.post}`, kap = `kap-${r.kapittel}`;
        const id = byId.has(post) ? post : byId.has(kap) ? kap : '';
        const navn = r.postnavn.replace(/,?\s*overslagsbevilgning$/i, '');
        const sum = tall(r.sum_avvik_kr), endret = tall(r.sum_endret_i_lopet_av_aret_kr), over = tall(r.ar_over_vedtatt), lo = tall(r.minste_avvik_pst), hi = tall(r.storste_avvik_pst);
        return {
          navn: navn.toLowerCase().startsWith(r.kapittelnavn.toLowerCase()) ? navn : `${navn} (${r.kapittelnavn})`, lenke: id ? `#n-${id}` : '',
          tekst: `${over === n ? `Kostet mer enn vedtatt alle ${n} årene, mellom ${nf(lo)} og ${nf(hi)} % over per år.` : `Kostet mer enn vedtatt ${over} av ${n} år.`}${endret > 0 ? ` Stortinget økte bevilgningen underveis med til sammen ${kroner(endret)}.` : ''}`,
          tall: `+${kroner(sum)}`, under: `over vedtatt, ${per}`, sort: sum, kilde: siste(overJ.kilder, /Utgifter/),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: overJ.metode, forbehold: overJ.forbehold, forklaringer: overJ.legitime_forklaringer, kilder: overJ.kilder ?? [], data: csvLenke(overJ),
    });
  }

  // 1b. Bevilgninger som ikke blir brukt, år etter år (speilbildet av 1)
  {
    const MIN = 1e8;
    const rows = csv(ubC).filter((r) => r.under_10pst_alle_ar === 'True' && r.reserve !== 'True' && tall(r.saldert_2025_kr) >= MIN);
    const aar = Object.keys(rows[0] ?? {}).map((k) => /^saldert_(\d{4})_kr$/.exec(k)?.[1]).filter(Boolean) as string[];
    const per = `${aar[0]}–${aar.at(-1)}`;
    typer.push({
      id: 'ubrukt', chip: 'Under budsjett', tittel: 'Bevilgninger som ikke blir brukt, år etter år',
      klart: 'Budsjettkapitler der staten brukte mye mindre enn Stortinget vedtok, hvert eneste år. Pengene kan være utsatt (forsinkede kjøp) og ikke spart. Men når det skjer år etter år, binder det penger som kunne vært brukt til noe annet.',
      regel: `Budsjettkapitler med minst ${fmtKr(MIN)} kr i vedtatt budsjett for ${aar.at(-1)}, der regnskapet var minst 10 % lavere enn vedtatt hvert år ${per}. Reserven «Tilfeldige utgifter» er utelatt.`,
      rang: `Sum brukt mindre enn vedtatt ${per}`,
      rader: rows.map((r) => {
        const kap = `kap-${r.kapittel}`, sum = -tall(r.sum_avvik_kr);
        const [lo, hi] = [Math.abs(tall(r.storste_andel_pst)), Math.abs(tall(r.minste_andel_pst))];
        return {
          navn: `${r.kapittelnavn} (kap. ${r.kapittel})`, lenke: byId.has(kap) ? `#n-${kap}` : '',
          tekst: `Brukte mellom ${nf(lo, 0)} og ${nf(hi, 0)} % mindre enn vedtatt hvert år ${per}. I ${aar.at(-1)} var vedtatt ${kroner(tall(r[`saldert_${aar.at(-1)}_kr`]))}, og brukt ${kroner(tall(r[`regnskap_${aar.at(-1)}_kr`]))}.`,
          tall: `−${kroner(sum)}`, under: `mindre enn vedtatt, ${per}`, sort: sum, kilde: siste(ubJ.kilder, /Utgifter/),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: ubJ.metode, forbehold: ubJ.forbehold, forklaringer: ubJ.legitime_forklaringer, kilder: ubJ.kilder ?? [], data: csvLenke(ubJ),
    });
  }

  // 1c. Poster som brukte mer enn Stortinget bevilget, etter fullmaktene som står i regnskapet
  {
    const per = new Map<string, Record<string, string>[]>();
    for (const r of csv(mbC).filter((r) => r.med_i_listen === 'ja')) {
      const k = `${r.kapittel}-${r.post}`;
      per.set(k, [...(per.get(k) ?? []), r]);
    }
    const kortPost = (t: string) => t.replace(/, kan (overføres|nyttes under).*$/i, '');
    const aarListe = (a: string[]) => a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0];
    typer.push({
      id: 'bevilget', chip: 'Mer enn bevilget', tittel: 'Poster som brukte mer enn Stortinget bevilget',
      klart: 'Staten kan bare bruke det Stortinget har bevilget, med mindre Stortinget har gitt en fullmakt. Her er utgiftspostene som gikk over bevilgningen flere år, også etter at fullmaktene vi kan se i regnskapet er trukket fra. Mange er ytelser folk har rett på, som hjelpemidler og helsetjenester i utlandet.',
      regel: 'Utgiftsposter som brukte minst 10 mill kr mer enn samlet bevilgning i minst to av årene 2021–2025, etter at merinntekter, «kan nyttes under»-poster og 5 % på investeringsposter er trukket fra. Overslagsbevilgninger er ikke med.',
      rang: 'Sum brukt mer enn bevilget i årene posten var over',
      rader: [...per.values()].map((rs) => {
        const r = rs.at(-1)!, sum = rs.reduce((s, x) => s + tall(x.mer_enn_bevilget_kr), 0);
        const post = `post-${r.kapittel}-${r.post}`, kap = `kap-${r.kapittel}`;
        const pn = kortPost(r.postnavn);
        return {
          navn: `${pn.toLowerCase() === r.kapittelnavn.toLowerCase() ? pn : `${r.kapittelnavn}: ${pn.charAt(0).toLowerCase()}${pn.slice(1)}`} (kap. ${r.kapittel} post ${r.post.padStart(2, '0')})`,
          lenke: byId.has(post) ? `#n-${post}` : byId.has(kap) ? `#n-${kap}` : '',
          tekst: `Brukte mer enn bevilget i ${aarListe(rs.map((x) => x.aar))}: ${rs.map((x) => `${kroner(tall(x.mer_enn_bevilget_kr))} i ${x.aar}`).join(', ')}.`,
          tall: `+${kroner(sum)}`, under: 'mer enn bevilget', sort: sum, kilde: siste(mbJ.kilder, new RegExp(`desember ${r.aar}: Utgifter`)),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: mbJ.metode, forbehold: mbJ.forbehold, forklaringer: mbJ.legitime_forklaringer, kilder: mbJ.kilder ?? [], data: csvLenke(mbJ),
    });
  }

  // 2. Store prosjekter med økt kostnadsramme
  {
    // Med i listen: rammen er økt mer enn prisstigningen (når den kan beregnes), og de to rammene er fra ulike tidspunkter,
    // ikke forslag og vedtak i samme sak
    const gr = projectGrowth(G).filter(okning);
    const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
    // Året holder, men når begge rammene er fra samme år, viser vi måneden også
    const dato = (d: unknown, md: boolean) => { const s = String(d), m = /(\d{4})-(\d{2})/.exec(s), y = s.match(/\d{4}/)?.[0] ?? s;
      return md && m ? `${/^før/.test(s) ? 'før ' : ''}${MND[Number(m[2]) - 1]} ${m[1]}` : y; };
    typer.push({
      id: 'prosjekter', chip: 'Kostnadsøkning', tittel: 'Store prosjekter som har fått økt kostnadsramme',
      klart: 'Stortinget setter en øvre grense for hva et stort prosjekt kan koste. Her har grensen blitt hevet mer enn prisstigningen, altså har prosjektet blitt dyrere enn planlagt.',
      regel: 'Statlige prosjekter der vi har kostnadsrammen fra minst to tidspunkter, og den siste er høyere enn den første, også etter at prisstigningen er trukket fra.',
      rang: 'Økning i kostnadsrammen, justert for prisstigning',
      rader: gr.map((g) => {
        const real = g.firstReal ? g.last.belop_mrd / g.firstReal - 1 : null;
        const nom = g.last.belop_mrd / g.first.belop_mrd - 1;
        const md = dato(g.first.dato, false) === dato(g.last.dato, false);
        const aar = (d: unknown) => dato(d, md);
        return {
          navn: g.navn, lenke: `#p-${g.id}`,
          tekst: `Kostnadsrammen økte fra ${mrd(g.first.belop_mrd)} mrd kr (${aar(g.first.dato)}) til ${mrd(g.last.belop_mrd)} mrd kr (${aar(g.last.dato)}), ${pct(nom)} i kroner.${real != null && g.lastNominal ? ' Siste ramme inkluderer forventet prisvekst, så den reelle økningen er trolig mindre.' : ''}`,
          tall: real != null ? `${g.lastNominal ? 'inntil ' : ''}${real >= 0 ? '+' : '−'}${pct(Math.abs(real))}` : `+${pct(nom)}`,
          under: real != null ? 'justert for prisstigning' : 'i kroner, ikke prisjustert', sort: real ?? nom, kilde: g.lastK,
        };
      }),
      metode: 'Kostnadsrammen er det Stortinget har sagt at et prosjekt maksimalt kan koste. Første og siste ramme er hentet fra stortingsproposisjoner og prosjektenes egne dokumenter. Prisjustert: første ramme × KPI for prisnivået til siste ramme ÷ KPI for prisnivået til første ramme. Når siste ramme er i løpende kroner, regnes det om til siste år med KPI.',
      forbehold: ['Rammene er ofte oppgitt i ulike prisnivåer, og byggekostnadene har i noen år steget mer enn KPI.', 'En ramme kan økes fordi prosjektet er utvidet eller endret, ikke bare fordi det ble dyrere.'],
      forklaringer: ['Prosjektet er utvidet eller endret etter vedtak i Stortinget.', 'Markedet for bygg og anlegg ble dyrere enn antatt.'],
      kilder: [...new Map(gr.flatMap((g) => [g.firstK, g.lastK]).filter(Boolean).map((k) => [k!.url, k!])).values(), KPI_KILDE],
    });
  }

  // 2b. Statlige virksomheter der lønnskostnadene har vokst mye mer enn lønnsveksten (flere årsverk, høyere stillinger, overtid)
  {
    const MIN = 2e8, VEKST = 20;
    const aar = Object.keys(csv(svC)[0] ?? {}).map((k) => /^lonn_(\d{4})_kr$/.exec(k)?.[1]).filter(Boolean) as string[];
    const [a0, a1] = [aar[0], aar.at(-1)!];
    const rows = csv(svC).filter((r) => tall(r.volumvekst_pst) >= VEKST && tall(r[`lonn_${a0}_kr`]) >= MIN);
    typer.push({
      id: 'lonnsvekst', chip: 'Lønnskostnader', tittel: 'Statlige virksomheter der lønnskostnadene har vokst mest',
      klart: 'Lønnskostnadene har økt mye mer enn den vanlige lønnsveksten i Norge. Det betyr flere ansatte, høyere stillinger eller mer overtid. Veksten kan være vedtatt av Stortinget, for eksempel i forsvaret, men den viser hvor staten vokser.',
      regel: `Lønnskostnadene økte minst ${VEKST} % mer enn lønnsveksten fra ${a0} til ${a1}, og var minst ${fmtKr(MIN)} kr i ${a0}.`,
      rang: `Økning ut over lønnsveksten, ${a0}–${a1}`,
      rader: rows.map((r) => {
        const navn = r.virksomhet.replace(/\s*\(ført under.*\)$/, '');
        const lenke = orgLenke(r.orgnr) || ((id) => (id ? `#n-${id}` : ''))(nodeForNavn(navn));
        return {
          navn, lenke,
          tekst: `Lønnskostnadene økte fra ${kroner(tall(r[`lonn_${a0}_kr`]))} i ${a0} til ${kroner(tall(r[`lonn_${a1}_kr`]))} i ${a1}. Det er ${nf(tall(r.volumvekst_pst), 0)} % mer enn lønnsveksten skulle tilsi.`,
          tall: `+${kroner(tall(r.volumokning_2025_kr))}`, under: `ut over lønnsveksten, ${a0}–${a1}`, sort: tall(r.volumokning_2025_kr), kilde: siste(svJ.kilder, /Rådata/),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: svJ.metode, forbehold: svJ.forbehold, forklaringer: svJ.legitime_forklaringer, kilder: svJ.kilder ?? [], data: csvLenke(svJ),
    });
  }

  // 3. Innkjøpere der mange kontrakter fikk bare ett tilbud
  {
    const snitt = Number(ettJ.tall?.verdi ?? 18.4);
    const MIN = 25, TERSKEL = 25;
    const per = String(ettJ.tall?.tekst ?? '').match(/\d{4}–\d{4}/)?.[0] ?? '2024–2025';
    const rows = csv(ettC).filter((r) => tall(r.delkontrakter) >= MIN && tall(r.andel_ett_tilbud_pst) >= TERSKEL);
    typer.push({
      id: 'konkurranse', chip: 'Ett tilbud', tittel: 'Innkjøpere der mange kontrakter fikk bare ett tilbud',
      klart: 'Når bare én leverandør gir tilbud, har det offentlige ingen annen pris å sammenligne med. Det kan ha gode grunner, men en høy andel er verdt et spørsmål om hvordan konkurransen er lagt opp.',
      regel: `Offentlige innkjøpere med minst ${MIN} kontrakter over EØS-terskelen i ${per}, der minst ${TERSKEL} % fikk bare ett tilbud. Snittet for alle er ${nf(snitt)} %.`,
      rang: 'Andel kontrakter med bare ett tilbud',
      rader: rows.map((r) => ({
        navn: navnFra(r.oppdragsgiver), lenke: orgLenke(r.orgnr, navnFra(r.oppdragsgiver)),
        tekst: `${r.med_ett_tilbud} av ${r.delkontrakter} kontrakter i ${per} fikk bare ett tilbud, mot ${nf(snitt, 0)} % i snitt.`,
        tall: `${nf(tall(r.andel_ett_tilbud_pst), 0)} %`, under: 'med ett tilbud', sort: tall(r.andel_ett_tilbud_pst) + tall(r.delkontrakter) / 1e6,
        kilde: { tittel: 'TED, EUs database for offentlige anskaffelser', url: `https://ted.europa.eu/en/search/result?search-scope=ALL&FT=${encodeURIComponent(r.orgnr)}` },
      })).sort((a, b) => b.sort - a.sort),
      metode: ettJ.metode, forbehold: ettJ.forbehold, forklaringer: ettJ.legitime_forklaringer, kilder: ettJ.kilder ?? [], data: csvLenke(ettJ),
    });
  }

  // 3a. Oppdragsgivere som ofte varsler kjøp uten konkurranse (intensjonskunngjøringer i TED)
  {
    const MIN = 10;
    const veat = csv(ukC).filter((r) => r.type === 'veat');
    const per = new Map<string, { navn: string; orgnr: string; n: number; marked: Map<string, number> }>();
    for (const r of veat) {
      const k = r.orgnr || r.oppdragsgiver;
      const p = per.get(k) ?? { navn: r.oppdragsgiver, orgnr: r.orgnr, n: 0, marked: new Map() };
      p.n++; if (r.marked) p.marked.set(r.marked, (p.marked.get(r.marked) ?? 0) + 1);
      per.set(k, p);
    }
    const rows = [...per.values()].filter((p) => p.n >= MIN);
    typer.push({
      id: 'direkte', chip: 'Uten konkurranse', tittel: 'Oppdragsgivere som ofte kjøper uten konkurranse',
      klart: 'Offentlige oppdragsgivere som har varslet mange kjøp der de velger leverandør direkte, uten konkurranse. Det er lovlig i bestemte tilfeller, for eksempel ved patenter eller enerett, men det gir ingen priskonkurranse.',
      regel: `Oppdragsgivere med minst ${MIN} intensjonskunngjøringer om direkte tildeling over EØS-terskelen i 2024–2025.`,
      rang: 'Antall varslede kjøp uten konkurranse',
      rader: rows.map((p) => {
        const [m, mn] = [...p.marked].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        return {
          navn: navnFra(p.navn), lenke: p.orgnr ? orgLenke(p.orgnr, navnFra(p.navn)) : '',
          tekst: `Varslet ${p.n} kjøp uten konkurranse i 2024–2025${m ? `, flest innen ${m.toLowerCase().replace(/\bit-/g, 'IT-')} (${mn})` : ''}.`,
          tall: String(p.n), under: 'kjøp uten konkurranse', sort: p.n,
          kilde: { tittel: 'TED, EUs database for offentlige anskaffelser', url: `https://ted.europa.eu/en/search/result?search-scope=ALL&FT=${encodeURIComponent(p.orgnr || p.navn)}` },
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: ukJ.metode, forbehold: ukJ.forbehold, forklaringer: ukJ.legitime_forklaringer, kilder: ukJ.kilder ?? [], data: csvLenke(ukJ),
    });
  }

  // 3b. Leverandører som gang på gang er eneste tilbyder, hos flere oppdragsgivere
  {
    const rows = csv(enC).filter((r) => r.med_i_listen === 'ja');
    const m = /minst (\d+) offentlige kontrakter .* hos minst (\d+)/.exec(enJ.tittel ?? '');
    const [minK, minO] = [m?.[1] ?? '5', m?.[2] ?? '3'];
    typer.push({
      id: 'leverandorer', chip: 'Eneste tilbyder', tittel: 'Leverandører som ofte er eneste tilbyder',
      klart: 'Leverandører som gang på gang vinner offentlige kontrakter der ingen andre ga tilbud, hos flere ulike oppdragsgivere. Ofte gjelder det lisenser eller egne systemer som bare én kan levere, men det er verdt å spørre om det finnes alternativer.',
      regel: `Leverandører som vant minst ${minK} kontrakter over EØS-terskelen i 2024–2025 som eneste tilbyder, hos minst ${minO} ulike oppdragsgivere.`,
      rang: 'Antall kontrakter vunnet som eneste tilbyder',
      rader: rows.map((r) => ({
        navn: navnFra(r.leverandor), lenke: orgLenke(r.orgnr),
        tekst: `Var eneste tilbyder i ${r.som_eneste_tilbyder} av de ${r.kunngjoringer_vunnet} kontraktene selskapet vant alene i 2024–2025, hos ${r.ulike_oppdragsgivere} ulike oppdragsgivere.`,
        tall: r.som_eneste_tilbyder, under: 'kontrakter som eneste tilbyder', sort: tall(r.som_eneste_tilbyder) + tall(r.ulike_oppdragsgivere) / 100,
        kilde: { tittel: 'TED, EUs database for offentlige anskaffelser', url: `https://ted.europa.eu/en/search/result?search-scope=ALL&FT=${encodeURIComponent(r.orgnr)}` },
      })).sort((a, b) => b.sort - a.sort),
      metode: enJ.metode, forbehold: enJ.forbehold, forklaringer: enJ.legitime_forklaringer, kilder: enJ.kilder ?? [], data: csvLenke(enJ),
    });
  }

  // 4. Konsulentkjøp som har vokst mye
  {
    const MIN = 5e7, VEKST = 50;
    const rows = csv(konsC).filter((r) => r.med_alle_ar === 'True' && tall(r.realvekst_pst) >= VEKST && tall(r.konsulent_2025_kr) >= MIN);
    const aar = Object.keys(rows[0] ?? {}).map((k) => /^konsulent_(\d{4})_kr$/.exec(k)?.[1]).filter(Boolean) as string[];
    const [a0, a1] = [aar[0], aar.at(-1)!];
    typer.push({
      id: 'konsulenter', chip: 'Konsulenter', tittel: 'Statlige virksomheter der konsulentkjøpene har vokst mest',
      klart: 'Statlige virksomheter som har kjøpt mye mer konsulenthjelp enn før, også etter at prisstigningen er trukket fra. Det kan være riktig i en oppbygging, men det er verdt å spørre om de bygger egen kompetanse.',
      regel: `Konsulentkjøpene økte minst ${VEKST} % i faste kroner fra ${a0} til ${a1}, og var minst ${fmtKr(MIN)} kr i ${a1}.`,
      rang: `Økning i faste kroner fra ${a0} til ${a1}`,
      rader: rows.map((r) => {
        const fra = tall(r[`konsulent_${a0}_kr`]), til = tall(r[`konsulent_${a1}_kr`]), andel = tall(r[`konsulent_andel_av_lonn_${a1}_pst`]);
        const id = nodeFor.get(r.orgnr) ?? nodeForNavn(r.virksomhet);
        return {
          navn: r.virksomhet, lenke: id ? `#n-${id}` : '',
          tekst: `Fra ${kroner(fra)} i ${a0} til ${kroner(til)} i ${a1}. Justert for prisstigning er det ${pct(tall(r.realvekst_pst) / 100)} mer.${Number.isFinite(andel) ? ` Det tilsvarer ${nf(andel, 0)} kr per 100 kr i lønn.` : ''} År for år, uten justering: ${aar.map((å) => `${å} ${kroner(tall(r[`konsulent_${å}_kr`]))}`).join(', ')}.`,
          tall: `+${kroner(tall(r.endring_faste_kr))}`, under: `mer enn i ${a0}, justert for prisstigning`, sort: tall(r.endring_faste_kr), kilde: siste(konsJ.kilder, /Rådata/),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: konsJ.metode, forbehold: konsJ.forbehold, forklaringer: konsJ.legitime_forklaringer, kilder: konsJ.kilder ?? [], data: csvLenke(konsJ),
    });
  }

  // Helseforetak og universiteter: hvert foretak eller institusjon mot de andre (analyse/helseforetak.py og analyse/universiteter.py)
  const [hfJ, hfC, uhJ, uhC] = await Promise.all([
    hentJson('data/innsikt/helseforetak.json').catch(() => null), hentTekst('data/innsikt/helseforetak.csv').catch(() => ''),
    hentJson('data/innsikt/universiteter.json').catch(() => null), hentTekst('data/innsikt/universiteter.csv').catch(() => ''),
  ]);
  // Noden i pengestrømmen: helseforetakene er hf-<orgnr>, universitetene og høyskolene uh-<orgnr>
  // Navnene skrives litt ulikt i kildene («Høgskolen i Molde, vitenskapelig høgskole i logistikk», «… (NMBU)»), så første del av navnet holder
  const norm = (t: string) => t.toLowerCase().replace(/\(.*\)|,.*$/g, '').replace(/\bhf\b|\bi\b|[^a-zæøå]/g, '');
  const nodeMed = (pref: string, navn: string) => [...byId.values()].find((g) => g.id.startsWith(pref) && norm(g.navn) === norm(navn))?.id ?? nodeForNavn(navn);
  const fortegn = (x: number) => `${Math.round(x * 100) === 0 ? '' : x > 0 ? '+' : '−'}${nf(Math.abs(x) * 100, 0)}\u00a0%`;
  const hele = (x: number) => `${nf(Math.round(x / 1000) * 1000, 0)} kr`;
  if (hfJ && hfC) {
    const { kostnad: ak, ventetid: av, fristbrudd: af } = hfJ.aar as { kostnad: number; ventetid: number; fristbrudd: number };
    const G_ = hfJ.regel as Record<string, number>;
    const alle = csv(hfC).filter((r) => r.med_i_sammenligningen === 'True');
    const rows = alle.filter((r) => r.avvik_kostnad || r.avvik_ventetid || r.avvik_fristbrudd);
    // Kostnaden avhenger mye av bosettingen. Derfor vises også forskjellen mot de andre foretakene i samme helseregion.
    const median = (x: number[]) => { const s = [...x].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const iRegionen = (r: Record<string, string>) => {
      const andre = alle.filter((x) => x.region === r.region && x !== r).map((x) => tall(x[`kostnad_per_drg_poeng_${ak}_kr`]));
      return andre.length >= 2 ? tall(r[`kostnad_per_drg_poeng_${ak}_kr`]) / median(andre) - 1 : null;
    };
    const MAAL = { kostnad: ['dyrere per behandling', 'billigere per behandling'], ventetid: ['lengre ventetid', 'kortere ventetid'], fristbrudd: ['flere som venter for lenge', 'færre som venter for lenge'] } as const;
    typer.push({
      id: 'helseforetak', chip: 'Sykehus', tittel: 'Helseforetak som skiller seg ut fra de andre',
      klart: 'De 19 helseforetakene som driver vanlige sykehus, sammenlignet på tre ting: hva en gjennomsnittlig behandling koster, hvor lenge pasientene venter, og hvor mange som får behandling etter fristen. Høy kostnad er lettere å forsvare om pasientene får raskere hjelp.',
      regel: `Foretaket ligger langt fra midten av de andre foretakene på minst ett av målene: kostnad per DRG-poeng minst ${nf(G_.kostnad * 100, 0)} % over eller under (${ak}), ventetid i somatikk minst ${nf(G_.ventetid * 100, 0)} % lengre eller kortere (${av}), eller andelen fristbrudd minst ${nf(G_.fristbrudd * 100, 0)} % høyere eller lavere (${af}).`,
      rang: 'Det som er dårligst for innbyggerne først (dyrere, lengre ventetid, flere fristbrudd), deretter hvor stort avviket er',
      rader: rows.map((r) => {
        const k = tall(r[`kostnad_per_drg_poeng_${ak}_kr`]), km = tall(r.median_andre_kostnad_kr);
        const v = tall(r[`ventetid_somatikk_${av}_dager`]), vm = tall(r.median_andre_ventetid_dager);
        const f = tall(r[`andel_fristbrudd_${af}_pst`]), fm = tall(r.median_andre_fristbrudd_pst);
        const rel = { kostnad: k / km - 1, ventetid: v / vm - 1, fristbrudd: f / fm - 1 };
        const flagg = (['kostnad', 'ventetid', 'fristbrudd'] as const).filter((m) => r[`avvik_${m}`]);
        const ugunstig = flagg.filter((m) => r[`avvik_${m}`] === 'høyere');
        const vis = (ugunstig.length ? ugunstig : flagg).sort((a, b) => Math.abs(rel[b]) - Math.abs(rel[a]))[0];
        const navn = r.helseforetak.replace(/ HF$/, '');
        const id = nodeMed('hf-', r.helseforetak);
        return {
          navn, lenke: id ? `#n-${id}` : '',
          tekst: `${navn} brukte ${nf(k, 0)} kr per gjennomsnittlige behandling (DRG-poeng) i ${ak}, mot ${nf(km, 0)} kr i midten av de andre foretakene (${fortegn(rel.kostnad)})${r.avvik_kostnad && iRegionen(r) != null ? `, og ${Math.abs(iRegionen(r)!) < 0.01 ? 'omtrent det samme som' : `${fortegn(iRegionen(r)!)} mot`} midten av de andre foretakene i Helse ${r.region}` : ''}. Pasienter med fysisk sykdom (somatikk) ventet i snitt ${nf(v, 0)} dager i ${av}, mot ${nf(vm, 0)} dager. ${nf(f, 1)} % fikk behandling senere enn fristen de hadde krav på i ${af}, mot ${nf(fm, 1)} %.`,
          tall: fortegn(rel[vis]), under: `${MAAL[vis][rel[vis] > 0 ? 0 : 1]} enn de andre${vis === 'kostnad' && iRegionen(r) != null && Math.abs(iRegionen(r)!) < G_.kostnad ? `, men ikke mot de andre i Helse ${r.region}` : ''}${ugunstig.length > 1 ? `, og ${ugunstig.filter((m) => m !== vis).map((m) => `${MAAL[m][0]} (${fortegn(rel[m])})`).join(' og ')}` : ''}`, sort: ugunstig.length * 10 + Math.abs(rel[vis]),
          kilde: (hfJ.kilder as Kilde[])[vis === 'kostnad' ? 0 : vis === 'ventetid' ? 1 : 2], verdi: Math.round(rel[vis] * 1000) / 1000,
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: hfJ.metode, forbehold: hfJ.forbehold, forklaringer: hfJ.legitime_forklaringer, kilder: hfJ.kilder ?? [], data: csvLenke(hfJ),
    });
  }
  if (uhJ && uhC) {
    const a1 = uhJ.aar as number, a0 = a1 - 1;
    const M = uhJ.modell as { kr_per_60_studiepoeng: number; kr_per_publiseringspoeng: number };
    const alleUh = csv(uhC), rows = alleUh.filter((r) => r.avvik);
    // Medisin er det dyreste faget. De fire universitetene med medisinstudium sammenlignes derfor også med hverandre.
    const MEDISIN = ['Universitetet i Oslo', 'Universitetet i Bergen', 'Norges teknisk-naturvitenskapelige universitet', 'Universitetet i Tromsø - Norges arktiske universitet'];
    const forhold = (r: Record<string, string>) => 1 + tall(r[`forskjell_fra_forventet_${a1}_pst`]) / 100;
    const medisin = (r: Record<string, string>) => {
      if (!MEDISIN.includes(r.institusjon)) return '';
      const andre = alleUh.filter((x) => MEDISIN.includes(x.institusjon) && x !== r).map(forhold).sort((a, b) => a - b);
      if (andre.length !== 3) return '';
      const d = forhold(r) / andre[1] - 1;
      return ` Mot midten av de tre andre universitetene med medisinstudium, som også har de dyreste fagene, er forskjellen ${fortegn(d)}.${Math.abs(d) >= uhJ.regel.grense ? ' Medisin forklarer altså ikke hele forskjellen.' : ' Mye av forskjellen henger altså sammen med medisinstudiet.'}`;
    };
    typer.push({
      id: 'universiteter', chip: 'Universiteter', tittel: 'Universiteter og høyskoler som koster mer eller mindre enn de produserer',
      klart: 'Universitetene og høyskolene lager to ting: studiepoeng og forskning. Vi regner ut hva hver institusjon ville kostet om den betalte gjennomsnittsprisen for begge, og ser hvem som ligger langt over eller under. Dyre fag som medisin og veterinærfag trekker opp.',
      regel: `Driftskostnaden er minst ${nf(uhJ.regel.grense * 100, 0)} % over eller under det studiepoengene og publiseringspoengene tilsier, både i ${a0} og ${a1}. Gjennomsnittsprisen i ${a1} var ${hele(M.kr_per_60_studiepoeng)} per 60 studiepoeng og ${hele(M.kr_per_publiseringspoeng)} per publiseringspoeng.`,
      rang: `Forskjellen fra forventet kostnad i ${a1}, over først`,
      rader: rows.map((r) => {
        const d = tall(r[`forskjell_fra_forventet_${a1}_pst`]) / 100, d0 = tall(r[`forskjell_fra_forventet_${a0}_pst`]) / 100;
        const id = nodeMed('uh-', r.institusjon);
        const uni = r.type === 'universitet' ? 'universitetene' : 'høyskolene';
        return {
          navn: r.institusjon, lenke: id ? `#n-${id}` : '',
          tekst: `Brukte ${kroner(tall(r[`driftskostnader_${a1}_kr`]))} i ${a1}, mot ${kroner(tall(r[`forventet_kostnad_${a1}_kr`]))} med gjennomsnittsprisene. Det er ${hele(tall(r[`kr_per_60_studiepoeng_${a1}`]))} per 60 studiepoeng (midten av ${uni}: ${hele(tall(r.median_samme_type_kr_per_60_studiepoeng))}) og ${hele(tall(r[`kr_per_publiseringspoeng_${a1}`]))} per publiseringspoeng (midten: ${hele(tall(r.median_samme_type_kr_per_publiseringspoeng))}). I ${a0} var forskjellen ${fortegn(d0)}.${medisin(r)}`,
          tall: fortegn(d), under: d > 0 ? 'dyrere enn det den leverer tilsier' : 'billigere enn det den leverer tilsier', sort: d, kilde: (uhJ.kilder as Kilde[])[0], verdi: Math.round(d * 1000) / 1000,
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: uhJ.metode, forbehold: uhJ.forbehold, forklaringer: uhJ.legitime_forklaringer, kilder: uhJ.kilder ?? [], data: csvLenke(uhJ),
    });
  }

  // Politidistriktene og tingrettene: hver enhet mot midten av de andre (analyse/politi.py og analyse/domstoler.py)
  const [poJ, poC, tiJ, tiC] = await Promise.all([
    hentJson('data/innsikt/politidistrikter.json').catch(() => null), hentTekst('data/innsikt/politidistrikter.csv').catch(() => ''),
    hentJson('data/innsikt/tingretter.json').catch(() => null), hentTekst('data/innsikt/tingretter.csv').catch(() => ''),
  ]);
  if (poJ && poC) {
    const a = poJ.aar as number, G_ = poJ.regel as Record<string, number>;
    // Ugunstig retning: dyrere, lavere oppklaring, lengre tid
    const UGUNSTIG = { kostnad: 'høyere', oppklaring: 'lavere', saksbehandlingstid: 'høyere' } as const;
    const TEKST = { kostnad: ['dyrere per anmeldt lovbrudd', 'billigere per anmeldt lovbrudd'], oppklaring: ['høyere oppklaring', 'lavere oppklaring'], saksbehandlingstid: ['lengre saksbehandlingstid', 'kortere saksbehandlingstid'] } as const;
    typer.push({
      id: 'politi', chip: 'Politi', tittel: 'Politidistrikter som skiller seg ut fra de andre',
      klart: 'De tolv politidistriktene har samme oppdrag. Her er de som skiller seg tydelig ut på hva en anmeldelse koster, hvor mange saker som blir oppklart, eller hvor lang tid oppklarte saker tar.',
      regel: `Distriktet ligger langt fra midten av de elleve andre på minst ett mål i ${a}: kostnad per anmeldt lovbrudd minst ${nf(G_.kostnad * 100, 0)} % over eller under, oppklaringsprosent minst ${nf(G_.oppklaring * 100, 0)} % høyere eller lavere, eller saksbehandlingstid for oppklarte saker minst ${nf(G_.saksbehandlingstid * 100, 0)} % lengre eller kortere.`,
      rang: 'Det som er dårligst for innbyggerne først (dyrere, lavere oppklaring, lengre tid), deretter hvor stort avviket er',
      rader: csv(poC).filter((r) => r.avvik_kostnad || r.avvik_oppklaring || r.avvik_saksbehandlingstid).map((r) => {
        const k = tall(r[`kr_per_anmeldt_lovbrudd_${a}`]), km = tall(r.median_andre_kr_per_anmeldt);
        // Kostnad per innbygger som kontroll: få anmeldelser gjør hver anmeldelse dyr, uten at distriktet nødvendigvis bruker mye
        const pi = tall(r[`kr_per_innbygger_${a}`]), piA = csv(poC).filter((x) => x.politidistrikt !== r.politidistrikt).map((x) => tall(x[`kr_per_innbygger_${a}`])).sort((x, y) => x - y);
        const pim = piA.length % 2 ? piA[piA.length >> 1] : (piA[piA.length / 2 - 1] + piA[piA.length / 2]) / 2;
        const o = tall(r[`oppklaringsprosent_${a}`]), om = tall(r.median_andre_oppklaringsprosent);
        const t = tall(r[`saksbehandlingstid_oppklarte_${a}_dager`]), tm = tall(r.median_andre_saksbehandlingstid_dager);
        const rel = { kostnad: k / km - 1, oppklaring: o / om - 1, saksbehandlingstid: t / tm - 1 };
        const flagg = (['kostnad', 'oppklaring', 'saksbehandlingstid'] as const).filter((m) => r[`avvik_${m}`]);
        const ugunstig = flagg.filter((m) => r[`avvik_${m}`] === UGUNSTIG[m]);
        const vis = (ugunstig.length ? ugunstig : flagg).sort((x, y) => Math.abs(rel[y]) - Math.abs(rel[x]))[0];
        return {
          navn: `${r.politidistrikt} politidistrikt`, lenke: byId.has('post-440-1') ? '#n-post-440-1' : byId.has('kap-440') ? '#n-kap-440' : '',
          tekst: `Brukte ${hele(k)} per anmeldt lovbrudd i ${a}, mot ${hele(km)} i midten av de andre distriktene (${fortegn(rel.kostnad)}). Per innbygger var det ${nf(Math.round(pi / 100) * 100, 0)} kr, mot ${nf(Math.round(pim / 100) * 100, 0)} kr (${fortegn(pi / pim - 1)}). ${nf(o, 0)} % av de etterforskede lovbruddene ble oppklart, mot ${nf(om, 0)} %. Oppklarte saker tok ${nf(t, 0)} dager, mot ${nf(tm, 0)} dager.`,
          tall: fortegn(rel[vis]), under: `${TEKST[vis][rel[vis] > 0 ? 0 : 1]} enn de andre`, sort: ugunstig.length * 10 + Math.abs(rel[vis]),
          kilde: (poJ.kilder as Kilde[])[vis === 'kostnad' ? 0 : vis === 'oppklaring' ? 1 : 2], verdi: Math.round(rel[vis] * 1000) / 1000,
        };
      }).sort((x, y) => y.sort - x.sort),
      metode: poJ.metode, forbehold: poJ.forbehold, forklaringer: poJ.legitime_forklaringer, kilder: poJ.kilder ?? [], data: csvLenke(poJ),
    });
  }
  if (tiJ && tiC) {
    const a1 = tiJ.aar as number, a0 = a1 - 1;
    const NAVN = { tvist: 'tvistesaker', meddom: 'straffesaker med meddommere', barnelov: 'saker etter barneloven' } as const;
    const mnd = (x: number) => `${nf(x, 1)} mnd`;
    typer.push({
      id: 'tingretter', chip: 'Tingretter', tittel: 'Tingretter der sakene tar mye lengre eller kortere tid',
      klart: 'De 23 tingrettene har de samme sakene. Her er de der en type sak tar mye lengre eller kortere tid enn i de andre, to år på rad. Tvistesaker er sivile saker mellom to parter. Straffesaker med meddommere er de alvorligere straffesakene, der to lekdommere dømmer sammen med en fagdommer. Saker etter barneloven gjelder foreldreansvar, fast bosted og samvær. Domstoladministrasjonen publiserer ikke kostnader per tingrett, så kostnad per sak kan ikke sammenlignes.',
      regel: `Saksbehandlingstiden for tvistesaker, straffesaker med meddommere eller saker etter barneloven er minst ${nf(tiJ.regel.grense * 100, 0)} % lengre eller kortere enn midten av de andre tingrettene, både i ${a0} og ${a1}.`,
      rang: 'Lengre tid først, deretter hvor stort avviket er',
      rader: csv(tiC).filter((r) => r.avvik_tvist || r.avvik_meddom || r.avvik_barnelov).map((r) => {
        const flagg = (['tvist', 'meddom', 'barnelov'] as const).filter((k) => r[`avvik_${k}`]);
        const rel = (k: (typeof flagg)[number], å: number) => tall(r[`${k}_${å}_mnd`]) / tall(r[`${k}_median_andre_${å}_mnd`]) - 1;
        const lengre = flagg.filter((k) => r[`avvik_${k}`] === 'lengre');
        const vis = (lengre.length ? lengre : flagg).sort((x, y) => Math.abs(rel(y, a1)) - Math.abs(rel(x, a1)))[0];
        return {
          navn: `${r.tingrett} tingrett`, lenke: byId.has('post-410-1') ? '#n-post-410-1' : byId.has('kap-410') ? '#n-kap-410' : '',
          tekst: flagg.map((k) => `${stor(NAVN[k])} tok ${mnd(tall(r[`${k}_${a1}_mnd`]))} i ${a1}, mot ${mnd(tall(r[`${k}_median_andre_${a1}_mnd`]))} i midten av de andre (${a0}: ${mnd(tall(r[`${k}_${a0}_mnd`]))} mot ${mnd(tall(r[`${k}_median_andre_${a0}_mnd`]))})`).join('. ') + '.',
          tall: fortegn(rel(vis, a1)), under: `${rel(vis, a1) > 0 ? 'lengre' : 'kortere'} tid for ${NAVN[vis]}`, sort: (lengre.length ? 10 : 0) + rel(vis, a1),
          kilde: (tiJ.kilder as Kilde[])[0], verdi: Math.round(rel(vis, a1) * 1000) / 1000,
        };
      }).sort((x, y) => y.sort - x.sort),
      metode: tiJ.metode, forbehold: tiJ.forbehold, forklaringer: tiJ.legitime_forklaringer, kilder: tiJ.kilder ?? [], data: csvLenke(tiJ),
    });
  }

  // Grunnskolen og sykehjemmene: kommunen mot like kommuner i samme KOSTRA-gruppe (analyse/skoler.py og analyse/sykehjem.py)
  const [skJ, skC, shJ, shC] = await Promise.all([
    hentJson('data/innsikt/grunnskole.json').catch(() => null), hentTekst('data/innsikt/grunnskole.csv').catch(() => ''),
    hentJson('data/innsikt/sykehjem.json').catch(() => null), hentTekst('data/innsikt/sykehjem.csv').catch(() => ''),
  ]);
  const kommuneNode = (nr: string) => (byId.has(`kommune-${nr}`) ? `#n-kommune-${nr}` : '');
  const poeng = (x: number) => `${nf(Math.abs(x), 1)} grunnskolepoeng ${x < 0 ? 'mindre' : 'mer'}`;
  if (skJ && skC) {
    const a1 = skJ.aar as number, a0 = a1 - 1, [p0, p1] = skJ.perioder as string[];
    typer.push({
      id: 'skoler', chip: 'Skoler', tittel: 'Kommuner der skolen koster mer, men elevene lærer mindre enn forventet',
      klart: 'Udir regner ut hvilke karakterer elevene på ungdomstrinnet ville fått ut fra foreldrenes utdanning og annen bakgrunn. Forskjellen fra det de faktisk får, kalles skolebidraget. Her er kommunene som bruker mye mer enn like kommuner på grunnskolen og likevel har et skolebidrag klart under null, og de som bruker mye mindre og har et klart positivt skolebidrag.',
      regel: `Kommunen bruker minst ${nf(skJ.regel.grense * 100, 0)} % mer på grunnskolen per innbygger 6–15 år enn midten av like kommuner (samme KOSTRA-gruppe) både i ${a0} og ${a1}, og skolebidraget er klart under null (hele Udirs usikkerhetsintervall under null) både i ${p0} og ${p1}. Eller motsatt: minst ${nf(skJ.regel.grense * 100, 0)} % mindre og klart over null.`,
      rang: 'Dyrere og svakere først, deretter hvor mye mer kommunen bruker',
      rader: csv(skC).filter((r) => r.avvik).map((r) => {
        const d = tall(r[`forskjell_${a1}_pst`]) / 100, b1 = tall(r[`skolebidrag_${p1}`]), b0 = tall(r[`skolebidrag_${p0}`]);
        const dyr = r.avvik === 'dyrere og svakere';
        return {
          navn: r.kommune, lenke: kommuneNode(r.kommunenr),
          tekst: `${r.kommune} brukte ${hele(tall(r[`kr_per_innbygger_6_15_${a1}`]))} per innbygger 6–15 år på grunnskolen i ${a1}, mot ${hele(tall(r[`median_like_kommuner_${a1}`]))} i midten av like kommuner (${fortegn(d)}). Elevene på ungdomstrinnet fikk ${poeng(b1)} enn bakgrunnen tilsier i ${p1}, og ${poeng(b0)} i ${p0}. Ett grunnskolepoeng er en tidel karakter i snitt i hvert fag, så ${nf(Math.abs(b1), 1)} poeng er som om hver elev fikk ${nf(Math.abs(b1) / 10, 2)} karakter ${b1 < 0 ? 'lavere' : 'høyere'} i alle fag.`,
          tall: fortegn(d), under: dyr ? 'bruker mer, elevene lærer mindre enn forventet' : 'bruker mindre, elevene lærer mer enn forventet',
          sort: (dyr ? 10 : 0) + Math.abs(d), kilde: (skJ.kilder as Kilde[])[1], verdi: Math.round(d * 1000) / 1000,
        };
      }).sort((x, y) => y.sort - x.sort),
      metode: skJ.metode, forbehold: skJ.forbehold, forklaringer: skJ.legitime_forklaringer, kilder: skJ.kilder ?? [], data: csvLenke(skJ),
    });
  }
  if (shJ && shC) {
    const a1 = shJ.aar as number, a0 = a1 - 1, t2 = (x: string) => (x === '' ? 'ikke oppgitt' : `${nf(Math.round(tall(x) * 60), 0)} minutter`); // timer per uke som minutter, som er lettere å se for seg
    typer.push({
      id: 'sykehjem', chip: 'Sykehjem', tittel: 'Kommuner der en sykehjemsplass koster mye mer, uten mer tid med lege og fysioterapeut',
      klart: 'Hva en sykehjemsplass koster, sammenlignet med like kommuner, og hvor mye tid med lege og fysioterapeut hver beboer får i uka. Her er kommunene der plassen er mye dyrere uten at beboerne får mer av den helsehjelpen, og de der plassen er mye billigere og beboerne får mye mindre.',
      regel: `En plass koster minst ${nf(shJ.regel.grense * 100, 0)} % mer enn midten av like kommuner (samme KOSTRA-gruppe) både i ${a0} og ${a1}, og beboerne får like mange eller færre timer med både lege og fysioterapeut som i like kommuner i ${a1}. Eller: minst ${nf(shJ.regel.grense * 100, 0)} % billigere begge årene, og minst ${nf(shJ.regel.lav_kvalitet * 100, 0)} % færre timer med både lege og fysioterapeut.`,
      rang: 'Dyrere uten mer helsehjelp først, deretter hvor stor forskjellen i kostnad er',
      rader: csv(shC).filter((r) => r.avvik).map((r) => {
        const d = tall(r[`forskjell_${a1}_pst`]) / 100, dyr = r.avvik === 'dyrere uten mer helsehjelp';
        return {
          navn: r.kommune, lenke: kommuneNode(r.kommunenr),
          tekst: `En kommunal sykehjemsplass kostet ${hele(tall(r[`kr_per_plass_${a1}`]))} i ${a1}, mot ${hele(tall(r[`median_like_kommuner_${a1}`]))} i midten av like kommuner (${fortegn(d)}; ${a0}: ${fortegn(tall(r[`forskjell_${a0}_pst`]) / 100)}). Hver beboer fikk i snitt ${t2(r[`legetimer_per_beboer_uke_${a1}`])} med lege og ${t2(r[`fysioterapitimer_per_beboer_uke_${a1}`])} med fysioterapeut i uka, mot ${t2(r.legetimer_per_beboer_uke_median_like_kommuner)} og ${t2(r.fysioterapitimer_per_beboer_uke_median_like_kommuner)} i like kommuner.`,
          tall: fortegn(d), under: dyr ? 'dyrere per plass, ikke mer lege og fysio' : 'billigere per plass, mye mindre lege og fysio',
          sort: (dyr ? 10 : 0) + Math.abs(d), kilde: (shJ.kilder as Kilde[])[0], verdi: Math.round(d * 1000) / 1000,
        };
      }).sort((x, y) => y.sort - x.sort),
      metode: shJ.metode, forbehold: shJ.forbehold, forklaringer: shJ.legitime_forklaringer, kilder: shJ.kilder ?? [], data: csvLenke(shJ),
    });
  }

  const [bhJ, bhC] = await Promise.all([hentJson('data/innsikt/barnehage.json').catch(() => null), hentTekst('data/innsikt/barnehage.csv').catch(() => '')]);

  // «Din kommune»: pengene og hva innbyggerne får, for alle kommuner, ikke bare de som står på listene
  kvalitet.clear();
  const leggTil = (nr: string, x: { tjeneste: string; tekst: string; lenke: string }) => kvalitet.set(nr, [...(kvalitet.get(nr) ?? []), x]);
  const mot = (d: number) => (Math.round(d * 100) === 0 ? 'omtrent som midten av like kommuner' : `${fortegn(d)} mot midten av like kommuner`);
  const minutter = (x: string) => `${nf(Math.round(tall(x) * 60), 0)} minutter`;
  if (skJ && skC) {
    const a1 = skJ.aar as number, p1 = (skJ.perioder as string[])[1];
    for (const r of csv(skC)) {
      if (!r[`kr_per_innbygger_6_15_${a1}`]) continue;
      const b = r[`skolebidrag_${p1}`], lo = tall(r[`skolebidrag_${p1}_nedre`]), hi = tall(r[`skolebidrag_${p1}_ovre`]);
      const bidrag = b === '' ? 'Udir har ikke skolebidrag for kommunen (under 20 elever).'
        : `Elevene på ungdomstrinnet fikk ${poeng(tall(b))} enn bakgrunnen tilsier i ${p1}${hi < 0 ? ', klart under det forventede' : lo > 0 ? ', klart over det forventede' : ', innenfor usikkerheten, altså omtrent som forventet'}.`;
      leggTil(r.kommunenr, { tjeneste: 'Grunnskole', lenke: '#/effektivitet/skoler', tekst: `${hele(tall(r[`kr_per_innbygger_6_15_${a1}`]))} per innbygger 6–15 år i ${a1}, ${mot(tall(r[`forskjell_${a1}_pst`]) / 100)}. ${bidrag}` });
    }
  }
  if (shJ && shC) {
    const a1 = shJ.aar as number;
    for (const r of csv(shC)) {
      if (!r[`kr_per_plass_${a1}`]) continue;
      const tid = r[`legetimer_per_beboer_uke_${a1}`] !== '' && r.legetimer_per_beboer_uke_median_like_kommuner !== ''
        ? ` Hver beboer fikk ${minutter(r[`legetimer_per_beboer_uke_${a1}`])} med lege${r[`fysioterapitimer_per_beboer_uke_${a1}`] !== '' ? ` og ${minutter(r[`fysioterapitimer_per_beboer_uke_${a1}`])} med fysioterapeut` : ''} i uka, mot ${minutter(r.legetimer_per_beboer_uke_median_like_kommuner)}${r.fysioterapitimer_per_beboer_uke_median_like_kommuner !== '' ? ` og ${minutter(r.fysioterapitimer_per_beboer_uke_median_like_kommuner)}` : ''} i like kommuner.` : '';
      leggTil(r.kommunenr, { tjeneste: 'Sykehjem', lenke: '#/effektivitet/sykehjem', tekst: `${hele(tall(r[`kr_per_plass_${a1}`]))} per kommunal plass i ${a1}, ${mot(tall(r[`forskjell_${a1}_pst`]) / 100)}.${tid}` });
    }
  }
  if (bhJ && bhC) {
    const a1 = bhJ.aar as number;
    for (const r of csv(bhC)) {
      if (!r[`kr_per_barn_${a1}`]) continue;
      const voksne = r[`barn_per_arsverk_${a1}`] !== '' && r.barn_per_arsverk_median_like_kommuner !== ''
        ? ` Det var ${nf(tall(r[`barn_per_arsverk_${a1}`]), 1)} barn per voksen i full stilling, mot ${nf(tall(r.barn_per_arsverk_median_like_kommuner), 1)} i like kommuner.` : '';
      leggTil(r.kommunenr, { tjeneste: 'Barnehage', lenke: '#/effektivitet/barnehage', tekst: `${hele(tall(r[`kr_per_barn_${a1}`]))} per barn i kommunal barnehage i ${a1}, ${mot(tall(r[`forskjell_${a1}_pst`]) / 100)}.${voksne}` });
    }
  }
  if (bhJ && bhC) {
    const a1 = bhJ.aar as number, a0 = a1 - 1, t1 = (x: string) => (x === '' ? 'ikke oppgitt' : nf(tall(x), 1));
    typer.push({
      id: 'barnehage', chip: 'Barnehage', tittel: 'Kommuner der barnehageplassen koster mye mer, uten flere voksne per barn',
      klart: 'Lønn er det meste av det en barnehage koster. Derfor betyr en dyr barnehage som regel flere voksne per barn. Her er kommunene der en plass i kommunal barnehage er mye dyrere enn i like kommuner uten at barna har flere voksne rundt seg, og de der plassen er mye billigere og barna har færre voksne.',
      regel: `En plass i kommunal barnehage koster minst ${nf(bhJ.regel.grense * 100, 0)} % mer enn midten av like kommuner (samme KOSTRA-gruppe) både i ${a0} og ${a1}, og det er like mange eller flere barn per voksen som i like kommuner. Eller: minst ${nf(bhJ.regel.grense * 100, 0)} % billigere begge årene, og minst ${nf(bhJ.regel.faerre_voksne * 100, 0)} % flere barn per voksen.`,
      rang: 'Dyrere uten flere voksne først, deretter hvor stor forskjellen i kostnad er',
      rader: csv(bhC).filter((r) => r.avvik).map((r) => {
        const d = tall(r[`forskjell_${a1}_pst`]) / 100, dyr = r.avvik === 'dyrere uten flere voksne';
        return {
          navn: r.kommune, lenke: kommuneNode(r.kommunenr),
          tekst: `En plass i kommunal barnehage kostet ${hele(tall(r[`kr_per_barn_${a1}`]))} i ${a1}, mot ${hele(tall(r[`median_like_kommuner_${a1}`]))} i midten av like kommuner (${fortegn(d)}; ${a0}: ${fortegn(tall(r[`forskjell_${a0}_pst`]) / 100)}). Det var ${t1(r[`barn_per_arsverk_${a1}`])} barn per voksen i full stilling, mot ${t1(r.barn_per_arsverk_median_like_kommuner)} i like kommuner. ${t1(r[`andel_barnehagelaerer_${a1}_pst`])} % av stillingene var barnehagelærere, mot ${t1(r.andel_barnehagelaerer_median_like_kommuner)} %.`,
          tall: fortegn(d), under: dyr ? 'dyrere per barn, ikke flere voksne' : 'billigere per barn, færre voksne',
          sort: (dyr ? 10 : 0) + Math.abs(d), kilde: (bhJ.kilder as Kilde[])[0], verdi: Math.round(d * 1000) / 1000,
        };
      }).sort((x, y) => y.sort - x.sort),
      metode: bhJ.metode, forbehold: bhJ.forbehold, forklaringer: bhJ.legitime_forklaringer, kilder: bhJ.kilder ?? [], data: csvLenke(bhJ),
    });
  }

  // 5. Riksrevisjonen: årsregnskap med forbehold, og alvorlige funn i undersøkelser
  {
    const alle = csv(rrC);
    const siste = Math.max(...alle.map((r) => tall(r.regnskapsaar)));
    const tidligere = (v: string) => alle.filter((r) => r.virksomhet === v && tall(r.regnskapsaar) < siste).map((r) => r.regnskapsaar);
    const rrKilde = rrJ.kilder?.at(-1);
    const rader: Rad[] = alle.filter((r) => tall(r.regnskapsaar) === siste).map((r) => {
      const ikke = /ikke uttale/.test(r.type), id = nodeForNavn(r.virksomhet), t = [...new Set(tidligere(r.virksomhet))];
      return {
        navn: r.virksomhet, lenke: id ? `#n-${id}` : '',
        tekst: `${ikke ? `Riksrevisjonen kunne ikke uttale seg om årsregnskapet for ${siste}` : `Revisjonsberetning med forbehold for ${siste}`}.${t.length ? ` Også i ${t.join(', ').replace(/, (\d{4})$/, ' og $1')}.` : ''}`,
        tall: ikke ? 'Ingen uttalelse' : 'Forbehold', under: ikke ? `kunne ikke si om regnskapet ${siste} er riktig` : `godkjente ikke hele regnskapet ${siste}`, sort: (ikke ? 3 : 1) + t.length / 10, kilde: rrKilde, grupper: ['arsregnskap'],
      };
    });
    // Alvorlige funn fra Riksrevisjonens undersøkelser (signaler med tall og kilde)
    for (const s of G.signaler.filter((x) => x.type === 'revisjon' && (x.styrke === 'hoy' || x.styrke === 'middels') && x.tall?.length && !/: Revisjonsfunn$/.test(x.tittel))) {
      // Det mest presise leddet i treet: en post før et kapittel, et kapittel før et område
      const dybde = (n: string) => (/^post-/.test(n) ? 0 : /^kap-/.test(n) ? 1 : /^omrade-/.test(n) ? 3 : 2);
      const id = s.noder.filter((n) => byId.has(n)).sort((x, y) => dybde(x) - dybde(y))[0];
      rader.push({
        navn: s.tittel.replace(/^Riksrevisjonen:\s*/, ''), lenke: id ? `#n-${id}` : '',
        tekst: s.sammendrag.split(/(?<=\.)\s/)[0], tall: s.tall![0].verdi.replace(/^ca\.\s*/, ''), under: s.tall![0].etikett.toLowerCase(),
        sort: s.styrke === 'hoy' ? 2.5 : 0.5, kilde: s.kilder[0], grupper: ['undersokelser'],
      });
    }
    typer.push({
      id: 'revisjon', chip: 'Revisjon', tittel: 'Funn fra Riksrevisjonen',
      klart: 'Riksrevisjonen kontrollerer statens regnskaper og pengebruk på vegne av Stortinget. Her er regnskapene de ikke kunne godkjenne uten forbehold, og de alvorligste funnene fra undersøkelsene deres.',
      regel: `Statlige årsregnskap for ${siste} som fikk forbehold, eller der Riksrevisjonen ikke kunne uttale seg, og Riksrevisjonens alvorligste funn i undersøkelser av forvaltningen.`,
      rang: 'Hvor alvorlig Riksrevisjonen vurderer det: ingen uttalelse først, så alvorlige funn, så forbehold',
      rader: rader.sort((a, b) => b.sort - a.sort),
      under: [
        { id: 'arsregnskap', chip: `Årsregnskap ${siste}`, regel: `Statlige årsregnskap for ${siste} som fikk revisjonsberetning med forbehold, eller der Riksrevisjonen ikke kunne uttale seg.` },
        { id: 'undersokelser', chip: 'Undersøkelser', regel: 'Riksrevisjonens alvorligste funn i undersøkelser av hvordan forvaltningen bruker pengene.' },
      ],
      metode: rrJ.metode, forbehold: rrJ.forbehold, forklaringer: rrJ.legitime_forklaringer, kilder: rrJ.kilder ?? [], data: csvLenke(rrJ),
    });
  }

  // 6 og 7. Mottakere som skiller seg ut fra like aktører, og lederlønn
  if (I) {
    const meta: mott.Meta = I.meta;
    const R = mott.rader(I);
    const regel = (id: string) => meta.regler.find((r) => r.id === id);
    const ord = (p: number | null) => (p == null ? '' : p >= 50 ? `, høyere enn ${p} % av like aktører` : `, lavere enn ${100 - p} % av like aktører`);
    // aarBeregnet: minst halvparten av beløpet er en beregnet andel av en større post (for eksempel kjøp av togtjenester), ikke et beløp som står i kilden
    const penger = (r: mott.Rad) => [r.aarSum ? `${(r as mott.Rad & { aarBeregnet?: boolean }).aarBeregnet ? 'anslagsvis ' : ''}${kroner(r.aarSum)} i tilskudd og bevilgninger${r.aarAar ? ` (${r.aarAar})` : ''}` : '', r.kontrakt ? `kontrakter for ${kroner(r.kontrakt)}` : ''].filter(Boolean).join(' og ');
    const beskriv: Record<string, (r: mott.Rad) => string> = {
      'margin-offentlig': (r) => `Driftsmargin ${pct(r.margin ?? 0)}${ord(r.marginPct)}, med mye offentlige penger`,
      'underskudd-offentlig': (r) => `Underskudd i drift flere år på rad med mye offentlige penger (driftsmargin ${r.margin != null ? `${r.margin < 0 ? '−' : ''}${pct(Math.abs(r.margin))}` : 'ukjent'})`,
      'lonn-hoy': (r) => `Lønnskostnad ${kroner(Math.round((r.lonnPerAnsatt ?? 0) / 1e3) * 1e3)} per ansatt${ord(r.lonnPct)}`,
      status: (r) => `Registrert som ${(r.status ?? 'slettet').toLowerCase()} i Enhetsregisteret etter å ha fått offentlige penger`,
      konkurranse: () => 'Minst halvparten av kontraktene fikk bare ett tilbud eller ble tildelt uten konkurranse',
    };
    const reglerM = ['margin-offentlig', 'underskudd-offentlig', 'lonn-hoy', 'status', 'konkurranse'].filter((x) => regel(x));
    const rrk = (orgnr: string): Kilde => ({ tittel: 'Brønnøysundregistrene: Regnskapsregisteret', url: `https://virksomhet.brreg.no/nb/oppslag/enheter/${orgnr}` });
    const m = R.filter((r) => r.avvik && r.avvik.split(',').some((a) => reglerM.includes(a)));
    typer.push({
      id: 'mottakere', chip: 'Mottakere', tittel: 'Mottakere som skiller seg ut fra like aktører',
      klart: 'Selskaper og organisasjoner som lever mye av offentlige penger, og som skiller seg tydelig ut fra andre i samme bransje, for eksempel med svært høy fortjeneste, høye lønninger eller underskudd år etter år.',
      regel: 'Selskaper, stiftelser og foretak som får offentlige penger, og som avviker tydelig fra andre mottakere i samme næring etter en av fem faste regler.',
      rang: 'Hvor mye offentlige penger mottakeren får (tilskudd, bevilgninger og kontrakter)',
      under: reglerM.map((id) => ({ id: UNDER_ID[id], chip: UNDER_CHIP[id], regel: `${regel(id)!.tittel}: ${regel(id)!.regel}` })),
      rader: m.map((r) => {
        const av = r.avvik.split(',').filter((a) => beskriv[a]);
        return {
          navn: akronym(r.navn), lenke: orgLenke(r.orgnr),
          tekst: `${av.map((a) => beskriv[a](r)).join('. ')}.${penger(r) ? ` Får ${penger(r)}.` : ' Beløpet er ikke oppgitt i kildene, for eksempel en kontrakt der kunngjøringen ikke har verdi.'}`,
          tall: r.aarSum + r.kontrakt ? kroner(r.aarSum + r.kontrakt) : 'Ukjent beløp', under: `${av.map((a) => UNDER_CHIP[a].toLowerCase()).join(', ')}${av.length ? ' · ' : ''}${(r as mott.Rad & { aarBeregnet?: boolean }).aarBeregnet ? 'offentlige penger, delvis anslått' : 'offentlige penger'}`, sort: r.aarSum + r.kontrakt, kilde: rrk(r.orgnr), grupper: av.map((a) => UNDER_ID[a]),
        };
      }).sort((a, b) => b.sort - a.sort),
      metode: `${reglerM.map((id) => `${regel(id)!.tittel}: ${regel(id)!.regel}`).join(' ')} ${meta.metode.peer}`,
      forbehold: reglerM.map((id) => regel(id)!.forbehold),
      kilder: Object.values(meta.kilder).filter((k) => /enhetsregisteret|regnskapsregisteret/i.test(k.tittel)).map((k) => ({ tittel: k.tittel, url: k.url })),
    });
    const lr = regel('leder-hoy');
    if (lr) {
      const l0 = R.filter((r) => r.avvik?.split(',').includes('leder-hoy') && r.leder && r.lederMotSnitt);
      // Regelen gjelder helt år. Profilen sier hvem lederen var, om det var helt år, og hvor tallet står. En godtgjørelse for
      // en del av året (for eksempel med sluttvederlag) er ikke sammenlignbar, så den raden tas ikke med.
      const prof = await Promise.all(l0.map((r) => mott.lastProfil(r.orgnr).catch(() => null)));
      const l = l0.map((r, i) => ({ r, ld: prof[i]?.ledere.find((x) => x.topp && x.total === r.leder) ?? prof[i]?.ledere.find((x) => x.topp) }))
        .filter(({ ld }) => !ld || ld.helaar);
      typer.push({
        id: 'lederlonn', chip: 'Lederlønn', tittel: 'Toppledere som tjener langt mer enn sine egne ansatte',
      klart: 'Toppledere i selskaper og stiftelser som får offentlige penger, og som får mange ganger så mye som det en ansatt i snitt koster virksomheten.',
        regel: lr.regel, rang: 'Topplederens godtgjørelse delt på lønnskostnaden per ansatt',
        rader: l.map(({ r, ld }) => ({
          navn: r.navn, lenke: `#o-${r.orgnr}`,
          tekst: `${ld ? `Topplederen (${ld.rolle.toLowerCase()}) fikk ${kroner(r.leder!)} i samlet godtgjørelse i ${ld.aar}` : `Topplederen fikk ${kroner(r.leder!)} i samlet godtgjørelse`}. En ansatt koster i snitt ${kroner(Math.round((r.lonnPerAnsatt ?? r.leder! / r.lederMotSnitt!) / 1e3) * 1e3)} i lønn, pensjon og arbeidsgiveravgift.`,
          tall: `${nf(r.lederMotSnitt!)} ganger`, under: 'lederens lønn mot det en ansatt koster', sort: r.lederMotSnitt!,
          kilde: ld?.url ? { tittel: `${r.navn}: lederlønn ${ld.aar}`, url: ld.url } : meta.kilder.lederlonn ? { tittel: meta.kilder.lederlonn.tittel, url: meta.kilder.lederlonn.url } : undefined,
        })).sort((a, b) => b.sort - a.sort),
        metode: `${meta.metode.lederMotSnitt} ${lr.regel}`, forbehold: [lr.forbehold,
          'Lønnskostnaden per ansatt tar med arbeidsgiveravgift og pensjon, mens lederens godtgjørelse ikke har med arbeidsgiveravgift. Det gjør forholdstallet lavere. Antall ansatte er personer, ikke årsverk, så mange deltidsansatte gjør det høyere. Sammenlign derfor helst virksomheter i samme bransje.'],
        kilder: Object.values(meta.kilder).filter((k) => /lederlønn|regnskapsregisteret/i.test(k.tittel)).map((k) => ({ tittel: k.tittel, url: k.url })),
        data: [{ tittel: 'Alle lederlønnene med kilde', url: '#lederlonn' }],
      });
    }
  }
  typer.sort((a, b) => REKKEFOLGE.indexOf(a.id) - REKKEFOLGE.indexOf(b.id));
  // Til slutt: hvem går igjen på flere av listene over? Koblet på lenken til pengestrømmen (samme virksomhet, samme node).
  // Ingen ny regel, bare listene lagt oppå hverandre. Bare lister der hver rad er en virksomhet: budsjettlistene gjelder
  // kapitler og poster, prosjektene er prosjekter, og mottakerlisten er et register over mange regler.
  const VIRKSOMHETSLISTER = new Set(['revisjon', 'konsulenter', 'lonnsvekst', 'konkurranse', 'direkte', 'leverandorer', 'lederlonn']);
  {
    const per = new Map<string, { navn: string; treff: { t: Type; plass: number }[] }>();
    for (const t of typer) {
      if (!VIRKSOMHETSLISTER.has(t.id)) continue;
      t.rader.forEach((r, i) => {
        if (!r.lenke || !r.lenke.startsWith('#')) return;
        const p = per.get(r.lenke) ?? { navn: r.navn, treff: [] };
        // Revisjonsradene kan være et signal («Bare 6 av 38 …»), så navnet hentes helst fra en liste der raden er virksomheten
        if (t.id !== 'revisjon' && p.treff.every((x) => x.t.id === 'revisjon')) p.navn = r.navn;
        if (!p.treff.some((x) => x.t === t)) p.treff.push({ t, plass: i + 1 });
        per.set(r.lenke, p);
      });
    }
    const rows = [...per.entries()].filter(([, p]) => p.treff.length >= 2);
    if (rows.length) typer.push({
      id: 'flere', chip: 'På flere lister', tittel: 'Virksomheter som går igjen på flere lister',
      klart: 'Hver liste over viser én type avvik. Her er de som står på minst to av dem. Det betyr ikke at noe er galt, men det er ofte der det er mest å spørre om.',
      regel: 'Virksomheter som står på minst to av listene for revisjon, konsulenter, lønnskostnader, ett tilbud, uten konkurranse, eneste tilbyder og lederlønn. Budsjett-, prosjekt- og mottakerlistene er ikke med, fordi radene der er kapitler, prosjekter eller et eget register.',
      rang: 'Antall lister, deretter beste plassering',
      rader: rows.map(([lenke, p]) => ({
        navn: p.navn, lenke,
        tekst: `Står på ${p.treff.length} lister: ${p.treff.map((x) => `${x.t.chip.toLowerCase()} (nr. ${x.plass})`).join(', ')}.`,
        tall: `${p.treff.length} lister`, under: p.treff.map((x) => x.t.chip).join(' · '),
        sort: p.treff.length * 1000 - Math.min(...p.treff.map((x) => x.plass)),
      })).sort((a, b) => b.sort - a.sort),
      metode: 'Radene i alle de andre listene er koblet på lenken til pengestrømmen, som igjen bygger på organisasjonsnummeret. En virksomhet telles én gang per liste. Hver liste har sin egen regel og kilde, som står under listen for typen.',
      kilder: [],
    });
  }

  // Datagrunnlaget for hver liste: periode, kilde og når det ble hentet (fra data/innsikt/index.json)
  const dag = (d?: string) => (d ? new Date(d).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const FUNN: Record<string, string> = { budsjett: 'overslag-samme-retning', ubrukt: 'brukt-mindre-enn-vedtatt', bevilget: 'brukt-mer-enn-bevilget', lonnsvekst: 'staten-vokser',
    konkurranse: 'ett-tilbud', direkte: 'uten-konkurranse', leverandorer: 'eneste-tilbyder', konsulenter: 'konsulenter-staten', revisjon: 'riksrevisjonen-forbehold',
    helseforetak: 'helseforetak', universiteter: 'universiteter', politi: 'politidistrikter', tingretter: 'tingretter', skoler: 'grunnskole', sykehjem: 'sykehjem', barnehage: 'barnehage' };
  for (const t of typer) {
    const dg = (idx.funn ?? []).find((f: any) => f.id === FUNN[t.id])?.datagrunnlag?.kilder as { kilde: string; periode?: string; fra?: string; til?: string; hentet?: string; publisert?: string }[] | undefined;
    if (dg?.length) t.grunnlag = dg.map((k) => `${k.kilde.charAt(0).toUpperCase()}${k.kilde.slice(1)}${k.periode ? (/^\d/.test(k.periode) ? ` ${k.periode}` : `, ${k.periode}`) : ''}${k.fra ? `, publisert ${dag(k.fra)}–${dag(k.til)}` : ''}${k.hentet ? `, hentet ${dag(k.hentet)}` : ''}`).join('. ') + '.';
  }
  const pr = typer.find((t) => t.id === 'prosjekter');
  if (pr) pr.grunnlag = `Kostnadsrammer fra budsjettproposisjoner, prosjektenes egne rapporter og Stortinget. Hver rad viser datoen for rammene. Datagrunnlaget ble bygget ${dag(G.meta?.generert)}.`;
  if (I) {
    const m: mott.Meta = I.meta, k = m.kilder as Record<string, { hentet?: string }>;
    const tekst = `Årsregnskap fra Regnskapsregisteret og opplysninger fra Enhetsregisteret, hentet ${dag(k.regnskapsregisteret?.hentet ?? m.generert)}. Hver rad viser regnskapsåret tallene gjelder.`;
    for (const t of typer) if (t.id === 'mottakere' || t.id === 'lederlonn') t.grunnlag = tekst;
  }
  const fl = typer.find((t) => t.id === 'flere');
  if (fl) fl.grunnlag = 'Samme som listene den er satt sammen av. Se datagrunnlaget under hver av dem.';

  // Utviklingen år for år, der vi har den
  try {
    const ts = await hentJson('data/innsikt/tidsserier.json');
    for (const se of ts.serier as Serie[]) { const t = typer.find((x) => x.id === se.type); if (t) t.serie = se; }
  } catch { /* uten tidsserier vises listene som før */ }

  typer.sort((a, b) => REKKEFOLGE.indexOf(a.id) - REKKEFOLGE.indexOf(b.id)); // «På flere lister» ble lagt til etter første sortering
  return { typer: typer.filter((t) => t.rader.length), innsikt: idx };
}

// ---------- Hovedfunn ----------

interface Funn { id: string; type: string; tekst: string; kilde?: string; lenke?: string }
/** Seks korte funn, hvert én setning med ett tall. Tallet er uthevet. Hvert funn lenker til listen og til analysen bak. */
function hovedfunn(typer: Type[], idx: any, G: Graph): Funn[] {
  const ins = (id: string) => (idx.funn ?? []).find((f: any) => f.id === id);
  const forste = (t: string) => t.split(/(?<=[a-zæøå0-9)])\.\s/)[0].replace(/\.$/, '');
  const out: Funn[] = [];
  const has = (id: string) => typer.some((t) => t.id === id);
  const o = ins('overslag-samme-retning');
  if (o && has('budsjett')) {
    // Listen tar også med de som lå over i fire av fem år; si det, så tallet i funnet og tallet på listen henger sammen
    const t = forste(o.tittel).replace('regelstyrte ordninger', 'trygde- og stønadsordninger'), alle = Number(/^(\d+)/.exec(t)?.[1]), n = typer.find((x) => x.id === 'budsjett')!.rader.length;
    const lenke = alle && n > alle ? `Se listen (${n}, med ${n - alle} som lå over i fire av fem år)` : undefined;
    out.push({ id: 'overslag', type: 'budsjett', tekst: t, kilde: o.id, lenke });
  }
  const gr = projectGrowth(G).filter(okning);
  if (gr.length && has('prosjekter')) {
    const g = gr.slice().sort((a, b) => (b.last.belop_mrd - b.first.belop_mrd) - (a.last.belop_mrd - a.first.belop_mrd))[0];
    const aar = (d: unknown) => String(d).match(/\d{4}/)?.[0] ?? '';
    out.push({ id: 'kostnadsvekst', type: 'prosjekter', tekst: `Kostnadsrammen for ${g.navn} har økt med ${mrd(g.last.belop_mrd - g.first.belop_mrd)} mrd kr, fra ${mrd(g.first.belop_mrd)} mrd i ${aar(g.first.dato)} til ${mrd(g.last.belop_mrd)} mrd i ${aar(g.last.dato)}` });
  }
  const e = ins('ett-tilbud');
  if (e && has('konkurranse')) {
    const per = String(e.tall?.tekst ?? '').match(/\d{4}–\d{4}/)?.[0];
    // «Over EØS-terskelen» sier lite til en som ikke kjenner regelverket: si «store kontrakter»
    out.push({ id: 'ett-tilbud', type: 'konkurranse', tekst: `${nf(e.tall.verdi, 0)} % av de store offentlige kontraktene fikk bare ett tilbud${per ? ` i ${per}` : ''}`, kilde: e.id });
  }
  const k = ins('konsulenter-staten'), kt = typer.find((t) => t.id === 'konsulenter');
  if (k && kt) {
    // Den største økningen først (tallet), og utviklingen for hele staten som sammenligning
    const topp = kt.rader[0], hele = /konsulentkjøp har (falt|økt) (\d+ %)/.exec(k.tittel);
    out.push({ id: 'konsulenter', type: 'konsulenter', kilde: k.id,
      tekst: `${topp.navn} kjøper konsulenter for ${topp.tall.replace(/^\+/, '')} mer enn i ${topp.under?.match(/\d{4}/)?.[0] ?? ''}, justert for prisstigning${hele ? `, mens staten samlet har ${hele[1] === 'falt' ? 'kuttet' : 'økt'} ${hele[2]}` : ''}` });
  }
  const r = ins('riksrevisjonen-forbehold');
  if (r && has('revisjon')) {
    // Tittelen har dobbel nektelse («godkjente ikke … uten forbehold»). Si det rett fram, og gi skalaen fra ingressen.
    const m = /godkjente ikke (\d+) statlige årsregnskap uten forbehold for (\d{4}), mot (\d+) for (\d{4})/.exec(r.tittel);
    const av = /rundt (\d+)/.exec(r.ingress ?? '')?.[1];
    const tekst = m ? `Riksrevisjonen kunne ikke godkjenne ${m[1]}${av ? ` av rundt ${av}` : ''} statlige årsregnskap for ${m[2]} fullt ut, mot ${m[3]} for ${m[4]}` : forste(r.tittel);
    out.push({ id: 'revisjon', type: 'revisjon', tekst, kilde: r.id });
  }
  // Ett funn fra sammenligningene med like: det er der kommunepolitikere kjenner seg igjen
  const sk = ins('grunnskole');
  if (sk && has('skoler')) out.push({ id: 'skoler', type: 'skoler', kilde: sk.id, lenke: ((n, dyr) => n > dyr ? `Se listen (${n}, med ${n - dyr} som bruker mindre og får mer)` : undefined)(typer.find((x) => x.id === 'skoler')!.rader.length, typer.find((x) => x.id === 'skoler')!.rader.filter((r) => r.under?.startsWith('bruker mer')).length), tekst: ((m) => m ? `${m[1]} kommuner bruker minst ${m[2]} % mer på skolen enn like kommuner, mens elevene får lavere karakterer enn bakgrunnen tilsier` : forste(sk.tittel))(/I (\d+) kommuner som bruker minst (\d+) %/.exec(sk.tittel)) });
  return out.sort((a, b) => REKKEFOLGE.indexOf(a.type) - REKKEFOLGE.indexOf(b.type));
}
/** Uthev det første tallet i setningen (med enhet), så øyet finner det. */
const uthev = (t: string) => esc(t).replace(/(\d(?:[\d  ]*\d)?(?:,\d+)?(?:\s?(?:%|mrd kr|mill kr|mrd|mill))?)/, '<b>$1</b>');

// ---------- Visning ----------

const PER_TYPE = 3, FORSTE = 25;
const kildeLenke = (k?: Kilde) => (k ? `<a href="${esc(k.url)}" rel="noopener">Kilde</a>` : '');

function radHtml(r: Rad, i: number) {
  const navn = r.lenke ? `<a class="avt" href="${esc(r.lenke)}">${esc(r.navn)}</a>` : `<span class="avt">${esc(r.navn)}</span>`;
  return `<li class="av"><span class="avn" aria-hidden="true">${i + 1}</span>
    <div class="avb">${navn}<p>${esc(r.tekst)} ${kildeLenke(r.kilde)}${r.samlet ? ` · <a href="${esc(r.samlet)}">Alle avvik samlet</a>` : ''}</p></div>
    <div class="avv"><b>${esc(r.tall)}</b>${r.under ? `<small>${esc(r.under)}</small>` : ''}</div></li>`;
}
const DOK = 'https://github.com/mjansrud/tax-tracker/blob/main/docs/presse-csv.md';
/** Tallet bak hver rad som et rent tall i CSV-en, med enhet. Rangeringen har noen steder en liten tilleggsverdi for å skille like rader, den tas bort her. */
const VERDI: Record<string, [string, (x: number) => number]> = {
  budsjett: ['kr', Math.round], ubrukt: ['kr', Math.round], bevilget: ['kr', Math.round], lonnsvekst: ['kr', Math.round], konsulenter: ['kr', Math.round],
  mottakere: ['kr (0 = ikke oppgitt)', Math.round], prosjekter: ['andel (0,25 = 25 %)', (x) => Math.round(x * 1e4) / 1e4], konkurranse: ['prosent', (x) => Math.round(x * 10) / 10],
  direkte: ['antall', Math.round], leverandorer: ['antall', Math.floor], lederlonn: ['ganger', (x) => Math.round(x * 100) / 100],
  helseforetak: ['andel over (+) eller under (−) midten (0,55 = 55 %)', (x) => x], universiteter: ['andel over (+) eller under (−) forventet (0,37 = 37 %)', (x) => x],
  politi: ['andel over (+) eller under (−) midten (0,27 = 27 %)', (x) => x], tingretter: ['andel over (+) eller under (−) midten (0,93 = 93 %)', (x) => x],
  skoler: ['andel over (+) eller under (−) midten av like kommuner (0,20 = 20 %)', (x) => x], sykehjem: ['andel over (+) eller under (−) midten av like kommuner (0,36 = 36 %)', (x) => x],
  barnehage: ['andel over (+) eller under (−) midten av like kommuner (0,32 = 32 %)', (x) => x],
};
/** Oversikten er delt i fire grupper, så en leser uten forkunnskap ser hva slags avvik det er før de ser listene. */
const GRUPPER = [
  { id: 'budsjett', navn: 'Budsjett og regnskap', intro: 'Der staten brukte mer eller mindre enn Stortinget vedtok, der store prosjekter ble dyrere, og der regnskapet ikke var i orden.',
    typer: ['revisjon', 'budsjett', 'bevilget', 'ubrukt', 'prosjekter'] },
  { id: 'innkjop', navn: 'Innkjøp og drift i staten', intro: 'Hvordan statlige virksomheter kjøper inn og bemanner seg: konsulenter, lønn og kontrakter med lite konkurranse.',
    typer: ['konsulenter', 'lonnsvekst', 'konkurranse', 'direkte', 'leverandorer', 'flere'] },
  { id: 'like', navn: 'Sammenlignet med like', intro: 'Sykehus, universiteter, politidistrikter, tingretter og kommuner har samme oppgaver som andre av samme slag. Her er de som skiller seg tydelig ut fra de andre.',
    typer: ['helseforetak', 'universiteter', 'politi', 'tingretter', 'skoler', 'sykehjem', 'barnehage'] },
  { id: 'mottakere', navn: 'Mottakere av offentlige penger', intro: 'Selskaper og organisasjoner som får mye offentlige penger, og som skiller seg ut fra andre i samme bransje.',
    typer: ['mottakere', 'lederlonn'] },
];
/** Én setning per liste i oversikten, i klart språk: hva du ser, uten fagord. */
const KORT: Record<string, string> = {
  revisjon: 'Statlige virksomheter der Riksrevisjonen ikke kunne godkjenne regnskapet fullt ut, eller fant alvorlige feil.',
  budsjett: 'Trygder og stønader som kostet mer enn Stortinget vedtok, nesten hvert år.',
  bevilget: 'Budsjettposter der staten brukte mer enn Stortinget ga lov til.',
  ubrukt: 'Penger Stortinget bevilget som ikke ble brukt, år etter år.',
  prosjekter: 'Store bygg- og samferdselsprosjekter der den øvre grensen for hva de kan koste, er hevet.',
  konsulenter: 'Statlige virksomheter som kjøper mye mer konsulenthjelp enn i 2021, også når prisstigningen er trukket fra.',
  lonnsvekst: 'Statlige virksomheter der lønnsutgiftene har vokst mye mer enn lønningene ellers i landet.',
  konkurranse: 'Offentlige innkjøpere der mange store kontrakter fikk bare ett tilbud, så det fantes ingen annen pris å sammenligne med.',
  direkte: 'Offentlige innkjøpere som ofte velger leverandør direkte, uten konkurranse.',
  leverandorer: 'Leverandører som gang på gang vinner kontrakter der ingen andre ga tilbud.',
  flere: 'Virksomhetene som står på minst to av listene over.',
  helseforetak: 'Sykehus som er mye dyrere per behandling, har lengre ventetid eller lar flere pasienter vente for lenge enn de andre.',
  universiteter: 'Vi regner ut hva hver institusjon burde koste ut fra studiepoengene og forskningen den leverer, og viser de som ligger langt over eller under.',
  politi: 'Politidistrikter som er mye dyrere per anmeldelse, oppklarer færre saker eller bruker lengre tid enn de andre.',
  tingretter: 'Tingretter der en type sak tar mye lengre eller kortere tid enn i de andre, to år på rad.',
  skoler: 'Kommuner som bruker mye mer på skolen enn like kommuner, mens elevene får dårligere karakterer enn bakgrunnen deres tilsier.',
  sykehjem: 'Kommuner der en sykehjemsplass koster mye mer enn i like kommuner, uten at beboerne får mer tid med lege og fysioterapeut.',
  barnehage: 'Kommuner der en plass i kommunal barnehage koster mye mer enn i like kommuner, uten at barna har flere voksne rundt seg.',
  mottakere: 'Selskaper og organisasjoner som lever mye av offentlige penger og skiller seg ut fra andre i samme bransje.',
  lederlonn: 'Toppledere i virksomheter som får offentlige penger, og som tjener mange ganger det en ansatt koster.',
};
const typeLenke = (t: Type) => `#/effektivitet/${t.id}`;

function metodeHtml(t: Type) {
  const ul = (xs?: string[]) => (xs?.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const ks = t.kilder.slice(0, 6);
  return `<details class="calc avmet" id="metode-${t.id}"><summary>${esc(t.tittel)}</summary>
    <p>${esc(t.klart)}</p><p><b>Regel:</b> ${esc(t.regel)}</p><p><b>Rangert etter:</b> ${esc(t.rang)}.</p>${t.grunnlag ? `<p><b>Datagrunnlag:</b> ${esc(t.grunnlag)}</p>` : ''}
    ${t.metode ? `<p><b>Slik er det beregnet:</b> ${esc(t.metode)}</p>` : ''}
    ${t.forbehold?.length ? `<p><b>Forbehold</b></p>${ul(t.forbehold)}` : ''}
    ${t.forklaringer?.length ? `<p><b>Kan ha en god grunn</b></p>${ul(t.forklaringer)}` : ''}
    ${ks.length ? `<p><b>Kilder</b></p><ul>${ks.map((k) => `<li><a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a></li>`).join('')}${t.kilder.length > ks.length ? `<li>… og ${t.kilder.length - ks.length} til fra samme kilde</li>` : ''}</ul>` : ''}
    ${t.data?.length ? `<p>${t.data.map((d) => `<a href="${esc(d.url)}"${/^#/.test(d.url) ? '' : ' rel="noopener"'}>${esc(d.tittel)}</a>`).join(' · ')}</p>` : ''}
  </details>`;
}

/** Valgt type fra adressen: /effektivitet/<type>. */
const valgt = () => { const m = /^\/effektivitet\/([a-z-]+(?:\/[a-z0-9-]+)?)$/.exec(rute()); return m ? m[1] : 'alle'; };

/** Alle avvik for én virksomhet, kapittel eller mottaker, samlet på lenken til pengestrømmen. */
interface Etat { slug: string; lenke: string; navn: string; treff: { t: Type; r: Rad; plass: number }[] }
const slugAv = (t: string) => t.toLowerCase().replace(/æ/g, 'ae').replace(/[øö]/g, 'o').replace(/å/g, 'a').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/\s*\((kap|post)\.?[^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function lagEtater(typer: Type[]) {
  const per = new Map<string, Etat>(), slug = new Map<string, Etat>();
  for (const t of typer) {
    if (t.id === 'flere') continue; // «På flere lister» er de andre listene lagt sammen
    // Politidistriktene og tingrettene lenker til kapitlet (Politiet, Domstolene), ikke til en egen node, så de samles ikke
    if (t.id === 'politi' || t.id === 'tingretter') continue;
    t.rader.forEach((r, i) => {
      const k = r.lenke.replace(/^#/, '');
      if (!k) return;
      let e = per.get(k);
      if (!e) { e = { slug: '', lenke: r.lenke, navn: r.navn, treff: [] }; per.set(k, e); }
      // Revisjonsradene kan være et signal («Bare 6 av 38 …»), så navnet hentes helst fra en liste der raden er virksomheten
      if (t.id !== 'revisjon' && e.treff.every((x) => x.t.id === 'revisjon')) e.navn = r.navn;
      e.treff.push({ t, r, plass: i + 1 });
    });
  }
  for (const [k, e] of per) {
    const base = slugAv(e.navn.replace(/\s*\(.*\)$/, '')) || k;
    let s = base, n = 2;
    while (slug.has(s)) s = `${base}-${n++}`;
    e.slug = s; slug.set(s, e);
  }
  return { per, slug };
}
const etatLenke = (e: Etat) => `#/effektivitet/etat/${e.slug}`;

function etatHtml(e: Etat): string {
  const treff = e.treff.slice().sort((a, b) => a.plass / a.t.rader.length - b.plass / b.t.rader.length);
  return `<div class="avgr"><h3>${esc(e.navn)}</h3>
    <p class="avk">Står på ${treff.length === 1 ? 'én liste' : `${treff.length} lister`} over avvik. Et avvik er et spørsmål verdt å stille, ikke en konklusjon. Hver liste har sin egen regel, som står ved listen.</p>
    <p class="avr"><a href="${esc(e.lenke)}">Se ${esc(e.navn)} i pengestrømmen ›</a></p>
    <ol class="avl avetat">${treff.map(({ t, r, plass }) => `<li class="av"><span class="avn" aria-hidden="true"></span>
      <div class="avb"><a class="avt" href="${typeLenke(t)}">${esc(t.chip)}, nr. ${plass} av ${t.rader.length}</a><p>${esc(r.tekst)} ${kildeLenke(r.kilde)}</p></div>
      <div class="avv"><b>${esc(r.tall)}</b>${r.under ? `<small>${esc(r.under)}</small>` : ''}</div></li>`).join('')}</ol></div>`;
}

export async function setupAvvik(c: AvvikCtx) {
  const liste = document.getElementById('avliste')!, chips = document.getElementById('avchips')!, hf = document.getElementById('hovedfunn')!;
  let typer: Type[], idx: any;
  try { ({ typer, innsikt: idx } = await lagTyper(c)); }
  catch (e) { liste.innerHTML = `<p class="sub">Fikk ikke lastet avvikene: ${esc((e as Error).message)}</p>`; hf.innerHTML = ''; return; }

  const funn = hovedfunn(typer, idx, c.G);
  hf.innerHTML = funn.map((f) => {
    const t = typer.find((x) => x.id === f.type)!;
    return `<li class="hf" id="s-${esc(f.id)}"><p class="stag">${esc(t.chip)}</p><p class="hft">${uthev(f.tekst)}.</p>
      <p class="hfl2"><a href="${typeLenke(t)}">${esc(f.lenke ?? `Se listen (${t.rader.length})`)}</a>${f.kilde ? ` · <a href="#innsikt/${esc(f.kilde)}">Slik er det beregnet</a>` : ` · <a href="#metode-${t.id}">Slik er det beregnet</a>`} · <button type="button" class="lnk" data-sitat="${esc(f.kilde ? 'innsikt/' + f.kilde : 's-' + f.id)}">Kopier sitat</button></p></li>`;
  }).join('');

  // «Kopier sitat»: funnet som én setning med lenke til utregningen, klar til å lime inn i en sak
  hf.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-sitat]');
    if (!b) return;
    const tekst = b.closest('.hf')?.querySelector('.hft')?.textContent?.trim() ?? '';
    const sitat = `${tekst} (Kilde: Skatteflyt, utregning og data: ${lenke(b.dataset.sitat!)})`;
    navigator.clipboard?.writeText(sitat).then(() => { b.textContent = 'Kopiert'; setTimeout(() => { b.textContent = 'Kopier sitat'; }, 2000); },
      () => { b.textContent = 'Kunne ikke kopiere'; });
  });
  // Journalister spør først «hvor ferske er tallene?»: si det rett under funnene
  const dato = c.G.meta?.generert ? new Date(c.G.meta.generert).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  hf.insertAdjacentHTML('afterend', `<p class="small sub hfdato">${dato ? `Datagrunnlaget ble sist oppdatert ${esc(dato)}. ` : ''}Hvert tall lenker til den offentlige kilden det kommer fra.</p>`);

  document.getElementById('avmetode')!.innerHTML = typer.map(metodeHtml).join('');
  const etater = lagEtater(typer);
  for (const t of typer) for (const r of t.rader) {
    const e = etater.per.get(r.lenke.replace(/^#/, ''));
    if (e && (e.treff.length > 1 || t.id === 'flere')) r.samlet = etatLenke(e);
  }
  setupKontekst(typer, etater.per);

  let forrige = valgt(), forrigeType = forrige.split('/')[0];
  const tegn = () => {
    const [v, uv] = forrige.split('/'), t = typer.find((x) => x.id === v), u = t?.under?.find((x) => x.id === uv);
    const kommuneChip = `<a href="#/effektivitet/kommune" ${v === 'kommune' ? 'aria-current="true"' : ''}>Din kommune</a>`;
    if (v === 'kommune') {
      chips.innerHTML = `<a href="#/effektivitet">Alle</a>` + typer.map((x) => `<a href="${typeLenke(x)}">${esc(x.chip)} <span>${x.rader.length}</span></a>`).join('') + kommuneChip;
      const k = chips.querySelector<HTMLElement>('[aria-current]');
      if (k && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = k.offsetLeft - chips.offsetLeft - 40;
      aktive = [];
      liste.innerHTML = '<p class="sub">Laster kommunetallene …</p>';
      const denne = forrige;
      lastKommuner(fil).then((D) => {
        if (forrige !== denne) return;
        const { html, tittel } = kommuneHtml(D, uv, kvalitet);
        liste.innerHTML = html; document.title = `${tittel} – Skatteflyt`;
      }, (e) => { liste.innerHTML = `<p class="sub">Fikk ikke lastet kommunetallene: ${esc((e as Error).message)}</p>`; });
      return;
    }
    if (v === 'etat') {
      chips.innerHTML = `<a href="#/effektivitet">Alle</a>` + typer.map((x) => `<a href="${typeLenke(x)}">${esc(x.chip)} <span>${x.rader.length}</span></a>`).join('') + kommuneChip;
      const e = etater.slug.get(uv ?? '');
      liste.innerHTML = e ? etatHtml(e) : '<div class="avgr"><p class="sub">Fant ingen avvik med det navnet. <a href="#/effektivitet">Se alle avvik</a>.</p></div>';
      aktive = [];
      document.title = `${e ? `Avvik: ${e.navn}` : 'Avvik'} – Skatteflyt`;
      return;
    }
    chips.innerHTML = `<a href="#/effektivitet" ${(!t) ? 'aria-current="true"' : ''}>Alle</a>` + typer.map((x) => `<a href="${typeLenke(x)}" ${(x === t) ? 'aria-current="true"' : ''}>${esc(x.chip)} <span>${x.rader.length}</span></a>`).join('') + kommuneChip;
    // På mobil er typene én rad som rulles sidelengs: vis den valgte uten å rulle siden
    const valgt = chips.querySelector<HTMLElement>('[aria-current]');
    if (valgt && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = valgt.offsetLeft - chips.offsetLeft - 40;
    if (!t) {
      // Oversikten er kort: fire grupper, ett kort per type med én setning i klart språk og de tre største.
      // Hele teksten per rad står i listen for typen, ett klikk unna.
      // Hver rad viser hva tallet betyr («flere fristbrudd enn de andre»), så tallet kan leses uten å åpne listen.
      const kort = (r: Rad) => `<li><span class="avkn2">${r.lenke ? `<a href="${esc(r.lenke)}">${esc(r.navn)}</a>` : `<span>${esc(r.navn)}</span>`}${r.under ? `<small>${esc(r.under)}</small>` : ''}</span><b>${esc(r.tall)}</b></li>`;
      const kortHtml = (x: Type) => `<div class="avgr"><h3><a href="${typeLenke(x)}">${esc(x.tittel)}</a></h3><p class="avk">${esc(KORT[x.id] ?? x.klart.split(/(?<=\.)\s/)[0])}</p>
        <ol class="avkort">${x.rader.slice(0, PER_TYPE).map(kort).join('')}</ol>
        <a class="avmer" href="${typeLenke(x)}">Se ${x.rader.length > PER_TYPE ? `alle ${x.rader.length}` : 'listen'} med forklaring ›</a></div>`;
      const kommuneKort = `<div class="avgr"><h3><a href="#/effektivitet/kommune">Din kommune mot like kommuner</a></h3><p class="avk">Velg kommunen din og se hva den bruker på skole, barnehage, eldreomsorg og ti andre tjenester, sammenlignet med kommuner av samme størrelse og økonomi.</p>
        <a class="avmer" href="#/effektivitet/kommune">Velg kommune ›</a></div>`;
      liste.innerHTML = GRUPPER.map((g) => {
        const xs = typer.filter((x) => g.typer.includes(x.id));
        if (!xs.length) return '';
        return `<section class="avseksjon" aria-labelledby="avg-${g.id}"><h3 class="avgh" id="avg-${g.id}">${esc(g.navn)}</h3><p class="avgi">${esc(g.intro)}</p>
          <div class="avgrid">${xs.map(kortHtml).join('')}${g.id === 'like' ? kommuneKort : ''}</div></section>`;
      }).join('') + `<p class="small avdl"><button class="lnk" id="avcsv">Last ned alle listene (CSV)</button> med type, plass, navn, tall, regel, datagrunnlag og kilde for hver rad. <a href="${DOK}">Hva kolonnene betyr</a></p>`;
      aktive = [];
      return;
    }
    const rader = u ? t.rader.filter((r) => r.grupper?.includes(u.id)) : t.rader;
    const sub = t.under?.length ? `<div class="chips avsub" role="group" aria-label="Velg regel"><a href="${typeLenke(t)}" ${(!u) ? 'aria-current="true"' : ''}>Alle ${t.rader.length}</a>${t.under.map((x) => `<a href="${typeLenke(t)}/${x.id}" ${(x === u) ? 'aria-current="true"' : ''}>${esc(x.chip)} <span>${t.rader.filter((r) => r.grupper?.includes(x.id)).length}</span></a>`).join('')}</div>` : '';
    // Lange lister får søk på navn, og vises 50 om gangen så mobilen ikke får en vegg på flere hundre rader
    const sok = rader.length > FORSTE ? `<label class="avsok"><span class="vh">Søk i listen</span><input id="avsok" type="search" placeholder="Søk etter navn i listen (${rader.length})" autocomplete="off"></label>` : '';
    liste.innerHTML = `<div class="avgr"><h3>${esc(t.tittel)}</h3><p class="avk">${esc(t.klart)}</p>${sub}<p class="avr"><b>Regel:</b> ${esc(u ? u.regel : t.regel)} Rangert etter ${esc(t.rang.charAt(0).toLowerCase() + t.rang.slice(1))}. <a href="#metode-${t.id}">Slik er det beregnet</a></p>${t.grunnlag ? `<p class="avr"><b>Datagrunnlag:</b> ${esc(t.grunnlag)}</p>` : ''}
      ${t.serie ? serieHtml(t.serie) : ''}${sok}<div id="avrader"></div><p class="small avdl"><button class="lnk" id="avcsv">Last ned listen (CSV)</button> med navn, tall, regel, datagrunnlag og kilde for hver rad. <a href="${DOK}">Hva kolonnene betyr</a></p></div>`;
    aktive = rader; antall = FORSTE; tegnRader('');
    document.title = `${u ? `${t.tittel}: ${u.chip.toLowerCase()}` : t.tittel} – Skatteflyt`;
  };
  let aktive: Rad[] = [], antall = FORSTE;
  const tegnRader = (q: string) => {
    const n = q.trim().toLowerCase();
    // Plassen i listen beholdes når du søker, så nr. 12 fortsatt heter nr. 12
    const treff = aktive.map((r, i) => [r, i] as const).filter(([r]) => !n || r.navn.toLowerCase().includes(n));
    const vis = n ? treff : treff.slice(0, antall);
    document.getElementById('avrader')!.innerHTML = `<ol class="avl">${vis.map(([r, i]) => radHtml(r, i)).join('')}</ol>
      ${n && !treff.length ? '<p class="sub">Ingen i listen har det navnet.</p>' : ''}
      ${!n && treff.length > vis.length ? `<button class="more" id="avalle">Vis ${Math.min(50, treff.length - vis.length)} til (${vis.length} av ${treff.length})</button>` : ''}`;
  };
  liste.addEventListener('click', (e) => { if ((e.target as Element).id === 'avalle') { antall += 50; tegnRader(''); } });
  // Listen som CSV: det journalister trenger for å sjekke og bruke radene videre
  liste.addEventListener('click', (e) => {
    if ((e.target as Element).id !== 'avcsv') return;
    const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    // I «Alle» lastes alle typene ned, med typen i første kolonne
    const sett = aktive.length ? [{ t: null as Type | null, rader: aktive }] : typer.filter((t) => t.id !== 'flere').map((t) => ({ t, rader: t.rader }));
    // Kolonnene er beskrevet i docs/presse-csv.md (lenket ved knappen). Rekkefølgen endres ikke, nye kolonner legges bakerst.
    const valgtType = typer.find((x) => x.id === forrige.split('/')[0]);
    const rows = [['type', 'type_id', 'plass', 'navn', 'tall', 'tall_forklaring', 'verdi', 'enhet', 'beskrivelse', 'regel', 'datagrunnlag', 'kilde', 'lenke'],
      ...sett.flatMap(({ t, rader }) => { const tt = t ?? valgtType, v = VERDI[tt?.id ?? '']; return rader.map((r, i) => [tt?.chip ?? '', tt?.id ?? '', String(i + 1), r.navn, r.tall, r.under ?? '',
        v ? String(v[1](r.verdi ?? r.sort)).replace('.', ',') : '', v?.[0] ?? '', r.tekst, tt?.regel ?? '', tt?.grunnlag ?? '', r.kilde?.url ?? '', r.lenke ? lenke(r.lenke.slice(1)) : '']); })];
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `avvik-${forrige.replace('/', '-')}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  liste.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.id === 'avsok') tegnRader(i.value); });
  // Kommunevelgeren: gå til kommunen når navnet stemmer med en i listen
  liste.addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement; if (i.id !== 'avkomm') return;
    lastKommuner(fil).then((D) => { const k = kommuneFraNavn(D, i.value); if (k) nav(kommuneLenke(k).slice(1)); });
  });
  liste.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('#avkcsv'); if (!b) return;
    lastKommuner(fil).then((D) => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([kommuneCsv(D, b.dataset.nr!)], { type: 'text/csv;charset=utf-8' }));
      a.download = `kommune-${D.kommuner[b.dataset.nr!].slug}-kostra-${D.aar}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  });
  // Når du velger en type (fra et hovedfunn eller en annen side), rulles listen fram hvis den ikke synes
  const tilListen = () => { const a = document.getElementById('avvik')!; if (a.getBoundingClientRect().top > innerHeight * 0.6 || a.getBoundingClientRect().bottom < 80) a.scrollIntoView({ block: 'start' }); };
  addEventListener('hashchange', () => {
    if (rute().startsWith('metode-')) { apneMetode(); return; } // metodelenken beholder typen som er valgt
    const v = valgt(); if (v === forrige) return;
    forrige = v; tegn();
    // Bytte av underfilter skal ikke flytte siden; bytte av type ruller listen fram
    if (v !== 'alle' && v.split('/')[0] !== forrigeType) requestAnimationFrame(tilListen);
    forrigeType = v.split('/')[0];
  });
  tegn(); apneMetode();
  if (forrige !== 'alle') requestAnimationFrame(tilListen);
  // En delt lenke til et hovedfunn (#s-…): funnene tegnes etter at siden er vist, så rull og sett tittelen nå
  const delt = rute().startsWith('s-') ? document.getElementById(rute()) : null;
  if (delt) { document.title = `${delt.querySelector('.hft')?.textContent ?? ''} – Skatteflyt`; delt.scrollIntoView({ block: 'start' }); }
}

/** «Dette avviket gjelder her»: når noden, prosjektet eller mottakeren i pengestrømmen står på avvikslisten, vises det
 * over strømmen, med lenke tilbake til listen. Gjelder både den som kommer fra listen og den som klikker seg ned i treet. */
function setupKontekst(typer: Type[], etater: Map<string, Etat>) {
  const per = new Map<string, { t: Type; r: Rad; plass: number }[]>();
  for (const t of typer) t.rader.forEach((r, i) => {
    const k = r.lenke.replace(/^#/, '');
    if (k) (per.get(k) ?? per.set(k, []).get(k)!).push({ t, r, plass: i + 1 });
  });
  let fra = '';
  document.getElementById('avliste')!.addEventListener('click', (e) => { if ((e.target as Element).closest('.avt')) fra = valgt().split('/')[0]; });
  const vis = () => {
    const wrap = document.querySelector('#flyt .stagewrap');
    if (!wrap) return;
    let el = document.getElementById('avkontekst');
    if (!el) {
      el = document.createElement('section'); el.id = 'avkontekst'; el.className = 'avkont'; el.setAttribute('aria-label', 'Står på avvikslisten');
      wrap.querySelector('.crumbrow')?.after(el) ?? wrap.prepend(el);
    }
    // Listen du kom fra først, ellers der raden står høyest
    const hit = (per.get(rute()) ?? []).slice().sort((a, b) => Number(b.t.id === fra) - Number(a.t.id === fra) || a.plass / a.t.rader.length - b.plass / b.t.rader.length);
    el.hidden = !hit.length;
    if (!hit.length) return;
    const [{ t, r, plass }, ...resten] = hit;
    // Politidistriktene og tingrettene har ikke egne noder, så alle radene lenker til kapitlet (Politiet, Domstolene).
    // Da vises alle radene fra den listen, kort, i stedet for bare den første.
    const samme = hit.filter((x) => x.t === t);
    // «På flere lister» er bare de andre listene lagt sammen, så den nevnes ikke en gang til
    const andre = t.id === 'flere' ? [] : resten.filter((x) => x.t.id !== 'flere' && x.t !== t);
    el.innerHTML = `<p class="avkh">Står på avvikslisten</p>
      ${samme.length > 1 ? `<p><b>${esc(t.tittel)} (${samme.length}):</b></p>
      <ul class="avkl">${samme.map((x) => `<li>${esc(x.r.navn)}: <span class="avkt">${esc(x.r.tall)}${x.r.under ? ` ${esc(x.r.under)}` : ''}</span></li>`).join('')}</ul>`
      : `<p><b>${esc(t.chip)}, nr. ${plass} av ${t.rader.length}:</b> ${r.tekst.startsWith(r.navn) ? '' : `${esc(r.navn)}. `}${esc(r.tekst)} <span class="avkt">${esc(r.tall)}${r.under ? ` ${esc(r.under)}` : ''}</span></p>`}
      ${andre.length ? `<p>Også på listen: ${[...new Set(andre.map((x) => x.t))].map((ty) => { const p = andre.filter((x) => x.t === ty).map((x) => x.plass).sort((a, b) => a - b); return `<a href="${typeLenke(ty)}">${esc(ty.chip.toLowerCase())}</a> (nr. ${p.length > 1 ? `${p.slice(0, -1).join(', ')} og ${p.at(-1)}` : p[0]})`; }).join(', ')}.</p>` : ''}
      <p class="avkn"><a href="${typeLenke(t)}">Tilbake til listen</a>${etater.get(rute()) ? ` · <a href="${etatLenke(etater.get(rute())!)}">Alle avvik samlet</a>` : ''} · ${kildeLenke(r.kilde)} · Et avvik er et spørsmål verdt å stille, ikke en konklusjon.</p>`;
    // En kommune på skole- eller sykehjemslisten: lenke også til alle tjenesteområdene for kommunen mot like kommuner
    const km = /^n-kommune-(\d{4})$/.exec(rute());
    if (km) lastKommuner(fil).then((D) => {
      const k = D.kommuner[km[1]], p = el!.querySelector('.avkn');
      if (k && p && rute() === km[0]) p.insertAdjacentHTML('afterbegin', `<a href="${kommuneLenke(k)}">${esc(k.navn)} mot like kommuner</a> · `);
    }, () => { /* lenken er et tillegg */ });
  };
  addEventListener('hashchange', vis);
  addEventListener('popstate', vis);
  vis();
}

/** #metode-<type> og #innsikt/<id> ligger inni «Slik er det beregnet», som må åpnes for at målet skal synes. */
function apneMetode() {
  const h = rute();
  const el = h.startsWith('metode-') ? document.getElementById(h) : null;
  if (!el) return;
  (document.getElementById('slik') as HTMLDetailsElement).open = true;
  (el as HTMLDetailsElement).open = true;
  requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}

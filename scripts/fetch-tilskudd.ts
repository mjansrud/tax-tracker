// Henter statlige tilskuddsordninger til frivillige og ideelle organisasjoner fra tilskudd.no
// (Lotteri- og stiftelsestilsynet). For hver ordning leser vi hvilket kapittel og hvilken post i
// statsbudsjettet den finansieres fra, og laster ned tildelingene per organisasjon (med org.nr.).
// Lagres i data/seed/tilskudd-YYYY.json.
//
// Kilde: https://tilskudd.lottstift.no/tildelinger (nedlasting «Last ned utvalget» gir en Excel-fil)
// Ordningssidene (/ordning/DT-NNNN/ÅR/...) har finansieringen (kap./post) i sidens data.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { ROOT } from './lib.ts';

const BASE = 'https://tilskudd.lottstift.no';
const aar = Number(process.argv[2] ?? new Date().getFullYear() - 1);
const MAKS_ID = 1200; // ordnings-id-ene er fortløpende; vi prøver alle opp til denne
const TOPP = 60; // mottakere per post som lagres med navn

type Ordning = { id: number; dt: string; tittel: string; eier: string; forvalter: string; poster: string[]; spillemidler: boolean; tildelt: number; url: string };

const feilet: string[] = [], tomme: string[] = [];
const dtId = (id: number) => `DT-${String(id).padStart(4, '0')}`;

async function ordning(id: number): Promise<Ordning | null> {
  for (let forsok = 0; forsok < 5; forsok++) {
    try {
      // /ordning/DT-NNNN videresender til siste år med riktig tittel-slug; siden for et år krever slugen
      const r0 = await fetch(`${BASE}/ordning/${dtId(id)}`, { redirect: 'manual' });
      if (r0.status === 404) return null;
      if (r0.status >= 500 || r0.status === 429) throw new Error(`HTTP ${r0.status}`);
      const loc = r0.headers.get('location') ?? (r0.status === 200 ? (await r0.text()).trim() : '');
      const sl = loc.match(/\/ordning\/DT-\d+\/\d+\/([^/?#\s]+)/)?.[1];
      if (!sl) return null;
      const url = `${BASE}/ordning/${dtId(id)}/${aar}/${sl}`;
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
      const gs = m ? JSON.parse(m[1]).props?.pageProps?.grant?.grantScheme : undefined;
      if (!gs) { if (forsok < 1) throw new Error('siden manglet data'); tomme.push(dtId(id)); return null; } // Next.js svarer av og til med en tom side før siden er generert
      const y = gs?.year;
      const v = y?.publishedVersion;
      if (!v || y.year !== aar) return null;
      const poster: string[] = [];
      for (const k of v.financing?.chapters ?? []) for (const p of k.posts ?? []) poster.push(`${k.id}.${String(p.id).padStart(2, '0')}`);
      return { id, dt: dtId(id), tittel: v.title, eier: v.owner?.name ?? '', forvalter: v.administrator?.name ?? '', poster,
        spillemidler: (v.financing?.gamingFunds ?? []).length > 0, tildelt: y.allocationSummary?.totalGrantedAmount ?? 0, url: `${BASE}/ordning/${dtId(id)}/${aar}` };
    } catch (e) {
      if (forsok === 4 && !/manglet data/.test((e as Error).message)) { feilet.push(`${dtId(id)}: ${(e as Error).message}`); return null; }
      await new Promise((r) => setTimeout(r, 2000 * (forsok + 1)));
    }
  }
  return null;
}

// Minimal xlsx-leser: finner sharedStrings og første ark i zip-filen og leser cellene.
function lesXlsx(buf: Buffer): (string | number)[][] {
  const filer = new Map<string, Buffer>();
  let eocd = buf.length - 22; while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  let p = buf.readUInt32LE(eocd + 16); const n = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < n; i++) {
    const metode = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const navn = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = buf.subarray(start, start + csize);
    filer.set(navn, metode === 8 ? inflateRawSync(data) : data);
    p += 46 + nl + el + cl;
  }
  const dec = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const ss = [...(filer.get('xl/sharedStrings.xml')?.toString('utf8') ?? '').matchAll(/<si>(.*?)<\/si>/gs)].map((m) => dec([...m[1].matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((t) => t[1]).join('')));
  const ark = filer.get('xl/worksheets/sheet1.xml')!.toString('utf8');
  const rader: (string | number)[][] = [];
  for (const r of ark.matchAll(/<row[^>]*>(.*?)<\/row>/gs)) {
    const rad: (string | number)[] = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(.*?)<\/c>/gs)) {
      const col = c[1].charCodeAt(0) - 65, t = c[2].match(/t="(\w+)"/)?.[1], v = c[3].match(/<v>(.*?)<\/v>/s)?.[1] ?? c[3].match(/<t[^>]*>(.*?)<\/t>/s)?.[1] ?? '';
      rad[col] = t === 's' ? ss[Number(v)] : t === 'n' || !t ? Number(v) : dec(v);
    }
    rader.push(rad);
  }
  return rader;
}

console.log(`Henter ordninger på tilskudd.no for ${aar} (id 1–${MAKS_ID}) ...`);
const ordninger: Ordning[] = [];
const ider = Array.from({ length: MAKS_ID }, (_, i) => i + 1);
for (let i = 0; i < ider.length; i += 4) {
  const res = await Promise.all(ider.slice(i, i + 4).map(ordning));
  for (const o of res) if (o) ordninger.push(o);
}
console.log(`  ${ordninger.length} ordninger med data for ${aar}`);
if (tomme.length) console.log(`  ${tomme.length} ordninger ga tom side: ${tomme.join(", ")}`);
if (feilet.length) { console.error(`  ${feilet.length} ordninger kunne ikke hentes:\n   ${feilet.join('\n   ')}`); if (feilet.length > 5) process.exit(1); }

console.log('Laster ned alle tildelinger ...');
const r = await fetch(`${BASE}/api/download/tildelinger?budsjettar=${aar}`);
if (!r.ok) throw new Error(`Nedlasting feilet: HTTP ${r.status}`);
const rader = lesXlsx(Buffer.from(await r.arrayBuffer()));
const hode = rader.shift()!.map(String);
const I = (k: string) => { const i = hode.indexOf(k); if (i < 0) throw new Error(`Mangler kolonne ${k}: ${hode.join(', ')}`); return i; };
const [iT, iO, iN, iK, iKat, iB] = ['Tilskuddsordning', 'Organisasjonsnummer', 'Organisasjonsnavn', 'Kommune', 'Kategori', 'Tildelt'].map(I);
console.log(`  ${rader.length} tildelinger`);

// Tittel → ordning (titlene er unike innenfor et år; flere ordninger med samme tittel slås sammen bare hvis de har samme poster)
const etterTittel = new Map<string, Ordning[]>();
for (const o of ordninger) etterTittel.set(o.tittel, [...(etterTittel.get(o.tittel) ?? []), o]);

type Mottaker = { orgnr: string; navn: string; kommune: string; kategori: string; sum: number; ordninger: Record<string, number> };
const perPost = new Map<string, { ordninger: Set<string>; mottakere: Map<string, Mottaker>; sum: number; antall: number }>();
let utenPost = 0, ukjent = 0; const ukjenteT = new Map<string, number>();
for (const rad of rader) {
  const os = etterTittel.get(String(rad[iT]));
  const belop = Number(rad[iB]) || 0;
  if (!os) { ukjent += belop; ukjenteT.set(String(rad[iT]), (ukjenteT.get(String(rad[iT])) ?? 0) + belop); continue; }
  const o = os[0];
  if (o.poster.length !== 1) { utenPost += belop; continue; } // ordninger uten eller med flere poster kan ikke plasseres entydig
  const post = o.poster[0];
  const pp = perPost.get(post) ?? { ordninger: new Set(), mottakere: new Map(), sum: 0, antall: 0 };
  pp.ordninger.add(o.dt); pp.sum += belop; pp.antall++;
  const orgnr = String(rad[iO] ?? '').trim() || `navn:${rad[iN]}`;
  const m = pp.mottakere.get(orgnr) ?? { orgnr: /^\d{9}$/.test(orgnr) ? orgnr : '', navn: String(rad[iN] ?? ''), kommune: String(rad[iK] ?? ''), kategori: String(rad[iKat] ?? ''), sum: 0, ordninger: {} };
  m.sum += belop; m.ordninger[o.dt] = (m.ordninger[o.dt] ?? 0) + belop;
  pp.mottakere.set(orgnr, m); perPost.set(post, pp);
}

const poster = Object.fromEntries([...perPost].sort((a, b) => b[1].sum - a[1].sum).map(([post, pp]) => {
  const alle = [...pp.mottakere.values()].sort((a, b) => b.sum - a.sum);
  return [post, { ordninger: [...pp.ordninger], sum: pp.sum, antallTildelinger: pp.antall, antallMottakere: alle.length,
    topp: alle.slice(0, TOPP), rest: { antall: Math.max(0, alle.length - TOPP), sum: alle.slice(TOPP).reduce((s, m) => s + m.sum, 0) } }];
}));

const ut = {
  aar, hentet: new Date().toISOString().slice(0, 10),
  kilde: { tittel: `Tilskudd.no (Lotteri- og stiftelsestilsynet): tildelinger til frivillige og ideelle organisasjoner, budsjettår ${aar}`, url: `${BASE}/tildelinger`, data: `${BASE}/api/download/tildelinger?budsjettar=${aar}` },
  ordninger: ordninger.filter((o) => o.tildelt > 0).sort((a, b) => b.tildelt - a.tildelt),
  poster,
  ikkePlassert: { flerePosterEllerSpillemidler: utenPost, ukjentOrdning: ukjent, ukjenteOrdninger: Object.fromEntries([...ukjenteT].sort((a, b) => b[1] - a[1])) },
};
writeFileSync(join(ROOT, `data/seed/tilskudd-${aar}.json`), JSON.stringify(ut, null, 1));
console.log(`Lagret data/seed/tilskudd-${aar}.json: ${Object.keys(poster).length} poster, ${(Object.values(poster).reduce((s: number, p: any) => s + p.sum, 0) / 1e9).toFixed(2)} mrd. kr plassert, ${((utenPost + ukjent) / 1e9).toFixed(2)} mrd. kr ikke plassert`);

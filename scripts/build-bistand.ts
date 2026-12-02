// Bygger public/data/bistand.json fra data/seed/bistand/ (hentet av scripts/fetch-bistand.ts).
// Stopper med feil hvis summene ikke stemmer med Norads publiserte totaltall. Se docs/bistand.md.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson, readCsv } from './lib.ts';

const DIR = 'data/seed/bistand';
const meta = readJson<any>(`${DIR}/meta.json`);
const AAR: number = meta.aar;
const feil: string[] = [];

/** Norads publiserte totaltall for norsk bistand, brukt som kontrollsum. */
const KONTROLL: Record<number, { mrd: number; kilde: { tittel: string; url: string } }> = {
  2024: { mrd: 55.7, kilde: { tittel: 'Norad: Key aid figures for 2025 (økning på 3,2 mrd fra 2024 til 58,9 mrd)', url: 'https://www.norad.no/contentassets/3fbc924b363643fa9ddc184b62f2f6d4/key_aid_figures_2025.pdf' } },
  2025: { mrd: 58.9, kilde: { tittel: 'Norad: Key aid figures for 2025 («58.9 billion kroner in Norwegian aid»)', url: 'https://www.norad.no/contentassets/3fbc924b363643fa9ddc184b62f2f6d4/key_aid_figures_2025.pdf' } },
};

const ORD: Record<string, string> = {
  ...readJson<Record<string, string>>(`${DIR}/koder.json`),
  // Partnergrupper og bistandstyper som ikke finnes i Norads kodelister
  'NGO Norwegian': 'Norske organisasjoner', 'NGO Local': 'Lokale organisasjoner', 'NGO International': 'Internasjonale organisasjoner',
  'NGO Other donor countries': 'Organisasjoner i andre giverland', 'Multilateral institutions': 'FN og multilaterale institusjoner',
  'Norwegian public sector': 'Norsk offentlig sektor', 'Norwegian private sector': 'Norsk næringsliv', 'Unknown': 'Ukjent',
  'Governments/Ministries in developing countries': 'Myndigheter i mottakerland', 'Public sector in developing countries': 'Offentlig sektor i mottakerland',
  'Private sector in developing countries': 'Næringsliv i mottakerland', 'Public sector other donor countries': 'Offentlig sektor i andre giverland',
  'Private sector in other donor countries': 'Næringsliv i andre giverland', 'Public-private partnerships': 'Offentlig-private partnerskap', 'Network': 'Nettverk',
  Bilateral: 'Bilateral (via norske avtaler)', 'Earmarked to multilaterals': 'Øremerket gjennom multilaterale', 'Core contributions to multilaterals': 'Kjernestøtte til multilaterale',
  Administration: 'Administrasjon', '910 - Administration costs/multilateral': 'Administrasjon', 'Administration costs/multilateral': 'Administrasjon', 'Triangular co-operation': 'Trekantsamarbeid',
  'Sts. Ex-Yugoslavia Unspecified': 'Tidligere Jugoslavia, uspesifisert', 'Eastern Africa, regional': 'Øst-Afrika regional', 'Far East Asia Regional': 'Øst-Asia regional',
  'Caribbean, regional': 'Karibia regional', 'Caribbean & Central America, regional': 'Karibia og Mellom-Amerika regional', Multilateral: 'Multilateral (ikke fordelt på land)',
  'South Asia Regional': 'Sør-Asia regional', Turkey: 'Tyrkia',
};
const no = (s: string) => ORD[s?.trim()] ?? ORD[s?.replace(/^\d+ - /, '').trim()] ?? s?.trim();
const nr = (s: string) => Number(/^(\d+)/.exec(s ?? '')?.[1] ?? NaN);
const tekst = (s: string) => (s ?? '').replace(/^\d+ - /, '').replace(/, kan overf\.?$/, '').trim();

// ---------- Avtalelinjer fra Norad ----------
const raw = readJson<{ felt: string[]; rader: string[][]; beskrivelse: Record<string, string> }>(`${DIR}/norad-${AAR}.json`);
const F = Object.fromEntries(raw.felt.map((f, i) => [f, i]));
const v = (r: string[], f: string) => r[F[f]];
const detaljer = existsSync(join(ROOT, `${DIR}/avtaler.json`)) ? readJson<any>(`${DIR}/avtaler.json`) : { kobling: {}, avtaler: {} };

const partnere: { navn: string; gruppe: string }[] = [];
const pIdx = new Map<string, number>();
const partner = (navn: string, gruppe: string) => {
  const k = navn.trim();
  if (!k) return -1;
  if (!pIdx.has(k)) pIdx.set(k, partnere.push({ navn: k, gruppe }) - 1);
  const i = pIdx.get(k)!;
  // En partner kan først dukke opp som gjennomfører (uten gruppe) og senere som avtalepartner.
  if (gruppe && !partnere[i].gruppe) partnere[i].gruppe = gruppe;
  return i;
};
const kapitler: Record<string, { navn: string; poster: Record<string, string> }> = {};
type Avtale = { nr: string; tittel: string; p: number; g: number; kap: number; post: number; kr: number; land: [string, number][]; region: string; omrade: string; sektor: string; type: string; forvalter: string };
const avtaler = new Map<string, Avtale>();
let total = 0;
for (const r of raw.rader) {
  const kr = Number(v(r, 'disbursements_1000_nok')) * 1000;
  total += kr;
  const kap = nr(v(r, 'budget_post_chapter')), post = nr(v(r, 'budget_post_post'));
  const ks = (kapitler[kap] ??= { navn: tekst(v(r, 'budget_post_chapter')), poster: {} });
  ks.poster[post] ??= tekst(v(r, 'budget_post_post'));
  const key = `${v(r, 'agreement_number')}|${kap}|${post}`;
  let a = avtaler.get(key);
  if (!a) {
    const gruppe = no(v(r, 'group_of_agreement_partner'));
    const p = partner(v(r, 'agreement_partner'), gruppe);
    const gj = v(r, 'implementing_partner')?.trim();
    a = { nr: v(r, 'agreement_number'), tittel: v(r, 'agreement_title').trim(), p, g: gj && gj !== partnere[p].navn ? partner(gj, '') : -1,
      kap, post, kr: 0, land: [], region: no(v(r, 'recipient_region')), omrade: no(v(r, 'target_area')), sektor: no(v(r, 'main_sector')),
      type: no(v(r, 'type_of_assistance')), forvalter: v(r, 'extending_agency') };
    avtaler.set(key, a);
  }
  a.kr += kr;
  const land = no(v(r, 'recipient_country'));
  const l = a.land.find((x) => x[0] === land);
  if (l) l[1] += kr; else a.land.push([land, kr]);
}
const liste = [...avtaler.values()].map((a) => ({ ...a, kr: Math.round(a.kr), land: a.land.map(([l, k]) => [l, Math.round(k)] as [string, number]).sort((x, y) => y[1] - x[1]) }))
  .sort((a, b) => b.kr - a.kr);

// Kontrollsummer
const k = KONTROLL[AAR];
if (k) { if (Math.abs(total / 1e9 - k.mrd) > 0.05) feil.push(`Sum ${AAR}: ${(total / 1e9).toFixed(2)} mrd, Norad oppgir ${k.mrd} mrd`); }
else console.warn(`Merk: ingen publisert totalsum for ${AAR} i KONTROLL. Legg den inn når Norad publiserer nøkkeltallene.`);
const sumListe = liste.reduce((s, a) => s + a.kr, 0);
if (Math.abs(sumListe - total) > liste.length) feil.push(`Avtalene summerer til ${sumListe}, radene til ${total}`);

// ---------- Avtaledetaljer: avtalt beløp og utbetalinger per år ----------
const det: Record<string, any> = detaljer.avtaler;
const kobling: Record<string, string> = detaljer.kobling;

// ---------- OCHA: landbaserte humanitære fond ----------
const ochaFil = `${DIR}/ocha-cbpf-${AAR}.json`;
const ocha: Record<string, any> = existsSync(join(ROOT, ochaFil)) ? readJson<any>(ochaFil) : {};
// Kobler hvert fond til Norads avtale(r) med OCHA i samme land, og sjekker at beløpene stemmer.
const ochaP = [...pIdx.entries()].filter(([n]) => /^UNOCHA/.test(n)).map(([, i]) => i);
const fondTilAvtaler: Record<string, string[]> = {};
const ochaAvtaler = liste.filter((a) => ochaP.includes(a.p) && /fund|pooled|RHF|regional hum/i.test(a.tittel) && !/core|cerf/i.test(a.tittel));
const naer = (a: number, b: number) => a > 0 && b > 0 && Math.abs(a - b) / b < 0.01;
for (const [id, f] of Object.entries<any>(ocha)) {
  const navn = f.navn.replace(/\s*\(.*\)$/, '').toLowerCase();
  const alias = ({ opt: 'palest', drc: 'kongo' } as Record<string, string>)[navn] ?? navn;
  const treff = ochaAvtaler.filter((a) => a.land.some(([l]) => l.toLowerCase().includes(alias)) || a.tittel.toLowerCase().includes(navn) || a.tittel.toLowerCase().includes(alias));
  const norad = treff.reduce((s, a) => s + a.kr, 0);
  f.norad_kr = norad;
  // Beløpet må stemme innenfor 1 %: alle treff samlet, eller én enkelt avtale.
  const en = treff.find((a) => naer(a.kr, f.norge_nok));
  f.stemmer = naer(norad, f.norge_nok) || !!en;
  if (f.stemmer) fondTilAvtaler[id] = naer(norad, f.norge_nok) ? treff.map((a) => a.nr) : [en!.nr];
}
// Regionale fond (f.eks. «(RhPF-WCA)»): Norad kan ha én regional avtale for flere landfond. Koble hvis summene stemmer samlet.
const regioner = new Map<string, string[]>();
for (const [id, f] of Object.entries<any>(ocha)) { const r = /\(([^)]+)\)/.exec(f.navn)?.[1]; if (r && !f.stemmer) regioner.set(r, [...(regioner.get(r) ?? []), id]); }
for (const [, ids] of regioner) {
  const fs = ids.map((i) => ocha[i]);
  const sumO = fs.reduce((s: number, f: any) => s + f.norge_nok, 0);
  const land = fs.map((f: any) => f.navn.replace(/\s*\(.*\)$/, '').toLowerCase());
  const treff = ochaAvtaler.filter((a) => /regional/i.test(a.tittel + a.land.map(([l]) => l).join(' ')) || land.some((l) => a.tittel.toLowerCase().includes(l) || a.land.some(([x]) => x.toLowerCase().includes(l))))
    .filter((a) => !Object.values(fondTilAvtaler).flat().includes(a.nr));
  const sumN = treff.reduce((s, a) => s + a.kr, 0);
  if (naer(sumN, sumO)) for (const i of ids) { ocha[i].stemmer = true; ocha[i].region = true; ocha[i].norad_kr = sumN; fondTilAvtaler[i] = treff.map((a) => a.nr); }
}
for (const [id, f] of Object.entries<any>(ocha)) if (!f.stemmer) console.warn(`OCHA: fant ikke Norads avtale for ${f.navn} (OCHA ${Math.round(f.norge_nok / 1e6)} mill, Norad ${Math.round(f.norad_kr / 1e6)} mill)`);
const kurs = (() => { const fs = Object.values<any>(ocha).filter((f) => f.norge_nok && f.norge_usd); return fs.length ? fs.reduce((s, f) => s + f.norge_nok, 0) / fs.reduce((s, f) => s + f.norge_usd, 0) : 10.5; })();

// ---------- IATI: aktiviteter der Norge er giver ----------
const iatiFil = `${DIR}/iati-${AAR}.json`;
const iatiRaa: any[] = existsSync(join(ROOT, iatiFil)) ? readJson<any[]>(iatiFil) : [];
// Lange lister over gjennomførere kortes ned til de tre første, pluss antallet resten.
const iati = iatiRaa.map((x) => { const g = String(x.gjennomforer ?? '').split(' | ').filter(Boolean); return { ...x, gjennomforer: g.slice(0, 3).join(' | '), ...(g.length > 3 ? { fler: g.length - 3 } : {}), ...(x.norskId ? {} : { norskId: undefined }) }; });
const IATI_PARTNER: [RegExp, RegExp][] = [
  [/^UNICEF/, /^UNICEF$/], [/^UNDP - /, /^United Nations Development Programme$/], [/^WFP/, /^World Food Programme$/],
  [/^WHO/, /^World Health Organization$/], [/^(IBRD - |IDA - International|World Bank$)/, /^World Bank Trust Funds$/], [/^UNAIDS/, /UNAIDS/],
  [/^UN Women/, /^UN Women$/], [/^UNOCHA/, /Coordination of Humanitarian Affairs$/], [/^ILO/, /\(ILO\)/], [/^IOM/, /\(IOM\)/],
  [/^UNHCR/, /\(UNHCR\)/], [/^FAO/, /\(FAO\)/], [/^ITC/, /\(ITC\)/], [/^ICRC/, /Committee of the Red Cross/], [/^UNOPS/, /\(UNOPS\)/],
  [/^UNESCO/, /\(UNESCO\)/], [/^UNIDO/, /Industrial Development Organization/], [/^GGGI/, /\(GGGI\)/], [/^CERF/, /CERF/],
  [/^UNFPA/, /Population Fund|UNFPA/], [/^IFAD/, /IFAD|Agricultural Development/], [/^UN-?Habitat/, /UN-Habitat/], [/^UNCDF/, /Capital Development Fund/],
];
const iatiPerPartner: Record<number, any[]> = {};
for (const [i, p] of partnere.entries()) {
  const m = IATI_PARTNER.find(([np]) => np.test(p.navn));
  if (!m) continue;
  const akt = iati.filter((x) => m[1].test(x.rapportor)).sort((a, b) => b.usd - a.usd);
  if (akt.length) iatiPerPartner[i] = akt.slice(0, 60);
}
// Direkte koblinger: IATI-aktiviteter som oppgir et norsk avtalenummer
// Per land: norsk landnavn → ISO-kode, og de største IATI-aktivitetene i hvert land.
const isoFil = `${DIR}/iso.json`;
const iso: Record<string, string> = {};
if (existsSync(join(ROOT, isoFil))) for (const [en, kode] of Object.entries(readJson<Record<string, string>>(isoFil))) iso[no(en)] = kode;
const brukteIso = new Set(Object.values(iso));
const iatiPerLand: Record<string, any[]> = {};
for (const x of [...iati].sort((a, b) => b.usd - a.usd)) if (brukteIso.has(x.land) && (iatiPerLand[x.land] ??= []).length < 12) iatiPerLand[x.land].push(x);
const iatiPerAvtale: Record<string, any[]> = {};
for (const x of iati) for (const id of String(x.norskId).split(',')) {
  const m = /([A-Z]{3}-\d{2}\/\d{3,4}(-\d+)?)/.exec(id);
  if (m) (iatiPerAvtale[m[1].replace(/-\d+$/, '')] ??= []).push(x);
}

// ---------- Norfund: hvilke selskaper og fond statens kapital er investert i ----------
const nfFil = `${DIR}/norfund.json`;
const norfund = existsSync(join(ROOT, nfFil)) ? (() => {
  const d = readJson<any>(nfFil);
  const per = new Map<string, any>();
  for (const x of d.investeringer.filter((x: any) => x.status === 'Active' && x.nok > 0)) {
    const e = per.get(x.navn) ?? { navn: x.navn, sektor: x.sektor, under: x.under, mandat: x.mandat, land: x.land, nok: 0, forste: x.dato };
    e.nok += x.nok; if (x.dato && (!e.forste || x.dato < e.forste)) e.forste = x.dato; per.set(x.navn, e);
  }
  const aktive = [...per.values()].sort((a, b) => b.nok - a.nok);
  const nye = d.investeringer.filter((x: any) => x.dato?.startsWith(String(AAR)) && x.nok > 0).sort((a: any, b: any) => b.nok - a.nok)
    .map((x: any) => ({ navn: x.navn, sektor: x.sektor, under: x.under, mandat: x.mandat, instrument: x.instrument, dato: x.dato, nok: x.nok, land: x.land, beskr: d.beskrivelse[x.navn] }));
  const SEK: Record<string, string> = { 'Renewable Energy': 'Fornybar energi', 'Financial Inclusion': 'Finansiell inkludering', 'Scalable enterprises': 'Skalerbare bedrifter', 'Scalable Enterprises': 'Skalerbare bedrifter', 'Green Infrastructure': 'Grønn infrastruktur', 'Green infrastructure': 'Grønn infrastruktur' };
  const MAN: Record<string, string> = { DIM: 'Utviklingsmandatet', CIM: 'Klimainvesteringsfondet', '@Norfund Ukraine Fund': 'Ukraina-fondet', 'Frontier Facility': 'Frontier Facility' };
  for (const x of [...aktive, ...nye]) { x.sektor = SEK[x.sektor] ?? x.sektor; x.mandat = MAN[x.mandat] ?? x.mandat; x.land = (x.land ?? []).map(([l, a]: [string, number]) => [no(l), a]); }
  return { url: d.side, fil: d.url, aktiveSum: aktive.reduce((t, a) => t + a.nok, 0), antallAktive: aktive.length, aktive: aktive.slice(0, 120), nye };
})() : null;

// ---------- Beregnede, nøytrale signaler ----------
const kr = (x: number) => x >= 1e9 ? `${(x / 1e9).toFixed(1).replace('.', ',')} mrd kr` : `${Math.round(x / 1e6).toLocaleString('nb-NO')} mill kr`;
const signaler: any[] = [];
{
  const ledd = liste.filter((a) => a.g >= 0);
  const s = ledd.reduce((t, a) => t + a.kr, 0);
  signaler.push({ id: 'mellomledd', type: 'mellomledd', tittel: 'Penger som går gjennom mer enn ett ledd',
    tekst: `${ledd.length.toLocaleString('nb-NO')} avtaler (${kr(s)}, ${Math.round((s / total) * 100)} %) har en annen organisasjon som gjennomfører arbeidet enn den Norge har avtale med. Hvert ledd kan ta en del til administrasjon, og sporet blir lengre.`,
    forklaring: 'Mellomledd kan være nødvendig, for eksempel når en norsk organisasjon samarbeider med lokale partnere som kjenner landet.', filter: { ledd: 1 } });
  const kjerne = liste.filter((a) => /Kjernestøtte/.test(a.type)).reduce((t, a) => t + a.kr, 0);
  signaler.push({ id: 'kjernestotte', type: 'sporslutt', tittel: 'Kjernestøtte: sporet slutter hos organisasjonen',
    tekst: `${kr(kjerne)} (${Math.round((kjerne / total) * 100)} %) er kjernestøtte til FN-organisasjoner, banker og fond. Pengene blandes med andre lands bidrag, og kan ikke følges videre krone for krone.`,
    forklaring: 'Kjernestøtte gir organisasjonene forutsigbarhet og lavere administrasjon per krone. Organisasjonene revideres og rapporterer samlet.', filter: { type: 'Kjernestøtte til multilaterale' } });
  const neg = liste.filter((a) => a.kr < 0);
  if (neg.length) signaler.push({ id: 'tilbakebetalt', type: 'tilbakebetaling', tittel: 'Penger betalt tilbake',
    tekst: `${neg.length} avtaler har negative utbetalinger i ${AAR}, til sammen ${kr(-neg.reduce((t, a) => t + a.kr, 0))}. Det betyr som regel at ubrukte midler er betalt tilbake, eller at en tidligere utbetaling er rettet.`,
    forklaring: 'Tilbakebetaling skjer oftest fordi et prosjekt brukte mindre enn planlagt. Det kan også skyldes mislighold.', filter: { negativ: 1 } });
  const over = Object.entries<any>(det).filter(([, d]) => d.avtalt > 0 && d.totalt > d.avtalt * 1.05 && d.totalt - d.avtalt > 1e6);
  if (over.length) signaler.push({ id: 'over-avtalt', type: 'overskridelse', tittel: 'Mer utbetalt og planlagt enn avtalt',
    tekst: `${over.length} avtaler har utbetalt og planlagt mer enn avtalt beløp i Norads register, til sammen ${kr(over.reduce((t, [, d]) => t + d.totalt - d.avtalt, 0))} over.`,
    forklaring: 'Ofte er avtalen utvidet med et tillegg som ikke er registrert som nytt avtalebeløp. Det kan også være valutakurs eller registreringsfeil.', filter: { over: 1 } });
  const adm = Object.values<any>(ocha).filter((f) => f.adm_usd > 0 && f.tildelt_usd > 0);
  if (adm.length) {
    const a = adm.reduce((t, f) => t + f.adm_usd, 0), b = adm.reduce((t, f) => t + f.tildelt_usd, 0);
    signaler.push({ id: 'ocha-adm', type: 'administrasjon', tittel: 'Administrasjon i FNs landfond',
      tekst: `FNs humanitære landfond som Norge ga penger til, budsjetterte ${kr(a * kurs)} (${String(Math.round((a / (a + b)) * 1000) / 10).replace('.', ',')} %) til egen drift i ${AAR}, i tillegg til det organisasjonene selv bruker på administrasjon.`,
      forklaring: 'Fondene velger ut og følger opp prosjektene. Det er en kostnad som ellers ville ligget hos giverne.', kilde: 'ocha' });
  }
}

if (feil.length) { console.error('Kontroll feilet (bistand):\n - ' + feil.join('\n - ')); process.exit(1); }

const KILDER: Record<string, { tittel: string; url: string; hentet?: string; type?: string }> = {
  norad: { tittel: `Norad: Norsk bistand i tall, detaljert datauttrekk ${AAR} (NLOD)`, url: 'https://resultater.norad.no/detaljert-data', hentet: meta.norad?.hentet, type: 'offentlig_primær' },
  avtaler: { tittel: 'Norad: avtaledetaljer (avtalt beløp, periode og utbetalinger per år)', url: 'https://resultater.norad.no/', hentet: meta.avtaler?.hentet, type: 'offentlig_primær' },
  ocha: { tittel: `UN OCHA: Country-Based Pooled Funds, bidrag og tildelinger ${AAR}`, url: 'https://cbpf.data.unocha.org/', hentet: meta.ocha?.hentet, type: 'offentlig_primær' },
  iati: { tittel: 'IATI via d-portal.org: aktiviteter der Norge er oppført som giver', url: 'https://d-portal.org/', hentet: meta.iati?.hentet, type: 'offentlig_sekundær' },
  norfund: { tittel: 'Norfund: Investment overview (alle investeringer, forpliktet beløp)', url: 'https://www.norfund.no/investment-overview/', hentet: meta.norfund?.hentet, type: 'offentlig_primær' },
  ...(k ? { kontroll: { ...k.kilde, type: 'offentlig_primær' } } : {}),
};

// ---------- Kompakt lagring: gjentatte tekster i én strengtabell ----------
const strenger: string[] = [];
const sIdx = new Map<string, number>();
const S = (x: string) => { if (!sIdx.has(x)) sIdx.set(x, strenger.push(x) - 1); return sIdx.get(x)!; };
// ---------- Hvor langt kan pengene følges? Én kategori per avtale, første som passer ----------
const SPOR = [
  { id: 'norge', tittel: 'Brukt i Norge', forklaring: 'Utgifter til flyktninger i Norge og administrasjon. Pengene forlater ikke Norge, og følges i statsregnskapet.' },
  { id: 'fulgt', tittel: 'Neste ledd vises med åpne data', forklaring: 'FNs humanitære landfond, der vi ser hvilke organisasjoner som fikk pengene, og FN-prosjekter som oppgir Norads avtalenummer.' },
  { id: 'kjerne', tittel: 'Kjernestøtte: inn i felles budsjett', forklaring: 'Blandes med andre lands bidrag hos FN, Verdensbanken og fondene. Organisasjonens egne regnskaper viser bruken.' },
  { id: 'fnprosjekt', tittel: 'Mottakeren publiserer hva den finansierer, men ikke koblet til avtalen', forklaring: 'FN-organisasjoner og Verdensbanken rapporterer prosjekter til IATI, en felles internasjonal standard for bistandsdata, og Norfund publiserer investeringene sine. Men de oppgir ikke hvilke prosjekter akkurat disse pengene gikk til.' },
  { id: 'org', tittel: 'Frivillige organisasjoner: rapporteres til Norad', forklaring: 'Organisasjonene rapporterer til Norad, men rapportene og videre tildelinger til lokale partnere er ikke åpne data.' },
  { id: 'myndighet', tittel: 'Myndigheter i mottakerland', forklaring: 'Pengene blir en del av mottakerlandets budsjett og følges i landets egne regnskaper.' },
  { id: 'multi', tittel: 'Øremerket til FN, banker og fond uten koblede data', forklaring: 'Pengene er øremerket et formål, men vi har ikke koblet organisasjonens egne prosjektdata. Organisasjonen rapporterer til Norad.' },
  { id: 'annet', tittel: 'Norske etater og andre mottakere', forklaring: 'Norske etater, forskning, næringsliv og offentlig sektor i andre giverland.' },
];
const ochaNr = new Set(Object.values(fondTilAvtaler).flat());
const spor = (a: (typeof liste)[number]) => {
  const P = partnere[a.p];
  if (a.sektor === 'Flyktninger i giverland' || a.type === 'Administrasjon') return 0;
  const base = (kobling[a.nr] ?? a.nr).replace(/-\d+$/, '');
  if (ochaNr.has(a.nr) || iatiPerAvtale[base]) return 1;
  if (/Kjernestøtte/.test(a.type)) return 2;
  if (iatiPerPartner[a.p] || P.navn === 'Norfund') return 3;
  if (/organisasjoner|Nettverk/i.test(P.gruppe) && !/FN og multilaterale/.test(P.gruppe)) return 4;
  if (/Myndigheter i mottakerland|Offentlig sektor i mottakerland/.test(P.gruppe)) return 5;
  if (/FN og multilaterale/.test(P.gruppe)) return 6;
  return 7;
};
const sporSum = SPOR.map(() => 0);
for (const a of liste) sporSum[spor(a)] += a.kr;
if (Math.abs(sporSum.reduce((t, x) => t + x, 0) - sumListe) > 1) feil.push('Sporkategoriene summerer ikke til totalen');
console.log('Spor: ' + SPOR.map((x, i) => `${x.id} ${(sporSum[i] / 1e9).toFixed(1)}`).join(', '));

const AFELT = ['nr', 'tittel', 'p', 'g', 'kap', 'post', 'kr', 'land', 'region', 'omrade', 'sektor', 'type', 'forvalter', 'spor'];
const avtalerKompakt = liste.map((a) => [a.nr, a.tittel, a.p, a.g, a.kap, a.post, a.kr, a.land.map(([l, k]) => [S(l), k]), S(a.region), S(a.omrade), S(a.sektor), S(a.type), S(a.forvalter), spor(a)]);

// ---------- Tidligere år (data/seed/bistand/historikk.json) ----------
const histFil = `${DIR}/historikk.json`;
const historikk = existsSync(join(ROOT, histFil)) ? (() => {
  const h = readJson<any>(histFil);
  const aar = Object.keys(h.aar).map(Number).sort();
  const rader: number[][] = [];
  // Historikken lastes som egen fil, med egen strengtabell.
  const strenger: string[] = [], sIdx = new Map<string, number>();
  const HS = (x: string) => { if (!sIdx.has(x)) sIdx.set(x, strenger.push(x) - 1); return sIdx.get(x)!; };
  for (const [i, y] of aar.entries()) for (const r of h.aar[y]) {
    rader.push([i, nr(r[0]), nr(r[1]), HS(String(r[2]).trim()), HS(no(r[3])), HS(no(r[4])), HS(no(r[5])), r[6]]);
  }
  for (const y of aar) {
    const sum = h.aar[y].reduce((t: number, r: any[]) => t + r[6], 0);
    if (KONTROLL[y] && Math.abs(sum / 1e9 - KONTROLL[y].mrd) > 0.05) feil.push(`Historikk ${y}: ${(sum / 1e9).toFixed(2)} mrd, Norad oppgir ${KONTROLL[y].mrd}`);
  }
  return { aar, felt: ['aar', 'kap', 'post', 'partner', 'gruppe', 'land', 'omrade', 'kr'], strenger, rader };
})() : null;
if (feil.length) { console.error('Kontroll feilet (bistand):\n - ' + feil.join('\n - ')); process.exit(1); }

// Org.nr. for norske partnere (data/seed/bistand-orgnr.csv, fra fetch-brreg-mottakere.ts), så partnersiden kan lenke til mottakerprofilen
if (existsSync(join(ROOT, 'data/seed/bistand-orgnr.csv'))) {
  const nr = new Map(readCsv('data/seed/bistand-orgnr.csv').filter((r) => /^\d{9}$/.test(r.orgnr)).map((r) => [r.partner, r.orgnr]));
  for (const p of partnere as { navn: string; gruppe: string; orgnr?: string }[]) if (nr.has(p.navn)) p.orgnr = nr.get(p.navn);
}

const ut = {
  meta: { aar: AAR, total: Math.round(total), usdnok: Math.round(kurs * 1000) / 1000, avtaler: liste.length, partnere: partnere.length, generert: new Date().toISOString() },
  kilder: KILDER,
  kapitler,
  partnere,
  avtaler: avtalerKompakt,
  afelt: AFELT,
  spor: SPOR,
  strenger,
  // Avtaledetaljer lagres én gang per (ramme)avtale; kobling sier hvilken rammeavtale et underavtalenummer hører til.
  detaljer: Object.fromEntries(Object.entries<any>(det).map(([k, d]) => [k, { type: d.type, fra: d.fra, til: d.til, avtalt: d.avtalt, totalt: d.totalt, underavtaler: d.underavtaler, aar: d.aar }])),
  kobling: Object.fromEntries(Object.entries(kobling).filter(([n, b]) => n !== b)),
  ocha: Object.fromEntries(Object.entries<any>(ocha).map(([id, f]) => [id, { ...f, avtaler: fondTilAvtaler[id] ?? [] }])),
  iati: { perPartner: iatiPerPartner, perAvtale: iatiPerAvtale, perLand: iatiPerLand },
  iso,
  norfund,
  signaler,
};
mkdirSync(join(ROOT, 'public/data'), { recursive: true });
writeFileSync(join(ROOT, 'public/data/bistand.json'), JSON.stringify(ut));
if (historikk) writeFileSync(join(ROOT, 'public/data/bistand-historikk.json'), JSON.stringify(historikk));
// Beskrivelsene er store og trengs bare på avtalesidene, så de lastes for seg.
writeFileSync(join(ROOT, 'public/data/bistand-tekst.json'), JSON.stringify(raw.beskrivelse));
console.log(`bistand.json: ${liste.length} avtaler, ${partnere.length} partnere, ${(total / 1e9).toFixed(2)} mrd kr i ${AAR}. ${Object.keys(ocha).length} OCHA-fond, ${iati.length} IATI-aktiviteter. Kontroller OK.`);

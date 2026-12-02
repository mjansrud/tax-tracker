// Hvem får stønadene, brutt ned på valgbare dimensjoner: kjønn, alder, utdanning, landbakgrunn, innvandringsgrunn,
// fylke, kommune, uføregrad, fødeland og diagnose. Bare offentlig aggregert statistikk (SSB statistikkbank og Navs
// statistikktabeller), aldri personnivå. Hvert tall lagres med tabell, uttrekk og lenke, så det kan etterprøves.
// Lagres i data/seed/ytelse-dimensjoner.json. Koblingen til budsjettpostene står her (node).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';
import { readXlsx } from './xlsx.ts';

type Rad = { navn: string; antall: number; prosent?: number | null };
type Dim = { id: string; navn: string; aar: string; kilde: { tittel: string; url: string; data?: string }; uttrekk: string; rader: Rad[];
  rekkefolge: 'fast' | 'antall'; maal: string | null; total?: { antall: number; prosent?: number | null } | null; merknad?: string };

const hent = async (url: string, init?: RequestInit) => {
  for (let i = 0; ; i++) {
    // SSB tillater om lag 30 spørringer i minuttet og svarer 429 over det; vent lenger da
    let vent = 1500 * (i + 1);
    try { const r = await fetch(url, init); if (r.ok) return r; if (i >= (r.status === 429 ? 5 : 2)) throw new Error(`HTTP ${r.status} ${url}`); if (r.status === 429) vent = 15000; }
    catch (e) { if (i >= 2) throw e; }
    await new Promise((r) => setTimeout(r, vent));
  }
};

// Spør en SSB-tabell. fast: dimensjon → etikett som holdes fast; varierer: dimensjonen som deles opp.
async function ssb(t: string, fast: Record<string, string>, varierer: string, opt: { utelat?: string[]; filter?: (kode: string, navn: string) => boolean; navn?: Record<string, string> } = {}) {
  const meta: any = await (await hent(`https://data.ssb.no/api/pxwebapi/v2/tables/${t}/metadata?lang=no`)).json();
  const dims = meta.dimension;
  const kode = (dim: string, lab: string) => { const l = dims[dim].category.label; const k = Object.keys(l).find((x) => l[x].trim() === lab); if (!k) throw new Error(`${t}: fant ikke «${lab}» i ${dim}`); return k; };
  const tider = Object.keys(dims.Tid.category.label); const aar = tider[tider.length - 1];
  const cc = Object.keys(dims.ContentsCode.category.label);
  // Bare «i prosent av befolkningen» er en andel av gruppen. «(prosent)» i enkelte tabeller er fordelingen av mottakerne.
  const ccPros = cc.find((c) => /prosent av befolkningen/i.test(dims.ContentsCode.category.label[c])) ?? null;
  const ccAnt = cc.find((c) => !/prosent/i.test(dims.ContentsCode.category.label[c]))!;
  const vLab = dims[varierer].category.label;
  const idx = dims[varierer].category.index;
  const vKoder = Object.keys(vLab).sort((a, b) => idx[a] - idx[b]).filter((k) => !(opt.utelat ?? []).includes(vLab[k].trim()) && (!opt.filter || opt.filter(k, vLab[k].trim())));
  const query = [
    ...Object.entries(fast).map(([d, l]) => ({ code: d, selection: { filter: 'item', values: [kode(d, l)] } })),
    { code: varierer, selection: { filter: 'item', values: vKoder } },
    { code: 'ContentsCode', selection: { filter: 'item', values: [ccAnt, ccPros].filter(Boolean) } },
    { code: 'Tid', selection: { filter: 'item', values: [aar] } },
  ];
  const d: any = await (await hent(`https://data.ssb.no/api/v0/no/table/${t}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, response: { format: 'json-stat2' } }) })).json();
  const ix = (dim: string, k: string) => d.dimension[dim].category.index[k];
  const strides: number[] = []; let s = 1; for (let j = d.id.length - 1; j >= 0; j--) { strides[j] = s; s *= d.size[j]; }
  const verdi = (sel: Record<string, string>) => d.value[d.id.reduce((a: number, id: string, j: number) => a + ix(id, sel[id] ?? Object.keys(d.dimension[id].category.index)[0]) * strides[j], 0)];
  const rader: Rad[] = [];
  for (const k of vKoder) {
    const antall = verdi({ [varierer]: k, ContentsCode: ccAnt });
    if (antall == null || (antall === 0 && /\((-?\d{4}|\d{4}-\d{4})\)$/.test(vLab[k]))) continue;
    rader.push({ navn: opt.navn?.[vLab[k].trim()] ?? vLab[k].trim(), antall, prosent: ccPros ? verdi({ [varierer]: k, ContentsCode: ccPros }) : null });
  }
  return { aar, rader, tittel: meta.label as string, ccPros: ccPros ? dims.ContentsCode.category.label[ccPros] as string : null,
    kilde: { tittel: `SSB ${meta.label}`, url: `https://www.ssb.no/statbank/table/${t}`, data: `https://data.ssb.no/api/v0/no/table/${t}` },
    uttrekk: Object.values(fast).join(', ') + `, ${aar}` };
}

const dim = (id: string, navn: string, r: Awaited<ReturnType<typeof ssb>>, rekkefolge: Dim['rekkefolge'], extra: Partial<Dim> = {}): Dim =>
  ({ id, navn, aar: r.aar, kilde: r.kilde, uttrekk: r.uttrekk, rader: r.rader, rekkefolge, maal: r.ccPros ? 'Andel av befolkningen i gruppen' : null, ...extra });

const LAND: Record<string, string> = {
  'Norden utenom Norge, EU/EFTA,  Storbritannia, USA, Canada, Australia, New Zealand': 'Innvandrere fra Norden, EU/EFTA, Storbritannia, USA, Canada, Australia og New Zealand',
  'Europa utenom EU/EFTA og Storbritannia, Afrika, Asia, Amerika utenom USA og Canada, Oseania utenom Australia og NZ, polare områder': 'Innvandrere fra resten av Europa, Afrika, Asia, Latin-Amerika og Oseania',
  'Befolkningen ellers': 'Resten av befolkningen (ikke innvandrere)',
};
const GRUNN: Record<string, string> = { Norden: 'Innvandret fra Norden', Arbeid: 'Innvandret for arbeid', Familie: 'Innvandret for familie', Flukt: 'Innvandret på flukt', 'Annet/ukjent': 'Annen eller ukjent grunn', 'Befolkningen ellers': 'Resten av befolkningen (ikke innvandrere)' };
const FYLKER = ['03', '11', '15', '18', '31', '32', '33', '34', '39', '40', '42', '46', '50', '55', '56'];
const nyFylke = (k: string) => FYLKER.includes(k);
const nyKommune = (k: string) => /^\d{4}$/.test(k) && FYLKER.includes(k.slice(0, 2));

// Navs HTML-tabeller (statistikkbanken på nav.no): første kolonne er navn, siste kolonne siste år
async function navTabell(url: string) {
  const h = await (await hent(url)).text();
  const tab = h.match(/<table[\s\S]*?<\/table>/)?.[0]; if (!tab) throw new Error('Fant ingen tabell: ' + url);
  const celle = (c: string) => c.replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ').replace(/&amp;/g, '&').trim();
  const rows = [...tab.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => [...m[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => celle(c[1])));
  const head = rows.find((r) => r.some((c) => /^\d{4}$/.test(c)))!;
  return { aar: head[head.length - 1], tittel: celle(h.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').replace(/ - nav\.no$/, ''),
    rader: rows.filter((r) => r !== head && r.length === head.length).map((r) => ({ navn: r[0], antall: Number(r[r.length - 1].replace(/\s/g, '')) })).filter((r) => Number.isFinite(r.antall)) };
}

const NAVU = 'https://www.nav.no/no/nav-og-samfunn/statistikk/aap-nedsatt-arbeidsevne-og-uforetrygd-statistikk';

// ---------- Uføretrygd ----------
const ufore: Dim[] = [];
{
  const u = (fast: Record<string, string>, v: string, o?: Parameters<typeof ssb>[3]) => ssb('11714', fast, v, o);
  const base = { Kjonn: 'Begge kjønn', Alder: '18-67 år', UtdNivaa: 'Utdanningsnivå i alt' };
  ufore.push(dim('kjonn', 'Kjønn', await u({ Alder: base.Alder, UtdNivaa: base.UtdNivaa }, 'Kjonn', { utelat: ['Begge kjønn'] }), 'fast'));
  ufore.push(dim('alder', 'Alder', await u({ Kjonn: base.Kjonn, UtdNivaa: base.UtdNivaa }, 'Alder', { utelat: ['18-67 år'] }), 'fast'));
  ufore.push(dim('utdanning', 'Utdanning', await u({ Kjonn: base.Kjonn, Alder: base.Alder }, 'UtdNivaa', { utelat: ['Utdanningsnivå i alt'] }), 'fast'));
  ufore.push(dim('landbakgrunn', 'Landbakgrunn', await ssb('11733', { Kjonn: 'Begge kjønn', Alder: '18-67 år' }, 'LandBakgr', { utelat: ['Innvandrere i alt'], navn: LAND }), 'fast',
    { merknad: 'SSB deler innvandrerne i to landgrupper. Andelen av befolkningen tar hensyn til at gruppene er ulikt store, men ikke til at de har ulik alderssammensetning.' }));
  ufore.push(dim('innvandringsgrunn', 'Innvandringsgrunn', await ssb('11827', { Alder: '18-67 år' }, 'Innvandringsgrunn', { utelat: ['I alt'], navn: GRUNN }), 'fast'));
  // Fødeland: Navs tabell over landene flest innvandrere med uføretrygd er født i
  {
    const url = `${NAVU}/tabeller/mottakere-av-uforetrygd-etter-innvandrerstatus-og-fodeland.tabellen-viser-landene-hvor-flest-kommer-fra.pr.30.09.2017-2026.antall`;
    const t = await navTabell(url);
    const iAlt = t.rader.find((r) => r.navn === 'I alt');
    ufore.push({ id: 'fodeland', navn: 'Fødeland (innvandrere)', aar: t.aar, kilde: { tittel: `Nav: ${t.tittel}`, url }, uttrekk: `Innvandrere med uføretrygd, per 30.09.${t.aar}`,
      rader: t.rader.filter((r) => r.navn !== 'I alt'), rekkefolge: 'antall', maal: null, total: iAlt ? { antall: iAlt.antall } : null,
      merknad: 'Bare innvandrere, altså personer født i utlandet med to utenlandsfødte foreldre. Tallene er antall personer, ikke andel. Land med mange innvandrere i Norge får derfor høye tall også når andelen som får uføretrygd er vanlig. For andel av befolkningen, se Landbakgrunn og Innvandringsgrunn.' });
  }
  // Fylke og kommune: Navs tabell PST220 har både antall og andel av befolkningen 18–67 år (SSB sine regionale tabeller har bare antall)
  {
    const side = await (await hent(`${NAVU}/uforetrygd`)).text();
    const href = side.match(/href="([^"]*Tabell%2020_[^"]*kommune[^"]*\.xlsx)"/)?.[1];
    if (!href) throw new Error('Fant ikke Navs kommunetabell (Tabell 20)');
    const url = 'https://www.nav.no' + href;
    const dir = join(ROOT, 'data/raw'); mkdirSync(dir, { recursive: true });
    const fil = join(dir, 'nav-ufore-kommune.xlsx');
    writeFileSync(fil, Buffer.from(await (await hent(url)).arrayBuffer()));
    const les = (ark: number) => {
      const r = readXlsx(fil, ark); const head = r.find((x) => x.some((c) => /^September \d{4}$/.test(String(c ?? ''))))!;
      const col = head.reduce((a: number, c, i) => /^September \d{4}$/.test(String(c ?? '')) ? i : a, -1);
      return { aar: String(head[col]).replace('September ', ''), rader: r.filter((x) => typeof x[col] === 'number' && x[1]).map((x) => ({ navn: String(x[1]).trim(), v: x[col] as number })) };
    };
    const fA = les(2), fP = les(3), kA = les(4), kP = les(5);
    const strip = (n: string) => n.replace(/^\d+\s+/, '').replace(/ i alt$/, '');
    const slaa = (A: typeof fA, P: typeof fA, ok: (n: string) => boolean) => A.rader.filter((r) => ok(r.navn)).map((r) => ({ navn: strip(r.navn), antall: r.v, prosent: Math.round((P.rader.find((p) => p.navn === r.navn)?.v ?? NaN) * 10) / 10 }))
      .map((r) => ({ ...r, prosent: Number.isFinite(r.prosent) ? r.prosent : null }));
    const iAltA = fA.rader.find((r) => r.navn === 'I alt')!, iAltP = fP.rader.find((r) => r.navn === 'I alt')!;
    const kilde = { tittel: 'Nav: PST220 Mottakere av uføretrygd. Fylke og kommune. Antall og andel', url: `${NAVU}/uforetrygd`, data: url };
    const tot = { antall: iAltA.v, prosent: Math.round(iAltP.v * 10) / 10 };
    const merk = 'Andel av befolkningen 18–67 år. Tallene er fra Nav per september og kan avvike litt fra SSB sine årstall. Steder med eldre befolkning har flere uføre, så forskjellene skyldes delvis alder.';
    ufore.push({ id: 'fylke', navn: 'Fylke', aar: fA.aar, kilde, uttrekk: `Per september ${fA.aar}`, rader: slaa(fA, fP, (n) => /^\d{2} /.test(n)), rekkefolge: 'antall', maal: 'Andel av befolkningen 18–67 år', total: tot, merknad: merk });
    const kom = slaa(kA, kP, (n) => /^\d{4} /.test(n));
    const oslo = slaa(kA, kP, (n) => n === '03 Oslo - Oslove i alt');
    ufore.push({ id: 'kommune', navn: 'Kommune', aar: kA.aar, kilde, uttrekk: `Per september ${kA.aar}`, rader: [...oslo, ...kom], rekkefolge: 'antall', maal: 'Andel av befolkningen 18–67 år', total: tot, merknad: merk });
  }
  ufore.push(dim('uforegrad', 'Uføregrad', await ssb('11696', { Region: 'Hele landet', Kjonn: 'Begge kjønn', Alder: '18-67 år' }, 'Uforegrad', { utelat: ['Alle uføretrygdede'] }), 'fast',
    { merknad: 'Uføregraden er hvor mye av inntektsevnen som er tapt. Med gradert uføretrygd kan man jobbe ved siden av.' }));
  // Diagnose: Nav publiserer diagnosegrupper bare for unge (18–29 år)
  {
    const side = await (await hent(`${NAVU}/uforetrygd/diagnoser-uforetrygd`)).text();
    const href = side.match(/href="([^"]*Tabell%201_[^"]*diagnoser[^"]*\.xlsx)"/)?.[1];
    if (href) {
      const url = 'https://www.nav.no' + href;
      const dir = join(ROOT, 'data/raw'); mkdirSync(dir, { recursive: true });
      const fil = join(dir, 'nav-ufore-diagnoser.xlsx');
      writeFileSync(fil, Buffer.from(await (await hent(url)).arrayBuffer()));
      const r = readXlsx(fil);
      const head = r.find((x) => x[0] && String(x[0]).startsWith('Primærdiagnose'))!;
      const sist = head.length - 1 - [...head].reverse().findIndex((c) => typeof c === 'number');
      const blokk = r.slice(r.indexOf(head) + 1, r.findIndex((x, i) => i > r.indexOf(head) && x[0] && /^1\)/.test(String(x[0]))));
      const rader = blokk.filter((x) => x[0] && !String(x[0]).startsWith(' -') && !/^I ALT/.test(String(x[0])) && typeof x[sist] === 'number')
        .map((x) => ({ navn: String(x[0]).trim().replace(/\s*\d\)$/, ''), antall: x[sist] as number }));
      const iAlt = blokk.find((x) => /^I ALT/.test(String(x[0])));
      ufore.push({ id: 'diagnose', navn: 'Diagnose (18–29 år)', aar: String(head[sist]), kilde: { tittel: 'Nav: Mottakere av uføretrygd etter hoveddiagnose, kjønn og år. 18–29 år', url: `${NAVU}/uforetrygd/diagnoser-uforetrygd`, data: url },
        uttrekk: `Kvinner og menn 18–29 år, per desember ${head[sist]}`, rader, rekkefolge: 'antall', maal: null, total: iAlt ? { antall: iAlt[sist] as number } : null,
        merknad: 'Nav publiserer fordeling på hoveddiagnose bare for unge uføre (18–29 år). For alle aldre finnes det ikke en offentlig tabell.' });
    }
  }
}

// ---------- Arbeidsavklaringspenger ----------
const aap: Dim[] = [];
{
  const base = { Kjonn: 'Begge kjønn', Alder: '18-67 år' };
  aap.push(dim('kjonn', 'Kjønn', await ssb('13064', { Alder: base.Alder, UtdNivaa: 'Utdanningsnivå i alt' }, 'Kjonn', { utelat: ['Begge kjønn'] }), 'fast'));
  aap.push(dim('alder', 'Alder', await ssb('13064', { Kjonn: base.Kjonn, UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', { utelat: ['18-67 år'] }), 'fast'));
  aap.push(dim('utdanning', 'Utdanning', await ssb('13064', base, 'UtdNivaa', { utelat: ['Utdanningsnivå i alt'] }), 'fast'));
  aap.push(dim('landbakgrunn', 'Landbakgrunn', await ssb('13066', base, 'LandBakgr', { utelat: ['Innvandrere i alt'], navn: LAND }), 'fast'));
  aap.push(dim('innvandringsgrunn', 'Innvandringsgrunn', await ssb('13068', base, 'Innvandringsgrunn', { utelat: ['I alt'], navn: GRUNN }), 'fast'));
  aap.push(dim('fylke', 'Fylke', await ssb('13061', { Alder: '18-67 år' }, 'Region', { filter: (k) => nyFylke(k) }), 'antall'));
  aap.push(dim('kommune', 'Kommune', await ssb('13061', { Alder: '18-67 år' }, 'Region', { filter: (k) => nyKommune(k) }), 'antall'));
}

// Alderspensjon (kap. 2670): SSB har kjønn, alder, utdanning, fylke, landbakgrunn, pensjonsgrad og hvor mange som bor i utlandet.
const alders: Dim[] = [];
{
  const AP = '62 år eller eldre';
  alders.push(dim('kjonn', 'Kjønn', await ssb('11725', { Alder: AP, UtdNivaa: 'Utdanningsnivå i alt' }, 'Kjonn', { utelat: ['Begge kjønn'] }), 'fast'));
  alders.push(dim('alder', 'Alder', await ssb('11725', { Kjonn: 'Begge kjønn', UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', { utelat: [AP] }), 'fast',
    { merknad: 'Fra 62 år kan man ta ut alderspensjon hvis man har tjent opp nok. Fra 67 år får alle med botid i Norge minst garantipensjon. Andelen under 67 år viser hvor mange som tar ut pensjonen tidlig, ofte ved siden av arbeid.' }));
  alders.push(dim('utdanning', 'Utdanning', await ssb('11725', { Kjonn: 'Begge kjønn', Alder: AP }, 'UtdNivaa', { utelat: ['Utdanningsnivå i alt'] }), 'fast'));
  alders.push(dim('fylke', 'Fylke', await ssb('11724', { Kjonn: 'Begge kjønn', Alder: AP }, 'Region', { filter: (k) => nyFylke(k) }), 'antall',
    { merknad: 'Andel av befolkningen 62 år og eldre. Bare pensjonister som er registrert bosatt i Norge er fordelt på fylke.' }));
  alders.push(dim('bosetting', 'Bor i Norge eller utlandet', await ssb('11722', {}, 'Bosettingsstatus', { utelat: ['Bosettingsstatus i alt'], navn: { 'Registrert bosatt': 'Bosatt i Norge', 'Ikke registrert bosatt': 'Bor i utlandet' } }), 'fast',
    { merknad: 'Alderspensjon kan tas med til utlandet. «Bor i utlandet» er pensjonister som ikke er registrert bosatt i Norge. De andre inndelingene gjelder bare dem som bor i Norge.' }));
  alders.push(dim('landbakgrunn', 'Landbakgrunn (62–74 år)', await ssb('11744', { Kjonn: 'Begge kjønn', Alder: '62-74 år', PensjonsGrad: 'Alle pensjonsgrader' }, 'LandBakgr', { utelat: ['Innvandrere i alt'], navn: LAND }), 'fast',
    { merknad: 'SSB fordeler bare pensjonister fra 62 til 74 år etter landbakgrunn. Tallene er antall personer.' }));
  alders.push(dim('pensjonsgrad', 'Pensjonsgrad (62–74 år)', await ssb('11730', { Kjonn: 'Begge kjønn', Alder: '62-74 år' }, 'PensjonsGrad', { utelat: ['Alle pensjonsgrader'] }), 'fast',
    { merknad: 'Hvor stor del av pensjonen som tas ut. Med gradert uttak kan resten tas ut senere, og pensjonen blir da høyere per år.' }));
  // Nav: snitt utbetalt per år etter kjønn, fylke og bosted (PST020), og antall per kommune (PST011)
  const NAVP = 'https://www.nav.no/no/nav-og-samfunn/statistikk/pensjon-statistikk/alderspensjon';
  const side = await (await hent(NAVP)).text();
  const lenke = (kode: string) => { const h = side.match(new RegExp(`href="([^"]*${kode}[^"]*\\.xlsx)"`))?.[1]; if (!h) throw new Error(`Fant ikke Navs tabell ${kode}`); return 'https://www.nav.no' + h.replace(/&amp;/g, '&'); };
  const lagre = async (url: string, navn: string) => { const dir = join(ROOT, 'data/raw'); mkdirSync(dir, { recursive: true }); const f = join(dir, navn); writeFileSync(f, Buffer.from(await (await hent(url)).arrayBuffer())); return f; };
  {
    const url = lenke('PST020'), f = await lagre(url, 'nav-alderspensjon-belop.xlsx');
    const snittKilde = { tittel: 'Nav: PST020 Utbetalt alderspensjon. Kjønn, alder og fylke. Gjennomsnittlig årlig beløp', url: NAVP, data: url };
    // Hvert ark: en rad med årstall, så rader med navn og ett tall per år. Bruker siste år.
    const ark = (n: number) => { const r = readXlsx(f, n); const h = r.find((x) => x.filter((c) => typeof c === 'number' && c > 2000 && c < 2100).length > 3)!;
      const col = h.reduce((a: number, c, i) => (typeof c === 'number' && c > 2000 && c < 2100 ? i : a), -1);
      const navn = (x: (string | number | null)[]) => x.find((c) => typeof c === 'string') as string | undefined; // navnet står i ulik kolonne i hvert ark
      return { aar: String(h[col]), rader: r.filter((x) => typeof x[col] === 'number' && navn(x) && x !== h).map((x) => ({ navn: navn(x)!.trim(), v: x[col] as number })) }; };
    const kj = ark(3), fy = ark(4);
    // «Kjønn og alder» har «I alt» først for kvinner og så for menn
    const iAlt = kj.rader.filter((r) => r.navn === 'I alt').map((r) => r.v);
    if (iAlt.length !== 2) throw new Error('PST020: fant ikke snitt for kvinner og menn');
    const sett = (id: string, finn: (navn: string) => number | undefined) => { const d = alders.find((x) => x.id === id)!;
      for (const r of d.rader) (r as any).snitt = Math.round(finn(r.navn) ?? NaN) || null;
      Object.assign(d, { snittKilde, snittAar: kj.aar }); };
    sett('kjonn', (n) => (n === 'Kvinner' ? iAlt[0] : n === 'Menn' ? iAlt[1] : undefined));
    const del = (n: string) => n.split(' - ')[0].trim().toLowerCase();
    sett('fylke', (n) => fy.rader.find((r) => del(r.navn) === del(n))?.v);
    sett('bosetting', (n) => (n === 'Bor i utlandet' ? fy.rader.find((r) => r.navn === 'Utland')?.v : undefined));
    const land = fy.rader.find((r) => r.navn === 'I alt')!.v;
    for (const id of ['kjonn', 'fylke']) (alders.find((x) => x.id === id) as any).snittLand = Math.round(land);
    if (alders.find((x) => x.id === 'fylke')!.rader.some((r: any) => !r.snitt)) throw new Error('PST020: snitt mangler for et fylke');
  }
  {
    // Antall per kommune (september), og andel av folketallet 62 år og eldre 1. januar samme år (SSB 07459)
    const url = lenke('PST011'), f = await lagre(url, 'nav-alderspensjon-kommune.xlsx');
    const r = readXlsx(f, 2), h = r.find((x) => x.some((c) => c === 'Kommunenavn'))!;
    const col = h.reduce((a: number, c, i) => (typeof c === 'number' && c > 2000 ? i : a), -1), aar = String(h[col]);
    const kNr = h.findIndex((c) => c === 'Kommune-nummer'), kNavn = h.findIndex((c) => c === 'Kommunenavn');
    const rader = r.filter((x) => /^\d{4}$/.test(String(x[kNr] ?? '')) && typeof x[col] === 'number' && (x[col] as number) > 0).map((x) => ({ kode: String(x[kNr]), navn: String(x[kNavn]).trim(), antall: x[col] as number }));
    const b = await ssbKryss('07459', { Region: (c) => nyKommune(c), Kjonn: () => true, Alder: (c) => parseInt(c, 10) >= 62, ContentsCode: () => true }, aar);
    const bef = new Map<string, number>(); for (const x of b.rows) bef.set(x.kode.Region, (bef.get(x.kode.Region) ?? 0) + (x.v ?? 0));
    const kom = rader.filter((x) => bef.get(x.kode)).map((x) => ({ navn: x.navn, antall: x.antall, prosent: Math.round(x.antall / bef.get(x.kode)! * 1000) / 10 }));
    if (kom.length < 340) throw new Error(`PST011: bare ${kom.length} kommuner med folketall`);
    const sumA = kom.reduce((t, x) => t + x.antall, 0), sumB = rader.filter((x) => bef.get(x.kode)).reduce((t, x) => t + bef.get(x.kode)!, 0);
    alders.splice(alders.findIndex((d) => d.id === 'fylke') + 1, 0, { id: 'kommune', navn: 'Kommune', aar, kilde: { tittel: 'Nav: PST011 Antall alderspensjonister fordelt på kommune', url: NAVP, data: url },
      uttrekk: `Per september ${aar}`, rader: kom, rekkefolge: 'antall', maal: 'Andel av befolkningen 62 år og eldre (beregnet)', total: { antall: sumA, prosent: Math.round(sumA / sumB * 1000) / 10 },
      merknad: `Antall fra Nav per september ${aar}. Andelen er beregnet med folketallet 62 år og eldre 1. januar ${aar} (SSB 07459), så den kan avvike litt fra SSB sine egne andeler. Steder med mange eldre over 67 år har høyere andel, fordi nesten alle over 67 får alderspensjon.` } as any);
  }
  // Disse dekker en annen gruppe enn de andre (bare 62–74 år, eller også de som bor i utlandet), så totalen er summen av radene
  for (const d of alders) if (['bosetting', 'landbakgrunn', 'pensjonsgrad'].includes(d.id)) d.total = { antall: d.rader.reduce((a, r) => a + r.antall, 0), prosent: null };
}

// ---------- Kryss: fylke × alder × kjønn ----------
// Henter flere dimensjoner samtidig. Returnerer én rad per kombinasjon med etikettene.
async function ssbKryss(t: string, velg: Record<string, (kode: string, navn: string) => boolean>, aarOnske?: string) {
  const meta: any = await (await hent(`https://data.ssb.no/api/pxwebapi/v2/tables/${t}/metadata?lang=no`)).json();
  const dims = meta.dimension;
  const tider = Object.keys(dims.Tid.category.label); const aar = aarOnske && tider.includes(aarOnske) ? aarOnske : tider[tider.length - 1];
  const sortert = (d: string) => Object.keys(dims[d].category.label).sort((a, b) => dims[d].category.index[a] - dims[d].category.index[b]);
  const query = Object.entries(velg).map(([d, f]) => ({ code: d, selection: { filter: 'item', values: sortert(d).filter((k) => f(k, dims[d].category.label[k].trim())) } }));
  query.push({ code: 'Tid', selection: { filter: 'item', values: [aar] } });
  const d: any = await (await hent(`https://data.ssb.no/api/v0/no/table/${t}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, response: { format: 'json-stat2' } }) })).json();
  const keys: string[][] = d.id.map((i: string) => { const c = d.dimension[i].category; return Object.keys(c.index).sort((a, b) => c.index[a] - c.index[b]); });
  const rows: { kode: Record<string, string>; navn: Record<string, string>; v: number | null }[] = [];
  let i = 0;
  const walk = (l: number, acc: string[]) => {
    if (l === keys.length) { const kode = Object.fromEntries(d.id.map((id: string, j: number) => [id, acc[j]])); rows.push({ kode, navn: Object.fromEntries(d.id.map((id: string) => [id, String(d.dimension[id].category.label[kode[id]]).trim()])), v: d.value[i++] }); return; }
    for (const k of keys[l]) walk(l + 1, [...acc, k]);
  };
  walk(0, []);
  return { aar, rows, tittel: meta.label as string, kilde: { tittel: `SSB ${meta.label}`, url: `https://www.ssb.no/statbank/table/${t}`, data: `https://data.ssb.no/api/v0/no/table/${t}` } };
}
const KJONN = ['Begge kjønn', 'Kvinner', 'Menn'];
const fylkeNavn = (n: string) => n.split(' - ')[0];
type Kryss = { fylke: string; alder: string; kjonn: string; antall: number; prosent: number | null }[];
const kryssDim = (id: string, navn: string, k: { aar: string; kilde: Dim['kilde'] }, kryss: Kryss, uttrekk: string, maal: string | null, merknad: string): Dim & { kryss: { dims: string[]; rader: Kryss } } => ({
  id, navn, aar: k.aar, kilde: k.kilde, uttrekk, maal, rekkefolge: 'fast', merknad,
  rader: kryss.filter((r) => r.kjonn === 'Begge kjønn').map((r) => ({ navn: `${r.fylke}, ${r.alder}`, antall: r.antall, prosent: r.prosent })),
  kryss: { dims: ['fylke', 'alder', 'kjonn'], rader: kryss },
});
{
  // AAP: SSB 13058 har antall og prosent av befolkningen per fylke, kjønn og alder
  const k = await ssbKryss('13058', { Region: (c) => nyFylke(c), Kjonn: (_c, n) => KJONN.includes(n), Alder: (_c, n) => n !== '18-67 år', ContentsCode: () => true });
  const map = new Map<string, any>();
  for (const r of k.rows) {
    if (r.v == null) continue;
    const key = [r.kode.Region, r.kode.Kjonn, r.kode.Alder].join('|');
    const o = map.get(key) ?? map.set(key, { fylke: fylkeNavn(r.navn.Region), alder: r.navn.Alder, kjonn: r.navn.Kjonn, antall: 0, prosent: null }).get(key);
    if (/prosent/i.test(r.navn.ContentsCode)) o.prosent = r.v; else o.antall = r.v;
  }
  const kryss: Kryss = [...map.values()];
  aap.push(kryssDim('fylke-alder', 'Fylke og alder', k, kryss, `Fylke × alder × kjønn, ${k.aar}`, 'Andel av befolkningen i gruppen',
    'Kombinasjon av fylke, alder og kjønn. Velg et fylke for å se aldersgruppene.'));
}
// AAP: SSB 13061 har andel av befolkningen per kommune i tre aldersgrupper. Brukes bare til å aldersjustere
// kommunene i build-graph (vises ikke som egen dimensjon), så kommuner med mange unge eller eldre kan sammenlignes.
let aapKommuneAlder: { aar: string; kilde: Dim['kilde']; rader: { kommune: string; alder: string; antall: number; prosent: number | null }[] } | null = null;
{
  const k = await ssbKryss('13061', { Region: (c) => nyKommune(c), Alder: (_c, n) => n !== '18-67 år', ContentsCode: () => true });
  const map = new Map<string, any>();
  for (const r of k.rows) {
    if (r.v == null) continue;
    const key = `${r.kode.Region}|${r.kode.Alder}`;
    const o = map.get(key) ?? map.set(key, { kommune: r.navn.Region, alder: r.navn.Alder, antall: 0, prosent: null }).get(key);
    if (/prosent/i.test(r.navn.ContentsCode)) o.prosent = r.v; else o.antall = r.v;
  }
  aapKommuneAlder = { aar: k.aar, kilde: k.kilde, rader: [...map.values()].filter((r) => r.antall > 0 || r.prosent != null) };
  if (aapKommuneAlder.rader.length < 900) throw new Error('AAP kommune × alder: for få rader');
}
{
  // Uføretrygd: SSB 11696 har antall per fylke, kjønn og alder, men ikke andel av befolkningen.
  // Andelen beregnes med befolkningen 1. januar året etter (SSB 07459), samme aldersgrupper. Kontrolleres mot SSB sin egen landsandel.
  const k = await ssbKryss('11696', { Region: (c) => nyFylke(c) || c === '0', Kjonn: (_c, n) => KJONN.includes(n), Alder: () => true, Uforegrad: (_c, n) => n === 'Alle uføretrygdede', ContentsCode: (c) => c === 'UforetygdPers' });
  const nesteAar = String(Number(k.aar) + 1);
  const b = await ssbKryss('07459', { Region: (c) => nyFylke(c) || c === '0', Kjonn: () => true, Alder: (c) => Number(c) >= 18 && Number(c) <= 67, ContentsCode: () => true }, nesteAar);
  const gruppe = (alder: string) => { const m = alder.match(/(\d+)-(\d+)/)!; return [Number(m[1]), Number(m[2])]; };
  const bef = (region: string, kjonn: string, alder: string) => {
    const [lo, hi] = gruppe(alder);
    return b.rows.filter((r) => r.kode.Region === region && (kjonn === '0' || r.kode.Kjonn === kjonn) && Number(r.kode.Alder) >= lo && Number(r.kode.Alder) <= hi).reduce((a, r) => a + (r.v ?? 0), 0);
  };
  const kryss: Kryss = []; let landsandel = NaN;
  for (const r of k.rows) {
    if (r.v == null) continue;
    const p = bef(r.kode.Region, r.kode.Kjonn, r.navn.Alder);
    const prosent = p > 0 ? Math.round(r.v / p * 1000) / 10 : null;
    if (r.kode.Region === '0') { if (r.kode.Kjonn === '0' && r.navn.Alder === '18-67 år') landsandel = r.v / p * 100; continue; }
    if (r.navn.Alder === '18-67 år') continue;
    kryss.push({ fylke: fylkeNavn(r.navn.Region), alder: r.navn.Alder, kjonn: r.navn.Kjonn, antall: r.v, prosent });
  }
  // SSB oppgir 10,7 % for landet. Den beregnede andelen skal ligge nær.
  const ssbLand = (await ssb('11714', { Kjonn: 'Begge kjønn', UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', { filter: (_k, n) => n === '18-67 år' })).rader[0].prosent!;
  if (!(Math.abs(landsandel - ssbLand) < 0.4)) throw new Error(`Beregnet landsandel ${landsandel.toFixed(2)} avviker fra SSB ${ssbLand}`);
  ufore.push({ ...kryssDim('fylke-alder', 'Fylke og alder', { aar: k.aar, kilde: k.kilde }, kryss, `Fylke × alder × kjønn, alle uføregrader, ${k.aar}`, 'Andel av befolkningen i gruppen (beregnet)',
    `Antall fra SSB 11696. Andelen er beregnet med folketallet 1. januar ${nesteAar} (SSB 07459) for samme fylke, kjønn og alder. Beregnet slik blir landsandelen ${landsandel.toFixed(1).replace('.', ',')} %, mot ${String(ssbLand).replace('.', ',')} % hos SSB.`),
    kildeBef: { tittel: b.kilde.tittel, url: b.kilde.url, data: b.kilde.data } } as any);
}

// Uføretrygd per kommune finnes ikke etter alder. For å aldersjustere kommunene i build-graph (indirekte standardisering)
// trengs folketallet i hver kommune i de samme aldersgruppene som landstallene (SSB 07459, 1. januar året etter Navs tall).
let uforeKommuneBef: { aar: string; kilde: Dim['kilde']; grupper: string[]; kommuner: Record<string, number[]> } | null = null;
{
  const grupper = ufore.find((d) => d.id === 'alder')!.rader.map((r) => r.navn);
  const km = ufore.find((d) => d.id === 'kommune')!;
  const b = await ssbKryss('07459', { Region: (c) => nyKommune(c), Kjonn: () => true, Alder: (c) => Number(c) >= 18 && Number(c) <= 67, ContentsCode: () => true }, km.aar);
  const kommuner: Record<string, number[]> = {};
  for (const r of b.rows) {
    const g = grupper.findIndex((x) => { const m = x.match(/(\d+)-(\d+)/)!; return Number(r.kode.Alder) >= Number(m[1]) && Number(r.kode.Alder) <= Number(m[2]); });
    if (g < 0 || !r.v) continue;
    (kommuner[r.navn.Region] ??= grupper.map(() => 0))[g] += r.v;
  }
  // Navs og SSBs navn kan skille seg i rekkefølgen på samiske og norske navn (Evenes - Evenášši). Kobles på navnedelene.
  const deler = (n: string) => n.split(' - ').map((x) => x.trim().toLowerCase());
  const finn = (n: string) => kommuner[n] ?? Object.entries(kommuner).find(([k]) => deler(k).some((d) => deler(n).includes(d)))?.[1];
  for (const r of km.rader) { const v = finn(r.navn); if (v) kommuner[r.navn] = v; }
  const mangler = km.rader.filter((r) => !kommuner[r.navn]).map((r) => r.navn);
  if (mangler.length) throw new Error(`Folketall mangler for kommunene ${mangler.join(', ')}`);
  uforeKommuneBef = { aar: b.aar, kilde: { tittel: b.kilde.tittel, url: b.kilde.url, data: b.kilde.data }, grupper,
    kommuner: Object.fromEntries(km.rader.map((r) => [r.navn, kommuner[r.navn]])) };
}

// Totalen for hele landet, som referanse for «andel av befolkningen»
const total = async (t: string, fast: Record<string, string>, v: string, lab: string) => (await ssb(t, fast, v, { filter: (_k, n) => n === lab })).rader[0];
const uT = await total('11714', { Kjonn: 'Begge kjønn', UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', '18-67 år');
const apT = await total('11725', { Kjonn: 'Begge kjønn', UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', '62 år eller eldre');
const aT = await total('13064', { Kjonn: 'Begge kjønn', UtdNivaa: 'Utdanningsnivå i alt' }, 'Alder', '18-67 år');
for (const d of ufore) d.total ??= { antall: uT.antall, prosent: d.maal ? uT.prosent : null };
for (const d of aap) d.total ??= { antall: aT.antall, prosent: d.maal ? aT.prosent : null };
for (const d of alders) d.total ??= { antall: apT.antall, prosent: d.maal ? apT.prosent : null };

for (const [navn, L] of [['uføretrygd', ufore], ['AAP', aap], ['alderspensjon', alders]] as const) for (const d of L) if (d.rader.length < 2) throw new Error(`${navn}/${d.id}: for få rader`);
if (!(uT.antall > 300000)) throw new Error('Uventet få uføretrygdede');

writeFileSync(join(ROOT, 'data/seed/ytelse-dimensjoner.json'), JSON.stringify({
  hentet: new Date().toISOString().slice(0, 10),
  ytelser: [
    { node: 'post-2655-70', navn: 'Uføretrygd', hvem: 'uføretrygdede', dimensjoner: ufore, kommuneBef: uforeKommuneBef },
    { node: 'post-2651-70', navn: 'Arbeidsavklaringspenger', hvem: 'mottakere av AAP', dimensjoner: aap, kommuneAlder: aapKommuneAlder },
    { node: 'kap-2670', navn: 'Alderspensjon', hvem: 'alderspensjonister', dimensjoner: alders, fordel: false,
      fordelGrunn: 'Pengestrømmen deles ikke opp etter disse gruppene, fordi pensjonen per person varierer mye med tidligere inntekt og botid. Antall personer sier derfor lite om hvor mye av pengene hver gruppe får.' },
  ],
}, null, 1) + '\n');
console.log(`ytelse-dimensjoner.json: uføretrygd ${ufore.length} dimensjoner (${uT.antall} personer), AAP ${aap.length} (${aT.antall}), alderspensjon ${alders.length} (${apT.antall})`);

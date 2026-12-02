// Henter bistandsdata på avtalenivå, og neste ledd der det er offentlig. Se docs/bistand.md.
//  1. Norad, «Norsk bistand i tall»: alle utbetalinger siste år per avtale, land, partner og budsjettpost (NLOD).
//  2. Norad, avtaledetaljer: avtalt beløp, periode og utbetalinger per år for hver avtale.
//  3. OCHA, landbaserte humanitære fond (CBPF): Norges innskudd og hvilke organisasjoner fondene ga penger til.
//  4. IATI (via d-portal.org): aktiviteter der Norge står som giver, med gjennomførende organisasjoner.
//  5. Norfund: investeringsoversikten, hvilke selskaper og fond statens kapital er investert i.
// Resultatet lagres i data/seed/bistand/. Bygget (scripts/build-bistand.ts) kontrollerer summene.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';
import { readXlsx } from './xlsx.ts';
import { parseCsv } from './csv.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const API = 'https://apim-br-online-prod.azure-api.net/resultatportal-prod-api-dotnet';
const CBPF = 'https://cbpfapi.unocha.org/vo2/odata';
const UA = { 'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)' };
const DIR = join(ROOT, 'data/seed/bistand');
mkdirSync(DIR, { recursive: true });
const idag = new Date().toISOString().slice(0, 10);
const kun = process.argv.slice(2); // f.eks. «node scripts/fetch-bistand.ts norad ocha»
const skal = (s: string) => !kun.length || kun.includes(s);

async function get(url: string, tries = 4): Promise<Response> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.ok || r.status === 404 || r.status === 204) return r;
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (i >= tries - 1) throw new Error(`${url}: ${e}`);
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
  }
}

const objects = (rows: string[][]) => rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h.trim(), (r[i] ?? '').trim()])));

const meta: any = existsSync(join(DIR, 'meta.json')) ? JSON.parse(readFileSync(join(DIR, 'meta.json'), 'utf8')) : {};

// ---------- 1. Norad: utbetalinger per avtale ----------
let aar: number = meta.aar;
if (skal('norad')) {
  aar = (await (await get(`${API}/latestdatayear`)).json())[0].latest_historic_data_year;
  const url = `${API}/microdata?from_year=${aar}&to_year=${aar}&main_region_code=&country_iso_code=&agreement_partner_group_sid=&target_area_code=&chapter_code=&format=csv&language=no`;
  const buf = Buffer.from(await (await get(url)).arrayBuffer());
  // Norad leverer UTF-16 LE uten BOM.
  const txt = buf[1] === 0 ? buf.toString('utf16le') : buf.toString('utf8');
  const rows = objects(parseCsv(txt.replace(/^﻿/, '')));
  if (rows.length < 1000) throw new Error(`Norad: bare ${rows.length} rader`);
  const felt = ['agreement_number', 'agreement_title', 'agreement_partner', 'group_of_agreement_partner', 'implementing_partner',
    'main_sector', 'sub_sector', 'target_area', 'recipient_country', 'recipient_region', 'type_of_assistance', 'extending_agency',
    'budget_post_chapter', 'budget_post_post', 'disbursements_1000_nok'];
  for (const f of [...felt, 'description_of_agreement']) if (!(f in rows[0])) throw new Error(`Norad: mangler kolonnen ${f}`);
  const beskr: Record<string, string> = {};
  for (const r of rows) {
    const d = r.description_of_agreement.replace(/\s+/g, ' ').trim();
    const k = r.agreement_number;
    if (d && !beskr[k]) beskr[k] = d.length > 700 ? d.slice(0, 700).replace(/\s\S*$/, '') + ' …' : d;
  }
  writeFileSync(join(DIR, `norad-${aar}.json`), JSON.stringify({ felt, rader: rows.map((r) => felt.map((f) => r[f])), beskrivelse: beskr }));
  const sum = rows.reduce((s, r) => s + Number(r.disbursements_1000_nok || 0), 0);
  console.log(`Norad ${aar}: ${rows.length} rader, ${(sum / 1e6).toFixed(2)} mrd kr`);
  meta.aar = aar;
  meta.norad = { url: 'https://resultater.norad.no/detaljert-data', api: url, hentet: idag, rader: rows.length };
}

// ---------- 1b. Norads kodelister: engelsk → norsk for land, regioner, sektorer og partnergrupper ----------
if (skal('norad') || skal('koder')) {
  const ord: Record<string, string> = {};
  const iso: Record<string, string> = {};
  for (const e of ['regioncountrycode', 'sectorcode', 'partnercode', 'budgetcode']) {
    for (const lvl of [1, 2, 3]) {
      const r = await get(`${API}/${e}?level=${lvl}`);
      const t = await r.text();
      if (!t.startsWith('[')) continue;
      for (const x of JSON.parse(t)) {
        if (x.english && x.norwegian) ord[x.english.trim()] = x.norwegian.trim();
        if (e === 'regioncountrycode' && x.is_country === 1 && /^[a-z]{2}$/.test(x.code ?? '')) iso[x.english.trim()] = x.code.toUpperCase();
      }
    }
  }
  // Behold bare ord som faktisk brukes i datasettet.
  const d = JSON.parse(readFileSync(join(DIR, `norad-${aar}.json`), 'utf8'));
  const brukt = new Set<string>(d.rader.flatMap((r: string[]) => r.flatMap((c) => [c.trim(), c.replace(/^\d+ - /, '').trim()])));
  for (const k of Object.keys(ord)) if (!brukt.has(k)) delete ord[k];
  for (const k of Object.keys(iso)) if (!brukt.has(k)) delete iso[k];
  writeFileSync(join(DIR, 'iso.json'), JSON.stringify(iso, null, 1));
  writeFileSync(join(DIR, 'koder.json'), JSON.stringify(ord, null, 1));
  console.log(`Norad kodelister: ${Object.keys(ord).length} oversettelser`);
}

// ---------- 2. Norad: avtaledetaljer ----------
if (skal('avtaler')) {
  const d = JSON.parse(readFileSync(join(DIR, `norad-${aar}.json`), 'utf8'));
  const i = d.felt.indexOf('agreement_number');
  const nr = [...new Set<string>(d.rader.map((r: string[]) => r[i]))];
  // Underavtaler («-1», «-2» …) hører til en rammeavtale. Prøv først hele nummeret, så rammeavtalen.
  const ut: Record<string, any> = {};
  const hentEn = async (n: string) => {
    for (const k of [n, n.replace(/-\d+$/, '')]) {
      if (ut[k]) return k;
      const r = await get(`${API}/agreement?agreement_number=${encodeURIComponent(k)}`);
      const t = await r.text();
      if (!r.ok || !t.startsWith('{')) continue;
      const a = JSON.parse(t);
      ut[k] = { type: a.agreement_type, fra: a.agreement_period_from, til: a.agreement_period_to, avtalt: a.total_agreed_amount,
        totalt: a.sum_planned_and_disbursed_all_years, underavtaler: a.number_of_subframe_agreements ?? undefined,
        aar: Object.fromEntries((a.money ?? []).map((m: any) => [m.data_year, Math.round(m.money)])),
        partner: a.agreement_partner, tittel: a.agreement_title, oppdatert: a.updated_date?.slice(0, 10) };
      return k;
    }
    return null;
  };
  const kobling: Record<string, string> = {};
  let neste = 0, feil = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (neste < nr.length) {
      const n = nr[neste++];
      try { const k = await hentEn(n); if (k) kobling[n] = k; } catch { feil++; }
    }
  }));
  writeFileSync(join(DIR, 'avtaler.json'), JSON.stringify({ kobling, avtaler: ut }));
  console.log(`Norad avtaler: ${Object.keys(ut).length} avtaler for ${Object.keys(kobling).length}/${nr.length} avtalenumre (${feil} feil)`);
  if (Object.keys(kobling).length < nr.length * 0.8) throw new Error('For få avtaler fikk detaljer');
  meta.avtaler = { url: 'https://resultater.norad.no/', hentet: idag };
}

// ---------- 3. OCHA: landbaserte humanitære fond ----------
if (skal('ocha')) {
  const bidrag = objects(parseCsv(await (await get(`${CBPF}/ContributionTotal?$format=csv`)).text()));
  const fond = objects(parseCsv(await (await get(`${CBPF}/Poolfund?$format=csv`)).text()));
  const prosj = objects(parseCsv(await (await get(`${CBPF}/ProjectSummaryV2?$format=csv`)).text()));
  const typer = objects(parseCsv(await (await get(`${CBPF}/MstOrgType?$format=csv`)).text()));
  const adm = objects(parseCsv(await (await get(`${CBPF}/HFUManagementCost?$format=csv`)).text()));
  const typeNavn = Object.fromEntries(typer.map((t) => [t.OrgTypeId, t.OrgTypeNm]));
  const ut: Record<string, any> = {};
  const navnTilId = new Map(fond.map((f) => [f.PoolfundName, f.Id]));
  for (const b of bidrag.filter((b) => Number(b.FiscalYear) === aar)) {
    const id = navnTilId.get(b.PooledFundName);
    if (!id) continue;
    const f = (ut[id] ??= { navn: b.PooledFundName, land: b.PooledFundISO2Code, innbetalt_usd: 0, norge_usd: 0, norge_nok: 0, givere: 0, org: {}, adm_usd: 0 });
    f.innbetalt_usd += Number(b.PaidAmt || 0);
    f.givere++;
    if (b.GMSDonorName === 'Norway') { f.norge_usd += Number(b.PaidAmt || 0); if (/NOK/.test(b.PaidAmtLocalCurrency)) f.norge_nok += Number(b.PaidAmtLocal || 0); }
  }
  for (const p of prosj.filter((p) => Number(p.AllYr) === aar && ut[p.PFId])) {
    const o = (ut[p.PFId].org[p.OrgNm] ??= { type: typeNavn[p.OrgTypeId] ?? p.OrgTypeId, usd: 0, prosjekter: 0 });
    o.usd += Number(p.PrgBdg || 0); o.prosjekter++;
  }
  for (const a of adm.filter((a) => Number(a.Year) === aar && ut[a.PooledFundId])) ut[a.PooledFundId].adm_usd += Number(a.Budget || 0);
  for (const [id, f] of Object.entries<any>(ut)) {
    if (!f.norge_usd) { delete ut[id]; continue; }
    f.org = Object.entries<any>(f.org).map(([navn, o]) => ({ navn, ...o, usd: Math.round(o.usd) })).sort((a, b) => b.usd - a.usd);
    f.tildelt_usd = f.org.reduce((s: number, o: any) => s + o.usd, 0);
  }
  writeFileSync(join(DIR, `ocha-cbpf-${aar}.json`), JSON.stringify(ut));
  console.log(`OCHA CBPF ${aar}: ${Object.keys(ut).length} fond med norsk innskudd`);
  meta.ocha = { url: 'https://cbpf.data.unocha.org/', api: CBPF, hentet: idag };
}

// ---------- 4. IATI via d-portal: aktiviteter der Norge er giver ----------
if (skal('iati')) {
  const NORGE = `x.xson->>'@ref' IN ('XM-DAC-8','XM-DAC-8-1','XM-DAC-8-7','XM-DAC-8-4','NO-BRC-971277882')
    OR x.xson->'/narrative'->0->>'' ILIKE ANY (ARRAY['%norad%','%norway%','%norwegian ministry%','%norwegian agency%','%utenriksdepartementet%','%government of norway%'])`;
  const start = Math.floor(Date.UTC(aar, 0, 1) / 864e5), slutt = Math.floor(Date.UTC(aar, 11, 31) / 864e5);
  const sql = `WITH nor AS (SELECT DISTINCT x.aid, x.xson->>'@activity-id' AS fid FROM xson x
      WHERE x.root='/iati-activities/iati-activity/participating-org' AND x.xson->>'@role'='1' AND (${NORGE}))
    SELECT a.aid, a.reporting, a.title, a.spend, a.commitment, a.day_start, a.day_end,
      (SELECT string_agg(DISTINCT c.country_code, ',') FROM country c WHERE c.aid=a.aid) AS land,
      (SELECT string_agg(DISTINCT y.xson->'/narrative'->0->>'', ' | ') FROM xson y WHERE y.aid=a.aid AND y.root='/iati-activities/iati-activity/participating-org' AND y.xson->>'@role'='4') AS gjennomforer,
      (SELECT count(DISTINCT y.xson->'/narrative'->0->>'') FROM xson y WHERE y.aid=a.aid AND y.root='/iati-activities/iati-activity/participating-org' AND y.xson->>'@role'='1') AS givere,
      (SELECT string_agg(DISTINCT n.fid, ',') FROM nor n WHERE n.aid=a.aid) AS norsk_id
    FROM act a WHERE a.aid IN (SELECT aid FROM nor) AND (a.day_end IS NULL OR a.day_end >= ${start}) AND a.day_start <= ${slutt}`;
  const r = await get(`https://d-portal.org/q.json?sql=${encodeURIComponent(sql)}`);
  const rows = (await r.json()).rows as any[];
  if (!rows?.length) throw new Error('IATI: ingen rader');
  writeFileSync(join(DIR, `iati-${aar}.json`), JSON.stringify(rows.map((x) => ({
    id: x.aid, rapportor: x.reporting, tittel: x.title, usd: Math.round(x.spend || 0), land: x.land || '',
    gjennomforer: x.gjennomforer || '', givere: Number(x.givere) || 1, norskId: x.norsk_id || '' }))));
  console.log(`IATI ${aar}: ${rows.length} aktiviteter der Norge står som giver`);
  meta.iati = { url: 'https://d-portal.org/', hentet: idag };
}

// ---------- 1c. Tidligere år: utbetalinger per kapittel, post, partner og land (for utvikling over tid) ----------
if (skal('historikk')) {
  const ut: Record<string, (string | number)[][]> = {};
  for (let y = aar - 10; y < aar; y++) {
    const url = `${API}/microdata?from_year=${y}&to_year=${y}&main_region_code=&country_iso_code=&agreement_partner_group_sid=&target_area_code=&chapter_code=&format=csv&language=no`;
    const buf = Buffer.from(await (await get(url)).arrayBuffer());
    const rows = objects(parseCsv((buf[1] === 0 ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\uFEFF/, '')));
    const agg = new Map<string, (string | number)[]>();
    for (const r of rows) {
      const k = [r.budget_post_chapter, r.budget_post_post, r.agreement_partner, r.group_of_agreement_partner, r.recipient_country, r.target_area].join('|');
      const e = agg.get(k) ?? [r.budget_post_chapter, r.budget_post_post, r.agreement_partner, r.group_of_agreement_partner, r.recipient_country, r.target_area, 0];
      (e[6] as number) += Number(r.disbursements_1000_nok || 0); agg.set(k, e);
    }
    ut[y] = [...agg.values()].map((e) => [...e.slice(0, 6), Math.round((e[6] as number) * 1000)]);
    console.log(`Norad ${y}: ${rows.length} rader, ${(rows.reduce((t, r) => t + Number(r.disbursements_1000_nok || 0), 0) / 1e6).toFixed(2)} mrd kr`);
  }
  writeFileSync(join(DIR, 'historikk.json'), JSON.stringify({ felt: ['kapittel', 'post', 'partner', 'gruppe', 'land', 'omrade', 'kr'], aar: ut }));
  meta.historikk = { url: 'https://resultater.norad.no/detaljert-data', hentet: idag, aar: Object.keys(ut).map(Number) };
}

// ---------- 5. Norfund: investeringsoversikten (statens kapital videre til selskaper og fond) ----------
if (skal('norfund')) {
  const side = 'https://www.norfund.no/investment-overview/';
  const html = await (await get(side)).text();
  const url = /href="([^"]+Investment-Overview[^"]*\.xlsx)"/i.exec(html)?.[1];
  if (!url) throw new Error('Norfund: fant ikke regnearket');
  const tmp = join(mkdtempSync(join(tmpdir(), 'norfund-')), 'nf.xlsx');
  writeFileSync(tmp, Buffer.from(await (await get(url)).arrayBuffer()));
  const rows = readXlsx(tmp, 1), land = readXlsx(tmp, 2), klima = readXlsx(tmp, 3);
  const ix = (h: any[], n: string) => { const i = h.findIndex((x) => String(x ?? '').trim() === n); if (i < 0) throw new Error(`Norfund: mangler kolonnen ${n}`); return i; };
  const h = rows[0];
  const [cS, cI, cSe, cSu, cM, cD, cIn, cN, cX] = ['Status', 'Investee', 'Sector', 'Sub-Sector', 'Mandate', 'Committed Date', 'Instrument', 'Committment (NOK)', 'Invested (NOK) - Exits only'].map((n) => ix(h, n));
  const dato = (v: any) => (typeof v === 'number' ? new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) : null);
  const inv = new Map<string, any>();
  for (const r of rows.slice(1)) {
    if (!r[cI]) continue;
    const k = `${r[cI]}|${r[cD]}|${r[cIn]}`;
    const x = inv.get(k) ?? { navn: String(r[cI]).trim(), status: r[cS], sektor: r[cSe], under: r[cSu], mandat: r[cM], dato: dato(r[cD]), instrument: r[cIn], nok: 0, exit: 0 };
    x.nok += Number(r[cN] || 0); x.exit += Number(r[cX] || 0); inv.set(k, x);
  }
  const hl = land[0];
  const [lI, lA, lL] = ['Investee', 'Country share', 'Country of operations'].map((n) => ix(hl, n));
  const landPer: Record<string, Record<string, number>> = {};
  for (const r of land.slice(1)) if (r[lI] && r[lL]) { const m = (landPer[String(r[lI]).trim()] ??= {}); m[String(r[lL])] = Math.max(m[String(r[lL])] ?? 0, Number(r[lA] || 0)); }
  const beskr: Record<string, string> = {};
  for (const r of klima.slice(1)) if (r[1] && r[5]) beskr[String(r[1]).trim()] = String(r[5]).replace(/\s+/g, ' ').trim().slice(0, 500);
  const ut = [...inv.values()].map((x) => ({ ...x, nok: Math.round(x.nok), exit: Math.round(x.exit),
    land: Object.entries(landPer[x.navn] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, a]) => [l, Math.round(a * 1000) / 1000]) }));
  writeFileSync(join(DIR, 'norfund.json'), JSON.stringify({ url, side, investeringer: ut, beskrivelse: beskr }));
  console.log(`Norfund: ${ut.length} investeringer, ${ut.filter((x) => x.dato?.startsWith(String(aar))).length} forpliktet i ${aar}`);
  meta.norfund = { url: side, fil: url, hentet: idag };
}

writeFileSync(join(DIR, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');

// English summary for foreign press and readers: one static page (/en) with the key figures, a glossary of the
// Norwegian labels in the flow and the sources. Built from graph.json, so the numbers match the Norwegian site.
// The rest of the site is in Norwegian; browser translation works on it.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
const G = JSON.parse(readFileSync(join(DIST, 'data', 'graph.json'), 'utf8'));
const SITE = readFileSync(join(DIST, 'index.html'), 'utf8').match(/property="og:image" content="([^"]*\/)og\.png"/)?.[1];
if (!SITE) throw new Error('Site URL not found in og:image');
const BASE = new URL(SITE).pathname;
const AAR = G.meta.aar;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const bn = (x: number) => (x >= 1e11 ? Math.round(x / 1e9).toLocaleString('en-GB') : (x / 1e9).toLocaleString('en-GB', { maximumFractionDigits: 1 })) + ' bn';
const nok = (x: number) => 'NOK ' + Math.round(x).toLocaleString('en-GB');

const EN: Record<string, string> = {
  'inn-skatter': 'Taxes and duties', 'inn-petroleum': 'Oil and gas', 'inn-spu': 'Withdrawal from the oil fund', 'inn-annet': 'Interest, dividends and other',
  'inn-tilbakebetalinger': 'Repaid loans', 'inn-lan': 'Borrowing and cash reserves',
  'omrade-folketrygden': 'National Insurance Scheme (pensions, sick pay, disability, unemployment)', 'omrade-spu': 'Transfer to the oil fund (GPFG)',
  'omrade-kdd': 'Municipalities and regions', 'omrade-helse': 'Health and care (incl. hospitals)', 'omrade-statsbankene': 'State banks (lending)',
  'omrade-forsvar': 'Defence', 'omrade-finans': 'Finance and government debt', 'omrade-samferdsel': 'Transport', 'omrade-kunnskap': 'Education and research',
  'omrade-arbeid': 'Labour, welfare administration (NAV) and integration', 'omrade-justis': 'Justice and public security', 'omrade-utenriks': 'Foreign affairs and development aid',
  'omrade-bfd': 'Children and families', 'omrade-petroleum': "State's direct financial interest in petroleum (SDFI)", 'omrade-landbruk': 'Agriculture and food',
  'omrade-klima': 'Climate and environment', 'omrade-kultur': 'Culture and equality', 'omrade-dfd': 'Digitalisation and public administration',
  'omrade-nfd': 'Trade, industry and fisheries', 'omrade-energi': 'Energy', 'omrade-ymse': 'Miscellaneous', 'omrade-forvaltningsbedrifter': 'State-run enterprises',
  'omrade-statsstyre': 'Royal House, Government, Storting and Supreme Court',
};
const flyt: { fra: string; til: string; belop: number }[] = G.flyt;
const inn = flyt.filter((f) => f.til === 'statskassen').sort((a, b) => b.belop - a.belop);
const ut = flyt.filter((f) => f.fra === 'statskassen').sort((a, b) => b.belop - a.belop);
for (const f of [...inn, ...ut]) { const id = f.til === 'statskassen' ? f.fra : f.til; if (!EN[id]) throw new Error(`Missing English name for ${id}`); }
const folk = Object.values<any>(G.noder).filter((x) => x.orgType === 'kommune' && x.kommune?.innbyggere).reduce((s, x) => s + x.kommune.innbyggere, 0);
if (folk < 5e6) throw new Error('Population looks wrong');
const forbruk = G.meta.forbruk;
const rad = (id: string, v: number, note = '') => `<tr><td>${esc(EN[id])}<div class="no">${esc(G.noder[id].kort ?? G.noder[id].navn)}</div></td><td class="num">${bn(v)}</td><td class="num">${note}</td></tr>`;
const saldert = G.kilder.saldert;
const ORD: [string, string][] = [
  ['Følg pengene', 'Follow the money (the flow diagram)'], ['Statskassen', 'The Treasury: all central government income and expenditure'],
  ['Saldert budsjett / vedtatt budsjett', 'The budget as adopted by the Storting (parliament), including changes made in December'],
  ['Kapittel, post', 'Budget chapter (usually one agency or scheme) and item (what the money is for)'], ['Folketrygden', 'The National Insurance Scheme'],
  ['Uttak fra oljefondet', 'Withdrawal from the Government Pension Fund Global, which covers the non-oil budget deficit'],
  ['Handlingsregelen', 'The fiscal rule: withdrawals should over time match the expected real return of the fund, about 3 %'],
  ['Effektivitet og avvik', 'Efficiency and deviations: findings from the Office of the Auditor General and others, ranked by a fixed rule'],
  ['Signal (orange dot)', 'Something an auditor or public document has flagged as worth a closer look. It is a question, not a verdict'],
  ['Hva betyr dette for deg?', 'What does this mean for you: enter your salary or tax to see your share of each item in bold'], ['mrd / mill', 'billion / million (NOK)'],
];
// Next year's budget: the government's proposal and the parties' alternatives in the Finance Committee's recommendation
// (data/seed/rammevedtak.json, the same data as the Norwegian page). Net figures: spending minus income per framework area.
const RV_FIL = join(import.meta.dirname, '..', 'data', 'seed', 'rammevedtak.json');
const RV = existsSync(RV_FIL) ? JSON.parse(readFileSync(RV_FIL, 'utf8')) : null;
const PARTI: Record<string, string> = { 'A, SV (subsidiært), Sp og R': 'Labour, Centre Party and Red (Socialist Left as fallback)', FrP: 'Progress Party', H: 'Conservative Party', SV: 'Socialist Left Party', MDG: 'Green Party', KrF: 'Christian Democratic Party', V: 'Liberal Party' };
const OMR: Record<number, string> = { 1: 'Public administration', 2: 'Family, consumer affairs, church and religious communities', 3: 'Culture and equality', 4: 'Foreign affairs', 5: 'Justice', 6: 'Immigration, regional development and housing', 7: 'Labour and social affairs', 8: 'Defence', 9: 'Trade and industry', 10: 'Fisheries', 11: 'Agriculture', 12: 'Oil and energy', 13: 'Environment', 14: 'Scrutiny and constitution', 15: 'Health', 16: 'Education and research', 17: 'Transport', 18: 'Block grants to local government', 19: 'Unforeseen expenditure and income', 20: 'Storting, financial administration etc.', 21: 'Taxes and duties', 22: 'Dividends etc.' };
const datoEn = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const sgn = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + bn(Math.abs(x));
let neste = '';
if (RV && RV.aar === AAR + 1 && RV.sum && RV.omrader?.length === 22) {
  for (const p of RV.partier) if (!PARTI[p]) throw new Error(`Missing English name for party ${p}`);
  for (const o of RV.omrader) if (!OMR[o.nr]) throw new Error(`Missing English name for area ${o.nr}`);
  const b = RV.behandling, idag = new Date().toISOString().slice(0, 10);
  // The page is static, so a small script switches to the past tense once the vote date has passed
  const status = b?.plenum ? (b.plenum > idag ? ` <span data-plenum="${esc(b.plenum)}" data-etter="The Storting voted on the framework on ${esc(datoEn(b.plenum))}.">The Storting is scheduled to vote on the framework on ${datoEn(b.plenum)}.</span><script>document.querySelectorAll('[data-plenum]').forEach(function(e){if(new Date().toISOString().slice(0,10)>=e.dataset.plenum)e.textContent=e.dataset.etter})</script>` : ` The Storting voted on the framework on ${datoEn(b.plenum)}.`) : '';
  const storst = (p: string, tegn: 1 | -1) => { const o = [...RV.omrader].map((o: any) => ({ o, d: o.partier[p] - o.regjeringen })).filter((x) => x.d * tegn > 0).sort((a, c) => (c.d - a.d) * tegn)[0]; if (!o) return '–';
    // Income areas: a higher net figure means less income, so say it in words
    if (o.o.nr === 21) return `${o.d > 0 ? 'Lower' : 'Higher'} taxes and duties, ${bn(Math.abs(o.d))}`;
    if (o.o.nr === 22) return `${o.d > 0 ? 'Lower' : 'Higher'} dividends, ${bn(Math.abs(o.d))}`;
    return `${esc(OMR[o.o.nr])} ${sgn(o.d)}`; };
  neste = `<h2>The ${RV.aar} budget: the government's proposal and the alternatives</h2>
<p>The Finance Committee${b?.avgitt ? ` delivered its recommendation on ${datoEn(b.avgitt)}` : ' has delivered its recommendation'}.${status} First the Storting fixes a net amount for each of 22 framework areas, then the standing committees divide the money within each area. The rest of this summary is the adopted budget for ${AAR}.</p>
<div class="sc"><table><thead><tr><th>Proposal</th><th class="num">Net, before oil fund</th><th class="num">vs government</th><th>Largest change that adds to net spending</th><th>Largest change that reduces it</th></tr></thead><tbody>
<tr><td>Government</td><td class="num">${sgn(RV.sum.regjeringen)}</td><td></td><td></td><td></td></tr>
${RV.partier.map((p: string) => `<tr><td>${esc(PARTI[p])}<div class="no">${esc(p)}</div></td><td class="num">${sgn(RV.sum.partier[p])}</td><td class="num">${sgn(RV.sum.partier[p] - RV.sum.regjeringen)}</td><td>${storst(p, 1)}</td><td>${storst(p, -1)}</td></tr>`).join('')}
</tbody></table></div>
<p class="small">Net figures: spending minus income, before lending and transfers to and from the oil fund. A positive difference means the party proposes more net spending (or less income) than the government; a negative difference means less. Source: <a href="${esc(RV.kilde.url)}" rel="noopener">${esc(RV.kilde.tittel)}</a>, retrieved ${esc(RV.kilde.hentet)}. Full table by area on the <a href="${BASE}#/data" hreflang="nb">Norwegian page</a>.</p>
`;
}
const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${BASE}"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Where do Norway's taxes go? – Skatteflyt</title>
<meta name="description" content="Norway's central government budget for ${AAR}, from income to agencies and projects, with sources for every number.">
<meta property="og:title" content="Where do Norway's taxes go?"><meta property="og:description" content="Norway's state budget for ${AAR}: NOK ${bn(G.meta.total)} in total. Every number has a source.">
<meta property="og:image" content="${SITE}og.png"><meta property="og:url" content="${SITE}en"><link rel="alternate" hreflang="nb" href="${SITE}">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b1726);--ink:light-dark(#10223a,#e8f1f8);--mut:light-dark(#4b5d73,#9fb3c8);--line:light-dark(#dfe6ee,#24405e);--a:light-dark(#0b5cad,#8cc4ff)}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 48px}a{color:var(--a)}h1{font-size:28px;line-height:1.2;margin:8px 0 12px}h2{font-size:20px;margin:32px 0 8px}
.lead{font-size:18px}.no{font-size:13px;color:var(--mut)}table{width:100%;border-collapse:collapse;font-size:15px}td,th{padding:7px 4px;border-bottom:1px solid var(--line);vertical-align:top;text-align:left}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.small{font-size:14px;color:var(--mut)}dt{font-weight:600;margin-top:10px}dd{margin:2px 0 0}
.sc{overflow-x:auto}.sc td:nth-child(n+4){min-width:150px}
.btn{display:inline-block;margin:6px 0;padding:10px 14px;border:1px solid var(--line);border-radius:8px;text-decoration:none;font-weight:600}
</style></head><body><main>
<p class="small"><a href="${BASE}" hreflang="nb">Skatteflyt</a> · English summary · <a href="${BASE}" hreflang="nb">Norsk</a></p>
<h1>Where do Norway's taxes go?</h1>
<p class="lead">Skatteflyt shows Norway's whole central government budget for ${AAR}, as adopted by the Storting, from where the money comes from to the agencies, municipalities, companies and projects that receive it. Every number links to its source. The site itself is in Norwegian, and your browser's translate function works on it.</p>
<p><a class="btn" href="${BASE}" hreflang="nb">Open the flow diagram (Norwegian) ›</a></p>
<h2>Key figures for ${AAR}</h2>
<ul>
<li>Total central government expenditure: <b>NOK ${bn(G.meta.total)}</b>. This includes NOK ${bn(ut.find((f) => f.til === 'omrade-spu')!.belop)} transferred to the oil fund and NOK ${bn(ut.find((f) => f.til === 'omrade-statsbankene')!.belop)} in loans from state banks, which are savings and lending, not spending.</li>
<li>Spending excluding the oil fund and lending: <b>NOK ${bn(forbruk)}</b>, or about <b>${nok(Math.round(forbruk / folk / 1000) * 1000)}</b> per inhabitant (${folk.toLocaleString('en-GB')} inhabitants).</li>
<li>The largest item is the National Insurance Scheme, NOK ${bn(ut[0].belop)}: ${Math.round((ut[0].belop / forbruk) * 100)} % of spending.</li>
<li>NOK ${bn(inn.find((f) => f.fra === 'inn-spu')!.belop)} is withdrawn from the oil fund to cover the non-oil deficit.</li>
</ul>
${neste}<h2>Where the money comes from</h2>
<table><thead><tr><th>Income</th><th class="num">NOK</th><td></td></tr></thead><tbody>${inn.map((f) => rad(f.fra, f.belop)).join('')}</tbody></table>
<h2>Where the money goes</h2>
<table><thead><tr><th>Area</th><th class="num">NOK</th><th class="num">Share of spending</th></tr></thead><tbody>${ut.map((f) => rad(f.til, f.belop, G.noder[f.til].ikkeForbruk ? 'saving / lending' : Math.round((f.belop / forbruk) * 1000) / 10 + ' %')).join('')}</tbody></table>
<p class="small">Grouped by ministry, as in the budget. The Norwegian name is shown under each English one, so you can find it in the flow diagram.</p>
<h2>Norwegian words you will meet</h2>
<dl>${ORD.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
<h2>Method and sources</h2>
<p>The budget figures are read from <a href="${esc(saldert.url)}" rel="noopener">${esc(saldert.tittel)}</a> (the Storting). Every chapter is checked against its ministry total, and every link in the flow passes on exactly what it receives. Recipients, contracts and audit findings come from public registers and reports, each with its own link on the Norwegian pages. Nothing is labelled waste: a flagged item is a question for a closer look.</p>
<p class="small">The data and code are open: <a href="https://github.com/mjansrud/tax-tracker" rel="noopener">github.com/mjansrud/tax-tracker</a>. Figures in Norwegian kroner, not adjusted for inflation. Built ${new Date(G.meta.generert).toISOString().slice(0, 10)}.</p>
</main></body></html>
`;
mkdirSync(join(DIST, 'en'), { recursive: true });
writeFileSync(join(DIST, 'en', 'index.html'), body);
writeFileSync(join(DIST, 'en.html'), body);
console.log(`en: English summary (${inn.length} income lines, ${ut.length} areas, ${folk.toLocaleString('en-GB')} inhabitants)`);

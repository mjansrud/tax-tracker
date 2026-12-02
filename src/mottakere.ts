// Mottakerprofiler: alt det offentlige har gitt én mottaker (org.nr.), regnskapet fra Brønnøysund, lederlønn og
// nøkkeltall sammenlignet med like aktører. Data bygges av scripts/build-mottakere.ts til public/data/mottakere/.
// Profilen vises nederst i pengestrømmen (#o-<orgnr>), og oversikten ligger på siden «Effektivitet og avvik».
import { fmtKr, esc, kr } from './format.ts';
/** Plassering blant like aktører: «høyere enn 70 %», eller «lavere enn 93 %» når tallet er lavt (lettere å lese enn «høyere enn 7 %»). */
const sml = (p: number) => (p >= 50 ? `høyere enn ${p}\u00a0%` : `lavere enn ${100 - p}\u00a0%`);
const stor = (t: string) => t[0].toUpperCase() + t.slice(1);

export interface Regel { id: string; tittel: string; regel: string; forbehold: string }
export interface Meta {
  generert: string; brreg: string | null; antall: number; medRegnskap: number; medLeder: number;
  kilder: Record<string, { tittel: string; url: string; data?: string; beregning?: string; hentet?: string }>;
  naering: Record<string, string>; peer: Record<string, Record<string, { n: number; p10: number; median: number; p90: number }>>;
  regler: Regel[]; metode: Record<string, string>;
}
export interface Under { a?: [string, string, number][]; ar?: [number, number]; aAar?: number | null; k?: [string, string, number][]; kr?: [number, number]; kFra?: string | null }
export interface Indeks { meta: Meta; felt: string[]; noder: Record<string, string>; under: Record<string, Under>; rader: any[][] }
export interface Rad { slug: string; orgnr: string; navn: string; nace: string | null; kommune: string | null; form: string | null; aarSum: number; aarAar: number | null;
  kontrakt: number; skatt: number; inntekter: number | null; regnAar: number | null; ansatte: number | null; margin: number | null; marginPct: number | null;
  lonnPerAnsatt: number | null; lonnPct: number | null; offAndel: number | null; kontraktAndel: number | null; lederMotSnitt: number | null; leder: number | null; avvik: string; status: string | null }
type Ind = { v: number; peer?: { n: number; median: number; pct: number; gruppe: string } };
export interface Strom { type: string; art: 'aar' | 'kontrakt' | 'skatt'; fra: string; node?: string | null; aar: number | null; fraPeriode?: string; belop: number; antall?: number;
  beregnet?: boolean; delt?: number; ettTilbud?: number; utenKonk?: number; kilde: string; merknad?: string }
export interface Profil { slug?: string; orgnr: string; navn: string; form: string | null; formNavn: string | null; nace: string | null; naceNavn: string | null; sektor: string | null;
  kommune: string | null; ansatte: number | null; stiftet: string | null; status: string | null; s: Strom[];
  sum: { aar: Record<string, number>; kontrakt: number; kontraktDelt: number; kontraktFra: string | null; skatt: number };
  prosjekter: { id: string; navn: string; belop: number | null; kontrakt: string }[];
  r: { aar: number; type: string; valuta: string; inntekter: number | null; kostnader: number | null; lonn: number | null; driftsresultat: number | null; aarsresultat: number | null;
    egenkapital: number | null; eiendeler: number | null; smaa: boolean; ikkeRevidert: boolean; journalnr: string }[] | null;
  dfo: { navn: string; node: string | null; aar: Record<string, { drift: number; lonn: number; konsulenter: number; ikt?: number; vikarer?: number }> } | null;
  ledere: { rolle: string; navn: string; aar: number; helaar: boolean; total: number; fast: number | null; topp: boolean; url: string; kildeTekst?: string; merknad?: string }[];
  ind: Record<string, Ind>; merk: string[]; avvik: string[];
  /** Aktivitetsregnskap for ideelle organisasjoner, lest fra årsregnskapet */
  ideell?: { aar: number; url: string; side: number; felt: Record<string, number>; poster?: [string, number][] } | null }

const base = (p: string) => new URL(`data/mottakere/${p}`, document.baseURI);
let indeks: Promise<Indeks> | null = null;
const deler = new Map<string, Promise<Record<string, Profil>>>();
export const lastIndeks = () => (indeks ??= fetch(base('indeks.json')).then((r) => { if (!r.ok) throw new Error('Fant ikke mottakerregisteret'); return r.json(); }));
export async function lastProfil(orgnr: string): Promise<Profil | null> {
  if (!/^\d{9}$/.test(orgnr)) return null;
  const k = orgnr.slice(-2);
  if (!deler.has(k)) deler.set(k, fetch(base(`${k}.json`)).then((r) => (r.ok ? r.json() : {})));
  return (await deler.get(k)!)[orgnr] ?? null;
}
/** Mottakerne under en node (leverandører, tilskudds- og støttemottakere) som ikke er ledd i budsjettstrømmen */
export const underNode = async (id: string) => (await lastIndeks()).under?.[id] ?? null;
/** Org.nr. for en node i pengestrømmen (helseforetak, universiteter, kommuner, selskaper) når mottakeren har en profil */
export const orgnrForNode = async (id: string) => (await lastIndeks()).noder[id] ?? null;
export function rader(I: Indeks): Rad[] { return I.rader.map((r) => Object.fromEntries(I.felt.map((f, i) => [f, r[i]])) as unknown as Rad); }

const brreg = (orgnr: string) => `https://virksomhet.brreg.no/nb/oppslag/enheter/${orgnr}`;
const rrApi = (orgnr: string) => `https://data.brreg.no/regnskapsregisteret/regnskap/${orgnr}`;
const p1 = (x: number) => `${(x * 100).toLocaleString('nb-NO', { maximumFractionDigits: Math.abs(x) < 0.1 ? 1 : 0 })} %`;
const ganger = (x: number) => `${x.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} ganger`;
const TYPE: Record<string, string> = { bevilgning: 'Bevilgning eller andel av en budsjettpost', tilskudd: 'Tilskudd', bistand: 'Bistand (Norad, utbetalt)', stotte: 'Støtte (Støtteregisteret)', skattefordel: 'Skattefordel', 'kontrakt-stat': 'Kontrakter med staten', 'kontrakt-kommune': 'Kontrakter med kommuner og fylkeskommuner' };

/** Plassering i gruppen som en liten skala, med teksten ved siden av */
function skala(i: Ind | undefined, fmt: (x: number) => string, meta: Meta): string {
  if (!i?.peer) return '';
  const g = i.peer.gruppe; const navn = g.startsWith('2:') ? meta.naering[g.slice(2)] : `næringskoder som begynner på ${g.slice(2)}`;
  if (g === 'ideelle') return `<div class="pskala" title="Plassering blant ${i.peer.n} ideelle organisasjoner"><i style="left:${Math.max(0, Math.min(100, i.peer.pct))}%"></i></div>
    <div class="sure">${stor(sml(i.peer.pct))} av ${i.peer.n} ideelle organisasjoner med aktivitetsregnskap. Median ${fmt(i.peer.median)}.</div>`;
  return `<div class="pskala" title="Plassering blant ${i.peer.n} mottakere i samme næring"><i style="left:${Math.max(0, Math.min(100, i.peer.pct))}%"></i></div>
    <div class="sure">${stor(sml(i.peer.pct))} av ${i.peer.n} mottakere i samme næring (${esc(navn ?? g)}). Median ${fmt(i.peer.median)}.</div>`;
}

function nokkeltall(label: string, verdi: string, under: string, regnet: string): string {
  return `<div class="nk"><div class="nkl">${label}</div><div class="nkv">${verdi}</div>${under}<details><summary>Slik er det regnet</summary><div class="sure">${regnet}</div></details></div>`;
}

export function profilHtml(p: Profil, meta: Meta, kildeUrl: (k: string) => string): string {
  const r = (p.r ?? []).filter((x) => x.type === 'selskap' && x.valuta === 'NOK');
  const s0 = r[0];
  const rrLenke = `<a href="${brreg(p.orgnr)}" rel="noopener">Regnskapsregisteret</a> (<a href="${rrApi(p.orgnr)}" rel="noopener">rådata</a>)`;
  const år = Object.keys(p.sum.aar).map(Number).sort((a, b) => b - a);
  const avvik = meta.regler.filter((x) => p.avvik.includes(x.id));
  const top = p.ledere.find((l) => l.topp && l.helaar) ?? p.ledere.find((l) => l.topp);
  const nk: string[] = [];
  if (s0?.inntekter != null) nk.push(nokkeltall(`Driftsinntekter ${s0.aar}`, fmtKr(s0.inntekter), p.ind.vekst ? `<div class="sure">${p.ind.vekst.v >= 0 ? '+' : ''}${p1(p.ind.vekst.v)} per år siden ${r[r.length - 1].aar}</div>` : '',
    `Sum driftsinntekter i selskapsregnskapet for ${s0.aar}: ${kr(s0.inntekter)}. Kilde: ${rrLenke}, journalnr. ${esc(s0.journalnr)}.`));
  if (p.ind.margin && s0) nk.push(nokkeltall('Driftsmargin', p1(p.ind.margin.v), skala(p.ind.margin, p1, meta),
    `${esc(meta.metode.margin)} ${kr(s0.driftsresultat!)} / ${kr(s0.inntekter!)} = ${p1(p.ind.margin.v)}.${p.ind.margin3 ? ` Snitt for de siste årene: ${p1(p.ind.margin3.v)}.` : ''} ${esc(meta.metode.peer)}`));
  if (p.ind.offAndel && s0) { const o = p.merk.find((m) => m.startsWith('offAndel:')); const oår = o ? Number(o.split(':')[1]) : s0.aar;
    nk.push(nokkeltall('Offentlige penger av inntektene', p.ind.offAndel.v > 1.5 ? 'over 150 %' : p1(p.ind.offAndel.v), p.ind.offAndel.v > 1 ? '<div class="sure warn">Mer enn inntektene: pengene videreformidles, forvaltes for staten eller gjelder ulike år.</div>' : '',
      `${esc(meta.metode.offAndel)} ${kr(p.sum.aar[oår])} (${oår}) / ${kr(s0.inntekter!)} (${s0.aar}).${o ? ` Tilskudd og bevilgninger er fra ${oår}, regnskapet fra ${s0.aar}.` : ''}`)); }
  const id = p.ideell; const idf = id?.felt;
  const idKilde = id ? `Kilde: <a href="${esc(id.url)}" rel="noopener">årsregnskapet for ${id.aar}</a>, side ${id.side} (Brønnøysundregistrenes oppstilling).` : '';
  if (id && idf && p.ind.adminAndel) nk.push(nokkeltall(`Administrasjon ${id.aar}`, p1(p.ind.adminAndel.v), skala(p.ind.adminAndel, p1, meta),
    `${esc(meta.metode.adminAndel)} ${kr(idf.administrasjon)} / ${kr(idf.sumForbrukt)} = ${p1(p.ind.adminAndel.v)}. ${idKilde} ${esc(meta.metode.ideelle ?? '')}`));
  if (id && idf && p.ind.anskaffelseAndel) nk.push(nokkeltall('Kostnad for å skaffe midler', p1(p.ind.anskaffelseAndel.v), skala(p.ind.anskaffelseAndel, p1, meta),
    `${esc(meta.metode.anskaffelseAndel)} ${kr(idf.kostAnskaffelse)} / ${kr(idf.sumForbrukt)} = ${p1(p.ind.anskaffelseAndel.v)}. ${idKilde}`));
  if (id && idf && p.ind.offAndel && !s0) { const o = p.merk.find((m) => m.startsWith('offAndel:')); const oår = o ? Number(o.split(':')[1]) : id.aar;
    nk.push(nokkeltall('Statens penger av inntektene', p.ind.offAndel.v > 1.5 ? 'over 150 %' : p1(p.ind.offAndel.v), p.ind.offAndel.v > 1 ? '<div class="sure warn">Mer enn inntektene: pengene gjelder ulike år eller går gjennom andre.</div>' : '',
      `Tilskudd, støtte og bevilgninger i strømmene under (${oår}) delt på sum anskaffede midler i aktivitetsregnskapet (${id.aar}): ${kr(p.sum.aar[oår])} / ${kr(idf.sumAnskaffet)}. I regnskapet står offentlige tilskudd (fra stat, kommuner og internasjonale givere) på ${kr(idf.offentligeTilskudd ?? 0)}. ${idKilde}`)); }
  if (p.ind.kontraktAndel && s0 && p.sum.kontraktFra) nk.push(nokkeltall('Kontrakter per år mot inntektene', p1(p.ind.kontraktAndel.v), '<div class="sure">Grovt anslag, se utregningen</div>',
    `${esc(meta.metode.kontraktAndel)} ${kr(p.sum.kontrakt)} siden ${esc(p.sum.kontraktFra)}, delt på antall år og på ${kr(s0.inntekter!)}.`));
  if (p.ansatte != null) nk.push(nokkeltall('Ansatte', p.ansatte.toLocaleString('nb-NO'), '', `Antall ansatte i Enhetsregisteret for den juridiske enheten (for konsern bare morselskapet). Kilde: <a href="${brreg(p.orgnr)}" rel="noopener">Enhetsregisteret</a>.`));
  if (p.ind.lonnPerAnsatt && s0) nk.push(nokkeltall('Lønnskostnad per ansatt', fmtKr(p.ind.lonnPerAnsatt.v), skala(p.ind.lonnPerAnsatt, fmtKr, meta),
    `${esc(meta.metode.lonnPerAnsatt)} ${kr(s0.lonn!)} / ${p.ansatte} = ${kr(p.ind.lonnPerAnsatt.v)}.`));
  if (top) nk.push(nokkeltall(`Toppleder ${top.aar}`, fmtKr(top.total), p.ind.lederMotSnitt ? `<div class="sure">${ganger(p.ind.lederMotSnitt.v)} lønnskostnaden per ansatt</div>` : '',
    `${esc(top.rolle)} ${esc(top.navn)}: samlet godtgjørelse ${kr(top.total)}${top.helaar ? '' : ' (deler av året)'}. Kilde: <a href="${esc(top.url)}" rel="noopener">${esc(top.kildeTekst ?? 'årsrapport eller lederlønnsrapport')}</a>.${top.merknad ? ` ${esc(top.merknad)}` : ''}${p.ind.lederMotSnitt ? ` ${esc(meta.metode.lederMotSnitt)} ${kr(top.total)} / ${kr(p.ind.lonnPerAnsatt!.v)} = ${ganger(p.ind.lederMotSnitt.v)}.` : ''}`));

  const grupper = new Map<string, Strom[]>();
  for (const s of p.s) (grupper.get(s.type) ?? grupper.set(s.type, []).get(s.type)!).push(s);
  const strom = (s: Strom) => `<li><span style="flex:1;color:inherit;white-space:normal">${s.node ? `<button data-go="${esc(s.node)}">${esc(s.fra)}</button>` : esc(s.fra)}
    <div class="sure">${s.art === 'kontrakt' ? `${s.antall ?? 0} ${s.antall === 1 ? 'kontrakt' : 'kontrakter'} siden ${esc(s.fraPeriode ?? '')}${s.delt ? `, pluss delte rammeavtaler på ${fmtKr(s.delt)}` : ''}${(s.ettTilbud ?? 0) + (s.utenKonk ?? 0) ? `. ${s.ettTilbud ? `${s.ettTilbud} med ett tilbud` : ''}${s.ettTilbud && s.utenKonk ? ', ' : ''}${s.utenKonk ? `${s.utenKonk} uten konkurranse` : ''}` : ''}` : `${s.aar ?? ''}${s.beregnet ? ', beregnet andel' : ''}${s.antall && s.antall > 1 ? `, ${s.antall} tildelinger` : ''}`}${s.merknad ? `. ${esc(s.merknad)}` : ''}</div></span>
    <span><a href="${esc(kildeUrl(s.kilde))}" rel="noopener" title="${esc(meta.kilder[s.kilde]?.tittel ?? s.kilde)}">${s.belop ? fmtKr(s.belop) : 'delt'}</a></span></li>`;
  const strømmer = [...grupper].map(([t, l]) => `<h3>${TYPE[t] ?? t}</h3><ul class="lst">${l.slice(0, 25).map(strom).join('')}</ul>${l.length > 25 ? `<p class="sub">Og ${l.length - 25} til, til sammen ${fmtKr(l.slice(25).reduce((a, s) => a + s.belop, 0))}.</p>` : ''}${t.startsWith('kontrakt') ? '<p class="sub">Tildelt kontraktsverdi fra kunngjøringer i TED, ikke utbetalinger. Rammeavtaler oppgis ofte med maksimal verdi.</p>' : ''}${grupper.get(t)!.some((s) => s.beregnet) ? '<p class="sub">«Beregnet andel» betyr at budsjettposten er fordelt etter en nøkkel fra kilden (for eksempel fjorårets andel), ikke et vedtatt beløp til mottakeren.</p>' : ''}`).join('');

  const regnTab = r.length ? `<h3>Regnskap (selskapet)</h3><table class="ptable"><tr><td></td>${r.map((x) => `<td class="num"><b>${x.aar}</b></td>`).join('')}</tr>
    ${([['Driftsinntekter', 'inntekter'], ['Lønnskostnad', 'lonn'], ['Driftsresultat', 'driftsresultat'], ['Årsresultat', 'aarsresultat'], ['Egenkapital', 'egenkapital']] as const)
    .map(([l, k]) => `<tr><td>${l}</td>${r.map((x) => `<td class="num">${x[k] != null ? fmtKr(x[k]!) : '–'}</td>`).join('')}</tr>`).join('')}</table>
    <p class="src">Kilde: ${rrLenke}.${r.some((x) => x.ikkeRevidert) ? ' Noen år er ikke revidert.' : ''}${(p.r ?? []).some((x) => x.type === 'konsern') ? ' Konsernregnskap finnes også i kilden.' : ''}</p>` : '';
  const aktivitet = id && idf ? (() => {
    const linje = (navn: string, v: number | undefined, tot: number) => v ? `<li><span style="flex:1;color:inherit">${navn}</span><span>${fmtKr(v)} <span class="sure">(${p1(v / tot)})</span></span></li>` : '';
    const inn = idf.sumAnskaffet, ut = idf.sumForbrukt, formaal = idf.formaal ?? idf.kostFormaal ?? idf.kostFormaalAktiviteter;
    const bar = [[formaal, 'Formålet', 'var(--sky)'], [idf.kostAnskaffelse ?? 0, 'Skaffe midler', 'var(--mut)'], [idf.administrasjon, 'Administrasjon', 'var(--acc)']]
      .map(([v, l, c]) => `<i style="width:${(100 * (v as number) / ut).toFixed(1)}%;background:${c}" title="${l}: ${fmtKr(v as number)}"></i>`).join('');
    return `<h3>Hva pengene brukes til (${id.aar})</h3><div class="abar">${bar}</div>
      <ul class="lst">${linje('Til formålet', formaal, ut)}${linje('Til å skaffe midler (innsamling, inntektsskapende aktiviteter)', idf.kostAnskaffelse, ut)}${linje('Administrasjon', idf.administrasjon, ut)}${linje('Andre kostnader (ikke fordelt i oppstillingen)', idf.annet, ut)}
      ${id.poster ? `</ul><p class="sub">Slik står kostnadene i organisasjonens egen oppstilling:</p><ul class="lst">${id.poster.map(([n, v]) => linje(esc(n), v, ut)).join('')}` : ''}
      <li><span style="flex:1;color:inherit"><b>Sum forbrukte midler</b></span><span><b>${fmtKr(ut)}</b></span></li></ul>
      ${inn ? `<h3>Hvor pengene kommer fra (${id.aar})</h3><ul class="lst">${linje('Offentlige tilskudd', idf.offentligeTilskudd, inn)}${linje('Andre tilskudd', idf.andreTilskudd, inn)}${linje('Innsamlede midler og gaver', idf.innsamlet, inn)}${linje('Medlemsinntekter', idf.medlemsinntekter, inn)}${linje('Opptjente inntekter (salg, aktiviteter)', idf.opptjent ?? ((idf.formaalsinntekter ?? 0) + (idf.inntektsaktiviteter ?? 0) || undefined), inn)}${linje('Finans- og investeringsinntekter', idf.finansinntekter, inn)}
      <li><span style="flex:1;color:inherit"><b>Sum anskaffede midler</b></span><span><b>${fmtKr(inn)}</b></span></li></ul>` : ''}
      <p class="src">Aktivitetsregnskapet etter regnskapsstandarden for ideelle organisasjoner, selskapsregnskapet. ${idKilde} Lest med OCR og kontrollert mot summene. Organisasjonen fordeler selv kostnadene mellom formål og administrasjon, og praksis varierer.</p>`;
  })() : '';
  const dfo = p.dfo ? (() => { const y = Object.keys(p.dfo.aar).sort().reverse()[0]; const a = p.dfo.aar[y];
    return `<h3>Statsregnskapet ${y}</h3><ul class="lst"><li><span style="flex:1;color:inherit">Driftsutgifter</span><span>${fmtKr(a.drift)}</span></li><li><span style="flex:1;color:inherit">Lønn</span><span>${fmtKr(a.lonn)}</span></li><li><span style="flex:1;color:inherit">Konsulenter</span><span>${fmtKr(a.konsulenter)} (${p1(a.konsulenter / a.drift)} av driften)</span></li></ul>${p.dfo.node ? `<p><button data-go="${esc(p.dfo.node)}">Se virksomheten i budsjettet</button></p>` : ''}`; })() : '';

  return `<p class="type">${esc(p.formNavn ?? 'Mottaker')}${p.naceNavn ? ` · ${esc(p.naceNavn)}` : ''}${p.kommune ? ` · ${esc(p.kommune)}` : ''} · org.nr. ${p.orgnr}</p><h2>${esc(p.navn)}</h2>
    ${p.status ? `<p class="sure warn">Enhetsregisteret: ${esc(p.status)}</p>` : ''}
    ${år.length ? `<p class="amount">${fmtKr(p.sum.aar[år[0]])}</p><p class="sub">i tilskudd, støtte og bevilgninger i ${år[0]}${år.length > 1 ? ` (${år.slice(1).map((a) => `${fmtKr(p.sum.aar[a])} i ${a}`).join(', ')})` : ''}</p>` : ''}
    ${p.sum.kontrakt > 0 ? `<p class="sub">${fmtKr(p.sum.kontrakt)} i tildelte kontrakter siden ${esc(p.sum.kontraktFra ?? '')} (felles anskaffelser telt én gang).</p>` : ''}
    ${p.sum.skatt > 0 ? `<p class="sub">${fmtKr(p.sum.skatt)} i registrerte skattefordeler (ikke utbetalt, telles ikke med over).</p>` : ''}
    ${avvik.length ? `<h3>Avvik fra like aktører</h3>${avvik.map((a) => `<details class="avvik"><summary>${esc(a.tittel)}</summary><p class="sure">Regel: ${esc(a.regel)}</p><p class="sure">Mulige forklaringer: ${esc(a.forbehold)}</p></details>`).join('')}<p class="sub">Et avvik er et utgangspunkt for spørsmål, ikke en konklusjon.</p>` : ''}
    ${nk.length ? `<h3>Nøkkeltall</h3><div class="nkg">${nk.join('')}</div>` : s0 || id ? '' : `<p class="sub">${p.form === 'KOMM' || p.form === 'FYLK' || p.form === 'ORGL' || p.form === 'STAT' ? 'Offentlige forvaltningsorganer leverer ikke årsregnskap til Regnskapsregisteret.' : 'Ingen årsregnskap i Regnskapsregisteret (ikke regnskapspliktig, for liten eller ikke levert).'}</p>`}
    ${p.ledere.length > 1 ? `<h3>Ledelsen ${p.ledere[0].aar}</h3><ul class="lst">${p.ledere.map((l) => `<li><span style="flex:1;color:inherit;white-space:normal">${esc(l.rolle)}<div class="sure">${esc(l.navn)}${l.helaar ? '' : ', deler av året'}</div></span><span><a href="${esc(l.url)}" rel="noopener">${fmtKr(l.total)}</a></span></li>`).join('')}</ul>` : ''}
    ${strømmer}
    ${p.prosjekter.length ? `<h3>Kontrakter i store prosjekter</h3><ul class="lst">${p.prosjekter.map((k) => `<li><span style="flex:1;color:inherit;white-space:normal"><button data-go="${esc(k.id)}">${esc(k.navn)}</button><div class="sure">${esc(k.kontrakt)}</div></span><span>${k.belop ? fmtKr(k.belop) : '–'}</span></li>`).join('')}</ul>` : ''}
    ${aktivitet}${regnTab}${dfo}
    <p class="src">Om mottakeren: <a href="${brreg(p.orgnr)}" rel="noopener">Enhetsregisteret</a> (hentet ${esc(meta.brreg ?? '')}). Metode: docs/mottakere.md.</p>`;
}

/** Høyresiden i pengestrømmen for en mottaker: hvor pengene går videre. Tre mulige oppdelinger, etter hva som finnes:
 * tilskudd og støtte videre fra en node som er koblet til org.nr., leverandører (kontrakter i TED), og regnskapet
 * (aktivitetsregnskapet for ideelle organisasjoner, ellers lønn, andre kostnader og resultat fra selskapsregnskapet).
 * Bredden er andelen av mottakerens egne penger, lagt på det offentlige beløpet til venstre; beløpene som står, er de faktiske. */
export type UtDim = 'mottakere' | 'leverandorer' | 'regnskap';
type Ut = { right: { node: { id: string; label: string; value: number; clickable: boolean; title?: string }; value: number; vis: number }[]; hint: string };
function underFor(p: Profil, I: Indeks): Under | null {
  const noder = Object.entries(I.noder).filter(([, o]) => o === p.orgnr).map(([n]) => n);
  const us = noder.map((n) => I.under?.[n]).filter((x): x is Under => !!x);
  return us.find((x) => x.a?.length && x.k?.length) ?? us.find((x) => x.a?.length || x.k?.length) ?? null;
}
const regnskapFor = (p: Profil) => (p.r ?? []).find((x) => x.type === 'selskap' && x.valuta === 'NOK' && x.inntekter && x.kostnader != null) ?? null;
/** Siste år i statsregnskapet (DFØ) for en statlig virksomhet, når driftsutgiftene er positive */
const dfoFor = (p: Profil) => { const y = Object.keys(p.dfo?.aar ?? {}).sort().reverse()[0]; const a = y ? p.dfo!.aar[y] : null; return a && a.drift > 0 ? { aar: y, ...a } : null; };
/** Oppdelingene som finnes for høyresiden, i den rekkefølgen de vises. Den første er standard. */
export function videreDims(p: Profil, I: Indeks): { id: UtDim; navn: string }[] {
  const u = underFor(p, I), d: { id: UtDim; navn: string }[] = [];
  if (u?.a?.length) d.push({ id: 'mottakere', navn: 'Mottakere videre' });
  if (u?.k?.length) d.push({ id: 'leverandorer', navn: 'Leverandører' });
  if (p.ideell?.felt?.sumForbrukt || regnskapFor(p) || dfoFor(p)) d.push({ id: 'regnskap', navn: 'Regnskapsposter' });
  return d;
}
export function pengeneUt(p: Profil, I: Indeks, inn: number, dim?: string): Ut | null {
  const ut = (l: [string, string, number, boolean][], hint: string): Ut | null => {
    const tot = l.reduce((t, x) => t + Math.max(0, x[2]), 0);
    if (!(tot > 0)) return null;
    const skala = inn > 0 ? inn / tot : 1;
    return { right: l.filter((x) => x[2] > 0).map(([id, label, v, klikk]) => ({ node: { id, label, value: v, clickable: klikk, title: label }, value: v * skala, vis: v })), hint };
  };
  const ds = videreDims(p, I), valgt = ds.find((x) => x.id === dim)?.id ?? ds[0]?.id;
  if (valgt === 'mottakere' || valgt === 'leverandorer') {
    const u = underFor(p, I)!, aarlig = valgt === 'mottakere', liste = (aarlig ? u.a : u.k) ?? [], rest = (aarlig ? u.ar : u.kr) ?? [0, 0];
    const l: [string, string, number, boolean][] = liste.slice(0, 12).map(([o, n, b]) => ['org-' + o, n, b, true]);
    const restSum = liste.slice(12).reduce((t, x) => t + x[2], 0) + rest[1];
    if (restSum > 0) l.push(['ut-ovrige', `Øvrige (${(liste.length - 12 + rest[0]).toLocaleString('nb-NO')})`, restSum, false]);
    return ut(l, aarlig ? `Til høyre: hvem ${p.navn} ga tilskudd eller støtte til${u.aAar ? ` i ${u.aAar}` : ''}. Klikk på et navn for å følge pengene videre.`
      : `Til høyre: leverandørene ${p.navn} har tildelt mest kontraktsverdi siden ${u.kFra ?? '2023'} (TED). Kontraktsverdi gjelder ofte flere år, så bredden viser bare fordelingen. Klikk på et navn for å følge pengene videre.`);
  }
  if (valgt !== 'regnskap') return null;
  const f = p.ideell?.felt;
  if (f?.sumForbrukt && p.ideell!.poster?.length) {
    const l: [string, string, number, boolean][] = p.ideell!.poster.map(([n, v], i) => ['ut-post-' + i, n, v, false]);
    if ((f.aarsresultat ?? 0) > 0) l.push(['ut-resultat', 'Overskudd (til formålskapitalen)', f.aarsresultat, false]);
    return ut(l, `Til høyre: kostnadene til ${p.navn} i ${p.ideell!.aar}, slik de står i organisasjonens egen oppstilling i årsregnskapet. Bredden er fordelingen, lagt på det offentlige beløpet til venstre.`);
  }
  if (f?.sumForbrukt) {
    const formaal = f.formaal ?? f.kostFormaal ?? f.kostFormaalAktiviteter;
    return ut([['ut-formaal', 'Til formålet', formaal, false], ['ut-anskaffelse', 'Til å skaffe midler', f.kostAnskaffelse ?? 0, false], ['ut-adm', 'Administrasjon', f.administrasjon, false],
      ['ut-annet', 'Andre kostnader', f.annet ?? 0, false], ['ut-resultat', 'Overskudd (til formålskapitalen)', Math.max(0, f.aarsresultat ?? 0), false]],
      `Til høyre: hva ${p.navn} brukte alle sine midler på i ${p.ideell!.aar}, fra aktivitetsregnskapet. Bredden er fordelingen, lagt på det offentlige beløpet til venstre.`);
  }
  const r = regnskapFor(p);
  if (!r) {
    const a = dfoFor(p)!, vik = a.vikarer ?? 0;
    return ut([['ut-lonn', 'Lønn', a.lonn, false], ['ut-kons', 'Konsulenter', a.konsulenter - (a.ikt ?? 0), false], ['ut-ikt', 'IKT-konsulenter', a.ikt ?? 0, false], ['ut-vikarer', 'Innleid arbeidskraft', vik, false],
      ['ut-andre', 'Andre driftsutgifter (husleie, kjøp, reiser og annet)', Math.max(0, a.drift - a.lonn - a.konsulenter - vik), false]],
      `Til høyre: hva ${p.navn} brukte driftsbudsjettet på i ${a.aar}, etter art i statsregnskapet (DFØ). Investeringer og tilskudd videre er ikke med. Bredden viser bare fordelingen.`);
  }
  const lonn = r.lonn ?? 0, andre = Math.max(0, r.kostnader! - lonn);
  return ut([['ut-lonn', 'Lønn og sosiale kostnader', lonn, false], ['ut-andre', 'Varer, tjenester og andre kostnader', andre, false], ['ut-resultat', 'Driftsresultat', Math.max(0, r.driftsresultat ?? 0), false]],
    `Til høyre: hva ${p.navn} brukte inntektene sine på i ${r.aar}, fra selskapsregnskapet. Offentlige penger blandes med andre inntekter, så bredden viser bare fordelingen.`);
}

/** Venstresiden i pengestrømmen: hvor pengene kom fra. Standard er per giver (node eller navn); de andre oppdelingene
 * slår sammen de samme strømmene etter type, forvaltningsnivå eller år. */
export type FraDim = 'giver' | 'type' | 'niva' | 'aar';
const NIVA: Record<string, string> = { stat: 'Staten', kommune: 'Kommuner og fylkeskommuner', bistand: 'Bistand (Norad)', skatt: 'Skattefordel' };
const nivaFor = (s: Strom) => s.type === 'bistand' ? 'bistand' : s.type === 'kontrakt-kommune' || /^(kommune|fylke)-/.test(s.node ?? '') ? 'kommune' : 'stat';
const aarFor = (s: Strom) => (s.art === 'kontrakt' ? `Kontrakter siden ${s.fraPeriode ?? '2023'}` : s.aar != null ? String(s.aar) : 'Uten år');
const nokkel: Record<Exclude<FraDim, 'giver'>, (s: Strom) => [string, string]> = {
  type: (s) => ['type-' + s.type, TYPE[s.type] ?? s.type],
  niva: (s) => { const n = nivaFor(s); return ['niva-' + n, NIVA[n]]; },
  aar: (s) => { const a = aarFor(s); return ['aar-' + a, a]; },
};
export function fraDims(p: Profil): { id: FraDim; navn: string }[] {
  const s = p.s.filter((x) => x.art !== 'skatt' && x.belop > 0), ant = (k: (s: Strom) => [string, string]) => new Set(s.map((x) => k(x)[0])).size;
  const d: { id: FraDim; navn: string }[] = [{ id: 'giver', navn: 'Giver' }];
  if (ant(nokkel.type) > 1) d.push({ id: 'type', navn: 'Type' });
  const nt = ant(nokkel.type), nn = ant(nokkel.niva), begge = ant((x) => [nokkel.type(x)[0] + nokkel.niva(x)[0], '']);
  if (nn > 1 && !(nn === nt && begge === nt)) d.push({ id: 'niva', navn: 'Stat eller kommune' });
  if (ant(nokkel.aar) > 1) d.push({ id: 'aar', navn: 'År' });
  return d;
}
export function kilderTilMottaker(p: Profil, dim: string = 'giver'): { id: string; node: string | null; label: string; value: number }[] {
  const m = new Map<string, { id: string; node: string | null; label: string; value: number }>();
  const k = dim in nokkel ? nokkel[dim as keyof typeof nokkel] : null;
  for (const s of p.s) {
    if (s.art === 'skatt' || !(s.belop > 0)) continue;
    const [id, label, node] = k ? [...k(s), null] : [s.node ?? 'fra-' + s.fra, s.fra, s.node ?? null];
    const e = m.get(id) ?? { id, node, label, value: 0 };
    e.value += s.belop; m.set(id, e);
  }
  return [...m.values()].sort((a, b) => (dim === 'aar' ? a.label.localeCompare(b.label, 'nb') : b.value - a.value));
}

// ---------- Oversikten på «Effektivitet og avvik» ----------
const VISNINGER: { id: string; navn: string; tekst: string; filter: (r: Rad) => boolean; sort: (r: Rad) => number; kol: [string, (r: Rad) => string] }[] = [
  { id: 'avvik', navn: 'Avvik fra like aktører', tekst: 'Mottakere som treffer minst én av de faste reglene under. Hver regel er beskrevet med terskel og mulige forklaringer.',
    filter: (r) => !!r.avvik, sort: (r) => r.aarSum + r.kontrakt, kol: ['Avvik', (r) => r.avvik.split(',').length.toString()] },
  { id: 'storst', navn: 'Største mottakere', tekst: 'Tilskudd, støtte og bevilgninger siste år, pluss tildelt kontraktsverdi siden november 2023. Kontrakter og årlige beløp er ulike størrelser og vises i hver sin kolonne.',
    filter: () => true, sort: (r) => r.aarSum + r.kontrakt, kol: ['Kontrakter', (r) => (r.kontrakt ? fmtKr(r.kontrakt) : '–')] },
  { id: 'margin', navn: 'Høyest margin med offentlige penger', tekst: 'Driftsmargin blant mottakere der minst 30 % av inntektene er offentlige penger (tilskudd og bevilgninger, eller kontrakter per år). Minst 10 millioner kroner i driftsinntekter.',
    filter: (r) => r.margin != null && (r.inntekter ?? 0) >= 1e7 && Math.max(r.offAndel && r.offAndel <= 1.5 ? r.offAndel : 0, r.kontraktAndel && r.kontraktAndel <= 1.5 ? r.kontraktAndel : 0) >= 0.3, sort: (r) => r.margin!, kol: ['Off. andel', (r) => p1(Math.max(r.offAndel && r.offAndel <= 1.5 ? r.offAndel : 0, r.kontraktAndel && r.kontraktAndel <= 1.5 ? r.kontraktAndel : 0))] },
  { id: 'lonn', navn: 'Høyest lønnskostnad per ansatt', tekst: 'Lønnskostnad (med pensjon og arbeidsgiveravgift) per ansatt i Enhetsregisteret, blant mottakere med minst 20 ansatte og minst 1 million kroner i offentlige penger.',
    filter: (r) => r.lonnPerAnsatt != null && (r.ansatte ?? 0) >= 20 && r.aarSum + r.kontrakt >= 1e6, sort: (r) => r.lonnPerAnsatt!, kol: ['I næringen', (r) => (r.lonnPct != null ? `høyere enn ${r.lonnPct}\u00a0% av like aktører` : '–')] },
  { id: 'leder', navn: 'Høyest lederlønn mot ansatte', tekst: 'Topplederens samlede godtgjørelse delt på lønnskostnad per ansatt i samme virksomhet. Bare virksomheter med offentlig oppgitt lederlønn.',
    filter: (r) => r.lederMotSnitt != null, sort: (r) => r.lederMotSnitt!, kol: ['Toppleder', (r) => (r.leder ? fmtKr(r.leder) : '–')] },
];

export async function setupOversikt(root: HTMLElement) {
  const I: Indeks = await lastIndeks(); const alle = rader(I); const M: Meta = I.meta;
  let vis = 'avvik', regel = '', naering = '', q = '', antall = 50;
  const naeringer = [...new Set(alle.map((r) => r.nace?.slice(0, 2)).filter(Boolean) as string[])].sort();
  root.innerHTML = `<div class="chips" id="mvis">${VISNINGER.map((v) => `<button data-v="${v.id}" aria-pressed="${v.id === vis}">${v.navn}</button>`).join('')}</div>
    <p class="sub" id="mtekst"></p>
    <div class="chips mfilter">
      <select id="mregel" aria-label="Avviksregel"><option value="">Alle avviksregler</option>${M.regler.map((r) => `<option value="${r.id}">${esc(r.tittel)}</option>`).join('')}</select>
      <select id="mnace" aria-label="Næring"><option value="">Alle næringer</option>${naeringer.map((n) => `<option value="${n}">${esc(M.naering[n] ?? n)}</option>`).join('')}</select>
      <input id="mq" type="search" placeholder="Søk etter navn, org.nr. eller kommune" aria-label="Søk etter mottaker">
    </div>
    <div class="tscroll"><table class="ptable mtab" id="mtab"></table></div>
    <p><button class="mer" id="mmer">Vis flere</button></p>
    <details class="metode"><summary>Regler, metode og forbehold</summary>
      ${M.regler.map((r) => `<p><b>${esc(r.tittel)}.</b> ${esc(r.regel)} <span class="sure">Mulige forklaringer: ${esc(r.forbehold)}</span></p>`).join('')}
      ${Object.entries(M.metode).map(([k, t]) => `<p class="sure"><b>${esc(({ margin: 'Driftsmargin', margin3: 'Margin over flere år', offAndel: 'Offentlige penger av inntektene', kontraktAndel: 'Kontrakter per år mot inntektene', lonnPerAnsatt: 'Lønnskostnad per ansatt', lonnAndel: 'Lønn av inntektene', lederMotSnitt: 'Lederlønn mot ansatte', lederPerMrd: 'Lederlønn per milliard i inntekter', vekst: 'Vekst', ekAndel: 'Egenkapitalandel', peer: 'Sammenligning' } as Record<string, string>)[k] ?? k)}:</b> ${esc(t)}</p>`).join('')}
      <p class="sure">Grunnlag: ${M.antall.toLocaleString('nb-NO')} mottakere med org.nr. fra budsjettstrømmen, tilskudd.no, Kulturdirektoratet, Støtteregisteret, Landbruksdirektoratet og kontraktskunngjøringer i TED. ${M.medRegnskap.toLocaleString('nb-NO')} har årsregnskap i <a href="https://www.brreg.no/om-oss/registrene-vare/om-regnskapsregisteret/" rel="noopener">Regnskapsregisteret</a> (hentet ${esc(M.brreg ?? '')}). Lederlønn er bare tatt med der den er offentlig oppgitt.</p>
    </details>`;
  const tab = root.querySelector<HTMLTableElement>('#mtab')!;
  const draw = () => {
    const V = VISNINGER.find((v) => v.id === vis)!;
    root.querySelector('#mtekst')!.textContent = V.tekst;
    root.querySelectorAll<HTMLButtonElement>('#mvis button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === vis)));
    const t = q.toLowerCase();
    const l = alle.filter((r) => V.filter(r) && (!regel || r.avvik.split(',').includes(regel)) && (!naering || r.nace?.startsWith(naering))
      && (!t || r.navn.toLowerCase().includes(t) || r.orgnr === t || (r.kommune ?? '').toLowerCase() === t)).sort((a, b) => V.sort(b) - V.sort(a));
    const rTxt = (r: Rad) => M.regler.filter((x) => r.avvik.split(',').includes(x.id)).map((x) => x.tittel).join('. ');
    tab.innerHTML = `<thead><tr><th>Mottaker</th><th class="num">Tilskudd og bevilgninger</th><th class="num mhide">Driftsinntekter</th><th class="num">Driftsmargin</th><th class="num mhide">Lønn per ansatt</th><th class="num">${V.kol[0]}</th></tr></thead><tbody>${
      l.slice(0, antall).map((r) => `<tr><td><a href="#o-${r.orgnr}">${esc(r.navn)}</a><div class="sure">${esc(M.naering[r.nace?.slice(0, 2) ?? ''] ?? '')}${r.kommune ? `, ${esc(r.kommune)}` : ''}${r.status ? `, <span class="warn">${esc(r.status)}</span>` : ''}</div>${r.avvik ? `<div class="sure warn">${esc(rTxt(r))}</div>` : ''}</td>
        <td class="num">${r.aarSum ? `${fmtKr(r.aarSum)}<div class="sure">${r.aarAar}</div>` : '–'}</td><td class="num mhide">${r.inntekter != null ? `${fmtKr(r.inntekter)}<div class="sure">${r.regnAar}</div>` : '–'}</td>
        <td class="num">${r.margin != null ? `${p1(r.margin)}${r.marginPct != null ? `<div class="sure">${sml(r.marginPct)} av like aktører</div>` : ''}` : '–'}</td>
        <td class="num mhide">${r.lonnPerAnsatt != null ? fmtKr(r.lonnPerAnsatt) : '–'}</td><td class="num">${V.id === 'leder' && r.lederMotSnitt ? ganger(r.lederMotSnitt) + `<div class="sure">${r.leder ? fmtKr(r.leder) : ''}</div>` : V.kol[1](r)}</td></tr>`).join('')
    }</tbody>`;
    if (!l.length) tab.innerHTML = '<tbody><tr><td>Ingen mottakere passer filteret.</td></tr></tbody>';
    const mer = root.querySelector<HTMLButtonElement>('#mmer')!; mer.hidden = l.length <= antall; mer.textContent = `Vis flere (${l.length - antall} til)`;
  };
  root.querySelector('#mvis')!.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-v]'); if (b) { vis = b.dataset.v!; antall = 50; draw(); } });
  root.querySelector<HTMLSelectElement>('#mregel')!.addEventListener('change', (e) => { regel = (e.target as HTMLSelectElement).value; if (regel) vis = 'avvik'; antall = 50; draw(); });
  root.querySelector<HTMLSelectElement>('#mnace')!.addEventListener('change', (e) => { naering = (e.target as HTMLSelectElement).value; antall = 50; draw(); });
  root.querySelector<HTMLInputElement>('#mq')!.addEventListener('input', (e) => { q = (e.target as HTMLInputElement).value.trim(); antall = 50; draw(); });
  root.querySelector('#mmer')!.addEventListener('click', () => { antall += 100; draw(); });
  draw();
}

// «Visste du at»: de viktigste funnene som korte historier, beregnet fra graph.json.
// Hver historie har tallet, en forklaring som gir skala, en mulig god grunn, kilde, utregning og en lenke videre.
import type { Graph, GNode, Kilde, Signal } from './types.ts';
import { lenke } from './url.ts';
import { fmtKr, pct, kr, esc } from './format.ts';
import KPI from '../data/seed/kpi.json';

export interface Ctx { G: Graph; byId: Map<string, GNode>; value: (n: GNode) => number; label: (n: GNode) => string }

export interface Story {
  id: string; tag: string; big: string; title: string; scale?: string; why?: string; whyLabel?: string;
  /** Utregningen i klartekst (HTML). */
  calc: string;
  kilder: Kilde[];
  /** Node å åpne i flyten, eller et anker på siden. */
  go?: string; href?: string; goText?: string;
}

const nf = (x: number, d = 1) => x.toLocaleString('nb-NO', { minimumFractionDigits: d, maximumFractionDigits: d });
const mrd = (x: number) => nf(x, x >= 100 ? 0 : 1).replace(/,0$/, '');
/** «475 mrd kr», «12,7 milliarder», «582 mill kr» → kroner. */
export function parseKr(s: string): number | null {
  const m = /([\d\s ]+(?:,\d+)?)\s*(mrd|milliard|mill)/i.exec(s);
  if (!m) return null;
  const v = Number(m[1].replace(/[\s ]/g, '').replace(',', '.'));
  return v * (/mrd|milliard/i.test(m[2]) ? 1e9 : 1e6);
}

/** Folketallet: summen av innbyggere i alle kommunene i siste KOSTRA-år. */
export function population(G: Graph): { n: number; kilde?: Kilde } {
  const n = Object.values(G.noder).filter((x) => x.orgType === 'kommune' && x.kommune?.innbyggere).reduce((s, x) => s + x.kommune!.innbyggere!, 0);
  return n > 4e6 ? { n, kilde: G.kilder.kostra } : { n: 5_600_000 };
}
export const perCap = (G: Graph, v: number) => v / population(G).n;
/** «2 260 kr per innbygger» */
export const perCapTxt = (G: Graph, v: number) => {
  const p = perCap(G, v);
  if (p < 1) return 'under 1 kr per innbygger'; // «0 kr» for små mottakere så ut som ingenting
  return `${kr(p >= 1e5 ? Math.round(p / 1000) * 1000 : p >= 1000 ? Math.round(p / 10) * 10 : p)} per innbygger`;
};

const sig = (G: Graph, id: string): Signal | undefined => G.signaler.find((s) => s.id === id);

export function buildStories(c: Ctx): Story[] {
  const { G, byId, value } = c;
  const out: Story[] = [];
  const pop = population(G);
  const popTxt = `${pop.n.toLocaleString('nb-NO')} innbyggere${pop.kilde ? ` (summen av alle kommunene i KOSTRA ${G.kostra?.aar ?? ''})` : ' (avrundet)'}`;
  const saldert = G.kilder.saldert;

  // 1. Per innbygger
  {
    const per = G.meta.forbruk / pop.n;
    out.push({
      id: 'per-innbygger', tag: 'Skala', big: kr(Math.round(per / 1000) * 1000),
      title: `bruker staten per innbygger i ${G.meta.aar}`,
      scale: `Det er rundt ${kr(Math.round(per / 12 / 100) * 100)} i måneden for hver person i Norge, fra nyfødte til pensjonister. Kommunenes egne skatteinntekter kommer i tillegg.`,
      whyLabel: 'Verdt å vite', why: 'Mer enn halvparten er overføringer som pensjon, trygd og penger til kommunene, ikke statens egen drift.',
      calc: `Statens utgifter i saldert budsjett ${G.meta.aar}, uten innskudd i oljefondet og utlån: <b>${fmtKr(G.meta.forbruk)}</b> kr.<br>Delt på ${popTxt}.<br>= ${kr(per)} per innbygger, avrundet til nærmeste tusen.`,
      kilder: [saldert, pop.kilde].filter(Boolean) as Kilde[], go: 'statskassen', goText: 'Se hvor pengene går',
    });
  }

  // 2. Nav: utbetalinger revisor ikke kunne bekrefte
  const nav = sig(G, 'nav-forbehold-2024');
  if (nav) {
    const v = parseKr(nav.tall?.[0]?.verdi ?? nav.tittel);
    if (v) out.push({
      id: 'nav-forbehold', tag: 'Revisjon', big: `${mrd(v / 1e9)} mrd kr`,
      title: 'i utbetalinger fra Nav i 2024 kunne Riksrevisjonen ikke bekrefte',
      scale: `Det tilsvarer ${pct(v / G.meta.forbruk)} av alt staten bruker på et år. Riksrevisjonen ga derfor revisjonsberetning med forbehold for Nav.`,
      why: nav.mulige_forklaringer,
      calc: `Beløpet er oppgitt av Riksrevisjonen. Andelen er ${fmtKr(v)} delt på statens utgifter i ${G.meta.aar} (${fmtKr(G.meta.forbruk)}).`,
      kilder: nav.kilder, go: nav.noder[0], goText: 'Se Nav i budsjettet',
    });
  }

  // 3. Prosjektet med størst vekst i kostnadsrammen
  const growth = projectGrowth(G);
  if (growth.length) {
    const g = growth[0];
    const diff = (g.last.belop_mrd - g.first.belop_mrd) * 1e9;
    const others = growth.slice(1, 3).map((x) => `${x.navn} (${mrd(x.first.belop_mrd)} til ${mrd(x.last.belop_mrd)} mrd)`);
    const real = g.firstReal ? `Justert for prisstigning (KPI) tilsvarer den første rammen ca. ${mrd(g.firstReal)} mrd i ${g.realTo}-kroner${g.lastNominal ? `. Den siste rammen er i løpende kroner og inkluderer forventet prisvekst fram til prosjektet er ferdig, så den reelle økningen er trolig mindre enn ${pct(g.last.belop_mrd / g.firstReal - 1)}` : `, så den reelle økningen er ca. ${pct(g.last.belop_mrd / g.firstReal - 1)}`}.` : '';
    out.push({
      id: 'kostnadsvekst', tag: 'Kostnadsvekst', big: `${mrd(g.first.belop_mrd)} → ${mrd(g.last.belop_mrd)} mrd`,
      title: `er kostnadsrammen for ${esc(g.navn)} økt fra ${esc(String(g.first.dato).slice(0, 4))} til ${esc(String(g.last.dato).slice(0, 4))}`,
      scale: `Det er ${fmtKr(diff)} kr mer, eller ${perCapTxt(G, diff)}.${g.firstReal ? ` Justert for prisstigning er økningen ${g.lastNominal ? 'trolig under' : 'ca.'} ${pct(g.last.belop_mrd / g.firstReal - 1)}.` : ''}`,
      why: 'Kostnadsrammer økes ofte når prosjektet endres, når markedet for bygg og anlegg blir dyrere, eller når anslagene var for lave fra start. Byggekostnadene har i noen år steget mer enn KPI.',
      calc: `${esc(g.first.type)}, ${esc(g.first.dato)}: ${nf(g.first.belop_mrd)} mrd (${esc(g.first.prisniva)}).<br>${esc(g.last.type)}, ${esc(g.last.dato)}: ${nf(g.last.belop_mrd)} mrd (${esc(g.last.prisniva)}).<br>Økning i kroner: ${nf(g.last.belop_mrd)} − ${nf(g.first.belop_mrd)} = ${nf(g.last.belop_mrd - g.first.belop_mrd)} mrd, ikke prisjustert.${g.firstReal ? `<br>Prisjustert: ${nf(g.first.belop_mrd)} × KPI ${g.realTo} (${kpi(g.realTo)}) ÷ KPI ${priceYear(g.first.prisniva)} (${kpi(priceYear(g.first.prisniva)!)}) = ${nf(g.firstReal)} mrd.` : ''}<br>${real}${others.length ? `<br>Også ${others.join(' og ')} har fått rammen økt.` : ''}<br><a href="#prosjekter">Se alle prosjektene</a>.`,
      kilder: [g.firstK, g.lastK, g.firstReal ? KPI_KILDE : undefined].filter(Boolean) as Kilde[], go: g.id, goText: 'Se rammer og kontrakter',
    });
  }

  // 4. Ubrukte penger i fjor
  {
    const y = String(G.meta.aar - 1);
    const rows = [...byId.values()].filter((n) => n.type === 'kapittel' && n.regnskap?.[y]?.mnd === 12 && !n.ikkeForbruk && n.regnskap[y].bevilget > 2e8)
      .map((n) => ({ n, ...n.regnskap![y], left: n.regnskap![y].bevilget - n.regnskap![y].regnskap })).sort((a, b) => b.left - a.left);
    const r = rows[0];
    const fm = sig(G, 'forsvar-materiell-2024');
    if (r && r.left > 1e9) out.push({
      id: 'ubrukt', tag: 'Ubrukte penger', big: `${mrd(r.left / 1e9)} mrd kr`,
      title: `av pengene til ${c.label(r.n).toLowerCase()} ble ikke brukt i ${y}`,
      scale: `Bare ${pct(r.regnskap / r.bevilget)} av rammen på ${fmtKr(r.bevilget)} ble brukt. Det er den største summen som ble stående igjen på ett budsjettkapittel.${fm && r.n.id === 'kap-1760' ? ' Riksrevisjonen fant samtidig at bare 6 av 38 materiellinvesteringer i forsvaret ble levert til forventet tid.' : ''}`,
      why: 'Store anskaffelser blir ofte forsinket. Penger på poster merket «kan overføres» kan tas med til neste år, så de er ikke nødvendigvis spart eller tapt.',
      calc: `Samlet bevilgning ${y} (inkludert endringer gjennom året og overført fra året før): ${fmtKr(r.bevilget)}.<br>Regnskap ${y}: ${fmtKr(r.regnskap)}.<br>Ikke brukt: ${fmtKr(r.bevilget)} − ${fmtKr(r.regnskap)} = ${fmtKr(r.left)}.<br>Rangert blant ${rows.length} kapitler over 200 mill. <a href="#regnskap">Se listen</a>.`,
      kilder: [G.kilder[`regnskap${y}`], ...(fm && r.n.id === 'kap-1760' ? fm.kilder : [])].filter(Boolean) as Kilde[], go: r.n.id, goText: 'Se kapitlet',
    });
  }

  // 5. Konsulenter (DFØ rådata per virksomhet)
  {
    const ys = [...new Set((G.virksomheter ?? []).flatMap((v) => Object.keys(v.aar)))].sort();
    const y = ys.at(-1), y0 = ys.at(-2);
    if (y) {
      const tot = (yy: string) => G.virksomheter.reduce((s, v) => s + (v.aar[yy]?.konsulenter ?? 0), 0);
      const t = tot(y), t0 = y0 ? tot(y0) : 0;
      const top = G.virksomheter.filter((v) => v.aar[y]).sort((a, b) => b.aar[y].konsulenter - a.aar[y].konsulenter)[0];
      const cmp = [['kap-410', 'domstolene'], ['kap-430', 'kriminalomsorgen'], ['kap-440', 'politiet']]
        .map(([id, nm]) => ({ nm, v: byId.has(id) ? value(byId.get(id)!) : 0 })).filter((x) => x.v > 0 && t / x.v >= 1).sort((a, b) => a.v - b.v)[0];
      if (t > 1e9) out.push({
        id: 'konsulenter', tag: 'Konsulenter', big: `${mrd(t / 1e9)} mrd kr`,
        title: `brukte statlige virksomheter på konsulenter i ${y}`,
        scale: `${cmp ? `Det er ${nf(t / cmp.v)} ganger hele budsjettet til ${cmp.nm} i ${G.meta.aar}. ` : ''}${t0 ? `Bruken ${t > t0 ? 'økte' : 'falt'} med ${pct(Math.abs(t / t0 - 1))} fra ${y0}${y0 && kpi(y) && kpi(y0) ? `, eller ${pct(Math.abs(t / (t0 * kpi(y) / kpi(y0)) - 1))} justert for prisstigning` : ''}. ` : ''}Størst var ${esc(top.navn)} med ${fmtKr(top.aar[y].konsulenter)}.`,
        why: 'Konsulenter kan være riktig for midlertidige behov og spesialkompetanse, for eksempel i store utbygginger. Høy bruk er et spørsmål å stille, ikke bevis på ineffektiv drift.',
        calc: `Summen av artskontoen for kjøp av konsulenttjenester i statsregnskapet for ${G.virksomheter.length} statlige virksomheter i ${y}: ${fmtKr(t)}.${t0 ? ` Samme sum i ${y0}: ${fmtKr(t0)}.` : ''}${cmp ? `<br>Sammenligning: ${fmtKr(t)} ÷ ${fmtKr(cmp.v)} (${cmp.nm}, saldert budsjett ${G.meta.aar}).` : ''}`,
        kilder: [G.kilder[`raadata${y}`]].filter(Boolean) as Kilde[], go: top.node ?? undefined, goText: `Se ${top.navn}`,
      });
    }
  }

  // 6. Konkurranse: kontrakter med bare ett tilbud
  {
    let n = 0, tot = 0, v = 0; const per = new Map<string, number>(); const srcs: Kilde[] = [];
    for (const [id, d] of Object.entries<any>(G.prosjekter ?? {})) for (const k of d.prosjekt.kontrakter ?? []) {
      if (k.antall_tilbud == null) continue;
      tot++;
      if (k.antall_tilbud === 1) { n++; v += k.belop_nok ?? 0; per.set(id, (per.get(id) ?? 0) + 1); const s = G.kilder[`${d.prosjekt.id}:${k.kilde}`]; if (s && srcs.length < 3) srcs.push(s); }
    }
    const [topId, topN] = [...per.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (n >= 3 && topId) out.push({
      id: 'ett-tilbud', tag: 'Konkurranse', big: `${n} av ${tot}`,
      title: 'kontrakter i store statlige byggeprosjekter fikk bare ett tilbud',
      scale: `${topN} av dem gjelder ${esc(G.prosjekter[topId].prosjekt.navn)}${v ? `, og de ${n} kontraktene er verdt ${fmtKr(v)} kr til sammen` : ''}. Med bare én tilbyder er det ingen konkurranse om prisen.`,
      why: 'Spesialiserte leveranser har få aktuelle leverandører, og ett tilbud kan likevel gi riktig pris. Mange enkelttilbud i samme prosjekt kan være et tegn på at konkurransen bør legges opp annerledes.',
      calc: `Antall tilbud er hentet fra kunngjøringen av hver kontraktstildeling i TED, EUs database for offentlige anskaffelser. Telt: ${tot} kontrakter i ${Object.keys(G.prosjekter).length} prosjekter der antall tilbud er oppgitt, ${n} med ett tilbud.`,
      kilder: srcs, go: topId, goText: 'Se kontraktene',
    });
  }

  // 7. Helseplattformen
  const hp = sig(G, 'helseplattformen-2025');
  if (hp) out.push({
    id: 'helseplattformen', tag: 'Revisjon', big: hp.tall?.[0]?.verdi.replace(/^ca\.\s*/, '') ?? '',
    title: 'er anslått samlet kostnad for Helseplattformen i Midt-Norge, som Riksrevisjonen kalte «sterkt kritikkverdig»',
    scale: hp.tall?.[1] && hp.tall?.[2] ? `Driften var anslått til ${hp.tall[1].verdi.replace(/^ca\.\s*/, '')}, men nå antydes ${hp.tall[2].verdi.replace(/^ca\.\s*/, '')}.` : hp.sammendrag,
    why: hp.mulige_forklaringer,
    calc: (hp.tall ?? []).map((t) => `${esc(t.etikett)}: ${esc(t.verdi)}`).join('<br>') + '<br>Tallene er hentet fra Stortingets innstilling om Riksrevisjonens undersøkelse.',
    kilder: hp.kilder, go: hp.noder[0], goText: 'Se Helse Midt-Norge',
  });

  // 7b. Bedriftsstøtte (Støtteregisteret)
  {
    const S = (G as any).stotte;
    // Bare Støtteregisteret (samme år); kulturtilskudd og andre kilder har egne år og mottakertyper.
    const giv = (S?.givere ?? []).filter((g: any) => (!g.kilde || g.kilde === S.kilde) && (!g.aar || g.aar === S.aar));
    if (giv.length) {
      const tot = giv.reduce((a: number, g: any) => a + g.sum, 0);
      const skatt = giv.filter((g: any) => /skatteetaten/i.test(g.navn)).reduce((a: number, g: any) => a + g.sum, 0);
      const m = new Map<string, { navn: string; sum: number; orgnr: string }>();
      for (const g of giv) for (const r of g.mottakere ?? []) { const x = m.get(r.orgnr) ?? { navn: r.navn, sum: 0, orgnr: r.orgnr }; x.sum += r.sum; m.set(r.orgnr, x); }
      const top = [...m.values()].sort((a, b) => b.sum - a.sum).slice(0, 3);
      const cap = (t: string) => t.toLowerCase().replace(/(^|\s|-)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(As|Asa|Sf|Nuf|Bmw|Ks|Da|Ab)\b/g, (x) => x.toUpperCase());
      if (tot > 1e9) out.push({
        id: 'bedriftsstotte', tag: 'Støtte til bedrifter', big: `${mrd(tot / 1e9)} mrd kr`,
        title: `i statsstøtte til bedrifter ble registrert i ${S.aar}`,
        scale: `${skatt ? `${pct(skatt / tot)} er skattefordeler og avgiftsfritak. ` : ''}Mest fikk ${top.map((t) => `<button class="lnk" data-go="org-${esc(t.orgnr)}">${esc(cap(t.navn))}</button> (${fmtKr(t.sum)})`).join(', ')}. Til sammen ${S.tildelinger.toLocaleString('nb-NO')} tildelinger.`,
        why: 'Mye av støtten er vedtatt politikk, som avgiftsfritak for elbiler og støtte til ny klimateknologi. Beløpet er det som er tildelt, ikke nødvendigvis utbetalt samme år.',
        calc: `Summen av alle tildelinger med tildelingsdato i ${S.aar} i Støtteregisteret, fra ${giv.length} givere: ${fmtKr(tot)}.${skatt ? `<br>Herav Skatteetaten: ${fmtKr(skatt)}.` : ''}<br>Mottakere er summert per organisasjonsnummer på tvers av givere.`,
        kilder: [G.kilder[S.kilde]].filter(Boolean) as Kilde[], href: '#stotte', goText: 'Se hvem som fikk støtte',
      });
    }
  }

  // 8. Lederlønn
  {
    const ll = (G.lederlonn ?? []).filter((l) => l.total && (!l.sektor || /statlig|helseforetak/.test(l.sektor))).sort((a, b) => b.total! - a.total!);
    if (ll.length > 5) {
      const top = ll[0], over3 = ll.filter((l) => l.total! >= 3e6).length;
      out.push({
        id: 'lederlonn', tag: 'Lederlønn', big: `${nf(top.total! / 1e6)} mill kr`,
        title: `fikk ${top.rolle.toLowerCase()} i ${top.org} i samlet godtgjørelse i ${top.aar}, mest blant statlige selskaper og helseforetak i oversikten`,
        scale: `${over3} av ${ll.length} ledere i statlige selskaper og helseforetak i oversikten fikk over 3 millioner kroner.`,
        why: 'Selskaper i konkurranse begrunner lønnen med markedet. Staten har retningslinjer for lederlønn i selskaper den eier.',
        calc: `Samlet godtgjørelse slik den står i selskapets egen lederlønnsrapport eller årsrapport: lønn, bonus, pensjon og andre ytelser. Rangert blant ${ll.length} registrerte ledere.`,
        kilder: [{ tittel: `${top.org}: lederlønnsrapport/årsrapport ${top.aar}`, url: top.kilde }], href: '#lederlonn', goText: 'Se alle lederne',
      });
    }
  }
  return out;
}

export const KPI_KILDE: Kilde = KPI.kilde;
export const KPI_AAR = KPI.aar as Record<string, number>;
const KPI_LAST = Object.keys(KPI.aar).sort().at(-1)!;
const kpi = (y: string) => (KPI.aar as Record<string, number>)[y];
/** «2018-kr» → 2018, «1.7.2023» → 2023, «Q4 2023-kr» → 2023. Løpende kroner gir null. */
export function priceYear(s: string): string | null {
  const m = /(\d{4})-kr|1\.7\.(\d{4})|(?:^|\s)(\d{4})$/.exec(String(s ?? ''));
  const y = m && (m[1] ?? m[2] ?? m[3]);
  return y && kpi(y) ? y : null;
}

/** Prosjekter der kostnadsrammen er oppgitt på minst to tidspunkt, sortert etter relativ vekst. */
export function projectGrowth(G: Graph) {
  const res: { id: string; navn: string; first: any; last: any; firstK?: Kilde; lastK?: Kilde; n: number; firstReal: number | null; realTo: string; lastNominal: boolean }[] = [];
  for (const [id, d] of Object.entries<any>(G.prosjekter ?? {})) {
    const p = d.prosjekt;
    const r = (p.rammer ?? []).filter((x: any) => x.belop_mrd != null && /kostnadsramme/i.test(x.type) && !/minus|del I|byggetrinn 2|anslag/i.test(x.type));
    const dates = [...new Set(r.map((x: any) => x.dato))];
    if (dates.length < 2) continue;
    const first = r[0], last = r[r.length - 1];
    const y0 = priceYear(first.prisniva), y1 = priceYear(last.prisniva);
    // Første ramme regnet om til prisnivået for den siste (eller siste KPI-år når den siste er i løpende kroner).
    const to = y1 ?? KPI_LAST;
    const firstReal = y0 ? first.belop_mrd * kpi(to)! / kpi(y0)! : null;
    res.push({ id, navn: p.navn, first, last, firstK: G.kilder[`${p.id}:${first.kilde}`], lastK: G.kilder[`${p.id}:${last.kilde}`], n: dates.length, firstReal, realTo: to, lastNominal: !y1 });
  }
  return res.sort((a, b) => b.last.belop_mrd / (b.firstReal ?? b.first.belop_mrd) - a.last.belop_mrd / (a.firstReal ?? a.first.belop_mrd));
}

export function storyCard(s: Story) {
  const src = s.kilder.map((k) => `<a href="${esc(k.url)}" rel="noopener">${esc(k.tittel)}</a>`).join(' · ');
  const go = s.go ? `<button class="sgo" data-go="${esc(s.go)}">${esc(s.goText ?? 'Se detaljene')} ›</button>` : s.href ? `<a class="sgo" href="${esc(s.href)}">${esc(s.goText ?? 'Se detaljene')} ›</a>` : '';
  return `<article class="story" id="s-${esc(s.id)}">
    <p class="stag">${esc(s.tag)}</p>
    <p class="sbig">${esc(s.big)}</p>
    <h3>${s.title}</h3>
    ${s.scale ? `<p class="sscale">${s.scale}</p>` : ''}
    ${s.why ? `<p class="swhy"><b>${esc(s.whyLabel ?? 'Kan ha en god grunn')}:</b> ${esc(s.why)}</p>` : ''}
    <details class="calc"><summary>Slik er tallet beregnet</summary><p>${s.calc}</p>${src ? `<p class="ssrc">Kilde: ${src}</p>` : ''}</details>
    <div class="sfoot">${go}<button class="share" data-share="s-${esc(s.id)}" aria-label="Del denne historien">Del</button></div>
  </article>`;
}

/** Delingsknapp: native deling på mobil, ellers kopier lenken. */
export function setupShare() {
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest('[data-share]') as HTMLButtonElement | null;
    if (!b) return;
    const url = lenke(b.dataset.share!);
    const title = document.querySelector(`#${CSS.escape(b.dataset.share!)} h3`)?.textContent ?? document.title;
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      const t = b.textContent; b.textContent = 'Lenke kopiert'; setTimeout(() => (b.textContent = t), 1800);
    } catch { prompt('Kopier lenken', url); }
  });
}

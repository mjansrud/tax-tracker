// «Avvik i din kommune»: kommunen mot de andre kommunene i samme KOSTRA-gruppe, per tjenesteområde.
// Tallene og regelen kommer fra analyse/kommuner.py (data/innsikt/kommuner-kostra.json). Her vises de bare.
import { esc, kr } from './format.ts';

interface Kommune { navn: string; /** Andel 80 år og over: kommunen og midten av like kommuner */ eldre?: [number, number]; slug: string; gruppe: string; mot: string; n: number; innb: number;
  /** Per område: [kommunen, median i gruppen, plass (1 = høyest), 'h' | 'l' | '', kommunen året før, median året før] */
  r: ([number, number, number, string, number | null, number | null] | null)[] }
export interface KommuneData { aar: number; kostra_oppdatert: string; metode: string; forbehold: string[]; kilder: { tittel: string; url: string }[];
  omrader: { id: string; navn: string; enhet: string }[]; grupper: Record<string, { navn: string; beskrivelse: string }>;
  kommuner: Record<string, Kommune>; regel: { grense: number; andel: number; min_kr: number } }

let data: Promise<KommuneData> | null = null;
export const lastKommuner = (fil: (p: string) => string) =>
  (data ??= fetch(fil('data/innsikt/kommuner-kostra.json')).then((r) => { if (!r.ok) throw new Error(`kommuner-kostra.json: ${r.status}`); return r.json(); }));

const lenke = (k: Kommune) => `#/effektivitet/kommune/${k.slug}`;
const pct1 = (x: number) => `${(x * 100).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} %`;
const prosent = (a: number, b: number) => `${Math.round(Math.abs(a / b - 1) * 100)} %`;
const dato = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
const antall = (k: Kommune) => k.r.filter((x) => x?.[3]).length;
const gruppeTekst = (D: KommuneData, k: Kommune) => {
  const g = D.grupper[k.mot];
  return k.mot === k.gruppe
    ? `de ${k.n} andre kommunene i ${g.navn}: ${g.beskrivelse.charAt(0).toLowerCase()}${g.beskrivelse.slice(1)}`
    : `de ${k.n} kommunene i ${g.navn} (${g.beskrivelse.charAt(0).toLowerCase()}${g.beskrivelse.slice(1)}), fordi ${k.navn} er alene i sin gruppe. Oslo er også fylkeskommune og har oppgaver andre kommuner ikke har, så sammenligningen er grovere enn for andre kommuner`;
};

/** Velger og en kort oversikt når ingen kommune er valgt, ellers kommunens side. */
export function kommuneHtml(D: KommuneData, slug: string | undefined, kvalitet?: Map<string, { tjeneste: string; tekst: string; lenke: string }[]>): { html: string; tittel: string } {
  const alle = Object.entries(D.kommuner).sort((a, b) => a[1].navn.localeCompare(b[1].navn, 'nb'));
  const velger = `<label class="avsok kvelg"><span>Velg kommune</span><input id="avkomm" list="avkommliste" placeholder="Skriv navnet på kommunen" autocomplete="off"></label>
    <datalist id="avkommliste">${alle.map(([, k]) => `<option value="${esc(k.navn)}"></option>`).join('')}</datalist>`;
  const om = `<p class="avr"><b>Regel:</b> Et tjenesteområde er et avvik når kommunen bruker minst ${Math.round(D.regel.grense * 100)} % mer eller mindre enn midten av like kommuner, ligger høyere eller lavere enn minst ni av ti av dem, og forskjellen er minst ${kr(D.regel.min_kr)} per innbygger. Det må gjelde både i ${D.aar - 1} og ${D.aar}. Like kommuner er SSBs KOSTRA-gruppe: kommuner av omtrent samme størrelse og med omtrent like store frie inntekter. <a href="#innsikt/kommuner-kostra">Slik er det beregnet</a></p>`;
  const kilde = `<p class="small sub">Netto driftsutgifter ${D.aar - 1} og ${D.aar}, kommunekonsern. Kilde: <a href="${esc(D.kilder[0].url)}" rel="noopener">SSB, KOSTRA tabell 12362</a>, publisert ${esc(dato(D.kostra_oppdatert))}, og <a href="${esc(D.kilder[1].url)}" rel="noopener">SSBs KOSTRA-grupper</a>.</p>`;
  const entry = alle.find(([, k]) => k.slug === slug);
  if (!entry) {
    const flest = alle.filter(([, k]) => antall(k)).sort((a, b) => antall(b[1]) - antall(a[1]) || b[1].innb - a[1].innb).slice(0, 12);
    return { tittel: 'Avvik i din kommune', html: `<div class="avgr"><h3>Avvik i din kommune</h3>
      <p class="avk">Hvor mye bruker kommunen din på skole, barnehage, eldreomsorg og andre tjenester, sammenlignet med kommuner som ligner? Velg kommunen for å se alle 14 tjenesteområdene.</p>
      ${slug ? '<p class="sub">Fant ingen kommune med det navnet.</p>' : ''}${velger}${om}
      <p class="avtal">Kommunene med flest avvik</p><ol class="avkort">${flest.map(([, k]) => `<li><a href="${lenke(k)}">${esc(k.navn)}</a><b>${antall(k)} av 14</b></li>`).join('')}</ol>
      ${kilde}</div>` };
  }
  const [nr, k] = entry;
  const omr = D.omrader.map((o, i) => ({ o, x: k.r[i] })).filter((y) => y.x) as { o: KommuneData['omrader'][0]; x: NonNullable<Kommune['r'][0]> }[];
  const avvik = omr.filter((y) => y.x[3]).sort((a, b) => Math.abs(b.x[0] / b.x[1] - 1) - Math.abs(a.x[0] / a.x[1] - 1));
  const n1 = k.n + 1;
  const plass = (p: number) => (p === 1 ? `høyest av ${n1}` : p === n1 ? `lavest av ${n1}` : `nr. ${p} av ${n1} fra toppen`);
  const avvikRad = ({ o, x }: (typeof avvik)[0], i: number) => {
    const opp = x[3] === 'h';
    return `<li class="av"><span class="avn" aria-hidden="true">${i + 1}</span><div class="avb"><span class="avt">${esc(o.navn)}</span>
      <p>${esc(k.navn)} brukte ${kr(x[0])} per ${esc(o.enhet)} i ${D.aar}. Midten av like kommuner var ${kr(x[1])}, så det er ${prosent(x[0], x[1])} ${opp ? 'mer' : 'mindre'}, ${plass(x[2])}.${x[4] != null && x[5] != null ? ` I ${D.aar - 1} var det ${kr(x[4])} mot ${kr(x[5])}.` : ''}${o.id === 'FGK9' && k.eldre ? ` ${pct1(k.eldre[0])} av innbyggerne er 80 år eller eldre, mot ${pct1(k.eldre[1])} i like kommuner.` : ''}</p></div>
      <div class="avv"><b>${opp ? '+' : '−'}${prosent(x[0], x[1])}</b><small>${opp ? 'mer' : 'mindre'} enn like kommuner</small></div></li>`;
  };
  const tall = (x: number) => Math.round(x).toLocaleString('nb-NO');
  const tabell = `<div class="ktab"><table class="ptable"><caption class="vh">Alle tjenesteområder for ${esc(k.navn)}, ${D.aar}, i kroner</caption>
    <thead><tr><th scope="col">Tjenesteområde</th><th scope="col" class="num">Kommunen</th><th scope="col" class="num">Like kommuner</th><th scope="col" class="num">Forskjell</th><th scope="col" class="num mhide">Plass</th></tr></thead>
    <tbody>${omr.map(({ o, x }) => `<tr${x[3] ? ' class="kav"' : ''}><td>${esc(o.navn)}<div class="sure">kr per ${esc(o.enhet)}${o.id === 'FGK9' && k.eldre ? `. 80 år og over: ${pct1(k.eldre[0])} av innbyggerne, like kommuner ${pct1(k.eldre[1])}` : ''}</div></td><td class="num">${tall(x[0])}</td><td class="num">${tall(x[1])}</td>
      <td class="num">${x[1] > 0 ? `${x[0] >= x[1] ? '+' : '−'}${prosent(x[0], x[1])}` : '–'}${x[3] ? `<div class="sure">avvik</div>` : ''}</td><td class="num mhide">${x[2]} av ${n1}</td></tr>`).join('')}</tbody></table></div>
    <p class="small sub">Kroner per innbygger i målgruppen. Avvik er merket med «avvik» og fet skrift. Plass 1 er den som bruker mest.</p>`;
  return { tittel: `Avvik i ${k.navn}`, html: `<div class="avgr"><h3>Avvik i ${esc(k.navn)}</h3>
    <p class="avk">${esc(k.navn)} (${k.innb.toLocaleString('nb-NO')} innbyggere) er sammenlignet med ${esc(gruppeTekst(D, k))}.</p>
    ${velger}${om}
    <p class="avr"><a href="#n-kommune-${esc(nr)}">Se ${esc(k.navn)} i pengestrømmen ›</a></p>
    ${avvik.length ? `<ol class="avl">${avvik.map(avvikRad).join('')}</ol>` : `<p class="sub">${esc(k.navn)} har ingen tjenesteområder som skiller seg så tydelig ut fra like kommuner begge årene.</p>`}
    <p class="small sub">Et avvik er et spørsmål verdt å stille, ikke en konklusjon. Høye utgifter kan skyldes lange avstander, mange eldre eller bevisste prioriteringer. Lave utgifter kan bety effektiv drift eller et dårligere tilbud.</p>
    ${kvalitet?.get(nr)?.length ? `<h4 class="ksub">Pengene og hva innbyggerne får</h4>
    <p class="small sub">Det kommunen bruker på tre tjenester, sammen med et mål på hva innbyggerne får, mot like kommuner. Lenken viser kommunene som skiller seg mest ut.</p>
    <ul class="kkval">${kvalitet.get(nr)!.map((x) => `<li><b>${esc(x.tjeneste)}:</b> ${esc(x.tekst)} <a href="${esc(x.lenke)}">Se listen</a></li>`).join('')}</ul>` : ''}
    <h4 class="ksub">Alle tjenesteområdene</h4>${tabell}
    <p class="small avdl"><button class="lnk" id="avkcsv" data-nr="${esc(nr)}">Last ned tallene for ${esc(k.navn)} (CSV)</button> · <a href="${esc(new URL('data/innsikt/kommuner-kostra.csv', document.baseURI).href)}">Alle kommuner (CSV)</a></p>
    ${kilde}</div>` };
}

/** CSV for én kommune: samme kolonner som tabellen, med enhet og år. */
export function kommuneCsv(D: KommuneData, nr: string): string {
  const k = D.kommuner[nr];
  const q = (x: unknown) => `"${String(x ?? '').replace(/"/g, '""')}"`;
  const rows = [['kommune', 'kommunenr', 'aar', 'tjenesteomrade', 'enhet', 'kommunen_kr', 'median_like_kommuner_kr', 'plass_hoyest_forst', 'antall_kommuner', 'avvik', `kommunen_kr_${D.aar - 1}`, `median_like_kommuner_kr_${D.aar - 1}`, 'kostragruppe', 'sammenlignet_med']];
  D.omrader.forEach((o, i) => { const x = k.r[i]; if (x) rows.push([k.navn, nr, String(D.aar), o.navn, `kr per ${o.enhet}`, String(x[0]), String(x[1]), String(x[2]), String(k.n + 1), x[3] === 'h' ? 'høyere' : x[3] === 'l' ? 'lavere' : '', String(x[4] ?? ''), String(x[5] ?? ''), k.gruppe, k.mot]); });
  return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
}

/** Finn kommunen ut fra navnet som er skrevet i velgeren. */
export const kommuneFraNavn = (D: KommuneData, navn: string) => {
  const n = navn.trim().toLowerCase(), ks = Object.values(D.kommuner);
  // Hele navnet, eller én av delene i et navn på to språk («Oslo - Oslove», «Raarvihke - Røyrvik»)
  return ks.find((k) => k.navn.toLowerCase() === n) ?? ks.find((k) => k.navn.toLowerCase().split(' - ').includes(n));
};
export const kommuneLenke = lenke;

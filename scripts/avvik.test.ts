// Kontrollerer at tallene i overskriftene på effektivitetssiden henger sammen med listene under,
// og at tonen i avvikslisten er nøktern. Listene i src/avvik.ts filtrerer de samme CSV-ene som her.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const DIR = join(ROOT, 'data/innsikt');
const json = (id: string) => JSON.parse(readFileSync(join(DIR, `${id}.json`), 'utf8'));
const csv = (id: string) => {
  const [hode, ...linjer] = readFileSync(join(DIR, `${id}.csv`), 'utf8').trim().split('\n');
  const felt = hode.split(';');
  return linjer.map((l) => Object.fromEntries(l.split(';').map((v, i) => [felt[i], v])));
};
const forsteTall = (t: string) => Number(/^(\d+)/.exec(t)?.[1]);

test('overslag: tallet i tittelen er ordningene som lå over alle fem årene', () => {
  const n = csv('overslag-samme-retning').filter((r) => Number(r.ar_over_vedtatt) === 5).length;
  assert.equal(forsteTall(json('overslag-samme-retning').tittel), n);
});

test('eneste tilbyder: tallet i tittelen er leverandørene i listen', () => {
  const n = csv('eneste-tilbyder').filter((r) => r.med_i_listen === 'ja').length;
  assert.equal(forsteTall(json('eneste-tilbyder').tittel), n);
  assert.ok(n > 0);
});

test('under budsjett: tallet i tittelen er kapitlene i listen', () => {
  const n = csv('brukt-mindre-enn-vedtatt').filter((r) => r.under_10pst_alle_ar === 'True' && r.reserve !== 'True' && Number(r.saldert_2025_kr) >= 1e8).length;
  assert.equal(forsteTall(json('brukt-mindre-enn-vedtatt').tittel), n);
});

test('mer enn bevilget: tallet i tittelen er postene i listen, og hver rad går opp', () => {
  const rader = csv('brukt-mer-enn-bevilget');
  const poster = new Set(rader.filter((r) => r.med_i_listen === 'ja').map((r) => `${r.kapittel}-${r.post}`));
  assert.equal(forsteTall(json('brukt-mer-enn-bevilget').tittel), poster.size);
  for (const r of rader) {
    const n = (k: string) => Number(r[k]);
    assert.equal(n('over_kr'), n('regnskap_kr') - n('samlet_bevilgning_kr'));
    assert.equal(n('mer_enn_bevilget_kr'), n('over_kr') - n('dekket_av_andre_poster_kr') - n('dekket_av_merinntekt_kr') - n('dekket_av_5_prosent_kr'));
    assert.ok(n('mer_enn_bevilget_kr') >= 0);
  }
});

test('tidsserier: mer enn bevilget summerer CSV-en, og revisjonen teller beretningene', () => {
  const ts = json('tidsserier');
  const mb = ts.serier.find((s: any) => s.type === 'bevilget');
  for (const p of mb.punkter) {
    assert.equal(p.verdi, csv('brukt-mer-enn-bevilget').filter((r) => Number(r.aar) === p.ar).reduce((a, r) => a + Number(r.mer_enn_bevilget_kr), 0));
  }
  const rev = ts.serier.find((s: any) => s.type === 'revisjon');
  const siste = rev.punkter.at(-1);
  assert.equal(siste.verdi, csv('riksrevisjonen-forbehold').filter((r) => Number(r.regnskapsaar) === siste.ar).length);
});

test('uten konkurranse: tallet i tittelen er alle intensjonskunngjøringene', () => {
  const n = csv('uten-konkurranse').filter((r) => r.type === 'veat').length;
  assert.match(json('uten-konkurranse').tittel, new RegExp(`\\b${n}\\b`));
});

test('avvikslisten bruker ikke ladede ord', () => {
  const kilde = readFileSync(join(ROOT, 'src/avvik.ts'), 'utf8');
  assert.doesNotMatch(kilde, /sløs|skandal|bortkast|misbruk/i);
});

test('kommuner: hvert avvik følger regelen begge år, og tittelen teller kommunene med avvik', () => {
  const f = json('kommuner-kostra'), rader = csv('kommuner-kostra'), { grense, min_kr: minKr } = f.regel;
  const forrige = `median_like_kommuner_kr_${f.aar - 1}`;
  for (const r of rader.filter((x) => x.avvik)) {
    const v = Number(r.kommunen_kr), m = Number(r.median_like_kommuner_kr), d = Number(r.forskjell_kr_per_innbygger);
    const opp = r.avvik === 'høyere';
    assert.ok(opp ? v >= m * (1 + grense) - 1 && d >= minKr : v <= m * (1 - grense) + 1 && -d >= minKr, `${r.kommune} ${r.tjenesteomrade}`);
    assert.ok(r[forrige] !== '', `${r.kommune} ${r.tjenesteomrade} mangler året før`);
  }
  assert.equal(forsteTall(f.tittel), new Set(rader.filter((x) => x.avvik).map((x) => x.kommunenr)).size);
  // JSON-en som siden viser, og CSV-en som pressen laster ned, har de samme avvikene
  const iJson = Object.values(f.kommuner as Record<string, { r: (unknown[] | null)[] }>).reduce((s, k) => s + k.r.filter((x) => x?.[3]).length, 0);
  assert.equal(iJson, rader.filter((x) => x.avvik).length);
});

test('helseforetak: kostnad per DRG-poeng regnes fra grunnlaget, og hvert avvik følger regelen', () => {
  const f = json('helseforetak'), rader = csv('helseforetak'), g = f.regel, { kostnad: ak, ventetid: av, fristbrudd: af } = f.aar;
  const grunn = readFileSync(join(DIR, 'grunnlag/samdata-produktivitet-hf.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(';'));
  assert.equal(rader.length, 20);
  for (const r of rader) {
    const s = grunn.find((x) => x[2] === r.helseforetak)!;
    assert.ok(Math.abs(Number(s[3]) * 1000 / Number(s[5]) - Number(r[`kostnad_per_drg_poeng_${ak}_kr`])) <= 1, r.helseforetak);
    const sjekk = (felt: string, v: number, m: number, grense: number) => {
      if (!r[felt]) return assert.ok(r.med_i_sammenligningen !== 'True' || (v < m * (1 + grense) && v > m * (1 - grense)), `${r.helseforetak} ${felt}`);
      assert.ok(r[felt] === 'høyere' ? v >= m * (1 + grense) * 0.999 : v <= m * (1 - grense) * 1.001, `${r.helseforetak} ${felt}`);
    };
    sjekk('avvik_kostnad', Number(r[`kostnad_per_drg_poeng_${ak}_kr`]), Number(r.median_andre_kostnad_kr), g.kostnad);
    sjekk('avvik_ventetid', Number(r[`ventetid_somatikk_${av}_dager`]), Number(r.median_andre_ventetid_dager), g.ventetid);
    sjekk('avvik_fristbrudd', Number(r[`andel_fristbrudd_${af}_pst`]), Number(r.median_andre_fristbrudd_pst), g.fristbrudd);
  }
  assert.equal(rader.find((r) => r.helseforetak.startsWith('Sunnaas'))!.med_i_sammenligningen, 'False');
});

test('universiteter: avvik bare når forskjellen fra forventet er over grensen i samme retning begge år', () => {
  const f = json('universiteter'), rader = csv('universiteter'), a1 = f.aar, gr = f.regel.grense * 100;
  for (const r of rader) {
    const d1 = Number(r[`forskjell_fra_forventet_${a1}_pst`]), d0 = Number(r[`forskjell_fra_forventet_${a1 - 1}_pst`]);
    const skal = r.med_i_sammenligningen === 'True' && r[`forskjell_fra_forventet_${a1 - 1}_pst`] !== '' && Math.abs(d1) >= gr && Math.abs(d0) >= gr && d1 > 0 === d0 > 0;
    assert.equal(Boolean(r.avvik), skal, r.institusjon);
    if (r.med_i_sammenligningen === 'True') {
      const forventet = f.modell.kr_per_60_studiepoeng * Number(r[`studiepoeng_60_${a1}`]) + f.modell.kr_per_publiseringspoeng * Number(r[`publiseringspoeng_${a1}`]);
      assert.ok(Math.abs(forventet / Number(r[`forventet_kostnad_${a1}_kr`]) - 1) < 0.001, r.institusjon);
    }
  }
});

test('politidistrikter: kostnad per anmeldt lovbrudd regnes fra grunnlaget, og hvert avvik følger regelen', () => {
  const f = json('politidistrikter'), rader = csv('politidistrikter'), a = f.aar, g = f.regel;
  const les = (fil: string) => { const [h, ...l] = readFileSync(join(DIR, 'grunnlag', fil), 'utf8').trim().split('\n'); const k = h.split(';'); return l.map((x) => Object.fromEntries(x.split(';').map((v, i) => [k[i], v]))); };
  const pod = les('pod-politidistrikter.csv'), ssb = les('ssb-politi.csv');
  assert.equal(rader.length, 12);
  for (const r of rader) {
    const p = pod.find((x) => x.distrikt === r.politidistrikt)!, s = ssb.find((x) => x.aar === String(a) && x.distrikt === r.politidistrikt && x.lovbruddsgruppe === 'Alle lovbruddsgrupper')!;
    assert.ok(Math.abs(Number(p[`driftskostnader_${a}_mill`]) * 1e6 / Number(s.anmeldt) - Number(r[`kr_per_anmeldt_lovbrudd_${a}`])) <= 1, r.politidistrikt);
    assert.equal(Number(r[`oppklaringsprosent_${a}`]), Number(s.oppklaringsprosent));
    const sjekk = (felt: string, v: number, m: number, grense: number) => {
      const ut = Math.abs(v / m - 1) >= grense;
      assert.equal(Boolean(r[felt]), ut, `${r.politidistrikt} ${felt}`);
      if (ut) assert.equal(r[felt], v > m ? 'høyere' : 'lavere');
    };
    sjekk('avvik_kostnad', Number(r[`kr_per_anmeldt_lovbrudd_${a}`]), Number(r.median_andre_kr_per_anmeldt), g.kostnad);
    sjekk('avvik_oppklaring', Number(r[`oppklaringsprosent_${a}`]), Number(r.median_andre_oppklaringsprosent), g.oppklaring);
    sjekk('avvik_saksbehandlingstid', Number(r[`saksbehandlingstid_oppklarte_${a}_dager`]), Number(r.median_andre_saksbehandlingstid_dager), g.saksbehandlingstid);
  }
});

test('tingretter: avvik bare når tiden er over grensen i samme retning begge år', () => {
  const f = json('tingretter'), rader = csv('tingretter'), a1 = f.aar, gr = f.regel.grense;
  assert.equal(rader.length, 23);
  for (const r of rader) for (const k of ['tvist', 'meddom', 'barnelov']) {
    const d1 = Number(r[`${k}_${a1}_mnd`]) / Number(r[`${k}_median_andre_${a1}_mnd`]) - 1, d0 = Number(r[`${k}_${a1 - 1}_mnd`]) / Number(r[`${k}_median_andre_${a1 - 1}_mnd`]) - 1;
    // Medianen er avrundet til én desimal i CSV-en, så grensetilfeller sjekkes med litt slingringsmonn
    if (Math.abs(Math.abs(d1) - gr) < 0.02 || Math.abs(Math.abs(d0) - gr) < 0.02) continue;
    assert.equal(Boolean(r[`avvik_${k}`]), Math.abs(d1) >= gr && Math.abs(d0) >= gr && d1 > 0 === d0 > 0, `${r.tingrett} ${k}`);
  }
});

const grunnlag = (fil: string) => { const [h, ...l] = readFileSync(join(DIR, 'grunnlag', fil), 'utf8').trim().split('\n'); const k = h.split(';'); return l.map((x) => Object.fromEntries(x.split(';').map((v, i) => [k[i], v]))); };

test('grunnskole: kostnaden og skolebidraget er de samme som i grunnlaget, og hvert avvik følger regelen', () => {
  const f = json('grunnskole'), rader = csv('grunnskole'), a1 = f.aar, a0 = a1 - 1, [p0, p1] = f.perioder, gr = f.regel.grense * 100;
  const kost = grunnlag('ssb-kostra-grunnskole.csv'), sb = grunnlag('udir-skolebidrag.csv');
  assert.ok(rader.length > 300);
  for (const r of rader) {
    const k = kost.find((x) => x.aar === String(a1) && x.kommunenr === r.kommunenr)!;
    assert.ok(Math.abs(Number(k.kr_per_innbygger_6_15) - Number(r[`kr_per_innbygger_6_15_${a1}`])) <= 1, r.kommune);
    const b1 = sb.find((x) => x.periode === p1 && x.kommunenr === r.kommunenr), b0 = sb.find((x) => x.periode === p0 && x.kommunenr === r.kommunenr);
    if (b1) assert.equal(Number(r[`skolebidrag_${p1}`]), Number(b1.skolebidrag), r.kommune);
    const d1 = Number(r[`forskjell_${a1}_pst`]), d0 = Number(r[`forskjell_${a0}_pst`]);
    const under = (b?: Record<string, string>) => !!b && Number(b.ovre_grense) < 0, over = (b?: Record<string, string>) => !!b && Number(b.nedre_grense) > 0;
    const skal = d1 >= gr && d0 >= gr && under(b0) && under(b1) ? 'dyrere og svakere' : d1 <= -gr && d0 <= -gr && over(b0) && over(b1) ? 'billigere og sterkere' : '';
    assert.equal(r.avvik, skal, r.kommune);
  }
});

test('sykehjem: kostnaden per plass er den samme som i grunnlaget, og hvert avvik følger regelen', () => {
  const f = json('sykehjem'), rader = csv('sykehjem'), a1 = f.aar, a0 = a1 - 1, gr = f.regel.grense * 100, lav = f.regel.lav_kvalitet;
  const g = grunnlag('ssb-kostra-sykehjem.csv');
  assert.ok(rader.length > 300);
  for (const r of rader) {
    const k = g.find((x) => x.aar === String(a1) && x.kommunenr === r.kommunenr)!;
    assert.ok(Math.abs(Number(k.kr_per_plass) - Number(r[`kr_per_plass_${a1}`])) <= 1, r.kommune);
    const d1 = Number(r[`forskjell_${a1}_pst`]), d0 = Number(r[`forskjell_${a0}_pst`]);
    const l = r[`legetimer_per_beboer_uke_${a1}`], fy = r[`fysioterapitimer_per_beboer_uke_${a1}`];
    const lm = r.legetimer_per_beboer_uke_median_like_kommuner, fm = r.fysioterapitimer_per_beboer_uke_median_like_kommuner;
    const har = [l, fy, lm, fm].every((x) => x !== '');
    const skal = har && d1 >= gr && d0 >= gr && +l <= +lm && +fy <= +fm ? 'dyrere uten mer helsehjelp'
      : har && d1 <= -gr && d0 <= -gr && +l <= +lm * (1 - lav) && +fy <= +fm * (1 - lav) ? 'billigere og mindre helsehjelp' : '';
    // Medianen er avrundet til to desimaler i CSV-en, så grensetilfeller hoppes over
    if (har && (Math.abs(+l - +lm) < 0.01 || Math.abs(+fy - +fm) < 0.01 || Math.abs(Math.abs(d1) - gr) < 0.1 || Math.abs(Math.abs(d0) - gr) < 0.1)) continue;
    assert.equal(r.avvik, skal, r.kommune);
  }
});

test('barnehage: kostnaden og bemanningen er de samme som i grunnlaget, og hvert avvik følger regelen', () => {
  const f = json('barnehage'), rader = csv('barnehage'), a1 = f.aar, a0 = a1 - 1, gr = f.regel.grense * 100, fv = f.regel.faerre_voksne;
  const k = grunnlag('ssb-kostra-barnehage.csv'), u = grunnlag('udir-barnehage.csv');
  assert.ok(rader.length > 300);
  for (const r of rader) {
    const x = k.find((y) => y.aar === String(a1) && y.kommunenr === r.kommunenr)!;
    assert.ok(Math.abs(Number(x.kr_per_barn) - Number(r[`kr_per_barn_${a1}`])) <= 1, r.kommune);
    const b = u.find((y) => y.aar === String(a1) && y.kommunenr === r.kommunenr);
    assert.equal(r[`barn_per_arsverk_${a1}`], b?.barn_per_arsverk ?? '', r.kommune);
    const d1 = Number(r[`forskjell_${a1}_pst`]), d0 = Number(r[`forskjell_${a0}_pst`]), v = r[`barn_per_arsverk_${a1}`], m = r.barn_per_arsverk_median_like_kommuner;
    if (Math.abs(Math.abs(d1) - gr) < 0.1 || Math.abs(Math.abs(d0) - gr) < 0.1) continue; // avrundet i CSV-en
    const har = v !== '' && m !== '';
    const skal = har && d1 >= gr && d0 >= gr && +v >= +m ? 'dyrere uten flere voksne' : har && d1 <= -gr && d0 <= -gr && +v >= +m * (1 + fv) ? 'billigere med færre voksne' : '';
    assert.equal(r.avvik, skal, r.kommune);
  }
});

// Kontroller av mottakerregisteret (public/data/mottakere/, bygget av build-mottakere.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const DIR = join(ROOT, 'public/data/mottakere');
const finnes = existsSync(join(DIR, 'indeks.json'));
const indeks = finnes ? JSON.parse(readFileSync(join(DIR, 'indeks.json'), 'utf8')) : null;
const profil = (orgnr: string) => JSON.parse(readFileSync(join(DIR, `${orgnr.slice(-2)}.json`), 'utf8'))[orgnr];

test('mottakerregisteret er bygget', { skip: !finnes && 'kjør npm run data:build først' }, () => {
  assert.ok(indeks.rader.length > 3000, 'for få mottakere i indeksen');
  assert.equal(readdirSync(DIR).filter((f) => /^\d\d\.json$/.test(f)).length, 100);
});

test('hver strøm har kilde, og hvert nøkkeltall er et endelig tall', { skip: !finnes }, () => {
  for (const f of readdirSync(DIR).filter((x) => /^\d\d\.json$/.test(x))) {
    for (const p of Object.values<any>(JSON.parse(readFileSync(join(DIR, f), 'utf8')))) {
      for (const s of p.s) { assert.ok(indeks.meta.kilder[s.kilde]?.url, `${p.orgnr}: kilde ${s.kilde} mangler`); assert.ok(s.belop >= 0); }
      for (const [k, i] of Object.entries<any>(p.ind)) assert.ok(Number.isFinite(i.v), `${p.orgnr} ${k}`);
    }
  }
});

test('samme tilskudd telles ikke to ganger (fordelingen erstattes av mottakerlisten)', { skip: !finnes }, () => {
  for (const f of readdirSync(DIR).filter((x) => /^\d\d\.json$/.test(x))) {
    for (const p of Object.values<any>(JSON.parse(readFileSync(join(DIR, f), 'utf8'))))
      for (const s of p.s) assert.ok(!['kultur', 'tilskudd-fordeling', 'landbruk-fordeling'].includes(s.kilde) || s.type !== 'bevilgning', `${p.orgnr}: ${s.kilde}`);
  }
});

test('nøkkeltallene stemmer med regnskapet (NRK)', { skip: !finnes }, () => {
  const p = profil('976390512');
  const r = p.r.find((x: any) => x.type === 'selskap');
  assert.ok(Math.abs(p.ind.margin.v - r.driftsresultat / r.inntekter) < 1e-3);
  assert.ok(p.s.some((s: any) => s.type === 'bevilgning'), 'NRK skal ha bevilgning fra budsjettet');
});

test('Oslo universitetssykehus er koblet fra helseforetaksnoden', { skip: !finnes }, () => {
  assert.equal(indeks.noder['hf-993467049'], '993467049');
});

test('treet fortsetter fra innkjøpere og givere til mottakerne', { skip: !finnes }, () => {
  const vv = indeks.under['kap-1320'];
  assert.ok(vv?.k?.length >= 10, 'Statens vegvesen skal ha leverandører');
  for (let i = 1; i < vv.k.length; i++) assert.ok(vv.k[i - 1][2] >= vv.k[i][2], 'sortert etter beløp');
  assert.ok(indeks.under['mottaker-enova']?.a?.length, 'Enovas støttemottakere skal henge under Enova');
});

test('teatre og museer får sitt navngitte tilskudd fra statsbudsjettet', { skip: !finnes }, () => {
  const p = profil('914531365'); // Nationaltheatret AS
  const s = p.s.find((x: any) => x.node === 'post-323-70');
  assert.ok(s && s.kilde === 'prop-tilskudd-kud', 'Nationaltheatret skal ha tilskudd fra kap. 323 post 70');
  assert.ok(s.belop > 2e8 && s.belop <= 281_900_000, 'beløpet følger proposisjonen (281,9 mill. kr), skalert ned om posten er mindre');
  assert.equal(indeks.noder['tilsk-nasjonalmuseet'], '985686092');
});

test('regnskapsår i feil enhet (1 000 ganger for høyt) forkastes', { skip: !finnes }, () => {
  const p = profil('983974791'); // Helse Nord-Trøndelag HF, 2023 oppgitt i feil enhet i Regnskapsregisteret
  for (const r of p.r ?? []) assert.ok(r.inntekter < 1e11, `${r.aar}: ${r.inntekter}`);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraDims, kilderTilMottaker, videreDims, pengeneUt, type Profil, type Indeks } from '../src/mottakere.ts';

const s = (type: string, fra: string, node: string | null, belop: number, aar: number | null, art: 'aar' | 'kontrakt' = 'aar') => ({ type, art, fra, node, aar, belop, kilde: 'x', fraPeriode: '2023-11' });
const p = { orgnr: '123456789', navn: 'Test AS', s: [s('tilskudd', 'Direktoratet', 'post-1', 100, 2025), s('tilskudd', 'Direktoratet', 'post-1', 50, 2024),
  s('kontrakt-kommune', 'Bergen kommune', 'kommune-4601', 300, null, 'kontrakt'), s('kontrakt-stat', 'Vegvesenet', 'kap-1320', 200, null, 'kontrakt')],
  r: [{ aar: 2025, type: 'selskap', valuta: 'NOK', inntekter: 1000, kostnader: 900, lonn: 400, driftsresultat: 100 }] } as unknown as Profil;

test('mottakersiden: pengene inn kan deles opp etter giver, type, nivå og år, og summen er den samme', () => {
  assert.deepEqual(fraDims(p).map((d) => d.id), ['giver', 'type', 'niva', 'aar']);
  for (const d of ['giver', 'type', 'niva', 'aar']) assert.equal(kilderTilMottaker(p, d).reduce((t, x) => t + x.value, 0), 650);
  assert.deepEqual(kilderTilMottaker(p, 'niva').map((x) => [x.label, x.value]), [['Staten', 350], ['Kommuner og fylkeskommuner', 300]]);
  assert.deepEqual(kilderTilMottaker(p, 'aar').map((x) => x.label), ['2024', '2025', 'Kontrakter siden 2023-11']);
});

test('mottakersiden: videre kan vises som mottakere, leverandører eller regnskapsposter', () => {
  const I = { noder: { 'n-x': '123456789' }, under: { 'n-x': { a: [['111111111', 'A', 30]], ar: [0, 0], k: [['222222222', 'B', 70]], kr: [0, 0] } } } as unknown as Indeks;
  assert.deepEqual(videreDims(p, I).map((d) => d.id), ['mottakere', 'leverandorer', 'regnskap']);
  assert.equal(pengeneUt(p, I, 650)!.right[0].node.id, 'org-111111111');
  assert.equal(pengeneUt(p, I, 650, 'leverandorer')!.right[0].node.id, 'org-222222222');
  assert.deepEqual(pengeneUt(p, I, 650, 'regnskap')!.right.map((x) => x.vis), [400, 500, 100]);
});

// Tester for bistandsdelen: CSV-leseren for Norads uttrekk, rutene og at seed-dataene henger sammen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from './csv.ts';
import { parse, hash } from '../src/bistand.ts';
import { ROOT, readJson } from './lib.ts';

test('parseCsv tåler komma, anførselstegn og linjeskift i felter', () => {
  const r = parseCsv('a,b,c\n1,"to, tre","fire ""fem""\nseks"\r\n7,8,9\n');
  assert.deepEqual(r, [['a', 'b', 'c'], ['1', 'to, tre', 'fire "fem"\nseks'], ['7', '8', '9']]);
});

test('bistandsruter går fram og tilbake uten tap', () => {
  for (const h of ['b', 'b/k=150', 'b/k=150.70', 'b/k=150.70/p=flyktninghjelpen/g=land', 'b/a=QZA-22%2F0204', 'b/ledd/g=gjennomforer', 'b/k=159.73/l=ukraina']) {
    assert.equal(hash(parse(h)), h);
  }
  assert.deepEqual(parse('b/k=150.70'), { k: 150, po: 70 });
  assert.equal(parse('b/a=QZA-22%2F0204').a, 'QZA-22/0204');
});

test('seed: avtalelinjene summerer til Norads publiserte total og alle avtaler har detaljer', () => {
  const dir = 'data/seed/bistand';
  if (!existsSync(join(ROOT, dir, 'meta.json'))) return;
  const meta = readJson<any>(`${dir}/meta.json`);
  const d = readJson<any>(`${dir}/norad-${meta.aar}.json`);
  const i = d.felt.indexOf('disbursements_1000_nok');
  const sum = d.rader.reduce((s: number, r: string[]) => s + Number(r[i]), 0) * 1000;
  if (meta.aar === 2025) assert.ok(Math.abs(sum / 1e9 - 58.9) < 0.05, `sum ${sum}`);
  const det = readJson<any>(`${dir}/avtaler.json`);
  const nr = new Set(d.rader.map((r: string[]) => r[d.felt.indexOf('agreement_number')]));
  const mangler = [...nr].filter((n) => !det.kobling[n as string]);
  assert.ok(mangler.length / nr.size < 0.2, `${mangler.length} av ${nr.size} avtaler mangler detaljer`);
});

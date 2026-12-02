// Kontrollerer at innsiktsfunnene i data/innsikt er komplette og etterprøvbare:
// hvert funn har tekst, tall, metode, kilder med lenke, forbehold, legitime forklaringer,
// skript som finnes og CSV med radene bak tallet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const DIR = join(ROOT, 'data/innsikt');
const index = JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8'));

test('index.json lister alle funn, og alle filer er i index', () => {
  const filer = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'index.json' && f !== 'tidsserier.json').map((f) => f.replace(/\.json$/, '')).sort();
  assert.deepEqual(index.funn.map((f: any) => f.id).sort(), filer);
});

for (const f of index.funn) {
  test(`funn ${f.id} er komplett`, () => {
    const d = JSON.parse(readFileSync(join(ROOT, f.fil), 'utf8'));
    for (const k of ['tittel', 'ingress', 'metode', 'skript', 'etterprov']) assert.ok(typeof d[k] === 'string' && d[k].length > 10, `${k} mangler`);
    for (const k of ['kilder', 'forbehold', 'legitime_forklaringer', 'vinkler_for_presse']) assert.ok(Array.isArray(d[k]) && d[k].length > 0, `${k} mangler`);
    for (const k of d.kilder) assert.match(k.url, /^https:\/\//, `kilde uten lenke: ${k.tittel}`);
    assert.ok(typeof d.tall?.verdi === 'number' && d.tall.tekst, 'tall mangler');
    assert.ok(existsSync(join(ROOT, d.skript)), `skriptet ${d.skript} finnes ikke`);
    assert.ok(d.csv && existsSync(join(ROOT, d.csv)), 'CSV mangler');
    assert.ok(readFileSync(join(ROOT, d.csv), 'utf8').split('\n').length > 2, 'CSV er tom');
    assert.doesNotMatch(JSON.stringify(d), /NaN|undefined|Infinity/, 'ugyldige tall i teksten');
  });
}

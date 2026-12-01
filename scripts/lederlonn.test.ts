import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('lederlønn: grunnlaget validerer og hver rad har kilde', () => {
  // bygg.mjs avslutter med feilkode ved ugyldige rader (ukjent kilde, ugyldig orgnr, duplikat-id osv.)
  execFileSync(process.execPath, ['data/lederlonn/bygg.mjs'], { stdio: 'pipe' });
  const d = JSON.parse(readFileSync('data/lederlonn/lederlonn.json', 'utf8'));
  assert.ok(d.registreringer.length > 0);
  for (const r of d.registreringer) {
    assert.match(r.kilde_url, /^https:\/\//, `${r.id} mangler kilde-url`);
    assert.equal(typeof r.helaar, 'boolean', `${r.id} helaar`);
    if (r.orgnr !== null) assert.match(r.orgnr, /^\d{9}$/, `${r.id} orgnr`);
    const b = r.belop_kr;
    assert.ok(b.fast_lonn === null || b.fast_lonn > 0, `${r.id} fast lønn`);
    const komp = [b.fast_lonn, b.variabel_lonn, b.pensjon, b.andre_ytelser];
    if (b.total_type === 'oppgitt' && komp.every((v) => v !== null)) {
      const sum = komp.reduce((s: number, v: number) => s + v, 0);
      assert.ok(Math.abs(sum - b.total_godtgjorelse) <= 2000, `${r.id}: sum ${sum} ≠ total ${b.total_godtgjorelse}`);
    }
  }
});

// Utregningen i «Hva betyr dette for deg?» (src/dinskatt.ts), regnet for hånd med satsene for 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beregnSkatt } from '../src/dinskatt.ts';

const naer = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.5, `${a} ≠ ${b}`);

test('600 000 kr i lønn', () => {
  const s = beregnSkatt(600_000);
  naer(s.minstefradrag, 95_700);
  naer(s.alminnelig, 389_760);
  naer(s.fellesskatt, 32_155.2);
  naer(s.kommune + s.fylke, 53_592);
  naer(s.trygdeavgift, 45_600);
  naer(s.trinnskatt, 92_200 * 0.017 + 281_700 * 0.04);
  naer(s.staten, 32_155.2 + 45_600 + 12_835.4);
  naer(s.total, s.staten + 53_592);
});

test('lav lønn: personfradrag og nedre grense for trygdeavgift', () => {
  const s = beregnSkatt(100_000);
  naer(s.minstefradrag, 46_000);
  naer(s.alminnelig, 0);
  naer(s.trygdeavgift, (100_000 - 99_650) * 0.25);
  naer(s.trinnskatt, 0);
  assert.equal(beregnSkatt(0).total, 0);
});

test('høy lønn bruker alle fem trinn', () => {
  const s = beregnSkatt(2_000_000);
  naer(s.trinnskatt, 92_200 * 0.017 + 406_750 * 0.04 + 255_050 * 0.137 + 487_100 * 0.168 + 532_800 * 0.178);
  naer(s.trygdeavgift, 152_000);
});

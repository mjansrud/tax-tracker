// Minimal xlsx-leser: henter første ark som rader av tekst/tall. Bruker `unzip`, som finnes på
// GitHub-runnerne, så vi slipper en tung avhengighet for å lese DFØ sine regneark.
import { execFileSync } from 'node:child_process';

const unx = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function readXlsx(file: string, sheet = 1): (string | number | null)[][] {
  const get = (p: string) => execFileSync('unzip', ['-p', file, p], { maxBuffer: 1 << 28 }).toString('utf8');
  let shared: string[] = [];
  try {
    shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
      .map((m) => unx([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  } catch { /* ingen delte strenger */ }
  const xml = get(`xl/worksheets/sheet${sheet}.xml`);
  const col = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const rows: (string | number | null)[][] = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: (string | number | null)[] = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = /t="(\w+)"/.exec(c[2])?.[1];
      const v = c[3] ? /<v>([\s\S]*?)<\/v>/.exec(c[3])?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3])?.[1] : undefined;
      row[col(c[1])] = v === undefined ? null : t === 's' ? shared[Number(v)] : t === 'str' || t === 'inlineStr' ? unx(v) : Number(v);
    }
    rows.push(Array.from(row, (x) => x ?? null));
  }
  return rows;
}

// Felles hjelpefunksjoner for datapipelinen.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;

export function readCsv(path: string): Record<string, string>[] {
  const lines = readFileSync(join(ROOT, path), 'utf8').trim().split(/\r?\n/);
  const head = lines[0].split(';');
  return lines.slice(1).filter(Boolean).map((l) => {
    const cells = l.split(';');
    return Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? '').trim()]));
  });
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T;
}

export function listJson(dir: string): string[] {
  const p = join(ROOT, dir);
  if (!existsSync(p)) return [];
  return readdirSync(p).filter((f) => f.endsWith('.json')).map((f) => join(dir, f));
}

/** Id-er brukes i URL-er (#n-id), så de må være ASCII-bokstaver, tall og bindestrek. */
export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function num(s: string): number {
  const n = Number(String(s).replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error(`Ikke et tall: «${s}»`);
  return n;
}

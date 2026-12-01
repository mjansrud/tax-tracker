// Sjekker de offisielle kildene for endringer. Laster ned hver kilde, lagrer sjekksum og
// tidspunkt i data/kilder-status.json. Endret sjekksum betyr at en kilde er oppdatert
// (f.eks. nysaldert budsjett), og den nattlige jobben åpner da en PR til gjennomgang.
// Nye tall tas aldri inn uten at build-graph.ts sine kontrollsummer går gjennom.
import { createHash } from 'node:crypto';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const KILDER = {
  saldert: 'https://www.stortinget.no/globalassets/pdf/budsjettsiden/statsbudsjettet-2026/saldert-budsjett-2026.pdf',
  blaa: 'https://stortinget.no/globalassets/pdf/budsjettsiden/blaabok_2026.pdf',
  gul2027: 'https://www.regjeringen.no/contentassets/a3f3b731f8fe42408c1eedb031003a98/no/pdfs/prp202620270001guldddpdfs.pdf',
};

const file = join(ROOT, 'data/kilder-status.json');
const prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const status: Record<string, unknown> = {};
let feil = 0;
for (const [id, url] of Object.entries(KILDER)) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const sha256 = createHash('sha256').update(buf).digest('hex');
    mkdirSync(join(ROOT, 'data/raw'), { recursive: true });
    writeFileSync(join(ROOT, `data/raw/${id}.pdf`), buf);
    const endret = prev[id]?.sha256 && prev[id].sha256 !== sha256;
    status[id] = { url, sha256, bytes: buf.length, sistEndret: endret || !prev[id] ? new Date().toISOString() : prev[id].sistEndret };
    console.log(`${id}: ${endret ? 'ENDRET' : 'uendret'} (${buf.length} bytes)`);
  } catch (e) {
    feil++;
    status[id] = { ...(prev[id] ?? { url }), feil: String(e) };
    console.warn(`${id}: kunne ikke hentes: ${e}`);
  }
}
writeFileSync(file, JSON.stringify(status, null, 2) + '\n');
if (feil === Object.keys(KILDER).length) process.exit(1);

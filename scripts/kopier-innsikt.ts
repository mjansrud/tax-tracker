// Kopierer innsiktsfunnene (data/innsikt/*.json og *.csv) til public/data/innsikt/ slik at nettsiden
// og pressen kan hente dem fra stabile adresser: data/innsikt/index.json, data/innsikt/<id>.json og <id>.csv.
// Grunnlagsfilene (data/innsikt/grunnlag/) ligger i repoet og lenkes dit.
import { readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const fra = join(ROOT, 'data/innsikt');
const til = join(ROOT, 'public/data/innsikt');
if (existsSync(fra)) {
  mkdirSync(til, { recursive: true });
  const filer = readdirSync(fra).filter((f) => /\.(json|csv)$/.test(f));
  for (const f of filer) copyFileSync(join(fra, f), join(til, f));
  console.log(`innsikt: ${filer.length} filer kopiert til public/data/innsikt`);
}

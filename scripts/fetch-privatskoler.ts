// Private grunnskoler og videregående skoler fra Nasjonalt skoleregister (NSR, Utdanningsdirektoratet):
// elevtall per skole og hvem som eier den (skoleeieren får statstilskuddet). Brukes til å fordele
// kap. 228 post 70 og 71 på skoleeierne etter elevtall (beregnet, se build-graph.ts).
// Lagres i data/seed/privatskoler.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';

const API = 'https://data-nsr.udir.no/v4';
const hent = async (url: string, forsok = 4): Promise<any> => {
  for (let i = 0; ; i++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r.json();
    if (i >= forsok) throw new Error(`${url}: HTTP ${r?.status ?? 'nettverksfeil'}`);
    await new Promise((x) => setTimeout(x, 1000 * 2 ** i));
  }
};

const forste = await hent(`${API}/enheter?sidenummer=1&antallPerSide=1000`);
const liste: any[] = [...forste.EnhetListe];
for (let s = 2; s <= forste.AntallSider; s++) liste.push(...(await hent(`${API}/enheter?sidenummer=${s}&antallPerSide=1000`)).EnhetListe);
const private_ = liste.filter((e) => e.ErPrivatskole && e.ErAktiv && e.ErSkole && (e.ErGrunnskole || e.ErVideregaaendeSkole));

const skoler: any[] = [];
for (let i = 0; i < private_.length; i += 8) {
  const del = await Promise.all(private_.slice(i, i + 8).map((e) => hent(`${API}/enhet/${e.Organisasjonsnummer}`)));
  for (const d of del) {
    if (!(d.Elevtall > 0)) continue;
    const eier = d.ForeldreRelasjoner?.find((r: any) => r.Relasjonstype?.Id === '1')?.Enhet;
    // Trinn i grunnskolen (1–10) og videregående (11–13): elevtallet deles etter antall trinn når skolen har begge
    const gs = d.ErGrunnskole && d.SkoletrinnGSFra ? d.SkoletrinnGSTil - d.SkoletrinnGSFra + 1 : 0;
    const vgs = d.ErVideregaaendeSkole && d.SkoletrinnVGSFra ? d.SkoletrinnVGSTil - d.SkoletrinnVGSFra + 1 : 0;
    const andelGs = gs + vgs > 0 ? gs / (gs + vgs) : d.ErGrunnskole ? 1 : 0;
    skoler.push({ orgnr: d.Organisasjonsnummer, navn: d.Navn, kommune: d.Kommune?.Kommunenummer ?? null, elevtall: d.Elevtall,
      gs: Math.round(d.Elevtall * andelGs), vgs: d.Elevtall - Math.round(d.Elevtall * andelGs),
      godkjenning: d.PrivatskoleGodkjenning?.Navn ?? d.PrivatskoleGodkjenning ?? null,
      eier: eier ? { orgnr: eier.Organisasjonsnummer, navn: eier.Navn } : null });
  }
}
if (skoler.length < 200) throw new Error(`Bare ${skoler.length} private skoler med elevtall, forventet flere`);

// Per skoleeier (juridisk enhet). Skoler uten eier i registeret står som sin egen eier.
const eiere = new Map<string, any>();
for (const s of skoler) {
  const e = s.eier && /^\d{9}$/.test(s.eier.orgnr) ? s.eier : { orgnr: s.orgnr, navn: s.navn };
  const x = eiere.get(e.orgnr) ?? eiere.set(e.orgnr, { orgnr: e.orgnr, navn: e.navn, gs: 0, vgs: 0, skoler: [] }).get(e.orgnr);
  x.gs += s.gs; x.vgs += s.vgs; x.skoler.push(s.navn);
}
const ut = [...eiere.values()].sort((a, b) => b.gs + b.vgs - a.gs - a.vgs);
const gs = ut.reduce((t, e) => t + e.gs, 0), vgs = ut.reduce((t, e) => t + e.vgs, 0);
writeFileSync(join(ROOT, 'data/seed/privatskoler.json'), JSON.stringify({
  hentet: new Date().toISOString().slice(0, 10), skoler: skoler.length, elever: { gs, vgs },
  kilde: { tittel: 'Utdanningsdirektoratet: Nasjonalt skoleregister (NSR), private skoler med elevtall og skoleeier', url: 'https://data-nsr.udir.no/swagger/index.html', data: `${API}/enheter` },
  merknad: 'Elevtallet er det NSR oppgir for skolen nå. En skole med både grunnskole og videregående deles etter antall trinn. NSR har ikke elevtall for de fleste private videregående skolene, så bare grunnskolene brukes.',
  eiere: ut,
}, null, 1) + '\n');
console.log(`privatskoler.json: ${skoler.length} skoler, ${ut.length} skoleeiere, ${gs} elever i grunnskolen og ${vgs} i videregående`);

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { slug, num } from './lib.ts';

// Grafen er delt i kjerne (graph.json) og detaljer (detaljer.json); testene ser på begge slått sammen
const lesGraf = () => ({ ...JSON.parse(readFileSync('public/data/graph.json', 'utf8')), ...JSON.parse(readFileSync('public/data/detaljer.json', 'utf8')) });

test('slug gir trygge id-er', () => {
  assert.equal(slug('Sykdom, arbeidsavklaring og uføretrygd'), 'sykdom-arbeidsavklaring-og-uforetrygd');
  assert.equal(slug('Høyesterett'), 'hoyesterett');
  assert.equal(slug('Kap. 732 – Regionale helseforetak'), 'kap-732-regionale-helseforetak');
});

test('num tåler mellomrom og komma', () => {
  assert.equal(num('2 965 172 156'), 2965172156);
  assert.equal(num('352070,0'), 352070);
  assert.throws(() => num('abc'));
});

test('grafen bygges og summene stemmer', () => {
  execFileSync(process.execPath, ['scripts/build-graph.ts'], { stdio: 'pipe' });
  const g = lesGraf();
  const ut = g.flyt.filter((f: any) => f.fra === 'statskassen').reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(ut, 2_965_172_156_000);
  for (const s of g.signaler) for (const n of s.noder) assert.ok(g.noder[n], `signal ${s.id} → ${n}`);
  // Hver node med utgående flyt skal ikke gi bort mer enn den får inn
  const inn: Record<string, number> = {}, out: Record<string, number> = {};
  for (const f of g.flyt) { inn[f.til] = (inn[f.til] ?? 0) + f.belop; out[f.fra] = (out[f.fra] ?? 0) + f.belop; }
  // Negative poster (fratrekk) er ikke strømmer, så et kapittel kan gi ut mer enn summen sin, men bare med fratrekkene.
  const neg: Record<string, number> = {};
  for (const n of Object.values<any>(g.noder)) if (n.type === 'post' && n.belop < 0) neg['kap-' + n.kap] = (neg['kap-' + n.kap] ?? 0) - n.belop;
  for (const id of Object.keys(out)) if (inn[id] !== undefined && id !== 'statskassen') assert.ok(out[id] <= inn[id] + (neg[id] ?? 0) + 1, `${id} gir mer enn den får`);
});

test('KOSTRA: kommunene får tall og mottakeren Kommunene får rammetilskuddet', () => {
  const g = lesGraf();
  assert.ok(g.kostra, 'kostra mangler');
  assert.ok(Object.keys(g.kostra.kommuner).length > 300);
  assert.equal(g.kostra.median.length, g.kostra.omrader.length);
  const inn = g.flyt.filter((f: any) => f.til === 'mottaker-kommunene').reduce((s: number, f: any) => s + f.belop, 0);
  assert.ok(inn > 200e9, `Kommunene får bare ${inn}`);
});

test('Statsregnskapet: kapitlene har regnskap, og summen for fjoråret er rimelig', () => {
  const g = lesGraf();
  const y = String(g.meta.aar - 1);
  const kap = Object.values<any>(g.noder).filter((n) => n.type === 'kapittel');
  const med = kap.filter((n) => n.regnskap?.[y]);
  assert.ok(med.length > 300, `bare ${med.length} kapitler har regnskap ${y}`);
  const sum = med.reduce((s, n) => s + n.regnskap[y].regnskap, 0);
  assert.ok(sum > 2.5e12 && sum < 4e12, `regnskap ${y} er ${sum}`);
  assert.ok(g.kilder[`regnskap${y}`]?.url, 'kilde mangler');
});

test('Rammetilskuddet kan følges helt ned til hver kommune, og summen stemmer', () => {
  const g = lesGraf();
  const inn = g.flyt.filter((f: any) => f.til === 'mottaker-kommunene').reduce((s: number, f: any) => s + f.belop, 0);
  const ut = g.flyt.filter((f: any) => f.fra === 'mottaker-kommunene');
  assert.ok(ut.length > 300, `bare ${ut.length} kommuner`);
  assert.equal(ut.reduce((s: number, f: any) => s + f.belop, 0), inn);
  assert.ok(g.noder['kommune-4601']?.kommune?.innbyggere > 0);
});

test('Støtteregisteret: Enova har navngitte mottakere og summen stemmer', () => {
  const g = lesGraf();
  const e = g.stotte?.givere.find((x: any) => x.navn === 'ENOVA SF');
  assert.ok(e, 'Enova mangler');
  assert.equal(e.node, 'post-1428-50'); // bladnoden, så mottakerne kan drilles fra posten
  assert.ok(e.mottakere.length > 50);
  const s = e.mottakere.reduce((a: number, m: any) => a + m.sum, 0) + e.resten.sum;
  assert.ok(Math.abs(s - e.sum) < 1000, `${s} ≠ ${e.sum}`);
});

test('Pristilskudd, IMDi-tilskudd og investeringstilskudd fordeles helt ut på mottakerne', () => {
  const g = lesGraf();
  const ut = (fra: string) => g.flyt.filter((f: any) => f.fra === fra);
  const inn = (til: string) => g.flyt.filter((f: any) => f.til === til).reduce((a: number, f: any) => a + f.belop, 0);
  const p = ut('post-1150-73');
  assert.ok(p.some((f: any) => f.til === 'pris-911608103'), 'Felleskjøpet Agri mangler under pristilskudd');
  assert.equal(p.reduce((a: number, f: any) => a + f.belop, 0), inn('post-1150-73'));
  for (const post of ['post-671-60', 'post-671-61', 'post-672-60', 'post-760-63']) {
    const f = ut(post);
    if (!g.kilder[post === 'post-760-63' ? 'husbanken' : 'imdi']) continue;
    assert.ok(f.length > 50 && f.every((x: any) => x.til.startsWith('kommune-')), post);
    assert.equal(f.reduce((a: number, x: any) => a + x.belop, 0), inn(post));
  }
});

test('CO2-kompensasjonen fordeles på foretak med org.nr.', () => {
  const g = lesGraf();
  if (!g.kilder.co2) return;
  const f = g.flyt.filter((x: any) => x.fra === 'mottaker-co2-kompensasjon');
  assert.ok(f.length > 20);
  assert.ok(f.every((x: any) => /^\d{9}$/.test(g.noder[x.til].orgnr)));
  assert.ok(g.noder['co2-917537534'], 'Hydro Aluminium AS mangler');
});

test('Landbrukets utviklingsfond fordeles på ordningene', () => {
  const g = lesGraf();
  if (!g.kilder.luf) return;
  const f = g.flyt.filter((x: any) => x.fra === 'post-1150-50');
  assert.ok(f.length > 20);
  assert.equal(f.reduce((a: number, x: any) => a + x.belop, 0), g.flyt.filter((x: any) => x.til === 'post-1150-50').reduce((a: number, x: any) => a + x.belop, 0));
});

test('Investeringslånene til sykehusbygg står per prosjekt og summerer til posten', () => {
  const g = lesGraf();
  if (!g.kilder.sykehuslan) return;
  const f = g.flyt.filter((x: any) => x.fra === 'post-732-82');
  assert.ok(f.length >= 10 && f.every((x: any) => x.kilde === 'sykehuslan'));
  assert.equal(f.reduce((a: number, x: any) => a + x.belop, 0), g.noder['post-732-82'].belop);
});

test('Øremerkede poster til Forskningsrådet og Enova går til mottakeren', () => {
  const g = lesGraf();
  for (const [post, til] of [['post-1850-73', 'mottaker-forskningsradet'], ['post-1410-73', 'mottaker-forskningsradet'], ['post-1825-50', 'mottaker-enova']]) {
    if (!g.noder[post]) continue;
    assert.ok(g.flyt.some((f: any) => f.fra === post && f.til === til), `${post} går ikke til ${til}`);
  }
});

test('Statlige virksomheter med eget kapittel får profil med drifts- og investeringspostene', () => {
  let I: any; try { I = JSON.parse(readFileSync('public/data/mottakere/indeks.json', 'utf8')); } catch { return; }
  if (!I.noder['kap-1760']) return;
  assert.equal(I.noder['kap-1760'], '916075855'); // Forsvarsmateriell
  assert.ok(I.noder['kap-1710']); // Forsvarsbygg
});

test('Havbruksfondet fordeles på kommunene og fylkeskommunene', () => {
  const g = lesGraf();
  if (!g.kilder.havbruksfondet) return;
  const f = g.flyt.filter((x: any) => x.fra === 'post-919-60');
  assert.ok(f.length > 100 && f.every((x: any) => /^(kommune|fylke)-/.test(x.til)));
  assert.ok(f.some((x: any) => x.til.startsWith('fylke-')));
  assert.equal(f.reduce((a: number, x: any) => a + x.belop, 0), g.flyt.filter((x: any) => x.til === 'post-919-60').reduce((a: number, x: any) => a + x.belop, 0));
});

test('Helseforetakene: hvert RHF fordeles på sine foretak, og summen stemmer', () => {
  const g = lesGraf();
  for (const rhf of ['helse-sor-ost', 'helse-vest', 'helse-midt-norge', 'helse-nord']) {
    const id = 'mottaker-' + rhf;
    const inn = g.flyt.filter((f: any) => f.til === id).reduce((s: number, f: any) => s + f.belop, 0);
    const ut = g.flyt.filter((f: any) => f.fra === id);
    assert.ok(ut.length >= 5, `${rhf} har bare ${ut.length} foretak`);
    assert.equal(ut.reduce((s: number, f: any) => s + f.belop, 0), inn);
  }
  assert.ok(g.noder['hf-993467049']?.helse?.aar);
});

test('Forskningsrådet: pengene kan følges til navngitte institusjoner, og summen stemmer', () => {
  const g = lesGraf();
  const sum = (fra: string) => g.flyt.filter((f: any) => f.fra === fra).reduce((s: number, f: any) => s + f.belop, 0);
  const inn = (til: string) => g.flyt.filter((f: any) => f.til === til).reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(sum('mottaker-forskningsradet'), inn('mottaker-forskningsradet'));
  assert.equal(sum('forsk-uoh-sektor'), inn('forsk-uoh-sektor'));
  assert.ok(g.noder['forsk-universitetet-i-oslo'], 'UiO mangler');
});

test('Kulturrådet: Norsk kulturfond følges til navngitte mottakere med faktiske vedtak', () => {
  const g = lesGraf();
  const ut = g.flyt.filter((f: any) => f.fra === 'post-320-55');
  const inn = g.flyt.filter((f: any) => f.til === 'post-320-55').reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(ut.reduce((s: number, f: any) => s + f.belop, 0), inn);
  assert.ok(ut.every((f: any) => f.kilde === 'kultur'));
  assert.ok(ut.filter((f: any) => g.noder[f.til].orgnr).length >= 20, 'for få navngitte organisasjoner');
  assert.ok(g.noder['kultur-post-320-55'] === undefined);
  assert.ok(g.stotte.givere.some((x: any) => x.kilde === 'kultur' && x.node === 'post-320-55'));
});

test('Ytelser: antall mottakere per trygd er koblet til riktig kapittel', () => {
  const g = lesGraf();
  const ap = g.ytelser.rader.find((r: any) => r.navn === 'Alderspensjon');
  assert.equal(ap.node, 'kap-2670');
  assert.ok(ap.personer > 900000 && ap.sum / ap.personer > 200000);
  assert.ok(g.ytelser.rader.every((r: any) => r.node && g.noder[r.node]));
});

test('Innkjøpere: hver innkjøper er koblet til en node og har navngitte leverandører med kilde', () => {
  const g = lesGraf();
  assert.ok(g.kjopere.length >= 10);
  for (const k of g.kjopere) {
    assert.ok(k.node && g.noder[k.node], `${k.id} mangler node`);
    assert.ok(g.kilder[k.kilde], `${k.id} mangler kilde`);
    assert.ok(k.topp.length > 0);
  }
  assert.equal(g.kjopere.find((k: any) => k.id === 'statens-vegvesen').node, 'kap-1320');
});

test('Jordbruk: direkte tilskudd følges til fylke og navngitte foretak, og summen stemmer', () => {
  const g = lesGraf();
  const sum = (fra: string) => g.flyt.filter((f: any) => f.fra === fra).reduce((s: number, f: any) => s + f.belop, 0);
  const inn = (til: string) => g.flyt.filter((f: any) => f.til === til).reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(sum('post-1150-74'), inn('post-1150-74'));
  assert.equal(sum('landbruk-34'), inn('landbruk-34'));
  assert.ok(g.landbruk.antall > 30000);
  assert.ok(g.flyt.some((f: any) => f.fra === 'landbruk-34' && g.noder[f.til].orgnr));
});

test('Kontroll: hvert ledd sender videre det det får inn, og antallet kontroller eksporteres', () => {
  const g = lesGraf();
  assert.ok(g.kontroll.antall > 300);
  const inn = new Map<string, number>(), ut = new Map<string, number>();
  for (const f of g.flyt) { inn.set(f.til, (inn.get(f.til) ?? 0) + f.belop); ut.set(f.fra, (ut.get(f.fra) ?? 0) + f.belop); }
  const neg = (id: string) => Object.values<any>(g.noder).filter((n) => n.type === 'post' && `kap-${n.kap}` === id && n.belop < 0).reduce((s, n) => s + n.belop, 0);
  for (const [id, u] of ut) if (id !== 'statskassen' && inn.has(id)) assert.equal(inn.get(id), u + neg(id), id);
});

test('Dekning: utgiftene er klassifisert etter hvor langt de kan følges, og summen stemmer', () => {
  const g = lesGraf();
  const sum = Object.values<number>(g.dekning).reduce((a, b) => a + b, 0);
  const ut = g.flyt.filter((f: any) => f.fra === 'statskassen').reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(sum, ut);
  assert.ok(g.dekning.navngitt > 4e11);
  assert.ok(g.noder['mottaker-nrk'] && g.noder['mottaker-bane-nor']);
});

test('Alle navn som vises er tekst (ingen null fra kildene)', () => {
  const g = lesGraf();
  for (const k of g.kjopere ?? []) for (const l of k.topp) assert.equal(typeof l.navn, 'string', `${k.id} ${l.orgnr}`);
  for (const gi of g.stotte?.givere ?? []) for (const m of gi.mottakere) assert.equal(typeof m.navn, 'string', `${gi.navn} ${m.orgnr}`);
  for (const n of Object.values<any>(g.noder)) assert.equal(typeof n.navn, 'string', n.id);
});

test('Momskompensasjon: post 1632.61 fordelt på kommunene og fylkeskommunene, og summen stemmer', () => {
  const g = lesGraf();
  const ut = g.flyt.filter((f: any) => f.fra === 'post-1632-61');
  const inn = g.flyt.filter((f: any) => f.til === 'post-1632-61').reduce((s: number, f: any) => s + f.belop, 0);
  assert.equal(ut.reduce((s: number, f: any) => s + f.belop, 0), inn);
  assert.ok(ut.length > 300);
  assert.ok(ut.every((f: any) => /^(kommune|fylke)-/.test(f.til)));
});

test('Persontog: vederlaget i årsrapporten summerer til regnskapet for post 1352.70', () => {
  const d = JSON.parse(readFileSync('data/seed/persontog-2025.json', 'utf8'));
  const sum = d.avtaler.reduce((s: number, a: any) => s + a.utbetalt, 0);
  assert.ok(Math.abs(sum - d.total) <= 2, `${sum} vs ${d.total}`); // tabellen er avrundet til hele tusen
  const g = lesGraf();
  const ut = g.flyt.filter((f: any) => f.fra === 'post-1352-70');
  assert.ok(ut.some((f: any) => f.til === 'tog-984661177'), 'Vygruppen mangler');
});

test('Tilskudd.no og byområdene: postene fordeles uten at kroner forsvinner', () => {
  const g = lesGraf();
  const sum = (fn: (f: any) => boolean) => g.flyt.filter(fn).reduce((s: number, f: any) => s + f.belop, 0);
  for (const p of [...(g.tilskudd?.poster ?? []).map((x: any) => x.node), 'post-1332-66']) {
    assert.equal(sum((f) => f.fra === p), sum((f) => f.til === p), p);
  }
  assert.ok((g.tilskudd?.poster ?? []).length >= 20);
  assert.ok(g.dekning.lan > 0, 'lånetransaksjoner skal skilles ut');
});

test('Ytelsesdimensjoner: uføretrygd og AAP kan deles opp, med kilde og uttrekk på hver', () => {
  const g = lesGraf();
  const Y = g.ytelseDimensjoner?.ytelser ?? [];
  const ufore = Y.find((y: any) => y.node === 'post-2655-70');
  assert.ok(ufore, 'uføretrygd mangler');
  for (const id of ['kjonn', 'alder', 'landbakgrunn', 'fylke', 'kommune']) assert.ok(ufore.dimensjoner.some((d: any) => d.id === id), id);
  for (const y of Y) for (const d of y.dimensjoner) {
    assert.ok(d.kilde?.url && d.uttrekk && d.aar, `${y.node}/${d.id} mangler kilde`);
    assert.ok(d.rader.every((r: any) => r.antall >= 0 && (r.prosent == null || (r.prosent >= 0 && r.prosent <= 100))), `${y.node}/${d.id}`);
  }
  const kommune = ufore.dimensjoner.find((d: any) => d.id === 'kommune');
  assert.ok(kommune.rader.length > 300, 'for få kommuner');
  // Kryss fylke × alder × kjønn: unge i Nordland skal kunne slås opp
  for (const y of Y.filter((y: any) => ['post-2655-70', 'post-2651-70'].includes(y.node))) {
    const k = y.dimensjoner.find((d: any) => d.id === 'fylke-alder')?.kryss;
    assert.ok(k, `${y.node} mangler fylke-alder`);
    const ung = k.rader.filter((r: any) => r.fylke === 'Nordland' && /^18-/.test(r.alder) && r.kjonn === 'Begge kjønn');
    assert.equal(ung.length, 1, `${y.node}: unge i Nordland`);
    assert.ok(ung[0].antall > 0 && ung[0].prosent > 0);
  }
  // Alderspensjon: dimensjonene vises, men beløpet fordeles ikke etter antall (pensjonen per person varierer for mye)
  const ap = Y.find((y: any) => y.node === 'kap-2670');
  assert.ok(ap && ap.fordel === false && ap.fordelGrunn, 'alderspensjon skal ha fordel: false med grunn');
  for (const id of ['kjonn', 'alder', 'fylke', 'bosetting']) assert.ok(ap.dimensjoner.some((d: any) => d.id === id), `alderspensjon/${id}`);
  // «Kommune (aldersjustert)» for begge ytelsene, med alle kommunene; grunnlaget sendes ikke til appen
  for (const y of Y.filter((y: any) => ['post-2655-70', 'post-2651-70'].includes(y.node))) {
    const kj = y.dimensjoner.find((d: any) => d.id === 'kommune-aldersjustert'), km = y.dimensjoner.find((d: any) => d.id === 'kommune');
    assert.ok(kj && kj.rader.length >= km.rader.length * 0.95, `${y.node} mangler kommune-aldersjustert`);
    assert.ok(!y.kommuneBef && !y.kommuneAlder, `${y.node}: grunnlaget skal ikke med i appen`);
  }
});

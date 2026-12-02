"""Kjører alle innsiktsanalysene og skriver data/innsikt/index.json.

Analysene leser bare filer i data/innsikt/grunnlag/, så resultatet er reproduserbart uten nett.
For å oppdatere grunnlaget:  python3 -I analyse/hent_dfo.py && python3 -I analyse/hent_ssb.py &&
                             python3 -I analyse/hent_ted.py && python3 -I analyse/hent_brreg.py
Kjør:  python3 -I analyse/bygg.py
"""
import json
import runpy
import sys
from pathlib import Path

HER = Path(__file__).resolve().parent
UT = HER.parent / 'data/innsikt'
ANALYSER = ['treffsikkerhet.py', 'merutgifter.py', 'konsulenter.py', 'konkurranse.py', 'lonnsvekst.py', 'riksrevisjonen.py', 'tidsserier.py', 'profiler.py']  # profiler.py må være sist

sys.path.insert(0, str(HER))
from felles import datagrunnlag_dato  # noqa: E402
for a in ANALYSER:
    runpy.run_path(str(HER / a), run_name='__main__')

# Rekkefølgen her er rekkefølgen funnene vises i (viktigst først).
REKKEFØLGE = ['flere-signaler', 'overslag-samme-retning', 'brukt-mer-enn-bevilget', 'ubrukt-overfort', 'brukt-mindre-enn-vedtatt', 'ett-tilbud', 'uten-konkurranse', 'dominerende-leverandorer', 'eneste-tilbyder', 'staten-vokser', 'konsulenter-staten', 'riksrevisjonen-forbehold']
funn = {p.stem: json.loads(p.read_text()) for p in UT.glob('*.json') if p.stem not in ('index', 'tidsserier')}
ukjent = sorted(set(funn) - set(REKKEFØLGE))
if ukjent:
    raise SystemExit(f'Funn uten plass i REKKEFØLGE: {ukjent}')
index = {
    'skjema': 'skatteflyt/innsikt v0.1 (se docs/innsikt.md)',
    'grunnlag_hentet': datagrunnlag_dato(),
    'funn': [{'id': f['id'], 'tema': f.get('tema'), 'tittel': f['tittel'], 'tall': f['tall'], 'ingress': f['ingress'],
              'fil': f'data/innsikt/{f["id"]}.json', 'csv': f.get('csv'), 'skript': f['skript']}
             for f in (funn[i] for i in REKKEFØLGE if i in funn)],
}
(UT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1) + '\n')
print(f'index.json: {len(index["funn"])} funn')


# docs/innsikt.md lages fra de samme dataene, så teksten aldri avviker fra tallene.
def md_tabell(rader: list[dict]) -> str:
    if not rader:
        return ''
    k = list(rader[0])
    linjer = ['| ' + ' | '.join(k) + ' |', '|' + '---|' * len(k)]
    linjer += ['| ' + ' | '.join(str(r[x]) for x in k) + ' |' for r in rader]
    return '\n'.join(linjer) + '\n'


md = [
    '# Innsikt: mønstre i offentlig pengebruk',
    '',
    'Denne siden lages automatisk av `analyse/bygg.py` fra filene i `data/innsikt/`. Ikke rediger den for hånd.',
    '',
    'Hvert funn er et spørsmål verdt å stille, ikke en konklusjon. Alle funn har metode, kilder, forbehold og mulige',
    'legitime forklaringer, og radene bak hvert tall kan lastes ned som CSV. Analysene leser bare filer i',
    '`data/innsikt/grunnlag/`, som er hentet fra offentlige kilder med skriptene `analyse/hent_*.py`.',
    '',
    '## Slik etterprøver du',
    '',
    '```bash',
    'npm run innsikt:fetch   # henter grunnlaget på nytt fra DFØ, SSB, TED og Enhetsregisteret',
    'npm run innsikt         # kjører analysene og skriver data/innsikt/*.json, *.csv og denne siden',
    'npm test                # kontrollerer at hvert funn har kilder, metode, forbehold og CSV',
    '```',
    '',
    'Stabile adresser på nettsiden: `data/innsikt/index.json`, `data/innsikt/<id>.json` og `data/innsikt/<id>.csv`.',
    '',
    '## Funn',
    '',
]
for f in index['funn']:
    md.append(f'- [{f["tittel"]}](#{f["id"]})')
md.append('')
for i in index['funn']:
    f = funn[i['id']]
    md += [f'<a id="{f["id"]}"></a>', f'### {f["tittel"]}', '', f'**{f["tall"]["tekst"]}**', '', f['ingress'], '']
    if f.get('hvorfor_viktig'):
        md += [f'*Hvorfor det betyr noe:* {f["hvorfor_viktig"]}', '']
    for nøkkel, tittel in (('tabell', 'tabell_tittel'), ('tabell_under', 'tabell_under_tittel'), ('tabell_marked', 'tabell_marked_tittel')):
        if f.get(nøkkel):
            if tittel and f.get(tittel):
                md += [f'**{f[tittel]}**', '']
            md += [md_tabell(f[nøkkel])]
    md += ['**Metode.** ' + f['metode'], '']
    md += ['**Forbehold.**', ''] + [f'- {x}' for x in f['forbehold']] + ['']
    md += ['**Mulige legitime forklaringer.**', ''] + [f'- {x}' for x in f['legitime_forklaringer']] + ['']
    md += ['**Tips til journalister.**', ''] + [f'- {x}' for x in f['vinkler_for_presse']] + ['']
    md += ['**Slik etterprøver du.** ' + f['etterprov'], '']
    kilder = f['kilder'] if len(f['kilder']) <= 4 else f['kilder'][:2] + [{'tittel': f'… og {len(f["kilder"]) - 2} filer til fra samme kilde (se JSON)', 'url': ''}]
    md += ['**Kilder.**', ''] + [f'- [{k["tittel"]}]({k["url"]})' if k['url'] else f'- {k["tittel"]}' for k in kilder] + ['']
    md += [f'Data: [`{f["csv"]}`](../{f["csv"]}) · Skript: [`{f["skript"]}`](../{f["skript"]}) · Grunnlag hentet {f["grunnlag_hentet"]}', '']
(HER.parent / 'docs/innsikt.md').write_text('\n'.join(md))
print('docs/innsikt.md skrevet')

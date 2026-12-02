"""Universiteter og høyskoler sammenlignet: kostnad per studiepoeng og per publiseringspoeng.

Kilde: DBH (HK-dir), tabell 902 (driftskostnader), 900 (studiepoeng) og 373 (publiseringspoeng),
hentet med analyse/hent_dbh.py til data/innsikt/grunnlag/dbh-uh.csv.

Funn:
  universiteter   Statlige universiteter og høyskoler som koster mye mer eller mindre enn det de produserer skulle tilsi

Kjør: python3 -I analyse/universiteter.py
"""
import statistics
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from felles import les, nok, prosent, skriv_funn  # noqa: E402

HENTET = '2026-12-02'  # da grunnlaget ble hentet (analyse/hent_*.py)
SKRIPT = 'analyse/universiteter.py'
GRENSE = 0.15
# Høgskolen i Innlandet ble Universitetet i Innlandet i 2025 og fikk ny kode i DBH
SAMME = {'0264': '1177'}
# Kunsthøgskolene har kunstnerisk utviklingsarbeid i stedet for publiseringspoeng, og Samisk høgskole har et eget
# samfunnsoppdrag med svært få studenter. De er med i tabellen, men ikke i sammenligningen.
UTENFOR = {'1210': 'kunstfag, publiserer ikke vitenskapelig', '1220': 'kunstfag, publiserer ikke vitenskapelig',
           '0217': 'eget samfunnsoppdrag med svært få studenter'}
KILDER = [
    {'tittel': 'DBH (HK-dir) tabell 902: Økonomi per institusjon', 'url': 'https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/okonomi', 'lisens': 'NLOD'},
    {'tittel': 'DBH (HK-dir) tabell 900: Studiepoengproduksjon', 'url': 'https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/studenter', 'lisens': 'NLOD'},
    {'tittel': 'DBH (HK-dir) tabell 373: Publiseringspoeng', 'url': 'https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/forskning', 'lisens': 'NLOD'},
]


def statlig(kode: str) -> bool:
    return kode[:2] in ('11', '12', '02')


def type_(kode: str) -> str:
    return 'universitet' if kode.startswith('11') else 'høyskole'


def modell(rader: list[dict]) -> tuple[float, float]:
    """Kostnad = a · studiepoeng + b · publiseringspoeng, minste kvadraters metode uten konstantledd."""
    s11 = sum(r['sp'] ** 2 for r in rader); s22 = sum(r['pp'] ** 2 for r in rader); s12 = sum(r['sp'] * r['pp'] for r in rader)
    t1 = sum(r['sp'] * r['kost'] for r in rader); t2 = sum(r['pp'] * r['kost'] for r in rader)
    d = s11 * s22 - s12 ** 2
    return (t1 * s22 - t2 * s12) / d, (s11 * t2 - s12 * t1) / d


def main():
    data = defaultdict(dict)
    for r in les('dbh-uh.csv'):
        kode = SAMME.get(r['institusjonskode'], r['institusjonskode'])
        if not statlig(kode) or not r['driftskostnader_kr']:
            continue
        data[int(r['aar'])][kode] = {'kode': kode, 'navn': r['institusjon'], 'kost': float(r['driftskostnader_kr']),
                                     'sp': float(r['studiepoeng_60'] or 0), 'pp': float(r['publiseringspoeng'] or 0)}
    år = sorted(data)[-2:]
    a1 = år[-1]
    for å in år:
        med = [x for k, x in data[å].items() if k not in UTENFOR]
        a, b = modell(med)
        for x in data[å].values():
            x['ventet'] = a * x['sp'] + b * x['pp']
            x['avvik'] = x['kost'] / x['ventet'] - 1
            x['ksp'] = x['kost'] / x['sp'] if x['sp'] else None
            x['kpp'] = x['kost'] / x['pp'] if x['pp'] else None
        data[å]['_modell'] = (a, b)
        for t in ('universitet', 'høyskole'):
            g = [x for k, x in data[å].items() if k != '_modell' and k not in UTENFOR and type_(k) == t]
            for x in g:
                andre = [y for y in g if y is not x]
                x['med_ksp'] = statistics.median(y['ksp'] for y in andre)
                x['med_kpp'] = statistics.median(y['kpp'] for y in andre)
    a, b = data[a1]['_modell']
    rader, liste = [], []
    for kode, x in sorted(data[a1].items(), key=lambda kv: (kv[0] == '_modell', kv[0])):
        if kode == '_modell':
            continue
        f = data[år[0]].get(kode)
        med = kode not in UTENFOR
        begge = med and f and abs(x['avvik']) >= GRENSE and abs(f['avvik']) >= GRENSE and (x['avvik'] > 0) == (f['avvik'] > 0)
        rad = {
            'institusjonskode': kode, 'institusjon': x['navn'], 'type': type_(kode), 'med_i_sammenligningen': med, 'utenfor_fordi': UTENFOR.get(kode, ''),
            f'driftskostnader_{a1}_kr': round(x['kost']), f'studiepoeng_60_{a1}': round(x['sp'], 1), f'publiseringspoeng_{a1}': round(x['pp'], 1),
            f'kr_per_60_studiepoeng_{a1}': round(x['ksp']) if x['ksp'] else '', 'median_samme_type_kr_per_60_studiepoeng': round(x['med_ksp']) if med else '',
            f'kr_per_publiseringspoeng_{a1}': round(x['kpp']) if x['kpp'] else '', 'median_samme_type_kr_per_publiseringspoeng': round(x['med_kpp']) if med else '',
            f'forventet_kostnad_{a1}_kr': round(x['ventet']) if med else '', f'forskjell_fra_forventet_{a1}_pst': round(x['avvik'] * 100, 1) if med else '',
            f'forskjell_fra_forventet_{år[0]}_pst': round(f['avvik'] * 100, 1) if med and f else '',
            'avvik': ('høyere' if x['avvik'] > 0 else 'lavere') if begge else '',
        }
        rader.append(rad)
        if begge:
            liste.append((x, f))
    rader.sort(key=lambda r: -(r[f'forskjell_fra_forventet_{a1}_pst'] if r[f'forskjell_fra_forventet_{a1}_pst'] != '' else -999))
    liste.sort(key=lambda p: -p[0]['avvik'])
    hoy = [p for p in liste if p[0]['avvik'] > 0]
    tot = sum(x['kost'] for k, x in data[a1].items() if k != '_modell')
    kr = lambda v: f"{round(v / 1000) * 1000:,}".replace(',', ' ') + ' kr'
    tab = lambda r: {'Institusjon': r['institusjon'], 'Kr per 60 studiepoeng': kr(r[f'kr_per_60_studiepoeng_{a1}']),
                     'Kr per publiseringspoeng': kr(r[f'kr_per_publiseringspoeng_{a1}']) if r[f'kr_per_publiseringspoeng_{a1}'] else '–',
                     'Mot forventet': prosent(r[f'forskjell_fra_forventet_{a1}_pst'] / 100) if r['med_i_sammenligningen'] else 'ikke med'}
    skriv_funn({
        'id': 'universiteter',
        'tema': 'Universiteter og høyskoler',
        'tittel': (f"{' og '.join(p[0]['navn'] for p in hoy)} koster minst {prosent(min(p[0]['avvik'] for p in hoy))} mer enn studiepoengene og "
                   f"forskningen deres tilsier, før det er tatt hensyn til fagene" if hoy else "Ingen statlige universiteter skiller seg tydelig ut på kostnad"),
        'tall': {'verdi': round(tot), 'enhet': 'kr', 'tekst': f"{nok(tot)} i driftskostnader i {a1}"},
        'ingress': (f"De statlige universitetene og høyskolene brukte {nok(tot)} i {a1}. De produserer to ting: studiepoeng og forskning. "
                    f"Ser vi på dem samlet, koster 60 studiepoeng (ett års studier) i gjennomsnitt {kr(a)} og ett publiseringspoeng {kr(b)}. "
                    f"Med de prisene regner vi ut hva hver institusjon «burde» koste. {len(liste)} institusjoner ligger minst {prosent(GRENSE)} over eller under "
                    f"både i {år[0]} og {a1}."),
        'hvorfor_viktig': ("Universitetene og høyskolene får nesten alle pengene sine fra staten. Kostnad per studiepoeng alene straffer dem som forsker "
                           "mye, og kostnad per publikasjon straffer dem som underviser mye. Derfor ser vi på begge samtidig."),
        'metode': (f"Driftskostnader (DBH tabell 902), studiepoeng i 60-studiepoengsenheter (tabell 900, all ny produksjon) og publiseringspoeng (tabell 373) "
                   f"per institusjon. Kostnad per studiepoeng og per publiseringspoeng sammenlignes med midten av institusjoner av samme type (universiteter "
                   f"for seg, høyskoler for seg). For regelen bruker vi en enkel modell: driftskostnad = a × studiepoeng + b × publiseringspoeng, tilpasset "
                   f"med minste kvadraters metode på alle de {len([k for k in data[a1] if k not in UTENFOR and k != '_modell'])} statlige institusjonene hvert år. "
                   f"Forskjellen mellom faktisk og forventet kostnad er avviket. En institusjon er med på listen når avviket er minst {prosent(GRENSE)} i "
                   f"samme retning både i {år[0]} og {a1}. Private høyskoler er ikke med."),
        'tabell': [tab(r) for r in rader if r['med_i_sammenligningen']], 'tabell_tittel': f'Statlige universiteter og høyskoler {a1}, mest over forventet først',
        'kilder': KILDER,
        'forbehold': [
            "Fagene koster ulikt. Medisin, veterinærfag, odontologi, lab- og kunstfag koster mye mer per student enn samfunnsfag. Institusjoner med "
            "mange slike fag (for eksempel NMBU med veterinærutdanningen og UiT med medisin) vil ligge over i en modell som ikke skiller mellom fag.",
            "Publiseringspoeng måler bare vitenskapelige artikler og bøker, ikke formidling, innovasjon, oppdrag eller kunstnerisk arbeid.",
            "Driftskostnadene omfatter også oppdrag og eksternt finansiert forskning, museer, bygg og drift av campus. Institusjoner med mange "
            "campuser eller store museer får høyere kostnad.",
            "Modellen er en enkel tilpasning til tallene, ikke en norm for hva institusjonene skal koste. Den viser hvem som skiller seg ut, ikke hvorfor.",
            f"Norges musikkhøgskole, Arkitektur- og designhøgskolen og Samisk høgskole er ikke med i sammenligningen ({UTENFOR['1210']}; {UTENFOR['0217']}).",
        ],
        'legitime_forklaringer': [
            "Dyre fag som medisin, veterinærfag og laboratoriefag krever mer utstyr og tettere oppfølging.",
            "Desentraliserte studiesteder og campuser i distriktene er et politisk mål som koster mer per student.",
            "Lav kostnad kan bety effektiv drift, men også store kull og lite oppfølging av hver student.",
        ],
        'vinkler_for_presse': [
            (f"{hoy[0][0]['navn']}: hvor mye av forskjellen skyldes fagene, og hvor mye er drift?" if hoy else "Hvem bruker mest per studiepoeng?"),
            "Hvilke institusjoner får mye ut av pengene, og hva gjør de annerledes?",
            "Sammenlign med regjeringens krav om effektivisering (ABE-reformen) i sektoren.",
        ],
        'etterprov': ("CSV-en har kostnad, studiepoeng og publiseringspoeng for hver institusjon. Hent de samme tallene fra DBH (tabell 902, 900 og 373) "
                      "for institusjonskoden, og del kostnaden på studiepoengene og publiseringspoengene."),
        'skript': SKRIPT,
        'hentet': HENTET,
        'aar': a1,
        'modell': {'kr_per_60_studiepoeng': round(a), 'kr_per_publiseringspoeng': round(b)},
        'regel': {'grense': GRENSE},
    }, rader)
    for x, f in liste:
        print(' ', x['navn'], round(x['avvik'] * 100), round(f['avvik'] * 100))


if __name__ == '__main__':
    main()

"""Henter DFØ sine desemberrapporter fra statsregnskapet for flere år og lagrer dem som CSV.

Kilde: DFØ, månedlige rapporter fra statsregnskapet (NLOD). For hvert år hentes
  - utgifter per kapittel og post (overført, bevilgning, samlet bevilgning, regnskap)
  - bevilgningshistorikk per post (saldert budsjett og hver endring gjennom året)
  - rådata per virksomhet og artskonto (lønn, konsulenter osv.)
  - inntekter per kapittel og post (bevilgning og regnskap), for å se merinntekter
Rå Excel-filer lagres i data/raw/dfo/ (ikke i git). CSV-ene i data/innsikt/grunnlag/ er det
analysene leser, så tallene kan etterprøves uten å kjøre dette skriptet.

Kjør:  python3 -I analyse/hent_dfo.py [år ...]   (standard 2021–2025)
"""
import csv
import json
import os
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from xlsx import les_xlsx  # noqa: E402

ROT = Path(__file__).resolve().parent.parent
RAA = ROT / 'data/raw/dfo'
UT = ROT / 'data/innsikt/grunnlag'
BASE = 'https://www.dfo.no'
UA = {'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)'}


def hent(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def lenker(aar: int) -> dict:
    side = f'{BASE}/nyhetsarkiv/manedlig-regnskap-desember-{aar}'
    html = hent(side).decode('utf8', 'replace')
    filer = re.findall(r'href="([^"]+\.xlsx)"', html)
    def finn(mønster):
        for f in filer:
            if re.search(mønster, urllib.request.unquote(f), re.I):
                return f if f.startswith('http') else BASE + f
        raise SystemExit(f'{aar}: fant ikke fil som matcher {mønster} på {side}')
    return {
        'side': side,
        'utgifter': finn(r'utgifter[^/]*(uformatert|uredigert)'),
        'historikk': finn(r'bevilgningshistorikk'),
        'raadata': finn(r'r(aa|å|a)data'),
        'inntekter': finn(r'inntekter[^/]*(uformatert|uredigert)'),
    }


def last_ned(url: str, navn: str) -> str:
    RAA.mkdir(parents=True, exist_ok=True)
    p = RAA / navn
    if not p.exists():
        p.write_bytes(hent(url))
    return str(p)


def tall(v) -> float:
    return float(v) if isinstance(v, (int, float)) else float(str(v).replace(' ', '') or 0)


def utgifter(fil: str, aar: int):
    rader = les_xlsx(fil)
    h = next(i for i, r in enumerate(rader) if r and r[0] == 'Departement')
    kol = [str(x or '').strip() for x in rader[h]]
    cK, cP = kol.index('Kapittel'), kol.index('Post')
    cO, cB, cS, cR = (kol.index(n) for n in ('Overført fra i fjor', 'Bevilgning', 'Samlet bevilgning', 'Regnskap HIÅ'))
    ut, sum_r, total = [], 0.0, None
    for r in rader[h + 1:]:
        r = r + [None] * (len(kol) - len(r))
        k, p = str(r[cK] or '').strip(), str(r[cP] or '').strip()
        if re.fullmatch(r'\d{4}', k) and re.fullmatch(r'\d{2}', p):
            reg = tall(r[cR] or 0)
            sum_r += reg
            ut.append([aar, int(k), int(p), str(r[cK + 1] or '').rstrip(':').strip(), str(r[cP + 1] or '').strip(),
                       round(tall(r[cO] or 0)), round(tall(r[cB] or 0)), round(tall(r[cS] or 0)), round(reg)])
        elif r[cK] is None and isinstance(r[cR], float):
            total = r[cR]
    if total is not None and abs(total - sum_r) > 5:
        raise SystemExit(f'utgifter {aar}: postene summerer til {sum_r}, totalen er {total}')
    return ut


def inntekter(fil: str, aar: int):
    """Inntekter per kapittel og post: bevilgning og regnskap (tall i 1 000 kr)."""
    rader = les_xlsx(fil)
    h = next(i for i, r in enumerate(rader) if r and r[0] == 'Departement')
    kol = [str(x or '').strip() for x in rader[h]]
    cK, cP = kol.index('Kapittel'), kol.index('Post')
    cB, cR = kol.index('Bevilgning'), kol.index('Regnskap HIÅ')
    ut = []
    for r in rader[h + 1:]:
        r = r + [None] * (len(kol) - len(r))
        k, p = str(r[cK] or '').strip(), str(r[cP] or '').strip()
        if re.fullmatch(r'\d{4}', k) and re.fullmatch(r'\d{2}', p):
            ut.append([aar, int(k), int(p), str(r[cK + 1] or '').rstrip(':').strip(), str(r[cP + 1] or '').strip(),
                       round(tall(r[cB] or 0)), round(tall(r[cR] or 0))])
    return ut


def historikk(fil: str, aar: int):
    rader = les_xlsx(fil)
    h = next(i for i, r in enumerate(rader[:12]) if 'Posttekst' in [str(x or '').strip() for x in r])
    kol = [str(x or '').strip() for x in rader[h]]
    cP = kol.index('Post')
    cKn, cT, cV = cP - 1, cP + 2, cP + 3
    ut, cur = [], None
    for r in rader[h + 1:]:
        r = r + [None] * (cV + 1 - len(r))
        pv = r[cP]
        ps = str(int(pv)) if isinstance(pv, float) else str(pv or '').strip()
        if re.fullmatch(r'\d{5,6}', ps):
            s = ps.zfill(6)
            cur = {'aar': aar, 'kapittel': int(s[:4]), 'post': int(s[4:]), 'kapittelnavn': str(r[cKn] or '').strip(),
                   'postnavn': str(r[cP + 1] or '').strip(), 'overfort': 0.0, 'saldert': 0.0, 'lonnsoppgjor': 0.0,
                   'endringer': 0.0, 'antall_endringer': 0, 'sene_endringer': 0.0, 'overfores': 0.0, 'sum': None}
            ut.append(cur)
            continue
        t = r[cT]
        if cur is None or t is None:
            continue
        t = str(t)
        tl = t.lower()
        if tl.startswith('sum post'):
            cur['sum'] = tall(r[cV]); continue
        if tl.startswith('total'):
            continue
        v = tall(r[cV]) if r[cV] is not None else 0.0
        if 'overfores til' in tl: cur['overfores'] += v
        elif 'overfort fra' in tl: cur['overfort'] += v
        elif 'saldert budsjett' in tl: cur['saldert'] += v
        elif 'lonnsoppg' in tl: cur['lonnsoppgjor'] += v
        elif tl.startswith('budsjett pr.'):
            cur['endringer'] += v
            cur['antall_endringer'] += 1
            m = re.match(r'budsjett pr\. (\d{4})\.(\d\d)\.(\d\d)', tl)
            if not m:
                raise SystemExit(f'historikk {aar}: endring uten dato «{t}»')
            if int(m.group(2)) >= 11:  # vedtatt i november eller desember (nysalderingen)
                cur['sene_endringer'] += v
        else: raise SystemExit(f'historikk {aar}: ukjent linje «{t}»')
    feil = [c for c in ut if c['kapittel'] < 3000 and c['sum'] is not None and
            abs(c['overfort'] + c['saldert'] + c['lonnsoppgjor'] + c['endringer'] + c['overfores'] - c['sum']) > 1]
    if feil:
        raise SystemExit(f'historikk {aar}: {len(feil)} utgiftsposter summerer ikke, f.eks. {feil[0]}')
    return [c for c in ut if c['kapittel'] < 3000]


def raadata(fil: str, aar: int):
    rader = les_xlsx(fil)
    h = next(i for i, r in enumerate(rader[:12]) if 'Artskonto' in r and 'Orgnr' in r)
    kol = [str(x or '').strip() for x in rader[h]]
    c = {n: kol.index(n) for n in ('Kap', 'Post', 'Artskonto', 'Artskontotekst', 'Orgnr', 'Orgnavn', 'Regnskap HIÅ', 'Fagdepartement')}
    agg: dict = {}
    hoved: dict = {}
    for r in rader[h + 1:]:
        r = r + [None] * (len(kol) - len(r))
        org = r[c['Orgnr']]
        if org is None:
            continue
        org = str(int(org)) if isinstance(org, float) else str(org).strip()
        art = r[c['Artskonto']]
        art = str(int(art)) if isinstance(art, float) else str(art).strip()
        post = int(tall(r[c['Post']]))
        drift = 'drift' if post < 30 else 'investering' if post < 50 else 'annet'
        k = (org, art, drift)
        x = agg.setdefault(k, [str(r[c['Orgnavn']] or '').strip(), str(r[c['Artskontotekst']] or '').strip(), 0.0])
        x[2] += tall(r[c['Regnskap HIÅ']] or 0)
        # Kap. 1633 (nettoordning for merverdiavgift) er en teknisk føring og sier ikke hvor virksomheten hører hjemme.
        if post < 30 and int(tall(r[c['Kap']])) != 1633:
            hk = (int(tall(r[c['Kap']])), str(r[c['Fagdepartement']] or '').strip())
            h = hoved.setdefault(org, {})
            h[hk] = h.get(hk, 0.0) + abs(tall(r[c['Regnskap HIÅ']] or 0))
    VIRK[aar] = {o: max(h.items(), key=lambda kv: kv[1])[0] for o, h in hoved.items()}
    return [[aar, o, v[0].replace(';', ','), a, v[1].replace(';', ','), d, round(v[2])] for (o, a, d), v in sorted(agg.items())]


VIRK: dict = {}


def skriv(navn: str, hode: list, rader: list):
    UT.mkdir(parents=True, exist_ok=True)
    with open(UT / navn, 'w', newline='', encoding='utf8') as f:
        w = csv.writer(f, delimiter=';', lineterminator='\n')
        w.writerow(hode)
        w.writerows(rader)


def main():
    år = [int(a) for a in sys.argv[1:]] or list(range(2021, 2026))
    meta_fil = UT / 'dfo-kilder.json'
    meta = json.loads(meta_fil.read_text()) if meta_fil.exists() else {}
    for aar in år:
        l = lenker(aar)
        u = utgifter(last_ned(l['utgifter'], f'utgifter-{aar}.xlsx'), aar)
        skriv(f'dfo-utgifter-{aar}.csv', ['aar', 'kapittel', 'post', 'kapittelnavn', 'postnavn', 'overfort_1000',
                                          'bevilgning_1000', 'samlet_1000', 'regnskap_1000'], u)
        hi = historikk(last_ned(l['historikk'], f'historikk-{aar}.xlsx'), aar)
        skriv(f'dfo-historikk-{aar}.csv', ['aar', 'kapittel', 'post', 'kapittelnavn', 'postnavn', 'overfort_1000', 'saldert_1000',
                                           'lonnsoppgjor_1000', 'endringer_1000', 'antall_endringer', 'sene_endringer_1000', 'overfores_1000', 'sum_1000'],
              [[c['aar'], c['kapittel'], c['post'], c['kapittelnavn'], c['postnavn'], round(c['overfort']), round(c['saldert']),
                round(c['lonnsoppgjor']), round(c['endringer']), c['antall_endringer'], round(c['sene_endringer']), round(c['overfores']),
                round(c['sum'] or 0)] for c in hi])
        inn = inntekter(last_ned(l['inntekter'], f'inntekter-{aar}.xlsx'), aar)
        skriv(f'dfo-inntekter-{aar}.csv', ['aar', 'kapittel', 'post', 'kapittelnavn', 'postnavn', 'bevilgning_1000', 'regnskap_1000'], inn)
        ra = raadata(last_ned(l['raadata'], f'raadata-{aar}.xlsx'), aar)
        navn = {r[1]: r[2] for r in ra}
        skriv(f'dfo-virksomheter-{aar}.csv', ['aar', 'orgnr', 'virksomhet', 'hovedkapittel', 'fagdepartement'],
              [[aar, o, navn.get(o, ''), k, d.replace(';', ',')] for o, (k, d) in sorted(VIRK[aar].items())])
        skriv(f'dfo-artskonto-{aar}.csv', ['aar', 'orgnr', 'virksomhet', 'artskonto', 'artskontotekst', 'postgruppe', 'kroner'], ra)
        meta[str(aar)] = {**l, 'hentet': date.today().isoformat(), 'poster': len(u), 'inntektsposter': len(inn), 'historikkposter': len(hi), 'artskontorader': len(ra)}
        print(f'{aar}: {len(u)} poster, {len(hi)} historikkposter, {len(ra)} artskontorader')
    meta_fil.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')


if __name__ == '__main__':
    main()

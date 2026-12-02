"""Henter Stortingets budsjettfullmakter (romertallsvedtak) fra budsjettinnstillingene 2021–2025.

Fullmaktene står i Prop. 1 S og i komiteenes innstillinger. regjeringen.no stenger for automatisk
henting, så vi leser innstillingene fra stortinget.no (Innst. 2–17 S hver høst). For hvert budsjettår
lagres merinntektsfullmaktene: utgiftsposten kan overskrides mot merinntekter under bestemte
inntektsposter (mot_kapittel, mot_poster).
Tekst hentes med pdftotext (poppler-utils). PDF-ene lagres i data/raw/stortinget/ (ikke i git).
Resultat: data/innsikt/grunnlag/stortinget-fullmakter.csv og stortinget-kilder.json.

Kilde: Stortinget, innstillinger til statsbudsjettet (https://www.stortinget.no). Fri gjenbruk.
Kjør:  python3 -I analyse/hent_stortinget.py [år ...]   (standard 2021–2025)
"""
import csv
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
RAA = ROT / 'data/raw/stortinget'
UT = ROT / 'data/innsikt/grunnlag'
UA = {'user-agent': 'skatteflyt-datasjekk (+https://github.com/mjansrud/tax-tracker)'}
NUMRE = range(2, 18)

REF = re.compile(r'kap\. (\d{3,4})\b[^.\d]{0,90}?\bpost(?:ene)? (\d{1,2}(?:(?:, | og | – |-)\d{1,2})*)')
# Bare merinntektsfullmaktene står som en tabell vi kan lese sikkert. Andre fullmakter (overskridelse, omdisponering)
# står i løpende tekst i to spalter, og pdftotext blander spaltene, så de sjekkes for hånd (docs/etterprovning-effektivitet.md).
SEKSJON = {
    'merinntekt': (re.compile(r'Merinntektsfullmakter?'), re.compile(r'Merinntekt(?:er)? som gir grunnlag|Merinntekter og eventuelle')),
}


def sesjon(år: int) -> str:
    return f'{år - 1}-{år}', f'{år - 1}{str(år)[2:]}'


def tekst(år: int, nr: int) -> tuple[str, str] | None:
    lang, kort = sesjon(år)
    url = f'https://www.stortinget.no/globalassets/pdf/innstillinger/stortinget/{lang}/inns-{kort}-{nr:03d}s.pdf'
    RAA.mkdir(parents=True, exist_ok=True)
    pdf = RAA / f'inns-{kort}-{nr:03d}s.pdf'
    if not pdf.exists():
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                data = r.read()
        except Exception:  # noqa: BLE001
            return None
        if not data.startswith(b'%PDF'):
            return None
        pdf.write_bytes(data)
    t = subprocess.run(['pdftotext', '-layout', str(pdf), '-'], capture_output=True, text=True).stdout
    return url, re.sub(r'\s+', ' ', t)


def poster(s: str) -> list[int]:
    return [int(x) for x in re.findall(r'\d+', s)]


def fullmakter(t: str):
    """Gir (type, kapittel, post, mot_kapittel, mot_poster) for fullmaktene i en innstilling."""
    if not re.search(r'om bevilgninger på statsbudsjettet|Rammeområde|rammeområde', t):
        return
    for typ, (start, slutt) in SEKSJON.items():
        for m in start.finditer(t):
            if 'Stortinget samtykker' not in t[m.end():m.end() + 300]:
                continue  # en overskrift i innholdslisten eller i komiteens merknader, ikke selve vedtaket
            if slutt:
                s = slutt.search(t, m.end(), m.end() + 6000)
                del_ = t[m.end():s.start() if s else m.end() + 3000]
            else:
                # Til neste romertall-overskrift (« XII ») eller høyst 2500 tegn
                n = re.search(r' (?=[IVXL]{1,6} [A-ZÆØÅ][a-zæøå])', t[m.end() + 40:m.end() + 2500])
                del_ = t[m.end():m.end() + 40 + n.start() if n else m.end() + 2500]
            refs = [(int(k), poster(p)) for k, p in REF.findall(del_)]
            i = 0
            while i < len(refs) - 1:
                (k, ps), (k2, ps2) = refs[i], refs[i + 1]
                if k < 3000 and k2 >= 3000:
                    for p in ps:
                        yield typ, k, p, k2, ps2
                    i += 2
                else:
                    i += 1


def main():
    år = [int(a) for a in sys.argv[1:]] or list(range(2021, 2026))
    rader, kilder = set(), {}
    for å in år:
        for nr in NUMRE:
            r = tekst(å, nr)
            if not r:
                continue
            url, t = r
            if f'statsbudsjettet for {å}' not in t[:4000] and f'statsbudsjettet {å}' not in t[:4000]:
                continue
            n = 0
            for typ, k, p, k2, ps2 in fullmakter(t):
                rader.add((å, f'Innst. {nr} S ({sesjon(å)[0].replace("-", "–")})', typ, k, p, k2, ' '.join(map(str, ps2))))
                n += 1
            if n:
                kilder[f'{å}-{nr}'] = {'aar': å, 'innstilling': f'Innst. {nr} S ({sesjon(å)[0].replace("-", "–")})', 'url': url, 'fullmakter': n}
            print(f'{å} Innst. {nr} S: {n} fullmakter')
    with open(UT / 'stortinget-fullmakter.csv', 'w', newline='', encoding='utf8') as f:
        w = csv.writer(f, delimiter=';', lineterminator='\n')
        w.writerow(['aar', 'innstilling', 'type', 'kapittel', 'post', 'mot_kapittel', 'mot_poster'])
        w.writerows(sorted(rader, key=lambda r: (r[0], r[3], r[4], r[2], str(r[5]))))
    (UT / 'stortinget-kilder.json').write_text(json.dumps(kilder, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(rader)} fullmakter')


if __name__ == '__main__':
    main()

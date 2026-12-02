"""Minimal xlsx-leser uten avhengigheter (samme prinsipp som scripts/xlsx.ts).

Returnerer første ark som en liste av rader med tekst, tall eller None.
"""
import re
import zipfile
from xml.sax.saxutils import unescape

_ENT = {'&quot;': '"', '&apos;': "'"}


def _unx(s: str) -> str:
    return unescape(s, _ENT)


def _col(ref: str) -> int:
    n = 0
    for ch in re.sub(r'\d+', '', ref):
        n = n * 26 + ord(ch) - 64
    return n - 1


def les_xlsx(fil: str, ark: int = 1) -> list[list]:
    with zipfile.ZipFile(fil) as z:
        delt: list[str] = []
        if 'xl/sharedStrings.xml' in z.namelist():
            xml = z.read('xl/sharedStrings.xml').decode('utf8')
            for si in re.finditer(r'<si>(.*?)</si>', xml, re.S):
                delt.append(_unx(''.join(re.findall(r'<t[^>]*>(.*?)</t>', si.group(1), re.S))))
        xml = z.read(f'xl/worksheets/sheet{ark}.xml').decode('utf8')
    rader = []
    for r in re.finditer(r'<row[^>]*>(.*?)</row>', xml, re.S):
        rad: dict[int, object] = {}
        for c in re.finditer(r'<c r="([A-Z]+\d+)"([^>]*?)(?:/>|>(.*?)</c>)', r.group(1), re.S):
            t = re.search(r't="(\w+)"', c.group(2))
            t = t.group(1) if t else None
            inn = c.group(3) or ''
            m = re.search(r'<v>(.*?)</v>', inn, re.S) or re.search(r'<t[^>]*>(.*?)</t>', inn, re.S)
            if not m:
                v = None
            elif t == 's':
                v = delt[int(m.group(1))]
            elif t in ('str', 'inlineStr'):
                v = _unx(m.group(1))
            else:
                try:
                    v = float(m.group(1))
                except ValueError:
                    v = _unx(m.group(1))
            rad[_col(c.group(1))] = v
        n = max(rad) + 1 if rad else 0
        rader.append([rad.get(i) for i in range(n)])
    return rader

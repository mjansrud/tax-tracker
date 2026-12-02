#!/usr/bin/env python3
"""Lønn til daglig leder fra årsregnskapene i Regnskapsregisteret.

Regnskapsloven § 7-31 krever at noten om lønnskostnader oppgir godtgjørelsen til daglig leder.
Brønnøysundregistrene gir ut en kopi av hvert innsendt årsregnskap som PDF:
  https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{år}
Skriptet tar de mottakerne som får mest offentlige penger, henter siste årsregnskap, leser teksten
(pdftotext, eller tesseract når PDF-en er et skannet bilde) og finner lønnslinjen i noten om daglig leder.

Hvert funn lagres med linjen det ble lest fra og sidetallet, så tallet kan kontrolleres mot PDF-en.
Linjer som ikke kan tolkes sikkert lagres som «ikke funnet», ikke som et gjettet tall.

Bruk:
  python3 -I innhenter/lederlonn_regnskap.py --antall 300
Krever pdftotext og pdftoppm (poppler) og tesseract med norsk språkpakke.
Resultat: data/lederlonn/aarsregnskap.json
"""
import argparse
import concurrent.futures as cf
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request

os.environ.setdefault("OMP_THREAD_LIMIT", "1")
from datetime import date

ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROT, "innhenter", ".cache", "aarsregnskap")
UT = os.path.join(ROT, "data", "lederlonn", "aarsregnskap.json")
KOPI = "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{aar}"
AAR = "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/aar"
UA = "skatteflyt-innhenter/0.1 (apne offentlige data)"
# Kommuner, staten, helseforetak (SÆR), statsforetak og børsnoterte selskaper oppgir lederlønn i egne rapporter eller tabeller
IKKE = {"KOMM", "FYLK", "STAT", "ORGL", "ENK", "KIRK", "SÆR", "SF", "ASA", "KF", "NUF"}


def hent(url, binar=False, forsok=4):
    for i in range(forsok):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                body = r.read()
            return body if binar else json.loads(body)
        except Exception:  # nettverksfeil, 5xx: prøv igjen
            if i == forsok - 1:
                return None
            time.sleep(2 ** (i + 1))


# ---------------------------------------------------------------- tekst
def ocr_side(png):
    r = subprocess.run(["tesseract", png, "-", "-l", "nor", "--psm", "6"], capture_output=True, text=True)
    return r.stdout


def tekst(pdf):
    """Tekst per side fra tekstlaget, eller None når PDF-en er skannet."""
    r = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True)
    sider = r.stdout.split("\f")
    return sider if sum(len(s.strip()) for s in sider) > 500 else None


def ocr_sider(pdf, maks=80):
    """OCR side for side (150 dpi), slik at lesingen kan stoppe ved første treff."""
    with tempfile.TemporaryDirectory() as d:
        for nr in range(1, maks + 1):
            ut = os.path.join(d, f"s{nr}")
            r = subprocess.run(["pdftoppm", "-r", "150", "-gray", "-png", "-f", str(nr), "-l", str(nr), "-singlefile", pdf, ut], capture_output=True)
            if r.returncode != 0 or not os.path.exists(ut + ".png"):
                return
            yield ocr_side(ut + ".png")
            os.remove(ut + ".png")


# ---------------------------------------------------------------- tolkning
TALL = re.compile(r"(?<![\d,.])(\d{1,4}(?:[ .\u00a0]\d{3})+|\d{4,8})(?![\d,])")
LEDER = re.compile(r"daglig\s+leder|administrerende\s+direkt|adm\.?\s*dir|generalsekret|teatersjef|museumsdirekt|direktør", re.I)
SUM_LONN = re.compile(r"inkl\w*\.?\s+(daglig|adm)|ansatte|totalt|sum\s+lønn", re.I)
LONN = re.compile(r"^\s*(lønn(inger)?|lønn,?\s*(og\s*)?honorar|lønn\s*inkl[^ ]*|fast\s+lønn|lønn\s+og\s+andre\s+ytelser|lønnskostnad(er)?)\b", re.I)
PENSJON = re.compile(r"^\s*pensjon", re.I)
ANNET = re.compile(r"^\s*(annen\s+godtgj|andre\s+ytelser|annen\s+ytelse|annen\s+godtgjørelse|naturalytelser)", re.I)
INNLINJE_FOR = re.compile(r"(daglig\s+leder|administrerende\s+direktør|generalsekretær)[^.\n]{0,60}?(kr\.?|NOK)\s*(\d{1,3}(?:[ .\u00a0]\d{3})+|\d{6,8})\s*i\s+lønn", re.I)
INNLINJE = re.compile(r"(daglig\s+leder|administrerende\s+direktør|generalsekretær)[^.\n]{0,80}?(lønn|godtgjørelse)[^.\n]{0,40}?(kr\.?|NOK)\s*(\d{1,3}(?:[ .\u00a0]\d{3})+|\d{6,8})", re.I)


def tall(s):
    """Tall i en linje. Kolonner skilt med ett mellomrom («2 100 000 274 083») deles slik at hvert tall blir høyst 25 mill."""
    s = re.sub(r"(?<![\w\d])[Il|](?= \d{3}(?:[ .]\d{3})?\b)", "1", s)
    s = re.sub(r"(?<![\d.,])(\d) (\d{3})(\d{3})(?!\d)", r"\1 \2 \3", s)
    ut = []
    for t in TALL.findall(s):
        g = re.split(r"[ .\u00a0]", t)
        cur = g[0]
        for nxt in g[1:]:
            if len(nxt) == 3 and int(cur + nxt) <= 25_000_000:
                cur += nxt
            else:
                ut.append(int(cur))
                cur = nxt
        ut.append(int(cur))
    return ut


def kolonne(hode):
    """Hvilken tallkolonne som er daglig leder, når tabellhodet også har styret."""
    h = hode.lower()
    i_dl = min([h.find(x) for x in ("daglig leder", "adm", "generalsekret", "direktør") if h.find(x) >= 0] or [-1])
    i_st = h.find("styre")
    return 1 if (i_st >= 0 and i_dl >= 0 and i_st < i_dl) else 0


def velg(linje, kol, tusen):
    t = [x for x in tall(linje) if not (1990 <= x <= 2030)]
    if len(t) <= kol:
        return None
    v = t[kol] * (1000 if tusen and t[kol] < 100000 else 1)
    return v if 150_000 <= v <= 25_000_000 else None


def kandidater(sider):
    for nr, side in enumerate(sider, 1):
        linjer = side.split("\n")
        tusen = bool(re.search(r"(1\s?000\s?kr|tall i (hele )?tusen|NOK\s?1\s?000|i tusen kroner|\(1000\))", side, re.I))
        for i, l in enumerate(linjer):
            m, g = INNLINJE_FOR.search(l), 3
            if not m:
                m, g = INNLINJE.search(l), 4
            if m:
                v = int(re.sub(r"[ .\u00a0]", "", m.group(g)))
                if 150_000 <= v <= 25_000_000:
                    yield {"lonn": v, "linje": l.strip(), "side": nr}
            ml = LEDER.search(l)
            if not ml:
                continue
            # Rad: «Navn  Direktør  2 100 000  274 083 ...» under et hode med lønn
            hode = " ".join(linjer[max(0, i - 3):i])
            if re.search(r"l[øo]nn", hode, re.I) and not re.search(r"l[øo]nn", l[:ml.start()], re.I):
                v = velg(l[ml.end():], 0, tusen)
                if v:
                    yield {"lonn": v, "linje": (linjer[i - 1].strip() + " | " + l.strip()), "side": nr}
            # Tabell: overskrift med daglig leder, lønnslinjen rett under
            kol = kolonne(l)
            funn = {}
            for j in range(i, min(i + 9, len(linjer))):
                lj = linjer[j]
                # «Lønninger» rett under en notetittel om lønnskostnader er hele lønnskostnaden, ikke lederens lønn
                tittel = re.search(r"lønnskostnad", l, re.I) and re.match(r"\s*lønninger", lj, re.I)
                if "lonn" not in funn and not tittel and not SUM_LONN.search(lj) and (LONN.search(lj) or (j == i and re.search(r"lønn", lj, re.I))):
                    v = velg(lj if j > i else lj[re.search(r"lønn", lj, re.I).start():], kol, tusen)
                    if v:
                        funn["lonn"], funn["linje"], funn["side"] = v, (l.strip() + " | " + lj.strip()) if j > i else lj.strip(), nr
                elif "lonn" in funn and PENSJON.search(lj):
                    v = velg(lj, kol, tusen)
                    if v is None:
                        t = [x for x in tall(lj) if x < 5_000_000]
                        v = (t[kol] * (1000 if tusen else 1)) if len(t) > kol else None
                    if v is not None:
                        funn["pensjon"] = v
                elif "lonn" in funn and ANNET.search(lj):
                    t = [x for x in tall(lj) if x < 5_000_000]
                    if len(t) > kol:
                        funn["annet"] = t[kol] * (1000 if tusen else 1)
            if "lonn" in funn:
                yield funn


def tolk(sider, lk=None):
    """Første kandidat som ikke ser ut som hele lønnskostnaden."""
    for f in kandidater(sider):
        # Hele lønnskostnaden, ev. i 1000 kr (lønnslinjen i noten er typisk 50–100 % av lønnskostnaden). Unntak når
        # overskriften er et kolonnehode for daglig leder og styret («Administrerende direktør  Styret»): da er det lederens lønn.
        hode = f["linje"].split(" | ")[0]
        kolonnehode = bool(re.search(r"styre", hode, re.I)) and not re.search(r"note|lønnskostnad|godtgjørelser? til", hode, re.I) and len(hode) < 80
        hel = lk and (f["lonn"] > 0.4 * lk or (not kolonnehode and 0.5 <= f["lonn"] * 1000 / lk <= 1.25))
        linje = f["linje"].split(" | ")[-1]
        # Ikke lønn til daglig leder: avsatt etterlønn, samlet for flere ledere, eller en linje med hele lønnskostnaden
        if re.search(r"etterlønn|sluttvederlag|avsatt", linje, re.I) or re.search(r"øvrige|til sammen", linje, re.I):
            continue
        if re.match(r"\s*lønnskostnad", linje, re.I) and not kolonnehode:
            continue
        # under 450 000 kr er oftest feillest OCR, deltid eller del av året: tas ikke med
        if 450_000 <= f["lonn"] <= 10_000_000 and not hel:
            return f
    return None


# ---------------------------------------------------------------- per mottaker
def _lonnskost():
    p = os.path.join(ROT, "data", "seed", "brreg", "regnskap.json")
    if not os.path.exists(p):
        return {}
    ut = {}
    for orgnr, rr in json.load(open(p, encoding="utf8")).items():
        s = [r for r in (rr or []) if r.get("type") == "selskap" and r.get("lonn")]
        if s:
            ut[orgnr] = max(s, key=lambda r: r.get("aar", 0))["lonn"]
    return ut


LONNSKOST = _lonnskost()


def behandle(rad):
    orgnr, navn = rad["orgnr"], rad["navn"]
    aar = hent(AAR.format(orgnr=orgnr))
    if not aar:
        return {"orgnr": orgnr, "navn": navn, "grunn": "ingen årsregnskap å hente"}
    aar = max(int(a) for a in aar)
    os.makedirs(CACHE, exist_ok=True)
    pdf = os.path.join(CACHE, f"{orgnr}-{aar}.pdf")
    if not os.path.exists(pdf):
        b = hent(KOPI.format(orgnr=orgnr, aar=aar), binar=True)
        if not b or not b.startswith(b"%PDF"):
            return {"orgnr": orgnr, "navn": navn, "aar": aar, "grunn": "PDF kunne ikke hentes"}
        with open(pdf, "wb") as f:
            f.write(b)
    sider, metode = tekst(pdf), "tekst"
    lk = LONNSKOST.get(orgnr)
    if sider is not None:
        f = tolk(sider, lk)
    else:
        metode, f, lest = "ocr", None, []
        txt = pdf[:-4] + ".txt"
        kilde_sider = open(txt, encoding="utf8").read().split("\f") if os.path.exists(txt) else ocr_sider(pdf)
        for side in kilde_sider:
            lest.append(side)
            f = tolk(lest[-2:], lk)  # siste to sider, i tilfelle tabellen deles
            if f:
                f["side"] += len(lest) - min(2, len(lest))
                break
        if not os.path.exists(txt) and not f:  # hele dokumentet er lest: lagre for neste kjøring
            open(txt, "w", encoding="utf8").write("\f".join(lest))
    url = KOPI.format(orgnr=orgnr, aar=aar)
    if not f:
        return {"orgnr": orgnr, "navn": navn, "aar": aar, "url": url, "grunn": "fant ikke lønn til daglig leder i noten"}
    for k in ("pensjon", "annet"):  # større enn lønnen: trolig en sumlinje for hele virksomheten
        if f.get(k) is not None and f[k] > f["lonn"]:
            f[k] = None
    total = f["lonn"] + (f.get("pensjon") or 0) + (f.get("annet") or 0)
    return {"orgnr": orgnr, "navn": navn, "aar": aar, "rolle": "Daglig leder", "lonn": f["lonn"], "pensjon": f.get("pensjon"),
            "annet": f.get("annet"), "total": total, "side": f["side"], "linje": f["linje"][:300], "metode": metode, "url": url}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--antall", type=int, default=300)
    ap.add_argument("--parallelt", type=int, default=4)
    ap.add_argument("--orgnr", nargs="*")
    ap.add_argument("--paa-nytt", action="store_true", help="les --orgnr på nytt selv om de er lest før")
    a = ap.parse_args()
    I = json.load(open(os.path.join(ROT, "public", "data", "mottakere", "indeks.json"), encoding="utf8"))
    F = {f: i for i, f in enumerate(I["felt"])}
    rader = [{"orgnr": r[F["orgnr"]], "navn": r[F["navn"]], "sum": (r[F["aarSum"]] or 0), "form": r[F["form"]], "regn": r[F["regnAar"]]} for r in I["rader"]]
    ll = os.path.join(ROT, "data", "lederlonn", "lederlonn.json")
    har = {r.get("orgnr") for r in json.load(open(ll, encoding="utf8")).get("registreringer", [])} if os.path.exists(ll) else set()
    rader = [r for r in rader if r["orgnr"] not in har]
    if a.orgnr:
        valgt = [r for r in rader if r["orgnr"] in a.orgnr]
    else:
        valgt = sorted([r for r in rader if r["form"] not in IKKE and r["regn"]], key=lambda r: -r["sum"])[: a.antall]
    gammel = json.load(open(UT, encoding="utf8")) if os.path.exists(UT) else {"rader": [], "ikke_funnet": []}
    if a.paa_nytt and a.orgnr:
        gammel["rader"] = [r for r in gammel["rader"] if r["orgnr"] not in a.orgnr]
        gammel["ikke_funnet"] = [r for r in gammel.get("ikke_funnet", []) if r["orgnr"] not in a.orgnr]
    kjent = {r["orgnr"]: r for r in gammel["rader"]}
    resultat = dict(kjent)
    ikke = {r["orgnr"]: r for r in gammel.get("ikke_funnet", [])}
    gjor = [r for r in valgt if r["orgnr"] not in kjent and r["orgnr"] not in ikke]
    print(f"{len(valgt)} valgt, {len(gjor)} nye", flush=True)
    with cf.ProcessPoolExecutor(a.parallelt) as ex:
        for n, r in enumerate(ex.map(behandle, gjor), 1):
            if "lonn" in r:
                resultat[r["orgnr"]] = r
            else:
                ikke[r["orgnr"]] = r
            print(f"[{n}/{len(gjor)}] {r['navn']}: {r.get('lonn') or r.get('grunn')}", flush=True)
            if n % 5 == 0:  # lagre ofte, så en avbrutt kjøring kan fortsette
                skriv(resultat, ikke)
    skriv(resultat, ikke)


def skriv(resultat, ikke):
    ut = {"generert": date.today().isoformat(),
          "kilde": {"tittel": "Brønnøysundregistrene: kopi av innsendt årsregnskap, note om lønnskostnader og godtgjørelse til daglig leder",
                    "url": "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{år}"},
          "metode": "Siste årsregnskap per mottaker. Lønnslinjen under overskriften om daglig leder i noten om lønnskostnader. "
                    "Pensjon og annen godtgjørelse legges til når de står i samme tabell. Skannede PDF-er er lest med OCR (tesseract).",
          "rader": sorted(resultat.values(), key=lambda r: -r["total"]),
          "ikke_funnet": sorted(ikke.values(), key=lambda r: r["orgnr"])}
    os.makedirs(os.path.dirname(UT), exist_ok=True)
    with open(UT, "w", encoding="utf8") as f:
        json.dump(ut, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    sys.exit(main())

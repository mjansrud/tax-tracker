#!/usr/bin/env python3
"""Aktivitetsregnskap for ideelle organisasjoner fra årsregnskapene i Regnskapsregisteret.

Ideelle organisasjoner (Røde Kors, Norsk Folkehjelp, Kirkens Nødhjelp osv.) fører regnskapet etter
regnskapsstandarden for ideelle organisasjoner. Regnskapsregisterets API gir ikke ut disse tallene
(«oppstillingsplan som ikke er støttet (IDEELL)»), men kopien av årsregnskapet som PDF har en
standard forside fra Brønnøysundregistrene med de innsendte tallene:
  https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{år}

Skriptet leser den første oppstillingen (selskapet, ikke konsernet) med OCR og plasseringen av ordene
(tesseract tsv), så tallene havner i riktig årskolonne. Det henter anskaffede midler (offentlige tilskudd,
innsamlede midler osv.) og forbrukte midler (kostnader til anskaffelse av midler, til formålet og
administrasjon). Hvert tall lagres med side og URL, så det kan kontrolleres mot PDF-en. Et regnskap
lagres bare når delsummene går opp i «Sum forbrukte midler» (se kontroll()).

Bruk:
  python3 -I innhenter/ideelt_regnskap.py --antall 150
Krever pdftoppm (poppler) og tesseract med norsk språkpakke.
Resultat: data/seed/ideelt-regnskap.json
"""
import argparse
import concurrent.futures as cf
import json
import os
import re
import subprocess
import tempfile
import time
import urllib.request

os.environ.setdefault("OMP_THREAD_LIMIT", "1")
from datetime import date

ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROT, "innhenter", ".cache", "aarsregnskap")
UT = os.path.join(ROT, "data", "seed", "ideelt-regnskap.json")
INDEKS = os.path.join(ROT, "public", "data", "mottakere", "indeks.json")
KOPI = "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{aar}"
AAR = "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/aar"
UA = "skatteflyt-innhenter/0.1 (apne offentlige data)"
FORMER = {"FLI", "STI", "ORGL"}

# Linjene i Brønnøysundregistrenes oppstilling for ideelle organisasjoner (etiketten kan gå over flere linjer)
FELT = [  # de mest spesifikke først, fordi en etikett kan ha med overskriften over seg («Forbrukte midler Kostnader ...»)
    ("kostAnskaffelse", r"kostnader knyttet til anskaffelse"),
    ("kostFormaalAktiviteter", r"kostnader til aktiviteter som oppfyller"),
    ("kostFormaal", r"kostnader knyttet til organisasjonens"),
    ("administrasjon", r"administrasjonskostnader"),
    ("sumForbrukt", r"sum forbrukte midler"),
    ("sumAnskaffet", r"sum anskaffede midler"),
    ("sumTilskudd", r"sum tilskudd"),
    ("medlemsinntekter", r"medlemsinntekter"),
    ("offentligeTilskudd", r"offentlige tilskudd"),
    ("andreTilskudd", r"andre tilskudd"),
    ("innsamlet", r"innsamlede midler"),
    ("formaalsinntekter", r"aktiviteter som oppfyller"),
    ("inntektsaktiviteter", r"aktiviteter som skaper"),
    ("opptjent", r"opptjente inntekter"),
    ("annenInntekt", r"annen driftsinntekt"),
    ("finansinntekter", r"finans- og"),
    ("aarsresultat", r"^årsresultat$"),
]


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


def ord_paa_side(pdf, nr):
    """Ordene på én side med plassering (tesseract tsv), gruppert i linjer."""
    with tempfile.TemporaryDirectory() as d:
        ut = os.path.join(d, "s")
        r = subprocess.run(["pdftoppm", "-r", "150", "-gray", "-png", "-f", str(nr), "-l", str(nr), "-singlefile", pdf, ut], capture_output=True)
        if r.returncode != 0 or not os.path.exists(ut + ".png"):
            return None
        tsv = subprocess.run(["tesseract", ut + ".png", "-", "-l", "nor", "--psm", "6", "tsv"], capture_output=True, text=True).stdout
    linjer = {}
    for rad in tsv.splitlines()[1:]:
        c = rad.split("\t")
        if len(c) < 12 or not c[11].strip():
            continue
        key = (int(c[2]), int(c[3]), int(c[4]))
        linjer.setdefault(key, []).append({"x": int(c[6]), "w": int(c[8]), "t": c[11].strip()})
    return [sorted(v, key=lambda o: o["x"]) for _, v in sorted(linjer.items())]


def tolk_side(linjer):
    """Finner oppstillingen på siden: årskolonnene fra overskriften, så hver linje med beløp."""
    hode = next((l for l in linjer if any(o["t"] == "Note" for o in l) and sum(bool(re.fullmatch(r"20\d\d", o["t"])) for o in l) >= 1), None)
    if not hode:
        return None
    aar_ord = [o for o in hode if re.fullmatch(r"20\d\d", o["t"])]
    note = next(o for o in hode if o["t"] == "Note")
    aar = int(aar_ord[0]["t"])
    hoyre1 = aar_ord[0]["x"] + aar_ord[0]["w"]
    ut, etikett, start = {}, [], linjer.index(hode) + 1
    for l in linjer[start:]:
        tekst = [o for o in l if o["x"] < note["x"] - 20]
        tall = [o for o in l if o["x"] > note["x"] + note["w"] + 150]
        etikett += [o["t"] for o in tekst]
        if not tall:
            if not tekst:
                etikett = []
            continue
        k1 = [o["t"] for o in tall if o["x"] + o["w"] <= hoyre1 + 40]
        navn = " ".join(etikett).lower().replace("  ", " ")
        etikett = []
        verdi = tilverdi(k1)
        if verdi is None:
            continue
        for felt, rx in FELT:
            if re.search(rx, navn):
                ut.setdefault(felt, verdi)
                break
        if "sumForbrukt" in ut and "aarsresultat" in ut:
            break
    return {"aar": aar, "felt": ut} if ut else None


def tilverdi(toks):
    s = "".join(toks).replace(".", "").replace("—", "-").replace("—", "-")
    if not re.fullmatch(r"-?\d+", s):
        return None
    return int(s)


def kontroll(f):
    """Delsummene av forbrukte midler må gå opp i summen. Noen oppstillinger har en linje til (for eksempel andre
    kostnader) som ikke er med i Brønnøysundregistrenes felt; den kan være opptil 5 % av summen og lagres som «annet».
    Er delene større enn summen, er noe lest feil, og regnskapet forkastes."""
    s = f.get("sumForbrukt")
    if not s or f.get("kostAnskaffelse") is None or f.get("administrasjon") is None:
        return False
    for k in ("kostFormaal", "kostFormaalAktiviteter"):
        if f.get(k) is None:
            continue
        annet = s - f["kostAnskaffelse"] - f[k] - f["administrasjon"]
        if -max(0.002 * s, 2000) <= annet <= 0.05 * s:
            f["formaal"] = f[k]
            f["annet"] = max(annet, 0)
            return True
    return False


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
    url = KOPI.format(orgnr=orgnr, aar=aar)
    for nr in range(1, 6):  # oppstillingen står på de første sidene
        linjer = ord_paa_side(pdf, nr)
        if linjer is None:
            break
        r = tolk_side(linjer)
        if r and "sumForbrukt" in r["felt"]:
            if not kontroll(r["felt"]):
                return {"orgnr": orgnr, "navn": navn, "aar": aar, "url": url, "side": nr, "grunn": "delsummene stemmer ikke med sum forbrukte midler", "lest": r["felt"]}
            return {"orgnr": orgnr, "navn": navn, "aar": r["aar"], "url": url, "side": nr, "felt": r["felt"]}
    return {"orgnr": orgnr, "navn": navn, "aar": aar, "url": url, "grunn": "fant ikke aktivitetsregnskap (trolig ikke ideell oppstilling)"}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--antall", type=int, default=150)
    p.add_argument("--parallelt", type=int, default=2)
    p.add_argument("--orgnr", nargs="*")
    a = p.parse_args()
    I = json.load(open(INDEKS, encoding="utf8"))
    F = {f: i for i, f in enumerate(I["felt"])}
    rader = [{"orgnr": r[F["orgnr"]], "navn": r[F["navn"]], "sum": r[F["aarSum"]] or 0, "form": r[F["form"]], "regn": r[F["regnAar"]]} for r in I["rader"]]
    if a.orgnr:
        valgt = [r for r in rader if r["orgnr"] in a.orgnr]
    else:
        valgt = sorted([r for r in rader if r["form"] in FORMER and not r["regn"]], key=lambda r: -r["sum"])[: a.antall]
    gammel = json.load(open(UT, encoding="utf8")) if os.path.exists(UT) else {"regnskap": [], "ikke_funnet": []}
    res = {r["orgnr"]: r for r in gammel["regnskap"]}
    ikke = {r["orgnr"]: r for r in gammel["ikke_funnet"]}
    gjor = [r for r in valgt if a.orgnr or (r["orgnr"] not in res and r["orgnr"] not in ikke)]
    print(f"{len(valgt)} valgt, {len(gjor)} nye", flush=True)
    with cf.ProcessPoolExecutor(a.parallelt) as ex:
        for n, r in enumerate(ex.map(behandle, gjor), 1):
            res.pop(r["orgnr"], None); ikke.pop(r["orgnr"], None)
            (res if "felt" in r else ikke)[r["orgnr"]] = r
            f = r.get("felt") or {}
            print(f"[{n}/{len(gjor)}] {r['navn']}: " + (f"adm {f.get('administrasjon')} av {f.get('sumForbrukt')}" if f else r["grunn"]), flush=True)
            if n % 5 == 0:
                skriv(res, ikke)
    skriv(res, ikke)


def skriv(res, ikke):
    ut = {"generert": date.today().isoformat(),
          "kilde": {"tittel": "Brønnøysundregistrene: kopi av årsregnskap (forsiden med innsendte tall)", "url": "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi/{orgnr}/{år}"},
          "merknad": "Selskapsregnskapet, ikke konsernet. Beløp i kroner for siste regnskapsår. Lest med OCR fra PDF-en; delsummene av forbrukte midler er kontrollert mot summen.",
          "regnskap": sorted(res.values(), key=lambda r: -(r["felt"].get("sumForbrukt") or 0)),
          "ikke_funnet": sorted(ikke.values(), key=lambda r: r["orgnr"])}
    tmp = UT + ".tmp"
    with open(tmp, "w", encoding="utf8") as f:
        json.dump(ut, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, UT)


if __name__ == "__main__":
    main()

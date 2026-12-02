#!/usr/bin/env python3
"""Hvem får mest? Leverandører samlet på tvers av alle statlige innkjøpere.

Leser data/kjopere/<id>.json (laget av kjopere.py) og skriver data/kjopere/leverandorer.json.
Ingen nettverkskall: alt kommer fra filene som allerede er hentet fra TED og Brønnøysund.

Felles anskaffelser (samme kunngjøring hos flere innkjøpere) telles bare én gang per
leverandør, men alle innkjøperne listes.

Bruk:
  python3 -I innhenter/leverandorer.py
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import innhent as I  # noqa: E402

DATA = os.path.join(I.ROT, "data", "kjopere")
TOPP = 300


def samle(docs):
    lev, sett = {}, set()
    aktorer = {}
    for doc in docs:
        aktorer.update(doc.get("aktorer") or {})
        navn = {x["orgnr"] or x["navn"]: x for x in doc.get("leverandorer", [])}
        for k in doc.get("kontrakter", []):
            nokkel = k["leverandor"]
            L = lev.setdefault(nokkel, {
                "orgnr": nokkel if nokkel.isdigit() else None,
                "navn": (navn.get(nokkel) or {}).get("navn") or nokkel,
                "land": (navn.get(nokkel) or {}).get("land"),
                "sum_alene_nok": 0, "sum_delt_nok": 0, "antall_kontrakter": 0,
                "ett_tilbud": 0, "uten_konkurranse": 0, "kjopere": {}})
            kj = L["kjopere"].setdefault(doc["id"], {"id": doc["id"], "navn": doc["navn"],
                                                     **{n: v for n, v in (doc.get("budsjett") or {}).items()
                                                        if n in ("kapittel", "kommunenummer", "fylkesnummer")},
                                                     "sum_alene_nok": 0, "antall_kontrakter": 0})
            kj["antall_kontrakter"] += 1
            kj["sum_alene_nok"] += k.get("belop_nok") or 0
            if (k["kunngjoring"], nokkel) in sett:
                continue  # felles anskaffelse, allerede telt hos en annen innkjøper
            sett.add((k["kunngjoring"], nokkel))
            L["antall_kontrakter"] += 1
            L["sum_alene_nok"] += k.get("belop_nok") or 0
            L["sum_delt_nok"] += k.get("delt_verdi_nok") or 0
            if k.get("antall_tilbud") == 1:
                L["ett_tilbud"] += 1
            if k.get("prosedyre") in I.DIREKTE or k.get("type") == "veat":
                L["uten_konkurranse"] += 1

    ut = []
    for L in lev.values():
        L["kjopere"] = sorted(L["kjopere"].values(), key=lambda x: -x["sum_alene_nok"])
        L["antall_kjopere"] = len(L["kjopere"])
        e = aktorer.get(L["orgnr"] or "") or {}
        L["organisasjonsform"] = e.get("type")
        L["kommune"] = e.get("kommune")
        if e.get("konkurs") or e.get("under_avvikling"):
            L["status_brreg"] = "konkurs" if e.get("konkurs") else "under avvikling"
        ut.append(L)
    ut.sort(key=lambda x: (-x["sum_alene_nok"], -x["sum_delt_nok"]))
    total = sum(x["sum_alene_nok"] for x in ut)
    topp10 = sum(x["sum_alene_nok"] for x in ut[:10])
    return {
        "skjema": "skatteflyt/leverandorer v0.1",
        "generert": I.IDAG,
        "merknad": "Tildelt kontraktsverdi fra TED-kunngjøringer (over EØS-terskelverdi) siden november 2023, "
                   "samlet på tvers av innkjøperne i samme mappe. Felles anskaffelser er telt én gang. "
                   "sum_delt_nok er verdien av rammeavtaler leverandøren deler med andre, og kan ikke fordeles. "
                   "Ikke utbetalte beløp.",
        "antall_innkjopere": len(docs),
        "antall_leverandorer": len(ut),
        "sum_alene_nok": total,
        "andel_topp10": round(topp10 / total, 4) if total else None,
        "leverandorer": ut[:TOPP],
        "kilder": {"ted-sok": {"tittel": "TED Search API, via <mappe>/<id>.json fra kjopere.py", "url": I.TED_SEARCH,
                               "type": "offentlig_primær", "hentet": I.IDAG},
                   "brreg": {"tittel": "Enhetsregisteret åpent API", "url": I.BRREG,
                             "type": "offentlig_primær", "hentet": I.IDAG}},
    }


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--mappe", default=DATA)
    mappe = ap.parse_args().mappe
    mappe = mappe if os.path.isabs(mappe) else os.path.join(I.ROT, mappe)
    docs = []
    for f in sorted(glob.glob(os.path.join(mappe, "*.json"))):
        if os.path.basename(f) in ("index.json", "register.json", "leverandorer.json"):
            continue
        with open(f, encoding="utf-8") as fh:
            docs.append(json.load(fh))
    doc = samle(docs)
    with open(os.path.join(mappe, "leverandorer.json"), "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    I.logg(f"{doc['antall_leverandorer']} leverandører fra {doc['antall_innkjopere']} innkjøpere, "
           f"topp 10 har {doc['andel_topp10']:.0%} av {doc['sum_alene_nok'] / 1e9:.1f} mrd. kr")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Hvem får pengene? Innhenting per statlig innkjøper.

For hver innkjøper i data/kjopere/register.json hentes alle tildelinger i TED fra og med
eForms (nov. 2023), der leverandør, orgnr, verdi og antall tilbud står i søkesvaret.
Resultatet aggregeres per leverandør og skrives til data/kjopere/<id>.json, med en
oppsummering i data/kjopere/index.json.

Viktig: beløpene er tildelt kontraktsverdi slik innkjøperen har kunngjort den, ofte
maksimal verdi for rammeavtaler. Det er ikke utbetalte beløp.

Bruk:
  python3 -I innhenter/kjopere.py              # alle
  python3 -I innhenter/kjopere.py --kjoper statens-vegvesen
  python3 -I innhenter/kjopere.py --mappe data/kommunale-kjopere   # kommuner og fylkeskommuner
"""
import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import innhent as I  # noqa: E402

ROT = I.ROT
DATA = os.path.join(ROT, "data", "kjopere")
FRA = "20231101"  # eForms ble obligatorisk 25.10.2023; eldre kunngjøringer mangler leverandør i søkesvaret


def sok(navn, fra=FRA):
    q = f'buyer-name ~ ("{navn}") AND notice-type IN ({I.TILDELINGSTYPER}) AND publication-date>={fra}'
    body = {"query": q, "fields": I.SOKEFELT, "limit": 250, "scope": "ALL",
            "onlyLatestVersions": True, "paginationMode": "ITERATION"}
    treff = []
    while True:
        kode, raw = I.http(I.TED_SEARCH, data=json.dumps(body).encode(),
                           headers={"Content-Type": "application/json"})
        if kode != 200:
            I.logg(f"  TED avviste spørringen ({kode}): {raw[:200]!r}")
            break
        side = json.loads(raw)
        treff += side.get("notices", [])
        tok = side.get("iterationNextToken")
        if not tok or not side.get("notices"):
            break
        body["iterationNextToken"] = tok
    return treff, q


def kjoper_matcher(n, krav):
    """Søket på kjøpernavn er et ordsøk; vi krever at hele navnet står i kjøpernavnet, som hele ord
    (så «Os kommune» ikke treffer «Kvinesdal ... Moss kommune» og lignende)."""
    if not krav:
        return True
    navn = json.dumps(n.get("buyer-name") or {}, ensure_ascii=False).lower()
    return any(re.search(r"(?<![\wæøå])" + re.escape(k.lower()) + r"(?![\wæøå])", navn) for k in krav)


def kjoper_unntatt(n, unntak):
    """Kjøpernavn som treffer søket, men er en annen virksomhet (f.eks. «NAV Portugal», flysikring i Portugal)."""
    navn = json.dumps(n.get("buyer-name") or {}, ensure_ascii=False)
    return bool(unntak) and any(re.search(u, navn, re.I) for u in unntak)


def antall_kjopere(n):
    """Antall innkjøpere på kunngjøringen (felles anskaffelser lister alle deltakerne)."""
    b = n.get("buyer-name") or {}
    lister = [v for v in b.values() if isinstance(v, list)]
    return max((len(v) for v in lister), default=1)


BRREG_MINNE = {}


def brreg_batch(numre):
    """Slår opp mange org.nr. i Enhetsregisteret, 100 om gangen (mye raskere enn ett og ett)."""
    mangler = [n for n in numre if n not in BRREG_MINNE and re.fullmatch(r"\d{9}", n or "")]
    for i in range(0, len(mangler), 100):
        bit = mangler[i:i + 100]
        kode, j = I.hent_json(f"{I.BRREG}/enheter?organisasjonsnummer={','.join(bit)}&size=100")
        for e in ((j or {}).get("_embedded") or {}).get("enheter", []):
            BRREG_MINNE[e["organisasjonsnummer"]] = {
                "navn": e.get("navn"), "type": (e.get("organisasjonsform") or {}).get("kode"), "overordnet": e.get("overordnetEnhet"),
                "stiftet": e.get("stiftelsesdato"), "kommune": (e.get("forretningsadresse") or {}).get("kommune"),
                "naering": (e.get("naeringskode1") or {}).get("beskrivelse"), "konkurs": e.get("konkurs"),
                "under_avvikling": e.get("underAvvikling"), "kilde": "brreg"}


def lag_signaler(kontrakter, lev):
    med_tilbud = [k for k in kontrakter if k["antall_tilbud"] is not None]
    signaler = []
    ett = [k for k in med_tilbud if k["antall_tilbud"] == 1]
    if med_tilbud:
        signaler.append({"type": "lav_konkurranse",
                         "tekst": f"{len(ett)} av {len(med_tilbud)} tildelinger med kjent antall tilbud fikk bare ett tilbud.",
                         "andel": round(len(ett) / len(med_tilbud), 3), "kilder": ["ted-sok"]})
    uten = [k for k in kontrakter if k["prosedyre"] in I.DIREKTE or k["type"] == "veat"]
    if uten:
        verdi = sum(k["belop_nok"] or 0 for k in uten)
        signaler.append({"type": "direkte_anskaffelse",
                         "tekst": f"{len(uten)} tildelinger uten forutgående konkurranse, til sammen {f'{verdi / 1e6:,.0f}'.replace(',', ' ')} mill. kr der verdien er oppgitt.",
                         "kilder": ["ted-sok"]})
    if lev and lev[0]["andel_av_sum_alene"] and lev[0]["andel_av_sum_alene"] > 0.25:
        signaler.append({"type": "konsentrasjon",
                         "tekst": f"{lev[0]['navn']} har {lev[0]['andel_av_sum_alene']:.0%} av kontraktsverdien som ikke er delt mellom flere leverandører.",
                         "kilder": ["ted-sok"]})
    for s in signaler:
        s.update({"opprinnelse": "auto", "sikkerhet": "verifisert"})
    return signaler


def kjor(reg, felles_som_delt=False):
    I.logg(f"\n== {reg['navn']} ({reg['id']})")
    treff = {}
    sporringer = []
    for s in reg.get("ted_sok", [reg["navn"]]):
        t, q = sok(s, reg.get("fra_dato", FRA))
        sporringer.append(q)
        for n in t:
            if kjoper_matcher(n, reg.get("kjopernavn_krav", reg.get("ted_sok", [reg["navn"]]))) and not kjoper_unntatt(n, reg.get("kjopernavn_unntak")):
                treff.setdefault(n["publication-number"], n)
    I.logg(f"  {len(treff)} kunngjøringer")

    kontrakter, leverandorer, aktorer = [], {}, {}
    sett = set()
    for pub, n in sorted(treff.items(), key=lambda x: x[1].get("publication-date", "")):
        d = I.fra_sokefelt(n)
        if not d or not d["vinnere"]:
            continue
        # samme tildeling kunngjort på nytt (rettelse/ny versjon med nytt nummer)
        sig = (I.rens_tittel(d.get("tittel") or "").lower(), tuple(sorted(v.get("orgnr") or v.get("navn") or "" for v in d["vinnere"])), d.get("verdi"))
        if sig in sett:
            continue
        sett.add(sig)
        # Felles anskaffelse med flere innkjøpere: verdien gjelder alle deltakerne og kan ikke tilskrives én av dem
        felles = felles_som_delt and antall_kjopere(n) > 1
        flere = len(d["vinnere"]) > 1 or felles
        for v in d["vinnere"]:
            nokkel = v.get("orgnr") or (v.get("navn") or "").upper()
            if not nokkel:
                continue
            rad = {"kunngjoring": pub, "navn": I.rens_tittel(d.get("tittel")),
                   "dato": (d.get("kontraktsdato") or n.get("publication-date") or "")[:10],
                   "leverandor": nokkel, "belop_nok": None if flere else d.get("verdi"),
                   "delt_verdi_nok": d.get("verdi") if flere else None,
                   "antall_vinnere": len(d["vinnere"]), "antall_kjopere": antall_kjopere(n), "antall_tilbud": d.get("antall_tilbud"),
                   "prosedyre": d.get("prosedyre"), "type": n.get("notice-type")}
            if d.get("verdi_ikke_total"):
                rad["oppgitt_verdi_ikke_total_nok"] = d["verdi_ikke_total"]
            kontrakter.append(rad)
            L = leverandorer.setdefault(nokkel, {"orgnr": v.get("orgnr"), "navn": v.get("navn"), "land": v.get("land"),
                                                 "sum_alene_nok": 0, "antall_kontrakter": 0, "antall_delte": 0,
                                                 "sum_delt_nok": 0, "ett_tilbud": 0, "uten_konkurranse": 0})
            L["antall_kontrakter"] += 1
            if flere:
                L["antall_delte"] += 1
                L["sum_delt_nok"] += d.get("verdi") or 0
            else:
                L["sum_alene_nok"] += d.get("verdi") or 0
            if d.get("antall_tilbud") == 1:
                L["ett_tilbud"] += 1
            if d.get("prosedyre") in I.DIREKTE or n.get("notice-type") == "veat":
                L["uten_konkurranse"] += 1

    numre = [k for k in leverandorer if leverandorer[k]["orgnr"]]
    brreg_batch(numre)
    for o in numre:
        e = BRREG_MINNE[o] if o in BRREG_MINNE else I.brreg_enhet(o)
        if e:
            aktorer[o] = e
            leverandorer[o]["navn"] = e["navn"] or leverandorer[o]["navn"]
            leverandorer[o]["organisasjonsform"] = e.get("type")

    lev = sorted(leverandorer.values(), key=lambda x: -(x["sum_alene_nok"]))
    sum_alene = sum(x["sum_alene_nok"] for x in lev)
    for x in lev:
        x["andel_av_sum_alene"] = round(x["sum_alene_nok"] / sum_alene, 4) if sum_alene else None
    signaler = lag_signaler(kontrakter, lev)

    doc = {
        "skjema": "skatteflyt/kjoper v0.1",
        "id": reg["id"], "navn": reg["navn"], "orgnr": reg.get("orgnr"), "budsjett": reg.get("budsjett"),
        "periode_fra": reg.get("fra_dato", FRA)[:4] + "-" + reg.get("fra_dato", FRA)[4:6], "sist_innhentet": I.IDAG,
        "merknad": "Tildelt kontraktsverdi fra kunngjøringer i TED (over EØS-terskelverdi). Rammeavtaler oppgis ofte med maksimal verdi. Ikke utbetalte beløp.",
        "sum_kjent_kontraktsverdi_nok": sum_alene + sum({k["kunngjoring"]: k["delt_verdi_nok"] or 0 for k in kontrakter if k["delt_verdi_nok"]}.values()),
        "antall_kunngjoringer": len({k["kunngjoring"] for k in kontrakter}),
        "leverandorer": lev, "kontrakter": kontrakter, "signaler": signaler, "aktorer": aktorer,
        "kilder": {"ted-sok": {"tittel": "TED Search API: " + " | ".join(sporringer), "url": I.TED_SEARCH,
                               "type": "offentlig_primær", "hentet": I.IDAG},
                   "brreg": {"tittel": "Enhetsregisteret åpent API", "url": I.BRREG, "type": "offentlig_primær", "hentet": I.IDAG}},
    }
    I.logg(f"  {len(kontrakter)} tildelingsrader, {len(lev)} leverandører, sum {doc['sum_kjent_kontraktsverdi_nok'] / 1e9:.1f} mrd.")
    return doc


def del_opp(doc, deler):
    """Deler en innkjøpers kontrakter etter tittel (regex), slik at de kan kobles til posten som betaler dem.
    Nav kjøper for eksempel hjelpemidler (folketrygden, kap. 2661) og arbeidsmarkedstiltak (kap. 634) i tillegg til egen drift (kap. 605).
    Første del med treff vinner. Kontrakter uten treff blir igjen hos innkjøperen."""
    grupper = {d["id"]: [] for d in deler}
    rest = []
    for k in doc["kontrakter"]:
        d = next((d for d in deler if re.search(d["tittel"], k["navn"] or "", re.I)), None)
        (grupper[d["id"]] if d else rest).append(k)

    def ny(id_, navn, budsjett, kontrakter, merknad=None):
        lev = {}
        for k in kontrakter:
            g = next((x for x in doc["leverandorer"] if (x.get("orgnr") or (x.get("navn") or "").upper()) == k["leverandor"]), {})
            L = lev.setdefault(k["leverandor"], {"orgnr": g.get("orgnr"), "navn": g.get("navn"), "land": g.get("land"),
                                                  "sum_alene_nok": 0, "antall_kontrakter": 0, "antall_delte": 0, "sum_delt_nok": 0,
                                                  "ett_tilbud": 0, "uten_konkurranse": 0, **({"organisasjonsform": g["organisasjonsform"]} if g.get("organisasjonsform") else {})})
            L["antall_kontrakter"] += 1
            if k["delt_verdi_nok"] is not None:
                L["antall_delte"] += 1
                L["sum_delt_nok"] += k["delt_verdi_nok"] or 0
            else:
                L["sum_alene_nok"] += k["belop_nok"] or 0
            L["ett_tilbud"] += k["antall_tilbud"] == 1
            L["uten_konkurranse"] += k["prosedyre"] in I.DIREKTE or k["type"] == "veat"
        ls = sorted(lev.values(), key=lambda x: -x["sum_alene_nok"])
        sa = sum(x["sum_alene_nok"] for x in ls)
        for x in ls:
            x["andel_av_sum_alene"] = round(x["sum_alene_nok"] / sa, 4) if sa else None
        sig = lag_signaler(kontrakter, ls)
        orgnr = {x["orgnr"] for x in ls if x["orgnr"]}
        return {**doc, "id": id_, "navn": navn, "budsjett": budsjett,
                "merknad": doc["merknad"] + (" " + merknad if merknad else ""),
                "sum_kjent_kontraktsverdi_nok": sa + sum({k["kunngjoring"]: k["delt_verdi_nok"] or 0 for k in kontrakter if k["delt_verdi_nok"]}.values()),
                "antall_kunngjoringer": len({k["kunngjoring"] for k in kontrakter}),
                "leverandorer": ls, "kontrakter": kontrakter, "signaler": sig,
                "aktorer": {o: e for o, e in doc["aktorer"].items() if o in orgnr}}

    ut = [ny(d["id"], d["navn"], d["budsjett"], grupper[d["id"]], f"Delt ut fra {doc['navn']} etter kontraktstittel (mønster: {d['tittel']}).") for d in deler]
    return ny(doc["id"], doc["navn"], doc["budsjett"], rest, "Kontrakter som gjelder " + ", ".join(d["navn"] for d in deler) + " er skilt ut som egne innkjøpere.") , ut


def oppsummer(doc):
    return {"id": doc["id"], "navn": doc["navn"], "budsjett": doc.get("budsjett"),
            "sum_kjent_kontraktsverdi_nok": doc["sum_kjent_kontraktsverdi_nok"],
            "antall_kunngjoringer": doc["antall_kunngjoringer"], "antall_leverandorer": len(doc["leverandorer"]),
            "storste_leverandorer": [{k: x[k] for k in ("orgnr", "navn", "sum_alene_nok", "antall_kontrakter")} for x in doc["leverandorer"][:10]],
            "signaler": [s["type"] for s in doc["signaler"]], "sist_innhentet": doc["sist_innhentet"],
            "fil": f"{doc['id']}.json"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kjoper")
    ap.add_argument("--mappe", default=DATA, help="mappe med register.json, f.eks. data/kommunale-kjopere")
    a = ap.parse_args()
    mappe = os.path.join(ROT, a.mappe) if not os.path.isabs(a.mappe) else a.mappe
    with open(os.path.join(mappe, "register.json"), encoding="utf-8") as f:
        R = json.load(f)
    register, felles = R["kjopere"], bool(R.get("felles_som_delt"))
    for reg in register:
        if a.kjoper and reg["id"] != a.kjoper:
            continue
        doc = kjor(reg, felles)
        docs = [doc]
        if reg.get("deler"):
            doc, ut = del_opp(doc, reg["deler"])
            docs = [doc, *ut]
        for d in docs:
            with open(os.path.join(mappe, f"{d['id']}.json"), "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False, indent=1)
    idx = []
    for id_ in [x for reg in register for x in [reg["id"], *(d["id"] for d in reg.get("deler", []))]]:
        p = os.path.join(mappe, f"{id_}.json")
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                idx.append(oppsummer(json.load(f)))
    with open(os.path.join(mappe, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"generert": I.IDAG, "merknad": "Tildelt kontraktsverdi fra TED, ikke utbetalinger.", "kjopere": idx},
                  f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()

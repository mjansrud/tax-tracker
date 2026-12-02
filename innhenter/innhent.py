#!/usr/bin/env python3
"""Innhenter for skatteflyt-prosjekter (kun standardbiblioteket).

For hvert prosjekt i data/prosjekter/register.json:
  1. finner byggherrens organisasjonsnummer i Enhetsregisteret,
  2. søker etter tildelings- og endringskunngjøringer i TED (åpent API, ingen nøkkel),
  3. leser hver kunngjørings XML: leverandør + orgnr, verdi, antall tilbud, prosedyre, dato,
  4. henter leverandørenes roller fra Enhetsregisteret (og deltakere i ANS/DA ett nivå ned),
  5. lager nøytrale signaler (lav konkurranse, direkte anskaffelse, kontraktsendring, konsentrasjon),
  6. fletter alt inn i data/prosjekter/<id>.json uten å røre manuelt innlagte opplysninger,
  7. skriver data/prosjekter/index.json som appen kan lese.

Bruk:
  python3 innhenter/innhent.py                    # alle prosjekter
  python3 innhenter/innhent.py --prosjekt fornebubanen
  python3 innhenter/innhent.py --tørrkjøring      # skriver ikke filer
Svar fra API-ene mellomlagres i innhenter/.cache/ slik at gjentatte kjøringer er raske og skånsomme.
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date

ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROT, "innhenter", ".cache")
TED_SEARCH = "https://api.ted.europa.eu/v3/notices/search"
TED_XML = "https://ted.europa.eu/en/notice/{pub}/xml"
BRREG = "https://data.brreg.no/enhetsregisteret/api"
UA = "skatteflyt-innhenter/0.1 (apne offentlige data)"
TILDELINGSTYPER = "can-standard can-social can-desg can-tran can-modif veat"
IDAG = date.today().isoformat()
LOGG = []
STATUS = {}


def logg(*a):
    s = " ".join(str(x) for x in a)
    LOGG.append(s)
    print(s, file=sys.stderr)


# ---------------------------------------------------------------- HTTP
import http.client as _hc
http_client_feil = _hc.HTTPException


def http(url, data=None, headers=None, cache=True, forsok=4):
    nokkel = hashlib.sha1((url + (data.decode() if data else "")).encode()).hexdigest()
    sti = os.path.join(CACHE, nokkel)
    if cache and os.path.exists(sti):
        with open(sti, "rb") as f:
            return 200, f.read()
    h = {"User-Agent": UA, "Accept": "*/*"}
    h.update(headers or {})
    for i in range(forsok):
        try:
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    import gzip
                    body = gzip.decompress(body)
                STATUS[url] = (r.status, r.headers.get("Content-Type"), len(body))
            if not body:
                return 204, b""
            if cache:
                os.makedirs(CACHE, exist_ok=True)
                with open(sti, "wb") as f:
                    f.write(body)
            time.sleep(0.3)
            return 200, body
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and i < forsok - 1:
                time.sleep(2 ** (i + 1))
                continue
            return e.code, e.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError, http_client_feil) as e:
            if i < forsok - 1:
                time.sleep(2 ** (i + 1))
                continue
            return 0, str(e).encode()
    return 0, b""


def hent_json(url, **kw):
    kode, body = http(url, **kw)
    if kode != 200:
        return kode, None
    return kode, json.loads(body)


# ---------------------------------------------------------------- Brønnøysund
def orgnr_rens(s):
    if not s:
        return None
    d = re.sub(r"\D", "", str(s))
    return d if len(d) == 9 else None


def brreg_enhet(orgnr):
    for typ in ("enheter", "underenheter"):
        kode, j = hent_json(f"{BRREG}/{typ}/{orgnr}")
        if j:
            return {
                "navn": j.get("navn"),
                "type": (j.get("organisasjonsform") or {}).get("kode"),
                "overordnet": j.get("overordnetEnhet"),
                "stiftet": j.get("stiftelsesdato"),
                "kommune": (j.get("forretningsadresse") or {}).get("kommune"),
                "naering": (j.get("naeringskode1") or {}).get("beskrivelse"),
                "konkurs": j.get("konkurs"),
                "under_avvikling": j.get("underAvvikling"),
                "kilde": "brreg",
            }
    return None


def brreg_sok(navn):
    q = urllib.parse.urlencode({"navn": navn, "size": 5})
    kode, j = hent_json(f"{BRREG}/enheter?{q}")
    treff = ((j or {}).get("_embedded") or {}).get("enheter") or []
    for t in treff:
        if t.get("navn", "").upper() == navn.upper():
            return t["organisasjonsnummer"]
    return treff[0]["organisasjonsnummer"] if len(treff) == 1 else None


def personnavn(p):
    n = (p or {}).get("navn") or {}
    return " ".join(x for x in (n.get("fornavn"), n.get("mellomnavn"), n.get("etternavn")) if x) or None


def brreg_roller(orgnr):
    """Returnerer liste av roller. Kun navn lagres for personer (ikke fødselsdato)."""
    kode, j = hent_json(f"{BRREG}/enheter/{orgnr}/roller")
    ut = []
    for gruppe in (j or {}).get("rollegrupper", []):
        for r in gruppe.get("roller", []):
            if r.get("fratraadt"):
                continue
            typ = r.get("type") or {}
            rad = {"enhet": orgnr, "rolle": typ.get("beskrivelse"), "rollekode": typ.get("kode"),
                   "kilde": "brreg", "sikkerhet": "verifisert"}
            if r.get("person"):
                if r["person"].get("erDoed"):
                    continue
                rad["innehaver"] = {"person": personnavn(r["person"])}
            elif r.get("enhet"):
                e = r["enhet"]
                navn = e.get("navn")
                rad["innehaver"] = {"orgnr": e.get("organisasjonsnummer"),
                                    "navn": " ".join(navn) if isinstance(navn, list) else navn}
            else:
                continue
            ut.append(rad)
    return ut


# ---------------------------------------------------------------- TED
SOKEFELT = ["publication-number", "notice-type", "publication-date", "notice-title", "buyer-name", "links",
            "title-proc", "procedure-type", "winner-name", "winner-identifier", "winner-country",
            "organisation-name-tenderer", "organisation-identifier-tenderer", "total-value", "total-value-cur",
            "result-value-notice", "received-submissions-type-val", "received-submissions-type-code",
            "contract-conclusion-date", "modification-previous-notice-identifier"]


def liste(v):
    if v is None:
        return []
    if isinstance(v, dict):
        v = flerspraklig_liste(v)
    return v if isinstance(v, list) else [v]


def flerspraklig_liste(v, foretrukket=("nor", "nob", "eng")):
    for s in foretrukket:
        if v.get(s):
            return v[s] if isinstance(v[s], list) else [v[s]]
    x = next(iter(v.values()), [])
    return x if isinstance(x, list) else [x]


def fra_sokefelt(n):
    """Tolker kunngjøringen direkte fra søkesvaret (eForms-felt, fra ca. 2023). Returnerer None
    hvis søkesvaret mangler vinner og verdi (typisk eldre kunngjøringer)."""
    ider = liste(n.get("winner-identifier"))
    navn = liste(n.get("winner-name"))
    land = liste(n.get("winner-country"))
    if not navn and ider:  # slå opp navn via tenderer-listene, som har samme rekkefølge
        tid, tnavn = liste(n.get("organisation-identifier-tenderer")), liste(n.get("organisation-name-tenderer"))
        kart = dict(zip(tid, tnavn)) if len(tid) == len(tnavn) else {}
        navn = [kart.get(i) for i in ider]
    vinnere = []
    for i in range(max(len(ider), len(navn))):
        l = land[i] if i < len(land) else None
        vinnere.append({"navn": navn[i] if i < len(navn) else None,
                        "orgnr": orgnr_rens(ider[i]) if i < len(ider) and l in (None, "NOR") else None,
                        "land": l, "belop": None})
    valuta = (liste(n.get("total-value-cur")) or [None])[0]
    verdi = tall(str(n.get("total-value"))) if n.get("total-value") is not None else tall(n.get("result-value-notice"))
    koder, verdier = liste(n.get("received-submissions-type-code")), liste(n.get("received-submissions-type-val"))
    tilbud = [int(tall(v)) for k, v in zip(koder, verdier) if k in ("tenders", "t-esubm") and tall(v)]  # 0 = ikke oppgitt
    if not vinnere and verdi is None:
        return None
    # Kunngjøringer i TED ligger over EØS-terskelverdien (over 1 mill. kr). En oppgitt verdi under
    # MIN_TOTALVERDI er nesten alltid en timepris, enhetspris eller plassholder (f.eks. 1 kr), ikke
    # kontraktsverdien. Den holdes utenfor summene, men tas vare på.
    lav = verdi is not None and valuta in (None, "NOK") and verdi < MIN_TOTALVERDI
    return {"skjema": "ted-api", "tittel": flerspraklig(n.get("title-proc")) or flerspraklig(n.get("notice-title")),
            "prosedyre": n.get("procedure-type"), "vinnere": vinnere,
            "verdi": verdi if valuta in (None, "NOK") and not lav else None, "valuta": valuta,
            "verdi_ikke_total": verdi if lav else None,
            "verdi_annen_valuta": verdi if valuta not in (None, "NOK") else None,
            "antall_tilbud": min(tilbud) if tilbud else None,
            "kontraktsdato": (liste(n.get("contract-conclusion-date")) or [None])[0],
            "endring": n.get("notice-type") == "can-modif",
            "endrer": (liste(n.get("modification-previous-notice-identifier")) or [None])[0]}


def ted_sok(sokeord, fra_dato="20150101"):
    """Søker tildelings-/endringskunngjøringer, ett søkeord om gangen (TED gir 0 treff på
    sammensatte OR-uttrykk med flere ord). Prøver først kjøpernavn, så fritekst.
    Returnerer (treff, spørringer, brukte_fritekst)."""
    alle, brukt, fritekst = {}, [], False
    for ord_ in sokeord:
        maler = [
            (f'buyer-name ~ ("{ord_}") AND notice-type IN ({TILDELINGSTYPER}) AND publication-date>={fra_dato}', False),
            (f'FT ~ ("{ord_}") AND buyer-country IN (NOR) AND notice-type IN ({TILDELINGSTYPER}) AND publication-date>={fra_dato}', True),
        ]
        for q, er_fritekst in maler:
            body = {"query": q, "fields": SOKEFELT, "limit": 250, "scope": "ALL",
                    "onlyLatestVersions": False, "paginationMode": "ITERATION"}
            treff, ok = [], True
            while True:
                kode, raw = http(TED_SEARCH, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
                if kode != 200:
                    logg(f"  TED-spørring avvist ({kode}): {q[:90]} … {raw[:200]!r}")
                    ok = False
                    break
                side = json.loads(raw)
                treff += side.get("notices", [])
                tok = side.get("iterationNextToken")
                if not tok or not side.get("notices"):
                    break
                body["iterationNextToken"] = tok
            logg(f"  TED: {len(treff)} treff: {q[:100]}")
            if ok and treff:
                for n in treff:
                    alle.setdefault(n.get("publication-number"), n)
                brukt.append(q)
                fritekst = fritekst or er_fritekst
                break
    return list(alle.values()), brukt, fritekst


def eller(a, b):
    """ElementTree-elementer uten barn er «falsy», så «or» kan ikke brukes."""
    return a if a is not None else b


def lokal(tag):
    return tag.rsplit("}", 1)[-1]


def finn(el, *sti):
    """Første etterkommer som følger stien av lokale navn (navnerom ignoreres)."""
    kand = [el]
    for navn in sti:
        nye = []
        for k in kand:
            nye += [b for b in k.iter() if lokal(b.tag) == navn and b is not k]
        kand = nye
        if not kand:
            return None
    return kand[0]


def tekst(el, *sti):
    e = finn(el, *sti) if sti else el
    return e.text.strip() if e is not None and e.text and e.text.strip() else None


def tall(s):
    if s is None:
        return None
    s = s.replace(" ", "").replace(" ", "")
    if "," in s and "." not in s:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


MIN_TOTALVERDI = 100_000

DIREKTE = {"neg-wo-call", "PT_NEGOTIATED_WITHOUT_PUBLICATION", "PT_AWARD_CONTRACT_WITHOUT_CALL",
           "PT_AWARD_CONTRACT_WITHOUT_PUBLICATION"}


def parse_ted_xml(xml_bytes):
    """Leser både eForms (2023-) og eldre TED-skjema (R2.0.x). Returnerer dict."""
    rot = ET.fromstring(xml_bytes)
    alle = list(rot.iter())
    navn = {lokal(e.tag) for e in alle}
    if "TendererParty" in navn or "LotTender" in navn or "NoticeResult" in navn or "ContractModification" in navn:
        return _parse_eforms(rot)
    return _parse_r2(rot)


def _parse_eforms(rot):
    orgs = {}
    for o in rot.iter():
        if lokal(o.tag) != "Organization":
            continue
        c = eller(finn(o, "Company"), o)
        oid = tekst(c, "PartyIdentification", "ID")
        if oid:
            orgs[oid] = {"navn": tekst(c, "PartyName", "Name"),
                         "orgnr_raw": tekst(c, "PartyLegalEntity", "CompanyID"),
                         "land": tekst(c, "PostalAddress", "Country", "IdentificationCode")}
    parter = {}
    for tp in rot.iter():
        if lokal(tp.tag) == "TenderingParty" and finn(tp, "Tenderer") is not None:
            tid = tekst(tp, "ID")
            parter[tid] = [tekst(t, "ID") for t in tp.iter() if lokal(t.tag) == "Tenderer"]
    vinnere, verdi = [], None
    for lt in rot.iter():
        if lokal(lt.tag) != "LotTender":
            continue
        tp = finn(lt, "TenderingParty")
        tpa = tekst(tp, "ID") if tp is not None else None
        belop = tall(tekst(lt, "LegalMonetaryTotal", "PayableAmount"))
        for oid in parter.get(tpa, []):
            o = orgs.get(oid, {})
            vinnere.append({"navn": o.get("navn"), "orgnr": orgnr_rens(o.get("orgnr_raw")) if o.get("land") in (None, "NOR") else None,
                            "land": o.get("land"), "belop": belop})
    tot = tekst(rot, "NoticeResult", "TotalAmount")
    verdi = tall(tot) if tot else (sum(v["belop"] for v in vinnere if v["belop"]) or None)
    tilbud = None
    for st in rot.iter():
        if lokal(st.tag) == "ReceivedSubmissionsStatistics" and tekst(st, "StatisticsCode") == "tenders":
            n = tall(tekst(st, "StatisticsNumeric"))
            tilbud = int(n) if n is not None else tilbud
    datoer = [tekst(s, "IssueDate") for s in rot.iter() if lokal(s.tag) == "SettledContract"]
    return {"skjema": "eforms", "tittel": tekst(rot, "ProcurementProject", "Name"),
            "prosedyre": tekst(rot, "TenderingProcess", "ProcedureCode"),
            "vinnere": _unik(vinnere), "verdi": verdi, "antall_tilbud": tilbud,
            "kontraktsdato": next((d for d in datoer if d), None),
            "endring": any(lokal(e.tag) == "ContractModification" for e in rot.iter())}


def _parse_r2(rot):
    vinnere = []
    for c in rot.iter():
        if lokal(c.tag) != "CONTRACTOR":
            continue
        a = eller(finn(c, "ADDRESS_CONTRACTOR"), c)
        land = (finn(a, "COUNTRY").attrib.get("VALUE") if finn(a, "COUNTRY") is not None else None)
        vinnere.append({"navn": tekst(a, "OFFICIALNAME"),
                        "orgnr": orgnr_rens(tekst(a, "NATIONALID")) if land in (None, "NO") else None,
                        "land": land, "belop": None})
    tilbud = tekst(rot, "NB_TENDERS_RECEIVED")
    vt = finn(rot, "VAL_TOTAL")
    verdi = tall(vt.text) if vt is not None and vt.text else None
    prosedyre = next((lokal(e.tag) for e in rot.iter() if lokal(e.tag).startswith("PT_")), None)
    form = next((lokal(e.tag) for e in rot.iter() if re.match(r"F\d\d_\d{4}", lokal(e.tag))), "")
    fe = finn(rot, "FORM_SECTION")
    tittel = tekst(fe if fe is not None else rot, "OBJECT_CONTRACT", "TITLE", "P") or tekst(rot, "TITLE", "P")
    for_, etter = finn(rot, "VAL_TOTAL_BEFORE"), finn(rot, "VAL_TOTAL_AFTER")
    return {"skjema": "ted-r2", "tittel": tittel, "prosedyre": prosedyre,
            "vinnere": _unik(vinnere), "verdi": verdi,
            "antall_tilbud": int(tall(tilbud)) if tall(tilbud) is not None else None,
            "kontraktsdato": tekst(rot, "DATE_CONCLUSION_CONTRACT"),
            "endring": form.startswith("F20"),
            "endring_for": tall(for_.text) if for_ is not None and for_.text else None,
            "endring_etter": tall(etter.text) if etter is not None and etter.text else None}


def _unik(vinnere):
    sett, ut = set(), []
    for v in vinnere:
        k = (v.get("orgnr") or "", (v.get("navn") or "").upper(), v.get("belop"))
        if k not in sett:
            sett.add(k)
            ut.append(v)
    return ut


TED_XML_ALT = ["https://ted.europa.eu/en/notice/{pub}/xml"]


def xml_kandidater(pub, lenker):
    ut = []
    if isinstance(lenker, dict):
        x = lenker.get("xml")
        if isinstance(x, dict):
            ut += [x.get("MUL")] + list(x.values())
        elif isinstance(x, str):
            ut.append(x)
    ut += [u.format(pub=pub) for u in TED_XML_ALT]
    sett, unike = set(), []
    for u in ut:
        if u and u not in sett:
            sett.add(u)
            unike.append(u)
    return unike


XML_TILGJENGELIG = [True]


def ted_kunngjoring(pub, lenker=None):
    """Reserve for eldre kunngjøringer: leser notice-XML. TED beskytter XML-nedlasting med en
    bot-sjekk (AWS WAF, svar 202 uten innhold). Vi omgår den ikke; ved første slike svar slås
    XML-henting av for resten av kjøringen."""
    if not XML_TILGJENGELIG[0]:
        return None
    forsok = []
    for url in xml_kandidater(pub, lenker):
        kode, raw = http(url, headers={"Accept": "application/xml, text/xml;q=0.9, */*;q=0.1"})
        info = STATUS.get(url)
        forsok.append(f"{url} -> {kode} {info[1] if info else ''} {len(raw)} byte")
        if kode == 204:
            XML_TILGJENGELIG[0] = False
            logg("  TED-XML er bak en bot-sjekk (tomt svar). Hopper over XML resten av kjøringen.")
            return None
        if kode != 200 or not raw.lstrip().startswith(b"<") or b"<html" in raw[:1000].lower():
            continue
        try:
            d = parse_ted_xml(raw)
        except ET.ParseError:
            forsok[-1] += " (ikke gyldig XML)"
            continue
        d["url"] = f"https://ted.europa.eu/en/notice/{pub}/pdf"
        return d
    logg(f"  Fant ingen lesbar XML for {pub}: " + " | ".join(forsok))
    return None


def flerspraklig(v, foretrukket=("nor", "nob", "eng")):
    if isinstance(v, dict):
        for s in foretrukket:
            if v.get(s):
                x = v[s]
                return x[0] if isinstance(x, list) else x
        x = next(iter(v.values()), None)
        return x[0] if isinstance(x, list) else x
    if isinstance(v, list):
        return v[0] if v else None
    return v


# ---------------------------------------------------------------- Signaler
def rens_tittel(t):
    """Fjerner doble ord som TED-titler ofte har («Contract Contract 3301 …») og ekstra mellomrom."""
    if not t:
        return t
    t = re.sub(r"\s+", " ", t).strip()
    return re.sub(r"\b(\w+)(\s+\1\b)+", r"\1", t, flags=re.IGNORECASE)


def lag_signaler(kontrakter):
    sig = []
    auto = [k for k in kontrakter if k.get("opprinnelse") == "ted"]
    for k in auto:
        kid = k["kilde"]
        if k.get("antall_tilbud") is not None and k["antall_tilbud"] <= 2:
            sig.append({"type": "lav_konkurranse", "kontrakt": k["id"],
                        "tekst": f"«{k['navn']}» fikk {k['antall_tilbud']} tilbud.", "kilder": [kid]})
        if k.get("prosedyre") in DIREKTE or k.get("kunngjoringstype") == "veat":
            sig.append({"type": "direkte_anskaffelse", "kontrakt": k["id"],
                        "tekst": f"«{k['navn']}» ble tildelt uten forutgående konkurranse (prosedyre: {k.get('prosedyre') or 'veat'}).",
                        "kilder": [kid]})
        if k.get("endring"):
            t = f"Kunngjort endring av kontrakt «{k['navn']}»."
            if k.get("endring_for") and k.get("endring_etter"):
                t += f" Verdi før {k['endring_for']:,.0f} kr, etter {k['endring_etter']:,.0f} kr.".replace(",", " ")
            sig.append({"type": "kontraktsendring", "kontrakt": k["id"], "tekst": t, "kilder": [kid]})
    # konsentrasjon: én leverandør med over 40 % av kjent kontraktsverdi (krever minst 3 kontrakter med beløp)
    med_belop = [k for k in kontrakter if k.get("belop_nok")]
    if len(med_belop) >= 3:
        tot = sum(k["belop_nok"] for k in med_belop)
        per = {}
        for k in med_belop:
            lev = k.get("leverandor") or {}
            n = lev.get("orgnr") or lev.get("navn")
            per[n] = per.get(n, 0) + k["belop_nok"]
        for n, b in per.items():
            if n and b / tot > 0.4:
                sig.append({"type": "konsentrasjon", "tekst": f"Én leverandør ({n}) har {b / tot:.0%} av kjent kontraktsverdi.",
                            "kilder": sorted({k["kilde"] for k in med_belop if (k.get('leverandor') or {}).get('orgnr', (k.get('leverandor') or {}).get('navn')) == n})})
    for s in sig:
        s.update({"opprinnelse": "auto", "sikkerhet": "verifisert"})
    return sig


# ---------------------------------------------------------------- Prosjekt
def kjør_prosjekt(reg, datadir, maks=None):
    pid = reg["id"]
    logg(f"\n== {reg['navn']} ({pid})")
    sti = os.path.join(datadir, f"{pid}.json")
    if os.path.exists(sti):
        with open(sti, encoding="utf-8") as f:
            doc = json.load(f)
    else:
        doc = {"skjema": "skatteflyt/prosjekt v0.2", "prosjekt": {"id": pid, "navn": reg["navn"], "kontrakter": [],
               "rammer": [], "finansiering": [], "signaler": []}, "aktorer": {}, "roller": [], "kilder": {}}
    P = doc["prosjekt"]
    for felt in ("beskrivelse", "budsjett", "kategori"):
        if reg.get(felt):
            P[felt] = reg[felt]

    # 1. byggherre(r)
    byggherrer = []
    for b in reg.get("byggherre", []):
        orgnr = b.get("orgnr") or brreg_sok(b["navn"])
        if not orgnr:
            logg(f"  Fant ikke orgnr for byggherre «{b['navn']}»")
            continue
        e = brreg_enhet(orgnr)
        if e:
            doc["aktorer"][orgnr] = {**doc["aktorer"].get(orgnr, {}), **e}
        byggherrer.append(orgnr)
    if byggherrer:
        P["byggherre"] = {"orgnr": byggherrer[0], "kilde": "brreg"}
        if len(byggherrer) > 1:
            P["byggherre_alle"] = byggherrer

    # 2–3. TED
    sokeord = reg.get("ted_sok") or [reg["navn"]]
    treff, sporringer, fritekst = ted_sok(sokeord, reg.get("fra_dato", "20150101"))
    q = " | ".join(sporringer)
    filter_ord = [o.lower() for o in reg.get("filter_ord", [])]
    if fritekst and not filter_ord:
        filter_ord = [o.lower() for o in sokeord]  # fritekst treffer også omtale i andre prosjekter
    nye, uten_detaljer = [], []
    for n in treff[: maks or None]:
        pub = n.get("publication-number")
        tittel_sok = flerspraklig(n.get("notice-title")) or ""
        # «notice-title» er bare «Land-By: CPV-kategori», så vi matcher på prosedyretittel og kjøpernavn
        alle_titler = json.dumps([n.get("title-proc"), n.get("buyer-name")], ensure_ascii=False).lower()
        if filter_ord and not any(o in alle_titler for o in filter_ord):
            continue  # store byggherrer (Statsbygg, Vegvesenet …): sjekk tittel før vi henter XML
        d = fra_sokefelt(n) or ted_kunngjoring(pub, n.get("links"))
        if not d:
            uten_detaljer.append({"kunngjoring": pub, "type": n.get("notice-type"), "dato": (n.get("publication-date") or "")[:10],
                                  "prosedyre": n.get("procedure-type"), "url": f"https://ted.europa.eu/en/notice/{pub}/pdf"})
            continue
        d.setdefault("url", f"https://ted.europa.eu/en/notice/{pub}/pdf")
        helhet = f"{tittel_sok} {d.get('tittel') or ''}".lower()
        if filter_ord and not any(o in helhet for o in filter_ord):
            continue
        kid = f"ted-{pub}"
        doc["kilder"][kid] = {"tittel": f"TED {pub}: {rens_tittel(d.get('tittel') or tittel_sok)}", "url": d["url"],
                              "type": "offentlig_primær", "hentet": IDAG}
        vinnere = d["vinnere"] or [{}]
        for i, v in enumerate(vinnere):
            belop = v.get("belop") if len(vinnere) > 1 else (v.get("belop") or d.get("verdi"))
            ekstra = {"delt_verdi_nok": d.get("verdi"), "antall_vinnere": len(vinnere)} if len(vinnere) > 1 and not v.get("belop") else {}
            if d.get("verdi_annen_valuta"):
                ekstra.update({"verdi_annen_valuta": d["verdi_annen_valuta"], "valuta": d.get("valuta")})
            if d.get("verdi_ikke_total"):
                ekstra["oppgitt_verdi_ikke_total_nok"] = d["verdi_ikke_total"]
            if d.get("endrer"):
                ekstra["endrer_kunngjoring"] = d["endrer"]
            nye.append({**ekstra, 
                "id": f"ted-{pub}" + (f"-{i + 1}" if len(vinnere) > 1 else ""),
                "navn": rens_tittel(d.get("tittel") or tittel_sok),
                "leverandor": {"orgnr": v["orgnr"]} if v.get("orgnr") else ({"navn": v.get("navn"), "land": v.get("land")} if v.get("navn") else None),
                **({} if v else {"merknad": "Eldre kunngjøring: leverandøren står bare i kunngjøringsteksten (se lenke)."}),
                "belop_nok": belop,
                "belop_type": "kontraktsverdi i kunngjøring (TED)" if belop else None,
                "dato": d.get("kontraktsdato") or n.get("publication-date", "")[:10],
                "antall_tilbud": d.get("antall_tilbud"), "prosedyre": d.get("prosedyre"),
                "kunngjoringstype": n.get("notice-type"), "endring": d.get("endring"),
                "endring_for": d.get("endring_for"), "endring_etter": d.get("endring_etter"),
                "kilde": kid, "sikkerhet": "verifisert", "opprinnelse": "ted",
            })
            if v.get("orgnr") and v["orgnr"] not in doc["aktorer"]:
                e = brreg_enhet(v["orgnr"]) or {"navn": v.get("navn"), "kilde": kid}
                doc["aktorer"][v["orgnr"]] = e
    # fletting: kontrakter med manuelt «ted»-felt får TED-data, øvrige auto-kontrakter erstattes
    manuelle = [k for k in P.get("kontrakter", []) if k.get("opprinnelse") != "ted"]
    koblet = {}
    for k in manuelle:
        if k.get("ted"):
            koblet[f"ted-{k['ted']}"] = k
    for k in nye:
        m = koblet.get(k["kilde"])
        if m:
            m["ted_data"] = {x: k[x] for x in ("belop_nok", "antall_tilbud", "prosedyre", "dato") if k.get(x) is not None}
            if m.get("antall_tilbud") is None and k.get("antall_tilbud") is not None:
                m["antall_tilbud"] = k["antall_tilbud"]
    P["kontrakter"] = manuelle + [k for k in nye if k["kilde"] not in koblet]
    P["kunngjoringer_uten_detaljer"] = uten_detaljer
    if q:
        doc["kilder"]["ted-sok"] = {"tittel": f"TED søk: {q}", "url": TED_SEARCH, "type": "offentlig_primær", "hentet": IDAG}

    # 4. roller for leverandører (og ANS/DA-deltakere ett nivå ned)
    lev = {(k.get("leverandor") or {}).get("orgnr") for k in P["kontrakter"]} - {None}
    roller = [r for r in doc.get("roller", []) if r.get("kilde") != "brreg"]
    sett = set()
    ko = list(lev)
    while ko:
        o = ko.pop()
        if o in sett:
            continue
        sett.add(o)
        if o not in doc["aktorer"]:
            e = brreg_enhet(o)
            if e:
                doc["aktorer"][o] = e
        for r in brreg_roller(o):
            roller.append(r)
            inn = r["innehaver"].get("orgnr")
            if inn and r.get("rollekode") in ("DTSO", "DTPR", "KOMP", "INNH") and o in lev:
                ko.append(inn)
    unike, sett_r = [], set()
    for r in roller:
        k = (r.get("enhet"), r.get("rollekode") or r.get("rolle"), json.dumps(r.get("innehaver"), sort_keys=True, ensure_ascii=False))
        if k not in sett_r:
            sett_r.add(k)
            unike.append(r)
    # fast rekkefølge, så ukentlige kjøringer ikke gir støy i diffen
    doc["roller"] = sorted(unike, key=lambda r: (r.get("enhet") or "", r.get("rollekode") or "",
                                                 json.dumps(r.get("innehaver"), sort_keys=True, ensure_ascii=False)))
    doc["kilder"]["brreg"] = {"tittel": "Enhetsregisteret åpent API (Brønnøysundregistrene)", "url": BRREG,
                              "type": "offentlig_primær", "hentet": IDAG}

    # 5. signaler
    P["signaler"] = [s for s in P.get("signaler", []) if s.get("opprinnelse") != "auto"] + lag_signaler(P["kontrakter"])
    P["sist_innhentet"] = IDAG
    doc["skjema"] = "skatteflyt/prosjekt v0.2"
    logg(f"  {len(nye)} kontraktsrader fra TED, {len(lev)} leverandører med orgnr, {len(roller)} roller, "
         f"{sum(1 for s in P['signaler'] if s.get('opprinnelse') == 'auto')} auto-signaler")
    return doc


def oppsummer(doc):
    P = doc["prosjekt"]
    # Rammer for en delstrekning (delprosjekt: true) er ikke rammen for hele prosjektet.
    rammer = [r for r in P.get("rammer", []) if r.get("belop_mrd") and not r.get("delprosjekt")]
    siste = (next((r for r in rammer if r.get("hoved")), None)
             or next((r for r in reversed(rammer) if "kostnadsramme" in (r.get("type") or "")), None)
             or next((r for r in reversed(rammer) if "styringsramme" in (r.get("type") or "")), None)
             or (rammer[-1] if rammer else None))
    k = P.get("kontrakter", [])
    return {
        "id": P["id"], "navn": P["navn"], "kategori": P.get("kategori"), "budsjett": P.get("budsjett"),
        "byggherre": (P.get("byggherre") or {}).get("orgnr"),
        "siste_ramme": siste,
        "kjent_kontraktsverdi_nok": sum(x.get("belop_nok") or 0 for x in k)
        + sum({x["kilde"]: x.get("delt_verdi_nok") or 0 for x in k if x.get("delt_verdi_nok")}.values()),
        "antall_kontrakter": len(k),
        "antall_kontrakter_med_belop": sum(1 for x in k if x.get("belop_nok") or x.get("delt_verdi_nok")),
        "antall_leverandorer": len({(x.get("leverandor") or {}).get("orgnr") or (x.get("leverandor") or {}).get("navn") for x in k} - {None}),
        "signaler": sorted({s["type"] for s in P.get("signaler", [])}),
        "sist_innhentet": P.get("sist_innhentet"),
        "fil": f"{P['id']}.json",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prosjekt")
    ap.add_argument("--data", default=os.path.join(ROT, "data", "prosjekter"))
    ap.add_argument("--maks", type=int, help="maks antall kunngjøringer per prosjekt (test)")
    ap.add_argument("--tørrkjøring", action="store_true")
    a = ap.parse_args()
    with open(os.path.join(a.data, "register.json"), encoding="utf-8") as f:
        register = json.load(f)["prosjekter"]
    for reg in register:
        if a.prosjekt and reg["id"] != a.prosjekt:
            continue
        doc = kjør_prosjekt(reg, a.data, a.maks)
        if not a.tørrkjøring:
            with open(os.path.join(a.data, f"{reg['id']}.json"), "w", encoding="utf-8") as f:
                json.dump(doc, f, ensure_ascii=False, indent=1)
    if not a.tørrkjøring:
        idx = []
        for reg in register:
            p = os.path.join(a.data, f"{reg['id']}.json")
            if os.path.exists(p):
                with open(p, encoding="utf-8") as f:
                    idx.append(oppsummer(json.load(f)))
        with open(os.path.join(a.data, "index.json"), "w", encoding="utf-8") as f:
            json.dump({"generert": IDAG, "prosjekter": idx}, f, ensure_ascii=False, indent=1)
        with open(os.path.join(ROT, "innhenter", "siste-kjoring.log"), "w", encoding="utf-8") as f:
            f.write("\n".join(LOGG) + "\n")


if __name__ == "__main__":
    main()

"""Test av aggregering per innkjøper med oppdiktede søkesvar (ingen nettverk).
Kjør: python3 -I innhenter/tests/test_kjopere.py"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import innhent as I  # noqa: E402
import kjopere as K  # noqa: E402


def notice(pub, tittel, ider, navn, verdi, tilbud, prosedyre="open", typ="can-standard"):
    return {"publication-number": pub, "notice-type": typ, "publication-date": "2024-01-01Z",
            "buyer-name": {"eng": ["Testetaten"]}, "title-proc": {"eng": tittel},
            "winner-identifier": ider, "winner-name": {"eng": navn}, "winner-country": ["NOR"] * len(ider),
            "total-value": verdi, "total-value-cur": ["NOK"], "procedure-type": prosedyre,
            "received-submissions-type-code": ["tenders"], "received-submissions-type-val": [str(tilbud)]}


M = 1_000_000  # verdier under 100 000 kr regnes som timepriser, så fiksturen bruker millioner


SVAR = {"notices": [
    notice("1-2024", "Contract Contract A", ["111111111"], ["A AS"], 900 * M, 1),
    notice("2-2024", "Contract A", ["111111111"], ["A AS"], 900 * M, 1),            # duplikat, skal telles én gang
    notice("3-2024", "Rammeavtale B", ["222222222", "333333333"], ["B AS", "C AS"], 100 * M, 5),
    notice("4-2024", "Direkte", ["222222222"], ["B AS"], 50 * M, 1, prosedyre="neg-wo-call"),
    notice("5-2024", "Annen kjøper", ["444444444"], ["D AS"], 10 * M, 3) | {"buyer-name": {"eng": ["Noen andre"]}},
]}


class Tester(unittest.TestCase):
    def test_aggregering(self):
        def falsk_http(url, data=None, **kw):
            if "notices/search" in url:
                return 200, json.dumps(SVAR).encode()
            if "/enheter/" in url:
                return 200, json.dumps({"navn": "ENHET " + url[-9:], "organisasjonsform": {"kode": "AS"}}).encode()
            return 404, b""
        orig = I.http
        I.http = falsk_http
        try:
            doc = K.kjor({"id": "t", "navn": "Testetaten", "budsjett": {"kapittel": 1}})
        finally:
            I.http = orig
        lev = {x["orgnr"]: x for x in doc["leverandorer"]}
        self.assertNotIn("444444444", lev)                     # annen kjøper filtrert bort
        self.assertEqual(lev["111111111"]["sum_alene_nok"], 900 * M)  # duplikat ikke dobbelt
        self.assertEqual(lev["111111111"]["ett_tilbud"], 1)
        self.assertEqual(lev["222222222"]["sum_alene_nok"], 50 * M)
        self.assertEqual(lev["222222222"]["sum_delt_nok"], 100 * M)
        self.assertEqual(lev["222222222"]["uten_konkurranse"], 1)
        self.assertEqual(doc["sum_kjent_kontraktsverdi_nok"], (900 + 50 + 100) * M)
        self.assertEqual(doc["kontrakter"][0]["navn"], "Contract A")
        typer = {s["type"] for s in doc["signaler"]}
        self.assertEqual(typer, {"lav_konkurranse", "direkte_anskaffelse", "konsentrasjon"})
        self.assertEqual(K.oppsummer(doc)["antall_leverandorer"], 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)

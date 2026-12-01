"""Test av samling på tvers av innkjøpere (ingen nettverk).
Kjør: python3 -I innhenter/tests/test_leverandorer.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import leverandorer as L  # noqa: E402


def rad(pub, lev, belop=None, delt=None, tilbud=3, prosedyre="open"):
    return {"kunngjoring": pub, "leverandor": lev, "belop_nok": belop, "delt_verdi_nok": delt,
            "antall_tilbud": tilbud, "prosedyre": prosedyre, "type": "can-standard"}


DOCS = [
    {"id": "politiet", "navn": "Politiet", "budsjett": {"kapittel": 440},
     "leverandorer": [{"orgnr": "111111111", "navn": "A AS", "land": "NOR"}],
     "kontrakter": [rad("1-2024", "111111111", 100, tilbud=1), rad("2-2024", "111111111", delt=50)],
     "aktorer": {"111111111": {"navn": "A AS", "type": "AS", "konkurs": True}}},
    {"id": "tolletaten", "navn": "Tolletaten", "budsjett": {"kapittel": 1610},
     "leverandorer": [{"orgnr": "111111111", "navn": "A AS"}, {"orgnr": "222222222", "navn": "B AS"}],
     "kontrakter": [rad("1-2024", "111111111", 100, tilbud=1),  # felles anskaffelse med politiet
                    rad("3-2024", "222222222", 30, prosedyre="neg-wo-call")],
     "aktorer": {}},
]


class Tester(unittest.TestCase):
    def test_felles_anskaffelse_telles_en_gang(self):
        doc = L.samle(DOCS)
        a = doc["leverandorer"][0]
        self.assertEqual(a["orgnr"], "111111111")
        self.assertEqual(a["sum_alene_nok"], 100)
        self.assertEqual(a["sum_delt_nok"], 50)
        self.assertEqual(a["antall_kontrakter"], 2)
        self.assertEqual(a["ett_tilbud"], 1)
        self.assertEqual(a["antall_kjopere"], 2)
        self.assertEqual(a["status_brreg"], "konkurs")
        self.assertEqual(doc["sum_alene_nok"], 130)
        b = doc["leverandorer"][1]
        self.assertEqual(b["uten_konkurranse"], 1)
        self.assertNotIn("status_brreg", b)


if __name__ == "__main__":
    unittest.main()

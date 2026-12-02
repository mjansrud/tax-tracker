"""Test av tolkningen av aktivitetsregnskapet (ingen nettverk, ingen OCR).
Kjør: python3 -I innhenter/tests/test_ideelt_regnskap.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import ideelt_regnskap as R  # noqa: E402


def linje(etikett, note=None, a=None, b=None):
    """Ord med plassering slik tesseract gir dem: etikett til venstre, note, så to årskolonner."""
    ut, x = [], 433
    for o in etikett.split():
        ut.append({"x": x, "w": 10 * len(o), "t": o}); x += 10 * len(o) + 30
    if note:
        ut.append({"x": 1410, "w": 25, "t": note})
    for v, hoyre in ((a, 2404), (b, 3100)):
        if v:
            grupper = f"{v:,}".replace(",", " ").split()
            x = hoyre - 140 * len(grupper)
            for g in grupper:
                ut.append({"x": x, "w": 92, "t": g}); x += 140
    return ut


HODE = [{"x": 433, "w": 171, "t": "Beløp"}, {"x": 1406, "w": 136, "t": "Note"}, {"x": 2275, "w": 129, "t": "2025"}, {"x": 2971, "w": 129, "t": "2024"}]


class Tolk(unittest.TestCase):
    def test_roede_kors(self):
        side = [HODE, linje("Anskaffede midler"), linje("Offentlige tilskudd", "1", 2069446000, 1904299000),
                linje("Sum anskaffede midler", None, 3458207000, 3364096000), linje("Forbrukte midler"), linje("Kostnader knyttet til"),
                linje("anskaffelse av midler", "12,4", 149658000, 130660000), linje("Kostnader til aktiviteter"),
                linje("som oppfyller formålet", "13", 3156289000, 2968205000), linje("Administrasjonskostnader", "4,9", 64439000, 60434000),
                linje("Sum forbrukte midler", None, 3370386000, 3159299000), linje("Årsresultat", None, 87821000, 204797000)]
        r = R.tolk_side(side)
        f = r["felt"]
        self.assertEqual(r["aar"], 2025)
        self.assertEqual(f["offentligeTilskudd"], 2069446000)
        self.assertEqual(f["kostAnskaffelse"], 149658000)
        self.assertEqual(f["kostFormaalAktiviteter"], 3156289000)
        self.assertEqual(f["administrasjon"], 64439000)
        self.assertTrue(R.kontroll(f))
        self.assertEqual(f["annet"], 0)

    def test_kontroll_forkaster_for_store_deler(self):
        f = {"sumForbrukt": 100_000_000, "kostAnskaffelse": 10_000_000, "kostFormaal": 95_000_000, "administrasjon": 5_000_000}
        self.assertFalse(R.kontroll(f))

    def test_kontroll_godtar_en_linje_til(self):
        f = {"sumForbrukt": 100_000_000, "kostAnskaffelse": 4_000_000, "kostFormaal": 90_000_000, "administrasjon": 3_000_000}
        self.assertTrue(R.kontroll(f))
        self.assertEqual(f["annet"], 3_000_000)

    def test_kontroll_uten_linje_for_aa_skaffe_midler(self):
        f = {"sumForbrukt": 185_269_000, "kostFormaal": 180_659_000, "administrasjon": 4_582_000}
        self.assertTrue(R.kontroll(f))
        self.assertNotIn("kostAnskaffelse", f)

    def test_egen_oppstilling(self):
        rader = [("medlemsinnbetalinger", 2_889_000), ("innsamlede midler og bidrag", 164_632_000), ("sum inntekter", 272_869_000),
                 ("kostnader kostnader ved innsamling av midler", 49_593_000), ("bevilget til forskning", 53_768_000),
                 ("informasjon og opplysningsarbeid", 71_063_000), ("diverse kostnader til formålet", 22_594_000),
                 ("administrasjon", 5_548_000), ("sum kostnader", 202_566_000), ("driftsresultat", 70_303_000)]
        f, poster = R.egen_oppstilling(rader)
        self.assertEqual(f["kostAnskaffelse"], 49_593_000)
        self.assertEqual(f["administrasjon"], 5_548_000)
        self.assertEqual(f["formaal"], 147_425_000)
        self.assertEqual(f["sumAnskaffet"], 272_869_000)
        self.assertEqual(poster[0], ["Kostnader ved innsamling av midler", 49_593_000])

    def test_egen_oppstilling_som_ikke_gaar_opp(self):
        rader = [("sum inntekter", 100), ("bevilget", 50_000_000), ("administrasjon", 5_000_000), ("sum kostnader", 60_000_000)]
        self.assertIsNone(R.egen_oppstilling(rader))


if __name__ == "__main__":
    unittest.main()

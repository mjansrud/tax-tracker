"""Test av tolkningen av lønnsnoten i årsregnskap (ingen nettverk, ingen OCR).
Kjør: python3 -I innhenter/tests/test_lederlonn_regnskap.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import lederlonn_regnskap as L  # noqa: E402


class Tall(unittest.TestCase):
    def test_kolonner_med_ett_mellomrom(self):
        self.assertEqual(L.tall("2 100 000 274 083"), [2100000, 274083])

    def test_ocr_ett_siffer_og_seks(self):
        # OCR mister ofte mellomrommet i tusengruppen: «1 359939» er 1 359 939
        self.assertEqual(L.tall("Lønn 1 359939 416 668"), [1359939, 416668])
        self.assertEqual(L.tall("Lønn og feriepenger 2 170409"), [2170409])

    def test_ocr_bokstav_for_ett(self):
        self.assertEqual(L.tall("Lønn I 332 609"), [1332609])

    def test_aarstall_beholdes_separat(self):
        self.assertEqual(L.tall("2025 2031955"), [2025, 2031955])


def _side(linjer):
    return "\n".join(linjer)


class Tolk(unittest.TestCase):
    def test_tabell_med_daglig_leder(self):
        sider = [_side(["Note 4 Lønnskostnader", "Ytelser til ledende personer   Daglig leder   Styret",
                      "Lønn   1 845 000   120 000", "Pensjonskostnader   95 000"])]
        f = L.tolk(sider)
        self.assertIsNotNone(f)
        self.assertEqual(f["lonn"], 1845000)

    def test_innlinje(self):
        sider = [_side(["Daglig leder har i 2025 mottatt kr 3 555 865 i lønn og kr 120 000 i pensjon."])]
        self.assertEqual(L.tolk(sider)["lonn"], 3555865)

    def test_hele_lonnskostnaden_i_tusen_avvises(self):
        # «Lønn 381 533» i en note der tallene er i 1 000 kr, med lønnskostnad 499 mill: ikke daglig leders lønn
        sider = [_side(["Note 2 Lønnskostnader og ytelser, godtgjørelser til daglig leder, styret og revisor",
                       "Lønn 381 533 356 979"])]
        self.assertIsNone(L.tolk(sider, 498_748_000))

    def test_kolonnehode_med_styret_godtas_selv_om_tallet_ligner_lonnskostnaden_i_tusen(self):
        # Lovisenberg: «Lønn 2117 482 0» under «Administrerende direktør  Styret», lønnskostnad 2,26 mrd
        sider = [_side(["Administrerende direktør   Styret", "Lønn 2117 482 0"])]
        self.assertEqual(L.tolk(sider, 2_261_117_480)["lonn"], 2117482)

    def test_etterlonn_og_samlet_for_flere_avvises(self):
        self.assertIsNone(L.tolk([_side(["Teatersjef har rett til etterlønn.", "2023 ble det avsatt etterlønn til teatersjef kr. 631.680."])]))
        self.assertIsNone(L.tolk([_side(["Det ble kostnadsført bonus til", "adm.dir og øvrige ledende ansatte på til sammen kr 3 631 000"])]))

    def test_lonnskostnadslinje_avvises_utenfor_kolonnehode(self):
        sider = [_side(["Det er ikke gitt lån til daglig leder eller styrets leder.", "Lønnskostnader 3355313 2 930 768"])]
        self.assertIsNone(L.tolk(sider, 7_176_657))

    def test_under_450_000_avvises(self):
        sider = [_side(["Ytelser til ledende personer: Lønn Annen godtgjørelse Styrehonorar", "Daglig leder 406 333 2 616"])]
        self.assertIsNone(L.tolk(sider))


if __name__ == "__main__":
    unittest.main()

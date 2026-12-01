"""Tester med oppdiktede, forenklede XML/JSON-svar (ikke ekte data).
Kjør: python3 -I innhenter/tests/test_innhent.py"""
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import innhent as I  # noqa: E402

EFORMS = b"""<?xml version="1.0"?>
<ContractAwardNotice xmlns="urn:oasis:names:specification:ubl:schema:xsd:ContractAwardNotice-2"
 xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
 xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
 xmlns:efac="http://data.europa.eu/p27/eforms-ubl-extension-aggregate-components/1"
 xmlns:efbc="http://data.europa.eu/p27/eforms-ubl-extension-basic-components/1">
 <efac:Organizations>
  <efac:Organization><efac:Company>
   <cac:PartyIdentification><cbc:ID>ORG-0001</cbc:ID></cac:PartyIdentification>
   <cac:PartyName><cbc:Name>Testbyggherre</cbc:Name></cac:PartyName>
   <cac:PartyLegalEntity><cbc:CompanyID>111 111 111</cbc:CompanyID></cac:PartyLegalEntity>
   <cac:PostalAddress><cac:Country><cbc:IdentificationCode>NOR</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
  </efac:Company></efac:Organization>
  <efac:Organization><efac:Company>
   <cac:PartyIdentification><cbc:ID>ORG-0002</cbc:ID></cac:PartyIdentification>
   <cac:PartyName><cbc:Name>Entreprenor AS</cbc:Name></cac:PartyName>
   <cac:PartyLegalEntity><cbc:CompanyID>NO 222222222 MVA</cbc:CompanyID></cac:PartyLegalEntity>
   <cac:PostalAddress><cac:Country><cbc:IdentificationCode>NOR</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
  </efac:Company></efac:Organization>
 </efac:Organizations>
 <efac:NoticeResult>
  <cbc:TotalAmount currencyID="NOK">1000000</cbc:TotalAmount>
  <efac:LotResult>
   <efac:ReceivedSubmissionsStatistics><efbc:StatisticsCode>tenders</efbc:StatisticsCode><efbc:StatisticsNumeric>1</efbc:StatisticsNumeric></efac:ReceivedSubmissionsStatistics>
  </efac:LotResult>
  <efac:LotTender><cbc:ID>TEN-0001</cbc:ID>
   <cac:LegalMonetaryTotal><cbc:PayableAmount currencyID="NOK">1000000</cbc:PayableAmount></cac:LegalMonetaryTotal>
   <efac:TenderingParty><cbc:ID>TPA-0001</cbc:ID></efac:TenderingParty>
  </efac:LotTender>
  <efac:SettledContract><cbc:IssueDate>2024-01-15+01:00</cbc:IssueDate></efac:SettledContract>
  <efac:TenderingParty><cbc:ID>TPA-0001</cbc:ID><efac:Tenderer><cbc:ID>ORG-0002</cbc:ID></efac:Tenderer></efac:TenderingParty>
 </efac:NoticeResult>
 <cac:TenderingProcess><cbc:ProcedureCode listName="procurement-procedure-type">neg-wo-call</cbc:ProcedureCode></cac:TenderingProcess>
 <cac:ProcurementProject><cbc:Name>Testkontrakt</cbc:Name></cac:ProcurementProject>
</ContractAwardNotice>"""

R2 = b"""<?xml version="1.0"?>
<TED_EXPORT xmlns="http://publications.europa.eu/resource/schema/ted/R2.0.9/publication">
 <FORM_SECTION><F05_2014>
  <OBJECT_CONTRACT><TITLE><P>Tunnelarbeider test</P></TITLE><VAL_TOTAL CURRENCY="NOK">498000000.00</VAL_TOTAL></OBJECT_CONTRACT>
  <PROCEDURE><PT_OPEN/></PROCEDURE>
  <AWARD_CONTRACT><AWARDED_CONTRACT>
   <DATE_CONCLUSION_CONTRACT>2020-10-21</DATE_CONCLUSION_CONTRACT>
   <TENDERS><NB_TENDERS_RECEIVED>3</NB_TENDERS_RECEIVED></TENDERS>
   <CONTRACTORS><CONTRACTOR><ADDRESS_CONTRACTOR><OFFICIALNAME>Test Norge AS</OFFICIALNAME><NATIONALID>943 049 467</NATIONALID><COUNTRY VALUE="NO"/></ADDRESS_CONTRACTOR></CONTRACTOR></CONTRACTORS>
  </AWARDED_CONTRACT></AWARD_CONTRACT>
 </F05_2014></FORM_SECTION>
</TED_EXPORT>"""

F20 = b"""<TED_EXPORT><FORM_SECTION><F20_2014><OBJECT_CONTRACT><TITLE><P>Endring</P></TITLE></OBJECT_CONTRACT>
<INFO_MODIFICATIONS><VAL_TOTAL_BEFORE>100</VAL_TOTAL_BEFORE><VAL_TOTAL_AFTER>150</VAL_TOTAL_AFTER></INFO_MODIFICATIONS>
</F20_2014></FORM_SECTION></TED_EXPORT>"""

ROLLER = {"rollegrupper": [
    {"type": {"kode": "DTSO"}, "roller": [
        {"type": {"kode": "DTSO", "beskrivelse": "Deltaker med solidarisk ansvar"}, "enhet": {"organisasjonsnummer": "333333333", "navn": ["DELTAKER AS"]}},
        {"type": {"kode": "DTSO", "beskrivelse": "Deltaker med solidarisk ansvar"}, "enhet": {"organisasjonsnummer": "444444444", "navn": ["GAMMEL AS"]}, "fratraadt": True}]},
    {"type": {"kode": "STYR"}, "roller": [
        {"type": {"kode": "LEDE", "beskrivelse": "Styrets leder"}, "person": {"navn": {"fornavn": "Kari", "etternavn": "Testesen"}, "fodselsdato": "1970-01-01"}}]}]}


class Tester(unittest.TestCase):
    def test_eforms(self):
        d = I.parse_ted_xml(EFORMS)
        self.assertEqual(d["skjema"], "eforms")
        self.assertEqual(d["vinnere"], [{"navn": "Entreprenor AS", "orgnr": "222222222", "land": "NOR", "belop": 1000000.0}])
        self.assertEqual(d["antall_tilbud"], 1)
        self.assertEqual(d["verdi"], 1000000.0)
        self.assertEqual(d["prosedyre"], "neg-wo-call")
        self.assertEqual(d["tittel"], "Testkontrakt")
        self.assertTrue(d["kontraktsdato"].startswith("2024-01-15"))

    def test_r2(self):
        d = I.parse_ted_xml(R2)
        self.assertEqual(d["skjema"], "ted-r2")
        self.assertEqual(d["vinnere"][0]["orgnr"], "943049467")
        self.assertEqual(d["antall_tilbud"], 3)
        self.assertEqual(d["verdi"], 498000000.0)
        self.assertEqual(d["prosedyre"], "PT_OPEN")
        self.assertEqual(d["tittel"], "Tunnelarbeider test")
        self.assertFalse(d["endring"])

    def test_f20(self):
        d = I.parse_ted_xml(F20)
        self.assertTrue(d["endring"])
        self.assertEqual((d["endring_for"], d["endring_etter"]), (100.0, 150.0))

    def test_rens_tittel(self):
        self.assertEqual(I.rens_tittel("Contract Contract 3301 Fire  Extinguishing - New Aker"), "Contract 3301 Fire Extinguishing - New Aker")
        self.assertEqual(I.rens_tittel("Bybanen til Åsane"), "Bybanen til Åsane")

    def test_signaler(self):
        k = [{"id": "a", "navn": "A", "kilde": "ted-1", "opprinnelse": "ted", "antall_tilbud": 1, "prosedyre": "neg-wo-call",
              "belop_nok": 900, "leverandor": {"orgnr": "1"}},
             {"id": "b", "navn": "B", "kilde": "ted-2", "opprinnelse": "ted", "endring": True, "endring_for": 100, "endring_etter": 150,
              "belop_nok": 50, "leverandor": {"orgnr": "2"}},
             {"id": "c", "navn": "C", "kilde": "x", "belop_nok": 50, "leverandor": {"navn": "Manuell"}}]
        typer = sorted(s["type"] for s in I.lag_signaler(k))
        self.assertEqual(typer, ["direkte_anskaffelse", "konsentrasjon", "kontraktsendring", "lav_konkurranse"])

    def test_delprosjekt_er_ikke_siste_ramme(self):
        doc = {"prosjekt": {"id": "x", "navn": "X", "rammer": [
            {"type": "kostnadsramme", "belop_mrd": 10},
            {"type": "kostnadsramme delstrekning", "belop_mrd": 3, "delprosjekt": True}]}}
        self.assertEqual(I.oppsummer(doc)["siste_ramme"]["belop_mrd"], 10)
        doc["prosjekt"]["rammer"].pop(0)
        self.assertIsNone(I.oppsummer(doc)["siste_ramme"])

    def test_timepris_er_ikke_kontraktsverdi(self):
        n = {"publication-number": "9-2024", "notice-type": "can-standard", "winner-identifier": ["111111111"],
             "winner-name": {"nor": ["A AS"]}, "winner-country": ["NOR"], "total-value": 4940, "total-value-cur": ["NOK"]}
        d = I.fra_sokefelt(n)
        self.assertIsNone(d["verdi"])
        self.assertEqual(d["verdi_ikke_total"], 4940)
        n["total-value"] = 2_000_000
        self.assertEqual(I.fra_sokefelt(n)["verdi"], 2_000_000)

    def test_roller_uten_fodselsdato(self):
        orig = I.hent_json
        I.hent_json = lambda url, **kw: (200, ROLLER)
        try:
            r = I.brreg_roller("999999999")
        finally:
            I.hent_json = orig
        self.assertEqual(len(r), 2)  # fratrådt deltaker utelates
        self.assertEqual(r[0]["innehaver"], {"orgnr": "333333333", "navn": "DELTAKER AS"})
        self.assertEqual(r[1]["innehaver"], {"person": "Kari Testesen"})
        self.assertNotIn("1970", json.dumps(r))

    def test_hel_kjoring_fletter_manuelle(self):
        tmp = tempfile.mkdtemp()
        try:
            json.dump({"prosjekter": [{"id": "t", "navn": "Test", "byggherre": [{"navn": "X", "orgnr": "111111111"}], "ted_sok": ["Test"]}]},
                      open(os.path.join(tmp, "register.json"), "w"))
            json.dump({"prosjekt": {"id": "t", "navn": "Test", "rammer": [{"belop_mrd": 1.0}], "signaler": [{"type": "manuell"}],
                                    "kontrakter": [{"id": "m1", "navn": "Manuell", "ted": "100-2020", "kilde": "presse"}]},
                       "aktorer": {}, "roller": [], "kilder": {}}, open(os.path.join(tmp, "t.json"), "w"))

            def falsk_http(url, data=None, **kw):
                if "notices/search" in url:
                    return 200, json.dumps({"notices": [{"publication-number": "100-2020", "notice-type": "can-standard"},
                                                        {"publication-number": "200-2024", "notice-type": "can-standard"}]}).encode()
                if "100-2020" in url:
                    return 200, R2
                if "200-2024" in url:
                    return 200, EFORMS
                if "/roller" in url:
                    return 200, json.dumps(ROLLER).encode()
                if "/enheter/" in url:
                    return 200, json.dumps({"navn": "ENHET " + url[-9:], "organisasjonsform": {"kode": "AS"}}).encode()
                return 404, b""
            orig = I.http
            I.http = falsk_http
            try:
                doc = I.kjør_prosjekt(json.load(open(os.path.join(tmp, "register.json")))["prosjekter"][0], tmp)
            finally:
                I.http = orig
            P = doc["prosjekt"]
            ids = [k["id"] for k in P["kontrakter"]]
            self.assertEqual(ids, ["m1", "ted-200-2024"])  # 100-2020 koblet til manuell, ikke duplisert
            self.assertEqual(P["kontrakter"][0]["ted_data"]["antall_tilbud"], 3)
            self.assertIn("manuell", [s["type"] for s in P["signaler"]])
            self.assertIn("lav_konkurranse", [s["type"] for s in P["signaler"]])
            self.assertIn("222222222", doc["aktorer"])
            self.assertEqual(I.oppsummer(doc)["antall_kontrakter"], 2)
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main(verbosity=2)

#!/usr/bin/env python3
"""Prove di scripts/novedades.py: scarto degli id fuori catalogo, ordine, feed Atom valido, errori senza fallire.

Dati sintetici in una cartella temporanea: nessun dato vero, nessuna rete.

Uso:
    python3 tests/test_novedades.py
"""

import json
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "novedades.py"
ATOM = "{http://www.w3.org/2005/Atom}"
HOY = "2026-11-27"


def scrivi(path, doc):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")


class Novedades(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="tamiz-nov-"))
        self.cat = self.tmp / "catalogo.json"
        self.cambi = self.tmp / "cambios.d"
        self.sitio = self.tmp / "sitio.json"
        self.salida_json = self.tmp / "out" / "cambios.json"
        self.salida_xml = self.tmp / "out" / "novedades.xml"
        scrivi(self.cat, {"fichas": [
            {"id": "es-uno", "nombre": "Uno & <dos>", "area": "empleo"},
            {"id": "es-tres", "nombre": "Tres", "area": "familia"},
        ]})
        scrivi(self.sitio, {"nombre": "Tamiz", "url": "https://example.test/tamiz"})

    def corri(self, *extra):
        return subprocess.run([sys.executable, str(SCRIPT), "--catalogo", str(self.cat),
                               "--cambios", str(self.cambi), "--salida-json", str(self.salida_json),
                               "--salida-xml", str(self.salida_xml), "--sitio", str(self.sitio),
                               "--hoy", HOY, *extra], capture_output=True, text=True)

    def test_scarta_id_fuori_catalogo_e_ordina_dal_piu_recente(self):
        scrivi(self.cambi / "a.json", [
            {"fecha": "2026-11-01", "id": "es-uno", "tipo": "nueva", "texto": "Vecchia."},
            {"fecha": "2026-11-20", "id": "es-tres", "tipo": "cerrada", "texto": "Chiusa."},
            {"fecha": "2026-11-21", "id": "non-c-e", "tipo": "nueva", "texto": "Fuori."},
            {"fecha": "2026-11-22", "id": "es-uno", "tipo": "tipo-strano", "texto": "Tipo."},
            {"fecha": "2026-11-23", "id": "es-uno", "tipo": "abierta", "texto": "   "},
        ])
        r = self.corri()
        self.assertEqual(r.returncode, 0, r.stderr)
        doc = json.loads(self.salida_json.read_text(encoding="utf-8"))
        self.assertEqual(doc["generado_el"], HOY)
        self.assertEqual([c["fecha"] for c in doc["cambios"]], ["2026-11-20", "2026-11-01"])
        self.assertEqual(doc["cambios"][0]["nombre"], "Tres")
        self.assertEqual(doc["cambios"][0]["area"], "familia")
        self.assertIn("non è nel catalogo", r.stderr)

    def test_feed_atom_valido_con_link_e_finestra_di_90_giorni(self):
        scrivi(self.cambi / "a.json", [
            {"fecha": "2026-11-20", "id": "es-uno", "tipo": "nueva", "texto": "Recente & <utile>."},
            {"fecha": "2026-06-01", "id": "es-tres", "tipo": "cerrada", "texto": "Vecchia."},
        ])
        r = self.corri()
        self.assertEqual(r.returncode, 0, r.stderr)
        root = ET.parse(self.salida_xml).getroot()
        self.assertEqual(root.tag, ATOM + "feed")
        entries = root.findall(ATOM + "entry")
        self.assertEqual(len(entries), 1)
        e = entries[0]
        self.assertEqual(e.find(ATOM + "link").get("href"),
                         "https://example.test/tamiz/index.html#ficha-es-uno")
        self.assertEqual(e.find(ATOM + "summary").text, "Recente & <utile>.")
        self.assertTrue(e.find(ATOM + "id").text.startswith("urn:tamiz:cambio:"))
        self.assertIsNotNone(root.find(ATOM + "updated"))
        self.assertIsNotNone(root.find(ATOM + "title"))

    def test_senza_catalogo_scrive_file_validi_ed_esce_con_zero(self):
        self.cat.unlink()
        scrivi(self.cambi / "a.json", [{"fecha": "2026-11-20", "id": "es-uno", "tipo": "nueva", "texto": "x"}])
        r = self.corri()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(self.salida_json.read_text(encoding="utf-8"))["cambios"], [])
        self.assertEqual(len(ET.parse(self.salida_xml).getroot().findall(ATOM + "entry")), 0)

    def test_file_rotto_si_salta_senza_fallire(self):
        (self.cambi).mkdir(parents=True, exist_ok=True)
        (self.cambi / "rotto.json").write_text("{non è json", encoding="utf-8")
        scrivi(self.cambi / "buono.json", [{"fecha": "2026-11-20", "id": "es-tres", "tipo": "abierta", "texto": "ok"}])
        r = self.corri()
        self.assertEqual(r.returncode, 0, r.stderr)
        doc = json.loads(self.salida_json.read_text(encoding="utf-8"))
        self.assertEqual([c["id"] for c in doc["cambios"]], ["es-tres"])
        self.assertIn("rotto.json", r.stderr)

    def test_cartella_mancante_da_lista_vuota(self):
        r = self.corri()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(self.salida_json.read_text(encoding="utf-8"))["cambios"], [])


if __name__ == "__main__":
    unittest.main()

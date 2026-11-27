#!/usr/bin/env python3
"""Prove di scripts/guias.py: id di scheda inesistente tolto con avviso, file valido anche con dati rotti.

Uso:
    python3 tests/test_guias.py              # prova lo script del repository
    TAMIZ_GUIAS_SCRIPT=altro/guias.py python3 tests/test_guias.py

Lavora in una cartella temporanea: catalogo, fonte e uscita sono finti, il repository non viene toccato.
Solo libreria standard.
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SCRIPT = Path(os.environ.get("TAMIZ_GUIAS_SCRIPT", RAIZ / "scripts" / "guias.py"))


def scrivi(path, dati):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(dati, str):
        path.write_text(dati, encoding="utf-8")
    else:
        path.write_text(json.dumps(dati, ensure_ascii=False), encoding="utf-8")


CATALOGO = {
    "fichas": [
        {"id": "es-alfa", "nombre": "Ficha Alfa"},
        {"id": "es-beta", "nombre": "Ficha Beta"},
    ]
}


def guida(**extra):
    base = {
        "id": "guia-prueba",
        "titulo": "Guía de prueba",
        "para_quien": "Para la prueba.",
        "pasos": [
            {
                "titulo": "Primer paso",
                "texto": "Un solo paso.",
                "fichas": ["es-alfa", "es-inventada"],
                "enlaces": [{"texto": "Oficial", "url": "https://ejemplo.gob.es/tramite"},
                            {"texto": "Sin https", "url": "http://ejemplo.gob.es/viejo"}],
                "documentos": ["DNI"],
            }
        ],
        "fuentes": ["https://ejemplo.gob.es/", "http://ejemplo.gob.es/otra"],
        "revisado_el": "2026-11-27",
    }
    base.update(extra)
    return base


class PruebeGuias(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)
        self.catalogo = self.dir / "catalogo.json"
        self.fuente = self.dir / "guias.json"
        self.salida = self.dir / "web" / "data" / "guias.json"
        scrivi(self.catalogo, CATALOGO)

    def tearDown(self):
        self._tmp.cleanup()

    def esegui(self):
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--fuente", str(self.fuente),
             "--catalogo", str(self.catalogo), "--salida", str(self.salida)],
            capture_output=True, text=True, encoding="utf-8",
        )

    def letto(self):
        return json.loads(self.salida.read_text(encoding="utf-8"))

    def test_id_inesistente_tolto_con_avviso(self):
        scrivi(self.fuente, [guida()])
        r = self.esegui()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("es-inventada", r.stderr)
        passo = self.letto()["guias"][0]["pasos"][0]
        self.assertEqual(passo["fichas"], [{"id": "es-alfa", "nombre": "Ficha Alfa"}])

    def test_nome_della_scheda_accanto_a_ogni_id(self):
        scrivi(self.fuente, [guida(pasos=[{"titulo": "P", "fichas": ["es-alfa", "es-beta"]}])])
        self.esegui()
        fichas = self.letto()["guias"][0]["pasos"][0]["fichas"]
        self.assertEqual(fichas, [{"id": "es-alfa", "nombre": "Ficha Alfa"},
                                  {"id": "es-beta", "nombre": "Ficha Beta"}])

    def test_link_solo_https(self):
        scrivi(self.fuente, [guida()])
        r = self.esegui()
        enlaces = self.letto()["guias"][0]["pasos"][0]["enlaces"]
        self.assertEqual([e["url"] for e in enlaces], ["https://ejemplo.gob.es/tramite"])
        self.assertIn("AVVISO", r.stderr)
        self.assertEqual(self.letto()["guias"][0]["fuentes"], ["https://ejemplo.gob.es/"])

    def test_scrive_la_forma_attesa(self):
        scrivi(self.fuente, [guida()])
        self.esegui()
        doc = self.letto()
        self.assertIn("generado_el", doc)
        self.assertEqual(len(doc["guias"]), 1)
        g = doc["guias"][0]
        self.assertEqual(g["id"], "guia-prueba")
        self.assertEqual(g["pasos"][0]["documentos"], ["DNI"])

    def test_fonte_rotta_esce_con_zero_e_file_valido(self):
        scrivi(self.fuente, "{non è json")
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        self.assertIn("ERRORE", r.stderr)
        doc = self.letto()
        self.assertEqual(doc["guias"], [])
        self.assertIn("generado_el", doc)

    def test_fonte_mancante_esce_con_zero(self):
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        self.assertEqual(self.letto()["guias"], [])

    def test_catalogo_mancante_esce_con_zero_e_file_valido(self):
        scrivi(self.fuente, [guida()])
        self.catalogo.unlink()
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        doc = self.letto()
        self.assertEqual(len(doc["guias"]), 1)
        self.assertEqual(doc["guias"][0]["pasos"][0]["fichas"], [])

    def test_fonte_rotta_non_sovrascrive_il_file_valido(self):
        scrivi(self.fuente, [guida()])
        self.esegui()
        buono = self.salida.read_text(encoding="utf-8")
        scrivi(self.fuente, "rotto")
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        self.assertEqual(self.salida.read_text(encoding="utf-8"), buono)

    def test_guida_senza_id_saltata_le_altre_restano(self):
        scrivi(self.fuente, [{"titulo": "senza id", "pasos": []}, guida(id="guia-due")])
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        self.assertIn("saltata", r.stderr)
        self.assertEqual([g["id"] for g in self.letto()["guias"]], ["guia-due"])

    def test_guida_con_pasos_rotti_saltata(self):
        scrivi(self.fuente, [guida(pasos="non è una lista"), guida(id="guia-due")])
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        self.assertIn("saltata", r.stderr)
        self.assertEqual([g["id"] for g in self.letto()["guias"]], ["guia-due"])

    def test_campi_di_tipo_sbagliato_non_fanno_fallire(self):
        scrivi(self.fuente, [guida(fuentes=None, revisado_el=12, para_quien=None)])
        r = self.esegui()
        self.assertEqual(r.returncode, 0)
        g = self.letto()["guias"][0]
        self.assertEqual(g["fuentes"], [])
        self.assertIsNone(g["revisado_el"])
        self.assertEqual(g["para_quien"], "")


if __name__ == "__main__":
    unittest.main()

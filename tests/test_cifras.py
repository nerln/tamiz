#!/usr/bin/env python3
"""Prove di scripts/cifras.py: scrive web/data/cifras.json dalle cifre dell'anno.

Uso:
    python3 tests/test_cifras.py

Ogni prova lancia lo script come processo a sé, con file temporanei: il repository non viene toccato.
Solo libreria standard.
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "cifras.py"
ENTRADA_REAL = RAIZ / "catalogo" / "cifras.json"

BUENA = {
    "id": "prueba_mes_2026", "nombre": "Prueba mensual", "valor": 600, "unidad": "euros al mes",
    "periodo": "2026", "anio": 2026, "explicacion": "Cifra sintética de prueba.",
    "fuente": "https://www.boe.es/buscar/act.php?id=BOE-A-2022-22128", "norma": "Norma sintética.",
}


def copia(**cambios):
    c = dict(BUENA)
    for k, v in cambios.items():
        if v is None:
            c.pop(k, None)
        else:
            c[k] = v
    return c


class CifrasScript(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def lanza(self, entrada, hoy="2026-11-27", salida=None):
        salida = Path(salida) if salida else self.dir / "salida" / "cifras.json"
        args = [sys.executable, str(SCRIPT), "--salida", str(salida), "--hoy", hoy]
        if entrada is not None:
            args += ["--entrada", str(entrada)]
        res = subprocess.run(args, capture_output=True, text=True, timeout=60)
        return res, salida

    def escribe(self, nombre, contenido):
        ruta = self.dir / nombre
        ruta.write_text(contenido if isinstance(contenido, str) else json.dumps(contenido, ensure_ascii=False),
                        encoding="utf-8")
        return ruta

    def leer_salida(self, salida):
        doc = json.loads(Path(salida).read_text(encoding="utf-8"))
        self.assertEqual(set(doc.keys()), {"generado_el", "cifras"})
        return doc

    def test_catalogo_reale_passa_senza_avvisi(self):
        res, salida = self.lanza(ENTRADA_REAL)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertEqual(res.stderr, "", "il catalogo vero non deve dare avvisi")
        doc = self.leer_salida(salida)
        self.assertEqual(doc["generado_el"], "2026-11-27")
        reali = json.loads(ENTRADA_REAL.read_text(encoding="utf-8"))
        self.assertEqual(len(doc["cifras"]), len(reali))
        for c in doc["cifras"]:
            for k in ("id", "nombre", "valor", "unidad", "periodo", "anio", "explicacion", "fuente", "norma"):
                self.assertIn(k, c)
            self.assertTrue(c["fuente"].startswith("https://"))

    def test_cifre_non_valide_escluse_con_motivo(self):
        entrada = self.escribe("cifras.json", [
            BUENA,
            copia(id="prueba_http", fuente="http://www.boe.es/x"),
            copia(id="prueba_testo", valor="600"),
            copia(id="prueba_anno", anio=1999),
            copia(id="prueba_negativo", valor=-5),
            copia(id="prueba_mancante", norma=None),
            copia(id="PRUEBA_MAIUSCOLA"),
            copia(id="prueba_vuota", nombre="   "),
            BUENA,
            "non è un oggetto",
        ])
        res, salida = self.lanza(entrada)
        self.assertEqual(res.returncode, 0)
        doc = self.leer_salida(salida)
        self.assertEqual([c["id"] for c in doc["cifras"]], ["prueba_mes_2026"])
        self.assertIn("prueba_http", res.stderr)
        self.assertIn("https", res.stderr)
        self.assertIn("prueba_testo", res.stderr)
        self.assertIn("prueba_anno", res.stderr)
        self.assertIn("prueba_negativo", res.stderr)
        self.assertIn("mancano i campi norma", res.stderr)
        self.assertIn("PRUEBA_MAIUSCOLA", res.stderr)
        self.assertIn("prueba_vuota", res.stderr)
        self.assertIn("ripetuto", res.stderr)
        self.assertIn("non è un oggetto JSON", res.stderr)

    def test_entrata_mancante_scrive_file_valido_vuoto(self):
        res, salida = self.lanza(self.dir / "non_esiste.json")
        self.assertEqual(res.returncode, 0)
        self.assertIn("manca", res.stderr)
        self.assertEqual(self.leer_salida(salida)["cifras"], [])

    def test_json_rotto_scrive_file_valido_vuoto(self):
        entrada = self.escribe("rotto.json", "{ non è json")
        res, salida = self.lanza(entrada)
        self.assertEqual(res.returncode, 0)
        self.assertIn("JSON", res.stderr)
        self.assertEqual(self.leer_salida(salida)["cifras"], [])

    def test_entrata_che_non_e_una_lista_scrive_file_vuoto(self):
        entrada = self.escribe("oggetto.json", {"id": "x"})
        res, salida = self.lanza(entrada)
        self.assertEqual(res.returncode, 0)
        self.assertEqual(self.leer_salida(salida)["cifras"], [])

    def test_data_di_generated_el_e_quella_passata(self):
        entrada = self.escribe("una.json", [BUENA])
        res, salida = self.lanza(entrada, hoy="2026-12-01")
        self.assertEqual(res.returncode, 0)
        self.assertEqual(self.leer_salida(salida)["generado_el"], "2026-12-01")

    def test_data_non_valida_usa_oggi_con_avviso(self):
        entrada = self.escribe("una.json", [BUENA])
        res, salida = self.lanza(entrada, hoy="31/12/2026")
        self.assertEqual(res.returncode, 0)
        self.assertIn("non è una data", res.stderr)
        self.assertRegex(self.leer_salida(salida)["generado_el"], r"^\d{4}-\d{2}-\d{2}$")

    def test_salida_non_scrivibile_esce_con_zero(self):
        blocco = self.dir / "file_non_cartella"
        blocco.write_text("x", encoding="utf-8")
        entrada = self.escribe("una.json", [BUENA])
        res, _ = self.lanza(entrada, salida=blocco / "cifras.json")
        self.assertEqual(res.returncode, 0)
        self.assertIn("non riesco a scrivere", res.stderr)

    def test_il_file_scritto_ha_l_ordine_del_catalogo(self):
        seconda = copia(id="prueba_dos", valor=7)
        entrada = self.escribe("ordine.json", [BUENA, seconda])
        res, salida = self.lanza(entrada)
        self.assertEqual(res.returncode, 0)
        self.assertEqual([c["id"] for c in self.leer_salida(salida)["cifras"]], ["prueba_mes_2026", "prueba_dos"])


if __name__ == "__main__":
    unittest.main(verbosity=2)

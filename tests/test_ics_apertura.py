#!/usr/bin/env python3
"""Prove dell'evento di apertura in scripts/ics.py: «Se abre: <nome>» solo per un plazo verificato con inicio futuro.

Dati sintetici, nessuna scrittura nel repository: costruisci() lavora in memoria.

Uso:
    python3 tests/test_ics_apertura.py
"""

import importlib.util
import unittest
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("ics", RAIZ / "scripts" / "ics.py")
ics = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ics)

HOY = date(2026, 11, 27)
SITIO = {"nombre": "Tamiz", "url": "https://example.test/tamiz/"}


def ficha(id, plazo):
    return ("x.json", {"id": id, "nombre": f"Ayuda {id} — resto", "solicita": "persona",
                       "leido_por_agente": "2026-11-19", "url_oficial": "https://example.test/o",
                       "plazo": plazo})


class Apertura(unittest.TestCase):
    def eventi(self, fichas):
        testo, n, _, _ = ics.costruisci(fichas, SITIO, HOY)
        return testo, n

    def test_apertura_futura_verificata_entra_come_evento_proprio(self):
        f = ficha("es-a", {"tipo": "fechas", "inicio": "2026-12-01", "fin": "2026-12-21",
                           "verificado": True, "fuente": "https://example.test/bases"})
        testo, n = self.eventi([f])
        self.assertEqual(n, 2)
        self.assertIn("SUMMARY:Se abre: Ayuda es-a", testo)
        self.assertIn("DTSTART;VALUE=DATE:20261201", testo)
        self.assertIn("UID:es-a.apertura.example.test", testo)
        # la chiusura resta come prima
        self.assertIn("DTSTART;VALUE=DATE:20261221", testo)
        self.assertIn("UID:es-a.example.test", testo)

    def test_apertura_non_verificata_non_entra(self):
        f = ficha("es-b", {"tipo": "fechas", "inicio": "2026-12-01", "fin": "2026-12-21",
                           "verificado": False})
        testo, n = self.eventi([f])
        self.assertEqual(n, 0)
        self.assertNotIn("Se abre", testo)

    def test_apertura_gia_iniziata_non_genera_evento_di_apertura(self):
        f = ficha("es-c", {"tipo": "fechas", "inicio": "2026-11-10", "fin": "2026-12-21",
                           "verificado": True, "fuente": "https://example.test/bases"})
        testo, n = self.eventi([f])
        self.assertEqual(n, 1)
        self.assertNotIn("Se abre", testo)

    def test_senza_plazo_verificato_nessun_evento(self):
        f = ficha("es-d", {"tipo": "abierto_todo_el_ano", "verificado": True, "fuente": "https://example.test/x"})
        testo, n = self.eventi([f])
        self.assertEqual(n, 0)
        self.assertIn("BEGIN:VCALENDAR", testo)


if __name__ == "__main__":
    unittest.main()

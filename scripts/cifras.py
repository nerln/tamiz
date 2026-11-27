#!/usr/bin/env python3
"""Scrive web/data/cifras.json dalle cifre dell'anno di catalogo/cifras.json.

Uso:
    python3 scripts/cifras.py                       # catalogo/cifras.json -> web/data/cifras.json
    python3 scripts/cifras.py --entrada A --salida B --hoy AAAA-MM-DD

Ogni cifra deve avere i campi: id, nombre, valor (numero), unidad, periodo, anio (intero),
explicacion, fuente (URL https) e norma. Una cifra che non rispetta queste regole viene
esclusa, e lo script lo scrive su stderr con il motivo. Gli id devono essere unici.

Il file scritto ha la forma {"generado_el": AAAA-MM-DD, "cifras": [...]}.

Non fa mai fallire la build: se l'entrata manca o non è leggibile, scrive un file valido con
l'elenco vuoto e esce con 0. Solo libreria standard.
"""

import argparse
import datetime
import json
import math
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

RAIZ = Path(__file__).resolve().parent.parent
ENTRADA = RAIZ / "catalogo" / "cifras.json"
SALIDA = RAIZ / "web" / "data" / "cifras.json"

CAMPOS = ["id", "nombre", "valor", "unidad", "periodo", "anio", "explicacion", "fuente", "norma"]
TEXTOS = ["nombre", "unidad", "periodo", "explicacion", "norma"]
ANIO_MIN, ANIO_MAX = 2020, 2040
RE_ID = re.compile(r"^[a-z0-9_]+$")


def avisa(msg):
    print(f"AVVISO  cifras: {msg}", file=sys.stderr)


def es_numero(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def revisa(cifra):
    """Restituisce il motivo per cui la cifra non va bene, oppure None."""
    if not isinstance(cifra, dict):
        return "non è un oggetto JSON"
    faltan = [c for c in CAMPOS if c not in cifra]
    if faltan:
        return f"mancano i campi {', '.join(faltan)}"
    if not isinstance(cifra["id"], str) or not RE_ID.match(cifra["id"]):
        return f"id {cifra['id']!r} non valido (serve testo minuscolo, cifre e _)"
    for c in TEXTOS:
        if not isinstance(cifra[c], str) or not cifra[c].strip():
            return f"il campo {c} è vuoto o non è testo"
    if not es_numero(cifra["valor"]) or cifra["valor"] < 0:
        return f"valor {cifra['valor']!r} non è un numero finito non negativo"
    anio = cifra["anio"]
    if not isinstance(anio, int) or isinstance(anio, bool) or not (ANIO_MIN <= anio <= ANIO_MAX):
        return f"anio {anio!r} non è un anno tra {ANIO_MIN} e {ANIO_MAX}"
    url = urlparse(cifra["fuente"]) if isinstance(cifra["fuente"], str) else None
    if url is None or url.scheme != "https" or not url.netloc:
        return f"fuente {cifra['fuente']!r} non è un URL https"
    return None


def leer(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8")), None
    except FileNotFoundError:
        return None, f"manca {path}"
    except (OSError, json.JSONDecodeError) as e:
        return None, f"{path} non si legge come JSON: {e}"


def costruisci(entrada):
    """Restituisce la lista delle cifre valide, nell'ordine del file."""
    doc, errore = leer(entrada)
    if errore:
        avisa(errore + ": nessuna cifra nell'anno")
        return []
    if not isinstance(doc, list):
        avisa(f"{entrada} deve contenere una lista di cifre: nessuna cifra nell'anno")
        return []
    valide, visti = [], set()
    for i, cifra in enumerate(doc):
        motivo = revisa(cifra)
        nombre = cifra.get("id", f"#{i}") if isinstance(cifra, dict) else f"#{i}"
        if motivo is None and cifra["id"] in visti:
            motivo = f"id {cifra['id']!r} ripetuto"
        if motivo:
            avisa(f"cifra {nombre} esclusa: {motivo}")
            continue
        visti.add(cifra["id"])
        valide.append({c: cifra[c] for c in CAMPOS})
    return valide


def scrivi(salida, cifras, hoy):
    salida = Path(salida)
    salida.parent.mkdir(parents=True, exist_ok=True)
    doc = {"generado_el": hoy, "cifras": cifras}
    tmp = salida.with_name(salida.name + ".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, salida)


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--entrada", default=str(ENTRADA), help="catalogo/cifras.json")
    ap.add_argument("--salida", default=str(SALIDA), help="web/data/cifras.json")
    ap.add_argument("--hoy", default=datetime.date.today().isoformat(), help="data di generado_el")
    a = ap.parse_args(argv)
    try:
        datetime.date.fromisoformat(a.hoy)
    except ValueError:
        avisa(f"--hoy {a.hoy!r} non è una data AAAA-MM-DD: uso la data di oggi")
        a.hoy = datetime.date.today().isoformat()
    cifras = []
    try:
        cifras = costruisci(a.entrada)
    except Exception as e:  # la build non deve fallire per queste cifre
        avisa(f"errore inatteso nella lettura delle cifre: {e}")
        cifras = []
    try:
        scrivi(a.salida, cifras, a.hoy)
        print(f"OK      cifras: {len(cifras)} cifre in {a.salida}")
    except OSError as e:
        avisa(f"non riesco a scrivere {a.salida}: {e}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

#!/usr/bin/env python3
"""Genera web/data/cambios.json e web/novedades.xml dai cambi delle schede (catalogo/cambios.d/).

Uso:
    python3 scripts/novedades.py                      # da catalogo/cambios.d/, con web/data/catalogo.json
    opzioni: --cambios CARTELLA, --catalogo FILE, --salida-json FILE, --salida-xml FILE,
             --sitio FILE, --hoy AAAA-MM-DD (default oggi)

Ogni file di catalogo/cambios.d/*.json è una lista di voci:
    {"fecha": "AAAA-MM-DD", "id": "<id scheda>", "tipo": "nueva|actualizada|cerrada|abierta", "texto": "..."}
Una voce con un id che non è nel catalogo, una data non valida, un tipo sconosciuto o un testo vuoto
esce (si dice su stderr). Il nome e l'area della scheda si prendono dal catalogo.

Scrive:
    web/data/cambios.json   {"generado_el", "cambios": [...]}, dal più recente. Tutti i cambi validi.
    web/novedades.xml       feed Atom dei cambi degli ultimi 90 giorni, una entry per cambio, con link
                            <url del sito>index.html#ficha-<id>. L'url del sito è in sitio.json (campo url).

Non fa mai fallire la build: un errore va su stderr e lo script esce con 0 lasciando due file validi
(anche vuoti). Solo libreria standard.
"""

import argparse
import datetime
import hashlib
import json
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CAMBIOS_DEF = RAIZ / "catalogo" / "cambios.d"
CATALOGO_DEF = RAIZ / "web" / "data" / "catalogo.json"
SALIDA_JSON_DEF = RAIZ / "web" / "data" / "cambios.json"
SALIDA_XML_DEF = RAIZ / "web" / "novedades.xml"
SITIO_DEF = RAIZ / "sitio.json"

TIPOS = {"nueva", "actualizada", "cerrada", "abierta"}
ETIQUETA = {"nueva": "Ficha nueva", "actualizada": "Ficha actualizada",
            "cerrada": "Plazo cerrado", "abierta": "Plazo abierto"}
VENTANA_FEED = 90
ATOM = "http://www.w3.org/2005/Atom"
URL_POR_DEFECTO = "https://nerln.github.io/tamiz/"


def aviso(msg):
    print(f"AVVISO  {msg}", file=sys.stderr)


def fecha_valida(texto):
    if not isinstance(texto, str):
        return False
    try:
        datetime.date.fromisoformat(texto)
        return True
    except ValueError:
        return False


def carica_catalogo(path):
    """Restituisce {id: scheda} oppure None se il catalogo non si legge."""
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        aviso(f"{path}: catalogo non letto ({e}); nessun cambio verificabile, liste vuote")
        return None
    fichas = doc.get("fichas") if isinstance(doc, dict) else None
    if not isinstance(fichas, list):
        aviso(f"{path}: manca la lista fichas; liste vuote")
        return None
    return {f["id"]: f for f in fichas if isinstance(f, dict) and isinstance(f.get("id"), str)}


def leggi_cambi(cartella, catalogo):
    """Tutte le voci valide dei file in cartella, con nome e area dal catalogo."""
    voci, scartate = [], 0
    if not cartella.is_dir():
        aviso(f"manca la cartella {cartella}: nessun cambio")
        return voci, scartate
    for path in sorted(cartella.glob("*.json")):
        try:
            lista = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as e:
            aviso(f"{path.name}: JSON non letto ({e}), file saltato")
            continue
        if not isinstance(lista, list):
            aviso(f"{path.name}: serve una lista di voci, file saltato")
            continue
        for i, v in enumerate(lista):
            motivo = None
            if not isinstance(v, dict):
                motivo = "non è un oggetto"
            elif not fecha_valida(v.get("fecha")):
                motivo = f"data non valida {v.get('fecha')!r}"
            elif v.get("tipo") not in TIPOS:
                motivo = f"tipo non previsto {v.get('tipo')!r}"
            elif not isinstance(v.get("texto"), str) or not v["texto"].strip():
                motivo = "testo vuoto"
            elif not isinstance(v.get("id"), str) or v["id"] not in catalogo:
                motivo = f"id {v.get('id')!r} non è nel catalogo"
            if motivo:
                scartate += 1
                aviso(f"{path.name} voce {i}: scartata, {motivo}")
                continue
            ficha = catalogo[v["id"]]
            voci.append({
                "fecha": v["fecha"],
                "id": v["id"],
                "tipo": v["tipo"],
                "texto": v["texto"].strip(),
                "nombre": ficha.get("nombre", v["id"]),
                "area": ficha.get("area"),
            })
    voci.sort(key=lambda c: (c["fecha"], c["id"], c["tipo"]), reverse=True)
    return voci, scartate


def base_del_sitio(path):
    try:
        url = json.loads(path.read_text(encoding="utf-8")).get("url")
    except (OSError, json.JSONDecodeError, AttributeError):
        url = None
    if not isinstance(url, str) or not url.startswith("https://"):
        url = URL_POR_DEFECTO
    return url if url.endswith("/") else url + "/"


def feed_atom(cambi, base, hoy, nombre_sitio="Tamiz"):
    """Feed Atom (RFC 4287) con i cambi degli ultimi VENTANA_FEED giorni. Restituisce il testo XML."""
    ET.register_namespace("", ATOM)
    desde = (hoy - datetime.timedelta(days=VENTANA_FEED)).isoformat()
    ora = hoy.isoformat() + "T00:00:00Z"
    feed = ET.Element(f"{{{ATOM}}}feed")
    ET.SubElement(feed, f"{{{ATOM}}}title").text = f"{nombre_sitio}: novedades"
    ET.SubElement(feed, f"{{{ATOM}}}subtitle").text = (
        "Cambios en las fichas. Orientativo: compruébalo siempre en la fuente oficial.")
    ET.SubElement(feed, f"{{{ATOM}}}link", href=base + "novedades.xml", rel="self", type="application/atom+xml")
    ET.SubElement(feed, f"{{{ATOM}}}link", href=base + "novedades.html", rel="alternate", type="text/html")
    ET.SubElement(feed, f"{{{ATOM}}}id").text = base + "novedades.xml"
    ET.SubElement(feed, f"{{{ATOM}}}updated").text = ora
    autor = ET.SubElement(feed, f"{{{ATOM}}}author")
    ET.SubElement(autor, f"{{{ATOM}}}name").text = nombre_sitio
    for c in cambi:
        if c["fecha"] < desde or c["fecha"] > hoy.isoformat():
            continue
        entrada = ET.SubElement(feed, f"{{{ATOM}}}entry")
        titulo = f"{ETIQUETA[c['tipo']]}: {c['nombre']}"
        ET.SubElement(entrada, f"{{{ATOM}}}title").text = titulo
        ET.SubElement(entrada, f"{{{ATOM}}}link", href=f"{base}index.html#ficha-{c['id']}", rel="alternate")
        huella = hashlib.sha1(f"{c['fecha']}|{c['id']}|{c['tipo']}|{c['texto']}".encode("utf-8")).hexdigest()[:24]
        ET.SubElement(entrada, f"{{{ATOM}}}id").text = f"urn:tamiz:cambio:{huella}"
        ET.SubElement(entrada, f"{{{ATOM}}}updated").text = c["fecha"] + "T00:00:00Z"
        ET.SubElement(entrada, f"{{{ATOM}}}summary").text = c["texto"]
    cuerpo = ET.tostring(feed, encoding="unicode")
    return '<?xml version="1.0" encoding="utf-8"?>\n' + cuerpo + "\n"


def scrivi(path, testo):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(testo, encoding="utf-8")
    os.replace(tmp, path)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--cambios", type=Path, default=CAMBIOS_DEF)
    ap.add_argument("--catalogo", type=Path, default=CATALOGO_DEF)
    ap.add_argument("--salida-json", type=Path, default=SALIDA_JSON_DEF)
    ap.add_argument("--salida-xml", type=Path, default=SALIDA_XML_DEF)
    ap.add_argument("--sitio", type=Path, default=SITIO_DEF)
    ap.add_argument("--hoy", help="data di riferimento AAAA-MM-DD (default oggi)")
    a = ap.parse_args(argv)

    try:
        hoy = datetime.date.fromisoformat(a.hoy) if a.hoy else datetime.date.today()
    except ValueError:
        aviso(f"--hoy {a.hoy!r} non è AAAA-MM-DD: uso la data di oggi")
        hoy = datetime.date.today()

    cambi, base, nombre = [], URL_POR_DEFECTO, "Tamiz"
    try:
        base = base_del_sitio(a.sitio)
        try:
            nombre = json.loads(a.sitio.read_text(encoding="utf-8")).get("nombre") or "Tamiz"
        except (OSError, json.JSONDecodeError, AttributeError):
            pass
        catalogo = carica_catalogo(a.catalogo)
        if catalogo is not None:
            cambi, scartate = leggi_cambi(a.cambios, catalogo)
            if scartate:
                aviso(f"{scartate} voci scartate in totale")
    except Exception as e:  # la build non deve fallire per i cambi: si scrive un file vuoto e valido
        aviso(f"errore inatteso, cambi vuoti: {e}")
        cambi = []

    doc = {
        "generado_el": hoy.isoformat(),
        "cambios": cambi,
    }
    try:
        scrivi(a.salida_json, json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
        scrivi(a.salida_xml, feed_atom(cambi, base, hoy, nombre))
    except Exception as e:
        aviso(f"non ho potuto scrivere i file: {e}")
        return 0
    print(f"OK  {len(cambi)} cambi -> {a.salida_json}; feed {a.salida_xml}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

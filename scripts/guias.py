#!/usr/bin/env python3
"""Genera web/data/guias.json: le guide paso a paso (catalogo/guias.json) con il nome di ogni scheda.

Uso:
    python3 scripts/guias.py                       # legge catalogo/guias.json, scrive web/data/guias.json
    python3 scripts/guias.py --fuente F --catalogo C --salida S   # per le prove

Regole:
    - ogni id in «fichas» deve esistere in web/data/catalogo.json; un id che non c'è viene tolto dal
      passo, con un avviso su stderr;
    - accanto a ogni id si scrive il nome della scheda: {"id": ..., "nombre": ...};
    - i link devono essere https; quelli che non lo sono vengono tolti con un avviso;
    - una guida senza id, titolo o pasos viene saltata con un avviso.

Lo script non fa mai fallire il build: qualunque errore va su stderr e lo script esce con 0.
Se la fonte è illeggibile e web/data/guias.json esiste già ed è valido, quel file resta com'è.
Altrimenti scrive un file valido con «guias» vuoto. Solo libreria standard.
"""

import argparse
import json
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FUENTE = RAIZ / "catalogo" / "guias.json"
CATALOGO = RAIZ / "web" / "data" / "catalogo.json"
SALIDA = RAIZ / "web" / "data" / "guias.json"


def avviso(msg):
    print(f"AVVISO  guias: {msg}", file=sys.stderr)


def errore(msg):
    print(f"ERRORE  guias: {msg}", file=sys.stderr)


def leggi_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def nomi_fichas(catalogo_path):
    """Mappa id -> nombre delle schede. Se il catalogo non si legge, restituisce None."""
    try:
        doc = leggi_json(catalogo_path)
        fichas = doc.get("fichas") if isinstance(doc, dict) else None
        if not isinstance(fichas, list):
            raise ValueError("manca la lista «fichas»")
        return {f["id"]: f.get("nombre", f["id"]) for f in fichas if isinstance(f, dict) and isinstance(f.get("id"), str)}
    except (OSError, ValueError, KeyError, TypeError) as e:
        errore(f"catalogo non leggibile ({catalogo_path.name}): {e}")
        return None


def https(url):
    return isinstance(url, str) and url.startswith("https://") and not any(c.isspace() for c in url)


def pulisci_paso(paso, nombres, guia_id, n):
    dove = f"{guia_id}, passo {n}"
    titulo = paso.get("titulo") if isinstance(paso, dict) else None
    if not isinstance(titulo, str) or not titulo.strip():
        avviso(f"{dove}: passo senza titolo, saltato")
        return None
    fichas = []
    for fid in paso.get("fichas") or []:
        if fid in nombres:
            fichas.append({"id": fid, "nombre": nombres[fid]})
        else:
            avviso(f"{dove}: la scheda «{fid}» non esiste nel catalogo, tolta dal passo")
    enlaces = []
    for e in paso.get("enlaces") or []:
        if isinstance(e, dict) and https(e.get("url")) and isinstance(e.get("texto"), str):
            enlaces.append({"texto": e["texto"], "url": e["url"]})
        else:
            avviso(f"{dove}: un link non valido (serve https), tolto")
    documentos = [d for d in (paso.get("documentos") or []) if isinstance(d, str) and d.strip()]
    return {
        "titulo": titulo,
        "texto": paso.get("texto") if isinstance(paso.get("texto"), str) else "",
        "fichas": fichas,
        "enlaces": enlaces,
        "documentos": documentos,
    }


def pulisci_guia(g, nombres):
    if not isinstance(g, dict) or not isinstance(g.get("id"), str) or not isinstance(g.get("titulo"), str) \
            or not isinstance(g.get("pasos"), list):
        avviso(f"guida senza id, titolo o pasos, saltata: {str(g)[:60]!r}")
        return None
    pasos = []
    for n, p in enumerate(g["pasos"], start=1):
        pulito = pulisci_paso(p, nombres, g["id"], n)
        if pulito is not None:
            pasos.append(pulito)
    fuentes = [u for u in (g.get("fuentes") or []) if https(u)]
    return {
        "id": g["id"],
        "titulo": g["titulo"],
        "para_quien": g.get("para_quien") if isinstance(g.get("para_quien"), str) else "",
        "pasos": pasos,
        "fuentes": fuentes,
        "revisado_el": g.get("revisado_el") if isinstance(g.get("revisado_el"), str) else None,
    }


def costruisci(fuente, catalogo):
    nombres = nomi_fichas(catalogo)
    if nombres is None:
        nombres = {}
    doc = leggi_json(fuente)
    if not isinstance(doc, list):
        raise ValueError("serve una lista di guide")
    guias = []
    for g in doc:
        pulita = pulisci_guia(g, nombres)
        if pulita is not None:
            guias.append(pulita)
    return {"generado_el": date.today().isoformat(), "guias": guias}


def scrivi(salida, dati):
    salida.parent.mkdir(parents=True, exist_ok=True)
    tmp = salida.with_suffix(".json.tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(dati, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    tmp.replace(salida)


def valido_esistente(salida):
    try:
        doc = leggi_json(salida)
        return isinstance(doc, dict) and isinstance(doc.get("guias"), list)
    except (OSError, ValueError):
        return False


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--fuente", type=Path, default=FUENTE, help="catalogo/guias.json")
    ap.add_argument("--catalogo", type=Path, default=CATALOGO, help="web/data/catalogo.json")
    ap.add_argument("--salida", type=Path, default=SALIDA, help="web/data/guias.json")
    a = ap.parse_args(argv)

    try:
        dati = costruisci(a.fuente, a.catalogo)
    except (OSError, ValueError) as e:
        errore(f"fonte non leggibile ({a.fuente}): {e}")
        if valido_esistente(a.salida):
            avviso("resta il file già generato")
            return 0
        dati = {"generado_el": date.today().isoformat(), "guias": []}

    try:
        scrivi(a.salida, dati)
        print(f"guias: {len(dati['guias'])} guide scritte in {a.salida}")
    except OSError as e:
        errore(f"non riesco a scrivere {a.salida}: {e}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Exception as e:  # il build non deve mai fallire per questo script
        errore(f"errore inatteso: {e}")
        sys.exit(0)

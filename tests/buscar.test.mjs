// Prove del buscador (web/js/buscar-core.js). Si lanciano dalla radice della copia con: node --test
// I dati reali sono web/data/catalogo.json e web/data/indice.json; guias.json e cifras.json possono mancare.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizar, palabrasDe, construirIndice, buscar, agrupar } from "../web/js/buscar-core.js";

const RAIZ = new URL("../", import.meta.url);
const leer = (rel) => JSON.parse(readFileSync(new URL(rel, RAIZ), "utf8"));

const ficha = (id, nombre, extra = {}) => ({ id, nombre, resumen: "", organismo: "", area: "vivienda", ...extra });

describe("normalizar y palabras", () => {
  test("minuscole e senza accenti", () => {
    assert.equal(normalizar("  Préstamo  DE   Vivienda "), "prestamo de vivienda");
    assert.equal(normalizar("ÁRBOL"), "arbol");
    assert.equal(normalizar(null), "");
  });

  test("le parole sono lettere e cifre", () => {
    assert.deepEqual(palabrasDe("Bono 2026, (Comunitat Valenciana)"), ["bono", "2026", "comunitat", "valenciana"]);
  });
});

describe("ricerca: accenti, maiuscole, più parole", () => {
  const catalogo = { fichas: [ficha("p1", "Préstamo para la vivienda"), ficha("a1", "Alquiler joven", { area: "empleo" })] };
  const indice = construirIndice({ catalogo });

  test("accenti e maiuscole non contano", () => {
    const con = buscar(indice, "PRESTAMO").map((r) => r.id);
    const sin = buscar(indice, "préstamo").map((r) => r.id);
    assert.deepEqual(con, ["p1"]);
    assert.deepEqual(sin, ["p1"]);
  });

  test("tutte le parole devono comparire", () => {
    assert.deepEqual(buscar(indice, "alquiler joven").map((r) => r.id), ["a1"]);
    assert.deepEqual(buscar(indice, "alquiler vivienda"), []);
  });

  test("meno di due lettere non cerca", () => {
    assert.deepEqual(buscar(indice, "a"), []);
    assert.deepEqual(buscar(indice, "  "), []);
    assert.deepEqual(buscar(indice, "?"), []);
  });

  test("parola intera nel nome prima dell'inizio di parola, poi il resto", () => {
    const idx = construirIndice({
      catalogo: {
        fichas: [
          ficha("resto", "Ayuda general", { resumen: "trata de vivienda" }),
          ficha("prefijo", "Viviendas protegidas"),
          ficha("entero", "Vivienda social"),
        ],
      },
    });
    assert.deepEqual(buscar(idx, "vivienda").map((r) => r.id), ["entero", "prefijo", "resto"]);
  });
});

describe("testo lungo e ñ", () => {
  test("nel resto del testo conta l'inizio di parola: «ano» non pesca «mano» o «ciudadano»", () => {
    const idx = construirIndice({
      catalogo: {
        fichas: [
          ficha("con", "Ayuda uno", { resumen: "Se paga a las manos de cada ciudadano." }),
          ficha("si", "Ayuda dos", { resumen: "Se paga cada año con el plazo." }),
        ],
      },
    });
    assert.deepEqual(buscar(idx, "ano").map((r) => r.id), ["si"]);
  });

  test("la ñ si piega a n: «ano» trova «año» (voluto, va scritto nelle note di integrazione)", () => {
    const idx = construirIndice({ catalogo: { fichas: [ficha("a", "Ayuda anual del año 2026")] } });
    assert.equal(buscar(idx, "ano").length, 1);
    assert.equal(buscar(idx, "año").length, 1);
  });
});

describe("fonti mancanti o rotte", () => {
  const catalogo = {
    fichas: [ficha("f1", "Ayuda de prueba")],
    glosario: [{ termino: "IPREM", explicacion: "Indicador de renta." }],
  };

  test("senza nessuna fonte aggiuntiva funziona con il catalogo", () => {
    const idx = construirIndice({ catalogo, indice: null, guias: null, cifras: null });
    assert.deepEqual(idx.map((v) => v.tipo).sort(), ["ficha", "palabra"]);
    assert.equal(buscar(idx, "iprem")[0].tipo, "palabra");
  });

  test("file rotti o di forma sbagliata vengono ignorati", () => {
    const idx = construirIndice({
      catalogo,
      indice: { convocatorias: "no es lista" },
      guias: { guias: "rota" },
      cifras: "rota",
    });
    assert.equal(idx.length, 2);
  });

  test("senza niente non c'è indice e nessun errore", () => {
    assert.deepEqual(construirIndice(), []);
    assert.deepEqual(construirIndice({ catalogo: null }), []);
    assert.deepEqual(buscar(undefined, "alquiler"), []);
  });

  test("voci senza id o senza titolo si scartano", () => {
    const idx = construirIndice({ catalogo: { fichas: [{ nombre: "Sin id" }, { id: "x" }, ficha("ok", "Con id")] } });
    assert.deepEqual(idx.map((v) => v.id), ["ok"]);
  });
});

describe("link delle voci", () => {
  test("scheda, guida, cifra e glosario", () => {
    const idx = construirIndice({
      catalogo: { fichas: [ficha("es-x", "Ayuda X")], glosario: [{ termino: "bases", explicacion: "Reglas." }] },
      guias: { guias: [{ id: "guia-1", titulo: "Guía uno", para_quien: "Familias", pasos: [] }] },
      cifras: { cifras: [{ id: "c1", nombre: "Cifra uno", explicacion: "Un dato." }] },
    });
    const href = (tipo) => idx.find((v) => v.tipo === tipo).href;
    assert.equal(href("ficha"), "#ficha-es-x");
    assert.equal(href("guia"), "guias.html#guia-1");
    assert.equal(href("cifra"), "cifras.html");
    assert.equal(href("palabra"), null);
  });

  test("convocatoria: usa url_bdns, poi url_bases, solo https", () => {
    const idx = construirIndice({
      indice: {
        convocatorias: [
          { titulo: "Conv A", organo: "Ayto", url_bdns: "https://ejemplo.es/a", url_bases: "https://ejemplo.es/b" },
          { titulo: "Conv B", organo: "Ayto", url_bdns: null, url_bases: "https://ejemplo.es/b" },
          { titulo: "Conv C", organo: "Ayto", url_bdns: "http://inseguro.es/c" },
        ],
      },
    });
    const url = Object.fromEntries(idx.map((v) => [v.titulo, v.href]));
    assert.equal(url["Conv A"], "https://ejemplo.es/a");
    assert.equal(url["Conv B"], "https://ejemplo.es/b");
    assert.equal(url["Conv C"], null);
    assert.equal(idx.find((v) => v.titulo === "Conv C").externo, false);
    assert.equal(idx.find((v) => v.titulo === "Conv A").externo, true);
  });
});

describe("gruppi e ordine", () => {
  test("i gruppi seguono l'ordine fisso e non compaiono se vuoti", () => {
    const idx = construirIndice({
      catalogo: { fichas: [ficha("f", "Dato común")], glosario: [{ termino: "común", explicacion: "Algo común." }] },
      cifras: { cifras: [{ id: "c", nombre: "Dato común anual", explicacion: "" }] },
    });
    const grupos = agrupar(buscar(idx, "comun"));
    assert.deepEqual(grupos.map((g) => g.tipo), ["ficha", "palabra", "cifra"]);
  });
});

describe("ricerca sul catalogo reale", () => {
  const catalogo = leer("web/data/catalogo.json");
  let indiceReale = null;
  const indice = () => {
    if (!indiceReale) {
      let indice = null;
      try { indice = leer("web/data/indice.json"); } catch { indice = null; }
      indiceReale = construirIndice({ catalogo, indice });
    }
    return indiceReale;
  };

  test("«alquiler» trova almeno una scheda di vivienda", () => {
    const risultati = buscar(indice(), "alquiler");
    const fichas = risultati.filter((r) => r.tipo === "ficha");
    assert.ok(fichas.length > 0, "nessuna scheda trovata");
    const viviendas = fichas.filter((r) => catalogo.fichas.find((f) => f.id === r.id)?.area === "vivienda");
    assert.ok(viviendas.length > 0, "nessuna scheda di vivienda tra i risultati");
  });

  test("le schede hanno il link #ficha-<id> e il glosario una spiegazione", () => {
    const [primera] = buscar(indice(), "alquiler").filter((r) => r.tipo === "ficha");
    assert.equal(primera.href, `#ficha-${primera.id}`);
    const palabra = buscar(indice(), "IPREM").find((r) => r.tipo === "palabra");
    assert.ok(palabra && palabra.detalle.length > 0);
  });

  test("la ricerca non modifica l'indice né il catalogo", () => {
    const antes = JSON.stringify(catalogo);
    buscar(indice(), "vivienda");
    assert.equal(JSON.stringify(catalogo), antes);
  });
});

// ---- Integrazione: il modulo UI web/js/ui/buscador.js con un DOM minimo ----
// Il progetto non ha dipendenze, quindi il DOM è un finto minimo: basta per el(), montar() e gli eventi usati.
// Il modulo si importa solo dopo aver messo document e Node nel globale, come nel browser.

class FakeNode {
  constructor() { this.childNodes = []; this.parentNode = null; this.listeners = {}; }
  appendChild(n) { n.parentNode = this; this.childNodes.push(n); return n; }
  replaceChildren(...nodi) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    nodi.forEach((n) => this.appendChild(n));
  }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) { this.replaceChildren(); if (v !== "") this.appendChild(new FakeText(String(v))); }
  addEventListener(tipo, fn) { (this.listeners[tipo] ||= []).push(fn); }
  dispatch(tipo, ev = {}) { for (const fn of this.listeners[tipo] || []) fn({ target: this, preventDefault() {}, ...ev }); }
  get children() { return this.childNodes.filter((c) => c instanceof FakeElement); }
  descendientes() { return this.children.flatMap((c) => [c, ...c.descendientes()]); }
  querySelector(sel) { return this.descendientes().find((n) => n.coincide(sel)) || null; }
  querySelectorAll(sel) { return this.descendientes().filter((n) => n.coincide(sel)); }
}
class FakeText extends FakeNode {
  constructor(t) { super(); this.data = t; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}
class FakeElement extends FakeNode {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.attrs = {}; this.value = ""; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  get id() { return this.attrs.id || ""; }
  // Solo i selettori che usa il modulo: "tag", "tag[attr=\"valore\"]".
  coincide(sel) {
    const m = /^([a-z0-9]*)(?:\[([\w-]+)="([^"]*)"\])?$/i.exec(sel);
    if (!m) throw new Error(`selettore non gestito: ${sel}`);
    if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
    if (m[2] && this.getAttribute(m[2]) !== m[3]) return false;
    return true;
  }
}

const documento = {
  head: new FakeElement("head"),
  body: new FakeElement("body"),
  documentElement: { lang: "es" },
  createElement: (tag) => new FakeElement(tag),
  createTextNode: (t) => new FakeText(t),
  addEventListener() {},
};
globalThis.document = documento;
globalThis.Node = FakeNode;

// fetch finto: risponde con i file scelti dalla prova; un file non dato dà 404, come un file mancante.
let archivosWeb = {};
let pedidos = [];
globalThis.fetch = async (url) => {
  const ruta = String(url);
  pedidos.push(ruta);
  const nombre = ruta.split("/").pop();
  if (archivosWeb[nombre] === undefined) return { ok: false, json: async () => null };
  return { ok: true, json: async () => archivosWeb[nombre] };
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const todos = (nodo, sel) => nodo.querySelectorAll(sel);

// Una copia fresca del modulo per ogni prova: la cache delle fonti è dentro il modulo.
let copias = 0;
async function nuevoBuscador({ catalogo, archivos = {} }) {
  archivosWeb = archivos;
  pedidos = [];
  const mod = await import(`${new URL("../web/js/ui/buscador.js", import.meta.url).href}?prova=${++copias}`);
  const contenedor = new FakeElement("div");
  mod.montar(contenedor, { catalogo });
  const campo = contenedor.querySelector("input");
  const estado = contenedor.querySelector('p[aria-live="polite"]');
  const resultados = contenedor.querySelector("div");
  return { mod, contenedor, campo, estado, resultados };
}
async function escribir(b, texto) {
  b.campo.value = texto;
  b.campo.dispatch("input");
  await esperar(400);
}

describe("modulo UI ui/buscador.js: import, montaggio e ricerca", () => {
  const catalogoReal = leer("web/data/catalogo.json");
  const indiceReal = leer("web/data/indice.json");

  test("dom.js esporta tutti i nomi che buscador.js importa", () => {
    const fuente = readFileSync(new URL("../web/js/ui/buscador.js", import.meta.url), "utf8");
    const m = /import\s*\{([^}]*)\}\s*from\s*"\.\/dom\.js"/.exec(fuente);
    assert.ok(m, "import da ./dom.js non trovato");
    return import(new URL("../web/js/ui/dom.js", import.meta.url).href).then((dom) => {
      for (const nombre of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
        assert.ok(nombre in dom, `dom.js non esporta ${nombre}`);
      }
    });
  });

  test("il modulo si importa (nessun SyntaxError) ed esporta montar; il foglio di stile si aggiunge una sola volta", async () => {
    const a = await nuevoBuscador({ catalogo: catalogoReal });
    assert.equal(typeof a.mod.montar, "function");
    await nuevoBuscador({ catalogo: catalogoReal });
    const hojas = documento.head.childNodes.filter((n) => n.tagName === "LINK" && n.getAttribute("data-modulo") === "buscador");
    assert.equal(hojas.length, 1);
  });

  test("il riquadro ha titolo, etichetta collegata al campo e area aria-live", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal });
    const seccion = b.contenedor.querySelector("section");
    assert.ok(seccion.getAttribute("aria-labelledby"));
    assert.equal(todos(b.contenedor, "h2")[0].textContent, "Buscar en Tamiz");
    const etiqueta = todos(b.contenedor, "label")[0];
    assert.equal(etiqueta.textContent, "Busca una ayuda, un trámite o una palabra");
    assert.equal(etiqueta.getAttribute("for"), b.campo.id);
    assert.ok(b.campo.id, "il campo ha un id");
    assert.equal(b.estado.getAttribute("aria-live"), "polite");
  });

  test("prima di due lettere non legge niente e non mostra risultati", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal, archivos: { "indice.json": indiceReal } });
    await escribir(b, "a");
    assert.equal(pedidos.length, 0, "letto un file senza una ricerca valida");
    assert.equal(b.estado.textContent, "");
    assert.equal(b.resultados.childNodes.length, 0);
  });

  test("ricerca vera sul catalogo: letture alla prima ricerca, risultati raggruppati, link, nessuna query nell'URL", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal, archivos: { "indice.json": indiceReal } });
    await escribir(b, "alquiler");
    const nombres = pedidos.map((p) => p.split("/").pop());
    assert.deepEqual(nombres.sort(), ["cifras.json", "guias.json", "indice.json"]);
    assert.ok(pedidos.every((p) => !p.includes("?") && !p.includes("alquiler")), "la query è finita in un URL");
    assert.match(b.estado.textContent, /^Hemos encontrado \d+ resultados?\.$/);
    const grupos = todos(b.contenedor, "h3").map((h) => h.textContent);
    assert.ok(grupos.some((g) => g.startsWith("Fichas (")), `gruppi: ${grupos.join(" | ")}`);
    const enlaces = todos(b.contenedor, "a").map((a) => a.getAttribute("href"));
    assert.ok(enlaces.some((h) => h && h.startsWith("#ficha-")), "nessun link a una scheda");
    assert.equal(todos(b.contenedor, "a").filter((a) => a.getAttribute("target") === "_blank").every((a) => a.getAttribute("rel") === "noopener"), true);
  });

  test("le fonti opzionali mancanti non impediscono la ricerca sul catalogo", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal });
    await escribir(b, "alquiler");
    assert.match(b.estado.textContent, /^Hemos encontrado \d+ resultados?\.$/);
  });

  test("nessun risultato: messaggio fisso in aria-live", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal });
    await escribir(b, "zzqxw");
    assert.equal(b.estado.textContent, "No hemos encontrado nada con esas palabras.");
    assert.equal(todos(b.contenedor, "h3").length, 0);
  });

  test("più di 6 risultati nel gruppo: «Ver más» apre e «Ver menos» chiude", async () => {
    const fichas = Array.from({ length: 8 }, (_, i) => ({ id: `v${i}`, nombre: `Ayuda vivienda ${i}`, resumen: "", organismo: "", area: "vivienda" }));
    const b = await nuevoBuscador({ catalogo: { fichas } });
    await escribir(b, "vivienda");
    assert.equal(todos(b.contenedor, "li").length, 6);
    const boton = todos(b.contenedor, "button")[0];
    assert.equal(boton.textContent, "Ver más");
    assert.equal(boton.getAttribute("aria-expanded"), "false");
    boton.dispatch("click");
    assert.equal(todos(b.contenedor, "li").length, 8);
    assert.equal(boton.textContent, "Ver menos");
    assert.equal(boton.getAttribute("aria-expanded"), "true");
  });

  test("convocatoria: link https in una scheda nuova con rel noopener", async () => {
    const indice = { convocatorias: [{ titulo: "Ayudas cuidados especiales", organo: "Ayuntamiento", url_bdns: "https://ejemplo.es/x" }] };
    const b = await nuevoBuscador({ catalogo: { fichas: [] }, archivos: { "indice.json": indice } });
    await escribir(b, "cuidados");
    const enlace = todos(b.contenedor, "a")[0];
    assert.equal(enlace.getAttribute("href"), "https://ejemplo.es/x");
    assert.equal(enlace.getAttribute("target"), "_blank");
    assert.equal(enlace.getAttribute("rel"), "noopener");
  });

  test("Escape svuota il campo e i risultati", async () => {
    const b = await nuevoBuscador({ catalogo: catalogoReal });
    await escribir(b, "alquiler");
    assert.ok(b.resultados.childNodes.length > 0);
    b.campo.dispatch("keydown", { key: "Escape" });
    assert.equal(b.campo.value, "");
    assert.equal(b.resultados.childNodes.length, 0);
    assert.equal(b.estado.textContent, "");
  });
});

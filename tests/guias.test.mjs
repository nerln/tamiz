// Prove delle funzioni pure delle guide paso a paso (web/js/guias-logica.js) e dei dati generati.
//
//   node --test tests/guias.test.mjs      (dalla radice del repo)

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  esIdValido, urlSegura, guiasValidas, situaciones, ancla, enlaceFicha, pasosNumerados, idDeAncla,
} from "../web/js/guias-logica.js";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const DATOS = JSON.parse(readFileSync(`${RAIZ}web/data/guias.json`, "utf8"));

const guia = (extra = {}) => ({
  id: "guia-prueba",
  titulo: "Guía de prueba",
  para_quien: "Para probar.",
  pasos: [{
    titulo: "Paso uno",
    texto: "Texto.",
    documentos: ["DNI", "", 7],
    enlaces: [
      { texto: "Oficial", url: "https://ejemplo.gob.es/tramite" },
      { texto: "Sin https", url: "http://ejemplo.gob.es/viejo" },
      { texto: "Con espacio", url: "https://ejemplo.gob.es/con espacio" },
      { texto: "Sin url" },
    ],
    fichas: [{ id: "es-alfa", nombre: "Ficha Alfa" }, { id: "Mayúscula", nombre: "No válida" }],
  }],
  ...extra,
});

describe("identificadores e enlaces", () => {
  test("esIdValido accetta solo minuscole, cifre e trattini", () => {
    assert.equal(esIdValido("es-vlc-empadronamiento"), true);
    assert.equal(esIdValido("hijo-o-nacimiento"), true);
    assert.equal(esIdValido("Mayuscula"), false);
    assert.equal(esIdValido("con espacio"), false);
    assert.equal(esIdValido("doble--trattino"), false);
    assert.equal(esIdValido("../etc"), false);
    assert.equal(esIdValido(""), false);
    assert.equal(esIdValido(undefined), false);
  });

  test("urlSegura lascia passare solo https senza spazi", () => {
    assert.equal(urlSegura("https://sede.gob.es/x"), "https://sede.gob.es/x");
    assert.equal(urlSegura("http://sede.gob.es/x"), null);
    assert.equal(urlSegura("javascript:alert(1)"), null);
    assert.equal(urlSegura("https://sede.gob.es/a b"), null);
    assert.equal(urlSegura(null), null);
  });

  test("ancla e enlaceFicha usano solo id validi", () => {
    assert.equal(ancla("sin-trabajo"), "#sin-trabajo");
    assert.equal(ancla("../x"), "");
    assert.equal(enlaceFicha("es-alfa"), "index.html#ficha-es-alfa");
    assert.equal(enlaceFicha("Mayuscula"), null);
  });

  test("idDeAncla trova la guida dal frammento e scarta il resto", () => {
    const guias = [guia(), guia({ id: "otra-guia" })];
    assert.equal(idDeAncla("#otra-guia", guias), "otra-guia");
    assert.equal(idDeAncla("guia-prueba", guias), "guia-prueba");
    assert.equal(idDeAncla("#inexistente", guias), null);
    assert.equal(idDeAncla("", guias), null);
    assert.equal(idDeAncla("#", guias), null);
    assert.equal(idDeAncla("#%2e%2e%2fx", guias), null);
    assert.equal(idDeAncla("#%E0%A4%A", guias), null);
    assert.equal(idDeAncla(undefined, guias), null);
    assert.equal(idDeAncla("#otra-guia", null), null);
  });

  test("ogni link della pagina d'inizio porta a una guida che si trova", () => {
    const guias = guiasValidas(DATOS);
    for (const s of situaciones(guias)) {
      assert.equal(idDeAncla(ancla(s.id), guias), s.id);
    }
  });
});

describe("guide valide", () => {
  test("guiasValidas toglie le guide senza id, titolo o passi", () => {
    const doc = { guias: [guia(), { titulo: "senza id", pasos: [] }, guia({ id: "x y", titulo: "id rotto" }),
      guia({ pasos: "no" }), null] };
    const ok = guiasValidas(doc);
    assert.equal(ok.length, 1);
    assert.equal(ok[0].id, "guia-prueba");
  });

  test("guiasValidas con documento rotto dà lista vuota", () => {
    assert.deepEqual(guiasValidas(null), []);
    assert.deepEqual(guiasValidas({}), []);
    assert.deepEqual(guiasValidas({ guias: "no" }), []);
  });

  test("situaciones dà id, titolo e para_quien di ogni guida valida", () => {
    const s = situaciones([guia(), guia({ id: "bad id" })]);
    assert.deepEqual(s, [{ id: "guia-prueba", titulo: "Guía de prueba", para_quien: "Para probar." }]);
  });
});

describe("passi numerati", () => {
  test("numerazione da 1 e campi puliti", () => {
    const [paso] = pasosNumerados(guia());
    assert.equal(paso.numero, 1);
    assert.equal(paso.titulo, "Paso uno");
    assert.deepEqual(paso.documentos, ["DNI"]);
  });

  test("solo link https e schede con id valido", () => {
    const [paso] = pasosNumerados(guia());
    assert.deepEqual(paso.enlaces, [{ texto: "Oficial", url: "https://ejemplo.gob.es/tramite" }]);
    assert.deepEqual(paso.fichas, [{ id: "es-alfa", nombre: "Ficha Alfa" }]);
  });

  test("una guida senza pasos dà lista vuota", () => {
    assert.deepEqual(pasosNumerados({}), []);
    assert.deepEqual(pasosNumerados(null), []);
  });
});

describe("dati generati (web/data/guias.json)", () => {
  test("ci sono sette situazioni con id validi", () => {
    const valide = guiasValidas(DATOS);
    assert.equal(valide.length, 7);
    assert.equal(new Set(valide.map((g) => g.id)).size, 7);
    for (const g of valide) assert.ok(esIdValido(g.id), g.id);
  });

  test("ogni scheda collegata ha id e nome, e ogni link è https", () => {
    for (const g of guiasValidas(DATOS)) {
      for (const p of g.pasos) {
        for (const f of p.fichas) {
          assert.ok(esIdValido(f.id), f.id);
          assert.ok(typeof f.nombre === "string" && f.nombre.length > 0, f.id);
        }
        for (const e of p.enlaces) assert.equal(urlSegura(e.url), e.url);
      }
      for (const u of g.fuentes) assert.equal(urlSegura(u), u);
    }
  });

  test("nel testo delle guide non ci sono parole vietate dal sito", () => {
    const testo = JSON.stringify(DATOS);
    assert.doesNotMatch(testo, /\bcumples\b/i);
    assert.doesNotMatch(testo, /\bte\s+toca/i);
    assert.doesNotMatch(testo, /\btienes\s+(?:\w+\s+){0,3}derechos?\b/i);
  });
});

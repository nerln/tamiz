// Prove di web/js/novedades-core.js (la logica della pagina Ahora). Dati sintetici, nessuna rete.
//
//   node --test tests/novedades.test.mjs      (dalla radice del repo)

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  abiertoAhora, cierraPronto, abrePronto, queHaCambiado, cuatroListas,
  mesesVentana, fechaEnPalabras, esFinTecnico, sumaGiorni,
  dividirCambios, fechaIdioma, nombreAreaIdioma, tipoTexto, nombreMesIdioma,
} from "../web/js/novedades-core.js";

const HOY = "2026-11-27";

const ficha = (id, plazo, extra = {}) => ({ id, nombre: `Nombre ${id}`, area: "empleo", plazo, ...extra });
const fechas = (inicio, fin, verificado = true) => ({ tipo: "fechas", inicio, fin, verificado, fuente: "https://x.test" });

const catalogo = {
  fichas: [
    ficha("a-abierta-fin-prox", fechas("2026-11-10", "2026-12-05")),          // abierta, cierra in 8 giorni
    ficha("b-abierta-fin-lejos", fechas("2026-11-01", "2027-02-01")),         // abierta, cierra tra più di 30 giorni
    ficha("c-abre-pronto", fechas("2026-12-10", "2027-01-10")),               // apre tra 13 giorni
    ficha("d-abre-lejos", fechas("2027-03-01", "2027-04-01")),                // apre tra più di 90 giorni: esce
    ficha("e-no-verificada", fechas("2026-11-10", "2026-12-20", false)),      // non verificata: esce
    ficha("f-fin-tecnica", fechas("2026-10-01", "2099-12-31")),               // fine tecnica: non è chiusura
    ficha("g-todo-el-ano", { tipo: "abierto_todo_el_ano", verificado: true, fuente: "https://x.test" }),
    ficha("h-todo-el-ano-2", { tipo: "abierto_todo_el_ano", verificado: true, fuente: "https://x.test" }),
    ficha("i-anual-diciembre", { tipo: "convocatoria_anual", mes_habitual: 12, verificado: false }),
    ficha("j-cerrado-enero", { tipo: "cerrado", mes_habitual: 1, verificado: false }),
    ficha("k-cerrado-marzo", { tipo: "cerrado", mes_habitual: 3, verificado: false }),   // fuori dalla finestra
    ficha("l-anual-noviembre", { tipo: "convocatoria_anual", mes_habitual: 11, verificado: false }),
    ficha("m-abierta-sin-inicio", { tipo: "fechas", fin: "2026-12-15", verificado: true, fuente: "https://x.test" }),
  ],
};

test("abierto ahora: solo plazi per fechas verificati con inicio <= hoy <= fin, ordinati per fin", () => {
  const { lista, todo_el_ano } = abiertoAhora(catalogo, HOY);
  assert.deepEqual(lista.map((x) => x.id), ["a-abierta-fin-prox", "m-abierta-sin-inicio", "b-abierta-fin-lejos"]);
  assert.equal(todo_el_ano, 2);
});

test("una fine tecnica (2099) non è mai una chiusura né una scheda aperta da mostrare", () => {
  const { lista } = abiertoAhora(catalogo, HOY);
  assert.ok(!lista.some((x) => x.id === "f-fin-tecnica"));
  assert.equal(esFinTecnico("2099-12-31"), true);
  assert.equal(esFinTecnico("2098-12-31"), false);
});

test("una scheda non verificata non entra in nessun elenco di date", () => {
  const dentro = [
    ...abiertoAhora(catalogo, HOY).lista,
    ...abrePronto(catalogo, HOY).filter((x) => !x.mes),
  ].map((x) => x.id);
  assert.ok(!dentro.includes("e-no-verificada"));
});

test("se cierra pronto: fine entro 30 giorni, oggi compreso", () => {
  const abiertas = abiertoAhora(catalogo, HOY).lista;
  const cierra = cierraPronto(abiertas, HOY).map((x) => x.id);
  assert.deepEqual(cierra, ["a-abierta-fin-prox", "m-abierta-sin-inicio"]);
  assert.deepEqual(cierraPronto([{ id: "hoy", fin: HOY }], HOY).map((x) => x.id), ["hoy"]);
  assert.deepEqual(cierraPronto([{ id: "dia31", fin: sumaGiorni(HOY, 31) }], HOY), []);
});

test("se abre pronto: apertura verificata entro 90 giorni, più le indicazioni di mese", () => {
  const lista = abrePronto(catalogo, HOY);
  const datate = lista.filter((x) => !x.mes);
  assert.deepEqual(datate.map((x) => x.id), ["c-abre-pronto"]);
  assert.equal(datate[0].cuando, "2026-12-10");
  // finestra di oggi (novembre): novembre, dicembre, gennaio; prima il mese di oggi
  const orientative = lista.filter((x) => x.mes).map((x) => [x.id, x.mes_nombre]);
  assert.deepEqual(orientative, [["l-anual-noviembre", "noviembre"], ["i-anual-diciembre", "diciembre"], ["j-cerrado-enero", "enero"]]);
});

test("la finestra dei mesi passa da dicembre a gennaio e febbraio", () => {
  assert.deepEqual(mesesVentana("2026-11-27"), [11, 12, 1]);
  assert.deepEqual(mesesVentana("2026-12-03"), [12, 1, 2]);
  assert.deepEqual(mesesVentana("2026-01-15"), [1, 2, 3]);
});

test("le indicazioni di mese prendono solo convocatorie annuali o cerrado nella finestra", () => {
  const lista = abrePronto(catalogo, HOY);
  assert.ok(!lista.some((x) => x.id === "k-cerrado-marzo"));
  assert.ok(lista.every((x) => !x.mes || ["convocatoria_anual", "cerrado"].includes(catalogo.fichas.find((f) => f.id === x.id).plazo.tipo)));
});

test("le previstas con inicio entro 90 giorni entrano fra le aperture", () => {
  const previstas = [
    { id: "p1", nombre: "Prevista uno", area: "empleo", inicio: "2026-12-20" },
    { nombre: "Troppo lontana", inicio: "2027-06-01" },
    { nombre: "Senza data" },
  ];
  const nombres = abrePronto(catalogo, HOY, previstas).map((x) => x.nombre);
  assert.ok(nombres.includes("Prevista uno"));
  assert.ok(!nombres.includes("Troppo lontana"));
  assert.ok(!nombres.includes("Senza data"));
});

test("qué ha cambiado: ultimi 60 giorni, raggruppati per data, dal più recente; id fuori catalogo scartati", () => {
  const cambios = [
    { fecha: "2026-11-20", id: "a-abierta-fin-prox", tipo: "actualizada", texto: "Uno" },
    { fecha: "2026-11-26", id: "b-abierta-fin-lejos", tipo: "cerrada", texto: "Due" },
    { fecha: "2026-11-26", id: "a-abierta-fin-prox", tipo: "nueva", texto: "Tre" },
    { fecha: "2026-11-26", id: "non-nel-catalogo", tipo: "nueva", texto: "Quattro" },
    { fecha: "2026-08-01", id: "a-abierta-fin-prox", tipo: "nueva", texto: "Vecchio" },
    { fecha: "2026-12-01", id: "a-abierta-fin-prox", tipo: "nueva", texto: "Futuro" },
  ];
  const gruppi = queHaCambiado(catalogo, HOY, cambios);
  assert.deepEqual(gruppi.map((g) => g.fecha), ["2026-11-26", "2026-11-20"]);
  assert.deepEqual(gruppi[0].cambios.map((c) => c.id), ["a-abierta-fin-prox", "b-abierta-fin-lejos"]);
  assert.equal(gruppi[0].cambios[0].nombre, "Nombre a-abierta-fin-prox");
  assert.equal(gruppi[0].cambios[0].area, "empleo");
  assert.ok(!gruppi.flatMap((g) => g.cambios).some((c) => c.texto === "Quattro" || c.texto === "Vecchio" || c.texto === "Futuro"));
});

test("cuatroListas restituisce le quattro sezioni più il conteggio", () => {
  const d = cuatroListas(catalogo, HOY, [], []);
  assert.equal(d.abierto_ahora.length, 3);
  assert.equal(d.abiertas_todo_el_ano, 2);
  assert.equal(d.cierra_pronto.length, 2);
  assert.equal(d.abre_pronto.length, 4);
  assert.deepEqual(d.que_ha_cambiado, []);
});

test("cataloghi vuoti non danno errori", () => {
  const d = cuatroListas({ fichas: [] }, HOY, undefined, undefined);
  assert.deepEqual(d.abierto_ahora, []);
  assert.deepEqual(d.abre_pronto, []);
  assert.deepEqual(d.que_ha_cambiado, []);
});

test("la data in parole è in spagnolo", () => {
  assert.equal(fechaEnPalabras("2026-11-12"), "12 de noviembre de 2026");
  assert.equal(fechaEnPalabras("no è una data"), "no è una data");
});

test("una convocatoria verificata con mes_habitual (CCSE, già aperta) non compare fra le indicazioni di mese", () => {
  const cat = {
    fichas: [
      ficha("es-ccse", { tipo: "convocatoria_anual", mes_habitual: 11, verificado: true,
        nota: "CCSE 2027: inscripción desde el 23/11/2026.", fuente: "https://x.test" }),
      ficha("es-no-verif", { tipo: "convocatoria_anual", mes_habitual: 11, verificado: false }),
    ],
  };
  const ids = abrePronto(cat, HOY).map((x) => x.id);
  assert.ok(!ids.includes("es-ccse"));
  assert.deepEqual(ids, ["es-no-verif"]);
});

test("dividirCambios: le prime N voci restano visibili, il resto va in un gruppo a parte con la stessa data", () => {
  const gruppi = [
    { fecha: "2026-11-26", cambios: [{ id: "a" }, { id: "b" }, { id: "c" }] },
    { fecha: "2026-11-19", cambios: [{ id: "d" }, { id: "e" }] },
  ];
  const { primeros, resto, total } = dividirCambios(gruppi, 4);
  assert.equal(total, 5);
  assert.deepEqual(primeros.map((g) => [g.fecha, g.cambios.map((c) => c.id)]),
    [["2026-11-26", ["a", "b", "c"]], ["2026-11-19", ["d"]]]);
  assert.deepEqual(resto.map((g) => [g.fecha, g.cambios.map((c) => c.id)]), [["2026-11-19", ["e"]]]);
  const tutto = dividirCambios(gruppi, 15);
  assert.deepEqual(tutto.resto, []);
  assert.deepEqual(dividirCambios([], 15), { primeros: [], resto: [], total: 0 });
});

test("lingua inglese: date, aree, tipi di cambio e mesi; lo spagnolo resta quello di prima", () => {
  assert.equal(fechaIdioma("2026-11-12", "en"), "November 12, 2026");
  assert.equal(fechaIdioma("2026-11-12", "es"), "12 de noviembre de 2026");
  assert.equal(nombreAreaIdioma("empleo", "en"), "Employment");
  assert.equal(nombreAreaIdioma("empleo", "es"), "Empleo");
  assert.equal(nombreAreaIdioma(null, "en"), "Other");
  assert.equal(tipoTexto("cerrada", "en"), "Deadline closed");
  assert.equal(nombreMesIdioma(3, "en"), "March");
  assert.equal(nombreMesIdioma(3), "marzo");
});

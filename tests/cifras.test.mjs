// Prove di web/js/cifras-core.js (i conti della calcolatrice) e di catalogo/cifras.json e glosario.json.
// Dati sintetici nei casi di funzione; i file del catalogo sono letti solo in lettura.
//
//   node --test            (dalla radice del repo)

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  leerImporte, formatoNumero, formatoEuros, formatoVeces, formatoRapporto, formatoValor,
  posicion, analizarIngresos, fichasConIndicador, frasesConIndicador, resumenAnio, unir,
  valorCifra, MULTIPLOS_IPREM,
} from "../web/js/cifras-core.js";

const RAIZ = new URL("../", import.meta.url);
const leer = (rel) => JSON.parse(readFileSync(new URL(rel, RAIZ), "utf8"));

// Cifre di prova: IPREM mensile 600 (12 pagas 7.200, 14 pagas 8.400), SMI 2026 annuo 17.094.
const SINTETICAS = [
  { id: "iprem_mes_2026", valor: 600, anio: 2026, unidad: "euros al mes" },
  { id: "iprem_anual_12_2026", valor: 7200, anio: 2026, unidad: "euros al año" },
  { id: "iprem_anual_14_2026", valor: 8400, anio: 2026, unidad: "euros al año" },
  { id: "smi_anual_2026", valor: 17094, anio: 2026, unidad: "euros al año en 14 pagas" },
];

describe("leerImporte", () => {
  test("legge gli importi come li scrive una persona in Spagna", () => {
    assert.equal(leerImporte("14.400"), 14400);
    assert.equal(leerImporte("14400"), 14400);
    assert.equal(leerImporte("14.400,50"), 14400.5);
    assert.equal(leerImporte("14 400"), 14400);
    assert.equal(leerImporte("14400 €"), 14400);
    assert.equal(leerImporte("0"), 0);
    assert.equal(leerImporte(9000), 9000);
  });

  test("rifiuta quello che non è un importe", () => {
    assert.equal(leerImporte(""), null);
    assert.equal(leerImporte("   "), null);
    assert.equal(leerImporte("abc"), null);
    assert.equal(leerImporte("-5"), null);
    assert.equal(leerImporte("14,400.50"), null);
    assert.equal(leerImporte("1e4"), null);
    assert.equal(leerImporte(-1), null);
    assert.equal(leerImporte(Number.NaN), null);
    assert.equal(leerImporte(null), null);
  });
});

describe("formato", () => {
  test("euro e numeri in spagnolo", () => {
    assert.equal(formatoNumero(14400), "14.400");
    assert.equal(formatoNumero(40.7, 2), "40,70");
    assert.equal(formatoEuros(14400), "14.400 €");
    assert.equal(formatoEuros(40.7), "40,70 €");
    assert.equal(formatoEuros(1221), "1.221 €");
  });

  test("rapporti senza zeri inutili e plurale giusto", () => {
    assert.equal(formatoRapporto(2), "2");
    assert.equal(formatoRapporto(1.5), "1,5");
    assert.equal(formatoRapporto(1.7142857), "1,71");
    assert.equal(formatoRapporto(0.8425), "0,84");
    assert.equal(formatoVeces(2), "2 veces");
    assert.equal(formatoVeces(1), "1 vez");
    assert.equal(formatoVeces(0.999), "1 vez");
    assert.equal(formatoVeces(1.7142857), "1,71 veces");
  });

  test("valore di una cifra con il simbolo giusto", () => {
    assert.equal(formatoValor({ valor: 3.25, unidad: "por ciento al año" }), "3,25 %");
    assert.equal(formatoValor({ valor: 8803.2, unidad: "euros al año" }), "8.803,20 €");
    assert.equal(formatoValor({ valor: 600, unidad: "euros al mes" }), "600 €");
    assert.equal(formatoValor(null), "");
  });
});

describe("posicion", () => {
  test("sotto, sopra o uguale", () => {
    assert.equal(posicion(14400, 16800), "por debajo");
    assert.equal(posicion(14400, 7200), "por encima");
    assert.equal(posicion(14400, 14400), "igual");
  });
});

describe("analizarIngresos", () => {
  test("esempio: 14.400 euro sono 2 volte l'IPREM in 12 pagas se l'IPREM è 600 al mese", () => {
    const r = analizarIngresos("14.400", SINTETICAS);
    assert.equal(r.valido, true);
    assert.equal(r.ingresos, 14400);
    assert.equal(r.vecesIprem12, 2);
    assert.ok(Math.abs(r.vecesIprem14 - 14400 / 8400) < 1e-12);
    assert.ok(Math.abs(r.vecesSmi - 14400 / 17094) < 1e-12);
  });

  test("tabella delle soglie in euro, con la posizione per 12 e per 14 pagas", () => {
    const r = analizarIngresos(14400, SINTETICAS);
    assert.deepEqual(r.umbrales.map((u) => u.veces), MULTIPLOS_IPREM);
    const u = (veces) => r.umbrales.find((x) => x.veces === veces);
    assert.equal(u(1).euros12, 7200);
    assert.equal(u(1).posicion12, "por encima");
    assert.equal(u(2).euros12, 14400);
    assert.equal(u(2).posicion12, "igual");
    assert.equal(u(2.5).euros12, 18000);
    assert.equal(u(2.5).posicion12, "por debajo");
    assert.equal(u(1.5).euros14, 12600);
    assert.equal(u(2).euros14, 16800);
    assert.equal(u(2).posicion14, "por debajo");
    assert.equal(u(5).euros12, 36000);
    assert.equal(u(5).euros14, 42000);
  });

  test("sul dato mancante il conto non si fa", () => {
    const r = analizarIngresos(14400, []);
    assert.equal(r.valido, true);
    assert.equal(r.vecesIprem12, null);
    assert.equal(r.umbrales[0].euros12, null);
    assert.equal(r.umbrales[0].posicion12, null);
  });

  test("ingressi non validi: nessun conto", () => {
    assert.deepEqual(analizarIngresos("", SINTETICAS), { valido: false });
    assert.deepEqual(analizarIngresos("molti", SINTETICAS), { valido: false });
  });
});

describe("valorCifra e resumenAnio", () => {
  test("cerca una cifra per id", () => {
    assert.equal(valorCifra(SINTETICAS, "iprem_mes_2026"), 600);
    assert.equal(valorCifra(SINTETICAS, "nessuna"), null);
    assert.equal(valorCifra(null, "iprem_mes_2026"), null);
  });

  test("ultimo IPREM mensile e SMI mensili in ordine d'anno", () => {
    const cifras = [
      { id: "smi_mes_2027", valor: 1286, anio: 2027 },
      { id: "iprem_mes_2026", valor: 600, anio: 2026 },
      { id: "smi_mes_2026", valor: 1221, anio: 2026 },
      { id: "iprem_mes_2025", valor: 500, anio: 2025 },
    ];
    const r = resumenAnio(cifras);
    assert.equal(r.ipremMes.id, "iprem_mes_2026");
    assert.deepEqual(r.smiMes.map((c) => c.anio), [2026, 2027]);
    assert.equal(resumenAnio([]).ipremMes, null);
  });

  test("unir produce un elenco in italiano/spagnolo corretto", () => {
    assert.equal(unir(["a"]), "a");
    assert.equal(unir(["a", "b"]), "a y b");
    assert.equal(unir(["a", "b", "c"]), "a, b y c");
  });
});

describe("fichasConIndicador", () => {
  const fichas = [
    { id: "b-ficha", nombre: "Beca B", resumen: "Umbral de 2 veces el IPREM. Otra frase sin cifras." },
    { id: "a-ficha", nombre: "Ayuda A", cuantia: { texto: "El 80 % del SMI al mes." }, requisitos: [{ texto: "Tener menos de 3 años" }] },
    { id: "c-ficha", nombre: "Sin indicador", resumen: "Nada que ver con el Smith ni con SMIX." },
    { id: "d-ficha", nombre: "Doble", resumen: "Uno IPREM. Dos SMI. Tres IPREM. Cuatro SMI." },
  ];

  test("solo le schede che citano IPREM o SMI, in ordine di nome", () => {
    const r = fichasConIndicador(fichas);
    assert.deepEqual(r.map((x) => x.id), ["a-ficha", "b-ficha", "d-ficha"]);
    assert.deepEqual(r.find((x) => x.id === "b-ficha").indicadores, ["IPREM"]);
    assert.deepEqual(r.find((x) => x.id === "a-ficha").indicadores, ["SMI"]);
  });

  test("frasi che citano l'indicatore, senza ripetizioni e al massimo tre", () => {
    const d = fichasConIndicador(fichas).find((x) => x.id === "d-ficha");
    assert.deepEqual(d.frases, ["Uno IPREM.", "Dos SMI.", "Tres IPREM."]);
    assert.deepEqual(frasesConIndicador({ resumen: "Un IPREM. Un IPREM." }), ["Un IPREM."]);
  });

  test("i campi identificativi non contano", () => {
    const f = { id: "IPREM-ficha", nombre: "SMI", url: "https://x.es/IPREM", resumen: "Nessun riferimento." };
    assert.deepEqual(fichasConIndicador([f]), []);
  });

  test("ingressi non validi: elenco vuoto", () => {
    assert.deepEqual(fichasConIndicador(null), []);
    assert.deepEqual(fichasConIndicador([null, {}]), []);
  });
});

describe("catalogo/cifras.json", () => {
  const cifras = leer("catalogo/cifras.json");

  test("ogni cifra ha tutti i campi, un id unico, una fonte https e un anno", () => {
    const ids = new Set();
    for (const c of cifras) {
      for (const k of ["id", "nombre", "valor", "unidad", "periodo", "anio", "explicacion", "fuente", "norma"]) {
        assert.ok(c[k] !== undefined && c[k] !== "", `${c.id}: manca ${k}`);
      }
      assert.ok(!ids.has(c.id), `id ripetuto ${c.id}`);
      ids.add(c.id);
      assert.ok(/^https:\/\//.test(c.fuente), `${c.id}: fonte non https`);
      assert.ok(Number.isFinite(c.valor) && c.valor >= 0, `${c.id}: valore non valido`);
      assert.ok(Number.isInteger(c.anio), `${c.id}: anno non intero`);
    }
  });

  test("i valori sono coerenti fra loro", () => {
    const v = (id) => valorCifra(cifras, id);
    assert.equal(v("iprem_mes_2026") * 12, v("iprem_anual_12_2026"));
    assert.equal(v("iprem_mes_2026") * 14, v("iprem_anual_14_2026"));
    assert.equal(v("iprem_dia_2026") * 30, v("iprem_mes_2026"));
    assert.equal(v("smi_mes_2026") * 14, v("smi_anual_2026"));
    assert.equal(v("smi_mes_2027") * 14, v("smi_anual_2027"));
    assert.equal(Math.round(v("smi_dia_2026") * 30), v("smi_mes_2026"));
  });

  test("l'elenco contiene le cifre di 2026 e quelle di 2027 già pubblicate", () => {
    assert.equal(valorCifra(cifras, "smi_mes_2027"), 1286);
    assert.equal(valorCifra(cifras, "smi_anual_2027"), 18004);
    assert.equal(valorCifra(cifras, "iprem_mes_2026"), 600);
    assert.equal(cifras.some((c) => c.anio === 2027 && /iprem/.test(c.id)), false);
  });
});

describe("catalogo/glosario.json", () => {
  const glosario = leer("catalogo/glosario.json");
  const cifras = leer("catalogo/cifras.json");
  const valori = new Set(cifras.map((c) => c.valor));
  for (const c of cifras) valori.add(Math.round(c.valor * 100) / 100);

  test("circa trenta termini, senza termini ripetuti", () => {
    assert.ok(glosario.length >= 30, `solo ${glosario.length} termini`);
    const nombres = glosario.map((g) => g.termino.toLowerCase());
    assert.equal(new Set(nombres).size, nombres.length);
  });

  test("le spiegazioni citano solo importi presenti in catalogo/cifras.json", () => {
    for (const g of glosario) {
      const numeri = g.explicacion.match(/\d[\d.,]*\d|\d/g) || [];
      for (const n of numeri) {
        if (/^20\d\d$/.test(n)) continue; // un anno («2026») non è una cifra di importo
        const valore = Number(n.replace(/\./g, "").replace(",", "."));
        assert.ok(valori.has(valore), `${g.termino}: cifra ${n} non in catalogo/cifras.json`);
      }
    }
  });

  test("nessuna frase vietata nelle spiegazioni", () => {
    const vietate = /\b(cumples|te\s+toca\w*|tienes\s+(?:\w+\s+){0,3}derechos?)\b/i;
    for (const g of glosario) assert.equal(vietate.test(g.explicacion), false, g.termino);
  });
});

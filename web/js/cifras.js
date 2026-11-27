// Pagina Cifras del año y calculadora. Legge data/cifras.json e data/catalogo.json (generati al build).
// La calcolatrice lavora solo nella memoria della pagina: niente si salva, niente si manda, niente innerHTML.
import { el } from "./ui/dom.js";
import { iniciarIdioma, RAIZ, t } from "./i18n.js";
import {
  analizarIngresos, fichasConIndicador, formatoEuros, formatoRapporto, formatoValor, formatoVeces,
} from "./cifras-core.js";

const ANIO = 2026; // le cifre di riferimento della calcolatrice sono quelle di 2026
const $ = (id) => document.getElementById(id);

async function cargar(ruta) {
  const res = await fetch(new URL(ruta, RAIZ));
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// La tabella delle cifre: il valore, l'anno e il link alla fonte. Su telefono ogni riga diventa un blocco (cifras.css).
function tablaCifras(cifras) {
  const fila = (c) => {
    let host = "";
    try { host = new URL(c.fuente).hostname.replace(/^www\./, ""); } catch (e) { host = ""; }
    return el("tr", null,
      el("td", { class: "cifra-nombre", "data-etiqueta": t("Cifra") },
        c.nombre,
        el("small", { text: c.explicacion }),
        el("small", { text: `Norma: ${c.norma}` })),
      el("td", { "data-etiqueta": t("Valor") },
        el("strong", { text: formatoValor(c) }),
        el("small", { text: c.periodo })),
      el("td", { "data-etiqueta": t("Año"), text: String(c.anio) }),
      el("td", { "data-etiqueta": t("Fuente") },
        el("a", { href: c.fuente, rel: "noopener", text: host ? `Ver en ${host}` : "Ver la fuente" })));
  };
  return el("div", { class: "tabla-wrap" },
    el("table", { class: "tabla-cifras" },
      el("caption", { text: "Valor, año y fuente de cada cifra" }),
      el("thead", null, el("tr", null,
        el("th", { scope: "col", text: "Cifra" }),
        el("th", { scope: "col", text: "Valor" }),
        el("th", { scope: "col", text: "Año" }),
        el("th", { scope: "col", text: "Fuente" }))),
      el("tbody", null, cifras.map(fila))));
}

// La frase del risultato: quante volte il IPREM e il SMI.
function fraseResultado(r) {
  if (r.vecesIprem12 === null && r.vecesSmi === null) {
    return "Ahora mismo no hay cifras de referencia para comparar.";
  }
  const partes = [`Con ${formatoEuros(r.ingresos)} al año, tus ingresos son`];
  if (r.vecesIprem12 !== null) {
    partes.push(`${formatoVeces(r.vecesIprem12)} el IPREM de ${ANIO} en 12 pagas y ${formatoVeces(r.vecesIprem14)} en 14 pagas.`);
  }
  if (r.vecesSmi !== null) {
    partes.push(`Son ${formatoVeces(r.vecesSmi)} el SMI de ${ANIO} (en 14 pagas).`);
  }
  return partes.join(" ");
}

// La tabella delle soglie: 1, 1,5, 2, 2,5, 3, 4 e 5 volte il IPREM, in 12 e in 14 pagas, con la posizione.
function tablaUmbrales(r) {
  const cabecera = (texto) => el("th", { scope: "col", text: texto });
  const celda = (texto, extra = {}) => el("td", Object.assign({ text: texto }, extra));
  return el("table", null,
    el("caption", { text: `Umbrales del IPREM de ${ANIO} y dónde están tus ingresos` }),
    el("thead", null, el("tr", null,
      cabecera("Veces el IPREM"),
      cabecera("12 pagas, euros al año"),
      cabecera("Tus ingresos"),
      cabecera("14 pagas, euros al año"),
      cabecera("Tus ingresos"))),
    el("tbody", null, r.umbrales.map((u) => el("tr", null,
      celda(formatoRapporto(u.veces)),
      celda(u.euros12 === null ? "—" : formatoEuros(u.euros12)),
      celda(u.posicion12 || "—"),
      celda(u.euros14 === null ? "—" : formatoEuros(u.euros14)),
      celda(u.posicion14 || "—")))));
}

function pintaCalculadora(cifras) {
  const input = $("ingresos");
  const error = $("error-ingresos");
  const resumen = $("resumen");
  const umbrales = $("umbrales");

  const pintar = () => {
    const texto = input.value.trim();
    if (texto === "") {
      input.removeAttribute("aria-invalid");
      error.hidden = true;
      resumen.textContent = "Escribe tus ingresos para ver cuántas veces son el IPREM y el SMI.";
      umbrales.replaceChildren();
      return;
    }
    const r = analizarIngresos(texto, cifras);
    if (!r.valido) {
      input.setAttribute("aria-invalid", "true");
      error.textContent = "Escribe un importe en euros, por ejemplo 14.400.";
      error.hidden = false;
      resumen.textContent = "";
      umbrales.replaceChildren();
      return;
    }
    input.removeAttribute("aria-invalid");
    error.hidden = true;
    resumen.textContent = fraseResultado(r);
    umbrales.replaceChildren(tablaUmbrales(r));
  };

  input.addEventListener("input", pintar);
  pintar();
}

function pintaFichas(fichas) {
  const lista = fichasConIndicador(fichas);
  const ul = $("lista-fichas");
  if (!lista.length) {
    ul.replaceChildren(el("li", { text: "No hay fichas que usen estas cifras." }));
    return;
  }
  ul.replaceChildren(...lista.map((f) => el("li", null,
    el("a", { href: `index.html#ficha-${f.id}`, text: f.nombre }),
    el("span", { class: "frase", text: f.frases.join(" ") }))));
}

async function arrancar() {
  let cifras = [];
  try {
    const doc = await cargar("data/cifras.json");
    cifras = Array.isArray(doc.cifras) ? doc.cifras : [];
    $("tabla-cifras").replaceChildren(tablaCifras(cifras));
  } catch (e) {
    $("tabla-cifras").replaceChildren(el("p", { class: "error", text: "No se han podido cargar las cifras. Inténtalo de nuevo más tarde." }));
  }
  pintaCalculadora(cifras);

  try {
    const catalogo = await cargar("data/catalogo.json");
    pintaFichas(catalogo.fichas || []);
  } catch (e) {
    $("lista-fichas").replaceChildren(el("li", { text: "No se han podido cargar las fichas. Inténtalo de nuevo más tarde." }));
  }
}

iniciarIdioma(); // in inglese traduce la pagina (no fa niente in spagnolo)
arrancar();
